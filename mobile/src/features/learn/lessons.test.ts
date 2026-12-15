import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import * as copy from './lessons'
import {
  CHECKLIST,
  HYPOTHETICAL,
  LEARN_LINE,
  LEARN_TITLE,
  LESSON_NOTICE,
  LESSONS,
  MINDSET_ROWS,
  noExample,
  ORDER_FLOW_EXAMPLE,
  structureLine,
} from './lessons'

// T-PD-24 §4 and the rules that cannot be broken: the copy is pinned word for word, and no Learn string makes a claim.

describe('the Learn copy is exactly the packet', () => {
  it('section, notice, labels', () => {
    expect(LEARN_TITLE).toBe('Learn')
    expect(LEARN_LINE).toBe('Trading concepts shown on real past charts.')
    expect(LESSON_NOTICE).toBe(
      'Education on historical data. A marking describes what price did. It does not predict what price does next. No pattern here was tested for profit. Not financial advice.',
    )
    expect(HYPOTHETICAL).toBe('Hypothetical example. Not market data.')
    expect(noExample('BTC')).toBe('No example in the latest 500 hours of BTC. Try another market.')
    expect(structureLine('mixed')).toBe('On this chart the structure at the end is mixed.')
  })

  it('eight lessons in order, with their titles and summaries', () => {
    expect(LESSONS.map((l) => [l.n, l.title, l.summary])).toEqual([
      [1, 'Market structure', 'Highs and lows tell you who has been in control.'],
      [2, 'Support and resistance', 'Levels where price turned more than once.'],
      [3, 'Liquidity and sweeps', 'Where stop orders may be resting.'],
      [4, 'BOS and CHoCH', 'Two names for a broken swing.'],
      [5, 'Fair value gaps and order blocks', 'Zones some traders watch.'],
      [6, 'Order flow', 'What candles do not show.'],
      [7, 'Putting it together', 'A thesis, not a single candle.'],
      [8, 'Mindset', 'The questions that change.'],
    ])
  })

  it('paragraphs and mindset lines', () => {
    expect(LESSONS.map((l) => [l.paragraphs, l.mindset])).toEqual([
      [
        [
          'Price action is the study of price itself, without indicators.',
          'Mark each swing high and swing low. Higher highs and higher lows describe an uptrend. Lower highs and lower lows describe a downtrend. Anything else is mixed.',
        ],
        'One candle against the trend is not a new trend.',
      ],
      [
        [
          'A level is a price where swings ended at least twice. Below price it is called support. Above price it is called resistance.',
          'A level is a place to pay attention. It is not a wall.',
        ],
        'Decide what you do at a level before price gets there.',
      ],
      [
        [
          'Many traders put stop orders just past an obvious high or low. Nobody can see those orders on a candle chart. Their location is a guess.',
          'A sweep is a candle that goes past a swing point and closes back inside. Some breakouts are sweeps. Some are real.',
        ],
        'Do not assume every breakout continues. Do not assume every breakout is a trap.',
      ],
      [
        [
          'A break of structure is a close past the latest swing in the direction of the trend.',
          'A change of character is a close past the latest swing against the trend.',
          'Both describe what already happened.',
        ],
        'Describe what you see. Do not invent a story about who did it.',
      ],
      [
        [
          'A fair value gap is three candles where the first and third do not overlap. Price sometimes comes back to the gap, and sometimes does not.',
          'An order block is the last candle against the move before a break of structure.',
          'These are vocabulary. They do not show what large traders intended.',
        ],
        'A zone is a place to look, not a reason to trade.',
      ],
      [
        [
          'A candle shows the result of trading. Order flow shows the orders behind it: resting orders in the order book and the trades that hit them.',
          'Absorption is heavy buying while price barely moves, or heavy selling while price barely falls. Someone is taking the other side.',
          'tradefolio.fi has hourly candles only. It cannot show order flow.',
        ],
        'Compare effort with result: how much was traded, and how far price moved.',
      ],
      [
        [
          'Context: what is the hourly structure?',
          'Location: is price at a level?',
          'Event: was there a sweep, a break, or neither?',
          'Plan: entry, the price that proves the idea wrong, size, and the loss you accept. Fees count.',
        ],
        'You are building a thesis from several observations.',
      ],
      [[], ''],
    ])
  })

  it('order flow has no chart, only the labelled hypothetical example', () => {
    expect(LESSONS[5]!.chart).toBeNull()
    expect(ORDER_FLOW_EXAMPLE).toEqual([
      ['Market buys', '80'],
      ['Market sells', '20'],
      ['Difference', '+60'],
      ['Price move', 'almost flat'],
    ])
  })

  it('the checklist and the Before / After rows', () => {
    expect(CHECKLIST).toEqual([
      'Read the hourly structure',
      'Marked the nearest levels',
      'Noted where stops may rest',
      'Saw a sweep or a break, or wrote that there was none',
      'Set the entry and the price that proves me wrong',
      'Worked out reward against risk after fees',
      'Set the size and the largest loss',
      'Not trading from fear of missing out or to win back a loss',
    ])
    expect(copy.checklistCount(3)).toBe('3/8 done')
    expect(MINDSET_ROWS).toHaveLength(7)
    expect(MINDSET_ROWS[0]).toEqual(['Where does price go next?', 'Under what conditions is my idea valid?'])
    expect(LESSONS[7]!.chart).toBeNull()
  })

  it('every chart lesson has a legend line per marking; lessons 6 and 8 draw no chart', () => {
    expect(LESSONS.filter((l) => l.chart === null).map((l) => l.n)).toEqual([6, 8])
    for (const l of LESSONS.filter((x) => x.chart)) expect(l.legend.length, l.title).toBeGreaterThan(0)
  })
})

/** Every string the Learn screens show, from lessons.ts and the screen files. */
function allStrings(): string[] {
  const out: string[] = []
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(v)
    else if (typeof v === 'function') {
      const f = v as (x: string) => unknown
      if (f.length === 1) {
        const r = f('mixed')
        if (typeof r === 'string') out.push(r)
      }
    } else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(copy)
  return out
}

describe('rules that cannot be broken', () => {
  const text = allStrings().join('\n')
  const screens = fs
    .readdirSync(__dirname)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'))
    .join('\n')

  it('no claim words (rule 1); "proves" only as in "proves the idea wrong"', () => {
    for (const all of [text, screens]) {
      expect(all).not.toMatch(/\bwill\b/i)
      expect(all).not.toMatch(/signal to (buy|sell)|smart money knows|guaranteed|high probability|win rate/i)
      expect(all.replace(/proves (the idea|me) wrong/g, '')).not.toMatch(/\bproves\b/i)
      expect(all).not.toMatch(/\b(profitable|predicts|institutions?)\b/i)
    }
  })

  it('no 15- or 5-minute charts, no leverage, no exchange names (rule 5)', () => {
    for (const all of [text, screens]) {
      expect(all).not.toMatch(/\b(15|5)[- ]?(m|min|minute)s?\b/i)
      expect(all).not.toMatch(/leverage|binance|coinbase|bybit|okx|kraken|bitget|kucoin|hyperliquid/i)
    }
  })

  it('the chart lessons never draw without a market and dates, and every lesson ends with the notice', () => {
    expect(screens).toContain('{LESSON_NOTICE}')
    expect(screens).toMatch(/ \/ USD · hourly · \$\{utcShort\(/)
    expect(screens).toContain('{HYPOTHETICAL}')
  })
})
