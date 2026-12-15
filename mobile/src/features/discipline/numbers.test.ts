import { describe, expect, it } from 'vitest'

import { preTradeCheck } from './check'
import { type DiaryEntry, resultText, scoreView } from './diary'
import { formFromPlan, formProblems, normalisedUsd, parseNumber, planFromForm, readNumber } from './form'
import { mulDivRound, planFacts, planFigures, planProblems, tenths, type TodayLimits, usd } from './plan'
import { IST, PLAN } from './test-fixtures'

// T-PD-08 B1 (QAS P1.5, UXR P1.1) and B2 (QAS P2 rounding): a typed number means one thing or is refused, limits are
// compared in exact integer micro-USD, and money and ratios are rounded once, at display.

describe('B1: a typed or pasted number means one thing or is refused', () => {
  it('a decimal comma is refused, not read as 150', () => {
    expect(readNumber('1,50', 'usd')).toEqual({ error: 'Use a point for cents, like 1.50.', ok: false })
    expect(Number.isNaN(parseNumber('1,50'))).toBe(true)
  })

  it('a doubled point and other ambiguous text is refused', () => {
    for (const s of ['1..5', '1.2.3', '1,0000', '1 000', '$5', '-5', '5e3', '.']) {
      expect(readNumber(s, 'usd').ok, s).toBe(false)
    }
  })

  it('thousands commas in the right places are read; empty is empty, not invalid', () => {
    expect(readNumber('1,000.50', 'usd')).toEqual({ ok: true, value: 1000.5 })
    expect(readNumber('12,345', 'usd')).toEqual({ ok: true, value: 12345 })
    expect(readNumber(' 5 ', 'usd')).toEqual({ ok: true, value: 5 })
    expect(readNumber('', 'usd')).toEqual({ ok: true, value: null })
    expect(readNumber('   ', 'pct')).toEqual({ ok: true, value: null })
  })

  it('money takes whole cents; a whole number takes no decimals', () => {
    expect(readNumber('1.495', 'usd')).toEqual({ error: 'Use whole cents, like 1.50.', ok: false })
    expect(readNumber('1.25', 'pct')).toEqual({ ok: true, value: 1.25 })
    expect(readNumber('1.255', 'pct').ok).toBe(false)
    expect(readNumber('2.5', 'int')).toEqual({ error: 'A whole number.', ok: false })
  })

  it('the error is shown at the field, and empty stays "Enter a number." from the plan check', () => {
    const f = { ...formFromPlan(PLAN), maxLossPerTradeUsd: '1,50', takeProfitPct: 'abc' }
    const fp = formProblems(f)
    expect(fp.maxLossPerTradeUsd).toBe('Use a point for cents, like 1.50.')
    expect(fp.takeProfitPct).toBe('Use digits and one point, like 1,000.50.')
    const plan = planFromForm(f)
    expect(Number.isNaN(plan.maxLossPerTradeUsd)).toBe(true)
    // An optional field that does not read is a problem, never silently absent.
    expect(planProblems(plan).takeProfitPct).toBeDefined()
    expect(planProblems(planFromForm({ ...formFromPlan(PLAN), maxLossPerTradeUsd: '' })).maxLossPerTradeUsd).toBe(
      'Enter a number.',
    )
  })

  it('the normalised dollar amount is shown before saving', () => {
    expect(normalisedUsd('1000.5')).toBe('$1,000.50')
    expect(normalisedUsd('1,50')).toBeNull()
    expect(normalisedUsd('')).toBeNull()
  })

  it('margin, leverage and their product are bounded to finite values', () => {
    const huge = planProblems({ ...PLAN, leverage: 100, marginPerTradeUsd: 1e307 })
    expect(huge.marginPerTradeUsd).toBe('Must be $10,000,000.00 or less.')
    expect(planProblems({ ...PLAN, capitalUsd: 2e9 }).capitalUsd).toBe('Must be $1,000,000,000.00 or less.')
    const max = planFigures({ ...PLAN, leverage: 100, marginPerTradeUsd: 10_000_000, stopLossPct: 99.99 })
    expect(Number.isSafeInteger(max.positionMicro)).toBe(true)
    expect(Number.isSafeInteger(max.lossAtStopMicro)).toBe(true)
  })

  it('a $1.495 limit does not pass a $1.50 loss at the stop (exact micro-USD, before display rounding)', () => {
    const limits: TodayLimits = {
      maxLossPerTradeUsd: 1.495,
      maxTradesPerDay: 3,
      pendingLoss: null,
      pendingTrades: null,
    }
    const o = preTradeCheck({
      asset: 'SOL',
      limits,
      nowSec: Date.UTC(2026, 11, 15, 14, 5) / 1000 - IST * 60,
      plan: PLAN,
      sizeUsd: 100,
      stopPct: 0.015,
      tickedRuleIds: ['r1', 'r2'],
      tradesToday: 0,
      tz: IST,
    })
    expect(o.rows.find((r) => r.id === 'loss')!.state).toBe('hard')
    expect(o.outcome).toBe('hard')
  })
})

describe('B2: money and ratios in integers, rounded once at display', () => {
  it('$100.50 at a 1% stop is $1.01 at the stop, and is above a $1.00 limit', () => {
    const p = { ...PLAN, marginMode: 'spot' as const, marginPerTradeUsd: 100.5, maxLossPerTradeUsd: 1, stopLossPct: 1 }
    const f = planFigures(p)
    expect(f.lossAtStopMicro).toBe(1_005_000)
    expect(usd(f.lossAtStopMicro! / 1_000_000)).toBe('$1.01')
    expect(planFacts(p).map((x) => x.text)).toContain(
      'Your stop and size risk $1.01 per trade, above your $1.00 limit.',
    )
  })

  it('±1,005,000 micro-USD is shown as ±$1.01, as the ledger holds it', () => {
    const closed = (pnlMicro: number) =>
      ({
        orderStatus: 'CLOSED',
        result: { closedTs: 1, exitReason: null, pnlMicro, status: 'CLOSED' },
        state: 'placed',
      }) as DiaryEntry
    expect(resultText(closed(1_005_000))).toBe('+$1.01 after costs')
    expect(resultText(closed(-1_005_000))).toBe('−$1.01 after costs')
  })

  it('reward to risk 2.49 ÷ 2 reads 1.2, rounded once', () => {
    const f = planFigures({ ...PLAN, stopLossPct: 2, takeProfitPct: 2.49 })
    expect(f.rewardToRiskTenths).toBe(12)
    expect(tenths(f.rewardToRiskTenths!)).toBe('1.2')
  })

  it('29 of 200 is 15%, half up', () => {
    expect(scoreView({ closed: 200, followed: 29, share: 29 / 200 }).figure).toBe('15%')
  })

  it('mulDivRound rounds half away from zero in exact integers', () => {
    expect(mulDivRound(29, 100, 200)).toBe(15)
    expect(mulDivRound(1, 1, 2)).toBe(1)
    expect(mulDivRound(-1, 1, 2)).toBe(-1)
    expect(mulDivRound(9_000_000_000_000, 9_999, 10_000)).toBe(8_999_100_000_000)
  })
})
