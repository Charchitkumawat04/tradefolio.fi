import type { Structure } from './detect'

// T-PD-24 §2 and §4: every Learn string, exactly as the packet gives it. The legend lines state each marking's rule
// from §3. Education only: no line says or implies that a pattern predicts price (lessons.test.ts keeps it so).

export const LEARN_TITLE = 'Learn'
export const LEARN_LINE = 'Trading concepts shown on real past charts.'
export const READ = 'Read'

/** Ends every lesson (rule 4). */
export const LESSON_NOTICE =
  'Education on historical data. A marking describes what price did. It does not predict what price does next. No pattern here was tested for profit. Not financial advice.'

/** Rule 3: the order-flow example is not market data. */
export const HYPOTHETICAL = 'Hypothetical example. Not market data.'

export const noExample = (market: string) => `No example in the latest 500 hours of ${market}. Try another market.`
export const structureLine = (s: Structure) => `On this chart the structure at the end is ${s}.`

/** Under every legend: how the markings were made. */
export const MARKING_NOTE =
  'Markings are drawn by these fixed rules from the candles, never by hand. A swing needs the 3 candles after it, so the last 3 candles on a chart have none.'

/** Which chart a lesson draws; null for none. */
export type ChartKind = 'structure' | 'levels' | 'sweeps' | 'breaks' | 'zones' | 'together'

export interface Lesson {
  n: number
  title: string
  summary: string
  paragraphs: string[]
  chart: ChartKind | null
  /** One line per marking: what it is and its rule. */
  legend: string[]
  mindset: string
}

const SWING_RULE = 'Swing high or low: the highest high, or lowest low, of the 3 candles before and the 3 after.'

export const LESSONS: readonly Lesson[] = [
  {
    chart: 'structure',
    legend: [
      SWING_RULE,
      'HH: a swing high above the previous swing high.',
      'LH: a swing high not above the previous swing high.',
      'HL: a swing low above the previous swing low.',
      'LL: a swing low not above the previous swing low.',
    ],
    mindset: 'One candle against the trend is not a new trend.',
    n: 1,
    paragraphs: [
      'Price action is the study of price itself, without indicators.',
      'Mark each swing high and swing low. Higher highs and higher lows describe an uptrend. Lower highs and lower lows describe a downtrend. Anything else is mixed.',
    ],
    summary: 'Highs and lows tell you who has been in control.',
    title: 'Market structure',
  },
  {
    chart: 'levels',
    legend: [
      'Level line: two or more swing highs, or two or more swing lows, within 0.15% of each other, drawn at their mean.',
      'Support or resistance: the level is below or above the last close on the chart.',
      'High, Low: the swing points that make the level.',
    ],
    mindset: 'Decide what you do at a level before price gets there.',
    n: 2,
    paragraphs: [
      'A level is a price where swings ended at least twice. Below price it is called support. Above price it is called resistance.',
      'A level is a place to pay attention. It is not a wall.',
    ],
    summary: 'Levels where price turned more than once.',
    title: 'Support and resistance',
  },
  {
    chart: 'sweeps',
    legend: [
      'High or Low with a dashed line: the latest confirmed swing point before the sweep.',
      'Sweep: a candle that went past that swing point and closed back inside it.',
    ],
    mindset: 'Do not assume every breakout continues. Do not assume every breakout is a trap.',
    n: 3,
    paragraphs: [
      'Many traders put stop orders just past an obvious high or low. Nobody can see those orders on a candle chart. Their location is a guess.',
      'A sweep is a candle that goes past a swing point and closes back inside. Some breakouts are sweeps. Some are real.',
    ],
    summary: 'Where stop orders may be resting.',
    title: 'Liquidity and sweeps',
  },
  {
    chart: 'breaks',
    legend: [
      'BOS: with structure up, the first close above the latest swing high; with structure down, the first close below the latest swing low.',
      'CHoCH: with structure down, the first close above the latest swing high; with structure up, the first close below the latest swing low.',
      'Dashed line: the swing that was broken.',
    ],
    mindset: 'Describe what you see. Do not invent a story about who did it.',
    n: 4,
    paragraphs: [
      'A break of structure is a close past the latest swing in the direction of the trend.',
      'A change of character is a close past the latest swing against the trend.',
      'Both describe what already happened.',
    ],
    summary: 'Two names for a broken swing.',
    title: 'BOS and CHoCH',
  },
  {
    chart: 'zones',
    legend: [
      "FVG zone: three candles where the third candle's low is above the first candle's high (or its high below the first's low); the gap between them, drawn to the right edge.",
      "OB zone: the last candle that closed against the move before a BOS candle; that candle's high to low, drawn to the right edge.",
      'BOS: the break the order block comes before.',
    ],
    mindset: 'A zone is a place to look, not a reason to trade.',
    n: 5,
    paragraphs: [
      'A fair value gap is three candles where the first and third do not overlap. Price sometimes comes back to the gap, and sometimes does not.',
      'An order block is the last candle against the move before a break of structure.',
      'These are vocabulary. They do not show what large traders intended.',
    ],
    summary: 'Zones some traders watch.',
    title: 'Fair value gaps and order blocks',
  },
  {
    chart: null,
    legend: [],
    mindset: 'Compare effort with result: how much was traded, and how far price moved.',
    n: 6,
    paragraphs: [
      'A candle shows the result of trading. Order flow shows the orders behind it: resting orders in the order book and the trades that hit them.',
      'Absorption is heavy buying while price barely moves, or heavy selling while price barely falls. Someone is taking the other side.',
      'tradefolio.fi has hourly candles only. It cannot show order flow.',
    ],
    summary: 'What candles do not show.',
    title: 'Order flow',
  },
  {
    chart: 'together',
    legend: [
      'HH, LH, HL, LL: each swing high or low against the previous one of its kind.',
      'Level lines: two or more swings of one kind within 0.15% of each other.',
      'Sweep: past the latest swing point, closed back inside.',
      'BOS, CHoCH: the first close past the latest swing, with or against the structure.',
      'FVG, OB: the latest fair value gap and order block on this chart.',
    ],
    mindset: 'You are building a thesis from several observations.',
    n: 7,
    paragraphs: [
      'Context: what is the hourly structure?',
      'Location: is price at a level?',
      'Event: was there a sweep, a break, or neither?',
      'Plan: entry, the price that proves the idea wrong, size, and the loss you accept. Fees count.',
    ],
    summary: 'A thesis, not a single candle.',
    title: 'Putting it together',
  },
  {
    chart: null,
    legend: [],
    mindset: '',
    n: 8,
    paragraphs: [],
    summary: 'The questions that change.',
    title: 'Mindset',
  },
]

/** Lesson 6's static example (rule 3). */
export const ORDER_FLOW_EXAMPLE: readonly [string, string][] = [
  ['Market buys', '80'],
  ['Market sells', '20'],
  ['Difference', '+60'],
  ['Price move', 'almost flat'],
]

/** Lesson 7's checklist, stored on this device. */
export const CHECKLIST = [
  'Read the hourly structure',
  'Marked the nearest levels',
  'Noted where stops may rest',
  'Saw a sweep or a break, or wrote that there was none',
  'Set the entry and the price that proves me wrong',
  'Worked out reward against risk after fees',
  'Set the size and the largest loss',
  'Not trading from fear of missing out or to win back a loss',
] as const
export const checklistCount = (n: number) => `${n}/${CHECKLIST.length} done`
export const RESET = 'Reset'

/** Lesson 8: Before and After. */
export const MINDSET_COLUMNS = ['Before', 'After'] as const
export const MINDSET_ROWS: readonly [string, string][] = [
  ['Where does price go next?', 'Under what conditions is my idea valid?'],
  ['I need to make money today.', 'I need to follow my plan today.'],
  ['That candle looks strong.', 'What else supports it?'],
  ['I cannot miss this move.', 'There is another one later.'],
  ['My stop was hit.', 'Was my idea proved wrong?'],
  ['I won, so it works.', 'What do my last 200 trades say?'],
  ['Raise the size.', 'Control the loss.'],
]

export const PREVIOUS = 'Previous lesson'
export const NEXT = 'Next lesson'

export function lessonByN(n: number): Lesson | undefined {
  return LESSONS.find((l) => l.n === n)
}
