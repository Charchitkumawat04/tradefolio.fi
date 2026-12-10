import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'

import { api, ApiError, type Order, type OrderRequest, type Portfolio } from '@/features/data/api'
import { useSession } from '@/features/auth/session-store'

import { createKeyKeeper } from './idempotency'

export const PAPER_KEY = ['paper', 'portfolio'] as const

/** The signed-in wallet's virtual portfolio. Disabled (no request) while there is no session. */
export function usePortfolio() {
  const session = useSession()
  return useQuery({
    enabled: !!session,
    queryFn: () => api.portfolio(),
    queryKey: [...PAPER_KEY, session?.address ?? 'none'],
    // Orders advance when the wallet makes a request; a minute keeps the screen current without hammering the API.
    refetchInterval: 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 1,
    staleTime: 20_000,
  })
}

export function usePlaceOrder() {
  const qc = useQueryClient()
  const keys = useRef(createKeyKeeper())
  return useMutation<Order, unknown, OrderRequest>({
    mutationFn: (order) => {
      const body = JSON.stringify(order)
      return api.createOrder(order, keys.current.keyFor(body))
    },
    onError: (error) => keys.current.onError(error),
    onSuccess: () => {
      keys.current.onSuccess()
      void qc.invalidateQueries({ queryKey: PAPER_KEY })
    },
  })
}

export function useClosePosition() {
  const qc = useQueryClient()
  return useMutation<Order, unknown, string>({
    mutationFn: (orderId) => api.closePosition(orderId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}

export function useResetPaper() {
  const qc = useQueryClient()
  return useMutation<Portfolio, unknown, void>({
    mutationFn: () => api.resetPaper(),
    onSuccess: () => void qc.invalidateQueries({ queryKey: PAPER_KEY }),
  })
}
