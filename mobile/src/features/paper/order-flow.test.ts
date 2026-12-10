import { describe, expect, it, vi } from 'vitest'

import { ApiError, type Order, type SignalRecord } from '@/features/data/api'
import type { SecureKv } from '@/features/auth/session-core'

import { checkPendingOrder, OrderRefusal, placeFromSignal, type OrderFlowDeps } from './order-flow'
import { createPendingStore } from './pending-order'

const WALLET = 'A'.repeat(44)
const OTHER = 'B'.repeat(44)
const T0 = 1_800_000_000

const signal = (over: Partial<SignalRecord> = {}) =>
  ({
    data_cutoff_ts: T0,
    direction: 'LONG',
    horizon_bars: 24,
    id: 'sig1',
    market_id: 'SOL-USD-1H',
    rule_name: 'Test rule',
    setup_id: 'SOL-USD-1H:B24-1',
    sl_pct: 0.01,
    status: 'OPEN',
    tp_pct: 0.015,
    trigger_close_ts: T0,
    ...over,
  }) as unknown as SignalRecord

function memoryKv(): SecureKv & { data: Map<string, string>; failSet: boolean } {
  const data = new Map<string, string>()
  const kv = {
    data,
    failSet: false,
    get: async (k: string) => data.get(k) ?? null,
    remove: async (k: string) => void data.delete(k),
    set: async (k: string, v: string) => {
      if (kv.failSet) throw new Error('keystore full')
      data.set(k, v)
    },
  }
  return kv
}

const order = (over: Partial<Order> = {}) => ({ id: 'o1', status: 'PENDING', ...over }) as Order

function setup(over: Partial<OrderFlowDeps> = {}, kv = memoryKv(), wallet = WALLET) {
  const store = createPendingStore(kv)
  let n = 0
  const send = vi.fn(async (_body: string, _key: string) => order())
  const deps: OrderFlowDeps = {
    cooldownSeconds: () => 0,
    fetchLastClose: vi.fn(async () => 100_000_100),
    fetchSignals: vi.fn(async () => [signal()]),
    newKey: () => `ord_key${++n}abcdefgh`,
    nowSec: () => T0 + 3600,
    send,
    store,
    wallet,
    ...over,
  }
  return { deps, kv, send, store }
}

describe('placing an order', () => {
  it('saves the request before sending, sends it, and forgets it once the order is returned', async () => {
    const { deps, kv, send } = setup()
    let savedBeforeSend = false
    send.mockImplementation(async () => {
      savedBeforeSend = kv.data.size === 1
      return order()
    })
    const r = await placeFromSignal(deps, 'sig1', 500)
    expect(r).toEqual({ kind: 'placed', order: order() })
    expect(savedBeforeSend).toBe(true)
    expect(kv.data.size).toBe(0)
    const body = JSON.parse(send.mock.calls[0]![0])
    expect(body).toMatchObject({
      direction: 'LONG',
      leverage: 1,
      notional_micro_usd: 500_000_000,
      sl_price: 99_000_099,
      tp_price: 101_500_102,
    })
  })

  it('shows what the server returned, not "pending": a replay can come back already open or closed', async () => {
    const { deps, send } = setup()
    send.mockResolvedValue(order({ status: 'CLOSED' }))
    const r = await placeFromSignal(deps, 'sig1', 500)
    expect(r.kind === 'placed' && r.order.status).toBe('CLOSED')
  })
})

describe('A04: ambiguous outcomes keep the request and replay it unchanged', () => {
  const ambiguous: [string, () => unknown][] = [
    ['a network failure', () => new ApiError(0, 'NETWORK', 'x')],
    ['a 5xx', () => new ApiError(503, 'UNAVAILABLE', 'x')],
    ['CONFLICT', () => new ApiError(409, 'CONFLICT', 'x')],
    ['an unreadable 2xx', () => new ApiError(200, 'BAD_RESPONSE', 'x')],
  ]
  it.each(ambiguous)(
    '%s: reports unknown, keeps the pair, and "Check order" replays the same body and key',
    async (_n, err) => {
      const { deps, kv, send } = setup()
      send.mockRejectedValueOnce(err())
      const first = await placeFromSignal(deps, 'sig1', 500)
      expect(first.kind).toBe('unknown')
      expect(kv.data.size).toBe(1)

      send.mockResolvedValueOnce(order({ id: 'o1', status: 'OPEN' }))
      const checked = await checkPendingOrder(deps)
      expect(checked).toMatchObject({ kind: 'placed', order: { id: 'o1', status: 'OPEN' } })
      expect(send.mock.calls[1]).toEqual(send.mock.calls[0]) // identical body AND identical key
      expect(kv.data.size).toBe(0)
    },
  )

  it('survives leaving the screen and restarting the app: a new store on the same storage finds it', async () => {
    const kv = memoryKv()
    const a = setup({}, kv)
    a.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(a.deps, 'sig1', 500)
    const sentBefore = a.send.mock.calls[0]!

    const b = setup({}, kv) // new store object = app restarted
    expect(b.store.peek(WALLET)).toBeUndefined()
    const checked = await checkPendingOrder(b.deps)
    expect(checked.kind).toBe('placed')
    expect(b.send.mock.calls[0]).toEqual(sentBefore)
  })

  it('does not build a new order while one is unconfirmed, even if the price moved and the body would differ', async () => {
    const { deps, send } = setup()
    send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(deps, 'sig1', 500)
    ;(deps.fetchLastClose as ReturnType<typeof vi.fn>).mockResolvedValue(101_000_000) // a candle refresh
    const second = await placeFromSignal(deps, 'sig1', 1000)
    expect(second.kind).toBe('blocked')
    expect(send).toHaveBeenCalledTimes(1) // no second key, no second order
  })

  it('keeps it while a check is still unknown', async () => {
    const { deps, kv, send } = setup()
    send.mockRejectedValue(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(deps, 'sig1', 500)
    expect((await checkPendingOrder(deps)).kind).toBe('unknown')
    expect(kv.data.size).toBe(1)
  })

  it('a definite refusal ends the record, and so does one found on a check', async () => {
    const { deps, kv, send } = setup()
    send.mockRejectedValueOnce(new ApiError(422, 'INSUFFICIENT_CASH', 'x'))
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('not_placed')
    expect(kv.data.size).toBe(0)

    send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(deps, 'sig1', 500)
    send.mockRejectedValueOnce(new ApiError(409, 'DATA_STALE', 'x'))
    expect((await checkPendingOrder(deps)).kind).toBe('not_placed')
    expect(kv.data.size).toBe(0)
  })

  it('is kept per wallet: another wallet neither sees nor is blocked by it', async () => {
    const kv = memoryKv()
    const a = setup({}, kv, WALLET)
    a.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(a.deps, 'sig1', 500)
    const b = setup({}, kv, OTHER)
    expect((await checkPendingOrder(b.deps)).kind).toBe('none')
    expect((await placeFromSignal(b.deps, 'sig1', 500)).kind).toBe('placed')
  })

  it('sends nothing if the request cannot be saved first', async () => {
    const kv = memoryKv()
    kv.failSet = true
    const { deps, send } = setup({}, kv)
    const r = await placeFromSignal(deps, 'sig1', 500)
    expect(r).toMatchObject({ kind: 'not_placed', error: { code: 'STORAGE' } })
    expect(send).not.toHaveBeenCalled()
  })

  it('ignores a corrupt or foreign saved record', async () => {
    const kv = memoryKv()
    kv.data.set(`tradefolio-paper-pending-v1-${WALLET}`, '{"v":1,"wallet":"someone-else"}')
    const { deps, send } = setup({}, kv)
    expect((await checkPendingOrder(deps)).kind).toBe('none')
    expect(send).not.toHaveBeenCalled()
  })
})

describe('A06: eligibility is judged at the tap, from fresh data', () => {
  it('refuses, without sending or saving, when the fresh signal is already resolved even though a cached one was open', async () => {
    const { deps, kv, send } = setup({ fetchSignals: vi.fn(async () => [signal({ status: 'RESOLVED' })]) })
    const r = await placeFromSignal(deps, 'sig1', 500)
    expect(r.kind).toBe('not_placed')
    expect(r.kind === 'not_placed' && r.error).toBeInstanceOf(OrderRefusal)
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)
  })

  it('refuses after the window ended, using the clock at the tap', async () => {
    let now = T0 + 3600
    const { deps, send } = setup({ nowSec: () => now })
    now = T0 + 24 * 3600 // the button was rendered earlier; the tap happens at the end of the window
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('not_placed')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses before the trigger time', async () => {
    const { deps, send } = setup({ nowSec: () => T0 - 1 })
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('not_placed')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses when the signal is gone from the feed', async () => {
    const { deps, send } = setup({ fetchSignals: vi.fn(async () => []) })
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('not_placed')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses, not sent, when the fresh data cannot be fetched or priced', async () => {
    const a = setup({ fetchSignals: vi.fn(async () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))) })
    expect((await placeFromSignal(a.deps, 'sig1', 500)).kind).toBe('not_placed')
    const b = setup({ fetchLastClose: vi.fn(async () => null) })
    expect((await placeFromSignal(b.deps, 'sig1', 500)).kind).toBe('not_placed')
    const c = setup({ fetchLastClose: vi.fn(async () => 0) })
    expect((await placeFromSignal(c.deps, 'sig1', 500)).kind).toBe('not_placed')
    for (const s of [a, b, c]) {
      expect(s.send).not.toHaveBeenCalled()
      expect(s.kv.data.size).toBe(0)
    }
  })

  it('prices from the close fetched at the tap, not an older one', async () => {
    const { deps, send } = setup({ fetchLastClose: vi.fn(async () => 200_000_000) })
    await placeFromSignal(deps, 'sig1', 500)
    expect(JSON.parse(send.mock.calls[0]![0])).toMatchObject({ sl_price: 198_000_000, tp_price: 203_000_000 })
  })
})

describe('A07: nothing is sent during a cooldown', () => {
  it('does not place, check or touch the saved record while waiting', async () => {
    const kv = memoryKv()
    const first = setup({}, kv)
    first.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(first.deps, 'sig1', 500) // leaves a saved record
    const waiting = setup({ cooldownSeconds: () => 42 }, kv)
    expect(await placeFromSignal(waiting.deps, 'sig1', 500)).toEqual({ kind: 'cooling', seconds: 42 })
    expect(await checkPendingOrder(waiting.deps)).toEqual({ kind: 'cooling', seconds: 42 })
    expect(waiting.send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(1) // still saved for after the wait
  })
})
