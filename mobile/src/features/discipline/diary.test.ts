import { describe, expect, it } from 'vitest'

import type { CheckRow } from './check'
import {
  positionsLine,
  tradeTitle,
  applyOrder,
  blockKey,
  buildEntry,
  breakSummaries,
  earlierJourneys,
  unopenedBlocks,
  type DiaryEntry,
  entryNote,
  forJourney,
  fourCell,
  noPlanCount,
  PROCESS_TEXT,
  processLabel,
  processScore,
  resultText,
  scoreView,
  summaryProgress,
  syncEntries,
} from './diary'

// T-PD-01 P3 with PLAN_DIARY.md (d): process is judged from the checks made at entry, never from the result; the
// result is a separate label.

const PASS: CheckRow[] = [
  { id: 'size', name: 'Size', state: 'pass', text: '' },
  { id: 'loss', name: 'Loss limit at the stop, before fees', state: 'pass', text: '' },
  { id: 'trades', name: 'Trades today', state: 'pass', text: '' },
  { id: 'hours', name: 'My hours', state: 'pass', text: '' },
]
const RULES = [
  { id: 'r1', n: 1, text: 'I enter only after the hourly candle closes', ticked: true },
  { id: 'r2', n: 2, text: 'I do not add to a losing trade', ticked: true },
]

let n = 0
function entry(p: Partial<DiaryEntry> = {}): DiaryEntry {
  n += 1
  return {
    asset: 'SOL',
    claim: 'Price broke above its 24h high',
    confirmedBreak: false,
    createdTs: 1000 + n,
    id: `e${n}`,
    journey: 1,
    key: null,
    orderId: `o${n}`,
    orderStatus: 'OPEN',
    planVersion: 1,
    reasoning: 'r',
    result: null,
    rows: PASS,
    rules: RULES,
    signalId: 's',
    sizeUsd: 500,
    state: 'placed',
    wallet: 'w',
    ...p,
  }
}
/** Broke: rows by id mismatched, and rule numbers left unticked. */
const broke = (ids: string[], unticked: number[] = []) =>
  entry({
    confirmedBreak: true,
    rows: PASS.map((r) => (ids.includes(r.id) ? { ...r, state: 'mismatch' as const } : r)),
    rules: RULES.map((r) => (unticked.includes(r.n) ? { ...r, ticked: false } : r)),
  })
const closed = (e: DiaryEntry, pnlMicro: number, closedTs = 5000): DiaryEntry => ({
  ...e,
  orderStatus: 'CLOSED',
  result: { closedTs, exitReason: 'TP', pnlMicro, status: 'CLOSED' },
})
const noPlan = () => entry({ planVersion: null, rows: [], rules: [] })

describe('processLabel', () => {
  it('followed when every row passed and every rule was ticked', () => {
    expect(processLabel(entry())).toBe('followed')
  })
  it('broke on any mismatch or unticked rule', () => {
    expect(processLabel(broke(['hours']))).toBe('broke')
    expect(processLabel(broke([], [2]))).toBe('broke')
  })
  it('no plan at the time', () => {
    expect(processLabel(noPlan())).toBe('no_plan')
  })
  it('never looks at the result', () => {
    expect(processLabel(closed(entry(), -5_000_000))).toBe('followed')
    expect(processLabel(closed(broke(['size']), 9_000_000))).toBe('broke')
  })
})

describe('resultText (d).1', () => {
  it('states, then the result after costs, ink in both directions', () => {
    expect(resultText(entry({ orderStatus: 'PENDING' }))).toBe('Waiting to fill')
    expect(resultText(entry())).toBe('Open')
    expect(resultText(closed(entry(), 4_200_000))).toBe('+$4.20 after costs')
    expect(resultText(closed(entry(), -6_100_000))).toBe('−$6.10 after costs')
    expect(
      resultText({
        ...entry(),
        orderStatus: 'CANCELLED',
        result: { closedTs: 1, exitReason: null, pnlMicro: null, status: 'CANCELLED' },
      }),
    ).toBe('Cancelled before it filled')
  })
})

describe('fourCell, processScore and scoreView: closed trades with a plan only', () => {
  const list = [
    closed(entry(), 2_000_000),
    closed(entry(), -1_000_000),
    closed(entry(), 0), // zero after costs is under Loss
    closed(broke(['size']), 3_000_000),
    closed(broke([], [1]), -2_000_000),
    entry(), // open: not counted yet
    closed(noPlan(), 1_000_000), // no plan: not counted
    entry({ state: 'not_placed' }),
  ]

  it('counts the four combinations', () => {
    expect(fourCell(list)).toEqual({ brokeLoss: 1, brokeProfit: 1, followedLoss: 2, followedProfit: 1 })
  })

  it('the score is the share of closed trades that followed the plan', () => {
    expect(processScore(list)).toEqual({ closed: 5, followed: 3, share: 0.6 })
  })

  it('shows the count alone under 5 closed trades, the per cent from 5', () => {
    expect(scoreView({ closed: 0, followed: 0, share: null })).toEqual({ figure: null, line: 'No closed trades yet.' })
    expect(scoreView({ closed: 3, followed: 2, share: 2 / 3 })).toEqual({
      figure: '2 of 3',
      line: 'closed trades followed the plan.',
    })
    expect(scoreView({ closed: 10, followed: 8, share: 0.8 })).toEqual({
      figure: '80%',
      line: '8 of 10 closed trades followed the plan.',
    })
  })

  it('counts trades placed without a plan, for the line under the grid', () => {
    expect(noPlanCount(list)).toBe(1)
  })
})

describe('summaryProgress', () => {
  it('says how many closed trades remain before the next summary', () => {
    // T-PD-08 B10 (UXR cuts 14–18).
    expect(summaryProgress(10)).toBe('Next summary: 10 more closes')
    expect(summaryProgress(20)).toBe('Next summary: 20 more closes')
    expect(summaryProgress(39)).toBe('Next summary: 1 more close')
  })
})

describe('breakSummaries (d).3: every 20 closed trades with a plan', () => {
  it('nothing before 20', () => {
    expect(breakSummaries(Array.from({ length: 19 }, (_, i) => closed(entry(), 1, i)))).toEqual([])
  })

  it('one block per 20 in close order; breaks most often first, ties Size, My hours, then rules by number', () => {
    const list = [
      ...Array.from({ length: 12 }, (_, i) => closed(entry(), 1_000_000, 100 + i)),
      ...Array.from({ length: 3 }, (_, i) => closed(broke(['hours']), -1_000_000, 200 + i)),
      ...Array.from({ length: 2 }, (_, i) => closed(broke(['size'], [2]), 1_000_000, 300 + i)),
      ...Array.from({ length: 3 }, (_, i) => closed(entry(), -2_000_000, 400 + i)),
      closed(noPlan(), 1, 450), // not in the count of 20
      closed(broke(['size']), 1, 500), // the 21st: next block
    ]
    const [s, ...rest] = breakSummaries(list)
    expect(rest).toEqual([])
    expect(s).toMatchObject({
      breaks: [
        { label: 'My hours', times: 3 },
        { label: 'Size', times: 2 },
        { label: 'Rule 2: I do not add to a losing trade.', times: 2 },
      ],
      followed: 15,
      from: 1,
      resultMicro: 12_000_000 - 3_000_000 + 2_000_000 - 6_000_000,
      to: 20,
    })
    expect(s!.cells).toEqual({ brokeLoss: 3, brokeProfit: 2, followedLoss: 3, followedProfit: 12 })
  })
})

describe('B11: rule misses are totalled by stable rule id (T-PD-08)', () => {
  const miss = (id: string, n: number, text: string) =>
    closed(entry({ confirmedBreak: true, rules: [{ id, n, text, ticked: false }] }), 1)

  it('one rule reworded or renumbered between plan versions is one line, under its latest wording', () => {
    const list = [
      miss('r9', 1, 'No trades after a loss'),
      miss('r9', 2, 'No new trade within an hour of a loss'),
      ...Array.from({ length: 18 }, () => closed(entry(), 1)),
    ]
    expect(breakSummaries(list)[0]!.breaks).toEqual([
      { label: 'Rule 2: No new trade within an hour of a loss.', times: 2 },
    ])
  })

  it('two different rules that once shared a number stay separate', () => {
    const list = [
      miss('a', 1, 'Only BTC'),
      miss('b', 1, 'Wait for the close'),
      ...Array.from({ length: 18 }, () => closed(entry(), 1)),
    ]
    expect(breakSummaries(list)[0]!.breaks.map((b) => b.times)).toEqual([1, 1])
  })
})

describe('B8: summaries per journey and block; earlier journeys stay readable (T-PD-08)', () => {
  const forty = (journey: number) => Array.from({ length: 40 }, (_, i) => closed(entry({ journey }), 1, 100 + i))

  it('with 40 closes before the first open, both blocks can be opened and neither is marked seen by the other', () => {
    const blocks = breakSummaries(forty(1))
    expect(blocks.map((b) => [b.from, b.to])).toEqual([
      [1, 20],
      [21, 40],
    ])
    expect(unopenedBlocks(blocks, 1, []).map((b) => b.from)).toEqual([1, 21])
    // Opening 21 to 40 leaves 1 to 20 unopened.
    expect(unopenedBlocks(blocks, 1, [blockKey(1, 21)]).map((b) => b.from)).toEqual([1])
  })

  it('a block seen in journey 1 is not seen in journey 2', () => {
    const blocks = breakSummaries(forty(2))
    expect(unopenedBlocks(blocks, 2, [blockKey(1, 1), blockKey(1, 21)]).map((b) => b.from)).toEqual([1, 21])
  })

  it('earlier journeys: number, capital, final equity and their own followed count, newest first', () => {
    const diary = [
      ...Array.from({ length: 3 }, () => closed(entry({ journey: 1 }), 1)),
      closed({ ...broke(['size']), journey: 1 }, -1),
      closed(entry({ journey: 2 }), 1),
      closed(entry({ journey: 3 }), 1),
    ]
    const server = [
      {
        capitalMicroUsd: 10_000_000_000,
        endedTs: 20,
        finalEquityMicroUsd: 9_500_000_000,
        journey: 1,
        ordersOpenAtEnd: 0,
        ordersTotal: 4,
        startedTs: 10,
      },
    ]
    expect(earlierJourneys(diary, 3, server)).toEqual([
      { capitalMicro: null, closed: 1, finalEquityMicro: null, followed: 1, journey: 2 },
      { capitalMicro: 10_000_000_000, closed: 4, finalEquityMicro: 9_500_000_000, followed: 3, journey: 1 },
    ])
    expect(earlierJourneys(diary, 1, server)).toEqual([])
  })
})

describe('B4: following the plan is never called a good trade; process and result stay separate (T-PD-08)', () => {
  it('a followed trade, profit or loss, open or closed, has no verdict line: the Process and Result rows say it', () => {
    for (const e of [closed(entry(), 1), closed(entry(), -1), entry(), noPlan()]) expect(entryNote(e)).toBeNull()
    expect(PROCESS_TEXT.followed).toBe('Followed the plan')
  })

  it('a broken plan names what broke, whatever the result', () => {
    expect(entryNote(closed(broke(['size', 'hours']), 1))).toBe('Over size, outside my hours.')
    expect(entryNote(closed(broke(['size', 'hours']), -1))).toBe('Over size, outside my hours.')
    expect(entryNote(broke(['size', 'hours']))).toBe('Over size, outside my hours.')
  })

  it('no text the diary produces calls a trade good', () => {
    const all = [closed(entry(), 1), closed(entry(), -1), closed(broke(['size']), 1), entry(), noPlan()]
    const texts = [...Object.values(PROCESS_TEXT), ...all.map((e) => `${entryNote(e)} ${resultText(e)}`)]
    for (const t of texts) expect(t).not.toMatch(/good trade/i)
  })
})

describe('applyOrder and syncEntries: the server order fills in the result later', () => {
  it('a closed order sets the result after costs and the status', () => {
    const e = applyOrder(entry({ orderId: 'x' }), {
      exit_reason: 'SL',
      exit_ts: 9,
      id: 'x',
      pnl_micro_usd: -1_200_000,
      status: 'CLOSED',
    })
    expect(e.result).toEqual({ closedTs: 9, exitReason: 'SL', pnlMicro: -1_200_000, status: 'CLOSED' })
    expect(e.orderStatus).toBe('CLOSED')
  })

  it('returns the same list when nothing changed', () => {
    const list = [entry({ orderId: 'a' })]
    expect(syncEntries(list, [{ id: 'a', status: 'OPEN' }])).toBe(list)
    expect(syncEntries(list, [{ id: 'a', status: 'PENDING' }])).not.toBe(list)
  })

  it('an unconfirmed send is matched by its key when "Check order" finds the order', () => {
    const u = entry({ key: 'k1', orderId: null, state: 'unknown' })
    expect(syncEntries([u], [], { key: 'k1', order: { id: 'srv', status: 'PENDING' } })[0]).toMatchObject({
      key: 'k1', // T-PD-08 A6: the exact idempotency key stays with the entry
      orderId: 'srv',
      orderStatus: 'PENDING',
      state: 'placed',
    })
  })
})

describe('journeys (kill switch, criterion 7)', () => {
  it('the score, the grid and the summaries cover the current journey; earlier ones stay readable', () => {
    const j1 = [closed(entry(), 1), closed(broke(['size']), 1)]
    const j2 = [closed(entry({ journey: 2 }), -1)]
    const all = [...j1, ...j2]
    expect(processScore(forJourney(all, 2))).toEqual({ closed: 1, followed: 1, share: 1 })
    expect(processScore(forJourney(all, 1))).toEqual({ closed: 2, followed: 1, share: 0.5 })
    expect(fourCell(forJourney(all, 2))).toEqual({ brokeLoss: 0, brokeProfit: 0, followedLoss: 1, followedProfit: 0 })
  })

  it('an entry written before journeys existed belongs to journey 1', () => {
    const old = { ...entry() } as Partial<DiaryEntry>
    delete old.journey
    expect(forJourney([old as DiaryEntry], 1)).toHaveLength(1)
    expect(forJourney([old as DiaryEntry], 2)).toHaveLength(0)
  })
})

describe('T-PD-08 A6: an unconfirmed send is never matched to an order by closeness in time or size', () => {
  const order = (id: string, created_ts: number, market_id = 'SOL-USD-1H', usd = 500) => ({
    created_ts,
    id,
    market_id,
    notional_micro_usd: usd * 1_000_000,
    status: 'PENDING' as const,
  })

  it('not even the same coin and size four seconds after the send (only its key or order id can match it)', () => {
    const u = entry({ createdTs: 10_000, key: 'k', orderId: null, state: 'unknown' })
    expect(syncEntries([u], [order('srv', 10_004)])[0]).toMatchObject({ orderId: null, state: 'unknown' })
  })

  it('not another coin, another size, too far in time, or an order another entry already has', () => {
    const u = entry({ createdTs: 10_000, key: 'k', orderId: null, state: 'unknown' })
    const taken = entry({ orderId: 'srv' })
    expect(syncEntries([u], [order('a', 10_004, 'BTC-USD-1H')])[0]!.state).toBe('unknown')
    expect(syncEntries([u], [order('a', 10_004, 'SOL-USD-1H', 100)])[0]!.state).toBe('unknown')
    expect(syncEntries([u], [order('a', 10_400)])[0]!.state).toBe('unknown')
    expect(syncEntries([u, taken], [order('srv', 10_004)])[0]!.state).toBe('unknown')
  })
})

describe('buildEntry: what the diary stores at the tap', () => {
  it('a trade with a plan keeps the rows, the rules, the plan version, the journey, the grade and the reason', () => {
    const e = buildEntry({
      claim: 'Price broke above its 24h high',
      confirmedBreak: true,
      grade: 'NO_EDGE',
      id: 'd1',
      journey: 2,
      nowSec: 77,
      planVersion: 3,
      reasoning: '  Breakout held on the retest.  ',
      rows: PASS,
      rules: RULES,
      signal: { id: 'sig', market_id: 'ETH-USD-1H' },
      sizeUsd: 500,
      wallet: 'w',
    })
    expect(e).toEqual({
      asset: 'ETH',
      claim: 'Price broke above its 24h high',
      confirmedBreak: true,
      createdTs: 77,
      // T-PD-08 B4: the signal's grade at the tap, so the entry never shows a later grade.
      grade: 'NO_EDGE',
      id: 'd1',
      journey: 2,
      key: null,
      orderId: null,
      orderStatus: null,
      planVersion: 3,
      reasoning: 'Breakout held on the retest.',
      result: null,
      rows: PASS,
      rules: RULES,
      signalId: 'sig',
      sizeUsd: 500,
      state: 'sending',
      wallet: 'w',
    })
  })

  it('a trade without a plan has no checks', () => {
    const e = buildEntry({
      claim: 'c',
      confirmedBreak: false,
      id: 'd2',
      journey: 1,
      nowSec: 1,
      planVersion: null,
      reasoning: '',
      rows: [],
      rules: [],
      signal: { id: 's', market_id: 'SOL-USD-1H' },
      sizeUsd: 100,
      wallet: 'w',
    })
    expect(processLabel(e)).toBe('no_plan')
  })
})

describe('T-PD-28: positions in the 20-trade summary', () => {
  it('counts "Long 3×" / "Short 2×" in the block, most first, then long before short', () => {
    const list = [
      ...Array.from({ length: 12 }, (_, i) => closed(entry(), 1, i)),
      ...Array.from({ length: 5 }, (_, i) => closed(entry({ leverage: 3, side: 'short' }), 1, 20 + i)),
      ...Array.from({ length: 3 }, (_, i) => closed(entry({ leverage: 2, side: 'long' }), 1, 40 + i)),
    ]
    const [s] = breakSummaries(list)
    expect(s!.positions).toEqual([
      { label: 'Long 1×', times: 12 },
      { label: 'Short 3×', times: 5 },
      { label: 'Long 2×', times: 3 },
    ])
    expect(positionsLine(s!.positions)).toBe('Long 1× 12 · Short 3× 5 · Long 2× 3')
  })
})

describe('T-PD-28: the diary list row says the position', () => {
  it('"SOL · Long 3× · when"; an older entry is Long 1×', () => {
    expect(tradeTitle({ asset: 'SOL', leverage: 3, side: 'long' }, '4 Dec, 14:00')).toBe('SOL · Long 3× · 4 Dec, 14:00')
    expect(tradeTitle({ asset: 'BTC', leverage: 2, side: 'short' }, 'x')).toBe('BTC · Short 2× · x')
    expect(tradeTitle({ asset: 'ETH' }, 'x')).toBe('ETH · Long 1× · x')
  })
})
