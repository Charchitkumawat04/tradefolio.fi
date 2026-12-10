import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { api, type Choice, MARKET_IDS } from '@/features/data/api'
import type { AssetId } from '@/features/local/local-store'

const TRADED = new Set<string>(Object.values(MARKET_IDS))

export function useMarkets() {
  return useQuery({
    queryFn: async () => (await api.markets()).markets.filter((m) => TRADED.has(m.id)),
    queryKey: ['markets'],
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  })
}

export function useCandles(marketId: string, limit: number) {
  return useQuery({
    queryFn: () => api.candles(marketId, limit),
    queryKey: ['candles', marketId, limit],
    // Hourly bars: refresh every 5 minutes so a newly closed bar appears without hammering the API.
    refetchInterval: 5 * 60_000,
    staleTime: 60_000,
  })
}

// Live edge: the server caches CoinGecko for at most 60 s, so polling faster adds nothing.
export function useQuote(marketId: string) {
  return useQuery({
    queryFn: () => api.quote(marketId),
    queryKey: ['quote', marketId],
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
}

export function useNextChallenge(exclude: string[], enabled = true) {
  return useQuery({
    enabled,
    gcTime: 0,
    queryFn: () => api.nextChallenge(exclude),
    queryKey: ['challenge-next', exclude.join(',')],
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  })
}

export function useReveal() {
  return useMutation({
    mutationFn: ({ attemptId, choice, id }: { attemptId: string; choice: Choice; id: string }) =>
      api.reveal(id, choice, attemptId),
  })
}

export function marketIdFor(asset: AssetId) {
  return MARKET_IDS[asset]
}

// Ticks every `ms` so "x min ago" labels stay honest without refetching.
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

export function newAttemptId() {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let s = 'att_'
  for (let i = 0; i < 20; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)]
  return s
}
