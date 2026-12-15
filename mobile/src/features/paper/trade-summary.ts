// T-PD-26: the paper result ring, the summary figures and the trade cards, as pure data (no React), so every sum, group
// and line is tested. Money stays in integer micro-USD until it is formatted. Virtual money only: every label that
// names a result says "paper".

import type { Order } from '@/features/data/api'
import { pct } from '@/features/data/format'

import { microUsd, signedMicroUsd } from './paper-format'

// ---- side and leverage -------------------------------------------------------------------------------------------

export type Side = 'long' | 'short'

/**
 * T-PD-27 adds `side` ("long" | "short") and `leverage` (1..10) to order views. Read them when present; otherwise the
 * older `direction`, then long. Leverage defaults to 1.
 */
export function sideOf(o: Order): Side {
  const s = (o as Order & { side?: unknown }).side
  if (s === 'long' || s === 'short') return s
  if (o.direction === 'SHORT') return 'short'
  return 'long'
}

export function leverageOf(o: Order): number {
  const l = (o as Order & { leverage?: unknown }).leverage
  return typeof l === 'number' && Number.isInteger(l) && l >= 1 && l <= 10 ? l : 1
}

/** "Long 1×", "Short 3×". */
export function sideLine(o: Order): string {
  return `${sideOf(o) === 'short' ? 'Short' : 'Long'} ${leverageOf(o)}×`
}

// ---- the ring and the summary ------------------------------------------------------------------------------------

export interface RingSums {
  /** Sum of the results of winning closed trades, micro-USD (≥ 0). */
  winsMicro: number
  /** Sum of the losses of losing closed trades, as a positive number, micro-USD (≥ 0). */
  lossesMicro: number
  /** winsMicro − lossesMicro. */
  netMicro: number
  won: number
  lost: number
  /** Closed trades with a result (won, lost or exactly even). */
  closed: number
  /** The most negative closed result, micro-USD; null when no closed trade lost. */
  largestLossMicro: number | null
}

const closedResult = (o: Order): number | null =>
  o.status === 'CLOSED' && typeof o.pnl_micro_usd === 'number' && Number.isFinite(o.pnl_micro_usd) ? o.pnl_micro_usd : null

/** Winning against losing closed paper trades of the journey's orders. Open, pending and cancelled trades are left out. */
export function ringSums(orders: readonly Order[]): RingSums {
  let winsMicro = 0
  let lossesMicro = 0
  let won = 0
  let lost = 0
  let closed = 0
  let largestLossMicro: number | null = null
  for (const o of orders) {
    const r = closedResult(o)
    if (r === null) continue
    closed += 1
    if (r > 0) {
      winsMicro += r
      won += 1
    } else if (r < 0) {
      lossesMicro += -r
      lost += 1
      if (largestLossMicro === null || r < largestLossMicro) largestLossMicro = r
    }
  }
  return { closed, largestLossMicro, lossesMicro, lost, netMicro: winsMicro - lossesMicro, winsMicro, won }
}

/** The ring's two segments as fractions of the circle. Both 0 when nothing closed with a result (the grey ring). */
export function ringFractions(s: Pick<RingSums, 'winsMicro' | 'lossesMicro'>): { win: number; loss: number } {
  const total = s.winsMicro + s.lossesMicro
  if (total <= 0) return { loss: 0, win: 0 }
  return { loss: s.lossesMicro / total, win: s.winsMicro / total }
}

export const RING_LABEL = 'Net paper result'
export const RING_EMPTY = 'No closed paper trades yet.'

/** What the ring says, in words too (colour is never the only signal). */
export function ringText(s: RingSums, journey: number) {
  return {
    a11y:
      s.closed === 0
        ? `${RING_LABEL}, journey ${journey}: ${RING_EMPTY}`
        : `${RING_LABEL}, journey ${journey}: ${signedMicroUsd(s.netMicro)}. Winning paper trades ${signedMicroUsd(s.winsMicro)}, losing paper trades ${signedMicroUsd(-s.lossesMicro)}.`,
    empty: s.closed === 0 ? RING_EMPTY : null,
    journey: `Journey ${journey}`,
    label: RING_LABEL,
    value: signedMicroUsd(s.netMicro),
  }
}

/** Fees as a cost: "−$1.20"; "$0.00" when none. */
export function feesText(micro: number): string {
  return micro > 0 ? signedMicroUsd(-micro) : microUsd(0)
}

/** The four figures under the ring. Every result carries + or −. */
export function summaryCards(
  s: RingSums,
  p: { equityMicro: number; startMicro: number; feesMicro: number },
): { label: string; value: string; sub: string }[] {
  return [
    {
      label: 'Paper balance',
      sub: `${signedMicroUsd(p.equityMicro - p.startMicro)} since the ${microUsd(p.startMicro, 0)} start`,
      value: microUsd(p.equityMicro),
    },
    { label: 'Closed trades', sub: `${s.won} won · ${s.lost} lost`, value: String(s.closed) },
    {
      label: 'Largest loss',
      sub: s.largestLossMicro === null ? 'No losing paper trade yet' : 'One closed paper trade',
      value: s.largestLossMicro === null ? microUsd(0) : signedMicroUsd(s.largestLossMicro),
    },
    { label: 'Fees paid', sub: 'Both sides of every fill', value: feesText(p.feesMicro) },
  ]
}

// ---- trade cards -------------------------------------------------------------------------------------------------

export type CardTone = 'up' | 'down' | 'flat'

export interface TradeCardModel {
  id: string
  base: string
  side: string
  /** "$84.10 → $86.02", "$84.10 → Open", "Pending". */
  prices: string
  /** "14:00 → 18:00 UTC", "Placed 14:23 UTC". */
  time: string
  /** "+$12.30" and "+2.46%", or null while there is no result yet. */
  result: string | null
  resultPct: string | null
  /** The large line: the result, or the state while there is none ("Open", "Pending", "Cancelled"). */
  headline: string
  tone: CardTone
  /** How it closed, or where it stands. */
  how: string
  /**
   * Where the exit (or, while open, the fill) sat between the stop (0) and the target (1); null when there is no price
   * to place or the levels are unusable.
   */
  bar: { at: number; kind: 'exit' | 'entry' } | null
  a11y: string
}

const LIQUIDATED = /^liquidat/i

/** How a trade closed, or where it stands. */
export function howLine(o: Order): string {
  if (o.status === 'PENDING') return 'Pending · fills at the next hourly open'
  if (o.status === 'OPEN') return o.close_requested ? 'Open · closes at the next hourly open' : 'Open'
  if (o.status === 'CANCELLED') return 'Cancelled'
  const r = String(o.exit_reason ?? '')
  if (LIQUIDATED.test(r)) return 'Liquidated'
  switch (r) {
    case 'TP':
      return 'Target hit'
    case 'SL':
      return 'Stop hit'
    case 'TIMEOUT':
      return 'Time limit'
    case 'MANUAL':
      return 'Closed by hand'
    case 'GAP':
      return 'Closed after a gap in the data'
    default:
      return 'Closed'
  }
}

/** 0 at the stop, 1 at the target, for a long or a short (the formula is the same). Clamped; null if unusable. */
export function barPosition(price: number, stop: number, target: number): number | null {
  if (![price, stop, target].every(Number.isFinite) || stop === target) return null
  return Math.min(1, Math.max(0, (price - stop) / (target - stop)))
}

const hhmm = (ts: number) => {
  const d = new Date(ts * 1000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** The margin a result is measured against: T-PD-27's margin field when present, else the order's size. */
function marginMicro(o: Order): number {
  const m = (o as Order & { margin_micro_usd?: unknown }).margin_micro_usd
  return typeof m === 'number' && m > 0 ? m : o.notional_micro_usd
}

export function tradeCard(o: Order): TradeCardModel {
  const base = o.market_id.split('-')[0] ?? o.market_id
  const side = sideLine(o)
  const entry = typeof o.entry_price === 'number' ? microUsd(o.entry_price) : null
  const exit = typeof o.exit_price === 'number' ? microUsd(o.exit_price) : null
  const prices =
    o.status === 'PENDING'
      ? 'Pending'
      : o.status === 'CANCELLED'
        ? entry
          ? `${entry} → Cancelled`
          : 'Cancelled before it filled'
        : `${entry ?? '—'} → ${o.status === 'OPEN' ? 'Open' : (exit ?? '—')}`
  const from = o.entry_ts ?? null
  const to = o.exit_ts ?? null
  const time =
    from !== null && to !== null
      ? `${hhmm(from)} → ${hhmm(to)} UTC`
      : from !== null
        ? `${hhmm(from)} → now UTC`
        : `Placed ${hhmm(o.created_ts)} UTC`
  const r = closedResult(o)
  const margin = marginMicro(o)
  const result = r === null ? null : signedMicroUsd(r)
  const resultPct = r === null || margin <= 0 ? null : pct((r / margin) * 100)
  const tone: CardTone = r === null || r === 0 ? 'flat' : r > 0 ? 'up' : 'down'
  const at =
    typeof o.exit_price === 'number'
      ? barPosition(o.exit_price, o.sl_price, o.tp_price)
      : o.status === 'OPEN' && typeof o.entry_price === 'number'
        ? barPosition(o.entry_price, o.sl_price, o.tp_price)
        : null
  const bar = at === null ? null : { at, kind: typeof o.exit_price === 'number' ? ('exit' as const) : ('entry' as const) }
  const how = howLine(o)
  const a11y = [
    `${side} ${base}`,
    prices,
    time,
    result ? `paper result ${result}${resultPct ? `, ${resultPct}` : ''}` : null,
    how,
  ]
    .filter(Boolean)
    .join('. ')
  const headline =
    result ?? (o.status === 'PENDING' ? 'Pending' : o.status === 'OPEN' ? 'Open' : o.status === 'CANCELLED' ? 'Cancelled' : 'Closed')
  return { a11y, bar, base, headline, how, id: o.id, prices, result, resultPct, side, time, tone }
}

// ---- grouping by UTC day -----------------------------------------------------------------------------------------

export interface DayGroup {
  /** Unix seconds of the UTC midnight that starts the day. */
  dayStart: number
  label: string
  /** Sum of the closed results placed that day, micro-USD; null when none closed. */
  totalMicro: number | null
  orders: Order[]
}

const DAY = 86_400
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function utcDayStart(ts: number): number {
  return Math.floor(ts / DAY) * DAY
}

/** "Today", "Yesterday", else "Tue, 15 Dec" (UTC days). */
export function dayLabel(dayStart: number, nowSec: number): string {
  const today = utcDayStart(nowSec)
  if (dayStart === today) return 'Today'
  if (dayStart === today - DAY) return 'Yesterday'
  const d = new Date(dayStart * 1000)
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** Paper trades newest first (by when they were placed), grouped by UTC day, each day with its closed total. */
export function groupByDay(orders: readonly Order[], nowSec: number): DayGroup[] {
  const sorted = [...orders].sort((a, b) => b.created_ts - a.created_ts || (a.id < b.id ? 1 : -1))
  const groups: DayGroup[] = []
  for (const o of sorted) {
    const start = utcDayStart(o.created_ts)
    let g = groups[groups.length - 1]
    if (!g || g.dayStart !== start) {
      g = { dayStart: start, label: dayLabel(start, nowSec), orders: [], totalMicro: null }
      groups.push(g)
    }
    g.orders.push(o)
    const r = closedResult(o)
    if (r !== null) g.totalMicro = (g.totalMicro ?? 0) + r
  }
  return groups
}

/** The day's total line: "+$12.30 paper" or null when nothing closed that day. */
export function dayTotalText(g: Pick<DayGroup, 'totalMicro'>): string | null {
  return g.totalMicro === null ? null : `${signedMicroUsd(g.totalMicro)} paper`
}
