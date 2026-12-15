import { useEffect, useState } from 'react'

import { usePortfolio } from '@/features/paper/use-paper'

import { tradesToday } from './check'
import { type DiaryEntry, forJourney } from './diary'
import { deviceTz, limitsForToday } from './plan'
import { useJourney } from './seams'
import { currentPlan, syncDiary, useDiscipline } from './store'

/** Unix seconds, refreshed every `ms` (the check rows recompute once a minute, (c).3). */
export function useNowSec(ms = 60_000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Sends this phone made that may have created an order: placed or unconfirmed, not cancelled before it filled. */
function sendTimes(entries: DiaryEntry[]): number[] {
  return entries
    .filter((e) => (e.state === 'placed' || e.state === 'unknown') && e.orderStatus !== 'CANCELLED')
    .map((e) => e.createdTs)
}

/**
 * Everything the Diary tab and the order card read: the plan in force, today's limits and trade count, and the
 * current journey's entries. Keeps the diary in step with the portfolio's orders while it is loaded.
 */
export function useDisciplineNow() {
  const d = useDiscipline()
  const portfolio = usePortfolio()
  const journey = useJourney()
  const now = useNowSec()
  const tz = deviceTz()

  const orders = portfolio.data?.orders
  useEffect(() => {
    if (orders) syncDiary(orders)
  }, [orders])

  const plan = currentPlan(d)
  const limits = limitsForToday(d.versions, now, tz)
  const count = tradesToday(now, tz, {
    diarySendTimes: sendTimes(d.diary),
    orders: orders ?? null,
    unconfirmedSendTimes: d.diary.filter((e) => e.state === 'unknown').map((e) => e.createdTs),
  })
  return {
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
    tradesToday: count,
    tz,
  }
}
