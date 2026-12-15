import { describe, expect, it } from 'vitest'

import type { Candle } from '@/features/data/api'

import {
  findBreaks,
  findFvgs,
  findLevels,
  findOrderBlocks,
  findSweeps,
  findSwings,
  structureOf,
  windowAround,
} from './detect'

// T-PD-24 §3: every marking rule on fixed candle arrays. A bar from a price p is a small candle around p (open = close
// = p, high p + 0.1, low p - 0.1), so swings are strict at the pivots of a zigzag.

const k = (p: number) => ({ c: p, h: p + 0.1, l: p - 0.1, o: p })
const at = (bars: { o: number; h: number; l: number; c: number }[]): Candle[] =>
  bars.map((b, i) => ({ ...b, close_ts: (i + 1) * 3600, open_ts: i * 3600 }) as Candle)

/** A zigzag through the pivots, `step` bars apart, linear in between. */
function zigzag(pivots: number[], step = 4): number[] {
  const out: number[] = [pivots[0]!]
  for (let j = 1; j < pivots.length; j++) {
    const a = pivots[j - 1]!
    const b = pivots[j]!
    for (let s = 1; s <= step; s++) out.push(a + ((b - a) * s) / step)
  }
  return out
}

// 100@0, 110@4, 104@8, 116@12, 108@16, 122@20, 112@24, 125@28
const UP = zigzag([100, 110, 104, 116, 108, 122, 112, 125])
// 130@0, 120@4, 126@8, 116@12, 122@16, 112@20, 124@24
const DOWN_THEN_UP = zigzag([130, 120, 126, 116, 122, 112, 124])
const FLAT = Array.from({ length: 40 }, () => 100)

describe('swings: strictly the highest (lowest) of the 3 candles before and the 3 after', () => {
  it('finds the pivots and nothing at the edges', () => {
    const s = findSwings(at(UP.map(k)))
    expect(s.map((x) => [x.i, x.kind])).toEqual([
      [4, 'high'],
      [8, 'low'],
      [12, 'high'],
      [16, 'low'],
      [20, 'high'],
      [24, 'low'],
    ])
  })

  it('a tie is not a swing', () => {
    const bars = [100, 101, 102, 105, 105, 102, 101, 100, 99].map(k)
    expect(findSwings(at(bars)).filter((s) => s.kind === 'high')).toEqual([])
  })

  it('needs 3 candles on each side', () => {
    expect(findSwings(at([100, 101, 105, 101, 100, 99, 98].map(k)))).toEqual([])
  })
})

describe('HH / LH / HL / LL against the previous swing of the same kind', () => {
  it('labels an uptrend HH and HL; the first of each kind has no label', () => {
    const s = findSwings(at(UP.map(k)))
    expect(s.map((x) => x.label)).toEqual([null, null, 'HH', 'HL', 'HH', 'HL'])
  })

  it('labels a downtrend LH and LL; equal is "not above"', () => {
    const s = findSwings(at(DOWN_THEN_UP.map(k)))
    expect(s.map((x) => [x.price, x.label])).toEqual([
      [119.9, null],
      [126.1, null],
      [115.9, 'LL'],
      [122.1, 'LH'],
      [111.9, 'LL'],
    ])
  })
})

describe('structure', () => {
  it('up when the latest high is HH and the latest low HL', () => {
    expect(structureOf(findSwings(at(UP.map(k))))).toBe('up')
  })
  it('down when LH and LL', () => {
    expect(structureOf(findSwings(at(DOWN_THEN_UP.map(k))))).toBe('down')
  })
  it('mixed otherwise, including with no swings', () => {
    expect(structureOf([])).toBe('mixed')
    const s = findSwings(at(UP.map(k)))
    expect(structureOf(s.slice(0, 3))).toBe('mixed') // HH but the latest low has no label
  })
})

describe('levels: two or more swing points of one kind within 0.15%', () => {
  it('draws one line at the mean', () => {
    const swings = [
      { i: 5, kind: 'low' as const, label: null, price: 104 },
      { i: 30, kind: 'low' as const, label: null, price: 104.1 },
      { i: 50, kind: 'high' as const, label: null, price: 104.05 },
    ]
    const levels = findLevels(swings)
    expect(levels).toHaveLength(1)
    expect(levels[0]!.kind).toBe('low')
    expect(levels[0]!.price).toBeCloseTo(104.05, 6)
    expect(levels[0]!.members.map((m) => m.i)).toEqual([5, 30])
  })

  it('no level when the swings are further apart than 0.15%', () => {
    const swings = [
      { i: 5, kind: 'low' as const, label: null, price: 104 },
      { i: 30, kind: 'low' as const, label: null, price: 104.2 },
    ]
    expect(findLevels(swings)).toEqual([])
  })
})

describe('sweeps: past a prior swing point, close back inside', () => {
  const bars = [...zigzag([100, 110, 102]).map(k), k(105), { c: 109, h: 111, l: 107, o: 108 }, k(106), k(104)]

  it('finds the candle that went above the swing high and closed below it', () => {
    const sweeps = findSweeps(at(bars), findSwings(at(bars)))
    expect(sweeps.map((s) => [s.i, s.side, s.swing.i])).toEqual([[10, 'high', 4]])
  })

  it('a close above the high is not a sweep', () => {
    const through = bars.map((b, i) => (i === 10 ? { c: 110.5, h: 111, l: 107, o: 108 } : b))
    expect(findSweeps(at(through), findSwings(at(through)))).toEqual([])
  })

  it('only uses swings already confirmed (3 candles after)', () => {
    // the same wick one candle after the high: the swing is not known yet
    const early = [...zigzag([100, 110]).map(k), k(109), { c: 109, h: 111, l: 108, o: 109 }, k(107), k(106), k(105)]
    expect(findSweeps(at(early), findSwings(at(early)))).toEqual([])
  })
})

describe('BOS and CHoCH', () => {
  it('with structure up, a close above the latest swing high is a BOS', () => {
    const b = findBreaks(at(UP.map(k)), findSwings(at(UP.map(k))))
    expect(b.map((x) => [x.i, x.kind, x.dir, x.swing.i])).toEqual([[28, 'BOS', 'up', 20]])
  })

  it('with structure down, a close above the latest swing high is a CHoCH', () => {
    const b = findBreaks(at(DOWN_THEN_UP.map(k)), findSwings(at(DOWN_THEN_UP.map(k))))
    expect(b.map((x) => [x.i, x.kind, x.dir, x.swing.i])).toEqual([[24, 'CHoCH', 'up', 16]])
  })

  it('mixed structure breaks nothing', () => {
    const short = at(UP.slice(0, 20).map(k))
    expect(findBreaks(short, findSwings(short))).toEqual([])
  })
})

describe('fair value gaps', () => {
  it('third low above the first high: an up gap between them', () => {
    const z = findFvgs(at([k(100), k(101), { c: 103.5, h: 104, l: 102, o: 103 }]))
    expect(z).toEqual([{ bottom: 100.1, dir: 'up', from: 0, kind: 'FVG', to: 2, top: 102 }])
  })
  it('third high below the first low: a down gap', () => {
    const z = findFvgs(at([k(100), k(99), { c: 97, h: 98, l: 96.5, o: 97.5 }]))
    expect(z).toEqual([{ bottom: 98, dir: 'down', from: 0, kind: 'FVG', to: 2, top: 99.9 }])
  })
  it('overlapping candles leave no gap', () => {
    expect(findFvgs(at([k(100), k(100.1), k(100.15)]))).toEqual([])
  })
})

describe('order blocks: the last candle against the move before a BOS candle', () => {
  it('is the last down candle before an up BOS; the zone is its high to low', () => {
    const bars = UP.map((p, i) => (i === 25 ? { c: p, h: 116.1, l: p - 0.1, o: 116 } : k(p)))
    const c = at(bars)
    const ob = findOrderBlocks(c, findBreaks(c, findSwings(c)))
    expect(ob).toEqual([{ bottom: UP[25]! - 0.1, dir: 'up', from: 25, kind: 'OB', to: 28, top: 116.1 }])
  })
  it('none without a candle against the move', () => {
    const c = at(UP.map(k))
    expect(findOrderBlocks(c, findBreaks(c, findSwings(c)))).toEqual([])
  })
})

describe('no example in the window', () => {
  it('a flat series has no swing, level, sweep, break, gap or block', () => {
    const c = at(FLAT.map(k))
    const s = findSwings(c)
    expect(s).toEqual([])
    expect(findLevels(s)).toEqual([])
    expect(findSweeps(c, s)).toEqual([])
    expect(findBreaks(c, s)).toEqual([])
    expect(findFvgs(c)).toEqual([])
    expect(findOrderBlocks(c, [])).toEqual([])
  })
})

describe('the chart window', () => {
  it('is about 80 candles around the example, inside the data', () => {
    expect(windowAround(250, 260, 500)).toEqual({ from: 215, to: 294 })
    expect(windowAround(495, 497, 500)).toEqual({ from: 420, to: 499 })
    expect(windowAround(2, 3, 500)).toEqual({ from: 0, to: 79 })
    expect(windowAround(5, 10, 40)).toEqual({ from: 0, to: 39 })
  })
  it('keeps the end of a long example in view', () => {
    const w = windowAround(100, 300, 500)
    expect(w.to).toBeGreaterThanOrEqual(300)
    expect(w.to - w.from + 1).toBe(80)
  })
})
