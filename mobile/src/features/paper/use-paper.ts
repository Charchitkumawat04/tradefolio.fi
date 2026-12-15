import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useReducer, useSyncExternalStore } from 'react'

import { useActiveSession } from '@/features/auth/active-session'
import { secureKv } from '@/features/auth/secure-kv'
import { sessionStore } from '@/features/auth/session-store'
import { api, ApiError, type Order, type Portfolio } from '@/features/data/api'
import { reconcileReceipt } from '@/features/discipline/store'

import { createCooldown } from './cooldown'
import {
  checkPendingOrder,
  placeFromSignal,
  placeOwnIdea,
  stopTracking,
  type FlowResult,
  type OrderFlowDeps,
  type OwnIdeaOptions,
  type PlaceOptions,
  type StopTrackingResult,
} from './order-flow'
import type { OwnIdeaSpec } from './own-idea'
import { newIdempotencyKey } from './paper-format'
import { captureSession, isCurrent, paperCall, type PaperSession } from './paper-ops'
import { createPendingStore, type PendingOrder } from './pending-order'

export const PAPER_KEY = ['paper', 'portfolio'] as const

/** The saved, unconfirmed order (secure storage) and the server-requested waits, per wallet. */
export const pendingStore = createPendingStore(secureKv)
export const cooldown = createCooldown()

// Every operation below captures {wallet, token, generation} when it starts and sends with THAT token (review A02).
const env = { cooldown, store: sessionStore }

/** Seconds left of the wait for this wallet; re-renders every second while one runs. */
export function useCooldownSeconds(wallet: string | null | undefined): number {
  const [, rerender] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const off = cooldown.subscribe(rerender)
    return () => void off()
  }, [])
  const remaining = wallet ? cooldown.remainingSeconds(wallet) : 0
  const running = remaining > 0
  useEffect(() => {
    if (!running) return
    const id = setInterval(rerender, 1000)
    return () => clearInterval(id)
  }, [running])
  return remaining
}

/** The signed-in wallet's virtual portfolio. Disabled (no request) with no session for the connected wallet, and during a wait. */
export function usePortfolio() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  const token = session?.token ?? null
  const waiting = useCooldownSeconds(wallet)
  return useQuery({
    enabled: !!session && waiting === 0,
    // The key holds the wallet, and the request uses that wallet's own token from the same render, never "whoever is
    // signed in when the request runs" (A02). If the session changed in between, the request is not sent.
    queryFn: () => {
      if (!wallet || !token) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in with your wallet first.')
      const s: PaperSession = { generation: sessionStore.generation(), token, wallet }
      return paperCall(env, s, (t, guard) => api.portfolio(t, guard))
    },
    queryKey: [...PAPER_KEY, wallet ?? 'none'],
    // Orders advance when the wallet makes a request; a minute keeps the screen current without hammering the API, and
    // never polls inside a wait the server asked for.
    refetchInterval: () => Math.max(60_000, (wallet ? cooldown.remainingSeconds(wallet) : 0) * 1000 + 1000),
    // No automatic retry for a refusal (4xx) or for any answer that carries a wait (429/503 with Retry-After).
    retry: (count, error) =>
      !(
        error instanceof ApiError &&
        ((error.status >= 400 && error.status < 500) ||
          error.retryAfterSeconds !== null ||
          error.code === 'STALE_SESSION')
      ) && count < 1,
    staleTime: 20_000,
  })
}

/** The saved order awaiting confirmation for `wallet` (null = none, undefined = still reading storage). */
export function usePendingOrder(wallet: string | null | undefined): PendingOrder | null | undefined {
  const value = useSyncExternalStore(pendingStore.subscribe, () => (wallet ? pendingStore.peek(wallet) : null))
  useEffect(() => {
    if (wallet) void pendingStore.load(wallet).catch(() => undefined)
  }, [wallet])
  return value
}

/** True when this wallet's saved order could not be read from secure storage. New orders stay paused until it can be. */
export function usePendingReadFailed(wallet: string | null | undefined): boolean {
  return useSyncExternalStore(pendingStore.subscribe, () => (wallet ? pendingStore.readFailed(wallet) : false))
}

/** Reads the saved order again after a failed read. */
export function retryPendingRead(wallet: string) {
  void pendingStore.load(wallet).catch(() => undefined)
}

function flowDeps(s: PaperSession): OrderFlowDeps {
  return {
    cooldownSeconds: () => cooldown.remainingSeconds(s.wallet),
    fetchLastClose: async (marketId) => (await api.candles(marketId, 5)).candles.at(-1)?.c ?? null,
    fetchSignals: async () => (await api.signals({ limit: 200 })).signals,
    lookup: (key) => paperCall(env, s, (token, guard) => api.lookupOrder(token, key, guard)),
    newKey: newIdempotencyKey,
    nowSec: () => Math.floor(Date.now() / 1000),
    send: (bodyJson, key) => paperCall(env, s, (token, guard) => api.createOrder(token, bodyJson, key, guard)),
    store: pendingStore,
    valid: () => isCurrent(sessionStore, s),
    wallet: s.wallet,
  }
}

export function usePlaceOrder() {
  const qc = useQueryClient()
  return useMutation<FlowResult, unknown, { signalId: string; sizeUsd: number } & PlaceOptions>({
    mutationFn: ({ signalId, sizeUsd, ...opts }) =>
      placeFromSignal(flowDeps(captureSession(sessionStore)), signalId, sizeUsd, opts),
    onSettled: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

/** "Check order": a read-only lookup of the saved order's key; reports what the server says and never re-sends it. */
export function useCheckOrder() {
  const qc = useQueryClient()
  return useMutation<FlowResult, unknown, void>({
    mutationFn: () => checkPendingOrder(flowDeps(captureSession(sessionStore))),
    onSettled: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
    // T-PD-08 A6: the diary entry holding this exact key is settled by it (never by time or size).
    onSuccess: (r) => {
      if (r.kind === 'placed' && r.key) reconcileReceipt(r.key, r.order)
    },
  })
}

/** T-PD-08 A6: a read-only lookup of one receipt by its idempotency key (GET, never a POST). */
export function lookupOrderByKey(key: string): Promise<Order> {
  return paperCall(env, captureSession(sessionStore), (token, guard) => api.lookupOrder(token, key, guard))
}

/**
 * "Stop tracking": the user's explicit exit from an unconfirmed order. Local only (no network call): it clears this
 * wallet's saved record if its key is still `key`. The order may still exist on the server.
 */
export function useStopTracking() {
  return useMutation<StopTrackingResult, unknown, string>({
    mutationFn: (key) => stopTracking(flowDeps(captureSession(sessionStore)), key),
  })
}

/** Closes an open position or cancels a pending order (same endpoint). */
export function useClosePosition() {
  const qc = useQueryClient()
  return useMutation<Order, unknown, string>({
    mutationFn: (orderId) =>
      paperCall(env, captureSession(sessionStore), (token, guard) => api.closePosition(token, orderId, guard), {
        checkCooldown: true,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

export function useResetPaper() {
  const qc = useQueryClient()
  return useMutation<Portfolio, unknown, void>({
    mutationFn: () =>
      paperCall(env, captureSession(sessionStore), (token, guard) => api.resetPaper(token, guard), {
        checkCooldown: true,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

/** T-PD-16: a paper order from the user's own idea, through the same flow as a signal order (setup_id null). */
export function usePlaceOwnIdea() {
  const qc = useQueryClient()
  return useMutation<FlowResult, unknown, { spec: OwnIdeaSpec } & OwnIdeaOptions>({
    mutationFn: ({ spec, ...opts }) => placeOwnIdea(flowDeps(captureSession(sessionStore)), spec, opts),
    onSettled: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}
