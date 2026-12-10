// React wiring for the swap controller: real Jupiter client, Mobile Wallet Adapter `signTransactions`, the app's
// cluster, the wallet balances and the SOL/USD price from our backend quote endpoint. All decisions live in
// controller.ts (and are unit tested); this file only connects them to React.

import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { MARKET_IDS } from '@/features/data/api'
import { useQuote } from '@/features/data/hooks'

import { fetchSwapBalances } from './balances'
import { MAINNET_CLUSTER_ID, type QuoteRequest } from './controller'
import type { SignalRef } from './review'
import { devicePendingStore } from './pending-store'
import { createSwapRuntime, EMPTY_BALANCES } from './runtime'

const PENDING_POLL_MS = 4_000

export function useSwap(signal: SignalRef | null) {
  const { account, signTransactions } = useMobileWallet()
  const { client, cluster, setCluster } = useAppCluster()
  const solQuote = useQuote(MARKET_IDS.SOL)
  const owner = account?.address ?? null
  const onMainnet = cluster.id === MAINNET_CLUSTER_ID

  const balancesQuery = useQuery({
    enabled: owner !== null && onMainnet,
    queryFn: () => fetchSwapBalances(client.rpc, owner as string),
    queryKey: ['swap-balances', cluster.id, owner],
    staleTime: 15_000,
  })
  const balances = balancesQuery.data ?? EMPTY_BALANCES
  // A stale backend quote is not used for the USD figures; they are then simply not shown.
  const usdPerSol = solQuote.data && !solQuote.data.stale ? solQuote.data.price : null

  const [runtime] = useState(() => createSwapRuntime({ pendingStore: devicePendingStore }))
  const { controller } = runtime

  // The controller reads these at call time (event handlers), so updating them after render is enough.
  useEffect(() => {
    runtime.setLive({
      balances,
      clusterId: cluster.id,
      owner,
      signal,
      signTransactions: (tx) => signTransactions(tx),
      usdPerSol,
    })
  }, [runtime, balances, cluster.id, owner, signal, signTransactions, usdPerSol])

  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState)

  // On entry: show and reconcile any swap still pending from before (navigation or app restart). Leaving the screen
  // drops any quote and voids an open wallet request; a pending swap stays persisted.
  useEffect(() => {
    controller.reset()
    void controller.reconcile()
    return () => controller.reset()
  }, [controller])

  // While a swap is pending, re-check that exact signature on mainnet. Never resubmits.
  useEffect(() => {
    if (state.status !== 'pending') return
    const id = setInterval(() => void controller.reconcile(), PENDING_POLL_MS)
    return () => clearInterval(id)
  }, [state.status, controller])

  const refetchBalances = balancesQuery.refetch
  useEffect(() => {
    if (state.status === 'success') void refetchBalances()
  }, [state.status, refetchBalances])

  const requestQuote = useCallback((request: QuoteRequest) => controller.requestQuote(request), [controller])
  const confirmAndSign = useCallback(() => controller.confirmAndSign(), [controller])
  const retryQuote = useCallback(() => controller.retryQuote(), [controller])
  const reset = useCallback(() => controller.reset(), [controller])
  const switchToMainnet = useCallback(() => setCluster(MAINNET_CLUSTER_ID as never), [setCluster])

  return {
    balances,
    // Loading until the first successful read for this wallet and cluster (never a placeholder zero).
    balancesLoading: owner !== null && onMainnet && !balancesQuery.isSuccess && !balancesQuery.isError,
    confirmAndSign,
    connected: owner !== null,
    onMainnet,
    requestQuote,
    reset,
    retryQuote,
    state,
    switchToMainnet,
    usdPerSol,
  }
}
