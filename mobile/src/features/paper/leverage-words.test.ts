import { describe, expect, it } from 'vitest'

import { ApiError, isContractOrder } from '@/features/data/api'
import { plainApiError } from '@/features/data/error-text'
import { buildEntry, entryPosition } from '@/features/discipline/diary'

import { EXIT_TEXT, orderStatusLine } from './paper-format'

// T-PD-28 A.6 and A.7: the new 422 codes in plain words; the diary says "Long 3×" / "Short 2×" and "Liquidated".

describe('the new 422 codes in plain words', () => {
  const words = (code: string) => plainApiError(new ApiError(422, code, 'server text'))
  it('each code has its own sentence, and nothing was ordered', () => {
    expect(words('INVALID_LEVERAGE')).toBe('Leverage must be a whole number from 1× to 125×. Nothing was ordered.')
    expect(words('INVALID_SIDE')).toBe('Choose long or short. Nothing was ordered.')
    expect(words('STOP_REQUIRED')).toBe('A stop is required above 1×. Nothing was ordered.')
    expect(words('STOP_BEYOND_LIQUIDATION')).toBe(
      'The stop is at or past the liquidation price. Move it closer to the entry. Nothing was ordered.',
    )
    for (const c of ['INVALID_LEVERAGE', 'INVALID_SIDE', 'STOP_REQUIRED', 'STOP_BEYOND_LIQUIDATION'])
      expect(words(c)).not.toContain('server text')
  })
})

describe('Liquidated as a close reason', () => {
  it('reads "Liquidated" and is a valid exit reason in a looked-up order', () => {
    expect(EXIT_TEXT.LIQUIDATED).toBe('Liquidated')
    expect(orderStatusLine({ exit_reason: 'LIQUIDATED', status: 'CLOSED' })).toBe('Liquidated')
    const order = {
      created_ts: 1,
      direction: 'LONG',
      exit_reason: 'LIQUIDATED',
      fees_micro_usd: 0,
      horizon_bars: 24,
      id: 'o1',
      leverage: 5,
      liquidation_price: 80_000_000,
      market_id: 'SOL-USD-1H',
      notional_micro_usd: 100_000_000,
      side: 'long',
      sl_price: 90_000_000,
      status: 'CLOSED',
      tp_price: 110_000_000,
    }
    expect(isContractOrder(order)).toBe(true)
  })
})

describe('diary position words', () => {
  it('"Long 3×" and "Short 2×"; the order wins; older entries are long 1×', () => {
    expect(entryPosition({ leverage: 3, side: 'long' })).toBe('Long 3×')
    expect(entryPosition({ leverage: 2, side: 'short' })).toBe('Short 2×')
    expect(entryPosition({}, { direction: 'LONG', leverage: 25, side: 'short' })).toBe('Short 25×')
    expect(entryPosition({}, { direction: 'SHORT' })).toBe('Short 1×')
    expect(entryPosition({})).toBe('Long 1×')
  })

  it('the entry keeps the side and leverage it was sent with', () => {
    const e = buildEntry({
      claim: 'Own idea',
      confirmedBreak: false,
      id: 'e1',
      journey: 1,
      nowSec: 1,
      planVersion: null,
      reasoning: '',
      rows: [],
      rules: [],
      signal: { id: 'own-idea', leverage: 4, market_id: 'BTC-USD-1H', side: 'short' },
      sizeUsd: 400,
      wallet: 'w',
    })
    expect(entryPosition(e)).toBe('Short 4×')
  })
})
