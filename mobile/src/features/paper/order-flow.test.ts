import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { ApiError, type Order, type SignalRecord } from '@/features/data/api'
import type { SecureKv } from '@/features/auth/session-core'

import { plainApiError } from '@/features/data/error-text'

import {
  checkPendingOrder,
  isReceiptMiss,
  OrderRefusal,
  placeFromSignal,
  placeOwnIdea,
  stopTracking,
  type OrderFlowDeps,
} from './order-flow'
import { createPendingStore, PENDING_MAX_AGE_S, type PendingOrder } from './pending-order'

const WALLET = 'A'.repeat(44)
const OTHER = 'B'.repeat(44)
const T0 = 1_800_000_000
const NOW = T0 + 3600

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

type Hooks = { onGet?: () => void; onSet?: () => void; failGet?: boolean; failSet?: boolean }

function memoryKv() {
  const data = new Map<string, string>()
  const hooks: Hooks = {}
  const kv: SecureKv & { data: Map<string, string>; hooks: Hooks } = {
    data,
    get: async (k: string) => {
      hooks.onGet?.()
      if (hooks.failGet) throw new Error('keystore unreadable')
      return data.get(k) ?? null
    },
    hooks,
    remove: async (k: string) => void data.delete(k),
    set: async (k: string, v: string) => {
      hooks.onSet?.()
      if (hooks.failSet) throw new Error('keystore full')
      data.set(k, v)
    },
  }
  return kv
}

const order = (over: Partial<Order> = {}) => ({ id: 'o1', status: 'PENDING', ...over }) as Order

function setup(over: Partial<OrderFlowDeps> = {}, kv = memoryKv(), wallet = WALLET, nowSec = () => NOW) {
  const store = createPendingStore(kv, nowSec)
  let n = 0
  const send = vi.fn(async (_body: string, _key: string) => order())
  // GET /v1/paper/orders/by-key/{key}: read-only. "Check order" uses this and never `send` (POST).
  const lookup = vi.fn(async (_key: string) => order())
  const deps: OrderFlowDeps = {
    cooldownSeconds: () => 0,
    fetchLastClose: vi.fn(async () => 100_000_100),
    fetchSignals: vi.fn(async () => [signal()]),
    lookup,
    newKey: () => `ord_key${++n}abcdefgh`,
    nowSec,
    send,
    store,
    valid: () => true,
    wallet,
    ...over,
  }
  return { deps, kv, lookup, send, store }
}

const rec = (over: Partial<PendingOrder> = {}): PendingOrder => ({
  body: '{"x":1}',
  created_ts: NOW - 60,
  intent: 'SOL-USD-1H · rule',
  key: 'ord_saved0001',
  v: 1,
  wallet: WALLET,
  ...over,
})

describe('T-PD-08 A3: the order sent is the one that was checked', () => {
  it('refuses before saving or sending when the signal’s stop or target differs from what the check used', async () => {
    for (const expectExits of [
      { sl_pct: 0.02, tp_pct: 0.015 },
      { sl_pct: 0.01, tp_pct: 0.03 },
    ]) {
      const { deps, kv, send } = setup()
      const r = await placeFromSignal(deps, 'sig1', 500, { expect: expectExits })
      expect(r.kind).toBe('not_placed')
      expect(send).not.toHaveBeenCalled()
      expect(kv.data.size).toBe(0)
    }
  })
  it('A6: sends with the idempotency key it is given (the one the diary entry already holds)', async () => {
    const { deps, send } = setup()
    await placeFromSignal(deps, 'sig1', 500, { key: 'ord_fromthediary0000000001' })
    expect(send.mock.calls[0]![1]).toBe('ord_fromthediary0000000001')
  })
  it('a "Check order" that finds the order says which key it found', async () => {
    const { deps, store } = setup()
    await store.save(rec())
    expect(await checkPendingOrder(deps)).toMatchObject({ key: 'ord_saved0001', kind: 'placed' })
  })
  it('sends when they match', async () => {
    const { deps, send } = setup()
    const r = await placeFromSignal(deps, 'sig1', 500, { expect: { sl_pct: 0.01, tp_pct: 0.015 } })
    expect(r.kind).toBe('placed')
    expect(send).toHaveBeenCalledTimes(1)
  })
})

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
    expect(JSON.parse(send.mock.calls[0]![0])).toMatchObject({
      direction: 'LONG',
      leverage: 1,
      notional_micro_usd: 500_000_000,
      sl_price: 99_000_099,
      tp_price: 101_500_102,
    })
  })

  it('shows what the server returned, not "pending"', async () => {
    const { deps, send } = setup()
    send.mockResolvedValue(order({ status: 'CLOSED' }))
    const r = await placeFromSignal(deps, 'sig1', 500)
    expect(r.kind === 'placed' && r.order.status).toBe('CLOSED')
  })
})

describe('T-A5-10: a check is a read-only lookup and never POSTs', () => {
  const ambiguous: [string, () => unknown][] = [
    ['a network failure', () => new ApiError(0, 'NETWORK', 'x')],
    ['a 5xx', () => new ApiError(503, 'UNAVAILABLE', 'x')],
    ['CONFLICT', () => new ApiError(409, 'CONFLICT', 'x')],
    ['an unreadable 2xx', () => new ApiError(200, 'BAD_RESPONSE', 'x')],
  ]
  it.each(ambiguous)(
    'first attempt, %s: unknown, record kept; the follow-up is the lookup by key, and the POST is not repeated',
    async (_n, err) => {
      const { deps, kv, send, lookup } = setup()
      send.mockRejectedValueOnce(err())
      expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('unknown')
      expect(kv.data.size).toBe(1)
      lookup.mockResolvedValueOnce(order({ id: 'o1', status: 'OPEN' }))
      expect(await checkPendingOrder(deps)).toMatchObject({ kind: 'placed', order: { status: 'OPEN' } })
      expect(lookup).toHaveBeenCalledTimes(1)
      expect(lookup.mock.calls[0]![0]).toBe(send.mock.calls[0]![1]) // the same key the first attempt used
      expect(send).toHaveBeenCalledTimes(1) // the check did NOT POST
      expect(kv.data.size).toBe(0)
    },
  )

  it('a check never POSTs, whatever the outcome', async () => {
    const outcomes: (() => Promise<Order>)[] = [
      async () => order({ status: 'CLOSED' }),
      async () => Promise.reject(new ApiError(404, 'ORDER_NOT_FOUND', 'x')),
      async () => Promise.reject(new ApiError(0, 'NETWORK', 'x')),
      async () => Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'x')),
      async () => Promise.reject(new ApiError(429, 'RATE_LIMITED', 'x', 30)),
      async () => Promise.reject(new ApiError(503, 'UNAVAILABLE', 'x')),
    ]
    for (const outcome of outcomes) {
      const { deps, send, lookup, store } = setup()
      await store.save(rec())
      lookup.mockImplementationOnce(outcome)
      await checkPendingOrder(deps)
      expect(send).not.toHaveBeenCalled()
    }
  })

  it('200: shows the status the server returns and clears the record', async () => {
    for (const status of ['PENDING', 'OPEN', 'CLOSED', 'CANCELLED'] as const) {
      const { deps, kv, lookup, store } = setup()
      await store.save(rec())
      lookup.mockResolvedValueOnce(order({ status }))
      expect(await checkPendingOrder(deps)).toMatchObject({ kind: 'placed', order: { status } })
      expect(lookup).toHaveBeenCalledWith('ord_saved0001')
      expect(kv.data.size).toBe(0)
    }
  })

  it('404 ORDER_NOT_FOUND is NOT final (T-A5-11): the key is kept, the result is non-final, nothing is POSTed', async () => {
    // A receipt miss can be true at lookup time and wrong as a final answer: the original POST may still be committing.
    const { deps, kv, lookup, send, store } = setup()
    await store.save(rec())
    const miss = new ApiError(404, 'ORDER_NOT_FOUND', 'x')
    lookup.mockRejectedValueOnce(miss)
    const r = await checkPendingOrder(deps)
    expect(r).toEqual({ error: miss, kind: 'unknown', pending: rec() })
    expect(r.kind).not.toBe('not_placed')
    expect(kv.data.size).toBe(1) // the only reconciliation key survives
    expect(await store.load(WALLET)).toEqual(rec())
    expect(send).not.toHaveBeenCalled()
  })

  it('a miss does not unblock placing: the record still blocks a new order, and a repeated miss stays non-final', async () => {
    const { deps, kv, lookup, send, store } = setup()
    await store.save(rec())
    lookup.mockRejectedValue(new ApiError(404, 'ORDER_NOT_FOUND', 'x'))
    for (let i = 0; i < 3; i++) expect((await checkPendingOrder(deps)).kind).toBe('unknown')
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('blocked')
    expect(kv.data.size).toBe(1)
    expect(send).not.toHaveBeenCalled()
  })

  it('offline regression: ambiguous first POST, Check misses (404), Check again finds it (200) with the SAME key', async () => {
    const kv = memoryKv()
    const mine = setup({}, kv, WALLET)
    // Another wallet has its own unconfirmed order; it must be untouched by anything below.
    const other = setup({}, kv, OTHER)
    await other.store.save(rec({ key: 'ord_other0001', wallet: OTHER }))

    mine.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'timed out')) // the POST left; the answer was lost
    const placed = await placeFromSignal(mine.deps, 'sig1', 500)
    expect(placed.kind).toBe('unknown')
    const key = mine.send.mock.calls[0]![1]
    expect(kv.data.has(`tradefolio-paper-pending-v1-${WALLET}`)).toBe(true)

    // The server has not committed the order yet: a miss. Kept, non-final.
    mine.lookup.mockRejectedValueOnce(new ApiError(404, 'ORDER_NOT_FOUND', 'x'))
    const first = await checkPendingOrder(mine.deps)
    expect(first.kind).toBe('unknown')
    expect(kv.data.has(`tradefolio-paper-pending-v1-${WALLET}`)).toBe(true)

    // Later the POST commits: the same key now finds the order.
    mine.lookup.mockResolvedValueOnce(order({ id: 'o9', status: 'PENDING' }))
    const second = await checkPendingOrder(mine.deps)
    expect(second).toMatchObject({ kind: 'placed', order: { id: 'o9', status: 'PENDING' } })

    expect(mine.lookup.mock.calls.map((c) => c[0])).toEqual([key, key]) // the same key both times
    expect(mine.send).toHaveBeenCalledTimes(1) // exactly one POST overall
    expect(kv.data.has(`tradefolio-paper-pending-v1-${WALLET}`)).toBe(false) // cleared for this wallet and key
    expect(JSON.parse(kv.data.get(`tradefolio-paper-pending-v1-${OTHER}`)!).key).toBe('ord_other0001') // others untouched
  })

  it('a 404 that is not ORDER_NOT_FOUND (a gateway, a missing route) says nothing about the order', async () => {
    const { deps, kv, lookup, store } = setup()
    await store.save(rec())
    lookup.mockRejectedValueOnce(new ApiError(404, 'HTTP_404', 'x'))
    expect((await checkPendingOrder(deps)).kind).toBe('unknown')
    expect(kv.data.size).toBe(1)
  })

  it('first attempt refused at the door (401, 429) was not placed: record ends', async () => {
    for (const e of [new ApiError(401, 'UNAUTHORIZED', 'x'), new ApiError(429, 'RATE_LIMITED', 'x', 30)]) {
      const { deps, kv, send } = setup()
      send.mockRejectedValueOnce(e)
      expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('not_placed')
      expect(kv.data.size).toBe(0)
    }
  })

  const inconclusive: [string, () => unknown][] = [
    ['401', () => new ApiError(401, 'UNAUTHORIZED', 'x')],
    ['429', () => new ApiError(429, 'RATE_LIMITED', 'x', 30)],
    ['503', () => new ApiError(503, 'UNAVAILABLE', 'x', 20)],
    ['500', () => new ApiError(500, 'HTTP_500', 'x')],
    ['network', () => new ApiError(0, 'NETWORK', 'x')],
    ['unreadable 2xx', () => new ApiError(200, 'BAD_RESPONSE', 'x')],
    ['CONFLICT', () => new ApiError(409, 'CONFLICT', 'x')],
    ['403', () => new ApiError(403, 'FORBIDDEN', 'x')],
  ]
  // Anything that is not a 200 or a 404 ORDER_NOT_FOUND says nothing about the order, including answers that were
  // definite for a POST (400, 422, 409): a lookup never returns those for an accepted order.
  inconclusive.push(
    ['400', () => new ApiError(400, 'INVALID_IDEMPOTENCY_KEY', 'x')],
    ['422', () => new ApiError(422, 'INVALID_AMOUNT', 'x')],
    ['409 DATA_STALE', () => new ApiError(409, 'DATA_STALE', 'x')],
  )
  it.each(inconclusive)(
    'a CHECK that gets %s keeps the saved pair and says the outcome is still unknown',
    async (_n, err) => {
      const { deps, kv, send, lookup, store } = setup()
      await store.save(rec())
      lookup.mockRejectedValueOnce(err())
      const r = await checkPendingOrder(deps)
      expect(r.kind).toBe('unknown')
      expect(kv.data.size).toBe(1)
      expect(lookup).toHaveBeenCalledWith('ord_saved0001')
      expect(send).not.toHaveBeenCalled()
    },
  )

  it('survives restart: a new store on the same storage finds it, and the lookup uses the saved key', async () => {
    const kv = memoryKv()
    const a = setup({}, kv)
    a.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(a.deps, 'sig1', 500)
    const b = setup({}, kv)
    expect((await checkPendingOrder(b.deps)).kind).toBe('placed')
    expect(b.lookup).toHaveBeenCalledWith(a.send.mock.calls[0]![1])
    expect(b.send).not.toHaveBeenCalled()
  })

  it('does not build a new order while one is unconfirmed', async () => {
    const { deps, send } = setup()
    send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(deps, 'sig1', 500)
    ;(deps.fetchLastClose as ReturnType<typeof vi.fn>).mockResolvedValue(101_000_000)
    expect((await placeFromSignal(deps, 'sig1', 1000)).kind).toBe('blocked')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('is kept per wallet', async () => {
    const kv = memoryKv()
    const a = setup({}, kv, WALLET)
    a.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(a.deps, 'sig1', 500)
    const b = setup({}, kv, OTHER)
    expect((await checkPendingOrder(b.deps)).kind).toBe('none')
    expect((await placeFromSignal(b.deps, 'sig1', 500)).kind).toBe('placed')
  })
})

describe('T-A5-11: "Stop tracking" is the only way to drop an unconfirmed order, and it is local', () => {
  it("clears only this wallet's record with the matching key, and makes no network call", async () => {
    const kv = memoryKv()
    const mine = setup({}, kv, WALLET)
    const other = setup({}, kv, OTHER)
    await mine.store.save(rec())
    await other.store.save(rec({ key: 'ord_other0001', wallet: OTHER }))
    expect(await stopTracking(mine.deps, 'ord_saved0001')).toBe('stopped')
    expect(kv.data.has(`tradefolio-paper-pending-v1-${WALLET}`)).toBe(false)
    expect(kv.data.has(`tradefolio-paper-pending-v1-${OTHER}`)).toBe(true)
    expect(mine.send).not.toHaveBeenCalled()
    expect(mine.lookup).not.toHaveBeenCalled()
    expect(mine.deps.fetchSignals).not.toHaveBeenCalled()
    // and it unblocks placing
    expect((await placeFromSignal(mine.deps, 'sig1', 500)).kind).toBe('placed')
  })

  it('does nothing if the saved key is no longer the one the user confirmed', async () => {
    const { deps, store, kv } = setup()
    await store.save(rec({ key: 'ord_newer00002' }))
    expect(await stopTracking(deps, 'ord_saved0001')).toBe('not_found')
    expect(kv.data.size).toBe(1)
  })

  it('does nothing for a wallet or session that is no longer current, and fails closed on unreadable storage', async () => {
    const stale = setup({ valid: () => false })
    await stale.store.save(rec())
    expect(await stopTracking(stale.deps, 'ord_saved0001')).toBe('aborted')
    expect(stale.kv.data.size).toBe(1)

    const kv = memoryKv()
    const a = setup({}, kv)
    await a.store.save(rec())
    const b = setup({}, kv) // cold store
    kv.hooks.failGet = true
    expect(await stopTracking(b.deps, 'ord_saved0001')).toBe('storage_error')
    expect(kv.data.size).toBe(1)
  })

  it('reports a failed deletion as storage_error instead of throwing (T-A6-04e)', async () => {
    const { deps, store, kv, send, lookup } = setup()
    await store.save(rec())
    kv.remove = async () => {
      throw new Error('Could not delete the item from SecureStore')
    }
    expect(await stopTracking(deps, 'ord_saved0001')).toBe('storage_error')
    expect(kv.data.size).toBe(1)
    expect(send).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
  })

  it('waits for a flow in flight on the same wallet instead of racing it', async () => {
    const { deps, send, store, kv } = setup()
    let release!: (e: unknown) => void
    send.mockImplementationOnce(() => new Promise((_res, rej) => (release = rej)))
    const placing = placeFromSignal(deps, 'sig1', 500)
    await new Promise((r) => setTimeout(r, 10))
    const key = send.mock.calls[0]![1]
    const stopping = stopTracking(deps, key)
    await new Promise((r) => setTimeout(r, 10))
    expect(kv.data.size).toBe(1) // not cleared under the in-flight POST
    release(new ApiError(0, 'NETWORK', 'x'))
    expect((await placing).kind).toBe('unknown')
    expect(await stopping).toBe('stopped')
    expect(await store.load(WALLET)).toBeNull()
  })
})

describe('T-A5-11: the receipt miss is worded as "not found yet"', () => {
  it('plainApiError and isReceiptMiss treat only 404 ORDER_NOT_FOUND as the miss', () => {
    const miss = new ApiError(404, 'ORDER_NOT_FOUND', 'x')
    expect(plainApiError(miss)).toBe('No order found yet. Check again in a moment.')
    expect(isReceiptMiss(miss)).toBe(true)
    expect(isReceiptMiss(new ApiError(404, 'HTTP_404', 'x'))).toBe(false)
    expect(isReceiptMiss(new ApiError(500, 'ORDER_NOT_FOUND', 'x'))).toBe(false)
    expect(isReceiptMiss(new Error('x'))).toBe(false)
  })
})

describe('T-A5-11: no source claims "not placed on the server" from a receipt miss', () => {
  it('the removed claims appear nowhere in app source', () => {
    const root = path.resolve(__dirname, '../..')
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) {
          const text = readFileSync(p, 'utf8')
          if (/Nothing was saved on the server|This order was not placed|NOT_PLACED_ON_SERVER/.test(text)) hits.push(p)
        }
      }
    }
    walk(root)
    expect(hits).toEqual([])
  })
})

describe('A04: storage that cannot be read fails closed', () => {
  it('a failed read is not "no record": nothing is sent or saved, and the failure is not cached', async () => {
    const kv = memoryKv()
    const { deps, send, store } = setup({}, kv)
    await store.save(rec())
    const fresh = setup({}, kv) // restart: nothing cached
    kv.hooks.failGet = true
    expect(await placeFromSignal(fresh.deps, 'sig1', 500)).toEqual({ during: 'place', kind: 'storage_error' })
    expect(await checkPendingOrder(fresh.deps)).toEqual({ during: 'check', kind: 'storage_error' })
    expect(fresh.send).not.toHaveBeenCalled()
    expect(fresh.store.readFailed(WALLET)).toBe(true)
    expect(kv.data.size).toBe(1) // the saved record was not overwritten or dropped
    kv.hooks.failGet = false
    expect((await checkPendingOrder(fresh.deps)).kind).toBe('placed') // the record was still there
    expect(fresh.store.readFailed(WALLET)).toBe(false)
    expect(send).not.toHaveBeenCalled()
    void deps
  })

  it('a failed save sends nothing', async () => {
    const kv = memoryKv()
    kv.hooks.failSet = true
    const { deps, send } = setup({}, kv)
    expect(await placeFromSignal(deps, 'sig1', 500)).toEqual({ during: 'place', kind: 'storage_error' })
    expect(send).not.toHaveBeenCalled()
  })

  it('a record that is not ours (corrupt or another wallet) is dropped, not trusted', async () => {
    const kv = memoryKv()
    kv.data.set(`tradefolio-paper-pending-v1-${WALLET}`, '{"v":1,"wallet":"someone-else"}')
    const { deps, send } = setup({}, kv)
    expect((await checkPendingOrder(deps)).kind).toBe('none')
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)
  })
})

describe('A04: saved intents expire after 180 days', () => {
  it('ignores and clears an older one on a cold read, and still looks up a younger one', async () => {
    expect(PENDING_MAX_AGE_S).toBe(180 * 86_400)
    const kv = memoryKv()
    const old = setup({}, kv)
    await old.store.save(rec({ created_ts: NOW - PENDING_MAX_AGE_S - 1 }))
    const fresh = setup({}, kv)
    expect((await checkPendingOrder(fresh.deps)).kind).toBe('none')
    expect(fresh.lookup).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)

    const kv2 = memoryKv()
    const young = setup({}, kv2)
    await young.store.save(rec({ created_ts: NOW - PENDING_MAX_AGE_S + 60 }))
    const b = setup({}, kv2)
    expect((await checkPendingOrder(b.deps)).kind).toBe('placed')
    expect(b.lookup).toHaveBeenCalledTimes(1)
  })

  it('is enforced on every read, WARM CACHE included (fake clock; no new store between reads)', async () => {
    let clock = NOW
    const kv = memoryKv()
    const { deps, store, lookup, send } = setup({}, kv, WALLET, () => clock)
    await store.save(rec({ created_ts: NOW }))
    expect((await store.load(WALLET))?.key).toBe('ord_saved0001') // warm now
    expect(store.peek(WALLET)?.key).toBe('ord_saved0001')
    clock = NOW + PENDING_MAX_AGE_S // exactly 180 days: still valid
    expect((await store.load(WALLET))?.key).toBe('ord_saved0001')
    clock = NOW + PENDING_MAX_AGE_S + 1 // one second past
    expect(store.peek(WALLET)).toBeNull() // the synchronous read the screen uses
    expect(await store.load(WALLET)).toBeNull()
    expect(kv.data.size).toBe(0) // and it is gone from secure storage
    expect((await checkPendingOrder(deps)).kind).toBe('none')
    expect(lookup).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('a flow on a warm expired record does not look it up, and does not block a new order', async () => {
    let clock = NOW
    // Only the store's clock moves; the flow's own clock stays inside the signal's trading window.
    const { deps, store, lookup, send } = setup({ nowSec: () => NOW }, memoryKv(), WALLET, () => clock)
    await store.save(rec({ created_ts: NOW }))
    await store.load(WALLET) // warm
    clock = NOW + PENDING_MAX_AGE_S + 1
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('placed') // not "blocked"
    expect(lookup).not.toHaveBeenCalled()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('a record that expires between the read and the lookup is dropped, not looked up', async () => {
    let clock = NOW
    const kv = memoryKv()
    const { deps, store, lookup } = setup({ valid: () => true }, kv, WALLET, () => clock)
    await store.save(rec({ created_ts: NOW }))
    const realLoad = store.load.bind(store)
    store.load = async (w: string) => {
      const r = await realLoad(w)
      clock = NOW + PENDING_MAX_AGE_S + 1
      return r
    }
    expect((await checkPendingOrder(deps)).kind).toBe('none')
    expect(lookup).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)
  })

  it('a record that belongs to another wallet is ignored and removed, never looked up', async () => {
    const kv = memoryKv()
    const a = setup({}, kv, WALLET)
    await a.store.save(rec()) // WALLET's record...
    kv.data.set(`tradefolio-paper-pending-v1-${OTHER}`, kv.data.get(`tradefolio-paper-pending-v1-${WALLET}`)!) // ...under OTHER's key
    const b = setup({}, kv, OTHER)
    expect((await checkPendingOrder(b.deps)).kind).toBe('none')
    expect(b.lookup).not.toHaveBeenCalled()
    expect(b.send).not.toHaveBeenCalled()
    expect(kv.data.has(`tradefolio-paper-pending-v1-${OTHER}`)).toBe(false)
    expect(kv.data.has(`tradefolio-paper-pending-v1-${WALLET}`)).toBe(true) // WALLET's own record is untouched
  })

  it('an expired record no longer blocks a new order', async () => {
    const kv = memoryKv()
    const a = setup({}, kv)
    await a.store.save(rec({ created_ts: NOW - PENDING_MAX_AGE_S - 10 }))
    const b = setup({}, kv)
    expect((await placeFromSignal(b.deps, 'sig1', 500)).kind).toBe('placed')
  })
})

describe('A04: reservation is atomic per wallet and clears are by key', () => {
  it('two overlapping placements cannot both see "no record": the second waits and is then blocked', async () => {
    const { deps, send } = setup()
    let release!: (e: unknown) => void
    send.mockImplementationOnce(() => new Promise((_res, rej) => (release = rej)))
    const first = placeFromSignal(deps, 'sig1', 500)
    const second = placeFromSignal(deps, 'sig1', 500)
    await new Promise((r) => setTimeout(r, 20))
    expect(send).toHaveBeenCalledTimes(1) // the second is waiting on the wallet's lock, not sending
    release(new ApiError(0, 'NETWORK', 'x'))
    expect((await first).kind).toBe('unknown')
    expect((await second).kind).toBe('blocked')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('a check waits for a placement in flight instead of racing it', async () => {
    const { deps, send } = setup()
    let release!: (o: Order) => void
    send.mockImplementationOnce(() => new Promise((res) => (release = res)))
    const placing = placeFromSignal(deps, 'sig1', 500)
    const checking = checkPendingOrder(deps)
    await new Promise((r) => setTimeout(r, 20))
    expect(send).toHaveBeenCalledTimes(1)
    release(order())
    await placing
    expect((await checking).kind).toBe('none')
  })

  it('clearIf removes the record only when the stored key is the one that was resolved', async () => {
    const { store, kv } = setup()
    await store.save(rec({ key: 'ord_second002' }))
    expect(await store.clearIf(WALLET, 'ord_first0001')).toBe(false)
    expect(kv.data.size).toBe(1)
    expect(await store.clearIf(WALLET, 'ord_second002')).toBe(true)
    expect(kv.data.size).toBe(0)
  })

  it('a flow does not clear a different record that was saved while its request was in flight', async () => {
    const { deps, send, store, kv } = setup()
    send.mockImplementationOnce(async () => {
      await store.save(rec({ key: 'ord_other0009' })) // another record replaced it meanwhile
      return order()
    })
    await placeFromSignal(deps, 'sig1', 500)
    expect(JSON.parse([...kv.data.values()][0]!).key).toBe('ord_other0009')
  })
})

describe('A06: eligibility is judged at the tap, from fresh data', () => {
  it('refuses a signal resolved on the server, an ended window, before the trigger, or gone', async () => {
    const resolved = setup({ fetchSignals: vi.fn(async () => [signal({ status: 'RESOLVED' })]) })
    const gone = setup({ fetchSignals: vi.fn(async () => []) })
    const early = setup({ nowSec: () => T0 - 1 })
    let now = NOW
    const late = setup({ nowSec: () => now })
    now = T0 + 24 * 3600
    for (const s of [resolved, gone, early, late]) {
      const r = await placeFromSignal(s.deps, 'sig1', 500)
      expect(r.kind).toBe('not_placed')
      expect(r.kind === 'not_placed' && r.error).toBeInstanceOf(OrderRefusal)
      expect(s.send).not.toHaveBeenCalled()
      expect(s.kv.data.size).toBe(0)
    }
  })

  it('refuses, unsent, when fresh data cannot be fetched or priced', async () => {
    const a = setup({ fetchSignals: vi.fn(async () => Promise.reject(new ApiError(0, 'NETWORK', 'x'))) })
    const b = setup({ fetchLastClose: vi.fn(async () => null) })
    const c = setup({ fetchLastClose: vi.fn(async () => 0) })
    for (const s of [a, b, c]) {
      expect((await placeFromSignal(s.deps, 'sig1', 500)).kind).toBe('not_placed')
      expect(s.send).not.toHaveBeenCalled()
      expect(s.kv.data.size).toBe(0)
    }
  })

  it('prices from the close fetched at the tap', async () => {
    const { deps, send } = setup({ fetchLastClose: vi.fn(async () => 200_000_000) })
    await placeFromSignal(deps, 'sig1', 500)
    expect(JSON.parse(send.mock.calls[0]![0])).toMatchObject({ sl_price: 198_000_000, tp_price: 203_000_000 })
  })
})

describe('A07: the wait is rechecked immediately before dispatch', () => {
  it('a wait that starts while the record is being read sends nothing and keeps nothing new', async () => {
    let wait = 0
    const kv = memoryKv()
    kv.hooks.onGet = () => void (wait = 42)
    const { deps, send } = setup({ cooldownSeconds: () => wait }, kv)
    expect(await placeFromSignal(deps, 'sig1', 500)).toEqual({ kind: 'cooling', seconds: 42 })
    expect(send).not.toHaveBeenCalled()
  })

  it('a wait that starts while the record is being saved keeps the saved intent and sends nothing; a later check only looks it up', async () => {
    let wait = 0
    const kv = memoryKv()
    kv.hooks.onSet = () => void (wait = 30)
    const { deps, send, lookup } = setup({ cooldownSeconds: () => wait }, kv)
    expect(await placeFromSignal(deps, 'sig1', 500)).toEqual({ kind: 'cooling', seconds: 30 })
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(1)
    wait = 0
    // The order was never POSTed. A miss is still not final proof (T-A5-11): the key stays, the user can stop tracking.
    lookup.mockRejectedValueOnce(new ApiError(404, 'ORDER_NOT_FOUND', 'x'))
    expect((await checkPendingOrder(deps)).kind).toBe('unknown')
    expect(kv.data.size).toBe(1)
    expect(lookup).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled() // a check never sends the order
  })

  it('a check during a wait sends nothing and keeps the record', async () => {
    const kv = memoryKv()
    const a = setup({}, kv)
    await a.store.save(rec())
    const waiting = setup({ cooldownSeconds: () => 42 }, kv)
    expect(await checkPendingOrder(waiting.deps)).toEqual({ kind: 'cooling', seconds: 42 })
    expect(waiting.send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(1)
  })
})

describe('A02: a flow stops, unsent, when the wallet or session changed at any await point', () => {
  // `valid()` turns false at the n-th check; nothing may be sent after that, and a saved intent stays with its wallet.
  it.each([1, 2, 3, 4, 5])('valid() fails at check %i: nothing is sent', async (failAt) => {
    let calls = 0
    const { deps, send, kv } = setup({ valid: () => ++calls < failAt })
    const r = await placeFromSignal(deps, 'sig1', 500)
    expect(['aborted', 'placed']).toContain(r.kind)
    if (r.kind === 'placed')
      expect(calls).toBeLessThan(failAt) // flow finished before the check that would fail
    else expect(send).not.toHaveBeenCalled()
    for (const k of kv.data.keys()) expect(k.endsWith(WALLET)).toBe(true) // only ever the original wallet's record
  })

  it('a change during the record read, during the save, or right before dispatch each aborts', async () => {
    for (const hook of ['onGet', 'onSet'] as const) {
      let changed = false
      const kv = memoryKv()
      kv.hooks[hook] = () => void (changed = true)
      const { deps, send } = setup({ valid: () => !changed }, kv)
      expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('aborted')
      expect(send).not.toHaveBeenCalled()
    }
  })

  it('a change during the prefetch aborts before anything is saved', async () => {
    let changed = false
    const { deps, send, kv } = setup({
      fetchSignals: vi.fn(async () => {
        changed = true
        return [signal()]
      }),
      valid: () => !changed,
    })
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('aborted')
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)
  })

  it('a check aborts the same way and keeps the record', async () => {
    let changed = false
    const kv = memoryKv()
    kv.hooks.onGet = () => void (changed = true)
    const a = setup({}, kv)
    await a.store.save(rec())
    const b = setup({ valid: () => !changed }, kv)
    expect((await checkPendingOrder(b.deps)).kind).toBe('aborted')
    expect(b.send).not.toHaveBeenCalled()
    expect(b.lookup).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(1)
  })

  it('a lookup that the API refuses because the session went stale is "aborted", and the record is kept', async () => {
    const { deps, lookup, kv, store } = setup()
    await store.save(rec())
    lookup.mockRejectedValueOnce(new ApiError(0, 'STALE_SESSION', 'x'))
    expect((await checkPendingOrder(deps)).kind).toBe('aborted')
    expect(kv.data.size).toBe(1)
  })

  it('a send that the API refuses because the session went stale is "aborted", and the record is kept', async () => {
    const { deps, send, kv } = setup()
    send.mockRejectedValueOnce(new ApiError(0, 'STALE_SESSION', 'x'))
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('aborted')
    expect(kv.data.size).toBe(1)
  })
})

describe('T-PD-16: an own-idea order takes the same path as a signal order, with setup_id null', () => {
  const spec = { horizon_bars: 48, market_id: 'ETH-USD-1H', sizeUsd: 500, sl_pct: 0.02, tp_pct: 0.03 }
  it('sends long 1×, setup_id null, levels from the latest close, with the given key; the record is saved first', async () => {
    const kv = memoryKv()
    const { deps, send } = setup({}, kv)
    let savedBeforeSend = false
    send.mockImplementationOnce(async () => ((savedBeforeSend = kv.data.size === 1), order()))
    const r = await placeOwnIdea(deps, spec, { expectCloseMicro: 100_000_100, key: 'ord_own000001' })
    expect(r.kind).toBe('placed')
    expect(savedBeforeSend).toBe(true)
    expect(deps.fetchLastClose).toHaveBeenCalledWith('ETH-USD-1H')
    expect(JSON.parse(send.mock.calls[0]![0])).toEqual({
      direction: 'LONG',
      horizon_bars: 48,
      leverage: 1,
      market_id: 'ETH-USD-1H',
      notional_micro_usd: 500_000_000,
      setup_id: null,
      side: 'long',
      sl_price: 98_000_098,
      tp_price: 103_000_103,
    })
    expect(send.mock.calls[0]![1]).toBe('ord_own000001')
    expect(deps.fetchSignals).not.toHaveBeenCalled()
  })
  it('a waiting order blocks it, as it blocks a signal order', async () => {
    const { deps, send, store } = setup()
    await store.save(rec())
    const r = await placeOwnIdea(deps, spec, {})
    expect(r.kind).toBe('blocked')
    expect(send).not.toHaveBeenCalled()
  })
  it('a close that moved since the screen showed it: refused before saving or sending', async () => {
    const kv = memoryKv()
    const { deps, send } = setup({}, kv)
    const r = await placeOwnIdea(deps, spec, { expectCloseMicro: 99_000_000 })
    expect(r.kind).toBe('not_placed')
    expect((r as { error: Error }).error).toBeInstanceOf(OrderRefusal)
    expect((r as { error: Error }).error.message).toBe(
      'A new hourly close came in since you looked, so the levels changed. No order was placed. Check the new levels.',
    )
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)
  })
  it('no usable close, a bad level or a bad time limit: refused, nothing saved or sent', async () => {
    for (const [over, s] of [
      [{ fetchLastClose: vi.fn(async () => null) }, spec],
      [{}, { ...spec, sl_pct: 0.0123456 }],
      [{}, { ...spec, horizon_bars: 721 }],
      [{}, { ...spec, market_id: 'DOGE-USD-1H' }],
    ] as const) {
      const kv = memoryKv()
      const { deps, send } = setup(over, kv)
      const r = await placeOwnIdea(deps, s, {})
      expect(r.kind).toBe('not_placed')
      expect(send).not.toHaveBeenCalled()
      expect(kv.data.size).toBe(0)
    }
  })
  it('a lost answer keeps the record, like a signal order', async () => {
    const kv = memoryKv()
    const { deps, send } = setup({}, kv)
    send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    const r = await placeOwnIdea(deps, spec, {})
    expect(r.kind).toBe('unknown')
    expect(kv.data.size).toBe(1)
    expect(JSON.parse([...kv.data.values()][0]!).intent).toBe('ETH-USD-1H · Long 1× · Own idea')
  })
})

describe('T-PD-28: long or short with leverage', () => {
  const spec = { horizon_bars: 24, market_id: 'ETH-USD-1H', sizeUsd: 200, sl_pct: 0.02, tp_pct: 0.03 }
  it('a short 5×: mirrored levels, SHORT with side and leverage; the margin is the amount sent', async () => {
    const { deps, send } = setup()
    const r = await placeOwnIdea(deps, { ...spec, leverage: 5, side: 'short' }, { expectCloseMicro: 100_000_100 })
    expect(r.kind).toBe('placed')
    expect(JSON.parse(send.mock.calls[0]![0])).toEqual({
      direction: 'SHORT',
      horizon_bars: 24,
      leverage: 5,
      market_id: 'ETH-USD-1H',
      notional_micro_usd: 200_000_000,
      setup_id: null,
      side: 'short',
      sl_price: 102_000_102,
      tp_price: 97_000_097,
    })
  })
  it('a stop at or past liquidation is refused before saving or sending', async () => {
    const kv = memoryKv()
    const { deps, send } = setup({}, kv)
    const r = await placeOwnIdea(deps, { ...spec, leverage: 50 }, {})
    expect(r.kind).toBe('not_placed')
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)
  })
  it('leverage outside 1–125 is refused', async () => {
    const { deps, send } = setup()
    expect((await placeOwnIdea(deps, { ...spec, leverage: 126 }, {})).kind).toBe('not_placed')
    expect(send).not.toHaveBeenCalled()
  })
  it('a signal order at 3× stays long and sends its leverage', async () => {
    const { deps, send } = setup()
    const r = await placeFromSignal(deps, 'sig1', 500, { leverage: 3 })
    expect(r.kind).toBe('placed')
    expect(JSON.parse(send.mock.calls[0]![0])).toMatchObject({ direction: 'LONG', leverage: 3, side: 'long' })
  })
})

describe('T-PD-30 (QAS finding 2): the plan limit travels with the order', () => {
  it('max_loss_micro_usd is the plan limit the check used; absent without a check', async () => {
    const { deps, send } = setup()
    await placeOwnIdea(
      deps,
      { horizon_bars: 24, leverage: 10, market_id: 'ETH-USD-1H', sizeUsd: 100, sl_pct: 0.01, tp_pct: 0.03 },
      { expectCloseMicro: 100_000_100, maxLossUsd: 10 },
    )
    expect(JSON.parse(send.mock.calls[0]![0]).max_loss_micro_usd).toBe(10_000_000)
    const b = setup()
    await placeFromSignal(b.deps, 'sig1', 500, {})
    expect(JSON.parse(b.send.mock.calls[0]![0])).not.toHaveProperty('max_loss_micro_usd')
  })
})
