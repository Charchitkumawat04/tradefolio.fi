import type { ChartPayload } from '@/features/charts/tv/tv-chart'
import type { Candle } from '@/features/data/api'
import { color } from '@/theme/tokens'

import {
  type Break,
  findBreaks,
  findFvgs,
  findLevels,
  findOrderBlocks,
  findSweeps,
  findSwings,
  type Level,
  type Structure,
  structureOf,
  SWING_SIDE,
  type Swing,
  WINDOW,
  windowAround,
  type Zone,
} from './detect'
import type { ChartKind } from './lessons'

// T-PD-24 §2.4: each chart lesson's example is the most recent occurrence of its marking in the candles given (the
// latest 500 completed hourly candles), drawn with about 80 candles around it. Every marking comes from detect.ts.
// Indices are into the candles given.

export interface Label {
  i: number
  text: string
  above: boolean
}
export interface HLine {
  from: number
  to: number
  price: number
  title?: string
  dashed: boolean
}
export interface Example {
  from: number
  to: number
  labels: Label[]
  lines: HLine[]
  zones: Zone[]
  /** Lesson 1: the structure from the swings confirmed on the chart. */
  structure?: Structure
}

const swingLabel = (s: Swing): Label => ({ above: s.kind === 'high', i: s.i, text: s.label ?? '' })
const point = (s: Swing): Label => ({ above: s.kind === 'high', i: s.i, text: s.kind === 'high' ? 'High' : 'Low' })
const inside = (w: { from: number; to: number }, i: number) => i >= w.from && i <= w.to
/** A swing is on the chart once the 3 candles after it are. */
const confirmedIn = (w: { from: number; to: number }, s: Swing) => s.i >= w.from && s.i + SWING_SIDE <= w.to

function levelLines(levels: Level[], w: { from: number; to: number }, lastClose: number): { lines: HLine[]; labels: Label[] } {
  const lines: HLine[] = []
  const labels: Label[] = []
  for (const lv of levels) {
    const members = lv.members.filter((m) => confirmedIn(w, m))
    if (members.length < 2) continue
    lines.push({
      dashed: false,
      from: members[0]!.i,
      price: lv.price,
      title: lv.price < lastClose ? 'Support' : 'Resistance',
      to: w.to,
    })
    labels.push(...members.map(point))
  }
  return { labels, lines }
}

function breakMarks(breaks: Break[], w: { from: number; to: number }): { lines: HLine[]; labels: Label[] } {
  const shown = breaks.filter((b) => inside(w, b.i) && b.swing.i >= w.from)
  return {
    labels: shown.map((b) => ({ above: b.dir === 'up', i: b.i, text: b.kind })),
    lines: shown.map((b) => ({ dashed: true, from: b.swing.i, price: b.swing.price, to: b.i })),
  }
}

const zoneTo = (z: Zone, w: { to: number }): Zone => ({ ...z, to: w.to })

/** The example for a chart lesson, or null when the rules find none in these candles. */
export function lessonExample(kind: ChartKind, candles: Candle[]): Example | null {
  const n = candles.length
  if (n < 2 * SWING_SIDE + 1) return null
  const swings = findSwings(candles)
  const breaks = findBreaks(candles, swings)
  const close = (i: number) => candles[i]!.c

  switch (kind) {
    case 'structure': {
      const labelled = swings.filter((s) => s.label)
      const last = labelled.at(-1)
      if (!last) return null
      const w = windowAround(last.i, last.i + SWING_SIDE, n)
      const shown = labelled.filter((s) => confirmedIn(w, s))
      return {
        ...w,
        labels: shown.map(swingLabel),
        lines: [],
        structure: structureOf(swings.filter((s) => s.i + SWING_SIDE <= w.to)),
        zones: [],
      }
    }
    case 'levels': {
      const levels = findLevels(swings)
      // An occurrence is two consecutive members of a level close enough to share one chart; the latest one wins.
      let best: [Swing, Swing] | null = null
      for (const lv of levels) {
        for (let j = 1; j < lv.members.length; j++) {
          const a = lv.members[j - 1]!
          const b = lv.members[j]!
          if (b.i - a.i <= WINDOW - 2 * SWING_SIDE - 4 && (!best || b.i > best[1].i)) best = [a, b]
        }
      }
      if (!best) return null
      const w = windowAround(best[0].i, best[1].i + SWING_SIDE, n)
      return { ...w, ...levelLines(levels, w, close(w.to)), zones: [] }
    }
    case 'sweeps': {
      const last = findSweeps(candles, swings).at(-1)
      if (!last) return null
      const w = windowAround(last.swing.i, last.i, n)
      const from = Math.max(w.from, last.swing.i)
      return {
        ...w,
        labels: [
          ...(last.swing.i >= w.from ? [point(last.swing)] : []),
          { above: last.side === 'high', i: last.i, text: 'Sweep' },
        ],
        lines: [{ dashed: true, from, price: last.swing.price, to: last.i }],
        zones: [],
      }
    }
    case 'breaks': {
      const last = breaks.at(-1)
      if (!last) return null
      const w = windowAround(last.swing.i, last.i, n)
      return { ...w, ...breakMarks(breaks, w), zones: [] }
    }
    case 'zones': {
      const ob = findOrderBlocks(candles, breaks).at(-1)
      const fvgs = findFvgs(candles)
      const anchor = ob ?? fvgs.at(-1)
      if (!anchor) return null
      const w = windowAround(anchor.from, anchor.to, n)
      const fvg = fvgs.filter((z) => z.from >= w.from && z.to <= w.to).at(-1)
      const zones = [...(fvg ? [zoneTo(fvg, w)] : []), ...(ob ? [zoneTo(ob, w)] : [])]
      return {
        ...w,
        labels: ob ? [{ above: ob.dir === 'up', i: ob.to, text: 'BOS' }] : [],
        lines: [],
        zones,
      }
    }
    case 'together': {
      const w = { from: Math.max(0, n - WINDOW), to: n - 1 }
      const levels = levelLines(findLevels(swings), w, close(w.to))
      const sweep = findSweeps(candles, swings)
        .filter((s) => inside(w, s.i) && s.swing.i >= w.from)
        .at(-1)
      const brk = breakMarks(breaks, w)
      const fvg = findFvgs(candles)
        .filter((z) => z.from >= w.from)
        .at(-1)
      const ob = findOrderBlocks(candles, breaks)
        .filter((z) => z.from >= w.from)
        .at(-1)
      const labels = [
        ...swings.filter((s) => s.label && confirmedIn(w, s)).map(swingLabel),
        ...(sweep ? [{ above: sweep.side === 'high', i: sweep.i, text: 'Sweep' }] : []),
        ...brk.labels,
      ]
      const lines = [
        ...levels.lines,
        ...(sweep ? [{ dashed: true, from: sweep.swing.i, price: sweep.swing.price, to: sweep.i }] : []),
        ...brk.lines,
      ]
      const zones = [...(fvg ? [zoneTo(fvg, w)] : []), ...(ob ? [zoneTo(ob, w)] : [])]
      if (!labels.length && !lines.length && !zones.length) return null
      return { ...w, labels, lines, zones }
    }
  }
}

/** The latest 80 candles, unmarked: what the chart shows when there is no example. */
export function plainWindow(n: number): { from: number; to: number } {
  return { from: Math.max(0, n - WINDOW), to: n - 1 }
}

const ZONE_STYLE = {
  FVG: { edge: color.warn, fill: 'rgba(255,184,107,0.22)' },
  OB: { edge: color.brand, fill: 'rgba(14,92,72,0.12)' },
} as const

/** The chart payload for the window: its candles and the markings, with prices in USD. */
export function examplePayload(candles: Candle[], w: { from: number; to: number }, ex: Example | null): ChartPayload {
  const shown = candles.slice(w.from, w.to + 1)
  const time = (i: number) => candles[Math.max(w.from, Math.min(w.to, i))]!.open_ts
  const usd = (p: number) => p / 1e6
  return {
    candles: shown.map((c) => ({ close: usd(c.c), high: usd(c.h), low: usd(c.l), open: usd(c.o), time: c.open_ts })),
    learn: ex
      ? {
          labels: ex.labels
            .filter((l) => inside(w, l.i))
            .map((l) => ({ above: l.above, color: color.ink, text: l.text, time: time(l.i) })),
          lines: ex.lines.map((l) => ({
            color: color.brand,
            dashed: l.dashed,
            from: time(l.from),
            price: usd(l.price),
            title: l.title ?? '',
            to: time(l.to),
          })),
          zones: ex.zones.map((z) => ({
            ...ZONE_STYLE[z.kind],
            bottom: usd(z.bottom),
            from: time(z.from),
            title: z.kind,
            to: time(z.to),
            top: usd(z.top),
          })),
        }
      : null,
  }
}
