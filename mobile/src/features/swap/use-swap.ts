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
import { createSwapRuntime, EMPTY_BALANCES } from './runtime'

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

  const [runtime] = useState(createSwapRuntime)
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

  // Leaving the screen drops any quote: a stale unsigned transaction is never kept around.
  useEffect(() => () => controller.reset(), [controller])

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
    balancesLoading: balancesQuery.isLoading,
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
