import { useEffect, useState } from 'react'

import { lookupOrderByKey, usePortfolio } from '@/features/paper/use-paper'

import { countToday, dayWindow } from './daily-count'
import { forJourney, keysToReconcile } from './diary'
import { deviceTz, limitsForToday } from './plan'
import { useJourney } from './seams'
import { currentPlan, reconcileReceipt, recordOrders, rollDay, syncDiary, useDiscipline } from './store'

/** Receipt keys already looked up in this app run (T-PD-08 A6). */
const looked = new Set<string>()

/** Unix seconds, refreshed every `ms` (the check rows recompute once a minute, (c).3). */
export function useNowSec(ms = 60_000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/**
 * Everything the Diary tab and the order card read: the plan in force, today's limits and trade count, and the
 * current journey's entries. Keeps the diary and today's count (T-PD-08 A4) in step with the portfolio's orders.
 */
export function useDisciplineNow() {
  const d = useDiscipline()
  const portfolio = usePortfolio()
  const journey = useJourney()
  const now = useNowSec()
  const tz = deviceTz()

  const orders = portfolio.data?.orders
  const fetchedSec = Math.floor(portfolio.dataUpdatedAt / 1000)
  const ready = d.status === 'ready'
  useEffect(() => {
    if (orders && ready) {
      recordOrders(orders, fetchedSec)
      syncDiary(orders)
    }
  }, [orders, fetchedSec, ready])

  // T-PD-08 A6: after a restart, sends still waiting for their answer are looked up by their exact key (a GET, never a
  // POST), once per key per app run. Not found stays "unknown": a missing receipt is not proof nothing was placed.
  const waiting = ready ? keysToReconcile(d.diary, d.wallet ?? '').join(',') : ''
  useEffect(() => {
    for (const key of waiting ? waiting.split(',') : []) {
      if (looked.has(key)) continue
      looked.add(key)
      lookupOrderByKey(key).then(
        (o) => reconcileReceipt(key, o),
        () => looked.delete(key),
      )
    }
  }, [waiting])

  // Today's window: computed here, kept by the store when a new day starts (never moved by a zone change).
  const day = dayWindow(d.day, now, tz)
  useEffect(() => {
    if (ready) rollDay(now, tz)
  }, [now, tz, ready])

  const plan = currentPlan(d)
  const limits = limitsForToday(d.versions, now, tz, day.start)
  const count = countToday(day, d.ledger, d.diary, d.wallet ?? '')
  return {
    /** Today's count can be used for the daily limit only when a server list was read today (A4). */
    countTrusted: count.trusted,
    day,
    diary: forJourney(d.diary, journey),
    journey,
    limits,
    now,
    plan,
    planOffered: d.planOffered,
    readFailed: d.readFailed,
    /** loading, ready or unreadable (T-PD-08 A2): only 'ready' may be read as "no plan" or "no entries". */
    status: d.status,
    summariesSeen: d.summariesSeen,
    tradesToday: count.count,
    tz,
    wallet: d.wallet,
  }
}
