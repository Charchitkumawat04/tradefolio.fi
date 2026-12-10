// Pure rules for turning a signal's plan into a paper order (no React, so they are unit-tested).

import type { SignalRecord } from '@/features/data/api'

const HOUR = 3600

/**
 * Whether a paper order from this signal's plan makes sense now. A resolved signal, or one past its time limit, is
 * history: ordering "from" it would be a new trade that only borrows its percentages, so it is not offered.
 */
export function canPaperTrade(s: SignalRecord, nowSec: number): { ok: true } | { ok: false; why: string } {
  if (s.direction !== 'LONG') return { ok: false, why: 'Only long plans are tested.' }
  if (!s.sl_pct || !s.tp_pct) return { ok: false, why: 'This signal has no plan levels.' }
  if (s.status === 'RESOLVED') return { ok: false, why: 'This signal is over. Paper trades start from a current one.' }
  const trig = s.trigger_close_ts ?? s.data_cutoff_ts
  if (nowSec >= trig + s.horizon_bars * HOUR) return { ok: false, why: 'This signal is past its time limit.' }
  return { ok: true }
}

/**
 * Stop and target for a paper order: the plan's percentages applied to the latest completed close (micro-USD, integer).
 * The order fills at the next hourly open, so the levels follow the same anchoring the server uses when it publishes a
 * signal's own stop and target (`close × (1 ∓ pct)`).
 */
export function orderLevels(lastCloseMicro: number, slPct: number, tpPct: number) {
  return {
    sl_price: Math.round(lastCloseMicro * (1 - slPct)),
    tp_price: Math.round(lastCloseMicro * (1 + tpPct)),
  }
}
