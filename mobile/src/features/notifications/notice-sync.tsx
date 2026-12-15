// T-PD-26: turns state the app has already fetched into notifications. It reads the react-query cache (it never starts
// a fetch of its own), the plan on this phone and a held restart receipt. Mounted once, in the tab layout. Renders nothing.

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'

import { useActiveSession } from '@/features/auth/active-session'
import { capitalFlow, pendingTxStore } from '@/features/capital/use-capital'
import type { Portfolio } from '@/features/data/api'
import { tradesToday } from '@/features/discipline/check'
import { deviceTz, localDayStart } from '@/features/discipline/plan'
import { currentPlan, useDiscipline } from '@/features/discipline/store'
import { PAPER_KEY } from '@/features/paper/use-paper'
import type { SubscriptionState } from '@/features/subscription/subscription-api'
import { SUBSCRIPTION_KEY, useNowSec } from '@/features/subscription/use-subscription'

import { deriveEvents, type DeriveInput } from './events'
import { noticeStore } from './store'

/** Cached data for a key, kept current without starting a fetch. */
function useCached<T>(key: readonly unknown[]): T | undefined {
  const qc = useQueryClient()
  return useSyncExternalStore(
    (cb) => qc.getQueryCache().subscribe(cb),
    () => qc.getQueryData<T>(key),
    () => qc.getQueryData<T>(key),
  )
}

/** A refused restart on this phone that may have moved 5 USDC (T-PD-17 c): its receipt is held. */
function heldRestart(wallet: string | null): DeriveInput['heldRestart'] {
  if (!wallet) return null
  const p = pendingTxStore.load('capital', wallet)
  if (p === null || p === 'unreadable' || p.stage !== 'refused' || !p.capital) return null
  const paid = p.capital.restartFee === undefined ? p.capital.endsJourney !== null : p.capital.restartFee !== null
  return paid ? { signature: p.signature, ts: Math.floor(p.createdAtMs / 1000) } : null
}

export function NoticeSync() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  const nowSec = useNowSec()
  const portfolio = useCached<Portfolio>([...PAPER_KEY, wallet ?? 'none'])
  const access = useCached<SubscriptionState>([...SUBSCRIPTION_KEY, wallet ?? 'none'])
  const discipline = useDiscipline()
  const flowStatus = useSyncExternalStore(capitalFlow.subscribe, () => capitalFlow.getState().status)

  useEffect(() => {
    noticeStore.open(wallet)
  }, [wallet])

  useEffect(() => {
    // Events appear only once the portfolio was fetched, so the first sync can store the history already there as read.
    if (!wallet || !portfolio) return
    const plan = discipline.status === 'ready' && discipline.wallet === wallet ? currentPlan(discipline)?.plan ?? null : null
    const tz = deviceTz()
    noticeStore.sync(
      wallet,
      deriveEvents({
        access: access ? { active: access.active, until: access.until } : null,
        heldRestart: heldRestart(wallet),
        nowSec,
        orders: portfolio.orders,
        plan: plan ? { maxLossPerTradeUsd: plan.maxLossPerTradeUsd, maxTradesPerDay: plan.maxTradesPerDay } : null,
        today: {
          count: tradesToday(nowSec, tz, { orders: portfolio.orders, unconfirmedSendTimes: [] }),
          dayStart: localDayStart(nowSec, tz),
        },
      }),
    )
  }, [wallet, portfolio, access, discipline, nowSec, flowStatus])

  return null
}
