import type { ChartPayload } from '@/features/charts/tv/tv-chart'
import type { Candle } from '@/features/data/api'

// Overlay builders for the Lightweight Charts view (ADR 0005 §3).
// REAL: candles, live quote, rule lines (engine, see rule-lines.ts).
// FIXTURE until contract v0.4 / T-A3-03 evidence exists: past-trigger outcome band and past-trigger markers. Their
// numbers are round placeholders and every screen that shows them says "Fixture".

export const HOUR = 3600

export function toChartCandles(candles: Candle[]): ChartPayload['candles'] {
  return candles.map((c) => ({ close: c.c / 1e6, high: c.h / 1e6, low: c.l / 1e6, open: c.o / 1e6, time: c.open_ts }))
}

/** Signal plan (ADR 0005 §3.1): entry reference, stop, target and the 24 h time-limit box. */
export function planOverlay(entry: number, entryTime: number, slFrac: number, tpFrac: number): NonNullable<ChartPayload['plan']> {
  const target = entry * (1 + tpFrac)
  const stop = entry * (1 - slFrac)
  return {
    box: { bottom: stop, from: entryTime, to: entryTime + 24 * HOUR, top: target },
    lines: [
      { kind: 'target', price: target, title: `Target +${(tpFrac * 100).toFixed(1)}%` },
      { kind: 'entry', price: entry, title: 'Entry ref.' },
      { kind: 'stop', price: stop, title: `Stop −${(slFrac * 100).toFixed(1)}%` },
    ],
  }
}

/** FIXTURE past-trigger outcome band: p10 / p50 / p90 paths over 24 h from the entry, square-root widening. */
export function fixtureBand(entry: number, entryTime: number): NonNullable<ChartPayload['band']> {
  const points = []
  for (let h = 0; h <= 24; h++) {
    const s = Math.sqrt(h / 24)
    points.push({ p10: entry * (1 - 0.025 * s), p50: entry * (1 + 0.002 * s), p90: entry * (1 + 0.028 * s), time: entryTime + h * HOUR })
  }
  return { points }
}

/** FIXTURE past-trigger markers at fixed positions from the end of the series (layout only, not rule triggers). */
export function fixtureMarkers(candles: Candle[]): NonNullable<ChartPayload['markers']> {
  const kinds = ['TP', 'SL', 'TIMEOUT', 'SL', 'TP', 'TIMEOUT', 'TP'] as const
  const offsets = [470, 400, 330, 250, 170, 100, 40]
  return offsets
    .map((o, i) => ({ c: candles[candles.length - o], kind: kinds[i]! }))
    .filter((m) => m.c)
    .map((m) => ({ kind: m.kind, time: m.c!.open_ts }))
}

export const BAND_LABEL = (n: string) =>
  `How price moved after past triggers of this rule (n = ${n}, 2020–2025). Not a forecast.`
