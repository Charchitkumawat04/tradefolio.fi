import { describe, expect, it, vi } from 'vitest'

import { ApiError, type Order, type SignalRecord } from '@/features/data/api'
import type { SecureKv } from '@/features/auth/session-core'

import { checkPendingOrder, OrderRefusal, placeFromSignal, type OrderFlowDeps } from './order-flow'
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
  const deps: OrderFlowDeps = {
    cooldownSeconds: () => 0,
    fetchLastClose: vi.fn(async () => 100_000_100),
    fetchSignals: vi.fn(async () => [signal()]),
    newKey: () => `ord_key${++n}abcdefgh`,
    nowSec,
    send,
    store,
    valid: () => true,
    wallet,
    ...over,
  }
  return { deps, kv, send, store }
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

describe('A04: the first attempt and a check are judged differently', () => {
  const ambiguous: [string, () => unknown][] = [
    ['a network failure', () => new ApiError(0, 'NETWORK', 'x')],
    ['a 5xx', () => new ApiError(503, 'UNAVAILABLE', 'x')],
    ['CONFLICT', () => new ApiError(409, 'CONFLICT', 'x')],
    ['an unreadable 2xx', () => new ApiError(200, 'BAD_RESPONSE', 'x')],
  ]
  it.each(ambiguous)('first attempt, %s: unknown, pair kept, and a check replays it unchanged', async (_n, err) => {
    const { deps, kv, send } = setup()
    send.mockRejectedValueOnce(err())
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('unknown')
    expect(kv.data.size).toBe(1)
    send.mockResolvedValueOnce(order({ id: 'o1', status: 'OPEN' }))
    expect(await checkPendingOrder(deps)).toMatchObject({ kind: 'placed', order: { status: 'OPEN' } })
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
    expect(kv.data.size).toBe(0)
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
  it.each(inconclusive)(
    'a CHECK that gets %s keeps the saved pair and says the outcome is still unknown',
    async (_n, err) => {
      const { deps, kv, send, store } = setup()
      await store.save(rec())
      send.mockRejectedValueOnce(err())
      const r = await checkPendingOrder(deps)
      expect(r.kind).toBe('unknown')
      expect(kv.data.size).toBe(1)
      expect(send).toHaveBeenCalledWith('{"x":1}', 'ord_saved0001')
    },
  )

  const definite: [string, () => unknown][] = [
    ['400', () => new ApiError(400, 'BAD_REQUEST', 'x')],
    ['422 validation', () => new ApiError(422, 'INVALID_SL_TP', 'x')],
    ['422 cash', () => new ApiError(422, 'INSUFFICIENT_CASH', 'x')],
    ['409 DATA_STALE', () => new ApiError(409, 'DATA_STALE', 'x')],
    ['409 POSITION_ALREADY_OPEN', () => new ApiError(409, 'POSITION_ALREADY_OPEN', 'x')],
  ]
  it.each(definite)(
    'a CHECK that gets %s (about this key/body, after auth and throttle) ends the record',
    async (_n, err) => {
      const { deps, kv, send, store } = setup()
      await store.save(rec())
      send.mockRejectedValueOnce(err())
      expect((await checkPendingOrder(deps)).kind).toBe('not_placed')
      expect(kv.data.size).toBe(0)
    },
  )

  it('a check that returns an order ends the record', async () => {
    const { deps, kv, send, store } = setup()
    await store.save(rec())
    send.mockResolvedValueOnce(order({ status: 'CLOSED' }))
    expect(await checkPendingOrder(deps)).toMatchObject({ kind: 'placed', order: { status: 'CLOSED' } })
    expect(kv.data.size).toBe(0)
  })

  it('survives restart: a new store on the same storage finds it', async () => {
    const kv = memoryKv()
    const a = setup({}, kv)
    a.send.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'x'))
    await placeFromSignal(a.deps, 'sig1', 500)
    const b = setup({}, kv)
    expect((await checkPendingOrder(b.deps)).kind).toBe('placed')
    expect(b.send.mock.calls[0]).toEqual(a.send.mock.calls[0])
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
  it('ignores and clears an older one, and still replays a younger one', async () => {
    expect(PENDING_MAX_AGE_S).toBe(180 * 86_400)
    const kv = memoryKv()
    const old = setup({}, kv)
    await old.store.save(rec({ created_ts: NOW - PENDING_MAX_AGE_S - 1 }))
    const fresh = setup({}, kv)
    expect((await checkPendingOrder(fresh.deps)).kind).toBe('none')
    expect(fresh.send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(0)

    const kv2 = memoryKv()
    const young = setup({}, kv2)
    await young.store.save(rec({ created_ts: NOW - PENDING_MAX_AGE_S + 60 }))
    expect((await checkPendingOrder(setup({}, kv2).deps)).kind).toBe('placed')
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

  it('a wait that starts while the record is being saved keeps the saved intent and sends nothing; a later check sends it', async () => {
    let wait = 0
    const kv = memoryKv()
    kv.hooks.onSet = () => void (wait = 30)
    const { deps, send } = setup({ cooldownSeconds: () => wait }, kv)
    expect(await placeFromSignal(deps, 'sig1', 500)).toEqual({ kind: 'cooling', seconds: 30 })
    expect(send).not.toHaveBeenCalled()
    expect(kv.data.size).toBe(1)
    wait = 0
    expect((await checkPendingOrder(deps)).kind).toBe('placed')
    expect(send).toHaveBeenCalledTimes(1)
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
    expect(kv.data.size).toBe(1)
  })

  it('a send that the API refuses because the session went stale is "aborted", and the record is kept', async () => {
    const { deps, send, kv } = setup()
    send.mockRejectedValueOnce(new ApiError(0, 'STALE_SESSION', 'x'))
    expect((await placeFromSignal(deps, 'sig1', 500)).kind).toBe('aborted')
    expect(kv.data.size).toBe(1)
  })
})
