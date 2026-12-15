import { describe, expect, it } from 'vitest'

import {
  EMPTY_PLAN,
  dateLabel,
  gmtLabel,
  inCoinWindow,
  limitsForToday,
  localDayStart,
  pct1,
  planFacts,
  planFigures,
  planProblems,
  DIARY_NEXT_STEP,
  PLAN_NEXT,
  planFooterMode,
  savedBanner,
  savedLine,
  savePlanVersion,
  usd,
} from './plan'
import { IST, PLAN } from './test-fixtures'

// T-PD-01 P1 with PLAN_DIARY.md (b): the trader's own plan. Figures are arithmetic on what they typed; facts are
// stated, never advised.

/** Unix seconds for a wall-clock time in IST on 15 Dec 2026. */
const ist = (h: number, m = 0, day = 15) => Date.UTC(2026, 11, day, h, m) / 1000 - IST * 60

describe('formats (PLAN_DIARY.md: $1,250.00, 1.5%, 15 Dec 2026)', () => {
  it('dollars always to the cent with a thousands comma', () => {
    expect(usd(1000)).toBe('$1,000.00')
    expect(usd(12.5)).toBe('$12.50')
    expect(usd(0)).toBe('$0.00')
    expect(usd(-3.456)).toBe('−$3.46')
  })
  it('per cent with one decimal', () => {
    expect(pct1(40)).toBe('40.0%')
    expect(pct1(1.25)).toBe('1.3%')
  })
  it('dates and the zone in the phone’s time', () => {
    expect(dateLabel(ist(0, 30), IST)).toBe('15 Dec 2026')
    expect(gmtLabel(IST)).toBe('GMT+5:30')
    expect(gmtLabel(-300)).toBe('GMT-5')
    expect(gmtLabel(0)).toBe('GMT')
  })
})

describe('planFigures', () => {
  it('computes reserve, target, position, reward to risk, loss at the stop and the loss shares', () => {
    // T-PD-08 B2: integer micro-USD and tenths of a per cent; the values are the same as before.
    const f = planFigures(PLAN)
    expect(f.reserveMicro).toBe(400_000_000)
    expect(f.reservePctTenths).toBe(400)
    expect(f.monthlyTargetMicro).toBe(50_000_000)
    expect(f.positionMicro).toBe(500_000_000)
    expect(f.rewardToRiskTenths).toBe(20)
    expect(f.lossAtStopMicro).toBe(5_000_000)
    expect(f.maxLossPctTenths).toBe(10)
    expect(f.dayLossMicro).toBe(30_000_000)
    expect(f.dayLossPctTenths).toBe(30)
  })

  it('empty available means all of the capital', () => {
    expect(planFigures({ ...PLAN, availableUsd: null }).reserveMicro).toBe(0)
  })

  it('spot has no leverage: the position is the margin', () => {
    expect(planFigures({ ...PLAN, marginMode: 'spot' }).positionMicro).toBe(100_000_000)
  })

  it('leaves a figure out when its inputs are missing, instead of showing a made-up number', () => {
    const f = planFigures(EMPTY_PLAN)
    expect(Object.values(f).every((v) => v === null)).toBe(true)
  })
})

describe('planFacts: (b).5, arithmetic only, never advice', () => {
  it('says nothing when the numbers agree', () => {
    expect(planFacts(PLAN)).toEqual([])
  })

  it('margin above available, under Position', () => {
    expect(planFacts({ ...PLAN, marginPerTradeUsd: 700 })).toContainEqual({
      group: 'position',
      text: 'Margin per trade is $700.00, above the $600.00 you have available.',
    })
  })

  it('risk above the limit, under Hard limits', () => {
    expect(planFacts({ ...PLAN, stopLossPct: 3 })).toContainEqual({
      group: 'limits',
      text: 'Your stop and size risk $15.00 per trade, above your $10.00 limit.',
    })
  })

  it('a loss limit above 5% of capital', () => {
    expect(planFacts({ ...PLAN, maxLossPerTradeUsd: 80 })).toContainEqual({
      group: 'limits',
      text: 'Your loss limit is 8.0% of your capital.',
    })
  })

  it('a full day of margin above available', () => {
    expect(planFacts({ ...PLAN, marginPerTradeUsd: 300 })).toContainEqual({
      group: 'limits',
      text: '3 trades at $300.00 margin need $900.00, above the $600.00 you have available.',
    })
  })

  it('take profit below stop loss, under Exit', () => {
    expect(planFacts({ ...PLAN, stopLossPct: 2, takeProfitPct: 1, maxLossPerTradeUsd: 50 })).toContainEqual({
      group: 'exit',
      text: 'Reward to risk is 0.5 to 1: the stop is further from entry than the target.',
    })
  })

  it('never uses advice words', () => {
    const all = planFacts({
      ...PLAN,
      marginPerTradeUsd: 900,
      maxLossPerTradeUsd: 300,
      stopLossPct: 50,
      takeProfitPct: 1,
    })
    expect(all.length).toBeGreaterThan(2)
    for (const f of all) expect(f.text).not.toMatch(/\b(should|recommend|must|better|safer|advise|consider)\b/i)
  })
})

describe('planProblems: (b).4, what stops a save', () => {
  it('accepts a complete plan, and the optional fields may be empty', () => {
    expect(planProblems(PLAN)).toEqual({})
    expect(
      planProblems({ ...PLAN, availableUsd: null, monthlyTargetPct: null, stopLossPct: null, takeProfitPct: null }),
    ).toEqual({})
  })

  it('needed fields: capital, margin per trade, the two hard limits, and leverage unless spot', () => {
    expect(planProblems({ ...EMPTY_PLAN, marginMode: 'isolated' })).toEqual({
      capitalUsd: 'Enter a number.',
      leverage: 'Enter a number.',
      marginPerTradeUsd: 'Enter a number.',
      maxLossPerTradeUsd: 'Enter a number.',
      maxTradesPerDay: 'Enter a number.',
    })
    expect(planProblems({ ...PLAN, leverage: null, marginMode: 'spot' })).toEqual({})
  })

  it('uses the exact error copy', () => {
    expect(
      planProblems({
        ...PLAN,
        availableUsd: 1200,
        capitalUsd: 1000,
        leverage: 2.5,
        maxLossPerTradeUsd: 0,
        maxTradesPerDay: 51,
        monthlyTargetPct: 1001,
        stopLossPct: 100,
      }),
    ).toEqual({
      availableUsd: 'Above your capital of $1,000.00.',
      leverage: 'A whole number from 1 to 100.',
      maxLossPerTradeUsd: 'Must be above 0.',
      maxTradesPerDay: 'A whole number from 1 to 50.',
      monthlyTargetPct: 'Must be 1,000% or less.',
      stopLossPct: 'Must be below 100%.',
    })
  })

  it('windows: From and To must differ; at least one coin stays in the plan', () => {
    expect(planProblems({ ...PLAN, coins: { ...PLAN.coins, SOL: { ...PLAN.coins.SOL, toHour: 13 } } })).toEqual({
      coins: 'From and To are the same hour.',
    })
    const off = { ...PLAN.coins.SOL, on: false }
    expect(planProblems({ ...PLAN, coins: { BTC: off, ETH: off, SOL: off } })).toEqual({
      coins: 'Keep at least one coin in your plan.',
    })
  })

  it('a switched-off coin’s hours are not checked', () => {
    expect(
      planProblems({ ...PLAN, coins: { ...PLAN.coins, ETH: { ...PLAN.coins.ETH, anyTime: false, toHour: 9 } } }),
    ).toEqual({})
  })
})

describe('inCoinWindow (local hours, To exclusive, may cross midnight)', () => {
  it('inside and outside a same-day window', () => {
    expect(inCoinWindow(PLAN, 'SOL', ist(13), IST)).toBe('inside')
    expect(inCoinWindow(PLAN, 'SOL', ist(15, 59), IST)).toBe('inside')
    expect(inCoinWindow(PLAN, 'SOL', ist(16), IST)).toBe('outside')
  })
  it('a window that crosses midnight', () => {
    expect(inCoinWindow(PLAN, 'BTC', ist(23), IST)).toBe('inside')
    expect(inCoinWindow(PLAN, 'BTC', ist(1, 30), IST)).toBe('inside')
    expect(inCoinWindow(PLAN, 'BTC', ist(2), IST)).toBe('outside')
  })
  it('any time, and a coin not in the plan', () => {
    expect(
      inCoinWindow(
        { ...PLAN, coins: { ...PLAN.coins, SOL: { ...PLAN.coins.SOL, anyTime: true } } },
        'SOL',
        ist(4),
        IST,
      ),
    ).toBe('inside')
    expect(inCoinWindow(PLAN, 'ETH', ist(12), IST)).toBe('not_in_plan')
  })
})

describe('savePlanVersion: each save keeps the previous one with its date', () => {
  it('numbers versions from 1 and keeps them all', () => {
    const v1 = savePlanVersion([], PLAN, 100)
    const v2 = savePlanVersion(v1, { ...PLAN, maxTradesPerDay: 2 }, 200)
    expect(v2.map((v) => [v.version, v.savedAt, v.plan.maxTradesPerDay])).toEqual([
      [1, 100, 3],
      [2, 200, 2],
    ])
    expect(v1).toHaveLength(1)
  })

  it('drops blank rules and trims the rest', () => {
    const v = savePlanVersion(
      [],
      {
        ...PLAN,
        rules: [
          { id: 'a', text: '  Wait for the close  ' },
          { id: 'b', text: ' ' },
        ],
      },
      1,
    )
    expect(v[0]!.plan.rules).toEqual([{ id: 'a', text: 'Wait for the close' }])
  })
})

describe('limitsForToday: (b).6, a looser hard limit starts at the next midnight', () => {
  const v = (version: number, savedAt: number, maxTradesPerDay: number, maxLossPerTradeUsd: number) => ({
    plan: { ...PLAN, maxLossPerTradeUsd, maxTradesPerDay },
    savedAt,
    version,
  })

  it('the day starts at local midnight', () => {
    expect(localDayStart(ist(14, 30), IST)).toBe(ist(0))
  })

  it('a tighter limit starts at once', () => {
    const l = limitsForToday([v(1, ist(9, 0, 14), 3, 10), v(2, ist(10), 2, 5)], ist(11), IST)
    expect(l).toMatchObject({ maxLossPerTradeUsd: 5, maxTradesPerDay: 2, pendingLoss: null, pendingTrades: null })
  })

  it('a looser limit saved today waits until tomorrow; the smallest value of the day holds', () => {
    const versions = [v(1, ist(9, 0, 14), 3, 10), v(2, ist(10), 5, 20)]
    expect(limitsForToday(versions, ist(11), IST)).toMatchObject({
      maxLossPerTradeUsd: 10,
      maxTradesPerDay: 3,
      pendingLoss: 20,
      pendingTrades: 5,
    })
    expect(limitsForToday(versions, ist(0, 1, 16), IST)).toMatchObject({ maxLossPerTradeUsd: 20, maxTradesPerDay: 5 })
  })

  it('tighten then loosen on the same day: the tightest value of the day holds', () => {
    const versions = [v(1, ist(9, 0, 14), 3, 10), v(2, ist(10), 1, 10), v(3, ist(11), 3, 10)]
    expect(limitsForToday(versions, ist(12), IST)).toMatchObject({ maxTradesPerDay: 1, pendingTrades: 3 })
  })

  it('a first plan written today, then loosened today, keeps the first values until tomorrow', () => {
    expect(limitsForToday([v(1, ist(9), 2, 10), v(2, ist(10), 4, 10)], ist(11), IST)).toMatchObject({
      maxTradesPerDay: 2,
      pendingTrades: 4,
    })
  })

  it('no plan: no limits', () => {
    expect(limitsForToday([], ist(11), IST)).toBeNull()
  })
})

describe('savedBanner (T-PD-08 B10: shorter; the pending-limit timing kept)', () => {
  const at = ist(14, 5)
  it('plain save', () => {
    expect(savedBanner({ pendingLoss: null, pendingTrades: null, version: 2 }, at, IST, { loss: 10, trades: 3 })).toBe(
      'Saved · v2 · 15 Dec 2026.',
    )
  })
  it('one limit loosened: today and tomorrow both named', () => {
    expect(savedBanner({ pendingLoss: null, pendingTrades: 5, version: 3 }, at, IST, { loss: 10, trades: 3 })).toBe(
      'Saved · v3 · 15 Dec 2026. Today: 3 trades. Tomorrow: 5.',
    )
    expect(savedBanner({ pendingLoss: 20, pendingTrades: null, version: 3 }, at, IST, { loss: 10, trades: 3 })).toBe(
      'Saved · v3 · 15 Dec 2026. Loss limit today: $10.00. Tomorrow: $20.00.',
    )
  })
  it('both loosened', () => {
    expect(savedBanner({ pendingLoss: 20, pendingTrades: 5, version: 3 }, at, IST, { loss: 10, trades: 3 })).toBe(
      'Saved · v3 · 15 Dec 2026. Today: 3 trades, $10.00 loss limit. Tomorrow: 5, $20.00.',
    )
  })
})

// Founder finding (A0): after Save plan the user stayed on a grey Save button with a 4-second banner and no next step.
describe('after a save: a lasting saved state with the next step', () => {
  it('the saved line names the version, and keeps the pending-limit sentence when it applies', () => {
    expect(savedLine({ pendingLoss: null, pendingTrades: null, version: 2 }, { loss: 10, trades: 3 })).toBe(
      'Plan saved. Version 2.',
    )
    expect(savedLine({ pendingLoss: null, pendingTrades: 5, version: 3 }, { loss: 10, trades: 3 })).toBe(
      'Plan saved. Version 3. Today: 3 trades. Tomorrow: 5.',
    )
    expect(savedLine({ pendingLoss: 20, pendingTrades: 5, version: 3 }, { loss: 10, trades: 3 })).toBe(
      'Plan saved. Version 3. Today: 3 trades, $10.00 loss limit. Tomorrow: 5, $20.00.',
    )
  })

  it('the footer shows the next step whenever a saved plan is unchanged, and Save plan once anything is edited', () => {
    expect(planFooterMode({ dirty: false, hasSaved: true })).toBe('next')
    expect(planFooterMode({ dirty: true, hasSaved: true })).toBe('save')
    expect(planFooterMode({ dirty: true, hasSaved: false })).toBe('save')
    expect(planFooterMode({ dirty: false, hasSaved: false })).toBe('save')
  })

  it('the next-step buttons go to Discover and back to the diary', () => {
    expect(PLAN_NEXT).toEqual({
      primary: { href: '/discover', label: 'Find a signal to trade' },
      secondary: { href: '/diary', label: 'Back to diary' },
    })
  })

  it('the Diary with a plan and no trades says the next step in one sentence, naming the real control', () => {
    // T-PD-16: signals can be days apart, so the next step also names a trade from your own idea.
    expect(DIARY_NEXT_STEP).toBe(
      'Next: open a signal on Discover and use Paper trade this signal, or place a New paper trade from your own idea. The app checks it against your limits.',
    )
    expect(DIARY_NEXT_STEP).not.toMatch(/\b(profit\w*|gains?|win\w*|earn\w*|returns?)\b/i)
  })
})
