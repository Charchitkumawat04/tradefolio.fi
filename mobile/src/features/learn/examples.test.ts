import { describe, expect, it } from 'vitest'

import type { Candle } from '@/features/data/api'

import { examplePayload, lessonExample, plainWindow } from './examples'
import type { ChartKind } from './lessons'

// T-PD-24 §2.4–2.5: the example is the most recent occurrence, about 80 candles around it; none means null and an
// unmarked chart.

const k = (p: number) => ({ c: p, h: p + 0.1, l: p - 0.1, o: p })
const at = (bars: { o: number; h: number; l: number; c: number }[]): Candle[] =>
  bars.map((b, i) => ({ ...b, close_ts: 1_700_000_000 + (i + 1) * 3600, open_ts: 1_700_000_000 + i * 3600 }) as Candle)
function zigzag(pivots: number[], step = 4): number[] {
  const out: number[] = [pivots[0]!]
  for (let j = 1; j < pivots.length; j++) {
    for (let s = 1; s <= step; s++) out.push(pivots[j - 1]! + ((pivots[j]! - pivots[j - 1]!) * s) / step)
  }
  return out
}

// A rising zigzag of 497 candles: higher highs and higher lows, a close past every high, a down candle after each
// high (so an order block exists before each break).
const TREND = at(
  zigzag(Array.from({ length: 125 }, (_, j) => (j % 2 ? 108 + j : 100 + j))).map((p, i) =>
    i % 8 === 5 ? { c: p, h: p + 0.6, l: p - 0.1, o: p + 0.5 } : k(p),
  ),
)
// A range: highs near 110, lows near 104, each within 0.15% of the others.
const RANGE = at(
  zigzag(Array.from({ length: 60 }, (_, j) => (j % 2 ? 110 + (j % 3) * 0.05 : 104 + (j % 3) * 0.05))).map(k),
)
const FLAT = at(Array.from({ length: 500 }, () => k(100)))

const CHARTS: ChartKind[] = ['structure', 'levels', 'sweeps', 'breaks', 'zones', 'together']

describe('lessonExample', () => {
  it('finds an example in a rising market for structure, breaks, zones and together', () => {
    for (const kind of ['structure', 'breaks', 'zones', 'together'] as const) {
      const ex = lessonExample(kind, TREND)
      expect(ex, kind).not.toBeNull()
      expect(ex!.to - ex!.from + 1).toBe(80)
      expect(ex!.to).toBeLessThan(TREND.length)
      for (const l of ex!.labels) expect(l.i >= ex!.from && l.i <= ex!.to, `${kind} ${l.text}`).toBe(true)
    }
  })

  it('the structure example ends the chart in an uptrend and labels only HH and HL after the first swings', () => {
    const ex = lessonExample('structure', TREND)!
    expect(ex.structure).toBe('up')
    expect(new Set(ex.labels.map((l) => l.text))).toEqual(new Set(['HH', 'HL']))
    // the most recent occurrence: the window reaches the end of the data
    expect(ex.to).toBe(TREND.length - 1)
  })

  it('breaks in an uptrend are BOS, each with its broken swing as a dashed line', () => {
    const ex = lessonExample('breaks', TREND)!
    expect(ex.labels.length).toBeGreaterThan(0)
    expect(ex.labels.every((l) => l.text === 'BOS' && l.above)).toBe(true)
    expect(ex.lines.every((l) => l.dashed && l.from < l.to)).toBe(true)
  })

  it('zones: the latest order block, with the BOS it comes before', () => {
    const ex = lessonExample('zones', TREND)!
    expect(ex.zones.map((z) => z.kind)).toContain('OB')
    expect(ex.labels.map((l) => l.text)).toEqual(['BOS'])
    expect(ex.zones.every((z) => z.to === ex.to && z.top > z.bottom)).toBe(true)
  })

  it('levels in a range: lines at support and resistance, with their swing points', () => {
    const ex = lessonExample('levels', RANGE)!
    expect(ex).not.toBeNull()
    expect(new Set(ex.lines.map((l) => l.title))).toEqual(new Set(['Support', 'Resistance']))
    expect(ex.labels.every((l) => l.text === 'High' || l.text === 'Low')).toBe(true)
  })

  it('no example in a flat market, for every chart lesson', () => {
    for (const kind of CHARTS) expect(lessonExample(kind, FLAT), kind).toBeNull()
  })

  it('no example with too few candles', () => {
    expect(lessonExample('structure', TREND.slice(0, 5))).toBeNull()
  })
})

describe('examplePayload', () => {
  it('draws only the window, in USD, with the markings at candle open times', () => {
    const ex = lessonExample('breaks', TREND.map((c) => ({ ...c, c: c.c * 1e6, h: c.h * 1e6, l: c.l * 1e6, o: c.o * 1e6 })))!
    const p = examplePayload(
      TREND.map((c) => ({ ...c, c: c.c * 1e6, h: c.h * 1e6, l: c.l * 1e6, o: c.o * 1e6 })),
      ex,
      ex,
    )
    expect(p.candles).toHaveLength(80)
    expect(p.candles[0]!.time).toBe(TREND[ex.from]!.open_ts)
    expect(p.candles[0]!.close).toBeCloseTo(TREND[ex.from]!.c, 6)
    const times = new Set(p.candles.map((c) => c.time))
    for (const l of p.learn!.labels) expect(times.has(l.time)).toBe(true)
    for (const l of p.learn!.lines) expect(times.has(l.from) && times.has(l.to)).toBe(true)
  })

  it('no markings without an example: the latest 80 candles', () => {
    const w = plainWindow(FLAT.length)
    const p = examplePayload(FLAT, w, null)
    expect(w).toEqual({ from: 420, to: 499 })
    expect(p.candles).toHaveLength(80)
    expect(p.learn).toBeNull()
  })
})
