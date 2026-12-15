// T-PD-16: a paper trade from the user's own idea, without a live signal. Pure rules and copy (no React), so the maths
// and the words are unit-tested. The order itself goes through the same flow as a signal order (order-flow.ts
// `placeOwnIdea`), with `setup_id: null`.

import { MARKET_IDS } from '@/features/data/api'
import { COIN_ORDER, type TradingPlan } from '@/features/discipline/plan'

import { orderLevels, pctToBp } from './order-plan'
import { microUsd } from './paper-format'

export type OwnAsset = 'SOL' | 'BTC' | 'ETH'

/** The diary's "signal" for a trade that has none. Never a real signal id (those are server ids). */
export const OWN_IDEA_ID = 'own-idea'
/** Shown in the diary where a signal trade shows its rule name. */
export const OWN_IDEA_CLAIM = 'Own idea'

export const OWN_IDEA_NOTICE =
  'Your own idea, not a tradefolio.fi signal. No rule was tested for it. Paper trading uses virtual money.'

/** The signal order card's sentences about fills (paper-order-card.tsx), for a trade with the user's own levels. */
export const OWN_IDEA_SUMMARY = [
  'Virtual · 1× long.',
  'The order stays pending until the next hourly bar opens, then fills at that open plus modelled slippage, with fees on both sides.',
] as const

export const HOURS_MIN = 1
export const HOURS_MAX = 720
export const HOURS_DEFAULT = 24

export function levelsLine(closeMicro: number): string {
  return `Levels are set from the last hourly close, ${microUsd(closeMicro)}. Your fill will differ.`
}

/** The form's starting values: the first market the plan allows (SOL without a plan), its stop and target, 24 hours. */
export function ownIdeaDefaults(plan: TradingPlan | null): { asset: OwnAsset; stop: string; target: string; hours: string } {
  const asset = (plan ? COIN_ORDER.find((a) => plan.coins[a]?.on) : undefined) ?? 'SOL'
  const pct = (v: number | null | undefined) => (typeof v === 'number' && parsePct(String(v)) !== null ? String(v) : '')
  return { asset, hours: String(HOURS_DEFAULT), stop: pct(plan?.stopLossPct), target: pct(plan?.takeProfitPct) }
}

/** "2" or "1.5" (percent) as a fraction, only when it is a whole number of basis points in (0, 100%). */
export function parsePct(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(t)) return null
  const frac = Number(t) / 100
  return pctToBp(frac) === null ? null : frac
}

export function parseHours(text: string): number | null {
  const t = text.trim()
  if (!/^\d{1,3}$/.test(t)) return null
  const h = Number(t)
  return h >= HOURS_MIN && h <= HOURS_MAX ? h : null
}

export interface OwnIdeaSpec {
  market_id: string
  sizeUsd: number
  sl_pct: number
  tp_pct: number
  horizon_bars: number
  /** T-PD-28: absent means long. */
  side?: 'long' | 'short'
  /** T-PD-28: 1 to 125; absent means 1. `sizeUsd` is the margin. */
  leverage?: number
}

export type OwnIdeaCheck =
  | { ok: true; spec: OwnIdeaSpec }
  | { ok: false; field: 'stop' | 'target' | 'hours'; why: string }

export function validateOwnIdea(f: { asset: OwnAsset; sizeUsd: number; stop: string; target: string; hours: string }): OwnIdeaCheck {
  const sl = parsePct(f.stop)
  if (sl === null) return { field: 'stop', ok: false, why: 'Enter a stop between 0.01% and 99.99%.' }
  const tp = parsePct(f.target)
  if (tp === null) return { field: 'target', ok: false, why: 'Enter a target between 0.01% and 99.99%.' }
  const h = parseHours(f.hours)
  if (h === null) return { field: 'hours', ok: false, why: `Enter a time limit from ${HOURS_MIN} to ${HOURS_MAX} hours.` }
  return { ok: true, spec: { horizon_bars: h, market_id: MARKET_IDS[f.asset], sizeUsd: f.sizeUsd, sl_pct: sl, tp_pct: tp } }
}

/** The stop and target prices the screen shows: the same exact maths the order uses (orderLevels). */
export function ownIdeaPreview(closeMicro: number | null, sl: number | null, tp: number | null) {
  if (closeMicro === null || sl === null || tp === null) return null
  return orderLevels(closeMicro, sl, tp)
}
