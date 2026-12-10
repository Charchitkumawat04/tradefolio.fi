import type { Address } from '@solana/kit'
import { describe, expect, it } from 'vitest'

import { fixtures } from './__fixtures__'
import {
  ASSOCIATED_TOKEN_PROGRAM,
  assertSignedMatchesVerified,
  COMPUTE_BUDGET_PROGRAM,
  deriveAssociatedTokenAddress,
  JUPITER_V6_PROGRAM,
  SYSTEM_PROGRAM,
  TOKEN_PROGRAM,
  TOKEN_ACCOUNT_RENT_LAMPORTS,
  verifyOrderTransaction,
} from './verify'
import { SOL_MINT, USDC_MINT } from './tokens'
import {
  appendAccount,
  ATTACKER,
  fakeSign,
  FOREIGN_MINT,
  type MutableMessage,
  orderOf,
  type RawOrder,
  rawSolUsdc,
  rawUsdcSol,
  systemTransfer,
  WALLET,
  withMessage,
} from './test-utils'

async function reasonOf(raw: RawOrder, wallet = WALLET): Promise<string> {
  try {
    await verifyOrderTransaction({ order: orderOf(raw), wallet })
  } catch (e) {
    expect((e as { code: string }).code).toMatch(/VERIFY_FAILED|INSUFFICIENT_SOL_FEES|MINT_NOT_ALLOWED/)
    return `${(e as { code: string }).code}: ${(e as { detail?: string }).detail ?? ''}`
  }
  return 'PASSED'
}

const idx = (m: MutableMessage, program: string) => m.staticAccounts.indexOf(program as Address)

describe('verifyOrderTransaction: recorded orders pass', () => {
  it('accepts the recorded SOL→USDC order and reports the fees it will pay', async () => {
    const v = await verifyOrderTransaction({ order: orderOf(rawSolUsdc), wallet: WALLET })
    expect(v.wrapLamports).toBe(1_000_000n) // equals the swap input
    expect(v.rentLamports).toBe(0n)
    expect(v.signatureFeeLamports).toBe(5_000n)
    // Jupiter's own order says prioritizationFeeLamports: 687; the transaction's compute budget gives the same number.
    expect(v.priorityFeeLamports).toBe(BigInt(String(rawSolUsdc.prioritizationFeeLamports)))
  })

  it('accepts the recorded USDC→SOL order', async () => {
    const v = await verifyOrderTransaction({ order: orderOf(rawUsdcSol), wallet: WALLET })
    expect(v.wrapLamports).toBe(0n)
    expect(v.priorityFeeLamports).toBe(BigInt(String(rawUsdcSol.prioritizationFeeLamports))) // 65711
  })

  it('derives the same associated token accounts the recorded transactions use', async () => {
    expect(await deriveAssociatedTokenAddress(WALLET, SOL_MINT)).toBe('CDpxuy4Liae8HPUKA788gLi3QRgnH17PEEip2zem8hHw')
    expect(await deriveAssociatedTokenAddress(WALLET, USDC_MINT)).toBe('7dQmths1cyCQ4xaC5KcVfXz4BvVWtnHc3hcgnfnE1PBx')
  })
})

describe('verifyOrderTransaction: wrong wallet and signer problems', () => {
  it('rejects when the fee payer is not the connected wallet', async () => {
    // The transaction's first account (the fee payer) is someone else's, whatever the order metadata says.
    const raw = withMessage(rawSolUsdc, (m) => {
      m.staticAccounts[0] = ATTACKER as Address
    })
    expect(await reasonOf(raw)).toMatch(/fee payer is not the connected wallet/)
  })

  it('rejects when the connected wallet is not the one the order was built for', async () => {
    expect(await reasonOf(rawSolUsdc, ATTACKER)).toMatch(/INSUFFICIENT_SOL_FEES|fee payer/)
  })

  it('rejects a transaction that needs a second signer', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      m.header = { ...m.header, numSignerAccounts: 2 }
    })
    expect(await reasonOf(raw)).toMatch(/more than one signer/)
  })

  it('rejects a transaction that arrives already signed', async () => {
    const raw = withMessage(rawSolUsdc, () => undefined, { [WALLET]: new Uint8Array(64).fill(9) })
    expect(await reasonOf(raw)).toMatch(/already signed/)
  })

  it('rejects garbage that is not a transaction', async () => {
    expect(await reasonOf({ ...rawSolUsdc, transaction: 'not base64 !!!' })).toMatch(/base64|decode/)
    expect(await reasonOf({ ...rawSolUsdc, transaction: 'AAAA' })).toMatch(/decode|size/)
  })

  it('does not sign a gas-sponsored order; it asks for more SOL instead', async () => {
    const raw = { ...rawSolUsdc, gasless: true, signatureFeePayer: 'gasTzr94Pmp4Gf8vknQnqxeYxdgwFjbgdJa4msYRpnB' }
    expect(await reasonOf(raw)).toMatch(/INSUFFICIENT_SOL_FEES/)
  })

  it('refuses routers it cannot verify (recorded dflow order)', async () => {
    expect(await reasonOf(fixtures.orderSolUsdc as unknown as RawOrder)).toMatch(/router dflow cannot be verified/)
  })
})

describe('verifyOrderTransaction: foreign mints and hostile instructions', () => {
  function withAtaCreate(raw: RawOrder, mint: string, owner = WALLET): Promise<RawOrder> {
    return deriveAssociatedTokenAddress(owner, mint).then((ata) =>
      withMessage(raw, (m) => {
        const ataProgram = appendAccount(m, ASSOCIATED_TOKEN_PROGRAM)
        const system = appendAccount(m, SYSTEM_PROGRAM)
        const mintIdx = appendAccount(m, mint)
        const ataIdx = appendAccount(m, ata)
        const ownerIdx = appendAccount(m, owner)
        m.instructions.push({
          accountIndices: [0, ataIdx, ownerIdx, mintIdx, system, idx(m, TOKEN_PROGRAM)],
          data: new Uint8Array([1]),
          programAddressIndex: ataProgram,
        })
      }),
    )
  }

  it('rejects creating a token account for a mint outside the allow-list', async () => {
    expect(await reasonOf(await withAtaCreate(rawUsdcSol, FOREIGN_MINT))).toMatch(/mint outside the allow-list/)
  })

  it('accepts creating the wallet’s own USDC account (allow-listed mint) and counts its rent', async () => {
    const raw = await withAtaCreate(rawUsdcSol, USDC_MINT)
    const v = await verifyOrderTransaction({ order: orderOf(raw), wallet: WALLET })
    expect(v.rentLamports).toBe(TOKEN_ACCOUNT_RENT_LAMPORTS)
  })

  it('rejects creating a token account owned by someone else', async () => {
    expect(await reasonOf(await withAtaCreate(rawUsdcSol, USDC_MINT, ATTACKER))).toMatch(/not the wallet’s own/)
  })

  it('rejects a System transfer to anyone but the wallet’s own wrapped-SOL account', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const sys = appendAccount(m, SYSTEM_PROGRAM)
      const attacker = appendAccount(m, ATTACKER)
      m.instructions.push({
        accountIndices: [0, attacker],
        data: systemTransfer(1_000_000_000n),
        programAddressIndex: sys,
      })
    })
    expect(await reasonOf(raw)).toMatch(/somewhere other than/)
  })

  it('rejects an extra transfer of SOL even into the wrapped-SOL account when the swap input is USDC', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const sys = appendAccount(m, SYSTEM_PROGRAM)
      const wsol = appendAccount(m, 'CDpxuy4Liae8HPUKA788gLi3QRgnH17PEEip2zem8hHw')
      m.instructions.splice(2, 0, {
        accountIndices: [0, wsol],
        data: systemTransfer(5_000_000n),
        programAddressIndex: sys,
      })
    })
    expect(await reasonOf(raw)).toMatch(/not SOL|synced|swap input/)
  })

  it('rejects a wrap that is larger than the swap input', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      const ix = m.instructions.find((i) => m.staticAccounts[i.programAddressIndex] === SYSTEM_PROGRAM)!
      ix.data = systemTransfer(2_000_000n)
    })
    expect(await reasonOf(raw)).toMatch(/wrapped SOL differs from the swap input/)
  })

  it.each([
    ['Approve (delegation)', 4],
    ['SetAuthority', 6],
    ['Transfer', 3],
    ['Burn', 8],
    ['TransferChecked', 12],
    ['ApproveChecked', 13],
  ])('rejects an SPL Token %s instruction', async (_name, kind) => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const token = idx(m, TOKEN_PROGRAM)
      const attacker = appendAccount(m, ATTACKER)
      m.instructions.push({
        accountIndices: [1, attacker, 0],
        data: new Uint8Array([kind, 1, 0, 0, 0, 0, 0, 0, 0, 6]),
        programAddressIndex: token,
      })
    })
    expect(await reasonOf(raw)).toMatch(/unexpected SPL Token instruction/)
  })

  it('rejects closing the wrapped-SOL account to anyone but the wallet', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const close = m.instructions.find((i) => m.staticAccounts[i.programAddressIndex] === TOKEN_PROGRAM)!
      close.accountIndices = [3, appendAccount(m, ATTACKER), 0]
    })
    expect(await reasonOf(raw)).toMatch(/CloseAccount/)
  })

  it('rejects an instruction from a program outside the allow-list', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const evil = appendAccount(m, ATTACKER)
      m.instructions.push({ accountIndices: [0], data: new Uint8Array([1]), programAddressIndex: evil })
    })
    expect(await reasonOf(raw)).toMatch(/is not allowed/)
  })

  it('rejects an unexpected System instruction (for example Assign)', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const sys = appendAccount(m, SYSTEM_PROGRAM)
      const data = new Uint8Array(36)
      new DataView(data.buffer).setUint32(0, 1, true) // Assign
      m.instructions.push({ accountIndices: [0], data, programAddressIndex: sys })
    })
    expect(await reasonOf(raw)).toMatch(/unexpected System program instruction/)
  })

  it('rejects an instruction that uses an account loaded from a lookup table', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const sys = appendAccount(m, SYSTEM_PROGRAM)
      m.instructions.push({ accountIndices: [0, 200], data: systemTransfer(1n), programAddressIndex: sys })
    })
    expect(await reasonOf(raw)).toMatch(/lookup table/)
  })
})

describe('verifyOrderTransaction: swap amounts and destination', () => {
  function jupiterIx(m: MutableMessage) {
    return m.instructions.find((i) => m.staticAccounts[i.programAddressIndex] === JUPITER_V6_PROGRAM)!
  }
  const u64 = (data: Uint8Array, offset: number, value: bigint) =>
    new DataView(data.buffer, data.byteOffset).setBigUint64(offset, value, true)

  it('rejects a swap whose input amount differs from the order', async () => {
    const raw = withMessage(rawSolUsdc, (m) => u64(jupiterIx(m).data!, 8, 1_000_001n))
    expect(await reasonOf(raw)).toMatch(/swap input amount differs/)
  })

  it('rejects a swap whose quoted output is far from the order (also the shared-accounts layout)', async () => {
    const solUsdc = withMessage(rawSolUsdc, (m) => u64(jupiterIx(m).data!, 16, 70_000n))
    expect(await reasonOf(solUsdc)).toMatch(/quoted output differs/)
    const usdcSol = withMessage(rawUsdcSol, (m) => u64(jupiterIx(m).data!, 17, 1n)) // shared layout: id byte first
    expect(await reasonOf(usdcSol)).toMatch(/quoted output differs/)
  })

  it('tolerates rounding of one unit in the quoted output', async () => {
    const raw = withMessage(rawSolUsdc, (m) => u64(jupiterIx(m).data!, 16, 59_680n))
    expect(await reasonOf(raw)).toBe('PASSED')
  })

  it('rejects a swap with more slippage or a bigger platform fee than the order stated', async () => {
    const slip = withMessage(rawSolUsdc, (m) => new DataView(jupiterIx(m).data!.buffer).setUint16(24, 5_000, true))
    expect(await reasonOf(slip)).toMatch(/slippage exceeds/)
    const fee = withMessage(rawSolUsdc, (m) => new DataView(jupiterIx(m).data!.buffer).setUint16(26, 500, true))
    expect(await reasonOf(fee)).toMatch(/platform fee exceeds/)
  })

  it('rejects a swap that pays into an account other than the wallet’s own output account', async () => {
    // SOL→USDC: the route lists the wallet's USDC account (static index 2). Point it at the attacker's.
    const raw = withMessage(rawSolUsdc, (m) => {
      m.staticAccounts[m.staticAccounts.indexOf('7dQmths1cyCQ4xaC5KcVfXz4BvVWtnHc3hcgnfnE1PBx' as Address)] =
        ATTACKER as Address
    })
    expect(await reasonOf(raw)).toMatch(/output token account/)
  })

  it('rejects an unrecognised swap instruction layout', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      jupiterIx(m).data![0] = 0
    })
    expect(await reasonOf(raw)).toMatch(/layout is not recognised/)
  })

  it('rejects two swap instructions, and none', async () => {
    const two = withMessage(rawSolUsdc, (m) => m.instructions.push({ ...jupiterIx(m) }))
    expect(await reasonOf(two)).toMatch(/more than one swap/)
    const none = withMessage(rawSolUsdc, (m) => {
      m.instructions = m.instructions.filter((i) => m.staticAccounts[i.programAddressIndex] !== JUPITER_V6_PROGRAM)
    })
    expect(await reasonOf(none)).toMatch(/no swap instruction/)
  })

  it('rejects a priority fee above the cap', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      const cb = m.instructions.filter((i) => m.staticAccounts[i.programAddressIndex] === COMPUTE_BUDGET_PROGRAM)
      for (const ix of cb) if (ix.data![0] === 3) new DataView(ix.data!.buffer).setBigUint64(1, 50_000_000_000n, true)
    })
    expect(await reasonOf(raw)).toMatch(/priority fee is above the cap/)
  })

  it('rejects a swap against a mint pair that is not allow-listed, before decoding anything', async () => {
    const order = { ...orderOf(rawSolUsdc), outputMint: FOREIGN_MINT }
    await expect(verifyOrderTransaction({ order, wallet: WALLET })).rejects.toMatchObject({ code: 'MINT_NOT_ALLOWED' })
  })
})

function detailOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    expect((e as { code: string }).code).toBe('VERIFY_FAILED')
    return (e as { detail?: string }).detail ?? ''
  }
  return 'NO_ERROR'
}

describe('assertSignedMatchesVerified', () => {
  it('accepts the same message with the wallet’s signature', async () => {
    const v = await verifyOrderTransaction({ order: orderOf(rawSolUsdc), wallet: WALLET })
    expect(() => assertSignedMatchesVerified(fakeSign(v.transaction), v, WALLET)).not.toThrow()
  })

  it('rejects a message the wallet changed after the order', async () => {
    const v = await verifyOrderTransaction({ order: orderOf(rawSolUsdc), wallet: WALLET })
    const tampered = new Uint8Array(v.transaction.messageBytes)
    tampered[tampered.length - 1] = (tampered[tampered.length - 1]! + 1) & 0xff
    const signed = { messageBytes: tampered, signatures: { [WALLET]: new Uint8Array(64).fill(7) } } as never
    expect(detailOf(() => assertSignedMatchesVerified(signed, v, WALLET))).toMatch(/different message/)
  })

  it('rejects a missing, zeroed or wrong-key signature', async () => {
    const v = await verifyOrderTransaction({ order: orderOf(rawSolUsdc), wallet: WALLET })
    const mk = (signatures: unknown) => ({ messageBytes: v.transaction.messageBytes, signatures }) as never
    expect(detailOf(() => assertSignedMatchesVerified(mk({ [WALLET]: null }), v, WALLET))).toMatch(
      /did not return a signature/,
    )
    expect(detailOf(() => assertSignedMatchesVerified(mk({ [WALLET]: new Uint8Array(64) }), v, WALLET))).toMatch(
      /did not return a signature/,
    )
    expect(
      detailOf(() => assertSignedMatchesVerified(mk({ [ATTACKER]: new Uint8Array(64).fill(1) }), v, WALLET)),
    ).toMatch(/unexpected signature slots/)
    expect(
      detailOf(() =>
        assertSignedMatchesVerified(
          mk({ [WALLET]: new Uint8Array(64).fill(1), [ATTACKER]: new Uint8Array(64).fill(1) }),
          v,
          WALLET,
        ),
      ),
    ).toMatch(/unexpected signature slots/)
  })
})
