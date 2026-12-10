import { describe, expect, it } from 'vitest'

import { ApiError, type Order, type SignalRecord } from '@/features/data/api'

import { createKeyKeeper, outcomeUnknown } from './idempotency'
import { canPaperTrade, orderLevels } from './order-plan'
import {
  hasActiveOrder,
  microUsd,
  newIdempotencyKey,
  orderStatusLine,
  qtyNano,
  signedMicroUsd,
  sortOrders,
  usdToMicro,
} from './paper-format'

describe('microUsd (integer, exact)', () => {
  it('formats whole and fractional dollars with grouping', () => {
    expect(microUsd(0)).toBe('$0.00')
    expect(microUsd(1_000_000)).toBe('$1.00')
    expect(microUsd(10_000_000_000)).toBe('$10,000.00')
    expect(microUsd(1_234_560_000)).toBe('$1,234.56')
    expect(microUsd(10_000_000_000, 0)).toBe('$10,000')
  })

  it('rounds half away from zero at the last digit and never shows a negative zero', () => {
    expect(microUsd(5_000)).toBe('$0.01') // exactly half a cent
    expect(microUsd(4_999)).toBe('$0.00')
    expect(microUsd(-4_999)).toBe('$0.00')
    expect(microUsd(-5_000)).toBe('−$0.01')
    expect(microUsd(-12_300_000)).toBe('−$12.30')
  })

  it('stays exact for values a float would blur', () => {
    expect(microUsd(9_007_199_254_740_000)).toBe('$9,007,199,254.74')
    expect(microUsd(1_005_000_000)).toBe('$1,005.00')
    expect(microUsd(1_000_005_000)).toBe('$1,000.01')
  })

  it('signs profit and loss', () => {
    expect(signedMicroUsd(12_300_000)).toBe('+$12.30')
    expect(signedMicroUsd(-4_000_000)).toBe('−$4.00')
    expect(signedMicroUsd(0)).toBe('$0.00')
    expect(signedMicroUsd(100)).toBe('$0.00')
  })
})

describe('qtyNano', () => {
  it('formats nano-units with trailing zeros trimmed', () => {
    expect(qtyNano(1_500_000_000, 'SOL')).toBe('1.5 SOL')
    expect(qtyNano(2_000_000_000, 'SOL')).toBe('2 SOL')
    expect(qtyNano(12_345_678_900, 'ETH')).toBe('12.345679 ETH')
    expect(qtyNano(500, 'BTC')).toBe('0.000001 BTC')
    expect(qtyNano(1_234_000_000_000, 'SOL')).toBe('1,234 SOL')
  })
  it('carries the rounding into the whole part', () => {
    expect(qtyNano(1_999_999_800, 'SOL')).toBe('2 SOL')
  })
})

describe('order text', () => {
  const o = (p: Partial<Order>) => ({ status: 'PENDING', ...p }) as Order
  it('says plainly where an order stands', () => {
    expect(orderStatusLine(o({ status: 'PENDING' }))).toContain('next hourly open')
    expect(orderStatusLine(o({ close_requested: true, status: 'OPEN' }))).toBe('Open · closes at the next hourly open')
    expect(orderStatusLine(o({ exit_reason: 'TP', status: 'CLOSED' }))).toBe('Target hit first')
    expect(orderStatusLine(o({ exit_reason: 'GAP', status: 'CLOSED' }))).toBe('Closed after a gap in the data')
    expect(orderStatusLine(o({ exit_reason: 'MANUAL', status: 'CLOSED' }))).toBe('Closed by you')
    expect(orderStatusLine(o({ cancel_reason: 'USER_CANCELLED', status: 'CANCELLED' }))).toBe('Cancelled by you')
    expect(orderStatusLine(o({ cancel_reason: 'BARRIERS_AT_FILL', status: 'CANCELLED' }))).toContain('already crossed')
    expect(orderStatusLine(o({ cancel_reason: null, status: 'CANCELLED' }))).toBe('Cancelled')
  })

  it('lists the live order first', () => {
    const list = [
      o({ created_ts: 3, id: 'closed', status: 'CLOSED' }),
      o({ created_ts: 1, id: 'open', status: 'OPEN' }),
      o({ created_ts: 2, id: 'pending', status: 'PENDING' }),
    ]
    expect(sortOrders(list).map((x) => x.id)).toEqual(['open', 'pending', 'closed'])
    expect(hasActiveOrder(list)).toBe(true)
    expect(hasActiveOrder([o({ status: 'CLOSED' }), o({ status: 'CANCELLED' })])).toBe(false)
  })
})

describe('order sizing and keys', () => {
  it('converts whole virtual dollars to integer micro-USD', () => {
    expect(usdToMicro(500)).toBe(500_000_000)
    expect(Number.isInteger(usdToMicro(2500))).toBe(true)
  })

  it('makes a key that fits the contract (8–64 chars) and differs per tap', () => {
    const a = newIdempotencyKey()
    const b = newIdempotencyKey()
    expect(a).toMatch(/^ord_[a-z0-9]{24}$/)
    expect(a.length).toBeGreaterThanOrEqual(8)
    expect(a).not.toBe(b)
  })
})

describe('idempotency key keeper', () => {
  let n = 0
  const gen = () => `ord_key${++n}0000`
  it('gives a new key per tap after success', () => {
    const k = createKeyKeeper(gen)
    const first = k.keyFor('A')
    k.onSuccess()
    expect(k.keyFor('A')).not.toBe(first)
  })

  it('replays the same key for an identical request after an unknown outcome', () => {
    const k = createKeyKeeper(gen)
    const first = k.keyFor('A')
    k.onError(new ApiError(0, 'NETWORK', 'x'))
    expect(k.keyFor('A')).toBe(first)
    k.onError(new ApiError(503, 'UNAVAILABLE', 'x'))
    expect(k.keyFor('A')).toBe(first)
    k.onError(new ApiError(409, 'CONFLICT', 'x'))
    expect(k.keyFor('A')).toBe(first)
  })

  it('never reuses a key for a different request body', () => {
    const k = createKeyKeeper(gen)
    const first = k.keyFor('amount 500')
    k.onError(new ApiError(0, 'NETWORK', 'x'))
    expect(k.keyFor('amount 1000')).not.toBe(first)
  })

  it('drops the key after a definite refusal', () => {
    const k = createKeyKeeper(gen)
    const first = k.keyFor('A')
    k.onError(new ApiError(422, 'INSUFFICIENT_CASH', 'x'))
    expect(k.keyFor('A')).not.toBe(first)
    expect(outcomeUnknown(new ApiError(409, 'DATA_STALE', 'x'))).toBe(false)
    expect(outcomeUnknown(new ApiError(409, 'POSITION_ALREADY_OPEN', 'x'))).toBe(false)
  })
})

describe('paper order from a signal', () => {
  const sig = {
    data_cutoff_ts: 1_800_000_000,
    direction: 'LONG',
    horizon_bars: 24,
    sl_pct: 0.01,
    status: 'OPEN',
    tp_pct: 0.015,
    trigger_close_ts: 1_800_000_000,
  } as unknown as SignalRecord

  it('is offered for a current, unresolved signal', () => {
    expect(canPaperTrade(sig, 1_800_000_000 + 3600).ok).toBe(true)
  })

  it('is refused for a resolved signal, an expired one, a short plan or a missing plan', () => {
    expect(canPaperTrade({ ...sig, status: 'RESOLVED' }, 1_800_000_000 + 3600).ok).toBe(false)
    expect(canPaperTrade(sig, 1_800_000_000 + 24 * 3600).ok).toBe(false)
    expect(canPaperTrade({ ...sig, direction: 'SHORT' }, 1_800_000_000 + 3600).ok).toBe(false)
    expect(canPaperTrade({ ...sig, sl_pct: undefined }, 1_800_000_000 + 3600).ok).toBe(false)
  })

  it('sizes stop and target as integer micro-USD from the latest close', () => {
    const lv = orderLevels(100_000_000, 0.01, 0.015)
    expect(lv).toEqual({ sl_price: 99_000_000, tp_price: 101_500_000 })
    expect(Number.isInteger(orderLevels(123_456_789, 0.02, 0.03).sl_price)).toBe(true)
    expect(lv.sl_price).toBeLessThan(100_000_000)
    expect(lv.tp_price).toBeGreaterThan(100_000_000)
  })
})
