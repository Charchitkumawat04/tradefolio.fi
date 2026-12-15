import { describe, expect, it } from 'vitest'

import { countToday, dayWindow, EMPTY_LEDGER, recordServerOrders } from './daily-count'
import { limitsForToday, localDayStart } from './plan'
import { createDisciplineCore, memoryKv } from './store-core'
import { sampleEntry, samplePlan } from './store-fixtures'

const W = 'WalletAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa1'
const IST = 330
const NY = -300
// 15 Jan 2027 10:00 in India.
const MORNING = localDayStart(1_800_000_000, IST) + 10 * 3600
const order = (id: string, ts: number, status = 'OPEN', entry_ts: number | null = ts + 60) => ({
  created_ts: ts,
  entry_ts,
  id,
  status,
})

describe('A4: today’s count is by wallet and distinct order id, across journeys', () => {
  const w = dayWindow(null, MORNING, IST)

  it('is the union of the server’s list and this phone’s record, each order once', () => {
    const ledger = recordServerOrders(EMPTY_LEDGER, [order('o1', MORNING - 60)], MORNING)
    const diary = [
      sampleEntry({ createdTs: MORNING - 60, id: 'd1', orderId: 'o1', wallet: W }),
      sampleEntry({ createdTs: MORNING - 30, id: 'd2', orderId: 'o2', orderStatus: 'PENDING', wallet: W }),
    ]
    expect(countToday(w, ledger, diary, W)).toEqual({ count: 2, trusted: true })
  })

  it('keeps orders of the previous journey that the server no longer lists, and a filled one cancelled at the change', () => {
    let ledger = recordServerOrders(EMPTY_LEDGER, [order('o1', MORNING - 600), order('o2', MORNING - 500, 'PENDING', null)], MORNING - 400)
    // Kill switch: the new journey's list is empty, and the server cancelled what was open.
    ledger = recordServerOrders(ledger, [], MORNING)
    expect(countToday(w, ledger, [], W).count).toBe(2)
    ledger = recordServerOrders(ledger, [order('o1', MORNING - 600, 'CANCELLED'), order('o2', MORNING - 500, 'CANCELLED', null)], MORNING)
    expect(countToday(w, ledger, [], W).count).toBe(1) // o1 had filled; o2 was cancelled before it filled
  })

  it('a filled order once seen stays filled even if a later answer omits its entry time', () => {
    let ledger = recordServerOrders(EMPTY_LEDGER, [order('o1', MORNING - 60)], MORNING)
    ledger = recordServerOrders(ledger, [{ created_ts: MORNING - 60, id: 'o1', status: 'CANCELLED' }], MORNING)
    expect(countToday(w, ledger, [], W).count).toBe(1)
  })

  it('a send in flight or with a lost answer holds a slot', () => {
    const ledger = recordServerOrders(EMPTY_LEDGER, [], MORNING)
    const diary = [
      sampleEntry({ createdTs: MORNING, id: 'd1', key: 'ord_a', state: 'sending', wallet: W }),
      sampleEntry({ createdTs: MORNING, id: 'd2', key: 'ord_b', state: 'unknown', wallet: W }),
      sampleEntry({ createdTs: MORNING, id: 'd3', state: 'not_placed', wallet: W }),
    ]
    expect(countToday(w, ledger, diary, W).count).toBe(2)
  })

  it('another wallet’s entries are never counted', () => {
    const ledger = recordServerOrders(EMPTY_LEDGER, [], MORNING)
    expect(countToday(w, ledger, [sampleEntry({ createdTs: MORNING, orderId: 'x', wallet: 'Other' })], W).count).toBe(0)
  })

  it('cannot be trusted without a server read today', () => {
    expect(countToday(w, EMPTY_LEDGER, [], W).trusted).toBe(false)
    const yesterday = recordServerOrders(EMPTY_LEDGER, [], w.start - 10)
    expect(countToday(w, yesterday, [], W).trusted).toBe(false)
    expect(countToday(w, recordServerOrders(EMPTY_LEDGER, [], w.start + 10), [], W).trusted).toBe(true)
  })
})

describe('A4: the ledger and today’s window are kept per wallet across a restart', () => {
  it('survives reopening, ignores an older answer, and is not shared with another wallet', () => {
    const kv = memoryKv()
    let c = createDisciplineCore(kv, null)
    c.open(W)
    c.recordOrders([order('o1', MORNING - 60)], MORNING)
    c.recordOrders([], MORNING - 300) // an answer from before: ignored
    const day = c.rollDay(MORNING, IST)
    c = createDisciplineCore(kv, null) // restart
    c.open(W)
    expect(c.state().ledger.rows.map((r) => r.id)).toEqual(['o1'])
    expect(c.state().day).toEqual(day)
    expect(c.rollDay(MORNING + 60, NY)).toEqual(day)
    c.open('Other')
    expect(c.state().ledger.rows).toEqual([])
  })
})

describe('A4: a time zone or daylight-saving change never lowers today’s count or loosens a limit early', () => {
  it('today’s window does not move when the zone changes during the day', () => {
    const w = dayWindow(null, MORNING, IST)
    const ledger = recordServerOrders(EMPTY_LEDGER, [order('o1', MORNING - 3600)], MORNING)
    const after = dayWindow(w, MORNING + 60, NY) // flew to New York; there it is still "yesterday"
    expect(after).toEqual(w)
    expect(countToday(after, ledger, [], W).count).toBe(1)
  })

  it('a day is never shorter than 24 hours, whatever the zone does at its end', () => {
    const w = dayWindow(null, MORNING, NY)
    for (const tz of [NY, NY + 60, IST, 14 * 60, -12 * 60]) {
      const next = dayWindow(w, w.end + 1, tz)
      expect(next.start).toBe(w.end)
      expect(next.end - next.start).toBeGreaterThanOrEqual(86_400)
      expect(next.end).toBeGreaterThan(w.end + 1)
    }
  })

  it('a clock set back does not start a new day', () => {
    const w = dayWindow(null, MORNING, IST)
    expect(dayWindow(w, w.start - 3 * 86_400, IST)).toEqual(w)
  })

  it('after days away, the day is the local day again', () => {
    const w = dayWindow(null, MORNING, IST)
    const later = MORNING + 5 * 86_400
    expect(dayWindow(w, later, IST)).toEqual({ end: localDayStart(later, IST) + 86_400, start: localDayStart(later, IST) })
  })

  it('a looser limit saved today starts at the end of the day’s window, not at an earlier midnight elsewhere', () => {
    const w = dayWindow(null, MORNING, IST)
    const versions = [
      { plan: samplePlan({ maxTradesPerDay: 3 }), savedAt: w.start - 86_400, version: 1 },
      { plan: samplePlan({ maxTradesPerDay: 9 }), savedAt: MORNING + 4 * 3600, version: 2 }, // 14:00 in India
    ]
    const now = MORNING + 6 * 3600 // 16:00 in India, already the next day at GMT+14
    const later = dayWindow(w, now, 14 * 60)
    expect(later).toEqual(w)
    expect(limitsForToday(versions, now, 14 * 60)?.maxTradesPerDay).toBe(9) // the zone's own midnight: too early
    expect(limitsForToday(versions, now, 14 * 60, later.start)?.maxTradesPerDay).toBe(3)
  })
})
