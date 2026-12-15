import { describe, expect, it } from 'vitest'

import { entryFeeMicro, lossAtStopMicro, notionalMicro } from './risk'

// T-PD-30: the shared contract's sizing and loss at stop (QAS T-PD-FINAL findings 2 and 3).
const M = 1_000_000

describe('sizing: the entry fee is paid out of the margin', () => {
  it('$100 at 125× is $11,111.11, not $12,500 (the ledger figure QAS saw)', () => {
    expect(notionalMicro(100 * M, 125)).toBe(11_111_111_111)
  })
  it('$100 at 10× is $990.09; at 1× $99.90', () => {
    expect(notionalMicro(100 * M, 10)).toBe(990_099_009)
    expect(notionalMicro(100 * M, 1)).toBe(99_900_099)
  })
  it('margin = notional / leverage + entry fee, within a micro-dollar per leverage step', () => {
    for (const L of [1, 2, 5, 10, 25, 125]) {
      const back = notionalMicro(100 * M, L) / L + entryFeeMicro(100 * M, L)
      expect(Math.abs(back - 100 * M)).toBeLessThanOrEqual(2)
    }
  })
})

describe('loss at stop, fees and friction included', () => {
  it("QAS's case: $100 margin, 10×, 1% stop loses $14.80 long and $14.90 short", () => {
    expect(Math.round(lossAtStopMicro({ leverage: 10, marginMicro: 100 * M, side: 'long', slPct: 0.01 }) / 10_000)).toBe(1480)
    expect(Math.round(lossAtStopMicro({ leverage: 10, marginMicro: 100 * M, side: 'short', slPct: 0.01 }) / 10_000)).toBe(1490)
  })
  it('never more than the margin', () => {
    expect(lossAtStopMicro({ leverage: 125, marginMicro: 100 * M, side: 'short', slPct: 0.0079 })).toBeLessThanOrEqual(100 * M)
  })
  it('no stop or no margin: zero', () => {
    expect(lossAtStopMicro({ leverage: 2, marginMicro: 0, side: 'long', slPct: 0.02 })).toBe(0)
  })
})
