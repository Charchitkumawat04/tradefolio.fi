// Placing a paper order from a signal, and finding out what happened to one whose answer was lost
// (reviews A02, A04, A06, A07). Pure orchestration over injected pieces (storage, network, clock, session), so every
// ordering rule is unit-tested.
//
// Rules:
// 1. One flow per wallet at a time (an in-memory lock around read, save and send). Two taps, or a tap and a check, cannot
//    both see "no saved order" (A04).
// 2. A wallet has at most one saved, unconfirmed order. While one exists no new order is built or sent; the user checks it
//    first, which replays the SAME body with the SAME key (A04). A saved order older than 180 days is dropped.
// 3. If saved orders cannot be read, nothing is sent: unreadable storage is not "no order" (A04).
// 4. At the tap the signal is fetched again and eligibility is judged with a fresh clock; the levels come from the latest
//    completed close fetched now (A06).
// 5. The (body, key) pair is saved BEFORE it is sent. If it cannot be saved, nothing is sent.
// 6. Immediately before the send, the flow asks whether the wallet and session it started under are still in force (A02)
//    and whether a write wait began meanwhile (A07). If not, nothing is sent and the saved order stays with its wallet.
// 7. The first attempt and a check are judged differently (A04). A first attempt that was refused at the door (401, 429,
//    other 4xx) did not place anything. A CHECK that gets 401, 429, 503, a network failure, or anything else that is not
//    an answer about this order says nothing about it, so the saved pair is kept. Only an order, or a 400/422/409 answer
//    about this key and body (which come after sign-in and throttling passed), ends the saved record.

import { ApiError, type Order, type OrderRequest, type SignalRecord } from '@/features/data/api'

import { outcomeUnknown } from './idempotency'
import { canPaperTrade, orderLevels } from './order-plan'
import { usdToMicro } from './paper-format'
import { isStaleSession } from './paper-ops'
import { PendingStorageError, type PendingOrder, type PendingStore } from './pending-order'

export type FlowResult =
  /** The server returned an order. Its `status` is what it is now (a replay may be OPEN, CLOSED or CANCELLED). */
  | { kind: 'placed'; order: Order }
  /** Definitely not placed: the app stopped before sending, or the server refused. `error` is an ApiError or OrderRefusal. */
  | { kind: 'not_placed'; error: unknown }
  /** Sent (or checked), but the answer is unknown. The order may exist; the saved record is kept. */
  | { kind: 'unknown'; error: unknown; pending: PendingOrder }
  /** An earlier unconfirmed order must be checked first; nothing new was built or sent. */
  | { kind: 'blocked'; pending: PendingOrder }
  /** A write wait is running; nothing was sent. Any saved order is kept. */
  | { kind: 'cooling'; seconds: number }
  /** Check requested but nothing is saved. */
  | { kind: 'none' }
  /** The wallet or session changed during the flow, so nothing (more) was sent. Any saved order stays with its wallet. */
  | { kind: 'aborted' }
  /** Saved orders could not be read or written on this device, so nothing was sent. */
  | { kind: 'storage_error'; during: 'place' | 'check' }

/** The app's own reason for not sending (shown as is; it is app copy, never server text). */
export class OrderRefusal extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OrderRefusal'
  }
}

export interface OrderFlowDeps {
  wallet: string
  store: PendingStore
  /** Unix seconds, read when called. */
  nowSec: () => number
  newKey: () => string
  /** Seconds left of a write cooldown for this wallet (0 = none). */
  cooldownSeconds: () => number
  /** True while the wallet and session this flow started under are still the ones in force. */
  valid: () => boolean
  /** The current signals feed. */
  fetchSignals: () => Promise<SignalRecord[]>
  /** Close of the latest completed hourly bar, integer micro-USD, or null if there is none. */
  fetchLastClose: (marketId: string) => Promise<number | null>
  /** POST the saved body with the saved key, with the token captured when the flow began. */
  send: (bodyJson: string, key: string) => Promise<Order>
}

// ---- one flow per wallet -------------------------------------------------------------------------------------------

const tails = new Map<string, Promise<unknown>>()

/** Runs `fn` after every earlier flow for `wallet` has finished (whether it succeeded or not). */
function withWalletLock<T>(wallet: string, fn: () => Promise<T>): Promise<T> {
  const previous = tails.get(wallet) ?? Promise.resolve()
  const run = previous.then(fn, fn)
  const tail = run.then(
    () => undefined,
    () => undefined,
  )
  tails.set(wallet, tail)
  void tail.then(() => {
    if (tails.get(wallet) === tail) tails.delete(wallet)
  })
  return run
}

// ---- classifying an answer to a CHECK --------------------------------------------------------------------------------

/**
 * True when the server's refusal is about THIS key and body: validation (400, 422), or a 409 that names a business rule
 * (not the generic CONFLICT of a lost concurrent write). These are produced after sign-in and throttling passed and after
 * the receipt lookup, so they end the saved record. Everything else (401, 403, 429, 503, 5xx, network, unreadable) says
 * nothing about the order.
 */
export function isDefiniteRefusal(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false
  if (error.status === 400 || error.status === 422) return true
  return error.status === 409 && error.code !== 'CONFLICT'
}

// ---- the send ------------------------------------------------------------------------------------------------------

async function dispatch(deps: OrderFlowDeps, rec: PendingOrder, firstAttempt: boolean): Promise<FlowResult> {
  // Immediately before the request: still the same wallet and session, and no wait began while we were reading/saving.
  if (!deps.valid()) return { kind: 'aborted' }
  const seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }
  try {
    const order = await deps.send(rec.body, rec.key)
    await deps.store.clearIf(rec.wallet, rec.key).catch(() => undefined)
    return { kind: 'placed', order }
  } catch (error) {
    if (isStaleSession(error)) return { kind: 'aborted' } // the API refused to send; the saved order is kept
    const ended = firstAttempt ? !outcomeUnknown(error) : isDefiniteRefusal(error)
    if (!ended) return { error, kind: 'unknown', pending: rec }
    await deps.store.clearIf(rec.wallet, rec.key).catch(() => undefined)
    return { error, kind: 'not_placed' }
  }
}

/** Reads the saved order; null with `failed` set when storage could not be read. */
async function readSaved(deps: OrderFlowDeps): Promise<{ failed: false; rec: PendingOrder | null } | { failed: true }> {
  try {
    return { failed: false, rec: await deps.store.load(deps.wallet) }
  } catch (e) {
    if (e instanceof PendingStorageError) return { failed: true }
    throw e
  }
}

/** "Check order": replays the saved request unchanged. */
export function checkPendingOrder(deps: OrderFlowDeps): Promise<FlowResult> {
  return withWalletLock(deps.wallet, async () => {
    if (!deps.valid()) return { kind: 'aborted' }
    const seconds = deps.cooldownSeconds()
    if (seconds > 0) return { kind: 'cooling', seconds }
    const saved = await readSaved(deps)
    if (saved.failed) return { during: 'check', kind: 'storage_error' }
    if (!deps.valid()) return { kind: 'aborted' }
    if (!saved.rec) return { kind: 'none' }
    return dispatch(deps, saved.rec, false)
  })
}

/** One signal plan, one preset size (whole virtual dollars). */
export function placeFromSignal(deps: OrderFlowDeps, signalId: string, sizeUsd: number): Promise<FlowResult> {
  return withWalletLock(deps.wallet, () => place(deps, signalId, sizeUsd))
}

async function place(deps: OrderFlowDeps, signalId: string, sizeUsd: number): Promise<FlowResult> {
  if (!deps.valid()) return { kind: 'aborted' }
  let seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }

  const saved = await readSaved(deps)
  if (saved.failed) return { during: 'place', kind: 'storage_error' }
  if (!deps.valid()) return { kind: 'aborted' }
  seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }
  if (saved.rec) return { kind: 'blocked', pending: saved.rec }

  let signal: SignalRecord | undefined
  let close: number | null
  try {
    signal = (await deps.fetchSignals()).find((s) => s.id === signalId)
    if (signal) close = await deps.fetchLastClose(signal.market_id)
    else close = null
  } catch (error) {
    return { error, kind: 'not_placed' } // nothing has been sent yet
  }
  if (!deps.valid()) return { kind: 'aborted' }
  if (!signal)
    return {
      error: new OrderRefusal('This signal is no longer in the feed, so no order was placed.'),
      kind: 'not_placed',
    }
  const check = canPaperTrade(signal, deps.nowSec())
  if (!check.ok) return { error: new OrderRefusal(`${check.why} No order was placed.`), kind: 'not_placed' }
  const levels = close === null ? null : orderLevels(close, signal.sl_pct!, signal.tp_pct!)
  if (!levels) {
    return {
      error: new OrderRefusal('The latest price could not be used to set the stop and target, so no order was placed.'),
      kind: 'not_placed',
    }
  }

  const order: OrderRequest = {
    direction: 'LONG',
    horizon_bars: signal.horizon_bars,
    leverage: 1,
    market_id: signal.market_id,
    notional_micro_usd: usdToMicro(sizeUsd),
    setup_id: signal.setup_id ?? null,
    sl_price: levels.sl_price,
    tp_price: levels.tp_price,
  }
  const rec: PendingOrder = {
    body: JSON.stringify(order),
    created_ts: deps.nowSec(),
    intent: `${signal.market_id} · ${signal.rule_name ?? signal.setup_id ?? 'signal'}`,
    key: deps.newKey(),
    v: 1,
    wallet: deps.wallet,
  }
  try {
    await deps.store.save(rec)
  } catch (e) {
    if (e instanceof PendingStorageError) return { during: 'place', kind: 'storage_error' }
    throw e
  }
  // The record now exists for this wallet. From here a change of session or a wait keeps it and sends nothing.
  return dispatch(deps, rec, true)
}
