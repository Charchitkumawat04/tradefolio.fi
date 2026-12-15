import type { Candle } from '@/features/data/api'

// T-PD-24 §3: the marking rules for the Learn lessons. Pure functions over completed candles in time order. They
// describe what price did; nothing here looks ahead of a candle except a swing, which by its rule needs the 3 candles
// after it, so the events that use swings (sweeps, breaks) only use swings already confirmed at that candle.

type Bar = Pick<Candle, 'o' | 'h' | 'l' | 'c'>

/** Candles on each side of a swing. */
export const SWING_SIDE = 3
/** Swing points of one kind closer than this (as a fraction) make a level. */
export const LEVEL_TOLERANCE = 0.0015
/** About this many candles are drawn around an example. */
export const WINDOW = 80

export type SwingLabel = 'HH' | 'LH' | 'HL' | 'LL'
export interface Swing {
  i: number
  kind: 'high' | 'low'
  price: number
  /** Against the previous swing of the same kind; null for the first one. */
  label: SwingLabel | null
}
export type Structure = 'up' | 'down' | 'mixed'
export interface Level {
  kind: 'high' | 'low'
  price: number
  members: Swing[]
}
export interface Sweep {
  i: number
  side: 'high' | 'low'
  swing: Swing
}
export interface Break {
  i: number
  kind: 'BOS' | 'CHoCH'
  dir: 'up' | 'down'
  swing: Swing
}
export interface Zone {
  kind: 'FVG' | 'OB'
  dir: 'up' | 'down'
  /** First and last candle of the pattern (an OB: the block candle and the BOS candle). */
  from: number
  to: number
  top: number
  bottom: number
}

/** Swing high: a high strictly above the 3 highs before and the 3 after. Swing low: the same with lows. Labelled. */
export function findSwings(bars: Bar[]): Swing[] {
  const out: Swing[] = []
  let prevHigh: number | null = null
  let prevLow: number | null = null
  for (let i = SWING_SIDE; i < bars.length - SWING_SIDE; i++) {
    let high = true
    let low = true
    for (let d = 1; d <= SWING_SIDE; d++) {
      for (const j of [i - d, i + d]) {
        if (bars[j]!.h >= bars[i]!.h) high = false
        if (bars[j]!.l <= bars[i]!.l) low = false
      }
    }
    if (high) {
      const price = bars[i]!.h
      out.push({ i, kind: 'high', label: prevHigh === null ? null : price > prevHigh ? 'HH' : 'LH', price })
      prevHigh = price
    }
    if (low) {
      const price = bars[i]!.l
      out.push({ i, kind: 'low', label: prevLow === null ? null : price > prevLow ? 'HL' : 'LL', price })
      prevLow = price
    }
  }
  return out
}

/** Up: the latest swing high is HH and the latest swing low HL. Down: LH and LL. Anything else: mixed. */
export function structureOf(swings: Swing[]): Structure {
  const high = latest(swings, 'high')
  const low = latest(swings, 'low')
  if (high?.label === 'HH' && low?.label === 'HL') return 'up'
  if (high?.label === 'LH' && low?.label === 'LL') return 'down'
  return 'mixed'
}

function latest(swings: Swing[], kind: Swing['kind']): Swing | undefined {
  for (let j = swings.length - 1; j >= 0; j--) if (swings[j]!.kind === kind) return swings[j]
  return undefined
}

/** Swings confirmed by candle t: the 3 candles after the swing have closed before t. */
function knownAt(swings: Swing[], t: number): Swing[] {
  return swings.filter((s) => s.i + SWING_SIDE < t)
}

/** Two or more swing points of the same kind within 0.15% of each other; one level at their mean. */
export function findLevels(swings: Swing[], tolerance = LEVEL_TOLERANCE): Level[] {
  const out: Level[] = []
  for (const kind of ['high', 'low'] as const) {
    const sorted = swings.filter((s) => s.kind === kind).sort((a, b) => a.price - b.price)
    let group: Swing[] = []
    const flush = () => {
      if (group.length >= 2) {
        out.push({
          kind,
          members: [...group].sort((a, b) => a.i - b.i),
          price: group.reduce((t, s) => t + s.price, 0) / group.length,
        })
      }
      group = []
    }
    for (const s of sorted) {
      if (group.length && s.price > group[0]!.price * (1 + tolerance)) flush()
      group.push(s)
    }
    flush()
  }
  return out
}

/** A candle whose high goes above the latest confirmed swing high and closes back below it (or the same with lows). */
export function findSweeps(bars: Bar[], swings: Swing[]): Sweep[] {
  const out: Sweep[] = []
  for (let t = 0; t < bars.length; t++) {
    const known = knownAt(swings, t)
    const high = latest(known, 'high')
    const low = latest(known, 'low')
    const b = bars[t]!
    if (high && b.h > high.price && b.c < high.price) out.push({ i: t, side: 'high', swing: high })
    if (low && b.l < low.price && b.c > low.price) out.push({ i: t, side: 'low', swing: low })
  }
  return out
}

/**
 * The first close past the latest confirmed swing. In the direction of the structure it is a break of structure (BOS);
 * against it, a change of character (CHoCH). Mixed structure breaks nothing.
 */
export function findBreaks(bars: Bar[], swings: Swing[]): Break[] {
  const out: Break[] = []
  for (let t = 0; t < bars.length; t++) {
    const known = knownAt(swings, t)
    const structure = structureOf(known)
    if (structure === 'mixed') continue
    const c = bars[t]!.c
    const high = latest(known, 'high')
    const low = latest(known, 'low')
    if (high && c > high.price && firstClose(bars, high, t, 'above')) {
      out.push({ dir: 'up', i: t, kind: structure === 'up' ? 'BOS' : 'CHoCH', swing: high })
    }
    if (low && c < low.price && firstClose(bars, low, t, 'below')) {
      out.push({ dir: 'down', i: t, kind: structure === 'down' ? 'BOS' : 'CHoCH', swing: low })
    }
  }
  return out
}

function firstClose(bars: Bar[], s: Swing, t: number, side: 'above' | 'below') {
  for (let j = s.i + 1; j < t; j++) {
    if (side === 'above' ? bars[j]!.c > s.price : bars[j]!.c < s.price) return false
  }
  return true
}

/** Three candles where the third's low is above the first's high (or its high below the first's low): the gap between. */
export function findFvgs(bars: Bar[]): Zone[] {
  const out: Zone[] = []
  for (let i = 2; i < bars.length; i++) {
    const a = bars[i - 2]!
    const c = bars[i]!
    if (c.l > a.h) out.push({ bottom: a.h, dir: 'up', from: i - 2, kind: 'FVG', to: i, top: c.l })
    else if (c.h < a.l) out.push({ bottom: c.h, dir: 'down', from: i - 2, kind: 'FVG', to: i, top: a.l })
  }
  return out
}

/**
 * The last candle that closed against the move before the candle that made a BOS (a down candle before an up BOS, an
 * up candle before a down one). The zone is that candle's high to low.
 */
export function findOrderBlocks(bars: Bar[], breaks: Break[]): Zone[] {
  const out: Zone[] = []
  for (const b of breaks) {
    if (b.kind !== 'BOS') continue
    for (let j = b.i - 1; j >= 0; j--) {
      const x = bars[j]!
      if (b.dir === 'up' ? x.c < x.o : x.c > x.o) {
        out.push({ bottom: x.l, dir: b.dir, from: j, kind: 'OB', to: b.i, top: x.h })
        break
      }
    }
  }
  return out
}

/**
 * About `size` candles around an example from candle `first` to candle `last`, inside the data. A long example keeps
 * its end and a few candles after it in view.
 */
export function windowAround(first: number, last: number, n: number, size = WINDOW): { from: number; to: number } {
  if (n <= size) return { from: 0, to: n - 1 }
  let from = Math.round((first + last) / 2 - size / 2)
  if (last - from > size - 4) from = last - size + 4
  from = Math.max(0, Math.min(n - size, from))
  return { from, to: from + size - 1 }
}
