// Placing a paper order from a signal, and finding out what happened to one whose answer was lost (reviews A04, A06, A07).
// Pure orchestration over injected pieces (storage, network, clock), so every ordering rule is unit-tested.
//
// Rules:
// 1. Nothing is sent while a write cooldown from a 429/503 is running (A07).
// 2. A wallet has at most one saved, unconfirmed order. While one exists no new order is built or sent; the user checks it
//    first, which replays the SAME body with the SAME key (A04).
// 3. At the tap the signal is fetched again and eligibility is judged with a fresh clock; the levels come from the latest
//    completed close fetched now (A06).
// 4. The (body, key) pair is saved BEFORE it is sent. If it cannot be saved, nothing is sent.
// 5. Only a definite answer ends the saved record: an order came back, or the server refused. Network failure, 5xx,
//    CONFLICT and an unreadable answer keep it.

import { ApiError, type Order, type OrderRequest, type SignalRecord } from '@/features/data/api'

import { outcomeUnknown } from './idempotency'
import { canPaperTrade, orderLevels } from './order-plan'
import type { PendingOrder, PendingStore } from './pending-order'
import { usdToMicro } from './paper-format'

export type FlowResult =
  /** The server returned an order. Its `status` is what it is now (a replay may be OPEN, CLOSED or CANCELLED). */
  | { kind: 'placed'; order: Order }
  /** Definitely not placed: the app stopped before sending, or the server refused. `error` is an ApiError or OrderRefusal. */
  | { kind: 'not_placed'; error: unknown }
  /** Sent, but the answer is unknown. The order may exist; the saved record is kept. */
  | { kind: 'unknown'; error: unknown; pending: PendingOrder }
  /** An earlier unconfirmed order must be checked first; nothing new was built or sent. */
  | { kind: 'blocked'; pending: PendingOrder }
  /** A write cooldown is running; nothing was sent. */
  | { kind: 'cooling'; seconds: number }
  /** Check requested but nothing is saved. */
  | { kind: 'none' }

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
  /** The current signals feed. */
  fetchSignals: () => Promise<SignalRecord[]>
  /** Close of the latest completed hourly bar, integer micro-USD, or null if there is none. */
  fetchLastClose: (marketId: string) => Promise<number | null>
  /** POST the saved body with the saved key. */
  send: (bodyJson: string, key: string) => Promise<Order>
}

async function replay(deps: OrderFlowDeps, rec: PendingOrder): Promise<FlowResult> {
  try {
    const order = await deps.send(rec.body, rec.key)
    await deps.store.clear(rec.wallet).catch(() => undefined)
    return { kind: 'placed', order }
  } catch (error) {
    if (outcomeUnknown(error)) return { kind: 'unknown', error, pending: rec }
    // A definite refusal (or a 401): the server did not place it, so the saved pair has done its job.
    await deps.store.clear(rec.wallet).catch(() => undefined)
    return { kind: 'not_placed', error }
  }
}

/** "Check order": replays the saved request unchanged. */
export async function checkPendingOrder(deps: OrderFlowDeps): Promise<FlowResult> {
  const seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }
  const rec = await deps.store.load(deps.wallet)
  if (!rec) return { kind: 'none' }
  return replay(deps, rec)
}

/** One signal plan, one preset size (whole virtual dollars). */
export async function placeFromSignal(deps: OrderFlowDeps, signalId: string, sizeUsd: number): Promise<FlowResult> {
  const seconds = deps.cooldownSeconds()
  if (seconds > 0) return { kind: 'cooling', seconds }

  const existing = await deps.store.load(deps.wallet)
  if (existing) return { kind: 'blocked', pending: existing }

  let signal: SignalRecord | undefined
  let close: number | null
  try {
    signal = (await deps.fetchSignals()).find((s) => s.id === signalId)
    if (signal) close = await deps.fetchLastClose(signal.market_id)
    else close = null
  } catch (error) {
    return { kind: 'not_placed', error } // nothing has been sent yet
  }
  if (!signal)
    return {
      kind: 'not_placed',
      error: new OrderRefusal('This signal is no longer in the feed, so no order was placed.'),
    }
  const check = canPaperTrade(signal, deps.nowSec())
  if (!check.ok) return { kind: 'not_placed', error: new OrderRefusal(`${check.why} No order was placed.`) }
  const levels = close === null ? null : orderLevels(close, signal.sl_pct!, signal.tp_pct!)
  if (!levels) {
    return {
      kind: 'not_placed',
      error: new OrderRefusal('The latest price could not be used to set the stop and target, so no order was placed.'),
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
  } catch {
    return {
      kind: 'not_placed',
      error: new ApiError(0, 'STORAGE', 'The order could not be saved safely on this device.'),
    }
  }
  return replay(deps, rec)
}
