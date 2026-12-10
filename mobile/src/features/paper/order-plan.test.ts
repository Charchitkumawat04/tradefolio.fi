import { describe, expect, it } from 'vitest'

import type { SignalRecord } from '@/features/data/api'

import { canPaperTrade, orderLevels, pctToBp } from './order-plan'

const T0 = 1_800_000_000
const sig = (over: Partial<SignalRecord> = {}) =>
  ({
    data_cutoff_ts: T0,
    direction: 'LONG',
    horizon_bars: 24,
    sl_pct: 0.01,
    status: 'OPEN',
    tp_pct: 0.015,
    trigger_close_ts: T0,
    ...over,
  }) as unknown as SignalRecord

describe('A05: stop and target in integer basis points, half-up', () => {
  it('fixes the measured case: a 100000100 close and a 1.5% target', () => {
    // Binary float: Math.round(100000100 * (1 + 0.015)) === 101500101 (one micro-USD short of half-up).
    expect(Math.round(100_000_100 * (1 + 0.015))).toBe(101_500_101)
    expect(orderLevels(100_000_100, 0.01, 0.015)).toEqual({ sl_price: 99_000_099, tp_price: 101_500_102 })
  })

  it('matches exact half-up rounding for every locked percentage over many closes', () => {
    const pcts = [0.005, 0.01, 0.015, 0.02, 0.03, 0.05]
    let n = 0
    for (let close = 1_000_000; close < 1_000_000 + 4000; close += 7) {
      for (const sl of pcts) {
        for (const tp of pcts) {
          const lv = orderLevels(close, sl, tp)!
          const slBp = Math.round(sl * 10_000)
          const tpBp = Math.round(tp * 10_000)
          // exact rational half-up: floor((close * f + 5000) / 10000)
          expect(lv.sl_price).toBe(Math.floor((close * (10_000 - slBp) + 5000) / 10_000))
          expect(lv.tp_price).toBe(Math.floor((close * (10_000 + tpBp) + 5000) / 10_000))
          n++
        }
      }
    }
    expect(n).toBeGreaterThan(10_000)
  })

  it('rounds exact halves up and keeps whole results unchanged', () => {
    expect(orderLevels(10_050, 0.01, 0.01)).toEqual({ sl_price: 9_950, tp_price: 10_151 }) // 9949.5 → 9950, 10150.5 → 10151
    expect(orderLevels(1_000_000, 0.01, 0.015)).toEqual({ sl_price: 990_000, tp_price: 1_015_000 })
  })

  it('stays integer and ordered at BTC-sized prices', () => {
    const lv = orderLevels(123_456_789_012, 0.02, 0.03)!
    expect(Number.isInteger(lv.sl_price) && Number.isInteger(lv.tp_price)).toBe(true)
    expect(lv.sl_price).toBeLessThan(123_456_789_012)
    expect(lv.tp_price).toBeGreaterThan(123_456_789_012)
  })

  it('refuses a close or percentage it cannot do exactly, instead of guessing', () => {
    expect(orderLevels(0, 0.01, 0.015)).toBeNull()
    expect(orderLevels(-5, 0.01, 0.015)).toBeNull()
    expect(orderLevels(100.5, 0.01, 0.015)).toBeNull()
    expect(orderLevels(Number.NaN, 0.01, 0.015)).toBeNull()
    expect(orderLevels(Number.MAX_SAFE_INTEGER, 0.01, 0.015)).toBeNull()
    expect(orderLevels(100_000_000, 0.0123456, 0.015)).toBeNull() // not whole basis points
    expect(orderLevels(100_000_000, 0, 0.015)).toBeNull()
    expect(orderLevels(100_000_000, 0.01, 1.5)).toBeNull()
    expect(orderLevels(100_000_000, 0.01, -0.02)).toBeNull()
  })

  it('pctToBp accepts only whole basis points', () => {
    expect(pctToBp(0.015)).toBe(150)
    expect(pctToBp(0.005)).toBe(50)
    expect(pctToBp(0.1)).toBe(1000)
    expect(pctToBp(0.00005)).toBeNull()
    expect(pctToBp(0.01234)).toBeNull()
    expect(pctToBp(1)).toBeNull()
  })
})

describe('A06: eligibility is explicit and time-bound', () => {
  it('is offered for an unresolved signal inside its window', () => {
    expect(canPaperTrade(sig(), T0 + 3600).ok).toBe(true)
    expect(canPaperTrade(sig({ status: 'PUBLISHED' }), T0 + 3600).ok).toBe(true)
  })

  it('includes the trigger second and excludes the end second', () => {
    expect(canPaperTrade(sig(), T0).ok).toBe(true)
    expect(canPaperTrade(sig(), T0 + 24 * 3600 - 1).ok).toBe(true)
    expect(canPaperTrade(sig(), T0 + 24 * 3600).ok).toBe(false)
  })

  it('refuses before the trigger', () => {
    expect(canPaperTrade(sig(), T0 - 1).ok).toBe(false)
  })

  it('requires an explicit unresolved status', () => {
    expect(canPaperTrade(sig({ status: 'RESOLVED' }), T0 + 60).ok).toBe(false)
    expect(canPaperTrade(sig({ status: undefined }), T0 + 60).ok).toBe(false)
    expect(canPaperTrade(sig({ status: 'EXPIRED' as never }), T0 + 60).ok).toBe(false)
  })

  it('refuses short plans, missing levels and unusable windows', () => {
    expect(canPaperTrade(sig({ direction: 'SHORT' }), T0 + 60).ok).toBe(false)
    expect(canPaperTrade(sig({ sl_pct: undefined }), T0 + 60).ok).toBe(false)
    expect(canPaperTrade(sig({ horizon_bars: 0 }), T0 + 60).ok).toBe(false)
    expect(canPaperTrade(sig({ trigger_close_ts: undefined, data_cutoff_ts: Number.NaN }), T0 + 60).ok).toBe(false)
  })
})
