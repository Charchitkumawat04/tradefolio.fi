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

import {
  hourLabel,
  inCoinWindow,
  localDayStart,
  planFigures,
  round2,
  timeLabel,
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
  /** "size, my hours, 1 rule": what does not match, in that order. Empty when nothing does. */
  breakList: string
  /** The line under the button; null when a hard limit is passed (the banner replaces it). */
  line: string | null
  alertBody: string
  hardBanner: { title: string; body: string } | null
}

export interface CheckInput {
  plan: TradingPlan
  limits: TodayLimits
  asset: AssetId
  sizeUsd: number
  /** The paper order's stop as a fraction (0.015 = 1.5%), from the signal. */
  stopPct: number
  nowSec: number
  /** The phone's zone, minutes east of UTC. */
  tz: number
  tradesToday: number
  tickedRuleIds: string[]
}

export const ROW_NAME: Record<RowId, string> = {
  hours: 'My hours',
  loss: 'Loss at the stop',
  size: 'Size',
  trades: 'Trades today',
}

export const ORDER_CHIPS = [100, 500, 1000, 2500] as const

const cents = (n: number) => Math.round(n * 100)

/** "size, my hours, 1 rule". */
export function breakListOf(rows: CheckRow[], rules: RuleTick[]): string {
  const parts: string[] = []
  if (rows.some((r) => r.id === 'size' && r.state === 'mismatch')) parts.push('size')
  if (rows.some((r) => r.id === 'hours' && r.state === 'mismatch')) parts.push('my hours')
  const k = rules.filter((r) => !r.ticked).length
  if (k) parts.push(`${k} ${k === 1 ? 'rule' : 'rules'}`)
  return parts.join(', ')
}

export function preTradeCheck(i: CheckInput): CheckOutcome {
  const p = i.plan
  const position = planFigures(p).positionUsd ?? 0
  const limit = i.limits.maxLossPerTradeUsd
  const maxTrades = i.limits.maxTradesPerDay
  const loss = round2(i.sizeUsd * i.stopPct)

  const sizeOk = cents(i.sizeUsd) <= cents(position)
  const lossOk = cents(loss) <= cents(limit)
  const tradesOk = i.tradesToday < maxTrades
  const where = inCoinWindow(p, i.asset, i.nowSec, i.tz)
  const coin = p.coins[i.asset]

  const rows: CheckRow[] = [
    {
      id: 'size',
      name: ROW_NAME.size,
      state: sizeOk ? 'pass' : 'mismatch',
      text: `${usd(i.sizeUsd)}, ${sizeOk ? 'within' : 'above'} your ${usd(position)} position size.`,
    },
    {
      id: 'loss',
      name: ROW_NAME.loss,
      state: lossOk ? 'pass' : 'hard',
      text: `${usd(loss)} before fees, ${lossOk ? 'within' : 'above'} your ${usd(limit)} limit.`,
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
      name: ROW_NAME.hours,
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
      body: `You have placed ${i.tradesToday} of ${maxTrades} trades today. Your plan stops here. Paper orders open again at midnight.`,
      title: 'Done for today',
    }
  } else if (!lossOk) {
    const maxSize = i.stopPct > 0 ? Math.floor(limit / i.stopPct) : 0
    hardBanner = {
      body:
        `At ${usd(i.sizeUsd)} this trade loses ${usd(loss)} at the stop. Your limit is ${usd(limit)}. ` +
        (maxSize >= ORDER_CHIPS[0]
          ? `Sizes up to ${usd(maxSize)} stay within it.`
          : 'No size on this card stays within it.'),
      title: 'Past your loss limit',
    }
  }

  const outcome: CheckOutcome['outcome'] = hardBanner ? 'hard' : breakList ? 'breaks' : 'follows'
  return {
    alertBody: `It does not match: ${breakList}. The diary will mark it "Broke the plan" whatever the result.`,
    breakList,
    hardBanner,
    line: outcome === 'hard' ? null : outcome === 'breaks' ? `Does not match: ${breakList}.` : 'Follows my plan.',
    outcome,
    rows,
    rules,
  }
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
