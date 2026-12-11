import { describe, expect, it } from 'vitest'

import { annualisedVolPct, fmtRealisedVol, INDICATORS, indicatorRowText } from './indicator-format'

describe('realised volatility unit (T-A5-12 item 1, contract 0.5.3: a fraction per hour)', () => {
  it('annualises a per-hour fraction with sqrt(8760)', () => {
    expect(annualisedVolPct(0.006)).toBeCloseTo(56.16, 1)
  })

  it('shows 0.006 as 56% annualised, not 0%', () => {
    expect(fmtRealisedVol(0.006)).toBe('56% annualised')
  })

  it('shows the fixture fractions as plausible annualised figures', () => {
    expect(fmtRealisedVol(0.0053)).toBe('50% annualised')
    expect(fmtRealisedVol(0.0095)).toBe('89% annualised')
  })

  it('is what the Realised vol row uses', () => {
    const row = INDICATORS.find((i) => i.key === 'realized_vol_24h')!
    expect(row.fmt(0.006)).toBe('56% annualised')
  })
})

describe('indicator rows (T-A5-12 item 15): one line each', () => {
  it('is value then percentile, with no separate sentence', () => {
    const rsi = INDICATORS.find((i) => i.key === 'rsi_14')!
    expect(indicatorRowText(rsi.fmt, { pct_rank: 41.2, value: 48.4 })).toBe('48 · pctl 41')
  })

  it('keeps the true minus sign on signed distances', () => {
    const d = INDICATORS.find((i) => i.key === 'dist_mean_24h_pct')!
    expect(indicatorRowText(d.fmt, { pct_rank: 34, value: -0.5 })).toBe('−0.5% · pctl 34')
  })
})
