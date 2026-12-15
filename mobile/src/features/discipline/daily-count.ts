// Today's paper orders for the daily limit (T-PD-08 A4). Pure.
//
// - The day is a fixed window: it starts at local midnight and, once started, does not move when the phone's zone or
//   daylight saving changes. The next day starts where it ended and lasts at least 24 hours (until the first local
//   midnight after that). A clock set back never starts a new day. So nothing can lower today's count or loosen a
//   limit early; at worst a day after a move east lasts longer.
// - The count is by distinct order id, from the union of every server list this phone has seen for the wallet (the
//   ledger, which keeps the orders of an earlier journey the server no longer lists) and this phone's diary. A filled
//   order counts even if it was cancelled later (for example at a kill switch); one cancelled before it filled does
//   not. A send in flight, or whose answer was lost, holds a slot.
// - The count is trusted only after a server read during today's window. The limit is enforced on this phone; a
//   second phone with the same wallet keeps its own count.

import type { DiaryEntry } from './diary'
import { localDayStart } from './plan'

export interface DayWindow {
  start: number
  end: number
}

const DAY = 86_400

export function dayWindow(prev: DayWindow | null, nowSec: number, tz: number): DayWindow {
  if (prev && nowSec < prev.end) return prev
  const local = localDayStart(nowSec, tz)
  if (!prev || local >= prev.end + DAY) return { end: local + DAY, start: local }
  const start = prev.end
  let end = local + DAY
  while (end < start + DAY) end += DAY
  return { end, start }
}

export interface LedgerRow {
  id: string
  /** The server's acceptance time (created_ts). */
  ts: number
  status: string
  /** Seen filled at least once (entry time, or open or closed). Never goes back to false. */
  filled: boolean
}

export interface CountLedger {
  rows: LedgerRow[]
  /** When a server list was last read for this wallet; null if never. */
  serverOkTs: number | null
}

export const EMPTY_LEDGER: CountLedger = { rows: [], serverOkTs: null }

/** Rows older than this are dropped: they can no longer be in today's window. */
const KEEP = 3 * DAY

export function recordServerOrders(
  ledger: CountLedger,
  orders: { id: string; created_ts: number; status: string; entry_ts?: number | null }[],
  nowSec: number,
): CountLedger {
  const byId = new Map(ledger.rows.map((r) => [r.id, r]))
  for (const o of orders) {
    const prev = byId.get(o.id)
    const filled = !!prev?.filled || (o.entry_ts ?? null) !== null || o.status === 'OPEN' || o.status === 'CLOSED'
    byId.set(o.id, { filled, id: o.id, status: o.status, ts: o.created_ts })
  }
  return { rows: [...byId.values()].filter((r) => r.ts >= nowSec - KEEP), serverOkTs: nowSec }
}

const counts = (status: string | null, filled: boolean) => !(status === 'CANCELLED' && !filled)

export function countToday(
  w: DayWindow,
  ledger: CountLedger,
  diary: DiaryEntry[],
  wallet: string,
): { count: number; trusted: boolean } {
  const inDay = (t: number) => t >= w.start && t < w.end
  const known = new Map(ledger.rows.map((r) => [r.id, r]))
  const ids = new Set<string>()
  for (const r of ledger.rows) if (inDay(r.ts) && counts(r.status, r.filled)) ids.add(r.id)
  let inFlight = 0
  for (const e of diary) {
    if (e.wallet !== wallet || e.state === 'not_placed') continue
    if (e.orderId) {
      if (known.has(e.orderId)) continue // the server's time and status win
      if (inDay(e.createdTs) && counts(e.orderStatus, !!e.filled)) ids.add(e.orderId)
    } else if ((e.state === 'sending' || e.state === 'unknown') && inDay(e.createdTs)) {
      inFlight += 1
    }
  }
  const trusted = ledger.serverOkTs !== null && ledger.serverOkTs >= w.start
  return { count: ids.size + inFlight, trusted }
}
