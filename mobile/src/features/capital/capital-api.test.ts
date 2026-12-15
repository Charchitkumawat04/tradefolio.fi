import { describe, expect, it } from 'vitest'

import { ApiError } from '@/features/data/api'

import {
  capitalIsPermanent,
  checkChallenge,
  isCapitalNotCommitted,
  isReplayCode,
  parseCapital,
  parseChallenge,
  parseJourneys,
} from './capital-api'
import { killSwitchLine } from './memo-tx'
import { labelAddress } from './test-keys'

const WALLET = labelAddress('capital wallet')
const NONCE = '0123456789abcdef0123456789abcdef'

function memo(journey: number, kill?: string) {
  return [
    'tradefolio.fi paper capital commitment',
    `Wallet: ${WALLET}`,
    `Journey: ${journey}`,
    'Capital: 1,000.00 USD (virtual)',
    'This commits virtual capital. It moves no funds. It cannot be changed.',
    ...(kill ? [kill] : []),
    'Chain ID: mainnet',
    `Nonce: ${NONCE}`,
    'Issued At: 2026-12-15T02:00:00.000Z',
    'Expires At: 2026-12-15T02:15:00.000Z',
  ].join('\n')
}

function challenge(over: Record<string, unknown> = {}) {
  const m = memo(1)
  return {
    amount_micro_usd: 1_000_000_000,
    ends_journey: null,
    expires_ts: 1_800_000_900,
    form: 'memo_tx',
    journey: 1,
    memo: m,
    message: m,
    message_sha256: 'ab'.repeat(32),
    nonce: NONCE,
    ...over,
  }
}

describe('GET /v1/paper/capital', () => {
  it('reads a committed account and the policy', () => {
    const c = parseCapital({
      address: WALLET,
      amount_micro_usd: 2_500_000_000,
      committed: true,
      committed_ts: 1_800_000_615,
      journey: 2,
      legacy: false,
      policy: { form: 'memo_tx', max_micro_usd: 1_000_000_000_000, min_micro_usd: 100_000_000, required: false },
      signature_verified: false,
      tx_signature: '5'.repeat(88),
    })
    expect(c).toMatchObject({ amountMicroUsd: 2_500_000_000, committed: true, journey: 2, legacy: false })
    expect(c.policy).toEqual({ maxMicroUsd: 1_000_000_000_000, minMicroUsd: 100_000_000 })
  })
  it('reads an account with nothing committed', () => {
    const c = parseCapital({
      address: WALLET,
      amount_micro_usd: null,
      committed: false,
      committed_ts: null,
      journey: null,
      legacy: false,
      policy: { form: 'memo_tx', max_micro_usd: 1_000_000_000_000, min_micro_usd: 100_000_000, required: true },
      signature_verified: false,
      tx_signature: null,
    })
    expect(c.committed).toBe(false)
    expect(c.journey).toBeNull()
  })
  it('refuses a shape it does not know', () => {
    expect(() => parseCapital({ committed: 'yes' })).toThrow(ApiError)
    expect(() => parseCapital({ committed: true, journey: 1 })).toThrow(ApiError)
  })
})

describe('the challenge, checked before the note is shown or signed', () => {
  const expectFirst = { amountMicroUsd: 1_000_000_000, endsJourney: null, journey: 1, wallet: WALLET }
  it('accepts the backend message for this wallet, journey and amount', () => {
    const c = checkChallenge(parseChallenge(challenge()), expectFirst, 1_800_000_000)
    expect(c.memo).toBe(memo(1))
  })
  it.each([
    ['memo and message differ', { memo: `${memo(1)} ` }],
    ['another journey', { journey: 2 }],
    ['another amount', { amount_micro_usd: 2_000_000_000 }],
    ['the signed-message form', { form: 'message' }],
    ['a nonce the message does not carry', { nonce: 'f'.repeat(32) }],
  ])('refuses %s', (_name, over) => {
    expect(() => checkChallenge(parseChallenge(challenge(over)), expectFirst, 1_800_000_000)).toThrow()
  })
  it('refuses an expired challenge', () => {
    expect(() => checkChallenge(parseChallenge(challenge()), expectFirst, 1_800_000_900)).toThrow('expired')
  })
  it('for the kill switch, requires the journey it ends', () => {
    const m = memo(3, killSwitchLine(2, 3))
    const c = parseChallenge(challenge({ ends_journey: 2, journey: 3, memo: m, message: m }))
    expect(checkChallenge(c, { ...expectFirst, endsJourney: 2, journey: 3 }, 1_800_000_000).journey).toBe(3)
    expect(() => checkChallenge(c, { ...expectFirst, endsJourney: 1, journey: 3 }, 1_800_000_000)).toThrow()
  })
})

describe('refusals of the commit', () => {
  it('retries what can change: not found yet, not final yet, RPC down, rate limit, network, sign-in ended', () => {
    for (const e of [
      new ApiError(404, 'TX_NOT_FOUND', ''),
      new ApiError(409, 'TX_NOT_FINALIZED', ''),
      new ApiError(503, 'RPC_UNAVAILABLE', ''),
      new ApiError(503, 'RPC_NOT_CONFIGURED', ''),
      new ApiError(429, 'RATE_LIMITED', ''),
      new ApiError(0, 'NETWORK', ''),
      new ApiError(401, 'UNAUTHORIZED', ''),
      new ApiError(0, 'STALE_SESSION', ''),
      // T-PD-05: a kill switch that keeps losing races answers 409 CONFLICT; the same body is retried and is idempotent.
      new ApiError(409, 'CONFLICT', ''),
      new ApiError(503, 'RPC_DISAGREEMENT', ''),
    ])
      expect(capitalIsPermanent(e)).toBe(false)
  })
  it('treats the rest of the 4xx contract errors as final', () => {
    for (const code of ['MEMO_MISMATCH', 'TX_EXTRA_INSTRUCTION', 'TX_WRONG_SIGNER', 'TX_FAILED', 'CAPITAL_NONCE_EXPIRED', 'TX_TOO_OLD'])
      expect(capitalIsPermanent(new ApiError(422, code, ''))).toBe(true)
  })
  it('knows the replay codes that may mean "already recorded"', () => {
    expect(isReplayCode(new ApiError(409, 'CAPITAL_NONCE_USED', ''))).toBe(true)
    expect(isReplayCode(new ApiError(409, 'TX_ALREADY_USED', ''))).toBe(true)
    expect(isReplayCode(new ApiError(409, 'CAPITAL_ALREADY_COMMITTED', ''))).toBe(true)
    expect(isReplayCode(new ApiError(422, 'MEMO_MISMATCH', ''))).toBe(false)
  })
  it('recognises 409 CAPITAL_NOT_COMMITTED on an order', () => {
    expect(isCapitalNotCommitted(new ApiError(409, 'CAPITAL_NOT_COMMITTED', ''))).toBe(true)
    expect(isCapitalNotCommitted(new ApiError(409, 'POSITION_ALREADY_OPEN', ''))).toBe(false)
    expect(isCapitalNotCommitted(new Error('x'))).toBe(false)
  })
})

describe('GET /v1/paper/journeys', () => {
  it('reads ended journeys, newest first', () => {
    const j = parseJourneys({
      address: WALLET,
      current_journey: 2,
      journeys: [
        {
          capital_micro_usd: 1_000_000_000,
          ended_ts: 1_800_100_000,
          fees_paid_micro_usd: 1,
          final_cash_micro_usd: 874_200_000,
          final_equity_micro_usd: 874_200_000,
          journey: 1,
          orders_open_at_end: 0,
          orders_total: 14,
          realized_pnl_micro_usd: -125_800_000,
          started_ts: 1_800_000_000,
        },
      ],
    })
    expect(j.current).toBe(2)
    expect(j.journeys[0]).toMatchObject({ endedTs: 1_800_100_000, finalEquityMicroUsd: 874_200_000, journey: 1, ordersTotal: 14 })
  })
})
