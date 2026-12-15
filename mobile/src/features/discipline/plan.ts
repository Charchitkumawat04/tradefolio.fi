// The trader's own trading plan (T-PD-01 P1, PLAN_DIARY.md part (b)). Pure: types, computed figures, what stops a save,
// fact lines, and when a hard limit starts. Everything describes the user's own trading and is stated as fact, never as
// advice. The paper engine stays unleveraged whatever the plan says (criterion 11). Times are the phone's local time:
// every function that needs a day or an hour takes the zone offset in minutes east of UTC (`tz`).

import type { AssetId } from '@/features/local/local-store'

export type MarginMode = 'spot' | 'isolated' | 'cross'
export type Market = 'spot' | 'perp'

/** One coin's place in the plan: on or off, its market, and "Any time" or one window of whole local hours. */
export interface CoinPlan {
  on: boolean
  market: Market
  anyTime: boolean
  /** 0–23. */
  fromHour: number
  /** 0–23, exclusive; may be earlier than `fromHour` (the window crosses midnight). */
  toHour: number
}

export interface PlanRule {
  id: string
  text: string
}

/** Numbers are null until entered. Money is US dollars; percentages are whole per cent (2 = 2%). */
export interface TradingPlan {
  capitalUsd: number | null
  /** Empty means all of the capital. Reserve is capital minus this. */
  availableUsd: number | null
  monthlyTargetPct: number | null
  marginMode: MarginMode
  leverage: number | null
  marginPerTradeUsd: number | null
  stopLossPct: number | null
  takeProfitPct: number | null
  maxLossPerTradeUsd: number | null
  maxTradesPerDay: number | null
  coins: Record<AssetId, CoinPlan>
  /** In the trader's order. */
  rules: PlanRule[]
}

export interface PlanVersion {
  version: number
  /** Unix seconds. */
  savedAt: number
  plan: TradingPlan
}

export const COIN_ORDER: AssetId[] = ['SOL', 'BTC', 'ETH']
export const COIN_NAME: Record<AssetId, string> = { BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana' }
export const MAX_RULES = 10
export const MAX_RULE_CHARS = 100

const newCoin = (): CoinPlan => ({ anyTime: true, fromHour: 9, market: 'spot', on: true, toHour: 17 })

/** (b).7: every box empty, Spot, all three coins on with "Any time", no rules. */
export const EMPTY_PLAN: TradingPlan = {
  availableUsd: null,
  capitalUsd: null,
  coins: { BTC: newCoin(), ETH: newCoin(), SOL: newCoin() },
  leverage: null,
  marginMode: 'spot',
  marginPerTradeUsd: null,
  maxLossPerTradeUsd: null,
  maxTradesPerDay: null,
  monthlyTargetPct: null,
  rules: [],
  stopLossPct: null,
  takeProfitPct: null,
}

// ---- formats (PLAN_DIARY.md: $1,250.00, 1.5%, 5×, 09:00, 15 Dec 2026) ------------------------------------------------

export const round2 = (n: number) => Math.round(n * 100) / 100
const cents = (n: number) => Math.round(n * 100)
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function usd(n: number): string {
  const v = round2(Math.abs(n))
  const body = v.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })
  return `${n < 0 && v !== 0 ? '−' : ''}$${body}`
}

/** One decimal: "40.0%". */
export function pct1(n: number): string {
  return `${(Math.round(n * 10) / 10).toFixed(1)}%`
}

/** One decimal, no unit: "2.0". */
export function one(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1)
}

/** A percentage without trailing zeros: "1", "1.5". */
export function pct(n: number): string {
  return String(Math.round(n * 100) / 100)
}

export function hourLabel(h: number): string {
  return `${String(h).padStart(2, '0')}:00`
}

/** Local wall clock as a Date read with UTC getters. */
function wall(sec: number, tz: number): Date {
  return new Date((sec + tz * 60) * 1000)
}

export function dateLabel(sec: number, tz: number): string {
  const d = wall(sec, tz)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

export function timeLabel(sec: number, tz: number): string {
  const d = wall(sec, tz)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/** "GMT+5:30", "GMT-5", "GMT". */
export function gmtLabel(tz: number): string {
  if (tz === 0) return 'GMT'
  const a = Math.abs(tz)
  const h = Math.floor(a / 60)
  const m = a % 60
  return `GMT${tz > 0 ? '+' : '-'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}

/** The phone's current offset, minutes east of UTC. */
export function deviceTz(): number {
  return -new Date().getTimezoneOffset()
}

// ---- computed lines ----------------------------------------------------------------------------------------------------

const has = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n)

export interface PlanFigures {
  reserveUsd: number | null
  reservePct: number | null
  monthlyTargetUsd: number | null
  /** Margin × leverage (spot: the margin). */
  positionUsd: number | null
  rewardToRisk: number | null
  /** Position × stop loss, before fees. */
  lossAtStopUsd: number | null
  maxLossPctOfCapital: number | null
  /** Most trades in a day × most to lose on one trade. */
  dayLossUsd: number | null
  dayLossPct: number | null
}

export function effectiveLeverage(p: TradingPlan): number | null {
  if (p.marginMode === 'spot') return 1
  return has(p.leverage) ? p.leverage : null
}

/** Available to trade: what was typed, or all of the capital when it is empty. */
export function availableOf(p: TradingPlan): number | null {
  return has(p.availableUsd) ? p.availableUsd : has(p.capitalUsd) ? p.capitalUsd : null
}

export function planFigures(p: TradingPlan): PlanFigures {
  const cap = has(p.capitalUsd) && p.capitalUsd > 0 ? p.capitalUsd : null
  const avail = availableOf(p)
  const lev = effectiveLeverage(p)
  const position = has(p.marginPerTradeUsd) && lev !== null ? round2(p.marginPerTradeUsd * lev) : null
  const reserve = cap !== null && avail !== null ? round2(cap - avail) : null
  const dayLoss =
    has(p.maxTradesPerDay) && has(p.maxLossPerTradeUsd) ? round2(p.maxTradesPerDay * p.maxLossPerTradeUsd) : null
  return {
    dayLossPct: dayLoss !== null && cap !== null ? (dayLoss / cap) * 100 : null,
    dayLossUsd: dayLoss,
    lossAtStopUsd: position !== null && has(p.stopLossPct) ? round2((position * p.stopLossPct) / 100) : null,
    maxLossPctOfCapital: has(p.maxLossPerTradeUsd) && cap !== null ? (p.maxLossPerTradeUsd / cap) * 100 : null,
    monthlyTargetUsd: cap !== null && has(p.monthlyTargetPct) ? round2((cap * p.monthlyTargetPct) / 100) : null,
    positionUsd: position,
    reservePct: reserve !== null && cap !== null ? (reserve / cap) * 100 : null,
    reserveUsd: reserve,
    rewardToRisk:
      has(p.takeProfitPct) && has(p.stopLossPct) && p.stopLossPct > 0
        ? Math.round((p.takeProfitPct / p.stopLossPct) * 100) / 100
        : null,
  }
}

// ---- fact lines (b).5 ------------------------------------------------------------------------------------------------

export type FactGroup = 'position' | 'exit' | 'limits'

export interface PlanFact {
  group: FactGroup
  text: string
}

/** Where the plan's own numbers disagree. Arithmetic only, no advice word (tested). They never stop a save. */
export function planFacts(p: TradingPlan): PlanFact[] {
  const out: PlanFact[] = []
  const f = planFigures(p)
  const avail = availableOf(p)
  const m = p.marginPerTradeUsd
  if (has(m) && avail !== null && cents(m) > cents(avail)) {
    out.push({ group: 'position', text: `Margin per trade is ${usd(m)}, above the ${usd(avail)} you have available.` })
  }
  if (has(p.takeProfitPct) && has(p.stopLossPct) && f.rewardToRisk !== null && p.takeProfitPct < p.stopLossPct) {
    out.push({
      group: 'exit',
      text: `Reward to risk is ${one(p.takeProfitPct / p.stopLossPct)} to 1: the stop is further from entry than the target.`,
    })
  }
  if (f.lossAtStopUsd !== null && has(p.maxLossPerTradeUsd) && cents(f.lossAtStopUsd) > cents(p.maxLossPerTradeUsd)) {
    out.push({
      group: 'limits',
      text: `Your stop and size risk ${usd(f.lossAtStopUsd)} per trade, above your ${usd(p.maxLossPerTradeUsd)} limit.`,
    })
  }
  if (f.maxLossPctOfCapital !== null && f.maxLossPctOfCapital > 5) {
    out.push({ group: 'limits', text: `One trade at your limit loses ${pct1(f.maxLossPctOfCapital)} of your capital.` })
  }
  if (has(p.maxTradesPerDay) && has(m) && avail !== null && cents(p.maxTradesPerDay * m) > cents(avail)) {
    out.push({
      group: 'limits',
      text: `${p.maxTradesPerDay} trades at ${usd(m)} margin need ${usd(p.maxTradesPerDay * m)}, above the ${usd(avail)} you have available.`,
    })
  }
  return out
}

// ---- field errors (b).4 ----------------------------------------------------------------------------------------------

export type PlanField = keyof TradingPlan

const ENTER = 'Enter a number.'
const ABOVE0 = 'Must be above 0.'

/** Field → error. Empty when the plan can be saved. */
export function planProblems(p: TradingPlan): Partial<Record<PlanField, string>> {
  const out: Partial<Record<PlanField, string>> = {}
  const positive = (k: PlanField, n: number | null, needed: boolean) => {
    if (!has(n)) {
      if (needed) out[k] = ENTER
      return false
    }
    if (n <= 0) {
      out[k] = ABOVE0
      return false
    }
    return true
  }
  const capOk = positive('capitalUsd', p.capitalUsd, true)
  if (positive('availableUsd', p.availableUsd, false) && capOk && cents(p.availableUsd!) > cents(p.capitalUsd!)) {
    out.availableUsd = `Above your capital of ${usd(p.capitalUsd!)}.`
  }
  if (has(p.monthlyTargetPct)) {
    if (p.monthlyTargetPct < 0) out.monthlyTargetPct = ABOVE0
    else if (p.monthlyTargetPct > 1000) out.monthlyTargetPct = 'Must be 1,000% or less.'
  }
  if (p.marginMode !== 'spot') {
    if (!has(p.leverage)) out.leverage = ENTER
    else if (!Number.isInteger(p.leverage) || p.leverage < 1 || p.leverage > 100)
      out.leverage = 'A whole number from 1 to 100.'
  }
  positive('marginPerTradeUsd', p.marginPerTradeUsd, true)
  for (const k of ['stopLossPct', 'takeProfitPct'] as const) {
    if (positive(k, p[k], false) && p[k]! >= 100) out[k] = 'Must be below 100%.'
  }
  positive('maxLossPerTradeUsd', p.maxLossPerTradeUsd, true)
  if (!has(p.maxTradesPerDay)) out.maxTradesPerDay = ENTER
  else if (!Number.isInteger(p.maxTradesPerDay) || p.maxTradesPerDay < 1 || p.maxTradesPerDay > 50) {
    out.maxTradesPerDay = 'A whole number from 1 to 50.'
  }
  const on = COIN_ORDER.filter((a) => p.coins[a].on)
  if (on.length === 0) out.coins = 'Keep at least one coin in your plan.'
  else if (on.some((a) => !p.coins[a].anyTime && p.coins[a].fromHour === p.coins[a].toHour)) {
    out.coins = 'From and To are the same hour.'
  }
  return out
}

/** Blank rules dropped, the rest trimmed; spot keeps no leverage. */
export function normalisePlan(p: TradingPlan): TradingPlan {
  return {
    ...p,
    leverage: p.marginMode === 'spot' ? null : p.leverage,
    rules: p.rules.map((r) => ({ ...r, text: r.text.trim() })).filter((r) => r.text.length > 0),
  }
}

/** A new list with the plan saved as the next version. Earlier versions are kept with their dates (criterion 3). */
export function savePlanVersion(versions: PlanVersion[], plan: TradingPlan, savedAt: number): PlanVersion[] {
  const last = versions.at(-1)?.version ?? 0
  return [...versions, { plan: normalisePlan(plan), savedAt, version: last + 1 }]
}

// ---- trading windows ---------------------------------------------------------------------------------------------------

export function windowLabel(c: Pick<CoinPlan, 'fromHour' | 'toHour'>): string {
  return `${hourLabel(c.fromHour)}–${hourLabel(c.toHour)}`
}

export function inCoinWindow(
  p: TradingPlan,
  asset: AssetId,
  nowSec: number,
  tz: number,
): 'inside' | 'outside' | 'not_in_plan' {
  const c = p.coins[asset]
  if (!c?.on) return 'not_in_plan'
  if (c.anyTime) return 'inside'
  const d = wall(nowSec, tz)
  const m = d.getUTCHours() * 60 + d.getUTCMinutes()
  const s = c.fromHour * 60
  const e = c.toHour * 60
  return (s < e ? m >= s && m < e : m >= s || m < e) ? 'inside' : 'outside'
}

// ---- when a hard limit starts (b).6 ----------------------------------------------------------------------------------

export function localDayStart(nowSec: number, tz: number): number {
  const local = nowSec + tz * 60
  return local - (((local % 86_400) + 86_400) % 86_400) - tz * 60
}

export interface TodayLimits {
  maxTradesPerDay: number
  maxLossPerTradeUsd: number
  /** The looser value saved today that starts tomorrow, or null. */
  pendingTrades: number | null
  pendingLoss: number | null
}

/**
 * The hard limits that hold today: the smallest value among the version in force at the start of today and every
 * version saved today. A tighter limit therefore starts at once and a looser one at the next local midnight.
 */
export function limitsForToday(
  versions: PlanVersion[],
  nowSec: number,
  tz: number,
  /** T-PD-08 A4: the start of today's fixed window (daily-count.ts), so a zone change cannot start "tomorrow" early. */
  dayStart: number = localDayStart(nowSec, tz),
): TodayLimits | null {
  const start = dayStart
  const before = versions.filter((v) => v.savedAt < start).at(-1)
  const today = versions.filter((v) => v.savedAt >= start && v.savedAt <= nowSec)
  const cands = [...(before ? [before] : []), ...today].map((v) => v.plan)
  const current = versions.filter((v) => v.savedAt <= nowSec).at(-1)?.plan
  if (!cands.length || !current) return null
  const min = (k: 'maxTradesPerDay' | 'maxLossPerTradeUsd') => {
    const vals = cands.map((c) => c[k]).filter(has)
    return vals.length ? Math.min(...vals) : 0
  }
  const trades = min('maxTradesPerDay')
  const loss = min('maxLossPerTradeUsd')
  return {
    maxLossPerTradeUsd: loss,
    maxTradesPerDay: trades,
    pendingLoss:
      has(current.maxLossPerTradeUsd) && cents(current.maxLossPerTradeUsd) > cents(loss)
        ? current.maxLossPerTradeUsd
        : null,
    pendingTrades: has(current.maxTradesPerDay) && current.maxTradesPerDay > trades ? current.maxTradesPerDay : null,
  }
}

/** The banner after a save (b).3 and (b).6. `today` is what holds today after the save. */
export function savedBanner(
  s: { version: number; pendingTrades: number | null; pendingLoss: number | null },
  savedAt: number,
  tz: number,
  today: { trades: number; loss: number },
): string {
  const head = `Plan saved. Version ${s.version}, ${dateLabel(savedAt, tz)}.`
  if (s.pendingTrades !== null && s.pendingLoss !== null) return `${head} The looser limits start tomorrow.`
  if (s.pendingTrades !== null)
    return `${head} The looser limit starts tomorrow; today's stays at ${today.trades} trades.`
  if (s.pendingLoss !== null)
    return `${head} The looser limit starts tomorrow; today's stays at ${usd(today.loss)} a trade.`
  return head
}
