// The paper capital endpoints of T-PD-03 (docs/handoffs/T-PD-03.md on agent/pay): read, challenge, commit, journeys.
// Answers are shape-checked here; anything unexpected is BAD_RESPONSE, never a guess. The challenge is checked against
// what the user chose before its note is shown or signed. Pure apart from the network call; no React imports.

import { ApiError, request } from '@/features/data/api'

import type { CapitalPolicy } from './amount'
import { checkCommitmentMessage } from './memo-tx'
import type { RestartFee } from './restart-fee'

export interface CapitalState {
  address: string
  journey: number | null
  committed: boolean
  amountMicroUsd: number | null
  committedTs: number | null
  /** An account from before commitments (journey 1 at 10,000, no transaction). */
  legacy: boolean
  txSignature: string | null
  policy: CapitalPolicy
}

export interface Challenge {
  nonce: string
  journey: number
  endsJourney: number | null
  amountMicroUsd: number
  memo: string
  expiresTs: number
  /** T-PD-13: the checked 5 USDC restart fee this note's transaction carries; null or absent when there is none. */
  restartFee?: RestartFee | null
}

export interface JourneySummary {
  journey: number
  capitalMicroUsd: number
  startedTs: number
  endedTs: number
  finalEquityMicroUsd: number
  ordersTotal: number
  ordersOpenAtEnd: number
}

const bad = (what: string) => new ApiError(200, 'BAD_RESPONSE', `The server's ${what} answer could not be read.`)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const intOrNull = (v: unknown): v is number | null => v === null || isInt(v)
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,90}$/
const NONCE = /^[0-9a-f]{32}$/

export function parseCapital(x: unknown): CapitalState {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  const p = (typeof o.policy === 'object' && o.policy !== null ? o.policy : {}) as Record<string, unknown>
  if (
    typeof o.address !== 'string' ||
    typeof o.committed !== 'boolean' ||
    !intOrNull(o.journey) ||
    !intOrNull(o.amount_micro_usd) ||
    !intOrNull(o.committed_ts) ||
    !(o.tx_signature === null || (typeof o.tx_signature === 'string' && B58.test(o.tx_signature))) ||
    !isInt(p.min_micro_usd) ||
    !isInt(p.max_micro_usd) ||
    p.min_micro_usd <= 0 ||
    p.max_micro_usd < p.min_micro_usd ||
    (o.committed && (o.journey === null || o.amount_micro_usd === null))
  )
    throw bad('capital')
  return {
    address: o.address,
    amountMicroUsd: o.amount_micro_usd,
    committed: o.committed,
    committedTs: o.committed_ts,
    journey: o.journey,
    legacy: o.legacy === true,
    policy: { maxMicroUsd: p.max_micro_usd, minMicroUsd: p.min_micro_usd },
    txSignature: o.tx_signature,
  }
}

export function parseChallenge(x: unknown): Challenge & { message: unknown; form: unknown; restartFeeRaw?: unknown } {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  if (
    typeof o.nonce !== 'string' ||
    !isInt(o.journey) ||
    !intOrNull(o.ends_journey ?? null) ||
    !isInt(o.amount_micro_usd) ||
    typeof o.memo !== 'string' ||
    !isInt(o.expires_ts)
  )
    throw bad('challenge')
  return {
    amountMicroUsd: o.amount_micro_usd,
    endsJourney: (o.ends_journey ?? null) as number | null,
    expiresTs: o.expires_ts,
    form: o.form,
    journey: o.journey,
    memo: o.memo,
    message: o.message,
    nonce: o.nonce,
    // T-PD-13: checked by checkRestartFee (restart-fee.ts) before anything is built.
    restartFeeRaw: o.restart_fee,
  }
}

/** The challenge must be the memo form, for what the user chose, with a message that says exactly that. */
export function checkChallenge(
  c: Challenge & { message: unknown; form: unknown; restartFeeRaw?: unknown },
  expect: { wallet: string; journey: number; amountMicroUsd: number; endsJourney: number | null },
  nowSec: number,
): Challenge {
  if (c.form !== 'memo_tx') throw bad('challenge form')
  if (c.memo !== c.message) throw bad('challenge memo')
  if (!NONCE.test(c.nonce) || !c.memo.split('\n').includes(`Nonce: ${c.nonce}`)) throw bad('challenge nonce')
  if (c.journey !== expect.journey || c.endsJourney !== expect.endsJourney) throw bad('challenge journey')
  if (c.amountMicroUsd !== expect.amountMicroUsd) throw bad('challenge amount')
  if (c.expiresTs <= nowSec) throw new ApiError(409, 'CAPITAL_NONCE_EXPIRED', 'The note expired.')
  // T-PD-13: a fee in the challenge requires the note line that names it; no fee requires "It moves no funds."
  checkCommitmentMessage(c.memo, { ...expect, restartFee: c.restartFeeRaw !== null && c.restartFeeRaw !== undefined })
  return {
    amountMicroUsd: c.amountMicroUsd,
    endsJourney: c.endsJourney,
    expiresTs: c.expiresTs,
    journey: c.journey,
    memo: c.memo,
    nonce: c.nonce,
  }
}

export function parseJourneys(x: unknown): { current: number | null; journeys: JourneySummary[] } {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  if (!intOrNull(o.current_journey ?? null) || !Array.isArray(o.journeys)) throw bad('journeys')
  const journeys = o.journeys.map((j) => {
    const r = (typeof j === 'object' && j !== null ? j : {}) as Record<string, unknown>
    if (
      !isInt(r.journey) ||
      !isInt(r.capital_micro_usd) ||
      !isInt(r.started_ts) ||
      !isInt(r.ended_ts) ||
      !isInt(r.final_equity_micro_usd) ||
      !isInt(r.orders_total) ||
      !isInt(r.orders_open_at_end)
    )
      throw bad('journeys')
    return {
      capitalMicroUsd: r.capital_micro_usd,
      endedTs: r.ended_ts,
      finalEquityMicroUsd: r.final_equity_micro_usd,
      journey: r.journey,
      ordersOpenAtEnd: r.orders_open_at_end,
      ordersTotal: r.orders_total,
      startedTs: r.started_ts,
    }
  })
  return { current: (o.current_journey ?? null) as number | null, journeys }
}

const RETRY = new Set([
  'TX_NOT_FOUND',
  'TX_NOT_FINALIZED',
  'RPC_UNAVAILABLE',
  'RPC_NOT_CONFIGURED',
  'RPC_DISAGREEMENT',
  'RATE_LIMITED',
  'COOLDOWN',
  // T-PD-05: the kill switch's journey transition lost a race; the same commit is retried and is idempotent.
  'CONFLICT',
  // T-PD-37: another attempt holds the signing reservation; this receipt stays and is checked again, never refused.
  'RESTART_SIGNING_IN_PROGRESS',
])
const REPLAY = new Set(['CAPITAL_NONCE_USED', 'TX_ALREADY_USED', 'CAPITAL_ALREADY_COMMITTED'])

/** A commit refusal that asking again will not change. Network, 401, 429, 5xx and "not yet" codes are retried. */
export function capitalIsPermanent(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false
  if (RETRY.has(e.code) || e.status === 0 || e.status === 401 || e.status === 429 || e.status >= 500) return false
  return e.status >= 400 && e.status < 500
}

export function isReplayCode(e: unknown): boolean {
  return e instanceof ApiError && REPLAY.has(e.code)
}

/**
 * T-PD-22 (T-PD-21 contract): the journey in force that a 409 names (`current_journey`), or null. Carried by
 * RESTART_FEE_UNMATCHED and by the codes of a commit that lost a race (CAPITAL_ALREADY_COMMITTED, CAPITAL_NONCE_USED).
 */
export function currentJourneyOf(e: unknown): number | null {
  if (!(e instanceof ApiError) || e.status !== 409) return null
  const cj = e.details?.current_journey
  return isInt(cj) && cj >= 1 ? cj : null
}

/** T-PD-22: a restart fee from this wallet is held for support. Nothing is payable until support reconciles it. */
export interface HeldRestart {
  /** The held receipt, or null when the answer did not carry a readable one. */
  signature: string | null
  currentJourney: number | null
}

/**
 * T-PD-22: 409 RESTART_FEE_UNMATCHED, from the challenge (no nonce: nothing to sign) or the commit. Any such answer is a
 * hold, even with unreadable fields: it is never read as a connection error or a quote.
 */
export function heldRestart(e: unknown): HeldRestart | null {
  if (!(e instanceof ApiError) || e.status !== 409 || e.code !== 'RESTART_FEE_UNMATCHED') return null
  const d = e.details ?? {}
  const fee = (typeof d.unmatched_fee === 'object' && d.unmatched_fee !== null ? d.unmatched_fee : {}) as Record<string, unknown>
  const sig = [d.signature, fee.signature].find((s): s is string => typeof s === 'string' && B58.test(s)) ?? null
  return { currentJourney: currentJourneyOf(e), signature: sig }
}

/** POST /v1/paper/orders answers 409 CAPITAL_NOT_COMMITTED when the backend requires a commitment first. */
export function isCapitalNotCommitted(e: unknown): boolean {
  return e instanceof ApiError && e.status === 409 && e.code === 'CAPITAL_NOT_COMMITTED'
}

type Guard = () => boolean

export const capitalApi = {
  capital: async (token: string, guard?: Guard) =>
    parseCapital(await request<unknown>('/v1/paper/capital', { auth: true, guard, token })),
  challenge: async (
    token: string,
    body: { amountMicroUsd: number; restart: boolean; attemptId?: string },
    guard?: Guard,
  ) =>
    parseChallenge(
      await request<unknown>('/v1/paper/capital/challenge', {
        auth: true,
        body: {
          amount_micro_usd: body.amountMicroUsd,
          ...(body.restart ? { restart: true } : {}),
          // T-PD-37: the pre-sign refresh of a paid restart reserves the note for this signing attempt.
          ...(body.attemptId ? { reserve: { attempt_id: body.attemptId } } : {}),
        },
        guard,
        method: 'POST',
        token,
      }),
    ),
  commit: async (token: string, body: { nonce: string; txSignature: string; attemptId?: string }, guard?: Guard) =>
    parseCapital(
      await request<unknown>('/v1/paper/capital/commit', {
        auth: true,
        body: {
          nonce: body.nonce,
          tx_signature: body.txSignature,
          ...(body.attemptId ? { attempt_id: body.attemptId } : {}),
        },
        guard,
        method: 'POST',
        timeoutMs: 30_000,
        token,
      }),
    ),
  journeys: async (token: string, guard?: Guard) =>
    parseJourneys(await request<unknown>('/v1/paper/journeys', { auth: true, guard, token })),
}
