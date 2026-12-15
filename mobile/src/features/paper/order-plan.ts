// Pure rules for turning a signal's plan into a paper order (no React, so they are unit-tested).

import type { SignalRecord } from '@/features/data/api'

const HOUR = 3600
const BP = 10_000

export type PaperCheck = { ok: true } | { ok: false; why: string }

/** The two reasons that mean the signal is over (unavailable-panel.ts offers the current signals for these). */
export const WHY_OVER = 'This signal is over. Paper trades start from a current one.'
export const WHY_PAST_LIMIT = 'This signal is past its time limit.'

/**
 * Whether a paper order from this signal's plan makes sense at `nowSec`. Called again at the moment of the tap with a
 * fresh clock and a freshly fetched signal (review A06): the signal must be explicitly unresolved (PUBLISHED or OPEN)
 * and the time must lie inside its window, `trigger <= now < trigger + horizon`.
 */
export function canPaperTrade(s: SignalRecord, nowSec: number): PaperCheck {
  if (s.direction !== 'LONG') return { ok: false, why: 'Only long plans are tested.' }
  if (!s.sl_pct || !s.tp_pct) return { ok: false, why: 'This signal has no plan levels.' }
  if (s.status !== 'PUBLISHED' && s.status !== 'OPEN') {
    return { ok: false, why: WHY_OVER }
  }
  const trig = s.trigger_close_ts ?? s.data_cutoff_ts
  if (!Number.isFinite(trig) || !Number.isFinite(s.horizon_bars) || s.horizon_bars <= 0) {
    return { ok: false, why: 'This signal has no usable time window.' }
  }
  if (nowSec < trig) return { ok: false, why: 'This signal is not active yet.' }
  if (nowSec >= trig + s.horizon_bars * HOUR) return { ok: false, why: WHY_PAST_LIMIT }
  return { ok: true }
}

/**
 * The plan's percentage as whole basis points (0.015 → 150), or null if it is not an exact whole number of basis
 * points in (0, 100%). The locked rules use such values only (0.5%, 1%, 1.5%, ...), so anything else is refused
 * rather than rounded.
 */
export function pctToBp(pct: number): number | null {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return null
  const bp = Math.round(pct * BP)
  if (bp < 1 || bp >= BP) return null
  return Math.abs(pct * BP - bp) < 1e-6 ? bp : null
}

/** `value × (10000 ± bp) / 10000`, rounded half up, in exact integer arithmetic. Null if it would not stay exact. */
function scaled(valueMicro: number, factorBp: number): number | null {
  const numerator = valueMicro * factorBp + BP / 2
  if (!Number.isSafeInteger(numerator)) return null
  return (numerator - (numerator % BP)) / BP
}

/**
 * Stop and target for a paper order: the plan's percentages applied to the latest completed close (integer micro-USD).
 * Basis-point integer maths with explicit half-up rounding (review A05): `close × (1 ± pct)` in binary floating point is
 * off by one micro-USD for some closes (100000100 × 1.015 gives 101500101 instead of 101500102).
 * Returns null if the close or a percentage is not usable.
 */
export function orderLevels(lastCloseMicro: number, slPct: number, tpPct: number) {
  if (!Number.isSafeInteger(lastCloseMicro) || lastCloseMicro <= 0) return null
  const slBp = pctToBp(slPct)
  const tpBp = pctToBp(tpPct)
  if (slBp === null || tpBp === null) return null
  const sl = scaled(lastCloseMicro, BP - slBp)
  const tp = scaled(lastCloseMicro, BP + tpBp)
  if (sl === null || tp === null || sl <= 0 || sl >= lastCloseMicro || tp <= lastCloseMicro) return null
  return { sl_price: sl, tp_price: tp }
}
