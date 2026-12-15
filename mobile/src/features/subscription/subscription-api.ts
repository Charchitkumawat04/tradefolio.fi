// The subscription endpoints (T-PD-03, with the T-PD-05 changes: one intent per purchase, intent lookup, verify with
// its reference). Answers are shape-checked; anything unexpected is BAD_RESPONSE. Pure apart from the network calls.

import type { Entitlement } from '@/features/discipline/access'
import { ApiError, request } from '@/features/data/api'

export interface SubscriptionState {
  active: boolean
  /** Unix seconds; null for the allow-list (no end) or when there never was a paid period. */
  until: number | null
  source: 'PAYMENT' | 'ALLOWLIST' | null
  paymentsOpen: boolean
  /** T-PD-10 F9: the server's time of this answer (Date header; the phone's time at receipt without one). */
  serverTs?: number
}

export interface PaymentIntent {
  reference: string
  status: 'pending' | 'paid' | 'expired'
  expiresTs: number
  signature: string | null
  paidTs: number | null
}

/**
 * The last answer from the backend, remembered on the phone per wallet (criterion 6 and (e).1), with the server's time
 * of that answer (T-PD-10 F9).
 */
export type RememberedEntitlement = Entitlement & { seenTs: number }

/** T-PD-10 F9: the longest the phone keeps access offline after the last answer from the backend. */
export const OFFLINE_GRACE_SEC = 72 * 3600

/** The server's time of an answer, from its HTTP Date header; the phone's time at receipt when there is none. */
export function serverSeconds(dateHeader: string | null, deviceSec: number): number {
  const ms = dateHeader ? Date.parse(dateHeader) : Number.NaN
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : deviceSec
}

/** A remembered answer as stored; null when it is unreadable or has no time (written before T-PD-10). */
export function parseRemembered(raw: string): RememberedEntitlement | null {
  try {
    const v = JSON.parse(raw) as { active?: unknown; until?: unknown; seenTs?: unknown }
    if (typeof v.active !== 'boolean' || !(v.until === null || Number.isSafeInteger(v.until))) return null
    if (!Number.isSafeInteger(v.seenTs)) return null
    return { active: v.active, seenTs: v.seenTs as number, until: v.until as number | null }
  } catch {
    return null
  }
}

const bad = (what: string) => new ApiError(200, 'BAD_RESPONSE', `The server's ${what} answer could not be read.`)
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,90}$/

export function parseEntitlement(x: unknown): SubscriptionState {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  if (
    typeof o.active !== 'boolean' ||
    !(o.until_ts === null || isInt(o.until_ts)) ||
    !(o.source === null || o.source === 'PAYMENT' || o.source === 'ALLOWLIST') ||
    typeof o.payments_open !== 'boolean'
  )
    throw bad('subscription')
  return { active: o.active, paymentsOpen: o.payments_open, source: o.source, until: o.until_ts as number | null }
}

export function parseIntent(x: unknown): PaymentIntent {
  const o = (typeof x === 'object' && x !== null ? x : {}) as Record<string, unknown>
  if (
    typeof o.reference !== 'string' ||
    !(o.status === 'pending' || o.status === 'paid' || o.status === 'expired') ||
    !isInt(o.expires_ts) ||
    !(o.signature === null || (typeof o.signature === 'string' && B58.test(o.signature))) ||
    !(o.paid_ts === null || isInt(o.paid_ts))
  )
    throw bad('payment intent')
  return {
    expiresTs: o.expires_ts,
    paidTs: o.paid_ts as number | null,
    reference: o.reference,
    signature: o.signature as string | null,
    status: o.status,
  }
}

/**
 * What the plan and the diary follow: the backend's answer; offline, the remembered answer until its own end date (so a
 * paid user keeps access while offline, and never past the date); otherwise 'error'. undefined while the first answer
 * is not in.
 */
export function effectiveEntitlement(
  q: { data: SubscriptionState | undefined; error: boolean },
  remembered: RememberedEntitlement | null,
  nowSec: number,
): Entitlement | 'error' | undefined {
  // T-PD-10 F9: an answer kept in memory while the latest read failed is offline too: the bounds below apply.
  if (q.data && !q.error) return { active: q.data.active, until: q.data.until }
  if (!q.error) return undefined
  const r = remembered
  if (
    r?.active &&
    r.until !== null &&
    r.until > nowSec &&
    // T-PD-10 F9: never with a clock before the last answer, and at most 72 hours after it.
    nowSec >= r.seenTs &&
    nowSec - r.seenTs <= OFFLINE_GRACE_SEC
  )
    return { active: r.active, until: r.until }
  return 'error'
}

const RETRY = new Set([
  'TX_NOT_FOUND',
  'TX_NOT_FINALIZED',
  'RPC_UNAVAILABLE',
  'RPC_DISAGREEMENT',
  'PAYMENTS_MISCONFIGURED',
  'PAYMENTS_NOT_OPEN',
  'CONFLICT',
  'RATE_LIMITED',
  'COOLDOWN',
])
const REPLAY = new Set(['SIGNATURE_ALREADY_REDEEMED', 'REFERENCE_ALREADY_PAID'])

/** A verify refusal that asking again will not change. Network, 401, 429, 5xx and "not yet" codes are retried. */
export function payIsPermanent(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false
  if (RETRY.has(e.code) || e.status === 0 || e.status === 401 || e.status === 429 || e.status >= 500) return false
  return e.status >= 400 && e.status < 500
}

/**
 * T-PD-10 F1: the backend, on its own endpoints, agrees that the payment never landed (404 TX_NOT_FOUND) or failed on
 * chain (422 TX_FAILED). Only these let the app forget a payment the RPC endpoint called expired or failed.
 */
export function payBackendVerdict(e: unknown): 'not-found' | 'failed' | null {
  if (!(e instanceof ApiError)) return null
  if (e.status === 404 && e.code === 'TX_NOT_FOUND') return 'not-found'
  if (e.status === 422 && e.code === 'TX_FAILED') return 'failed'
  return null
}

export function isPayReplay(e: unknown): boolean {
  return e instanceof ApiError && REPLAY.has(e.code)
}

type Guard = () => boolean

export const subscriptionApi = {
  entitlement: async (token: string, guard?: Guard): Promise<SubscriptionState> => {
    let date: string | null = null
    const s = parseEntitlement(
      await request<unknown>('/v1/subscription', { auth: true, guard, onDate: (d) => (date = d), token }),
    )
    return { ...s, serverTs: serverSeconds(date, Math.floor(Date.now() / 1000)) }
  },
  /** A new intent, or (with `reference`) the same intent again while it is pending (T-PD-05). Checked by the caller. */
  instructions: (token: string, reference: string | null, guard?: Guard) =>
    request<unknown>(
      `/v1/subscription/payment-instructions${reference ? `?reference=${encodeURIComponent(reference)}` : ''}`,
      { auth: true, guard, token },
    ),
  intent: async (token: string, reference: string, guard?: Guard) =>
    parseIntent(
      await request<unknown>(`/v1/subscription/payment-intents/${encodeURIComponent(reference)}`, {
        auth: true,
        guard,
        token,
      }),
    ),
  verify: async (token: string, body: { signature: string; reference: string }, guard?: Guard): Promise<SubscriptionState> => {
    let date: string | null = null
    const s = parseEntitlement(
      await request<unknown>('/v1/subscription/verify', {
        auth: true,
        body,
        guard,
        method: 'POST',
        onDate: (d) => (date = d),
        timeoutMs: 30_000,
        token,
      }),
    )
    return { ...s, serverTs: serverSeconds(date, Math.floor(Date.now() / 1000)) }
  },
}
