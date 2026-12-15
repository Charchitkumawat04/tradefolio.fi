// The pre-trade check (T-PD-01 P2, PLAN_DIARY.md part (c)). Computed from the saved plan before a paper order is sent,
// and again at the tap with a fresh clock and count; the tap's result is what the diary stores. Pure.
//
// Hard limits (no order can be placed past them): loss at the stop, trades today. They use the limits that hold today
// (`limitsForToday`), so a looser limit saved now starts tomorrow.
// Mismatches (need "This breaks my plan", and mark the trade): size, my hours, each unticked rule.
// Loss at the stop is measured at the paper order's own stop, the signal's, on an unleveraged position: that is the order
// the app places (criterion 11). Size is compared with the plan's position size, because a 1× paper order of that size
// loses the same dollars at the stop as the leveraged trade the plan describes.

import type { AssetId } from '@/features/local/local-store'
import { microUsd } from '@/features/paper/paper-format'

import {
  hourLabel,
  inCoinWindow,
  localDayStart,
  MICRO,
  pct1,
  planFigures,
  timeLabel,
  toBp,
  toMicro,
  type TodayLimits,
  type TradingPlan,
  usd,
} from './plan'

export type RowId = 'size' | 'loss' | 'trades' | 'hours'
export type RowState = 'pass' | 'mismatch' | 'hard'

export interface CheckRow {
  id: RowId
  name: string
  state: RowState
  text: string
}

export interface RuleTick {
  id: string
  /** 1-based, in the plan's order. */
  n: number
  text: string
  ticked: boolean
}

export interface CheckOutcome {
  rows: CheckRow[]
  rules: RuleTick[]
  outcome: 'follows' | 'breaks' | 'hard'
  /** "Over size, outside my hours, Rule 2 unchecked": what does not match, in that order. Empty when nothing does. */
  breakList: string
  /** The line under the button; null when a hard limit is passed (the banner replaces it). */
  line: string | null
  alertTitle: string
  alertBody: string
  hardBanner: { title: string; body: string } | null
}

export interface CheckInput {
  plan: TradingPlan
  limits: TodayLimits
  asset: AssetId
  sizeUsd: number
  /** The paper order's stop as a fraction (0.015 = 1.5%): the signal's, or the user's own. Null: none entered yet. */
  stopPct: number | null
  /** T-PD-16: the user's own idea; its stop is "your stop", not the signal's. */
  own?: boolean
  nowSec: number
  /** The phone's zone, minutes east of UTC. */
  tz: number
  tradesToday: number
  tickedRuleIds: string[]
}

export const ROW_NAME: Record<RowId, string> = {
  hours: 'My hours',
  // A check at the signal's stop before fees, never "the most I can lose" (T-PD-08 B3).
  loss: 'Loss limit at the stop, before fees',
  size: 'Size',
  trades: 'Trades today',
}

/** The hours row's name when the market itself is not in the plan. */
export const MARKETS_ROW_NAME = 'My markets'

const NO_STOP = 'Enter a stop to check the loss limit.'

export const ORDER_CHIPS = [100, 500, 1000, 2500] as const

/**
 * "Over size, outside my hours, Rule 2 unchecked": what does not match, each rule by its number (T-PD-08 B5). The diary
 * says "missed" for a rule, after the fact.
 */
export function breakListOf(rows: CheckRow[], rules: RuleTick[], rule: 'unchecked' | 'missed' = 'unchecked'): string {
  const parts: string[] = []
  if (rows.some((r) => r.id === 'size' && r.state === 'mismatch')) parts.push('Over size')
  if (rows.some((r) => r.id === 'hours' && r.state === 'mismatch'))
    parts.push(parts.length ? 'outside my hours' : 'Outside my hours')
  for (const r of rules) if (!r.ticked) parts.push(`Rule ${r.n} ${rule}`)
  return parts.join(', ')
}

/** The list inside a sentence: "over size, Rule 2 unchecked" (a rule keeps its capital). */
function inSentence(list: string): string {
  return list.startsWith('Rule') ? list : `${list.charAt(0).toLowerCase()}${list.slice(1)}`
}

/** The paper order's loss at the signal's stop, integer micro-USD (rounded at the micro-dollar, never at the cent). */
export function lossAtStopMicro(sizeUsd: number, stopPct: number): number {
  return Math.round(toMicro(sizeUsd) * stopPct)
}

/** The largest whole-dollar size whose loss at the stop is within the limit, checked in micro-USD. */
function largestSizeWithin(limitMicro: number, stopPct: number): number {
  if (stopPct <= 0) return 0
  let s = Math.floor(limitMicro / MICRO / stopPct)
  while (s > 0 && lossAtStopMicro(s, stopPct) > limitMicro) s -= 1
  while (lossAtStopMicro(s + 1, stopPct) <= limitMicro) s += 1
  return s
}

export function preTradeCheck(i: CheckInput): CheckOutcome {
  const p = i.plan
  // Compared in exact integer micro-USD before anything is rounded for display (T-PD-08 B1).
  const position = planFigures(p).positionMicro ?? 0
  const limit = toMicro(i.limits.maxLossPerTradeUsd)
  const maxTrades = i.limits.maxTradesPerDay
  const size = toMicro(i.sizeUsd)
  // No stop entered (an own idea): the loss limit cannot be checked, so it never passes at $0.00.
  const stopPct = i.stopPct
  const loss = stopPct === null ? 0 : lossAtStopMicro(i.sizeUsd, stopPct)
  const atStop = i.own ? 'at your stop' : "at this signal's stop"

  const sizeOk = size <= position
  const lossOk = stopPct !== null && loss <= limit
  const tradesOk = i.tradesToday < maxTrades
  const where = inCoinWindow(p, i.asset, i.nowSec, i.tz)
  const coin = p.coins[i.asset]

  const rows: CheckRow[] = [
    {
      id: 'size',
      name: ROW_NAME.size,
      state: sizeOk ? 'pass' : 'mismatch',
      text: `${microUsd(size)}, ${sizeOk ? 'within' : 'above'} your ${microUsd(position)} position size.`,
    },
    {
      id: 'loss',
      name: ROW_NAME.loss,
      state: lossOk ? 'pass' : 'hard',
      text:
        stopPct === null
          ? NO_STOP
          : `${microUsd(loss)} ${atStop}, ${lossOk ? 'within' : 'above'} your ${microUsd(limit)} limit.`,
    },
    {
      id: 'trades',
      name: ROW_NAME.trades,
      state: tradesOk ? 'pass' : 'hard',
      text: tradesOk
        ? `This is trade ${i.tradesToday + 1} of ${maxTrades}.`
        : `You have placed ${i.tradesToday} of ${maxTrades} today.`,
    },
    {
      id: 'hours',
      // The row says what fails: the market itself, or the hours for it.
      name: where === 'not_in_plan' ? MARKETS_ROW_NAME : ROW_NAME.hours,
      state: where === 'inside' ? 'pass' : 'mismatch',
      text:
        where === 'not_in_plan'
          ? `${i.asset} is not in your plan.`
          : coin.anyTime
            ? `${i.asset}, any time.`
            : `${i.asset}, ${hourLabel(coin.fromHour)} to ${hourLabel(coin.toHour)}. It is ${timeLabel(i.nowSec, i.tz)}.`,
    },
  ]

  const rules: RuleTick[] = p.rules.map((r, k) => ({
    id: r.id,
    n: k + 1,
    text: r.text,
    ticked: i.tickedRuleIds.includes(r.id),
  }))
  const breakList = breakListOf(rows, rules)

  let hardBanner: CheckOutcome['hardBanner'] = null
  if (!tradesOk) {
    hardBanner = {
      body: `You have placed ${i.tradesToday} of ${maxTrades} trades today. Paper orders open again at midnight.`,
      title: 'Done for today',
    }
  } else if (stopPct === null) {
    hardBanner = { body: NO_STOP, title: 'No stop entered' }
  } else if (!lossOk) {
    const maxSize = largestSizeWithin(limit, stopPct)
    // T-PD-08 B10 (UXR cuts 07–13): the row above already says the size and the stop; the banner keeps the comparison
    // and the size that recovers.
    hardBanner = {
      body:
        `${microUsd(loss)} > ${microUsd(limit)} before fees. ` +
        (maxSize >= ORDER_CHIPS[0]
          ? `Sizes up to ${usd(maxSize)} stay within it.`
          : 'No size on this card stays within it.'),
      title: 'Past your loss limit',
    }
  }

  const outcome: CheckOutcome['outcome'] = hardBanner ? 'hard' : breakList ? 'breaks' : 'follows'
  return {
    alertBody: 'The diary will mark it "Broke the plan" whatever the result.',
    alertTitle: `Breaks your plan: ${inSentence(breakList)}`,
    breakList,
    hardBanner,
    line: outcome === 'hard' ? null : outcome === 'breaks' ? `${breakList}.` : 'Follows my plan.',
    outcome,
    rows,
    rules,
  }
}

/**
 * Each of the signal's exits that differs from the plan's, as its own sentence (T-PD-08 B3, UXR P2.7). Either plan exit
 * may be empty; an empty one is not compared. Signal exits are fractions (0.015), plan exits per cents (1.5).
 */
export function exitDifferences(p: TradingPlan, slFrac: number | undefined, tpFrac: number | undefined): string[] {
  const out: string[] = []
  if (slFrac !== undefined && p.stopLossPct !== null && toBp(p.stopLossPct) !== Math.round(slFrac * 10_000)) {
    out.push(`This signal's stop is ${pct1(slFrac * 100)}; your plan says ${pct1(p.stopLossPct)}.`)
  }
  if (tpFrac !== undefined && p.takeProfitPct !== null && toBp(p.takeProfitPct) !== Math.round(tpFrac * 10_000)) {
    out.push(`This signal's target is ${pct1(tpFrac * 100)}; your plan says ${pct1(p.takeProfitPct)}.`)
  }
  return out
}

/** The order may be sent: one line of reasoning, no hard limit passed, and a break confirmed. */
export function canPlace(o: CheckOutcome, a: { confirmedBreak: boolean; reasoning: string }): boolean {
  if (a.reasoning.trim().length === 0) return false
  if (o.outcome === 'hard') return false
  return o.outcome === 'follows' || a.confirmedBreak
}

/** (c).2: the largest chip not above the plan's position size; $100 if all are above; $500 (today's default) without one. */
export function defaultChip(positionUsd: number | null): number {
  if (positionUsd === null) return 500
  const fit = ORDER_CHIPS.filter((c) => c <= positionUsd)
  return fit.at(-1) ?? ORDER_CHIPS[0]
}

/**
 * Paper orders placed since local midnight, not counting any cancelled before it filled (or refused, which never
 * exists). With the portfolio loaded: the server's orders plus this device's sends whose answer was lost and that the
 * server has not shown yet. Without it: this device's sends from the diary.
 */
export function tradesToday(
  nowSec: number,
  tz: number,
  src: {
    orders: { created_ts: number; status: string; entry_ts?: number | null }[] | null
    unconfirmedSendTimes: number[]
    diarySendTimes?: number[]
  },
): number {
  const day = localDayStart(nowSec, tz)
  const today = (t: number) => t >= day && t < day + 86_400
  if (src.orders) {
    const counted = src.orders.filter((o) => today(o.created_ts) && !(o.status === 'CANCELLED' && !o.entry_ts))
    return counted.length + src.unconfirmedSendTimes.filter(today).length
  }
  return (src.diarySendTimes ?? []).filter(today).length
}
