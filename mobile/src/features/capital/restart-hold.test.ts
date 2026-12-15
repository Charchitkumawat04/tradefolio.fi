// T-PD-22: the app side of the T-PD-21 hold (docs/handoffs/T-PD-21.md). A challenge or commit answered 409
// RESTART_FEE_UNMATCHED shows the held receipt, never a quote, a pay button or a connection error; and the journey the
// server names (`current_journey`) is said instead of "the earlier journey continues".

import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'

import { capitalApi, capitalIsPermanent, currentJourneyOf, heldRestart, isReplayCode } from './capital-api'
import { commitView, heldRestartView, journeyNowLine } from './commit-copy'
import { parsePendingTx } from './pending-tx'
import { labelAddress } from './test-keys'

const RECEIPT = labelAddress('held receipt')
const WALLET = labelAddress('hold wallet')

/** The challenge's 409 exactly as the T-PD-21 contract note gives it. */
const HELD_BODY = {
  code: 'RESTART_FEE_UNMATCHED',
  current_journey: 1,
  message: '…do not pay again. Contact support with its signature.',
  signature: RECEIPT,
  unmatched_fee: { amount: '5.00', base_units: '5000000', signature: RECEIPT },
}

afterEach(() => vi.unstubAllGlobals())

function stubFetch(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' }, status })),
  )
}

describe('the challenge answers 409 RESTART_FEE_UNMATCHED', () => {
  it('is read as a hold with the receipt and the journey in force, not as a quote', async () => {
    stubFetch(409, HELD_BODY)
    const e = await capitalApi.challenge('token', { amountMicroUsd: 1_000_000_000, restart: true }).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ApiError)
    expect(heldRestart(e)).toEqual({ currentJourney: 1, signature: RECEIPT })
    // The server's own message is never kept (review A09).
    expect((e as ApiError).details).not.toHaveProperty('message')
  })

  it('is never shown as a connection error', async () => {
    stubFetch(409, HELD_BODY)
    const e = await capitalApi.challenge('token', { amountMicroUsd: 1_000_000_000, restart: true }).catch((x: unknown) => x)
    expect(plainApiError(e)).not.toMatch(/connection|reach/i)
    expect(heldRestart(e)).not.toBeNull()
  })

  it('a hold with unreadable fields is still a hold (no receipt, no journey), never a quote', () => {
    const e = new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, { signature: 'not a signature', current_journey: '1' })
    expect(heldRestart(e)).toEqual({ currentJourney: null, signature: null })
    expect(heldRestart(new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x'))).toEqual({ currentJourney: null, signature: null })
  })

  it('takes the receipt from unmatched_fee when the top-level signature is missing', () => {
    const e = new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, { unmatched_fee: { signature: RECEIPT } })
    expect(heldRestart(e)?.signature).toBe(RECEIPT)
  })

  it('other answers are not holds', () => {
    expect(heldRestart(new ApiError(409, 'CAPITAL_ALREADY_COMMITTED', 'x', null, HELD_BODY))).toBeNull()
    expect(heldRestart(new ApiError(422, 'RESTART_FEE_UNMATCHED', 'x', null, HELD_BODY))).toBeNull()
    expect(heldRestart(new Error('x'))).toBeNull()
  })

  it('on the commit it is a permanent refusal and not a replay (the flow keeps the receipt, offers Check again)', () => {
    const e = new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, HELD_BODY)
    expect(capitalIsPermanent(e)).toBe(true)
    expect(isReplayCode(e)).toBe(false)
  })
})

describe('current_journey', () => {
  it('is read from the 409 answers that carry it, and only as a positive integer', () => {
    expect(currentJourneyOf(new ApiError(409, 'RESTART_FEE_UNMATCHED', 'x', null, { current_journey: 2 }))).toBe(2)
    expect(currentJourneyOf(new ApiError(409, 'CAPITAL_ALREADY_COMMITTED', 'x', null, { current_journey: 2 }))).toBe(2)
    expect(currentJourneyOf(new ApiError(409, 'CAPITAL_NONCE_USED', 'x', null, { current_journey: 3 }))).toBe(3)
    expect(currentJourneyOf(new ApiError(409, 'CAPITAL_NONCE_USED', 'x', null, { current_journey: 0 }))).toBeNull()
    expect(currentJourneyOf(new ApiError(409, 'CAPITAL_NONCE_USED', 'x', null, { current_journey: 1.5 }))).toBeNull()
    expect(currentJourneyOf(new ApiError(409, 'CAPITAL_NONCE_USED', 'x'))).toBeNull()
    expect(currentJourneyOf(new ApiError(422, 'TX_FAILED', 'x', null, { current_journey: 2 }))).toBeNull()
  })

  it('travels from a lost-race commit answer through the request layer', async () => {
    stubFetch(409, { code: 'CAPITAL_ALREADY_COMMITTED', current_journey: 2, message: 'x' })
    const e = await capitalApi.commit('token', { nonce: 'n'.repeat(32), txSignature: RECEIPT }).catch((x: unknown) => x)
    expect(currentJourneyOf(e)).toBe(2)
  })
})

describe('the held-receipt state', () => {
  const ALL = (v: { title: string; body: string }) => `${v.title} ${v.body}`

  it('from the challenge: do not pay again, keep the receipt, the journey in force; no refund promise', () => {
    const v = heldRestartView({ currentJourney: 1, ended: 1, signature: RECEIPT })
    expect(v.title).toBe('Restart not recorded. Do not pay again.')
    expect(v.body).toContain('received a restart fee from this wallet')
    expect(v.body).toContain('not matched it to a journey yet')
    expect(v.body).toContain('it is your receipt')
    expect(v.body).toContain('Journey 1 continues.')
    expect(ALL(v)).not.toMatch(/refund|money back|returned to you/i)
  })

  it('after another receipt won journey 2, it says journey 2, not that journey 1 continues', () => {
    const v = heldRestartView({ currentJourney: 2, ended: 1, signature: RECEIPT })
    expect(v.body).toContain('Journey 2 is your current journey.')
    expect(v.body).not.toContain('Journey 1 continues')
  })

  it('without a readable receipt or journey it still says do not pay again, and asserts no journey', () => {
    const v = heldRestartView({ currentJourney: null, ended: 1, signature: null })
    expect(v.title).toContain('Do not pay again')
    expect(v.body).not.toContain('below')
    expect(v.body).not.toMatch(/Journey \d/)
  })

  it('the same title as a held commit (the paid refusal on the commit path)', () => {
    const c = commitView(
      { notSent: null, refusedCode: 'RESTART_FEE_UNMATCHED', status: 'refused' },
      { currentJourney: 1, endsJourney: 1, fee: 'paid' },
    )
    expect(c.refused?.title).toBe(heldRestartView({ currentJourney: 1, ended: 1, signature: RECEIPT }).title)
    expect(c.refusedAction).toBe('check-again')
    expect(c.button).toBe(false)
  })
})

describe('the commit refusal uses current_journey instead of "the earlier journey continues"', () => {
  const refused = (code: string, currentJourney: number | null | undefined, fee: 'paid' | 'free', endsJourney: number | null) =>
    commitView({ notSent: null, refusedCode: code, status: 'refused' }, { currentJourney, endsJourney, fee })

  it('paid restart of journey 1 held while journey 1 is in force: "Journey 1 continues."', () => {
    expect(refused('RESTART_FEE_UNMATCHED', 1, 'paid', 1).refused?.body).toContain('Journey 1 continues.')
  })

  it('paid restart that lost a race to another receipt: "Journey 2 is your current journey."', () => {
    const body = refused('RESTART_FEE_UNMATCHED', 2, 'paid', 1).refused?.body ?? ''
    expect(body).toContain('Journey 2 is your current journey.')
    expect(body).not.toContain('Journey 1 continues')
  })

  it('a race code without current_journey (an older server) asserts no journey', () => {
    const body = refused('RESTART_FEE_UNMATCHED', null, 'paid', 1).refused?.body ?? ''
    expect(body).not.toMatch(/Journey \d/)
    expect(body).toContain('it is your receipt')
  })

  it('a free note that lost a race says the journey in force', () => {
    const body = refused('CAPITAL_ALREADY_COMMITTED', 2, 'free', 1).refused?.body ?? ''
    expect(body).toContain('Journey 2 is your current journey.')
    expect(body).not.toContain('Journey 1 continues')
  })

  it('a first note that lost a race without a journey does not say the capital is not set', () => {
    const body = refused('CAPITAL_ALREADY_COMMITTED', null, 'free', null).refused?.body ?? ''
    expect(body).not.toContain('not set')
    expect(body).not.toMatch(/Journey \d/)
  })

  it('other refusals keep their wording', () => {
    expect(refused('MEMO_MISMATCH', undefined, 'free', 1).refused?.body).toContain('Journey 1 continues.')
    expect(refused('MEMO_MISMATCH', undefined, 'free', null).refused?.body).toContain('Your paper capital is not set.')
    expect(refused('TX_EXTRA_INSTRUCTION', undefined, 'paid', 1).refused?.body).toContain('Journey 1 continues.')
  })

  it('journeyNowLine: the server-named journey wins', () => {
    expect(journeyNowLine(3, 1, 'MEMO_MISMATCH')).toBe('Journey 3 is your current journey.')
    expect(journeyNowLine(1, 1, 'RESTART_FEE_UNMATCHED')).toBe('Journey 1 continues.')
    expect(journeyNowLine(null, 1, 'CAPITAL_NONCE_USED')).toBeNull()
    expect(journeyNowLine(null, 1, 'MEMO_MISMATCH')).toBe('Journey 1 continues.')
  })
})

describe('the saved refusal record carries the journey', () => {
  const record = (over: Record<string, unknown> = {}) =>
    JSON.stringify({
      blockhash: labelAddress('blockhash'),
      capital: { amountMicroUsd: 1, endsJourney: 1, journey: 2, nonce: 'n'.repeat(32), restartFee: { recipient: WALLET, units: '5000000' } },
      createdAtMs: 1,
      kind: 'capital',
      refusedCode: 'RESTART_FEE_UNMATCHED',
      signature: RECEIPT,
      stage: 'refused',
      wallet: WALLET,
      ...over,
    })

  it('round-trips refusedJourney, and an older record without it still reads', () => {
    expect(parsePendingTx(record({ refusedJourney: 2 }))?.refusedJourney).toBe(2)
    const old = parsePendingTx(record())
    expect(old).not.toBeNull()
    expect(old).not.toHaveProperty('refusedJourney')
  })

  it('a malformed journey makes the record unreadable, never a guess', () => {
    expect(parsePendingTx(record({ refusedJourney: 0 }))).toBeNull()
    expect(parsePendingTx(record({ refusedJourney: '2' }))).toBeNull()
  })
})
