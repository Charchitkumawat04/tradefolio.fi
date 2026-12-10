import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { api, ApiError, type Choice, MARKET_IDS, type SetupCard } from '@/features/data/api'
import { loadEvidence } from '@/features/data/evidence-load'
import type { AssetId } from '@/features/local/local-store'
import { findGroup, groupSignals } from '@/features/signals/group'

const TRADED = new Set<string>(Object.values(MARKET_IDS))

// Hourly signals appear 5–10 minutes after each close; polling every 2 minutes is enough and stays inside the API's
// own rate limits. A 429 or 503 is not retried immediately: the screen shows the plain message and a Retry button.
function retryUnlessLimited(count: number, error: unknown) {
  if (
    error instanceof ApiError &&
    (error.status === 429 || error.status === 503 || (error.status >= 400 && error.status < 500))
  ) {
    return false
  }
  return count < 1
}

/** The newest 200 signals (the contract maximum), every grade, every market. Filtering to the user's assets is local. */
export function useSignals() {
  return useQuery({
    queryFn: async () => (await api.signals({ limit: 200 })).signals,
    queryKey: ['signals'],
    refetchInterval: 2 * 60_000,
    retry: retryUnlessLimited,
    staleTime: 60_000,
  })
}

export function useSignalGroups(assets?: AssetId[]) {
  const q = useSignals()
  const groups = useMemo(() => {
    const all = groupSignals(q.data ?? [])
    return assets ? all.filter((g) => assets.includes(g.market_id.split('-')[0] as AssetId)) : all
  }, [q.data, assets])
  return { ...q, groups }
}

export function useSignalGroup(signalId: string) {
  const q = useSignals()
  const group = useMemo(() => findGroup(groupSignals(q.data ?? []), signalId), [q.data, signalId])
  return { ...q, group, signals: q.data ?? [] }
}

export function useSetupFeed() {
  return useQuery({
    queryFn: () => api.setups(),
    queryKey: ['setups'],
    refetchInterval: 5 * 60_000,
    retry: retryUnlessLimited,
    staleTime: 60_000,
  })
}

/** Looks a signal's setup up in the setup feed: by id, else by market and rule. */
export function findSetup(
  setups: SetupCard[] | undefined,
  s: { setup_id?: string | null; market_id: string; rule_id?: string },
) {
  if (!setups) return undefined
  return (
    setups.find((c) => c.id === s.setup_id) ??
    setups.find((c) => c.market_id === s.market_id && !!s.rule_id && c.rule_id === s.rule_id)
  )
}

export function evidenceIdFor(s: { setup_id?: string | null; market_id: string; rule_id?: string }): string | null {
  if (s.setup_id) return s.setup_id
  return s.rule_id ? `${s.market_id}:${s.rule_id}` : null
}

export function useEvidence(setupId: string | null) {
  return useQuery({
    enabled: !!setupId,
    queryFn: () => loadEvidence((page) => api.evidence(setupId!, page)),
    queryKey: ['evidence', setupId],
    retry: retryUnlessLimited,
    staleTime: 10 * 60_000,
  })
}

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
