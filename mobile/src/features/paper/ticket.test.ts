import { describe, expect, it } from 'vitest'

import { lossAtStopMicro } from './risk'
import {
  liquidationMicro,
  marginAtPct,
  LEVERAGE_QUICK,
  openLabel,
  parseLeverage,
  parseMargin,
  positionLabel,
  readout,
  stopBeyondLiquidation,
  TICKET_NOTICE,
  ticketLevels,
  validateTicket,
} from './ticket'

// T-PD-28 A: the paper ticket's read-out maths and validation (contract: docs/tasks/T-PD-27.md §A).

const M = 1_000_000

describe('copy', () => {
  it('the notice and the button, exactly', () => {
    expect(TICKET_NOTICE).toBe(
      'Paper trading uses virtual money. Leverage multiplies losses as well as gains. No funding cost is modelled.',
    )
    expect(openLabel('long')).toBe('Open paper long')
    expect(openLabel('short')).toBe('Open paper short')
    expect(positionLabel('long', 3)).toBe('Long 3×')
    expect(positionLabel('short', 2)).toBe('Short 2×')
  })
})

describe('leverage field (founder change: typed, 1× to 125×, quick buttons)', () => {
  it('a whole number from 1 to 125, an optional x', () => {
    expect(parseLeverage('1')).toBe(1)
    expect(parseLeverage('125')).toBe(125)
    expect(parseLeverage(' 20x ')).toBe(20)
    expect(parseLeverage('7×')).toBe(7)
    for (const bad of ['0', '126', '2.5', '', '-3', 'ten', '1000']) expect(parseLeverage(bad), bad).toBeNull()
  })
  it('quick buttons 1× 2× 5× 10× 25×', () => {
    expect(LEVERAGE_QUICK).toEqual([1, 2, 5, 10, 25])
  })
})

describe('margin', () => {
  it('25 / 50 / 75 / 100% of the available balance, whole dollars down', () => {
    expect(marginAtPct(10_000 * M, 25)).toBe(2500)
    expect(marginAtPct(999_999_999, 50)).toBe(499)
    expect(marginAtPct(10_000 * M, 100)).toBe(10_000)
    expect(marginAtPct(0, 100)).toBe(0)
  })
  it('parses whole dollars of at least 1', () => {
    expect(parseMargin('250')).toBe(250)
    expect(parseMargin(' 1 ')).toBe(1)
    expect(parseMargin('0')).toBeNull()
    expect(parseMargin('12.5')).toBeNull()
    expect(parseMargin('')).toBeNull()
    expect(parseMargin('-3')).toBeNull()
  })
})

describe('levels from the last close', () => {
  it('long: stop below, target above (exact basis points, half up)', () => {
    expect(ticketLevels(100 * M, 'long', 0.02, 0.04)).toEqual({ sl_price: 98 * M, tp_price: 104 * M })
    expect(ticketLevels(100_000_100, 'long', 0.015, 0.015)).toEqual({ sl_price: 98_500_099, tp_price: 101_500_102 })
  })
  it('short: mirrored, stop above, target below', () => {
    expect(ticketLevels(100 * M, 'short', 0.02, 0.04)).toEqual({ sl_price: 102 * M, tp_price: 96 * M })
  })
  it('null for an unusable close or percentage', () => {
    expect(ticketLevels(0, 'long', 0.02, 0.04)).toBeNull()
    expect(ticketLevels(100 * M, 'short', 0.02, 0.00001)).toBeNull()
  })
})

describe('liquidation price', () => {
  it('long: entry × (1 − 1/leverage); none at 1×', () => {
    expect(liquidationMicro(100 * M, 'long', 1)).toBeNull()
    expect(liquidationMicro(100 * M, 'long', 2)).toBe(50 * M)
    expect(liquidationMicro(100 * M, 'long', 10)).toBe(90 * M)
    expect(liquidationMicro(100 * M, 'long', 3)).toBe(66_666_667)
  })
  it('short: entry × (1 + 1/leverage)', () => {
    expect(liquidationMicro(100 * M, 'short', 1)).toBe(200 * M)
    expect(liquidationMicro(100 * M, 'short', 4)).toBe(125 * M)
    expect(liquidationMicro(100 * M, 'long', 125)).toBe(99_200_000)
  })
  it('a stop at or past it: stop distance ≥ 1/leverage', () => {
    expect(stopBeyondLiquidation(0.1, 10)).toBe(true) // exactly at it
    expect(stopBeyondLiquidation(0.0999, 10)).toBe(false)
    expect(stopBeyondLiquidation(0.6, 2)).toBe(true)
    expect(stopBeyondLiquidation(0.99, 1)).toBe(false) // 1× long has none; 1× short is 100% away
  })
})

describe('read-out', () => {
  it('T-PD-30: position = margin × leverage / (1 + fee × leverage); the shared loss at stop; fees on the position', () => {
    const r = readout({ closeMicro: 100 * M, leverage: 3, marginUsd: 1000, side: 'long', slPct: 0.02 })
    expect(r).toEqual({
      feesMicro: 5_982_054, // 2,991.03 × 0.10% × 2
      liquidationMicro: 66_666_667,
      lossAtStopMicro: lossAtStopMicro({ leverage: 3, marginMicro: 1000 * M, side: 'long', slPct: 0.02 }),
      positionMicro: 2_991_026_919,
    })
    expect(r!.lossAtStopMicro! / M).toBeGreaterThan(65) // 2% plus fees, spread and slippage on both fills
  })
  it('no stop: no loss at stop; no close: no liquidation price yet', () => {
    const r = readout({ closeMicro: null, leverage: 2, marginUsd: 500, side: 'short', slPct: null })
    expect(r).toEqual({ feesMicro: 1_996_008, liquidationMicro: undefined, lossAtStopMicro: null, positionMicro: 998_003_992 })
  })
  it('nothing without a margin', () => {
    expect(readout({ closeMicro: 100 * M, leverage: 2, marginUsd: null, side: 'long', slPct: 0.02 })).toBeNull()
  })
})

describe('validation before sending', () => {
  const base = {
    asset: 'SOL' as const,
    cashMicro: 10_000 * M,
    hours: '24',
    leverage: '1',
    margin: '1000',
    side: 'long' as const,
    stop: '2',
    target: '4',
  }

  it('a valid long 1× and short 5×', () => {
    expect(validateTicket(base)).toEqual({
      ok: true,
      spec: { horizon_bars: 24, leverage: 1, market_id: 'SOL-USD-1H', side: 'long', sizeUsd: 1000, sl_pct: 0.02, tp_pct: 0.04 },
    })
    const s = validateTicket({ ...base, leverage: '5', side: 'short' })
    expect(s.ok && s.spec.side === 'short' && s.spec.leverage === 5).toBe(true)
  })

  it('margin: whole dollars, within the balance', () => {
    expect(validateTicket({ ...base, margin: '' })).toMatchObject({ field: 'margin', ok: false })
    expect(validateTicket({ ...base, margin: '10001' })).toEqual({
      field: 'margin',
      ok: false,
      why: 'More than your available paper balance, $10,000.',
    })
  })

  it('a stop is required above 1×', () => {
    expect(validateTicket({ ...base, leverage: '2', stop: '' })).toEqual({
      field: 'stop',
      ok: false,
      why: 'A stop is required above 1×.',
    })
  })

  it('a stop beyond liquidation shows the error before sending', () => {
    expect(validateTicket({ ...base, leverage: '10', stop: '10' })).toEqual({
      field: 'stop',
      ok: false,
      why: 'This stop is at or past the liquidation price. Move it closer to the entry.',
    })
    expect(validateTicket({ ...base, leverage: '10', side: 'short', stop: '12' })).toMatchObject({ field: 'stop' })
    expect(validateTicket({ ...base, leverage: '10', stop: '9.5' }).ok).toBe(true)
  })

  it('target and time limit as before', () => {
    expect(validateTicket({ ...base, target: 'x' })).toMatchObject({ field: 'target' })
    expect(validateTicket({ ...base, hours: '0' })).toMatchObject({ field: 'hours' })
  })

  it('leverage outside 1–125 is refused; 125× is allowed with a stop under 0.8%', () => {
    expect(validateTicket({ ...base, leverage: '126' })).toEqual({
      field: 'leverage',
      ok: false,
      why: 'Enter a whole number from 1 to 125.',
    })
    expect(validateTicket({ ...base, leverage: '125', stop: '0.8' })).toMatchObject({ field: 'stop' })
    expect(validateTicket({ ...base, leverage: '125', stop: '0.79' }).ok).toBe(true)
  })
})
