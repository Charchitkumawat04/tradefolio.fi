import type { IndicatorValue, SignalRecord } from '@/features/data/api'

// Market-context rows on the signal detail screen (descriptive only; they never make or change a signal).

const HOURS_PER_YEAR = 8760

/**
 * `realized_vol_24h` is a standard deviation of hourly log returns, as a fraction per hour (contract 0.5.3, T-A4-13).
 * Annualised: multiply by sqrt(8760) hours a year. 0.006 per hour is about 56% a year.
 */
export function annualisedVolPct(perHourFraction: number): number {
  return perHourFraction * Math.sqrt(HOURS_PER_YEAR) * 100
}

export function fmtRealisedVol(perHourFraction: number): string {
  return `${annualisedVolPct(perHourFraction).toFixed(0)}% annualised`
}

const signedPct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`

export const INDICATORS: {
  key: keyof NonNullable<SignalRecord['indicators']>
  label: string
  fmt: (v: number) => string
}[] = [
  { fmt: (v) => v.toFixed(0), key: 'rsi_14', label: 'RSI (14)' },
  { fmt: (v) => `${v.toFixed(1)}% of price`, key: 'atr_14_pct', label: 'ATR (14)' },
  { fmt: signedPct, key: 'dist_mean_24h_pct', label: 'Price vs 24h mean' },
  { fmt: signedPct, key: 'dist_mean_72h_pct', label: 'Price vs 72h mean' },
  { fmt: signedPct, key: 'dist_mean_168h_pct', label: 'Price vs 168h mean' },
  { fmt: fmtRealisedVol, key: 'realized_vol_24h', label: 'Realised vol (24h)' },
]

/** The right-hand side of one indicator row: the value, then its percentile within the asset's own history. */
export function indicatorRowText(fmt: (v: number) => string, value: IndicatorValue): string {
  return `${fmt(value.value)} · pctl ${Math.round(value.pct_rank)}`
}
