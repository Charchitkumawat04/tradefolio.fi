import { describe, expect, it } from 'vitest'

import { breakListOf, canPlace, defaultChip, exitDifferences, preTradeCheck, tradesToday } from './check'
import type { TodayLimits } from './plan'
import { IST, PLAN } from './test-fixtures'

// T-PD-01 P2 with PLAN_DIARY.md (c): the pre-trade check on the paper order card. Loss at the stop and trades today are
// hard limits; size, my hours and unticked rules need "This breaks my plan" and mark the trade.

const ist = (h: number, m = 0, day = 15) => Date.UTC(2026, 11, day, h, m) / 1000 - IST * 60
const LIMITS: TodayLimits = { maxLossPerTradeUsd: 10, maxTradesPerDay: 3, pendingLoss: null, pendingTrades: null }
const base = {
  asset: 'SOL' as const,
  limits: LIMITS,
  nowSec: ist(14, 5),
  plan: PLAN, // position size $500 (100 × 5)
  sizeUsd: 500,
  stopPct: 0.015, // the signal's stop: what the paper order uses
  tickedRuleIds: ['r1', 'r2'],
  tradesToday: 1,
  tz: IST,
}
const rows = (o: ReturnType<typeof preTradeCheck>) => Object.fromEntries(o.rows.map((r) => [r.id, r]))

describe('preTradeCheck: the four rows (c).3', () => {
  it('every check passing: follows my plan', () => {
    const o = preTradeCheck(base)
    expect(o.rows.map((r) => [r.name, r.state, r.text])).toEqual([
      // T-PD-30: $500 margin opens $499.50 (the entry fee comes out of the margin).
      ['Size', 'pass', '$499.50, within your $500.00 position size.'],
      // T-PD-30 (QAS finding 2): the loss at the stop with fees, spread and slippage, the server's number.
      ['Loss limit at the stop, fees included', 'pass', "$9.96 at this signal's stop, within your $10.00 limit."],
      ['Trades today', 'pass', 'This is trade 2 of 3.'],
      ['My hours', 'pass', 'SOL, 13:00 to 16:00. It is 14:05.'],
    ])
    expect(o.outcome).toBe('follows')
    expect(o.line).toBe('Follows my plan.')
    expect(o.hardBanner).toBeNull()
  })

  it('size is compared with the plan’s position size (margin × leverage)', () => {
    expect(rows(preTradeCheck({ ...base, sizeUsd: 1000, stopPct: 0.005 })).size).toMatchObject({
      state: 'mismatch',
      text: '$999.00, above your $500.00 position size.',
    })
  })

  it('my hours: outside, any time, and a coin not in the plan', () => {
    expect(rows(preTradeCheck({ ...base, nowSec: ist(21, 14) })).hours).toMatchObject({
      state: 'mismatch',
      text: 'SOL, 13:00 to 16:00. It is 21:14.',
    })
    const any = { ...PLAN, coins: { ...PLAN.coins, SOL: { ...PLAN.coins.SOL, anyTime: true } } }
    expect(rows(preTradeCheck({ ...base, nowSec: ist(4), plan: any })).hours).toMatchObject({
      state: 'pass',
      text: 'SOL, any time.',
    })
    expect(rows(preTradeCheck({ ...base, asset: 'ETH' })).hours).toMatchObject({
      state: 'mismatch',
      text: 'ETH is not in your plan.',
    })
  })

  it('rules: each unticked rule is a mismatch, listed in order with its number', () => {
    const o = preTradeCheck({ ...base, tickedRuleIds: ['r2', 'gone'] })
    expect(o.rules).toEqual([
      { id: 'r1', n: 1, text: 'I enter only after the hourly candle closes', ticked: false },
      { id: 'r2', n: 2, text: 'I do not add to a losing trade', ticked: true },
    ])
    expect(o.outcome).toBe('breaks')
  })
})

describe('the three outcomes (c).5', () => {
  // T-PD-08 B5 (UXR P2.4, P3.1) and the B10 cuts: an unchecked rule is named by its number; the alert title carries
  // what does not match and the body keeps only the diary consequence.
  it('breaks: names size, my hours and each unticked rule by number, in that order', () => {
    const o = preTradeCheck({ ...base, nowSec: ist(21, 14), sizeUsd: 600, stopPct: 0.01, tickedRuleIds: ['r1'] })
    expect(o.outcome).toBe('breaks')
    expect(o.breakList).toBe('Over size, outside my hours, Rule 2 unchecked')
    expect(o.line).toBe('Over size, outside my hours, Rule 2 unchecked.')
    expect(o.alertTitle).toBe('Breaks your plan: over size, outside my hours, Rule 2 unchecked')
    expect(o.alertBody).toBe('The diary will mark it "Broke the plan" whatever the result.')
    expect(preTradeCheck({ ...base, tickedRuleIds: [] }).breakList).toBe('Rule 1 unchecked, Rule 2 unchecked')
  })

  it('the diary names a missed rule by number', () => {
    const o = preTradeCheck({ ...base, tickedRuleIds: ['r2'] })
    expect(breakListOf(o.rows, o.rules, 'missed')).toBe('Rule 1 missed')
  })

  it('loss at the stop past the limit is hard, with the largest size that stays within it', () => {
    const o = preTradeCheck({ ...base, sizeUsd: 1000 })
    expect(rows(o).loss).toMatchObject({
      state: 'hard',
      text: "$19.91 at this signal's stop, above your $10.00 limit.",
    })
    expect(o.outcome).toBe('hard')
    expect(o.hardBanner).toEqual({
      body: '$19.91 > $10.00, fees included. Margins up to $502.00 stay within it.',
      title: 'Past your loss limit',
    })
  })

  it('when no chip size stays within the limit, it says so', () => {
    const o = preTradeCheck({ ...base, limits: { ...LIMITS, maxLossPerTradeUsd: 1 }, sizeUsd: 100 })
    expect(o.hardBanner?.body).toBe('$1.99 > $1.00, fees included. No size on this card stays within it.')
  })

  it('trades today at the limit is hard: done for today, and it wins over the loss banner', () => {
    const o = preTradeCheck({ ...base, sizeUsd: 1000, tradesToday: 3 })
    expect(rows(o).trades).toMatchObject({ state: 'hard', text: 'You have placed 3 of 3 today.' })
    expect(o.hardBanner).toEqual({
      body: 'You have placed 3 of 3 trades today. Paper orders open again at midnight.',
      title: 'Done for today',
    })
  })

  it('a hard limit outranks a mismatch', () => {
    expect(preTradeCheck({ ...base, tickedRuleIds: [], tradesToday: 3 }).outcome).toBe('hard')
  })

  it('the limits that hold today are used, not the newest saved values', () => {
    const looser = { ...PLAN, maxLossPerTradeUsd: 50, maxTradesPerDay: 9 }
    expect(preTradeCheck({ ...base, plan: looser, tradesToday: 3 }).outcome).toBe('hard')
  })
})

describe('canPlace', () => {
  const follows = preTradeCheck(base)
  const breaks = preTradeCheck({ ...base, tickedRuleIds: [] })
  const hard = preTradeCheck({ ...base, tradesToday: 3 })

  it('needs one line of reasoning, every time', () => {
    expect(canPlace(follows, { confirmedBreak: false, reasoning: '  ' })).toBe(false)
    expect(canPlace(follows, { confirmedBreak: false, reasoning: 'Breakout held' })).toBe(true)
  })
  it('a break needs the explicit confirmation', () => {
    expect(canPlace(breaks, { confirmedBreak: false, reasoning: 'x' })).toBe(false)
    expect(canPlace(breaks, { confirmedBreak: true, reasoning: 'x' })).toBe(true)
  })
  it('a hard limit cannot be confirmed past', () => {
    expect(canPlace(hard, { confirmedBreak: true, reasoning: 'x' })).toBe(false)
  })
})

describe('defaultChip (c).2', () => {
  it('the largest chip not above the position size, else $100', () => {
    expect(defaultChip(500)).toBe(500)
    expect(defaultChip(2000)).toBe(1000)
    expect(defaultChip(5000)).toBe(2500)
    expect(defaultChip(50)).toBe(100)
    expect(defaultChip(null)).toBe(500)
  })
})

describe('tradesToday: placed since local midnight, not counting cancelled-before-fill', () => {
  it('counts server orders of today and unconfirmed sends', () => {
    const n = tradesToday(ist(14), IST, {
      orders: [
        { created_ts: ist(0, 1), entry_ts: ist(1), status: 'CLOSED' },
        { created_ts: ist(9), entry_ts: null, status: 'CANCELLED' }, // cancelled before it filled
        { created_ts: ist(10), entry_ts: null, status: 'PENDING' },
        { created_ts: ist(23, 59, 14), entry_ts: null, status: 'OPEN' }, // yesterday
      ],
      unconfirmedSendTimes: [ist(12)],
    })
    expect(n).toBe(3)
  })

  it('without the portfolio, counts today’s diary sends', () => {
    expect(
      tradesToday(ist(14), IST, {
        diarySendTimes: [ist(2), ist(3), ist(23, 0, 14)],
        orders: null,
        unconfirmedSendTimes: [],
      }),
    ).toBe(2)
  })
})

describe('B3: each signal exit that differs from the plan is shown by itself (T-PD-08)', () => {
  it('only the stop differs: one sentence, about the stop', () => {
    expect(exitDifferences(PLAN, 0.015, 0.02)).toEqual(["This signal's stop is 1.5%; your plan says 1.0%."])
  })

  it('a plan without a target still compares the stop; a plan without exits compares nothing', () => {
    expect(exitDifferences({ ...PLAN, takeProfitPct: null }, 0.015, 0.03)).toEqual([
      "This signal's stop is 1.5%; your plan says 1.0%.",
    ])
    expect(exitDifferences({ ...PLAN, stopLossPct: null, takeProfitPct: null }, 0.015, 0.03)).toEqual([])
  })

  it('both differ: two sentences', () => {
    expect(exitDifferences(PLAN, 0.015, 0.03)).toHaveLength(2)
  })
})

// Phone findings on the New paper trade screen (T-PD-16, build 58b5485).
describe('own idea: the loss row and the market row', () => {
  it("an own idea's loss is at your stop, not this signal's", () => {
    expect(rows(preTradeCheck({ ...base, own: true })).loss).toMatchObject({
      state: 'pass',
      text: '$9.96 at your stop, within your $10.00 limit.',
    })
    expect(rows(preTradeCheck(base)).loss.text).toBe("$9.96 at this signal's stop, within your $10.00 limit.")
  })

  it('no stop entered: the loss limit is not checked, never passed at $0.00, and nothing can be placed', () => {
    const o = preTradeCheck({ ...base, own: true, stopPct: null })
    expect(rows(o).loss).toMatchObject({ state: 'hard', text: 'Enter a stop to check the loss limit.' })
    expect(o.outcome).toBe('hard')
    expect(o.hardBanner).toEqual({ body: 'Enter a stop to check the loss limit.', title: 'No stop entered' })
  })

  it("the row is 'My markets' when the market is not in the plan, 'My hours' otherwise", () => {
    expect(rows(preTradeCheck({ ...base, asset: 'ETH' })).hours).toMatchObject({
      name: 'My markets',
      text: 'ETH is not in your plan.',
    })
    expect(rows(preTradeCheck(base)).hours.name).toBe('My hours')
  })
})

describe('T-PD-30 (QAS finding 2): leverage and side in the loss limit', () => {
  it("QAS's case: $100 margin, 10×, 1% stop, $10 limit is refused, long and short", () => {
    const limits = { ...LIMITS, maxLossPerTradeUsd: 10 }
    const long = preTradeCheck({ ...base, leverage: 10, limits, side: 'long', sizeUsd: 100, stopPct: 0.01 })
    expect(rows(long).loss).toMatchObject({ state: 'hard', text: "$14.80 at this signal's stop, above your $10.00 limit." })
    expect(long.outcome).toBe('hard')
    const short = preTradeCheck({ ...base, leverage: 10, limits, side: 'short', sizeUsd: 100, stopPct: 0.01 })
    expect(rows(short).loss.state).toBe('hard')
    expect(short.line).toBeNull()
  })
})
