import { describe, expect, it } from 'vitest'

import type { Order } from '@/features/data/api'

import {
  type AppNotice,
  bellLabel,
  deriveEvents,
  type DeriveInput,
  MAX_NOTICES,
  markAllRead,
  mergeNotices,
  type NoticeEvent,
  noticeTime,
  orderEvents,
  parseNotices,
  unreadCount,
} from './events'
import { createNoticeStore } from './store-core'

const NOW = Date.UTC(2026, 11, 15, 14, 5) / 1000
const H = 3600

function order(over: Partial<Order> & Record<string, unknown> = {}): Order {
  return {
    created_ts: NOW - 10 * H,
    direction: 'LONG',
    fees_micro_usd: 0,
    horizon_bars: 24,
    id: 'o1',
    market_id: 'SOL-USD',
    notional_micro_usd: 500_000_000,
    sl_price: 90_000_000,
    status: 'PENDING',
    tp_price: 110_000_000,
    ...over,
  } as Order
}

const input = (over: Partial<DeriveInput> = {}): DeriveInput => ({
  access: null,
  heldRestart: null,
  nowSec: NOW,
  orders: [],
  plan: null,
  today: null,
  ...over,
})

const kinds = (e: NoticeEvent[]) => e.map((x) => x.kind)

describe('events from fetched state', () => {
  it('paper order filled, then how it closed: stop, target, time limit, liquidated; or cancelled', () => {
    const filled = { entry_price: 100_000_000, entry_ts: NOW - 9 * H }
    const e = deriveEvents(
      input({
        orders: [
          order({ id: 'a', status: 'OPEN', ...filled }),
          order({ id: 'b', status: 'CLOSED', exit_reason: 'SL', exit_ts: NOW - H, pnl_micro_usd: -5_000_000, ...filled }),
          order({ id: 'c', status: 'CLOSED', exit_reason: 'TP', exit_ts: NOW - H, pnl_micro_usd: 9_000_000, ...filled }),
          order({ id: 'd', status: 'CLOSED', exit_reason: 'TIMEOUT', exit_ts: NOW - H, pnl_micro_usd: 1, ...filled }),
          order({ id: 'e', status: 'CLOSED', exit_reason: 'liquidated' as never, exit_ts: NOW - H, pnl_micro_usd: -1, ...filled }),
          order({ id: 'f', status: 'CANCELLED' }),
          order({ id: 'g', status: 'PENDING' }),
        ],
      }),
    )
    expect(e.map((x) => x.id)).toEqual([
      'filled:a',
      'filled:b',
      'stop:b',
      'filled:c',
      'target:c',
      'filled:d',
      'time-limit:d',
      'filled:e',
      'liquidated:e',
      'cancelled:f',
    ])
    expect(e.find((x) => x.id === 'stop:b')!.line).toContain('Paper result −$5.00')
    expect(e.find((x) => x.id === 'filled:a')!.route).toBe('/play/trade/a')
  })

  it('a manual close is not one of the listed events', () => {
    const e = deriveEvents(input({ orders: [order({ entry_ts: NOW - H, exit_reason: 'MANUAL', status: 'CLOSED' })] }))
    expect(kinds(e)).toEqual(['filled'])
  })

  it('daily trade limit reached, once per day', () => {
    const plan = { maxLossPerTradeUsd: null, maxTradesPerDay: 3 }
    expect(kinds(deriveEvents(input({ plan, today: { count: 2, dayStart: 100 } })))).toEqual([])
    const e = deriveEvents(input({ plan, today: { count: 3, dayStart: 100 } }))
    expect(e).toMatchObject([{ id: 'trade-limit:100', kind: 'trade-limit', route: '/diary/plan' }])
  })

  it('loss limit reached: a closed paper trade lost at least the plan limit per trade', () => {
    const plan = { maxLossPerTradeUsd: 20, maxTradesPerDay: null }
    const e = deriveEvents(
      input({
        orders: [
          order({ id: 'x', pnl_micro_usd: -20_000_000, status: 'CLOSED' }),
          order({ id: 'y', pnl_micro_usd: -19_999_999, status: 'CLOSED' }),
        ],
        plan,
      }),
    )
    expect(e.filter((x) => x.kind === 'loss-limit').map((x) => x.id)).toEqual(['loss-limit:x'])
  })

  it('plan access expires in 3 days, and expired', () => {
    expect(kinds(deriveEvents(input({ access: { active: true, until: NOW + 4 * 86_400 } })))).toEqual([])
    expect(deriveEvents(input({ access: { active: true, until: NOW + 3 * 86_400 } }))).toMatchObject([
      { id: `access-expiring:${NOW + 3 * 86_400}`, route: '/profile/plan-access' },
    ])
    expect(deriveEvents(input({ access: { active: false, until: NOW - 60 } }))).toMatchObject([
      { id: `access-expired:${NOW - 60}`, ts: NOW - 60 },
    ])
    expect(kinds(deriveEvents(input({ access: { active: true, until: null } })))).toEqual([])
  })

  it('restart receipt held, keyed by its signature; no refund promise', () => {
    const e = deriveEvents(input({ heldRestart: { signature: 'SIG', ts: NOW - 60 } }))
    expect(e).toMatchObject([{ id: 'restart-held:SIG', kind: 'restart-held', route: '/play/journey-commit' }])
    expect(e[0]!.line).toContain('Do not pay again')
    expect(e[0]!.line).not.toMatch(/refund/i)
  })

  it('the same state gives the same ids every time', () => {
    const i = input({ orders: [order({ entry_ts: NOW - H, status: 'OPEN' })] })
    expect(deriveEvents(i).map((x) => x.id)).toEqual(deriveEvents({ ...i, nowSec: NOW + 999 }).map((x) => x.id))
  })
})

describe('de-duplication and the list', () => {
  const ev = (id: string, ts: number): NoticeEvent => ({ id, kind: 'filled', line: 'l', route: '/play', title: 't', ts })

  it('one entry per event id; a known id keeps its first entry and read state', () => {
    const first = mergeNotices([], [ev('a', 1), ev('b', 2), ev('a', 3)])
    expect(first.map((n) => [n.id, n.ts, n.read])).toEqual([
      ['b', 2, false],
      ['a', 1, false],
    ])
    const read = markAllRead(first)
    const again = mergeNotices(read, [ev('a', 50), ev('c', 3)])
    expect(again.map((n) => [n.id, n.read])).toEqual([
      ['c', false],
      ['b', true],
      ['a', true],
    ])
    expect(unreadCount(again)).toBe(1)
  })

  it('keeps at most 100, newest first', () => {
    const list = mergeNotices([], Array.from({ length: 130 }, (_, i) => ev(`e${i}`, i)))
    expect(list).toHaveLength(MAX_NOTICES)
    expect(list[0]!.id).toBe('e129')
    expect(list[99]!.id).toBe('e30')
  })

  it('the bell label and time', () => {
    expect(bellLabel(3)).toBe('Notifications, 3 unread')
    expect(noticeTime(NOW)).toBe('15 Dec 14:05 UTC')
  })

  it('a stored list drops unreadable entries, never guesses', () => {
    const good: AppNotice = { id: 'a', kind: 'stop', line: 'l', read: false, route: '/play', title: 't', ts: 1 }
    expect(parseNotices(JSON.stringify([good, { ...good, kind: 'nope' }, { ...good, route: 'http://x' }]))).toEqual([good])
    expect(parseNotices('{bad')).toEqual([])
    expect(parseNotices(undefined)).toBeNull()
  })
})

describe('the persisted store', () => {
  function kv() {
    const m = new Map<string, string>()
    return { getString: (k: string) => m.get(k), m, set: (k: string, v: string) => void m.set(k, v) }
  }
  const ev = (id: string, ts: number): NoticeEvent => ({ id, kind: 'filled', line: 'l', route: '/play', title: 't', ts })

  it('the first sync of a wallet stores its history as read; later events are unread; survives a relaunch', () => {
    const k = kv()
    const s = createNoticeStore(k)
    s.sync('W', [ev('old', 1)])
    expect(s.unread()).toBe(0)
    s.sync('W', [ev('old', 1), ev('new', 2)])
    expect(s.unread()).toBe(1)
    const relaunched = createNoticeStore(k)
    relaunched.open('W')
    expect(relaunched.list().map((n) => n.id)).toEqual(['new', 'old'])
    expect(relaunched.unread()).toBe(1)
    relaunched.markRead('new')
    expect(relaunched.unread()).toBe(0)
  })

  it('each wallet has its own list', () => {
    const s = createNoticeStore(kv())
    s.sync('A', [])
    s.sync('A', [ev('a', 1)])
    s.sync('B', [])
    expect(s.list()).toEqual([])
    s.open('A')
    expect(s.list().map((n) => n.id)).toEqual(['a'])
  })

  it('mark all read, and listeners hear each change', () => {
    const s = createNoticeStore(kv())
    let heard = 0
    s.subscribe(() => (heard += 1))
    s.sync('W', [])
    s.sync('W', [ev('x', 1), ev('y', 2)])
    expect(s.unread()).toBe(2)
    s.markAllRead()
    expect(s.unread()).toBe(0)
    expect(heard).toBeGreaterThanOrEqual(3)
  })
})

describe('T-PD-30 (QAS findings 3 and 4): a liquidated 125× short', () => {
  it('names its leverage and the liquidation price it settled at', () => {
    const [, closed] = orderEvents(
      order({
        direction: 'SHORT',
        entry_ts: NOW - 2 * H,
        exit_price: 100_648_800,
        exit_reason: 'LIQUIDATED',
        exit_ts: NOW - H,
        id: 'z',
        leverage: 125,
        pnl_micro_usd: -100_000_000,
        side: 'short',
        status: 'CLOSED',
      } as never),
    )
    expect(closed!.title).toBe('Paper position liquidated')
    expect(closed!.line).toBe('Short 125× SOL: closed at its liquidation price, $100.65. Paper result −$100.00.')
  })
})
