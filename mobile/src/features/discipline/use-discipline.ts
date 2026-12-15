import { useEffect, useState } from 'react'

import { usePortfolio } from '@/features/paper/use-paper'

import { countToday, dayWindow } from './daily-count'
import { forJourney } from './diary'
import { deviceTz, limitsForToday } from './plan'
import { useJourney } from './seams'
import { currentPlan, recordOrders, rollDay, syncDiary, useDiscipline } from './store'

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
