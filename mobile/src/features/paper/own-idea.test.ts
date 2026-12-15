import { describe, expect, it } from 'vitest'

import type { TradingPlan } from '@/features/discipline/plan'

import {
  OWN_IDEA_CLAIM,
  OWN_IDEA_NOTICE,
  levelsLine,
  ownIdeaDefaults,
  ownIdeaPreview,
  OWN_IDEA_SUMMARY,
  parseHours,
  parsePct,
  validateOwnIdea,
} from './own-idea'

const coin = (on: boolean) => ({ anyTime: true, fromHour: 0, market: 'spot' as never, on, toHour: 0 })
const plan = (over: Partial<TradingPlan> = {}): TradingPlan =>
  ({
    availableUsd: null,
    capitalUsd: 10_000,
    coins: { BTC: coin(true), ETH: coin(true), SOL: coin(false) },
    leverage: null,
    marginMode: 'cross' as never,
    marginPerTradeUsd: 500,
    maxLossPerTradeUsd: null,
    maxTradesPerDay: null,
    monthlyTargetPct: null,
    rules: [],
    stopLossPct: 2,
    takeProfitPct: 3,
    ...over,
  }) as TradingPlan

describe('T-PD-16: defaults', () => {
  it('without a plan: SOL, no stop or target, 24 hours', () => {
    expect(ownIdeaDefaults(null)).toEqual({ asset: 'SOL', hours: '24', stop: '', target: '' })
  })
  it('with a plan: the first market it allows, and its stop and target', () => {
    expect(ownIdeaDefaults(plan())).toEqual({ asset: 'BTC', hours: '24', stop: '2', target: '3' })
  })
  it('a plan that allows no market falls back to SOL; a plan without a stop leaves it empty', () => {
    const none = plan({ coins: { BTC: coin(false), ETH: coin(false), SOL: coin(false) }, stopLossPct: null, takeProfitPct: null })
    expect(ownIdeaDefaults(none)).toEqual({ asset: 'SOL', hours: '24', stop: '', target: '' })
  })
})

describe('T-PD-16: inputs', () => {
  it('a percentage is a whole number of basis points in (0, 100)', () => {
    expect(parsePct('2')).toBe(0.02)
    expect(parsePct('1.5')).toBe(0.015)
    expect(parsePct(' 0.25 ')).toBe(0.0025)
    for (const bad of ['', '0', '-1', '100', '150', '1.234', 'abc', '1e1', '2%']) expect(parsePct(bad)).toBeNull()
  })
  it('the time limit is a whole number of hours from 1 to 720', () => {
    expect(parseHours('1')).toBe(1)
    expect(parseHours('720')).toBe(720)
    for (const bad of ['', '0', '721', '1.5', '-3', 'x']) expect(parseHours(bad)).toBeNull()
  })
})

describe('T-PD-16: the order spec', () => {
  const ok = { asset: 'ETH' as const, hours: '48', sizeUsd: 500, stop: '2', target: '3' }
  it('a valid form gives the order spec, long 1×', () => {
    expect(validateOwnIdea(ok)).toEqual({
      ok: true,
      spec: { horizon_bars: 48, market_id: 'ETH-USD-1H', sizeUsd: 500, sl_pct: 0.02, tp_pct: 0.03 },
    })
  })
  it('each bad field is named', () => {
    expect(validateOwnIdea({ ...ok, stop: '' })).toEqual({ field: 'stop', ok: false, why: 'Enter a stop between 0.01% and 99.99%.' })
    expect(validateOwnIdea({ ...ok, target: '0' })).toEqual({ field: 'target', ok: false, why: 'Enter a target between 0.01% and 99.99%.' })
    expect(validateOwnIdea({ ...ok, hours: '0' })).toEqual({ field: 'hours', ok: false, why: 'Enter a time limit from 1 to 720 hours.' })
  })
})

describe('T-PD-16: price maths from the last hourly close', () => {
  it('the levels are the close times (1 − stop) and (1 + target), exact and rounded half up', () => {
    expect(ownIdeaPreview(100_000_100, 0.02, 0.03)).toEqual({ sl_price: 98_000_098, tp_price: 103_000_103 })
    // The float trap the signal path already avoids (review A05): 100000100 × 1.015.
    expect(ownIdeaPreview(100_000_100, 0.01, 0.015)).toEqual({ sl_price: 99_000_099, tp_price: 101_500_102 })
  })
  it('no usable close or level gives no levels', () => {
    expect(ownIdeaPreview(0, 0.02, 0.03)).toBeNull()
    expect(ownIdeaPreview(null, 0.02, 0.03)).toBeNull()
    expect(ownIdeaPreview(100_000_000, null, 0.03)).toBeNull()
  })
})

describe('T-PD-16: copy', () => {
  it('the notice above the button, word for word', () => {
    expect(OWN_IDEA_NOTICE).toBe(
      'Your own idea, not a tradefolio.fi signal. No rule was tested for it. Paper trading uses virtual money.',
    )
  })
  it('the levels line names the close and says the fill will differ', () => {
    expect(levelsLine(142_310_000)).toBe('Levels are set from the last hourly close, $142.31. Your fill will differ.')
  })
  it('the summary uses the signal card sentences: next hourly open, slippage, fees on both sides, virtual', () => {
    const s = OWN_IDEA_SUMMARY.join(' ')
    expect(s).toContain('next hourly bar opens')
    expect(s).toContain('modelled slippage')
    expect(s).toContain('fees on both sides')
    expect(s).toMatch(/virtual/i)
    expect(s).not.toMatch(/profit|gain|win|refund/i)
  })
  it('the diary names it "Own idea"', () => {
    expect(OWN_IDEA_CLAIM).toBe('Own idea')
  })
})
