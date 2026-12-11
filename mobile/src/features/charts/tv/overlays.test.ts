import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import type { Candle, ForwardBand, SignalRecord } from '@/features/data/api'

import { bandLabel, bandOverlay, HOUR, markersFromTriggers, planAnchor, planOverlay, toChartCandles } from './overlays'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../../..', rel), 'utf8')

const candle = (openTs: number, c = 100_000_000): Candle => ({
  c,
  close_ts: openTs + HOUR,
  h: c,
  l: c,
  o: c,
  open_ts: openTs,
})

const base = {
  data_cutoff_ts: 1_800_000_000,
  direction: 'LONG',
  horizon_bars: 24,
  reference_entry_ts: 1_800_000_000 + HOUR,
  sl_pct: 0.01,
  sl_price: 99_000_000,
  tp_pct: 0.015,
  tp_price: 101_500_000,
} as unknown as SignalRecord

describe('planAnchor', () => {
  it('uses the stored entry open once the entry bar has opened', () => {
    const a = planAnchor({ ...base, reference_entry_price: 102_000_000 })!
    expect(a.entry).toBe(102)
    expect(a.provisional).toBe(false)
    expect(a.entryTime).toBe(base.reference_entry_ts)
  })

  it('recovers the trigger close from the published stop until the entry is known, and says so', () => {
    const a = planAnchor({ ...base, reference_entry_price: null })!
    expect(a.entry).toBeCloseTo(100, 9) // 99_000_000 / (1 - 0.01) micro-USD
    expect(a.provisional).toBe(true)
  })

  it('draws nothing when the plan is incomplete', () => {
    expect(planAnchor({ ...base, sl_pct: undefined })).toBeNull()
    expect(planAnchor({ ...base, reference_entry_ts: undefined })).toBeNull()
    expect(planAnchor({ ...base, reference_entry_price: null, sl_price: 0 })).toBeNull()
  })
})

describe('planOverlay', () => {
  it('places target and stop around the entry and sizes the box by the horizon', () => {
    const p = planOverlay(100, 1000, 0.01, 0.015, 24)
    const by = (k: string) => p.lines.find((l) => l.kind === k)!.price
    expect(by('target')).toBeCloseTo(101.5, 9)
    expect(by('stop')).toBeCloseTo(99, 9)
    expect(by('entry')).toBe(100)
    expect(p.box!.from).toBe(1000)
    expect(p.box!.to).toBe(1000 + 24 * HOUR)
    expect(p.box!.top).toBeCloseTo(101.5, 9)
    expect(p.box!.bottom).toBeCloseTo(99, 9)
  })
})

describe('bandOverlay', () => {
  const band: ForwardBand = {
    n: 412,
    offsets_h: [0, 1, 2],
    p10: [0, -0.01, -0.02],
    p50: [0, 0.001, 0.002],
    p90: [0, 0.01, 0.02],
    period_from_ts: 1_586_000_000,
    period_to_ts: 1_750_000_000,
  }

  it('scales the percentile paths from the entry and times them by hour offset', () => {
    const b = bandOverlay(band, 200, 5000)!
    expect(b.points).toHaveLength(3)
    expect(b.points[1]).toEqual({ p10: 200 * 0.99, p50: 200 * 1.001, p90: 200 * 1.01, time: 5000 + HOUR })
  })

  it('returns null for a missing, empty or incoherent band instead of drawing a wrong one', () => {
    expect(bandOverlay(null, 200, 0)).toBeNull()
    expect(bandOverlay({ ...band, offsets_h: [] }, 200, 0)).toBeNull()
    expect(bandOverlay({ ...band, p90: [0, 0.01] }, 200, 0)).toBeNull()
    expect(bandOverlay({ ...band, p10: [0, Number.NaN, 0] }, 200, 0)).toBeNull()
  })

  it('labels the band with its sample size and period and says it is not a forecast', () => {
    const t = bandLabel(band)!
    expect(t).toContain('412 past triggers')
    expect(t).toContain('Apr 2020')
    expect(t).toContain('Jun 2025')
    expect(t.endsWith('Not a forecast.')).toBe(true)
  })

  it('says which population the count is (T-A4-13 finding 2): triggers with a full 24 hours of data', () => {
    expect(bandLabel(band)).toBe(
      'How price moved after 412 past triggers with a full 24 hours of data (Apr 2020 – Jun 2025). Not a forecast.',
    )
  })

  // T-A5-24: the band's own dates are validated like every other printed period.
  describe('the label validates its dates and its sample (T-A5-24)', () => {
    const NO_DATES = 'How price moved after 412 past triggers with a full 24 hours of data. Not a forecast.'
    const badPeriods: [string, Partial<ForwardBand>][] = [
      ['to_ts 1e13 (Codex)', { period_from_ts: 1585699200, period_to_ts: 1e13 }],
      ['from_ts only (Codex)', { period_from_ts: 1585699200, period_to_ts: undefined as never }],
      ['NaN', { period_from_ts: Number.NaN }],
      ['backwards', { period_from_ts: band.period_to_ts, period_to_ts: band.period_from_ts }],
      ['both missing', { period_from_ts: undefined as never, period_to_ts: undefined as never }],
    ]

    it.each(badPeriods)('with %s the label drops the dates and keeps "Not a forecast"', (_n, patch) => {
      const t = bandLabel({ ...band, ...patch })
      expect(t).toBe(NO_DATES)
      expect(t).not.toMatch(/NaN|undefined/)
    })

    it('a valid band keeps its dates, and every drawn label ends with "Not a forecast."', () => {
      const t = bandLabel(band)!
      expect(t).toContain('(Apr 2020 – Jun 2025)')
      for (const [, patch] of badPeriods) expect(bandLabel({ ...band, ...patch })).toMatch(/Not a forecast\.$/)
      expect(t).toMatch(/Not a forecast\.$/)
    })

    it.each([0, -3, 1.5, Number.NaN, Number.POSITIVE_INFINITY, undefined as never, '412' as never])(
      'with n = %s no label is drawn, and neither is the band',
      (n) => {
        expect(bandLabel({ ...band, n })).toBeNull()
        expect(bandOverlay({ ...band, n }, 200, 0)).toBeNull()
      },
    )

    it('the screen draws the label, the chart label and the key row only from a non-null label', () => {
      const screen = read('src/features/signals/signal-screen.tsx')
      expect(screen).toMatch(/const bandText = band \? bandLabel\(band\) : null/)
      expect(screen).not.toMatch(/\$\{bandLabel\(band\)\}/)
      expect(screen).not.toMatch(/band && overlays\?\.bandPts/)
    })
  })

  // T-A5-24: every monthYear( call is on a validated period. This list is the whole set; a new call site fails here.
  it('monthYear( is only called on validated periods: the complete list of call sites', () => {
    const files: string[] = []
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, f.name)
        if (f.isDirectory()) walk(p)
        else if (/\.tsx?$/.test(f.name) && !/\.test\.tsx?$/.test(f.name)) files.push(p)
      }
    }
    walk(path.resolve(__dirname, '../../..'))
    const sites = files
      .flatMap((f) =>
        fs
          .readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ f: path.relative(path.resolve(__dirname, '../../..'), f), i, line })),
      )
      .filter((x) => /monthYear\(/.test(x.line) && !/export function monthYear/.test(x.line))
    expect(sites.map((s) => s.f).sort()).toEqual(['features/charts/tv/overlays.ts', 'features/signals/signal-types.ts'])
    // overlays.ts: only after the band period went through validPeriod
    const overlays = fs.readFileSync(path.resolve(__dirname, 'overlays.ts'), 'utf8')
    expect(overlays.indexOf('validPeriod(')).toBeGreaterThan(-1)
    expect(overlays.indexOf('validPeriod(')).toBeLessThan(overlays.indexOf('monthYear(period.'))
    // signal-types.ts: only inside pastPeriodLabel, which takes the validated Period type
    const st = fs.readFileSync(path.resolve(__dirname, '../../signals/signal-types.ts'), 'utf8')
    expect(st).toMatch(/export function pastPeriodLabel\(period: Period, note: string \| null\)/)
  })
})

describe('markersFromTriggers', () => {
  const candles = [candle(10 * HOUR), candle(11 * HOUR), candle(12 * HOUR)]

  it('marks a trigger on the bar that closed at trigger_close_ts, only when the chart has that bar', () => {
    const m = markersFromTriggers(
      [
        { outcome: 'TP', trigger_close_ts: 12 * HOUR }, // bar opened at 11h
        { outcome: 'SL', trigger_close_ts: 100 * HOUR }, // not in the candles
      ],
      candles,
    )
    expect(m).toEqual([{ kind: 'TP', time: 11 * HOUR }])
  })

  it('does not draw outcomes that have no dot colour (GAP, UNRESOLVED, NO_FILL)', () => {
    const m = markersFromTriggers(
      [
        { outcome: 'GAP', trigger_close_ts: 12 * HOUR },
        { outcome: 'UNRESOLVED', trigger_close_ts: 12 * HOUR },
        { outcome: 'NO_FILL', trigger_close_ts: 12 * HOUR },
        { outcome: 'TIMEOUT', trigger_close_ts: 12 * HOUR },
      ],
      candles,
    )
    expect(m.map((x) => x.kind)).toEqual(['TIMEOUT'])
  })

  it('is empty (not placeholder dots) when the evidence period ends before the candles begin', () => {
    const old = Array.from({ length: 500 }, (_, i) => ({
      outcome: 'TP' as const,
      trigger_close_ts: 1_700_000_000 + i * HOUR,
    }))
    expect(markersFromTriggers(old, [candle(1_790_000_000)])).toEqual([])
    expect(markersFromTriggers(undefined, candles)).toEqual([])
  })
})

describe('toChartCandles', () => {
  it('converts micro-USD to dollars and keys bars by open time', () => {
    expect(
      toChartCandles([{ c: 3_000_000, close_ts: 7200, h: 4_000_000, l: 1_000_000, o: 2_000_000, open_ts: 3600 }]),
    ).toEqual([{ close: 3, high: 4, low: 1, open: 2, time: 3600 }])
  })
})
