// Placing a paper order from a signal, and finding out what happened to one whose answer was lost
// (reviews A02, A04, A06, A07). Pure orchestration over injected pieces (storage, network, clock, session), so every
// ordering rule is unit-tested.
//
// Rules:
// 1. One flow per wallet at a time (an in-memory lock around read, save and send). Two taps, or a tap and a check, cannot
//    both see "no saved order" (A04).
// 2. A wallet has at most one saved, unconfirmed order. While one exists no new order is built or sent; the user checks it
//    first (A04). A saved order older than 180 days is dropped on every read, warm cache included (T-A5-10).
// 3. If saved orders cannot be read, nothing is sent: unreadable storage is not "no order" (A04).
// 4. At the tap the signal is fetched again and eligibility is judged with a fresh clock; the levels come from the latest
//    completed close fetched now (A06).
// 5. The (body, key) pair is saved BEFORE it is sent. If it cannot be saved, nothing is sent.
// 6. Immediately before the send, the flow asks whether the wallet and session it started under are still in force (A02)
//    and whether a write wait began meanwhile (A07). If not, nothing is sent and the saved order stays with its wallet.
// 7. Only the FIRST attempt POSTs (T-A5-10). If its answer is lost the record is kept, and the only follow-up is "Check
//    order", which is the read-only GET /v1/paper/orders/by-key/{key}. A check never re-POSTs. 200 returns the order
//    (shown as returned, record cleared by key). EVERYTHING else keeps the record and is reported as still unknown: 401,
//    403, 429, 503, 5xx, network, an unreadable or non-Order answer, and 404 ORDER_NOT_FOUND too (T-A5-11: a receipt miss
//    is "no retained receipt at lookup time", not proof of non-placement; the original POST may still be committing).
//    A first attempt that was refused at the door (401, 429, other 4xx) did not place anything.
// 8. The only way to drop an unconfirmed order is the user's explicit "Stop tracking" (`stopTracking`): local, no network,
//    key-conditional, with an honest warning that the order may still appear in the portfolio. No fixed delay, no
//    auto-POST, no automatic clear on a miss.

import { ApiError, MARKET_IDS, type Order, type OrderRequest, type SignalRecord } from '@/features/data/api'

import { outcomeUnknown } from './idempotency'
import { canPaperTrade } from './order-plan'
import { HOURS_MAX, HOURS_MIN, OWN_IDEA_CLAIM, type OwnIdeaSpec } from './own-idea'
import { usdToMicro } from './paper-format'
import { isStaleSession } from './paper-ops'
import { LEVERAGE_MAX, LEVERAGE_MIN, positionLabel, stopBeyondLiquidation, ticketLevels } from './ticket'
import { isExpired, PendingStorageError, type PendingOrder, type PendingStore } from './pending-order'

export type FlowResult =
  /** The server returned an order. Its `status` is what it is now (a lookup may find it OPEN, CLOSED or CANCELLED). */
  | {
      kind: 'placed'
      order: Order
      /** Set when a "Check order" found it: the receipt key it was found by (T-PD-08 A6, to settle its diary entry). */
      key?: string
    }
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
  /** POST the new order's body with its key, with the token captured when the flow began. First attempt only. */
  send: (bodyJson: string, key: string) => Promise<Order>
  /** GET /v1/paper/orders/by-key/{key}: read-only. The only call "Check order" makes. */
  lookup: (key: string) => Promise<Order>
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

// ---- the first attempt: the only POST ------------------------------------------------------------------------------

async function post(deps: OrderFlowDeps, rec: PendingOrder): Promise<FlowResult> {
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
    if (outcomeUnknown(error)) return { error, kind: 'unknown', pending: rec } // keep it; the follow-up is a lookup
    await deps.store.clearIf(rec.wallet, rec.key).catch(() => undefined)
    return { error, kind: 'not_placed' }
  }
}

// ---- "Check order": a read-only lookup, never a POST ---------------------------------------------------------------

async function lookupSaved(deps: OrderFlowDeps, rec: PendingOrder): Promise<FlowResult> {
  if (!deps.valid()) return { kind: 'aborted' }
  const seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }
  try {
    const order = await deps.lookup(rec.key)
    await deps.store.clearIf(rec.wallet, rec.key).catch(() => undefined)
    return { key: rec.key, kind: 'placed', order }
  } catch (error) {
    if (isStaleSession(error)) return { kind: 'aborted' }
    // Including 404 ORDER_NOT_FOUND (T-A5-11): "no retained receipt at lookup time" is not proof that nothing was placed.
    // The original POST may still be committing, or the receipt may have been pruned. The key is the only way to
    // reconcile, so it stays; the only way to drop it is the user's explicit `stopTracking`. Same for 401, 403, 429,
    // 503, 5xx, network, an unreadable answer and any other 404.
    return { error, kind: 'unknown', pending: rec }
  }
}

/** True for the receipt miss (404 ORDER_NOT_FOUND): the one unknown a later check may well turn into a found order. */
export function isReceiptMiss(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.code === 'ORDER_NOT_FOUND'
}

export type StopTrackingResult = 'stopped' | 'not_found' | 'aborted' | 'storage_error'

/**
 * The user's explicit "Stop tracking" on a waiting order (T-A5-11). Local only: no network call, no POST, no lookup. It
 * clears this wallet's record only if its key is still the one the user saw (`clearIf`), under the wallet's lock so it
 * cannot race a place or a check. The order may still exist on the server and may still appear in the paper portfolio.
 */
export function stopTracking(deps: OrderFlowDeps, key: string): Promise<StopTrackingResult> {
  return withWalletLock(deps.wallet, async () => {
    if (!deps.valid()) return 'aborted'
    try {
      // Read first so unreadable storage is reported, not mistaken for "nothing to stop".
      const saved = await deps.store.load(deps.wallet)
      if (!deps.valid()) return 'aborted'
      if (!saved || saved.key !== key) return 'not_found'
      return (await deps.store.clearIf(deps.wallet, key)) ? 'stopped' : 'not_found'
    } catch {
      // Local only: the store is the only thing that can fail here. An unreadable record (PendingStorageError) or a
      // rejected deletion (e.g. SecureStore's DeleteException, T-A6-04e) both leave the record in place; report it.
      return 'storage_error'
    }
  })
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

/** "Check order": asks the server, read-only, what became of the saved order's key. Never sends the order. */
export function checkPendingOrder(deps: OrderFlowDeps): Promise<FlowResult> {
  return withWalletLock(deps.wallet, async () => {
    if (!deps.valid()) return { kind: 'aborted' }
    const seconds = deps.cooldownSeconds()
    if (seconds > 0) return { kind: 'cooling', seconds }
    const saved = await readSaved(deps)
    if (saved.failed) return { during: 'check', kind: 'storage_error' }
    if (!deps.valid()) return { kind: 'aborted' }
    if (!saved.rec) return { kind: 'none' }
    if (isExpired(saved.rec, deps.nowSec())) {
      // Past the server's receipt retention: it can no longer be looked up, and it must not linger as "waiting".
      await deps.store.clearIf(saved.rec.wallet, saved.rec.key).catch(() => undefined)
      return { kind: 'none' }
    }
    return lookupSaved(deps, saved.rec)
  })
}

export interface PlaceOptions {
  /** T-PD-08 A3: the exits the pre-trade check used; the order is refused if the reloaded signal's differ. */
  expect?: { sl_pct?: number; tp_pct?: number }
  /** T-PD-08 A6: the idempotency key to send with, already saved in the diary entry; a new one when absent. */
  key?: string
  /** T-PD-28: 1 to 125 (default 1); `sizeUsd` is then the margin. A signal order is always long. */
  leverage?: number
  /** T-PD-30: the plan's loss limit per trade, whole dollars, sent so the server can hold the order to it. */
  maxLossUsd?: number
}

/** One signal plan, one preset size (whole virtual dollars). */
export function placeFromSignal(
  deps: OrderFlowDeps,
  signalId: string,
  sizeUsd: number,
  opts: PlaceOptions = {},
): Promise<FlowResult> {
  return withWalletLock(deps.wallet, () => place(deps, signalId, sizeUsd, opts))
}

async function place(deps: OrderFlowDeps, signalId: string, sizeUsd: number, opts: PlaceOptions): Promise<FlowResult> {
  const stop = await gate(deps)
  if (stop) return stop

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
  if (opts.expect && (opts.expect.sl_pct !== signal.sl_pct || opts.expect.tp_pct !== signal.tp_pct)) {
    return {
      error: new OrderRefusal("This signal's stop or target changed since it was checked, so no order was placed."),
      kind: 'not_placed',
    }
  }
  const check = canPaperTrade(signal, deps.nowSec())
  if (!check.ok) return { error: new OrderRefusal(`${check.why} No order was placed.`), kind: 'not_placed' }
  const leverage = opts.leverage ?? 1
  if (!Number.isInteger(leverage) || leverage < LEVERAGE_MIN || leverage > LEVERAGE_MAX)
    return { error: new OrderRefusal('Leverage must be 1× to 125×, so no order was placed.'), kind: 'not_placed' }
  if (stopBeyondLiquidation(signal.sl_pct!, leverage))
    return {
      error: new OrderRefusal(`This signal's stop is at or past the liquidation price at ${leverage}×. No order was placed.`),
      kind: 'not_placed',
    }
  const levels = close === null ? null : ticketLevels(close, 'long', signal.sl_pct!, signal.tp_pct!)
  if (!levels) {
    return {
      error: new OrderRefusal('The latest price could not be used to set the stop and target, so no order was placed.'),
      kind: 'not_placed',
    }
  }

  const order: OrderRequest = {
    direction: 'LONG',
    horizon_bars: signal.horizon_bars,
    leverage,
    market_id: signal.market_id,
    notional_micro_usd: usdToMicro(sizeUsd),
    ...(opts.maxLossUsd !== undefined ? { max_loss_micro_usd: usdToMicro(opts.maxLossUsd) } : {}),
    setup_id: signal.setup_id ?? null,
    side: 'long',
    sl_price: levels.sl_price,
    tp_price: levels.tp_price,
  }
  const what = `${signal.market_id} · ${positionLabel('long', leverage)} · ${signal.rule_name ?? signal.setup_id ?? 'signal'}`
  return saveThenPost(deps, order, what, opts.key)
}

/** Rules 2 and 3 for any order: nothing in the way (a wait, an unreadable store, a saved unconfirmed order). */
async function gate(deps: OrderFlowDeps): Promise<FlowResult | null> {
  if (!deps.valid()) return { kind: 'aborted' }
  let seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }
  const saved = await readSaved(deps)
  if (saved.failed) return { during: 'place', kind: 'storage_error' }
  if (!deps.valid()) return { kind: 'aborted' }
  seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }
  if (saved.rec) return { kind: 'blocked', pending: saved.rec }
  return null
}

const OWN_MARKETS = new Set<string>(Object.values(MARKET_IDS))

export interface OwnIdeaOptions {
  /** The close the screen showed the levels from; the order is refused if the fresh one differs (as A3 for exits). */
  expectCloseMicro?: number
  /** The idempotency key, already saved in the diary entry; a new one when absent. */
  key?: string
  /** T-PD-30: the plan's loss limit per trade, whole dollars. */
  maxLossUsd?: number
}

/**
 * T-PD-16: a paper order from the user's own idea, with no signal (`setup_id: null`). The same lock, gate, fresh close,
 * exact levels, save-before-send and single POST as a signal order; only the source of market, exits and time limit
 * differs.
 */
export function placeOwnIdea(deps: OrderFlowDeps, spec: OwnIdeaSpec, opts: OwnIdeaOptions = {}): Promise<FlowResult> {
  return withWalletLock(deps.wallet, async () => {
    const stop = await gate(deps)
    if (stop) return stop
    const refuse = (why: string): FlowResult => ({ error: new OrderRefusal(why), kind: 'not_placed' })
    if (!OWN_MARKETS.has(spec.market_id)) return refuse('This market is not offered, so no order was placed.')
    if (!Number.isInteger(spec.horizon_bars) || spec.horizon_bars < HOURS_MIN || spec.horizon_bars > HOURS_MAX)
      return refuse('The time limit must be 1 to 720 hours, so no order was placed.')
    let close: number | null
    try {
      close = await deps.fetchLastClose(spec.market_id)
    } catch (error) {
      return { error, kind: 'not_placed' }
    }
    if (!deps.valid()) return { kind: 'aborted' }
    if (opts.expectCloseMicro !== undefined && close !== null && close !== opts.expectCloseMicro)
      return refuse('A new hourly close came in since you looked, so the levels changed. No order was placed. Check the new levels.')
    const side = spec.side ?? 'long'
    const leverage = spec.leverage ?? 1
    if (!Number.isInteger(leverage) || leverage < LEVERAGE_MIN || leverage > LEVERAGE_MAX)
      return refuse('Leverage must be 1× to 125×, so no order was placed.')
    if (stopBeyondLiquidation(spec.sl_pct, leverage))
      return refuse('The stop is at or past the liquidation price, so no order was placed.')
    const levels = close === null ? null : ticketLevels(close, side, spec.sl_pct, spec.tp_pct)
    if (!levels)
      return refuse('The latest price could not be used to set the stop and target, so no order was placed.')
    const order: OrderRequest = {
      direction: side === 'long' ? 'LONG' : 'SHORT',
      horizon_bars: spec.horizon_bars,
      leverage,
      market_id: spec.market_id,
      notional_micro_usd: usdToMicro(spec.sizeUsd),
      ...(opts.maxLossUsd !== undefined ? { max_loss_micro_usd: usdToMicro(opts.maxLossUsd) } : {}),
      setup_id: null,
      side,
      sl_price: levels.sl_price,
      tp_price: levels.tp_price,
    }
    return saveThenPost(deps, order, `${spec.market_id} · ${positionLabel(side, leverage)} · ${OWN_IDEA_CLAIM}`, opts.key)
  })
}

/** Rule 5 then 6 and 7: the (body, key) pair is saved before the one POST. */
async function saveThenPost(deps: OrderFlowDeps, order: OrderRequest, intent: string, key?: string): Promise<FlowResult> {
  const rec: PendingOrder = {
    body: JSON.stringify(order),
    created_ts: deps.nowSec(),
    intent,
    key: key ?? deps.newKey(),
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
  return post(deps, rec)
}
