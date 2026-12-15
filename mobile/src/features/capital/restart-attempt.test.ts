// T-PD-37 (finding 1, app): one signing attempt per wallet and journey.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/features/data/api'

import { capitalApi, capitalIsPermanent } from './capital-api'
import { parsePendingTx } from './pending-tx'
import { ATTEMPT_ID, attemptFor, newSigningAttemptId, signingInProgress, signingInProgressText } from './restart-attempt'
import { labelAddress } from './test-keys'

const rand = (n: number) => Uint8Array.from({ length: n }, () => Math.floor(Math.random() * 256))
const memKv = () => {
  const m = new Map<string, string>()
  return { getString: (k: string) => m.get(k), m, set: (k: string, v: string) => void m.set(k, v) }
}
const W = labelAddress('attempt wallet')
const NONCE = '0123456789abcdef0123456789abcdef'

afterEach(() => vi.unstubAllGlobals())

describe('the attempt id', () => {
  it('has the contract shape', () => {
    expect(newSigningAttemptId(rand)).toMatch(ATTEMPT_ID)
    expect(newSigningAttemptId(rand)).toHaveLength(32)
  })

  it('is made once per reviewed note and reused (a decline, a retry, a cold restart)', () => {
    const kv = memKv()
    const a = attemptFor(kv, W, NONCE, rand)
    expect(attemptFor(kv, W, NONCE, rand)).toBe(a)
    expect(attemptFor({ getString: kv.getString, set: kv.set }, W, NONCE, rand)).toBe(a) // a new store on the same data
    expect(attemptFor(kv, W, 'f'.repeat(32), rand)).not.toBe(a) // a new note, a new attempt
  })

  it('an unsaveable id is never used', () => {
    const kv = { getString: () => undefined, set: () => { throw new Error('full') } }
    expect(() => attemptFor(kv, W, NONCE, rand)).toThrow()
  })

  it('is kept with the pending record; a malformed one makes the record unreadable', () => {
    const rec = (attemptId: unknown) =>
      JSON.stringify({
        blockhash: labelAddress('bh'),
        capital: { amountMicroUsd: 1, attemptId, endsJourney: 1, journey: 2, nonce: NONCE, restartFee: { recipient: W, units: '5000000' } },
        createdAtMs: 1,
        kind: 'capital',
        refusedCode: null,
        signature: labelAddress('sig'),
        stage: 'sent',
        wallet: W,
      })
    expect(parsePendingTx(rec('A'.repeat(32)))?.capital?.attemptId).toBe('A'.repeat(32))
    expect(parsePendingTx(rec('short'))).toBeNull()
  })
})

describe('the requests carry it', () => {
  function stub(body: unknown, status = 200) {
    const f = vi.fn(async (_u: string, _i: RequestInit) => new Response(JSON.stringify(body), { status }))
    vi.stubGlobal('fetch', f)
    return f
  }
  const sent = (f: ReturnType<typeof stub>) => JSON.parse(String(f.mock.calls[0]![1].body)) as Record<string, unknown>

  it('the pre-sign refresh sends reserve: { attempt_id }', async () => {
    const f = stub({}, 409)
    await capitalApi.challenge('t', { amountMicroUsd: 1, attemptId: 'A'.repeat(32), restart: true }).catch(() => null)
    expect(sent(f)).toEqual({ amount_micro_usd: 1, reserve: { attempt_id: 'A'.repeat(32) }, restart: true })
  })

  it('the screen note (no attempt) sends no reserve', async () => {
    const f = stub({}, 409)
    await capitalApi.challenge('t', { amountMicroUsd: 1, restart: true }).catch(() => null)
    expect(sent(f)).toEqual({ amount_micro_usd: 1, restart: true })
  })

  it('the commit sends attempt_id', async () => {
    const f = stub({}, 409)
    await capitalApi.commit('t', { attemptId: 'A'.repeat(32), nonce: NONCE, txSignature: labelAddress('sig') }).catch(() => null)
    expect(sent(f)).toMatchObject({ attempt_id: 'A'.repeat(32), nonce: NONCE })
  })
})

describe('409 RESTART_SIGNING_IN_PROGRESS', () => {
  const e = (retry: unknown) => new ApiError(409, 'RESTART_SIGNING_IN_PROGRESS', 'x', null, { retry_after_s: retry })

  it('says exactly the packet sentence with minutes rounded up', () => {
    expect(signingInProgress(e(61))).toEqual({ minutes: 2 })
    expect(signingInProgress(e(5))).toEqual({ minutes: 1 })
    expect(signingInProgress(e('x'))).toEqual({ minutes: 10 })
    expect(signingInProgressText(2)).toBe(
      'A restart is already being signed for this wallet. Wait 2 min and try again. Do not approve it twice.',
    )
    expect(signingInProgress(new ApiError(409, 'CAPITAL_NONCE_USED', 'x'))).toBeNull()
  })

  it('on the commit it is checked again, never a refusal', () => {
    expect(capitalIsPermanent(e(60))).toBe(false)
  })
})
