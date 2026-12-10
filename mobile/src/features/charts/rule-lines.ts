// Rule lines (ADR 0005 §3.2), computed in the app with the shared engine (packages/engine, read-only) so the line on
// the chart is the same level the rules test (ADR 0002 §2): breakouts watch the highest high of the PRIOR 24/72 bars;
// reclaims watch the simple mean of the last 72/168 closes.
import type { Candle } from '@/features/data/api'

import type { Bar } from '../../../../packages/engine/src/types'
import { highestHigh, sma } from '../../../../packages/engine/src/indicators'

export type RuleLineKey = 'H24' | 'H72' | 'M72' | 'M168'

export const RULE_LINES: Record<RuleLineKey, { label: string; short: string; color: string }> = {
  H24: { color: '#0B2A22', label: 'Prior 24h high (breakout level)', short: '24h high' },
  H72: { color: '#5F706A', label: 'Prior 72h high (breakout level)', short: '72h high' },
  M72: { color: '#8A4B00', label: '72h mean (reclaim level)', short: '72h mean' },
  M168: { color: '#C98A2E', label: '168h mean (reclaim level)', short: '168h mean' },
}

// Signal rule id prefix → the level it watches (B24-1 → H24, M168-2 → M168).
export function ruleLineFor(ruleId: string | undefined): RuleLineKey | null {
  const m = /^(B|M)(24|72|168)/.exec(ruleId ?? '')
  if (!m) return null
  return (m[1] === 'B' ? `H${m[2]}` : `M${m[2]}`) as RuleLineKey
}

function toBars(candles: Candle[]): Bar[] {
  return candles.map((c) => ({ c: c.c, closeTs: c.close_ts, h: c.h, l: c.l, o: c.o, openTs: c.open_ts, v: null, valid: true }))
}

/** Returns [{ time, value (USD) }] aligned to the candles; null where the window is not full or data has gaps. */
export function computeRuleLine(candles: Candle[], key: RuleLineKey): { time: number; value: number }[] {
  if (candles.length < 2) return []
  try {
    const bars = toBars(candles)
    let values: (number | null)[]
    if (key === 'H24' || key === 'H72') {
      const hh = highestHigh(bars, key === 'H24' ? 24 : 72)
      values = [null, ...hh.slice(0, -1)] // prior window: the level a close must exceed at bar i
    } else {
      values = sma(bars, key === 'M72' ? 72 : 168)
    }
    const out: { time: number; value: number }[] = []
    values.forEach((v, i) => {
      if (v !== null && v !== undefined) out.push({ time: candles[i]!.open_ts, value: v / 1e6 })
    })
    return out
  } catch {
    return [] // engine rejects malformed or duplicate bars: draw no line rather than a wrong one
  }
}
