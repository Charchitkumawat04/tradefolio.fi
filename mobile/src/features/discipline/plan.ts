// The trader's own trading plan (T-PD-01 P1, PLAN_DIARY.md part (b)). Pure: types, computed figures, what stops a save,
// fact lines, and when a hard limit starts. Everything describes the user's own trading and is stated as fact, never as
// advice. The paper engine stays unleveraged whatever the plan says (criterion 11). Times are the phone's local time:
// every function that needs a day or an hour takes the zone offset in minutes east of UTC (`tz`).

import type { AssetId } from '@/features/local/local-store'
import { microUsd } from '@/features/paper/paper-format'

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

// ---- exact numbers (T-PD-08 B1, B2) -------------------------------------------------------------------------------------
// Money is compared and computed in integer micro-USD and percentages in hundredths of a per cent; a value is rounded
// once, when it is shown. The form takes money in whole cents and per cents to two decimals, so these are exact.

export const MICRO = 1_000_000
/** Capital and money available: at most this. */
export const MAX_CAPITAL_USD = 1_000_000_000
/** Margin per trade and the loss limit: at most this, so margin × 100× leverage × a stop stays a safe integer. */
export const MAX_TRADE_USD = 10_000_000

/** Dollars → integer micro-USD. */
export const toMicro = (n: number) => Math.round(n * MICRO)
/** Per cent → integer hundredths of a per cent (1.5% → 150). */
export const toBp = (n: number) => Math.round(n * 100)

/** a × b ÷ d for integers, rounded half away from zero, exactly (BigInt, so the product cannot lose digits). */
export function mulDivRound(a: number, b: number, d: number): number {
  const zero = BigInt(0)
  const n = BigInt(a) * BigInt(b)
  const den = BigInt(d)
  const an = n < zero ? -n : n
  const ad = den < zero ? -den : den
  const q = (BigInt(2) * an + ad) / (BigInt(2) * ad)
  return Number(n < zero !== den < zero ? -q : q)
}

// ---- formats (PLAN_DIARY.md: $1,250.00, 1.5%, 5×, 09:00, 15 Dec 2026) ------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Dollars → "$1,250.00", via exact micro-USD, half away from zero at the cent. */
export function usd(n: number): string {
  return microUsd(toMicro(n))
}

/** Integer tenths → "1.2" (12), "14.5" (145). */
export function tenths(t: number): string {
  const a = Math.abs(t)
  return `${t < 0 ? '−' : ''}${Math.floor(a / 10)}.${a % 10}`
}

/** One decimal: "40.0%". For a percentage that arrives as a float (a signal's stop); plan figures use `tenths`. */
export function pct1(n: number): string {
  return `${tenths(Math.round(n * 10))}%`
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
/** Typed, but not a number (the form gives NaN for text it cannot read). */
const unreadable = (n: number | null | undefined) => typeof n === 'number' && !Number.isFinite(n)

/** Integer micro-USD of a money field inside its bounds, else null (a figure is never built from an out-of-range value). */
function moneyMicro(n: number | null, max: number): number | null {
  return has(n) && n >= 0 && n <= max ? toMicro(n) : null
}

/** Hundredths of a per cent of a stop or target inside (0, 100), else null. */
function exitBp(n: number | null): number | null {
  return has(n) && n > 0 && n < 100 ? toBp(n) : null
}

export interface PlanFigures {
  reserveMicro: number | null
  /** Tenths of a per cent of capital. */
  reservePctTenths: number | null
  monthlyTargetMicro: number | null
  /** Margin × leverage (spot: the margin). */
  positionMicro: number | null
  /** Tenths: 12 is "1.2 to 1". */
  rewardToRiskTenths: number | null
  /** Position × stop loss, before fees. */
  lossAtStopMicro: number | null
  maxLossPctTenths: number | null
  /** Most trades in a day × the loss limit at the stop. */
  dayLossMicro: number | null
  dayLossPctTenths: number | null
}

export function effectiveLeverage(p: TradingPlan): number | null {
  if (p.marginMode === 'spot') return 1
  return has(p.leverage) && Number.isInteger(p.leverage) && p.leverage >= 1 && p.leverage <= 100 ? p.leverage : null
}

/** Available to trade: what was typed, or all of the capital when it is empty. */
export function availableOf(p: TradingPlan): number | null {
  return has(p.availableUsd) ? p.availableUsd : has(p.capitalUsd) ? p.capitalUsd : null
}

export function planFigures(p: TradingPlan): PlanFigures {
  const capM = moneyMicro(p.capitalUsd, MAX_CAPITAL_USD)
  const cap = capM !== null && capM > 0 ? capM : null
  const avail = moneyMicro(availableOf(p), MAX_CAPITAL_USD)
  const lev = effectiveLeverage(p)
  const margin = moneyMicro(p.marginPerTradeUsd, MAX_TRADE_USD)
  const limit = moneyMicro(p.maxLossPerTradeUsd, MAX_TRADE_USD)
  const trades = has(p.maxTradesPerDay) && Number.isInteger(p.maxTradesPerDay) ? p.maxTradesPerDay : null
  const sl = exitBp(p.stopLossPct)
  const tp = exitBp(p.takeProfitPct)
  const target = has(p.monthlyTargetPct) && p.monthlyTargetPct >= 0 && p.monthlyTargetPct <= 1000
  const position = margin !== null && lev !== null ? margin * lev : null
  const reserve = cap !== null && avail !== null ? cap - avail : null
  const dayLoss = trades !== null && trades >= 1 && trades <= 50 && limit !== null ? trades * limit : null
  const ofCap = (m: number | null) => (m !== null && cap !== null ? mulDivRound(m, 1000, cap) : null)
  return {
    dayLossMicro: dayLoss,
    dayLossPctTenths: ofCap(dayLoss),
    lossAtStopMicro: position !== null && sl !== null ? mulDivRound(position, sl, 10_000) : null,
    maxLossPctTenths: ofCap(limit),
    monthlyTargetMicro: cap !== null && target ? mulDivRound(cap, toBp(p.monthlyTargetPct!), 10_000) : null,
    positionMicro: position,
    reserveMicro: reserve,
    reservePctTenths: ofCap(reserve),
    rewardToRiskTenths: tp !== null && sl !== null ? mulDivRound(tp, 10, sl) : null,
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
  const avail = moneyMicro(availableOf(p), MAX_CAPITAL_USD)
  const cap = moneyMicro(p.capitalUsd, MAX_CAPITAL_USD)
  const margin = moneyMicro(p.marginPerTradeUsd, MAX_TRADE_USD)
  const limit = moneyMicro(p.maxLossPerTradeUsd, MAX_TRADE_USD)
  const sl = exitBp(p.stopLossPct)
  const tp = exitBp(p.takeProfitPct)
  if (margin !== null && avail !== null && margin > avail) {
    out.push({
      group: 'position',
      text: `Margin per trade is ${microUsd(margin)}, above the ${microUsd(avail)} you have available.`,
    })
  }
  if (tp !== null && sl !== null && f.rewardToRiskTenths !== null && tp < sl) {
    out.push({
      group: 'exit',
      text: `Reward to risk is ${tenths(f.rewardToRiskTenths)} to 1: the stop is further from entry than the target.`,
    })
  }
  if (f.lossAtStopMicro !== null && limit !== null && f.lossAtStopMicro > limit) {
    out.push({
      group: 'limits',
      text: `Your stop and size risk ${microUsd(f.lossAtStopMicro)} per trade, above your ${microUsd(limit)} limit.`,
    })
  }
  // Above 5% of capital, compared exactly: limit × 20 > capital.
  if (limit !== null && cap !== null && cap > 0 && limit * 20 > cap && f.maxLossPctTenths !== null) {
    out.push({ group: 'limits', text: `Your loss limit is ${tenths(f.maxLossPctTenths)}% of your capital.` })
  }
  const trades = p.maxTradesPerDay
  if (has(trades) && Number.isInteger(trades) && margin !== null && avail !== null && trades * margin > avail) {
    out.push({
      group: 'limits',
      text: `${trades} trades at ${microUsd(margin)} margin need ${microUsd(trades * margin)}, above the ${microUsd(avail)} you have available.`,
    })
  }
  return out
}

// ---- field errors (b).4 ----------------------------------------------------------------------------------------------

export type PlanField = keyof TradingPlan

const ENTER = 'Enter a number.'
const ABOVE0 = 'Must be above 0.'
const NOT_A_NUMBER = 'Not a number.'

/** Field → error. Empty when the plan can be saved. */
export function planProblems(p: TradingPlan): Partial<Record<PlanField, string>> {
  const out: Partial<Record<PlanField, string>> = {}
  const positive = (k: PlanField, n: number | null, needed: boolean, max?: number) => {
    if (unreadable(n)) {
      out[k] = NOT_A_NUMBER
      return false
    }
    if (!has(n)) {
      if (needed) out[k] = ENTER
      return false
    }
    if (n <= 0) {
      out[k] = ABOVE0
      return false
    }
    if (max !== undefined && n > max) {
      out[k] = `Must be ${usd(max)} or less.`
      return false
    }
    return true
  }
  const capOk = positive('capitalUsd', p.capitalUsd, true, MAX_CAPITAL_USD)
  if (
    positive('availableUsd', p.availableUsd, false, MAX_CAPITAL_USD) &&
    capOk &&
    toMicro(p.availableUsd!) > toMicro(p.capitalUsd!)
  ) {
    out.availableUsd = `Above your capital of ${usd(p.capitalUsd!)}.`
  }
  if (unreadable(p.monthlyTargetPct)) out.monthlyTargetPct = NOT_A_NUMBER
  else if (has(p.monthlyTargetPct)) {
    if (p.monthlyTargetPct < 0) out.monthlyTargetPct = ABOVE0
    else if (p.monthlyTargetPct > 1000) out.monthlyTargetPct = 'Must be 1,000% or less.'
  }
  if (p.marginMode !== 'spot') {
    if (unreadable(p.leverage)) out.leverage = NOT_A_NUMBER
    else if (!has(p.leverage)) out.leverage = ENTER
    else if (!Number.isInteger(p.leverage) || p.leverage < 1 || p.leverage > 100)
      out.leverage = 'A whole number from 1 to 100.'
  }
  positive('marginPerTradeUsd', p.marginPerTradeUsd, true, MAX_TRADE_USD)
  for (const k of ['stopLossPct', 'takeProfitPct'] as const) {
    if (positive(k, p[k], false) && p[k]! >= 100) out[k] = 'Must be below 100%.'
  }
  positive('maxLossPerTradeUsd', p.maxLossPerTradeUsd, true, MAX_TRADE_USD)
  if (unreadable(p.maxTradesPerDay)) out.maxTradesPerDay = NOT_A_NUMBER
  else if (!has(p.maxTradesPerDay)) out.maxTradesPerDay = ENTER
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
      has(current.maxLossPerTradeUsd) && toMicro(current.maxLossPerTradeUsd) > toMicro(loss)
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
  // T-PD-08 B10 (UXR cuts 04/05): short, and a loosened limit still says what holds today and what starts tomorrow.
  return withPending(`Saved · v${s.version} · ${dateLabel(savedAt, tz)}.`, s, today)
}

/** A loosened limit says what holds today and what starts tomorrow; nothing is added when no limit is pending. */
function withPending(
  head: string,
  s: { pendingTrades: number | null; pendingLoss: number | null },
  today: { trades: number; loss: number },
): string {
  if (s.pendingTrades !== null && s.pendingLoss !== null)
    return `${head} Today: ${today.trades} trades, ${usd(today.loss)} loss limit. Tomorrow: ${s.pendingTrades}, ${usd(s.pendingLoss)}.`
  if (s.pendingTrades !== null) return `${head} Today: ${today.trades} trades. Tomorrow: ${s.pendingTrades}.`
  if (s.pendingLoss !== null) return `${head} Loss limit today: ${usd(today.loss)}. Tomorrow: ${usd(s.pendingLoss)}.`
  return head
}

/**
 * The lasting saved state in place of the Save button (founder finding: after a save the user did not know what to do
 * next). It stays until a field is edited, and keeps the pending-limit sentence of `savedBanner`.
 */
export function savedLine(
  s: { version: number; pendingTrades: number | null; pendingLoss: number | null },
  today: { trades: number; loss: number },
): string {
  return withPending(`Plan saved. Version ${s.version}.`, s, today)
}

/** 'next' (the saved line and the way on) while a saved plan is unchanged; 'save' (Save plan) otherwise. */
export function planFooterMode(s: { dirty: boolean; hasSaved: boolean }): 'save' | 'next' {
  return s.hasSaved && !s.dirty ? 'next' : 'save'
}

/** The way on from a saved plan. */
export const PLAN_NEXT = {
  primary: { href: '/discover', label: 'Find a signal to trade' },
  secondary: { href: '/diary', label: 'Back to diary' },
} as const

/** The Diary's first line with a plan and no trades yet. It names the signal screen's own section heading. */
export const DIARY_NEXT_STEP =
  'Next: open a signal on Discover and use Paper trade this signal, or place a New paper trade from your own idea. The app checks it against your limits.'
