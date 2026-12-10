// verify.ts against the recorded Metis orders (positive) and SYNTHETIC hostile variants built by decoding, mutating and
// re-encoding them (negative). Lookup tables come from the recorded read-only mainnet reads in __fixtures__/rpc_alts*.
// T-A6-03 findings each have negatives here: SW-01 (roles, adapters, ALTs), SW-02 (intent), SW-03 (slippage, fee),
// SW-06 (compute budget).

import type { Address } from '@solana/kit'
import { describe, expect, it } from 'vitest'

import { fixtures } from './__fixtures__'
import { SwapError } from './errors'
import { MAINNET_CLUSTER_ID } from './intent'
import { TOKEN_2022_PROGRAM } from './route'
import { SOL_MINT, USDC_MINT } from './tokens'
import {
  addressAt,
  appendAccount,
  ATTACKER,
  fakeSign,
  FOREIGN_MINT,
  indexOfAddress,
  intentFor,
  jupiterIx,
  type MutableMessage,
  orderOf,
  type RawOrder,
  rawSolUsdc,
  rawUsdcSol,
  recordedTables,
  systemTransfer,
  WALLET,
  withMessage,
} from './test-utils'
import {
  ASSOCIATED_TOKEN_PROGRAM,
  assertSignedMatchesVerified,
  COMPUTE_BUDGET_PROGRAM,
  deriveAssociatedTokenAddress,
  enforceableMinimum,
  type LookupTableLoader,
  SYSTEM_PROGRAM,
  TOKEN_ACCOUNT_RENT_LAMPORTS,
  TOKEN_PROGRAM,
  verifyOrderTransaction,
} from './verify'

const WSOL_ATA = 'CDpxuy4Liae8HPUKA788gLi3QRgnH17PEEip2zem8hHw'
const USDC_ATA = '7dQmths1cyCQ4xaC5KcVfXz4BvVWtnHc3hcgnfnE1PBx'

function run(
  raw: RawOrder,
  opts: { manualSlippageBps?: number; loader?: LookupTableLoader; intentRaw?: RawOrder } = {},
) {
  return verifyOrderTransaction({
    intent: intentFor(opts.intentRaw ?? raw, { manualSlippageBps: opts.manualSlippageBps }),
    loadLookupTables: opts.loader ?? recordedTables,
    order: orderOf(raw),
  })
}

async function reasonOf(raw: RawOrder, opts: Parameters<typeof run>[1] = {}): Promise<string> {
  try {
    await run(raw, opts)
  } catch (e) {
    const err = e as SwapError
    return err.code === 'VERIFY_FAILED' ? `${err.reason}` : err.code
  }
  return 'PASSED'
}

const setU16 = (d: Uint8Array, o: number, v: number) => new DataView(d.buffer, d.byteOffset).setUint16(o, v, true)
const setU64 = (d: Uint8Array, o: number, v: bigint) => new DataView(d.buffer, d.byteOffset).setBigUint64(o, v, true)
// Replace the account at a Jupiter-instruction position with `address` (as a static key with the given privilege).
function setJupAccount(m: MutableMessage, pos: number, address: string, writable = true) {
  const k = appendAccount(m, address, writable)
  jupiterIx(m).accountIndices![pos] = k
}

describe('recorded Metis orders pass the positional checks (lookup tables resolved from recorded mainnet reads)', () => {
  it('SOL→USDC route_v2: decoded amounts, enforceable minimum and fees', async () => {
    const v = await run(rawSolUsdc)
    expect(v.routeKind).toBe('route_v2')
    expect(v.inAmount).toBe(1_000_000n)
    expect(v.wrapLamports).toBe(1_000_000n)
    expect(v.quotedOutAmount).toBe(59_679n)
    expect(v.slippageBps).toBe(23)
    expect(v.platformFeeBps).toBe(2)
    expect(v.feeMint).toBe(SOL_MINT) // fee on the input side: the minimum is floor(quoted × (1 − slippage))
    expect(v.minOutAmount).toBe(59_541n) // equals Jupiter's otherAmountThreshold for this order
    expect(v.priorityFeeLamports).toBe(BigInt(String(rawSolUsdc.prioritizationFeeLamports))) // 687
    expect(v.computeUnitLimit).toBe(202_582n) // explicit limit in the recorded transaction
    expect(v.recentBlockhash).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
  })

  it('USDC→SOL shared_accounts_route_v2: output-side fee lowers the shown minimum below Jupiter’s JSON', async () => {
    const v = await run(rawUsdcSol)
    expect(v.routeKind).toBe('shared_accounts_route_v2')
    expect(v.feeMint).toBe(SOL_MINT) // = output mint
    expect(v.minOutAmount).toBe(1_671_774n) // 1,672,109 − ceil(1,672,109 × 2 / 10,000)
    expect(Number(String(rawUsdcSol.otherAmountThreshold))).toBe(1_672_109)
    expect(v.priorityFeeLamports).toBe(65_711n)
  })

  it('derives the same associated token accounts the recorded transactions use', async () => {
    expect(await deriveAssociatedTokenAddress(WALLET, SOL_MINT)).toBe(WSOL_ATA)
    expect(await deriveAssociatedTokenAddress(WALLET, USDC_MINT)).toBe(USDC_ATA)
  })

  it('fails closed on the 10:30 recorded order, whose second step uses an unaudited adapter (Flint)', async () => {
    expect(await reasonOf(fixtures.orderSolUsdcMetis2 as unknown as RawOrder)).toBe('ADAPTER')
  })

  it('refuses routers it cannot verify (recorded dflow order)', async () => {
    expect(await reasonOf(fixtures.orderSolUsdc as unknown as RawOrder)).toBe('ROUTER')
  })
})

describe('SW-01: exact account roles in the Jupiter instruction', () => {
  it('rejects source and destination swapped (both still wallet-owned, so set membership would pass)', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      const ix = jupiterIx(m)
      const [a, b] = [ix.accountIndices![1]!, ix.accountIndices![2]!]
      ix.accountIndices![1] = b
      ix.accountIndices![2] = a
    })
    expect(await reasonOf(raw)).toBe('ROUTE_ACCOUNTS')
  })

  it('rejects a debit from a different wallet-owned account (the wallet’s Token-2022 account)', async () => {
    const t22 = await deriveAssociatedTokenAddress(WALLET, SOL_MINT, TOKEN_2022_PROGRAM)
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 1, t22)))).toBe('ROUTE_ACCOUNTS')
  })

  it('rejects an optional destination override to a foreign account', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 7, ATTACKER)))).toBe('ROUTE_ACCOUNTS')
  })

  it('accepts the optional destination override only when it is the wallet’s own output account', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      jupiterIx(m).accountIndices![7] = m.staticAccounts.indexOf(USDC_ATA as Address)
    })
    expect(await reasonOf(raw)).toBe('PASSED')
  })

  it('rejects a foreign destination mint and a Token-2022 token program in the named roles', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 4, FOREIGN_MINT, false)))).toBe(
      'ROUTE_ACCOUNTS',
    )
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 5, TOKEN_2022_PROGRAM, false)))).toBe(
      'ROUTE_ACCOUNTS',
    )
  })

  it('rejects a wrong event authority or a signer role that is not the wallet', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 8, ATTACKER, false)))).toBe('ROUTE_ACCOUNTS')
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 0, ATTACKER)))).toBe('ROUTE_ACCOUNTS')
  })

  it('shared route: rejects a forged program authority and a foreign program token account', async () => {
    expect(await reasonOf(withMessage(rawUsdcSol, (m) => setJupAccount(m, 0, ATTACKER, false)))).toBe('ROUTE_ACCOUNTS')
    expect(await reasonOf(withMessage(rawUsdcSol, (m) => setJupAccount(m, 4, ATTACKER)))).toBe('ROUTE_ACCOUNTS')
  })
})

describe('SW-01: route plan decoded against the pinned IDL, audited adapters only', () => {
  it('rejects an adapter program that is not the pinned one (Raydium CLMM step pointed at another program)', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      const pos = jupiterIx(m).accountIndices!.findIndex(
        (k) => addressAt(m, k) === 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK',
      )
      setJupAccount(m, pos, ATTACKER, false)
    })
    expect(await reasonOf(raw)).toBe('ADAPTER')
  })

  it('rejects the wallet in an unbounded adapter position (a pool slot)', async () => {
    // route_v2 step 1 (DLMM Pro) starts at position 11; its lb_pair is position 12.
    const raw = withMessage(rawSolUsdc, (m) => {
      jupiterIx(m).accountIndices![12] = 0
    })
    expect(await reasonOf(raw)).toBe('WALLET_EXPOSURE')
  })

  it('rejects the wallet’s own token account in a vault slot', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      jupiterIx(m).accountIndices![15] = m.staticAccounts.indexOf(USDC_ATA as Address)
    })
    expect(await reasonOf(raw)).toBe('WALLET_EXPOSURE')
  })

  it('shared route: rejects handing the wallet (signer) to an adapter instead of Jupiter’s authority', async () => {
    // Whirlpool step starts at 13; its token_authority is position 17.
    const raw = withMessage(rawUsdcSol, (m) => {
      jupiterIx(m).accountIndices![17] = 0
    })
    expect(await reasonOf(raw)).toBe('ADAPTER')
  })

  it('shared route: rejects the wallet’s account as a step input', async () => {
    // Whirlpool token_owner_account_b (position 23) is the step input (a_to_b = false).
    const raw = withMessage(rawUsdcSol, (m) => {
      jupiterIx(m).accountIndices![23] = m.staticAccounts.indexOf(USDC_ATA as Address)
    })
    expect(await reasonOf(raw)).toBe('ADAPTER')
  })

  it('rejects an unaudited Swap variant', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      jupiterIx(m).data![34] = 211 // first step's variant byte (after 30 bytes of args and the u32 length)
    })
    expect(await reasonOf(raw)).toBe('ADAPTER')
  })

  it('rejects trailing bytes after the route plan and extra accounts after the route', async () => {
    const bytes = withMessage(rawSolUsdc, (m) => {
      const ix = jupiterIx(m)
      ix.data = new Uint8Array([...ix.data!, 0])
    })
    expect(await reasonOf(bytes)).toBe('ROUTE_LAYOUT')
    const extra = withMessage(rawSolUsdc, (m) => {
      const k = appendAccount(m, ATTACKER, false) // insert first: it remaps (replaces) the index arrays
      jupiterIx(m).accountIndices!.push(k)
    })
    expect(await reasonOf(extra)).toBe('ADAPTER')
  })

  it('rejects an unknown instruction layout, two swap instructions, and none', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => void (jupiterIx(m).data![0] = 0)))).toBe('ROUTE_LAYOUT')
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => void m.instructions.push({ ...jupiterIx(m) })))).toBe(
      'ROUTE_LAYOUT',
    )
    const none = withMessage(rawSolUsdc, (m) => {
      m.instructions = m.instructions.filter((i) => i !== jupiterIx(m))
    })
    expect(await reasonOf(none)).toBe('ROUTE_LAYOUT')
  })
})

describe('SW-01: lookup tables', () => {
  it('rejects an out-of-bounds lookup index', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      ;(
        m as unknown as { addressTableLookups: { writableIndexes: number[] }[] }
      ).addressTableLookups[0]!.writableIndexes[0] = 250
    })
    expect(await reasonOf(raw)).toBe('ALT')
  })

  it('rejects a table the reader did not return, and reports a failed read as ALT_FETCH', async () => {
    expect(await reasonOf(rawSolUsdc, { loader: async () => new Map() })).toBe('ALT')
    expect(
      await reasonOf(rawSolUsdc, {
        loader: async () => {
          throw new Error('rpc down')
        },
      }),
    ).toBe('ALT_FETCH')
  })

  it('rejects an address that occurs twice (a static key aliased by a lookup entry)', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      const usdcMintIdx = indexOfAddress(m, USDC_MINT) // lookup-loaded in this order
      expect(usdcMintIdx).toBeGreaterThanOrEqual(m.staticAccounts.length)
      appendAccount(m, USDC_MINT, false)
    })
    expect(await reasonOf(raw)).toBe('ALT')
  })

  it('device addendum: accepts creating the wallet’s USDC account when the mint is lookup-loaded', async () => {
    // A wallet without a USDC account gets an ATA create whose mint Jupiter loads from a lookup table. T-A5-03’s
    // verifier refused every such transaction ("uses an account loaded from a lookup table"), which fails closed for
    // any wallet that has never held USDC.
    const raw = withMessage(rawSolUsdc, (m) => {
      const mintIdx = indexOfAddress(m, USDC_MINT)
      const ataProgram = appendAccount(m, ASSOCIATED_TOKEN_PROGRAM, false)
      const k = (a: string) => m.staticAccounts.indexOf(a as Address)
      m.instructions.splice(2, 0, {
        accountIndices: [0, k(USDC_ATA), 0, indexOfAddress(m, USDC_MINT), k(SYSTEM_PROGRAM), k(TOKEN_PROGRAM)],
        data: new Uint8Array([1]),
        programAddressIndex: ataProgram,
      })
      expect(mintIdx).toBeGreaterThanOrEqual(0)
    })
    const v = await run(raw)
    expect(v.rentLamports).toBe(TOKEN_ACCOUNT_RENT_LAMPORTS)
  })

  it('rejects creating a token account for a mint that is not one of the swap’s', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      const ataProgram = appendAccount(m, ASSOCIATED_TOKEN_PROGRAM, false)
      const foreign = appendAccount(m, FOREIGN_MINT, false)
      const k = (a: string) => m.staticAccounts.indexOf(a as Address)
      m.instructions.push({
        accountIndices: [0, k(USDC_ATA), 0, foreign, k(SYSTEM_PROGRAM), k(TOKEN_PROGRAM)],
        data: new Uint8Array([1]),
        programAddressIndex: ataProgram,
      })
    })
    expect(await reasonOf(raw)).toBe('ATA')
  })
})

describe('SW-02: the request is bound to the order and the transaction', () => {
  it('rejects an order whose amount differs from what the user asked for', async () => {
    const asked = { ...rawSolUsdc, inAmount: '999999' }
    expect(await reasonOf(rawSolUsdc, { intentRaw: asked })).toBe('AMOUNT')
  })

  it('rejects a transaction whose wire input differs from the order (also in the shared layout)', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setU64(jupiterIx(m).data!, 8, 1_000_001n)))).toBe('AMOUNT')
    expect(await reasonOf(withMessage(rawUsdcSol, (m) => setU64(jupiterIx(m).data!, 9, 100_001n)))).toBe('AMOUNT')
  })

  it('rejects a quoted output far from the order, tolerates one unit of rounding', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setU64(jupiterIx(m).data!, 16, 70_000n)))).toBe('AMOUNT')
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setU64(jupiterIx(m).data!, 16, 59_680n)))).toBe('PASSED')
  })

  it('rejects an order for a different pair or a non-mainnet intent', async () => {
    expect(await reasonOf(rawSolUsdc, { intentRaw: rawUsdcSol })).toBe('INTENT')
    await expect(
      verifyOrderTransaction({
        intent: { ...intentFor(rawSolUsdc), clusterId: 'solana:devnet' },
        loadLookupTables: recordedTables,
        order: orderOf(rawSolUsdc),
      }),
    ).rejects.toMatchObject({ code: 'WRONG_CLUSTER' })
    expect(MAINNET_CLUSTER_ID).toBe('solana:mainnet')
  })
})

describe('SW-03: slippage, platform fee, positive slippage', () => {
  it('rejects an order above the user’s manual selection (the request cap alone is not enough)', async () => {
    expect(await reasonOf(rawSolUsdc, { manualSlippageBps: 10 })).toBe('SLIPPAGE') // order says 23 bps
    expect(await reasonOf(rawSolUsdc, { manualSlippageBps: 50 })).toBe('PASSED')
  })

  it('caps automatic slippage at 1% on the wire as well as in the JSON', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setU16(jupiterIx(m).data!, 24, 150)))).toBe('SLIPPAGE')
    expect(await reasonOf({ ...rawSolUsdc, slippageBps: 150 })).toBe('SLIPPAGE')
  })

  it('rejects a nonzero positive-slippage share', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setU16(jupiterIx(m).data!, 28, 50)))).toBe('POSITIVE_SLIPPAGE')
  })

  it('rejects a platform fee above the cap, different from the order, or to an unverified recipient', async () => {
    const above = withMessage({ ...rawSolUsdc, feeBps: 50 }, (m) => setU16(jupiterIx(m).data!, 26, 50))
    expect(await reasonOf(above)).toBe('FEE')
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setU16(jupiterIx(m).data!, 26, 3)))).toBe('FEE')
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => setJupAccount(m, 10, ATTACKER)))).toBe('FEE')
    expect(await reasonOf({ ...rawSolUsdc, feeMint: FOREIGN_MINT })).toBe('FEE')
  })

  it('computes the enforceable minimum with integer rounding that never overstates', () => {
    expect(enforceableMinimum({ feeOnOutput: false, platformFeeBps: 2, quotedOut: 59_679n, slippageBps: 23 })).toBe(
      59_541n,
    )
    expect(enforceableMinimum({ feeOnOutput: true, platformFeeBps: 2, quotedOut: 1_675_964n, slippageBps: 23 })).toBe(
      1_671_774n,
    )
    expect(enforceableMinimum({ feeOnOutput: true, platformFeeBps: 0, quotedOut: 10_001n, slippageBps: 100 })).toBe(
      9_900n,
    )
  })
})

describe('SW-06: compute budget must be explicit and bounded', () => {
  const cb = (m: MutableMessage) =>
    m.instructions.filter((i) => m.staticAccounts[i.programAddressIndex] === COMPUTE_BUDGET_PROGRAM)

  it('rejects a missing unit limit (no assumed 200,000 default)', async () => {
    const raw = withMessage(rawSolUsdc, (m) => {
      m.instructions = m.instructions.filter((i) => !(cb(m).includes(i) && i.data![0] === 2))
    })
    expect(await reasonOf(raw)).toBe('COMPUTE')
  })

  it('rejects a duplicate price, a zero price and a priority fee above the cap', async () => {
    expect(
      await reasonOf(
        withMessage(rawSolUsdc, (m) => void m.instructions.unshift({ ...cb(m).find((i) => i.data![0] === 3)! })),
      ),
    ).toBe('COMPUTE')
    expect(
      await reasonOf(withMessage(rawSolUsdc, (m) => setU64(cb(m).find((i) => i.data![0] === 3)!.data!, 1, 0n))),
    ).toBe('COMPUTE')
    expect(
      await reasonOf(
        withMessage(rawSolUsdc, (m) => setU64(cb(m).find((i) => i.data![0] === 3)!.data!, 1, 50_000_000_000n)),
      ),
    ).toBe('COMPUTE')
  })
})

describe('top-level instructions, signers and sponsorship', () => {
  it('rejects a fee payer that is not the wallet, a second signer, a pre-signed transaction, garbage', async () => {
    expect(await reasonOf(withMessage(rawSolUsdc, (m) => void (m.staticAccounts[0] = ATTACKER as Address)))).toBe(
      'SIGNERS',
    )
    expect(
      await reasonOf(withMessage(rawSolUsdc, (m) => void (m.header = { ...m.header, numSignerAccounts: 2 }))),
    ).toBe('SIGNERS')
    expect(await reasonOf(withMessage(rawSolUsdc, () => undefined, { [WALLET]: new Uint8Array(64).fill(9) }))).toBe(
      'SIGNERS',
    )
    expect(await reasonOf({ ...rawSolUsdc, transaction: 'not base64 !!!' })).toBe('DECODE')
    expect(await reasonOf({ ...rawSolUsdc, transaction: 'AAAA' })).toBe('DECODE')
  })

  it('does not sign a gas-sponsored order; it asks for more SOL instead', async () => {
    const raw = { ...rawSolUsdc, gasless: true, signatureFeePayer: 'gasTzr94Pmp4Gf8vknQnqxeYxdgwFjbgdJa4msYRpnB' }
    expect(await reasonOf(raw)).toBe('INSUFFICIENT_SOL_FEES')
  })

  it('rejects a System transfer to anyone but the wallet’s wrapped-SOL account, and an oversize wrap', async () => {
    const toAttacker = withMessage(rawSolUsdc, (m) => {
      const k = appendAccount(m, ATTACKER, true)
      const sys = m.instructions.find((i) => m.staticAccounts[i.programAddressIndex] === SYSTEM_PROGRAM)!
      sys.accountIndices![1] = k
    })
    expect(await reasonOf(toAttacker)).toBe('SYSTEM')
    const big = withMessage(rawSolUsdc, (m) => {
      m.instructions.find((i) => m.staticAccounts[i.programAddressIndex] === SYSTEM_PROGRAM)!.data =
        systemTransfer(2_000_000n)
    })
    expect(await reasonOf(big)).toBe('WRAP')
  })

  it('rejects an extra System transfer, an Assign, and an unknown program', async () => {
    const extra = withMessage(rawUsdcSol, (m) => {
      const sys = appendAccount(m, SYSTEM_PROGRAM, false)
      m.instructions.splice(2, 0, {
        accountIndices: [0, m.staticAccounts.indexOf(WSOL_ATA as Address)],
        data: systemTransfer(5_000_000n),
        programAddressIndex: sys,
      })
    })
    expect(await reasonOf(extra)).toBe('WRAP')
    const assign = withMessage(rawUsdcSol, (m) => {
      const sys = appendAccount(m, SYSTEM_PROGRAM, false)
      const data = new Uint8Array(36)
      new DataView(data.buffer).setUint32(0, 1, true)
      m.instructions.push({ accountIndices: [0], data, programAddressIndex: sys })
    })
    expect(await reasonOf(assign)).toBe('SYSTEM')
    const evil = withMessage(rawUsdcSol, (m) => {
      m.instructions.push({
        accountIndices: [0],
        data: new Uint8Array([1]),
        programAddressIndex: appendAccount(m, ATTACKER),
      })
    })
    expect(await reasonOf(evil)).toBe('PROGRAM')
  })

  it.each([
    ['Approve', 4],
    ['SetAuthority', 6],
    ['Transfer', 3],
    ['Burn', 8],
    ['TransferChecked', 12],
    ['ApproveChecked', 13],
  ])('rejects an SPL Token %s instruction', async (_name, kind) => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const attacker = appendAccount(m, ATTACKER, true)
      const token = m.staticAccounts.indexOf(TOKEN_PROGRAM as Address)
      m.instructions.push({
        accountIndices: [1, attacker, 0],
        data: new Uint8Array([kind, 1, 0, 0, 0, 0, 0, 0, 0, 6]),
        programAddressIndex: token,
      })
    })
    expect(await reasonOf(raw)).toBe('TOKEN')
  })

  it('rejects closing the wrapped-SOL account to anyone but the wallet', async () => {
    const raw = withMessage(rawUsdcSol, (m) => {
      const k = appendAccount(m, ATTACKER, true)
      const close = m.instructions.find((i) => m.staticAccounts[i.programAddressIndex] === TOKEN_PROGRAM)!
      close.accountIndices![1] = k
    })
    expect(await reasonOf(raw)).toBe('TOKEN')
  })
})

describe('assertSignedMatchesVerified', () => {
  const reason = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      return (e as SwapError).reason
    }
    return 'NO_ERROR'
  }

  it('accepts the same message with a filled wallet slot; rejects a changed message or wrong slots', async () => {
    const v = await run(rawSolUsdc)
    expect(reason(() => assertSignedMatchesVerified(fakeSign(v.transaction), v, WALLET))).toBe('NO_ERROR')
    const tampered = new Uint8Array(v.transaction.messageBytes)
    tampered[tampered.length - 1] = (tampered[tampered.length - 1]! + 1) & 0xff
    const mk = (messageBytes: Uint8Array, signatures: unknown) => ({ messageBytes, signatures }) as never
    expect(
      reason(() => assertSignedMatchesVerified(mk(tampered, { [WALLET]: new Uint8Array(64).fill(7) }), v, WALLET)),
    ).toBe('SIGNED_MISMATCH')
    const msg = new Uint8Array(v.transaction.messageBytes)
    expect(reason(() => assertSignedMatchesVerified(mk(msg, { [WALLET]: null }), v, WALLET))).toBe('SIGNED_MISMATCH')
    expect(reason(() => assertSignedMatchesVerified(mk(msg, { [WALLET]: new Uint8Array(64) }), v, WALLET))).toBe(
      'SIGNED_MISMATCH',
    )
    expect(
      reason(() => assertSignedMatchesVerified(mk(msg, { [ATTACKER]: new Uint8Array(64).fill(1) }), v, WALLET)),
    ).toBe('SIGNED_MISMATCH')
  })
})

describe('reason codes are shown with the message and carry no sensitive data', () => {
  it('appends only the code', async () => {
    try {
      await run(fixtures.orderSolUsdcMetis2 as unknown as RawOrder)
    } catch (e) {
      expect((e as SwapError).message).toBe(
        'This transaction did not pass the safety checks, so nothing was signed. Get a new quote and try again. Code: ADAPTER.',
      )
      expect((e as SwapError).message).not.toMatch(/[1-9A-HJ-NP-Za-km-z]{32,}/)
      return
    }
    throw new Error('expected a failure')
  })
})
