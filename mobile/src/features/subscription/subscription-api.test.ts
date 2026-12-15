import { describe, expect, it } from 'vitest'

import { ApiError } from '@/features/data/api'

import {
  effectiveEntitlement,
  isPayReplay,
  parseEntitlement,
  parseIntent,
  parseRemembered,
  payBackendVerdict,
  payIsPermanent,
  type RememberedEntitlement,
  serverSeconds,
} from './subscription-api'

const NOW = 1_800_000_000

describe('GET /v1/subscription', () => {
  it('reads an active paid entitlement', () => {
    expect(parseEntitlement({ active: true, address: 'a', payments_open: true, source: 'PAYMENT', until_ts: NOW + 100 })).toEqual({
      active: true,
      paymentsOpen: true,
      source: 'PAYMENT',
      until: NOW + 100,
    })
  })
  it('reads the allow-list (no end date) and an ended one', () => {
    expect(parseEntitlement({ active: true, payments_open: false, source: 'ALLOWLIST', until_ts: null }).until).toBeNull()
    expect(parseEntitlement({ active: false, payments_open: true, source: null, until_ts: NOW - 5 })).toMatchObject({ active: false, until: NOW - 5 })
  })
  it('refuses a shape it does not know', () => {
    expect(() => parseEntitlement({ active: 'yes' })).toThrow(ApiError)
    expect(() => parseEntitlement({ active: true, payments_open: true, source: 'GIFT', until_ts: 1 })).toThrow(ApiError)
  })
})

describe('T-PD-10 F9: offline access is bounded by the server time of the last answer', () => {
  const r: RememberedEntitlement = { active: true, seenTs: NOW, until: NOW + 30 * 86_400 }
  const offline = { data: undefined, error: true }
  it('an answer kept in memory while the latest read failed counts as offline: the same bounds apply', () => {
    const stale = { data: { active: true, paymentsOpen: true, source: 'PAYMENT' as const, until: r.until }, error: true }
    expect(effectiveEntitlement(stale, r, NOW + 72 * 3600 + 1)).toBe('error')
    expect(effectiveEntitlement(stale, r, NOW - 1)).toBe('error')
    expect(effectiveEntitlement(stale, r, NOW + 60)).toEqual({ active: true, until: r.until })
  })
  it('refused when the clock is before the last answer (set back)', () => {
    expect(effectiveEntitlement(offline, r, NOW - 1)).toBe('error')
    expect(effectiveEntitlement(offline, r, NOW)).toEqual({ active: true, until: r.until })
  })
  it('offline grace ends 72 hours after the last answer, even before the end date', () => {
    expect(effectiveEntitlement(offline, r, NOW + 72 * 3600)).toEqual({ active: true, until: r.until })
    expect(effectiveEntitlement(offline, r, NOW + 72 * 3600 + 1)).toBe('error')
  })
  it('the server time comes from the answer\'s Date header; without one, the phone\'s time at receipt', () => {
    expect(serverSeconds('Tue, 15 Dec 2026 06:00:00 GMT', 1)).toBe(Date.UTC(2026, 11, 15, 6) / 1000)
    expect(serverSeconds(null, 1234)).toBe(1234)
    expect(serverSeconds('not a date', 1234)).toBe(1234)
  })
  it('a remembered answer without its time (written before this change) or with a bad one is not used', () => {
    expect(parseRemembered(JSON.stringify({ active: true, until: NOW + 10 }))).toBeNull()
    expect(parseRemembered(JSON.stringify({ active: true, seenTs: 'x', until: NOW + 10 }))).toBeNull()
    expect(parseRemembered('{oops')).toBeNull()
    expect(parseRemembered(JSON.stringify(r))).toEqual(r)
  })
})

describe('the entitlement the plan and diary follow (criterion 6)', () => {
  const remembered: RememberedEntitlement = { active: true, seenTs: NOW - 60, until: NOW + 3600 }
  it('is the backend answer when there is one', () => {
    expect(effectiveEntitlement({ data: { active: false, paymentsOpen: true, source: null, until: null }, error: false }, remembered, NOW)).toEqual({
      active: false,
      until: null,
    })
  })
  it('is undefined while the first answer is not in', () => {
    expect(effectiveEntitlement({ data: undefined, error: false }, null, NOW)).toBeUndefined()
  })
  it('offline, a paid user keeps access until the remembered end date, and not after', () => {
    expect(effectiveEntitlement({ data: undefined, error: true }, remembered, NOW)).toEqual({ active: true, until: NOW + 3600 })
    expect(effectiveEntitlement({ data: undefined, error: true }, remembered, NOW + 3600)).toBe('error')
  })
  it('offline with nothing remembered, or remembered without an end date, is "could not check"', () => {
    expect(effectiveEntitlement({ data: undefined, error: true }, null, NOW)).toBe('error')
    expect(effectiveEntitlement({ data: undefined, error: true }, { active: true, seenTs: NOW, until: null }, NOW)).toBe('error')
  })
})

describe('refusals of a sent payment', () => {
  it('retries what can change and never treats it as refused', () => {
    for (const e of [
      new ApiError(404, 'TX_NOT_FOUND', ''),
      new ApiError(409, 'TX_NOT_FINALIZED', ''),
      new ApiError(503, 'RPC_UNAVAILABLE', ''),
      new ApiError(503, 'RPC_DISAGREEMENT', ''),
      new ApiError(503, 'PAYMENTS_MISCONFIGURED', ''),
      new ApiError(403, 'PAYMENTS_NOT_OPEN', ''),
      new ApiError(409, 'CONFLICT', ''),
      new ApiError(429, 'RATE_LIMITED', ''),
      new ApiError(401, 'UNAUTHORIZED', ''),
      new ApiError(0, 'NETWORK', ''),
    ])
      expect(payIsPermanent(e)).toBe(false)
  })
  it('treats the contract refusals as final', () => {
    for (const code of ['AMOUNT_TOO_LOW', 'WRONG_TOKEN', 'WRONG_RECIPIENT', 'WRONG_PAYER', 'REFERENCE_EXPIRED', 'REFERENCE_ALREADY_PAID', 'TX_FAILED', 'TX_TOO_OLD', 'AMBIGUOUS_PAYMENT'])
      expect(payIsPermanent(new ApiError(422, code, ''))).toBe(true)
  })
  it('knows the codes that may mean "already granted for this signature"', () => {
    expect(isPayReplay(new ApiError(409, 'SIGNATURE_ALREADY_REDEEMED', ''))).toBe(true)
    expect(isPayReplay(new ApiError(409, 'REFERENCE_ALREADY_PAID', ''))).toBe(true)
    expect(isPayReplay(new ApiError(422, 'WRONG_TOKEN', ''))).toBe(false)
  })
  it('T-PD-10 F1: only 404 TX_NOT_FOUND and 422 TX_FAILED are the backend agreeing that nothing was paid', () => {
    expect(payBackendVerdict(new ApiError(404, 'TX_NOT_FOUND', ''))).toBe('not-found')
    expect(payBackendVerdict(new ApiError(422, 'TX_FAILED', ''))).toBe('failed')
    for (const e of [
      new ApiError(409, 'TX_NOT_FINALIZED', ''),
      new ApiError(503, 'RPC_DISAGREEMENT', ''),
      new ApiError(0, 'NETWORK', ''),
      new ApiError(422, 'REFERENCE_EXPIRED', ''),
      new ApiError(500, 'TX_NOT_FOUND', ''),
      new Error('TX_NOT_FOUND'),
    ])
      expect(payBackendVerdict(e)).toBeNull()
  })
})

describe('GET /v1/subscription/payment-intents/{reference}', () => {
  it('reads pending, paid and expired', () => {
    expect(parseIntent({ expires_ts: NOW, paid_ts: null, reference: 'r', signature: null, status: 'pending' }).status).toBe('pending')
    expect(parseIntent({ expires_ts: NOW, paid_ts: NOW, reference: 'r', signature: 's'.repeat(88), status: 'paid' })).toMatchObject({
      signature: 's'.repeat(88),
      status: 'paid',
    })
    expect(() => parseIntent({ status: 'maybe' })).toThrow(ApiError)
  })
})
