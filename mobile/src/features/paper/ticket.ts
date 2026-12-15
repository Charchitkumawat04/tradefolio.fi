// T-PD-28 A: the paper trade ticket. Long or short, leverage 1× to 125× (founder change: a typed whole number with quick
// buttons, not a stepper), a margin from the paper balance. Pure rules and
// copy, unit-tested. The engine's rules are T-PD-27 §A: the margin is taken from paper capital, the position is
// margin × leverage, fees are charged on the position, liquidation is entry × (1 ∓ 1/leverage), a stop is required above
// 1× and may not be at or past liquidation. Everything here is an estimate from the last hourly close; the order fills
// at the next hourly open.

import { lossAtStopMicro as lossAtStop, notionalMicro } from './risk'
import { MARKET_IDS } from '@/features/data/api'

import { HOURS_MAX, HOURS_MIN, type OwnAsset, parseHours, parsePct } from './own-idea'
import { pctToBp } from './order-plan'
import { microUsd } from './paper-format'

export type Side = 'long' | 'short'

export const LEVERAGE_MIN = 1
export const LEVERAGE_MAX = 125
/** The quick buttons next to the leverage field. */
export const LEVERAGE_QUICK = [1, 2, 5, 10, 25] as const
export const MARGIN_PCTS = [25, 50, 75, 100] as const
/** The paper engine's fee per side (backend COSTS.feeBpsPerSide), charged on the position. */
export const FEE_BP_PER_SIDE = 10

export const TICKET_NOTICE =
  'Paper trading uses virtual money. Leverage multiplies losses as well as gains. No funding cost is modelled.'

export const READOUT = {
  fees: 'Fees',
  liquidation: 'Liquidation price',
  loss: 'Loss at stop',
  none: 'None at 1× long',
  position: 'Position size',
} as const
export const ESTIMATE_LINE = 'Estimates from the last hourly close. The order fills at the next hourly open.'
export const STOP_REQUIRED = 'A stop is required above 1×.'
export const LEVERAGE_RANGE = 'Enter a whole number from 1 to 125.'
export const STOP_BEYOND = 'This stop is at or past the liquidation price. Move it closer to the entry.'

const BP = 10_000
const MICRO = 1_000_000

export const sideWord = (s: Side) => (s === 'long' ? 'Long' : 'Short')
export const openLabel = (s: Side) => (s === 'long' ? 'Open paper long' : 'Open paper short')
/** "Long 3×", "Short 2×": the diary, the summaries and the ticket. */
export const positionLabel = (s: Side, leverage: number) => `${sideWord(s)} ${leverage}×`

/** A typed leverage: a whole number from 1 to 125, with or without a trailing "x" or "×"; null otherwise. */
export function parseLeverage(text: string): number | null {
  const t = text.trim().replace(/[x×]$/i, '').trim()
  if (!/^\d{1,3}$/.test(t)) return null
  const n = Number(t)
  return n >= LEVERAGE_MIN && n <= LEVERAGE_MAX ? n : null
}

/** `pct`% of the available paper balance, in whole virtual dollars, rounded down. */
export function marginAtPct(cashMicro: number, pct: number): number {
  if (!Number.isFinite(cashMicro) || cashMicro <= 0) return 0
  return Math.floor((cashMicro * pct) / 100 / MICRO)
}

/** Whole virtual dollars, at least 1. */
export function parseMargin(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,9}$/.test(t)) return null
  const n = Number(t)
  return n >= 1 ? n : null
}

/** `value × factor / 10000`, rounded half up, exact in integers; null when it would not stay exact. */
function scaled(valueMicro: number, factorBp: number): number | null {
  const numerator = valueMicro * factorBp + BP / 2
  if (!Number.isSafeInteger(numerator)) return null
  return (numerator - (numerator % BP)) / BP
}

/** Stop and target from the last close: below and above for a long, mirrored for a short (T-PD-27 §A.3). */
export function ticketLevels(closeMicro: number, side: Side, slPct: number, tpPct: number) {
  if (!Number.isSafeInteger(closeMicro) || closeMicro <= 0) return null
  const slBp = pctToBp(slPct)
  const tpBp = pctToBp(tpPct)
  if (slBp === null || tpBp === null) return null
  const sl = scaled(closeMicro, side === 'long' ? BP - slBp : BP + slBp)
  const tp = scaled(closeMicro, side === 'long' ? BP + tpBp : BP - tpBp)
  if (sl === null || tp === null || sl <= 0 || tp <= 0) return null
  if (side === 'long' ? sl >= closeMicro || tp <= closeMicro : sl <= closeMicro || tp >= closeMicro) return null
  return { sl_price: sl, tp_price: tp }
}

/** entry × (1 − 1/leverage) for a long, entry × (1 + 1/leverage) for a short; a 1× long has none. */
export function liquidationMicro(entryMicro: number, side: Side, leverage: number): number | null {
  if (side === 'long' && leverage <= 1) return null
  return Math.round((entryMicro * (side === 'long' ? leverage - 1 : leverage + 1)) / leverage)
}

/** A stop at or past liquidation: its distance from the entry is at least 1/leverage (either side). */
export function stopBeyondLiquidation(slPct: number, leverage: number): boolean {
  const bp = pctToBp(slPct)
  return bp !== null && leverage > 1 && bp * leverage >= BP
}

export interface Readout {
  positionMicro: number
  /** null: none (1× long); undefined: the last close has not loaded yet. */
  liquidationMicro: number | null | undefined
  /** T-PD-30: the shared loss at the stop, fees, spread and slippage included; null without a stop. */
  lossAtStopMicro: number | null
  /** Both sides, on the position, at the fee rate (the exit side estimated at the entry). */
  feesMicro: number
}

export function readout(a: {
  closeMicro: number | null
  side: Side
  leverage: number
  marginUsd: number | null
  slPct: number | null
}): Readout | null {
  if (a.marginUsd === null) return null
  // T-PD-30 sizing: the entry fee comes out of the margin, so the position is margin × leverage / (1 + fee × leverage).
  const margin = a.marginUsd * MICRO
  const position = notionalMicro(margin, a.leverage)
  const slBp = a.slPct === null ? null : pctToBp(a.slPct)
  return {
    feesMicro: Math.round((position * FEE_BP_PER_SIDE * 2) / BP),
    liquidationMicro: a.closeMicro === null ? undefined : liquidationMicro(a.closeMicro, a.side, a.leverage),
    lossAtStopMicro: slBp === null ? null : lossAtStop({ leverage: a.leverage, marginMicro: margin, side: a.side, slPct: a.slPct! }),
    positionMicro: position,
  }
}

export interface TicketSpec {
  market_id: string
  side: Side
  leverage: number
  /** The margin, whole virtual dollars. */
  sizeUsd: number
  sl_pct: number
  tp_pct: number
  horizon_bars: number
}

export type TicketCheck =
  | { ok: true; spec: TicketSpec }
  | { ok: false; field: 'margin' | 'leverage' | 'stop' | 'target' | 'hours'; why: string }

export function validateTicket(f: {
  asset: OwnAsset
  side: Side
  leverage: string
  margin: string
  cashMicro: number | null
  stop: string
  target: string
  hours: string
}): TicketCheck {
  const margin = parseMargin(f.margin)
  if (margin === null) return { field: 'margin', ok: false, why: 'Enter a margin of at least $1, in whole dollars.' }
  if (f.cashMicro !== null && margin * MICRO > f.cashMicro)
    return { field: 'margin', ok: false, why: `More than your available paper balance, ${microUsd(f.cashMicro, 0)}.` }
  const leverage = parseLeverage(f.leverage)
  if (leverage === null) return { field: 'leverage', ok: false, why: LEVERAGE_RANGE }
  const sl = parsePct(f.stop)
  if (sl === null) {
    if (f.stop.trim() === '' && leverage > 1) return { field: 'stop', ok: false, why: STOP_REQUIRED }
    return { field: 'stop', ok: false, why: 'Enter a stop between 0.01% and 99.99%.' }
  }
  if (stopBeyondLiquidation(sl, leverage)) return { field: 'stop', ok: false, why: STOP_BEYOND }
  const tp = parsePct(f.target)
  if (tp === null) return { field: 'target', ok: false, why: 'Enter a target between 0.01% and 99.99%.' }
  if (f.side === 'short' && tp >= 1) return { field: 'target', ok: false, why: 'A short target must be above $0.' }
  const h = parseHours(f.hours)
  if (h === null) return { field: 'hours', ok: false, why: `Enter a time limit from ${HOURS_MIN} to ${HOURS_MAX} hours.` }
  return {
    ok: true,
    spec: {
      horizon_bars: h,
      leverage,
      market_id: MARKET_IDS[f.asset],
      side: f.side,
      sizeUsd: margin,
      sl_pct: sl,
      tp_pct: tp,
    },
  }
}
