import { createHash } from 'node:crypto'

import {
  type Address,
  getAddressDecoder,
  getCompiledTransactionMessageDecoder,
  getCompiledTransactionMessageEncoder,
  getU64Decoder,
  getUtf8Decoder,
} from '@solana/kit'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  COMPUTE_BUDGET_PROGRAM,
  PAY_UNIT_LIMIT,
  unitLimitData,
  unitPriceData,
  UNIT_PRICE_MICROLAMPORTS,
} from '@/features/capital/compute-budget'
import { labelAddress, labelBlockhash } from '@/features/capital/test-keys'
import { TxShapeError } from '@/features/capital/tx-shape'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import {
  checkInstructions,
  MAX_PRICE_BASE_UNITS,
  PaymentStopped,
  PINNED_MINT,
} from './instructions'
import {
  ASSOCIATED_TOKEN_PROGRAM,
  assertPaymentShape,
  buildPaymentTransaction,
  MEMO_PROGRAM,
  SYSTEM_PROGRAM,
  TOKEN_PROGRAM,
} from './payment-tx'

const WALLET = labelAddress('payer wallet')
const RECIPIENT = labelAddress('recipient owner')
// T-PD-14 P1.3: the build pins the payee; these tests pay this recipient.
beforeEach(() => {
  process.env.EXPO_PUBLIC_PAYEE_SHA256 = createHash('sha256').update(RECIPIENT, 'utf8').digest('hex')
})
const REFERENCE = getAddressDecoder().decode(new Uint8Array(32).fill(9))
const NOW = 1_800_000_000
const LIFETIME = { blockhash: labelBlockhash('pay'), lastValidBlockHeight: 500n }

async function raw(over: Record<string, unknown> = {}) {
  return {
    amount: '12000000',
    amount_display: '12.00',
    auto_renew: false,
    decimals: 6,
    memo: `tradefolio.fi subscription ${REFERENCE}`,
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    period_days: 30,
    recipient: RECIPIENT,
    recipient_token_account: await deriveAssociatedTokenAddress(RECIPIENT, PINNED_MINT),
    reference: REFERENCE,
    reference_expires_ts: NOW + 3600,
    solana_pay_url: 'solana:x',
    token_symbol: 'USDC',
    ...over,
  }
}

const check = async (over: Record<string, unknown> = {}) => checkInstructions(await raw(over), { nowSec: NOW, wallet: WALLET })

describe('the payment instructions from the backend (criteria 3 and 7)', () => {
  it('are accepted only for the pinned USDC mint, 6 decimals, a price at or under the ceiling, 30 days, no renewal', async () => {
    const i = await check()
    expect(i).toMatchObject({ amount: 12_000_000n, decimals: 6, mint: PINNED_MINT, priceText: '12 USDC', reference: REFERENCE })
    expect(PINNED_MINT).toBe('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
    expect(MAX_PRICE_BASE_UNITS).toBe(12_000_000n)
  })
  it.each([
    ['another mint', { mint: labelAddress('fake usdc') }, 'mint'],
    ['another token symbol', { token_symbol: 'USDT' }, 'token'],
    ['another number of decimals', { decimals: 9 }, 'decimals'],
    ['a price above the ceiling', { amount: '12000001' }, 'amount'],
    ['a zero price', { amount: '0' }, 'amount'],
    ['a price that is not a whole number', { amount: '12.5' }, 'amount'],
    ['a displayed price that differs from the amount', { amount_display: '1.20' }, 'amount display'],
    ['no reference', { reference: undefined }, 'reference'],
    ['a reference that is not 32 bytes', { reference: '1111' }, 'reference'],
    ['a memo without the reference', { memo: 'tradefolio.fi subscription' }, 'memo'],
    ['a memo with something else in it', { memo: `tradefolio.fi subscription ${REFERENCE} and more` }, 'memo'],
    ['an automatic renewal', { auto_renew: true }, 'renewal'],
    ['another period', { period_days: 31 }, 'period'],
    ['an expired reference', { reference_expires_ts: NOW }, 'expired'],
    ['a recipient token account that is not the recipient’s USDC account', { recipient_token_account: labelAddress('other ata') }, 'recipient token account'],
    ['the payer as recipient', { recipient: WALLET }, 'recipient'],
  ])('are refused before anything is built when they have %s', async (_name, over, detail) => {
    await expect(check(over)).rejects.toThrow(new PaymentStopped(detail))
  })
  it.each([
    ['the System program', SYSTEM_PROGRAM],
    ['the Token program', TOKEN_PROGRAM],
    ['the Token-2022 program', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'],
    ['the Associated Token program', ASSOCIATED_TOKEN_PROGRAM],
    ['the Memo program', MEMO_PROGRAM],
    ['the Compute Budget program', 'ComputeBudget111111111111111111111111111111'],
    ['the USDC mint', PINNED_MINT],
  ])('T-PD-10 F5: are refused when the recipient is %s (the money would be stranded)', async (_name, recipient) => {
    await expect(
      check({ recipient, recipient_token_account: await deriveAssociatedTokenAddress(recipient, PINNED_MINT) }),
    ).rejects.toThrow(new PaymentStopped('recipient'))
  })
})

describe('the payment transaction (criterion 3)', () => {
  async function built() {
    const i = await check()
    const source = await deriveAssociatedTokenAddress(WALLET, PINNED_MINT)
    return { b: await buildPaymentTransaction({ instructions: i, lifetime: LIFETIME, wallet: WALLET }), i, source }
  }

  it('decodes to exactly: an idempotent create of the recipient USDC account, one transferChecked of the price, one memo', async () => {
    const { b, i, source } = await built()
    const m = getCompiledTransactionMessageDecoder().decode(b.messageBytes) as unknown as {
      header: { numSignerAccounts: number; numReadonlySignerAccounts: number }
      staticAccounts: string[]
      lifetimeToken: string
      instructions: { programAddressIndex: number; accountIndices?: number[]; data?: Uint8Array }[]
      addressTableLookups?: unknown[]
    }
    const keys = m.staticAccounts
    expect(keys[0]).toBe(WALLET) // fee payer
    expect(m.header.numSignerAccounts).toBe(1) // the wallet is the only signer
    expect(m.lifetimeToken).toBe(LIFETIME.blockhash)
    expect(m.addressTableLookups ?? []).toEqual([])
    // T-PD-12: our own unit limit and price first.
    expect(m.instructions).toHaveLength(5)
    const [limit, price, create, transfer, memo] = m.instructions.map((ix) => ({
      accounts: (ix.accountIndices ?? []).map((k) => keys[k]),
      data: ix.data ?? new Uint8Array(),
      program: keys[ix.programAddressIndex],
    }))

    expect([limit!.program, price!.program]).toEqual([COMPUTE_BUDGET_PROGRAM, COMPUTE_BUDGET_PROGRAM])
    expect([limit!.accounts, price!.accounts]).toEqual([[], []])
    expect(limit!.data).toEqual(unitLimitData(PAY_UNIT_LIMIT))
    expect(price!.data).toEqual(unitPriceData(UNIT_PRICE_MICROLAMPORTS))

    expect(create!.program).toBe('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
    expect(create!.accounts).toEqual([WALLET, i.recipientTokenAccount, RECIPIENT, PINNED_MINT, SYSTEM_PROGRAM, TOKEN_PROGRAM])
    expect([...create!.data]).toEqual([1]) // CreateIdempotent

    expect(transfer!.program).toBe('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
    expect(transfer!.accounts).toEqual([source, PINNED_MINT, i.recipientTokenAccount, WALLET])
    expect(transfer!.data[0]).toBe(12) // TransferChecked
    expect(getU64Decoder().decode(transfer!.data.slice(1, 9))).toBe(12_000_000n)
    expect(transfer!.data[9]).toBe(6)
    expect(transfer!.data).toHaveLength(10)

    expect(memo!.program).toBe('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
    expect(memo!.accounts).toEqual([])
    expect(getUtf8Decoder().decode(memo!.data)).toBe(`tradefolio.fi subscription ${REFERENCE}`)

    // No System transfer, no other program, nothing else.
    expect(new Set(m.instructions.map((ix) => keys[ix.programAddressIndex]))).toEqual(
      new Set([COMPUTE_BUDGET_PROGRAM, ASSOCIATED_TOKEN_PROGRAM, TOKEN_PROGRAM, MEMO_PROGRAM]),
    )
    expect(Object.keys(b.transaction.signatures)).toEqual([WALLET])
    expect(b.transaction.signatures[WALLET as Address]).toBeNull()
  })

  type M = {
    staticAccounts: string[]
    header: Record<string, number>
    instructions: { programAddressIndex: number; accountIndices?: number[]; data?: Uint8Array }[]
  }
  async function tampered(mutate: (m: M) => void) {
    const { b, i, source } = await built()
    const m = structuredClone(getCompiledTransactionMessageDecoder().decode(b.messageBytes)) as unknown as M
    mutate(m)
    const bytes = new Uint8Array(getCompiledTransactionMessageEncoder().encode(m as never))
    return () => assertPaymentShape(bytes, { instructions: i, source, wallet: WALLET })
  }

  it.each([
    ['a larger amount', (m: M) => (m.instructions[3]!.data![1] = 0xff), 'transfer data'],
    ['other decimals', (m: M) => (m.instructions[3]!.data![9] = 9), 'transfer data'],
    ['a plain transfer instead of transferChecked', (m: M) => (m.instructions[3]!.data![0] = 3), 'transfer data'],
    ['another memo', (m: M) => (m.instructions[4]!.data = new TextEncoder().encode('tradefolio.fi subscription x')), 'memo'],
    ['a missing memo', (m: M) => void m.instructions.pop(), 'not exactly three instructions'],
    ['a fourth instruction', (m: M) => void m.instructions.push({ ...m.instructions[4]! }), 'not exactly three instructions'],
    [
      'the transfer pointed at another account',
      (m: M) => {
        const idx = m.instructions[3]!.accountIndices![2]!
        m.staticAccounts[idx] = labelAddress('attacker ata')
      },
      'transfer accounts',
    ],
  ])('refuses %s', async (_name, mutate, detail) => {
    expect(await tampered(mutate)).toThrow(new TxShapeError(detail))
  })

  it('refuses another fee payer', async () => {
    const check2 = await tampered((m) => {
      m.staticAccounts[0] = labelAddress('sponsor')
    })
    expect(check2).toThrow(TxShapeError)
  })
})
