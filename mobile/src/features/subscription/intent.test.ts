import { createHash } from 'node:crypto'

import { getAddressDecoder } from '@solana/kit'
import { beforeEach, describe, expect, it } from 'vitest'

import { labelAddress } from '@/features/capital/test-keys'
import { ApiError } from '@/features/data/api'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import { PINNED_MINT } from './instructions'
import { ShowAgain } from '@/features/capital/wallet-flow'

import { checkInstructions, type PaymentInstructions } from './instructions'
import { AlreadyPaid, assertSnapshotLive, type PaySnapshot, resolveInstructions, verifyBody, type IntentDeps } from './intent'
import type { PaymentIntent } from './subscription-api'

const WALLET = labelAddress('intent payer')
const RECIPIENT = labelAddress('intent recipient')
// T-PD-14 P1.3: the build pins the payee; these tests pay this recipient.
beforeEach(() => {
  process.env.EXPO_PUBLIC_PAYEE_SHA256 = createHash('sha256').update(RECIPIENT, 'utf8').digest('hex')
})
const REF_A = getAddressDecoder().decode(new Uint8Array(32).fill(3))
const REF_B = getAddressDecoder().decode(new Uint8Array(32).fill(4))
const NOW = 1_800_000_000

async function body(reference: string) {
  return {
    amount: '12000000',
    amount_display: '12.00',
    auto_renew: false,
    decimals: 6,
    memo: `tradefolio.fi subscription ${reference}`,
    mint: PINNED_MINT,
    period_days: 30,
    recipient: RECIPIENT,
    recipient_token_account: await deriveAssociatedTokenAddress(RECIPIENT, PINNED_MINT),
    reference,
    reference_expires_ts: NOW + 1800,
    token_symbol: 'USDC',
  }
}

let saved: Map<string, string>
let asked: (string | null)[]
let intents: Record<string, PaymentIntent | ApiError>

function deps(): IntentDeps {
  return {
    instructions: async (reference) => {
      asked.push(reference)
      return body(reference ?? REF_B)
    },
    intent: async (reference) => {
      const i = intents[reference]
      if (!i || i instanceof ApiError) throw i ?? new ApiError(404, 'PAYMENT_INTENT_UNKNOWN', '')
      return i
    },
    nowSec: () => NOW,
    store: {
      clear: (w) => void saved.delete(w),
      get: (w) => saved.get(w) ?? null,
      set: (w, r) => void saved.set(w, r),
    },
    wallet: WALLET,
  }
}

const intent = (status: PaymentIntent['status'], over: Partial<PaymentIntent> = {}): PaymentIntent => ({
  expiresTs: NOW + 1800,
  paidTs: null,
  reference: REF_A,
  signature: null,
  status,
  ...over,
})

beforeEach(() => {
  saved = new Map()
  asked = []
  intents = {}
})

describe('T-PD-05 rule (a): one payment intent per purchase', () => {
  it('with no purchase in progress, asks for a new intent once and keeps its reference on the phone', async () => {
    const i = await resolveInstructions(deps())
    expect(asked).toEqual([null])
    expect(i.reference).toBe(REF_B)
    expect(saved.get(WALLET)).toBe(REF_B)
  })
  it('reuses a pending intent with ?reference= and never asks for a new one', async () => {
    saved.set(WALLET, REF_A)
    intents[REF_A] = intent('pending')
    const i = await resolveInstructions(deps())
    expect(asked).toEqual([REF_A])
    expect(i.reference).toBe(REF_A)
    expect(saved.get(WALLET)).toBe(REF_A)
  })
  it('a paid intent is never paid again: AlreadyPaid, no instructions asked for', async () => {
    saved.set(WALLET, REF_A)
    intents[REF_A] = intent('paid', { paidTs: NOW - 10, signature: '5'.repeat(88) })
    await expect(resolveInstructions(deps())).rejects.toBeInstanceOf(AlreadyPaid)
    expect(asked).toEqual([])
  })
  it('an expired intent, one about to expire, or one the server does not know is replaced by a new one', async () => {
    for (const i of [intent('expired'), intent('pending', { expiresTs: NOW + 30 }), new ApiError(404, 'PAYMENT_INTENT_UNKNOWN', '')]) {
      saved.set(WALLET, REF_A)
      intents[REF_A] = i
      asked = []
      const got = await resolveInstructions(deps())
      expect(asked).toEqual([null])
      expect(got.reference).toBe(REF_B)
      expect(saved.get(WALLET)).toBe(REF_B)
    }
  })
  it('T-PD-10 F3: an intent is used only with at least 300 seconds left', async () => {
    saved.set(WALLET, REF_A)
    intents[REF_A] = intent('pending', { expiresTs: NOW + 299 })
    asked = []
    expect((await resolveInstructions(deps())).reference).toBe(REF_B)
    saved.set(WALLET, REF_A)
    intents[REF_A] = intent('pending', { expiresTs: NOW + 301 })
    asked = []
    await resolveInstructions(deps())
    expect(asked).toEqual([REF_A])
  })
  it('if the intent cannot be read (network, 429 TOO_MANY_OPEN_PAYMENTS), the reference is kept and nothing new is asked for', async () => {
    for (const e of [new ApiError(0, 'NETWORK', ''), new ApiError(429, 'TOO_MANY_OPEN_PAYMENTS', '')]) {
      saved.set(WALLET, REF_A)
      intents[REF_A] = e
      asked = []
      await expect(resolveInstructions(deps())).rejects.toBe(e)
      expect(asked).toEqual([])
      expect(saved.get(WALLET)).toBe(REF_A)
    }
  })
  it('the verify body carries the reference of the intent the payment paid', () => {
    expect(verifyBody({ payment: { reference: REF_A }, signature: 'sig' })).toEqual({ reference: REF_A, signature: 'sig' })
    expect(() => verifyBody({ signature: 'sig' })).toThrow()
  })
})

describe('T-PD-14 P1.2: the purchase reviewed is the purchase signed', () => {
  async function snap(over: Partial<PaySnapshot> = {}): Promise<PaySnapshot> {
    const i = await checkInstructions(await body(REF_A), { nowSec: NOW, wallet: WALLET })
    return { ...i, cluster: 'solana:mainnet', wallet: WALLET, ...over }
  }
  const pending: PaymentIntent = { expiresTs: NOW + 1800, paidTs: null, reference: REF_A, signature: null, status: 'pending' }
  const now = { cluster: 'solana:mainnet', wallet: WALLET }
  it('passes when the live intent is still pending and equal to what was reviewed', async () => {
    const s = await snap()
    expect(() => assertSnapshotLive(s, pending, s, now)).not.toThrow()
  })
  it.each<[string, (s: PaySnapshot) => [PaySnapshot, PaymentIntent, PaymentInstructions, { cluster: string; wallet: string }]]>([
    ['the intent is paid', (s) => [s, { ...pending, status: 'paid' }, s, now]],
    ['the intent expired', (s) => [s, { ...pending, status: 'expired' }, s, now]],
    ['another reference', (s) => [s, { ...pending, reference: REF_B }, s, now]],
    ['another expiry', (s) => [s, { ...pending, expiresTs: NOW + 60 }, s, now]],
    ['another amount', (s) => [s, pending, { ...s, amount: 11_000_000n }, now]],
    ['another recipient', (s) => [s, pending, { ...s, recipient: labelAddress('other') }, now]],
    ['another token account', (s) => [s, pending, { ...s, recipientTokenAccount: labelAddress('other ata') }, now]],
    ['another mint', (s) => [s, pending, { ...s, mint: labelAddress('other mint') }, now]],
    ['another wallet now', (s) => [s, pending, s, { ...now, wallet: labelAddress('switched') }]],
    ['another cluster now', (s) => [s, pending, s, { ...now, cluster: 'solana:devnet' }]],
  ])('refuses, back to review: %s', async (_n, make) => {
    const [s, live, liveI, n] = make(await snap())
    expect(() => assertSnapshotLive(s, live, liveI, n)).toThrow(ShowAgain)
  })
})
