import type { ChartPayload } from '@/features/charts/tv/tv-chart'
import { validPeriod } from '@/features/data/period'
import type { Candle, ForwardBand, PastTrigger, SignalRecord } from '@/features/data/api'

// Overlay builders for the Lightweight Charts view (ADR 0005 §3). Everything here is derived from the API:
// candles, the signal's own plan, and the evidence endpoint's forward band and past triggers (train and validation
// periods only, until a locked final run passes). No placeholder data.

export const HOUR = 3600

export function toChartCandles(candles: Candle[]): ChartPayload['candles'] {
  return candles.map((c) => ({ close: c.c / 1e6, high: c.h / 1e6, low: c.l / 1e6, open: c.o / 1e6, time: c.open_ts }))
}

/** Signal plan (ADR 0005 §3.1): entry reference, stop, target and the time-limit box. */
export function planOverlay(
  entry: number,
  entryTime: number,
  slFrac: number,
  tpFrac: number,
  horizonBars = 24,
): NonNullable<ChartPayload['plan']> {
  const target = entry * (1 + tpFrac)
  const stop = entry * (1 - slFrac)
  return {
    box: { bottom: stop, from: entryTime, to: entryTime + horizonBars * HOUR, top: target },
    lines: [
      { kind: 'target', price: target, title: `Target +${(tpFrac * 100).toFixed(1)}%` },
      { kind: 'entry', price: entry, title: 'Entry ref.' },
      { kind: 'stop', price: stop, title: `Stop −${(slFrac * 100).toFixed(1)}%` },
    ],
  }
}

export interface PlanAnchor {
  /** USD per unit. */
  entry: number
  entryTime: number
  sl: number
  tp: number
  horizonBars: number
  /** True when the entry is the trigger bar's close because the entry bar's open is not known yet. */
  provisional: boolean
}

/**
 * Where the signal's plan sits on the chart. Once the entry bar has opened the server stores its open
 * (`reference_entry_price`) and the tested levels are percentages of it. Before that, the published stop and target were
 * set from the trigger bar's close, so the close is recovered from them and the entry is marked provisional.
 */
export function planAnchor(s: SignalRecord): PlanAnchor | null {
  if (!s.sl_pct || !s.tp_pct || !s.reference_entry_ts) return null
  const horizonBars = s.horizon_bars > 0 ? s.horizon_bars : 24
  if (s.reference_entry_price && s.reference_entry_price > 0) {
    return {
      entry: s.reference_entry_price / 1e6,
      entryTime: s.reference_entry_ts,
      horizonBars,
      provisional: false,
      sl: s.sl_pct,
      tp: s.tp_pct,
    }
  }
  if (s.sl_price > 0 && s.sl_pct < 1) {
    return {
      entry: s.sl_price / (1 - s.sl_pct) / 1e6,
      entryTime: s.reference_entry_ts,
      horizonBars,
      provisional: true,
      sl: s.sl_pct,
      tp: s.tp_pct,
    }
  }
  return null
}

function finiteSeries(a: unknown[], n: number) {
  return a.length === n && a.every((x) => typeof x === 'number' && Number.isFinite(x))
}

/**
 * Past-trigger forward band (ADR 0005 §3.3): the 10th, 50th and 90th percentile of price / entry − 1 at each hour
 * offset after past triggers of this rule, drawn from the plan's entry. Returns null when the arrays are not coherent,
 * so a malformed response draws nothing instead of a wrong band.
 */
export function bandOverlay(
  band: ForwardBand | null | undefined,
  entry: number,
  entryTime: number,
): ChartPayload['band'] {
  if (!band || !band.offsets_h.length) return null
  // A band is never drawn without its label (AGENTS.md rule 11), and the label needs a real sample size.
  if (bandLabel(band) === null) return null
  const n = band.offsets_h.length
  if (
    !finiteSeries(band.offsets_h, n) ||
    !finiteSeries(band.p10, n) ||
    !finiteSeries(band.p50, n) ||
    !finiteSeries(band.p90, n)
  )
    return null
  return {
    points: band.offsets_h.map((h, i) => ({
      p10: entry * (1 + band.p10[i]!),
      p50: entry * (1 + band.p50[i]!),
      p90: entry * (1 + band.p90[i]!),
      time: entryTime + h * HOUR,
    })),
  }
}

/**
 * Past-trigger markers that fall on a bar the chart actually has. Evidence covers the development history (train and
 * validation, up to mid-2025) and the chart holds the most recent 500 hourly bars, so this is usually empty; the screen
 * says so rather than placing dots anywhere else. GAP, UNRESOLVED and NO_FILL have no dot colour and are only counted.
 */
export function markersFromTriggers(
  triggers: PastTrigger[] | undefined,
  candles: Candle[],
): NonNullable<ChartPayload['markers']> {
  if (!triggers?.length || !candles.length) return []
  const first = candles[0]!.open_ts
  const last = candles[candles.length - 1]!.open_ts
  const out: NonNullable<ChartPayload['markers']> = []
  for (const t of triggers) {
    if (t.outcome !== 'TP' && t.outcome !== 'SL' && t.outcome !== 'TIMEOUT') continue
    const time = t.trigger_close_ts - HOUR // the triggering bar's open time
    if (time >= first && time <= last) out.push({ kind: t.outcome, time })
  }
  return out.sort((a, b) => a.time - b.time)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function monthYear(ts: number) {
  const d = new Date(ts * 1000)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/**
 * Label for the band (AGENTS.md rule 11): sample size, period, and "Not a forecast". The band only uses past triggers that
 * have a full 24 hours of data after them, so its count can be one lower than the simulated-trade count on the plan
 * card (T-A4-13 finding 2); the label says which population it is.
 */
export function bandLabel(band: ForwardBand): string | null {
  // No label without a real sample size (T-A5-24); the caller draws neither the label nor the band then.
  if (!Number.isInteger(band.n) || band.n <= 0) return null
  // The dates are printed only from a validated window; otherwise the sentence goes without them, never without
  // "Not a forecast".
  const period = validPeriod({ from_ts: band.period_from_ts, to_ts: band.period_to_ts })
  const dates = period ? ` (${monthYear(period.from_ts)} – ${monthYear(period.to_ts)})` : ''
  return `How price moved after ${band.n} past triggers with a full 24 hours of data${dates}. Not a forecast.`
}
