import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useReducer, useSyncExternalStore } from 'react'

import { useActiveSession } from '@/features/auth/active-session'
import { secureKv } from '@/features/auth/secure-kv'
import { sessionStore } from '@/features/auth/session-store'
import { api, ApiError, type Order, type Portfolio } from '@/features/data/api'

import { createCooldown } from './cooldown'
import { checkPendingOrder, placeFromSignal, type FlowResult, type OrderFlowDeps } from './order-flow'
import { newIdempotencyKey } from './paper-format'
import { createPendingStore, type PendingOrder } from './pending-order'

export const PAPER_KEY = ['paper', 'portfolio'] as const

/** The saved, unconfirmed order (secure storage) and the server-requested waits, per wallet. */
export const pendingStore = createPendingStore(secureKv)
export const cooldown = createCooldown()

function currentWallet(): string {
  const s = sessionStore.get()
  if (!s) throw new ApiError(401, 'UNAUTHORIZED', 'Sign in with your wallet first.')
  return s.address
}

/** Paper writes are off while the server's requested wait runs: refuse before sending, with the same plain text. */
function assertNotCooling(wallet: string) {
  const seconds = cooldown.remainingSeconds(wallet)
  if (seconds > 0) throw new ApiError(429, 'COOLDOWN', 'Waiting as the server asked.', seconds)
}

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
  const waiting = useCooldownSeconds(wallet)
  return useQuery({
    enabled: !!session && waiting === 0,
    queryFn: async () => {
      try {
        return await api.portfolio()
      } catch (e) {
        if (wallet) cooldown.note(wallet, e)
        throw e
      }
    },
    queryKey: [...PAPER_KEY, wallet ?? 'none'],
    // Orders advance when the wallet makes a request; a minute keeps the screen current without hammering the API, and
    // never polls inside a wait the server asked for.
    refetchInterval: () => Math.max(60_000, (wallet ? cooldown.remainingSeconds(wallet) : 0) * 1000 + 1000),
    // No automatic retry for a refusal (4xx) or for any answer that carries a wait (429/503 with Retry-After).
    retry: (count, error) =>
      !(
        error instanceof ApiError &&
        ((error.status >= 400 && error.status < 500) || error.retryAfterSeconds !== null)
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

function flowDeps(wallet: string): OrderFlowDeps {
  return {
    cooldownSeconds: () => cooldown.remainingSeconds(wallet),
    fetchLastClose: async (marketId) => (await api.candles(marketId, 5)).candles.at(-1)?.c ?? null,
    fetchSignals: async () => (await api.signals({ limit: 200 })).signals,
    newKey: newIdempotencyKey,
    nowSec: () => Math.floor(Date.now() / 1000),
    send: async (bodyJson, key) => {
      try {
        return await api.createOrder(bodyJson, key)
      } catch (e) {
        cooldown.note(wallet, e)
        throw e
      }
    },
    store: pendingStore,
    wallet,
  }
}

export function usePlaceOrder() {
  const qc = useQueryClient()
  return useMutation<FlowResult, unknown, { signalId: string; sizeUsd: number }>({
    mutationFn: ({ signalId, sizeUsd }) => placeFromSignal(flowDeps(currentWallet()), signalId, sizeUsd),
    onSettled: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

/** "Check order": replays the saved request unchanged and reports what the server says. */
export function useCheckOrder() {
  const qc = useQueryClient()
  return useMutation<FlowResult, unknown, void>({
    mutationFn: () => checkPendingOrder(flowDeps(currentWallet())),
    onSettled: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

export function useClosePosition() {
  const qc = useQueryClient()
  return useMutation<Order, unknown, string>({
    mutationFn: async (orderId) => {
      const wallet = currentWallet()
      assertNotCooling(wallet)
      try {
        return await api.closePosition(orderId)
      } catch (e) {
        cooldown.note(wallet, e)
        throw e
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

export function useResetPaper() {
  const qc = useQueryClient()
  return useMutation<Portfolio, unknown, void>({
    mutationFn: async () => {
      const wallet = currentWallet()
      assertNotCooling(wallet)
      try {
        return await api.resetPaper()
      } catch (e) {
        cooldown.note(wallet, e)
        throw e
      }
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}
