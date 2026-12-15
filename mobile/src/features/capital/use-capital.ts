// React wiring for the paper capital commitment and the kill switch (T-PD-04 part A). Decisions live in the pure modules
// (capital-api.ts, memo-tx.ts, wallet-flow.ts); this file connects them to the session, the wallet and react-query.

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { createMMKV } from 'react-native-mmkv'

import { useActiveSession } from '@/features/auth/active-session'
import { sessionStore } from '@/features/auth/session-store'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { ApiError } from '@/features/data/api'
import { captureSession, paperCall } from '@/features/paper/paper-ops'
import { cooldown } from '@/features/paper/use-paper'
import { MAINNET_CLUSTER_ID } from '@/features/swap/intent'

import {
  capitalApi,
  capitalIsPermanent,
  checkChallenge,
  isReplayCode,
  type CapitalState,
  type Challenge,
} from './capital-api'
import { COMMIT_UNIT_LIMIT, feeLamports } from './compute-budget'
import { buildCommitmentTransaction } from './memo-tx'
import { createKvPendingTxStore } from './pending-tx'
import { createTxRpc } from './solana-rpc'
import { assertShownIsUsable, createWalletTxFlow, type FlowState } from './wallet-flow'
import type { Transaction } from '@solana/kit'

export const CAPITAL_KEY = ['capital'] as const
/** Solana's base fee for one signature, in lamports. Neither transaction sets a priority fee. */
/** The commitment's whole fee: the base fee plus our priority fee (T-PD-12). */
export const FEE_LAMPORTS = feeLamports(COMMIT_UNIT_LIMIT)

// Its own MMKV instance, so "Clear local data" in Profile cannot erase a note or a payment that may be on Solana.
const storage = createMMKV({ id: 'tradefolio-wallet-tx' })
export const pendingTxStore = createKvPendingTxStore({
  getString: (k) => storage.getString(k),
  remove: (k) => void storage.remove(k),
  set: (k, v) => storage.set(k, v),
})
export const txRpc = createTxRpc()

const env = { cooldown, store: sessionStore }

/** The signed-in wallet's address, or null (no session for the connected wallet). */
export function sessionWallet(): string | null {
  try {
    return captureSession(sessionStore).wallet
  } catch {
    return null
  }
}

function call<T>(fn: (token: string, guard: () => boolean) => Promise<T>, wallet?: string): Promise<T> {
  const s = captureSession(sessionStore)
  if (wallet && s.wallet !== wallet)
    throw new ApiError(0, 'STALE_SESSION', 'The wallet or sign-in changed before this was sent, so nothing was sent.')
  return paperCall(env, s, fn)
}

const noRetry = (count: number, error: unknown) =>
  !(error instanceof ApiError && ((error.status >= 400 && error.status < 500) || error.retryAfterSeconds !== null)) &&
  count < 1

/** GET /v1/paper/capital for the signed-in wallet. */
export function useCapital() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  return useQuery({
    enabled: wallet !== null,
    queryFn: () => call((t, g) => capitalApi.capital(t, g), wallet ?? undefined),
    queryKey: [...CAPITAL_KEY, wallet ?? 'none'],
    retry: noRetry,
    staleTime: 30_000,
  })
}

/** Seam for the diary (features/discipline/seams.ts): the current journey; 1 until known. */
export function useJourney(): number {
  return useCapital().data?.journey ?? 1
}

/** Seam for the plan: the committed paper capital in US dollars, or null when none is committed or it is not known. */
export function useCommittedCapitalUsd(): number | null {
  const d = useCapital().data
  return d?.committed && d.amountMicroUsd !== null ? d.amountMicroUsd / 1_000_000 : null
}

export function useJourneys() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  return useQuery({
    enabled: wallet !== null,
    queryFn: () => call((t, g) => capitalApi.journeys(t, g), wallet ?? undefined),
    queryKey: [...CAPITAL_KEY, 'journeys', wallet ?? 'none'],
    retry: noRetry,
    staleTime: 60_000,
  })
}

/** The wallet's SOL in lamports on mainnet, for the fee check (null while unknown). */
export function useLamports(wallet: string | null) {
  return useQuery({
    enabled: wallet !== null,
    queryFn: () => txRpc.lamports(wallet as string),
    queryKey: ['wallet-lamports', wallet ?? 'none'],
    retry: 1,
    staleTime: 15_000,
  })
}

export function useOnMainnet(): boolean {
  return useAppCluster().cluster.id === MAINNET_CLUSTER_ID
}

export interface CommitTarget {
  amountMicroUsd: number
  /** The journey this commitment starts. */
  journey: number
  /** The journey a kill switch ends, or null for a first commitment. */
  endsJourney: number | null
}

/**
 * The note for a valid amount: the backend's challenge, checked against what the user chose (this wallet, journey,
 * amount, kill switch line). Fetched only when the amount is valid and has stopped changing.
 */
export function useCommitNote(target: CommitTarget | null, enabled: boolean) {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  const [debounced, setDebounced] = useState(target)
  const key = target ? `${target.amountMicroUsd}:${target.journey}:${target.endsJourney}` : 'none'
  useEffect(() => {
    const id = setTimeout(() => setDebounced(target), 500)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return useQuery({
    enabled: enabled && wallet !== null && debounced !== null,
    gcTime: 0,
    queryFn: () => fetchNote(wallet as string, debounced as CommitTarget),
    queryKey: ['capital-note', wallet ?? 'none', debounced?.amountMicroUsd, debounced?.journey, debounced?.endsJourney],
    retry: false,
    // The backend's note lives 15 minutes; a fresh one is asked for after 10.
    staleTime: 10 * 60_000,
  })
}

async function fetchNote(wallet: string, target: CommitTarget): Promise<Challenge> {
  const raw = await call(
    (t, g) => capitalApi.challenge(t, { amountMicroUsd: target.amountMicroUsd, restart: target.endsJourney !== null }, g),
    wallet,
  )
  return checkChallenge(raw, { ...target, wallet }, Math.floor(Date.now() / 1000))
}

// ---- the flow (one per app: a note that may be on Solana belongs to the wallet, not to a screen) ------------------

let liveSign: ((tx: Transaction) => Promise<Transaction>) | null = null

export const capitalFlow = createWalletTxFlow<{ note: Challenge; target: CommitTarget }, CapitalState>({
  alreadyDone: async (p, error) => {
    if (!isReplayCode(error)) return null
    const c = await call((t, g) => capitalApi.capital(t, g), p.wallet)
    return c.committed && c.txSignature === p.signature ? c : null
  },
  finalityBudgetMs: 75_000,
  isPermanent: capitalIsPermanent,
  kind: 'capital',
  now: () => Date.now(),
  post: (p) =>
    call((t, g) => capitalApi.commit(t, { nonce: p.capital!.nonce, txSignature: p.signature }, g), p.wallet),
  prepare: async ({ note }, wallet) => {
    // T-PD-10 F5/F8: only the note on screen is ever signed. Too close to expiry: stop; the screen shows the new one.
    assertShownIsUsable(note.expiresTs, Date.now())
    const fresh = note
    const lifetime = await txRpc.latestBlockhash()
    return {
      built: buildCommitmentTransaction({ lifetime, memo: fresh.memo, wallet }),
      detail: {
        capital: {
          amountMicroUsd: fresh.amountMicroUsd,
          endsJourney: fresh.endsJourney,
          journey: fresh.journey,
          nonce: fresh.nonce,
        },
      },
      expiresTs: fresh.expiresTs,
    }
  },
  rpc: txRpc,
  sign: (tx) => (liveSign ? liveSign(tx) : Promise.reject({ code: 'ERROR_WALLET_NOT_FOUND' })),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  store: pendingTxStore,
  wallet: sessionWallet,
})

export function useCapitalFlow(): FlowState<CapitalState> & {
  commit: (note: Challenge, target: CommitTarget) => void
  checkAgain: () => void
  forget: () => void
  /** T-PD-10 F6: the user removes a refused record on purpose. */
  dismissRefused: () => void
} {
  const { signTransactions } = useMobileWallet()
  const qc = useQueryClient()
  const session = useActiveSession()
  useEffect(() => {
    liveSign = (tx) => signTransactions(tx)
  }, [signTransactions])
  // Show any note still unsettled for this wallet (after a restart, or from another screen).
  useEffect(() => {
    capitalFlow.resume()
  }, [session?.address])
  const state = useSyncExternalStore(capitalFlow.subscribe, capitalFlow.getState, capitalFlow.getState)
  useEffect(() => {
    if (state.status === 'done') {
      void qc.invalidateQueries({ queryKey: CAPITAL_KEY })
      void qc.invalidateQueries({ queryKey: ['paper'] })
    }
  }, [state.status, qc])
  return {
    ...state,
    checkAgain: () => void capitalFlow.checkAgain(),
    commit: (note, target) => void capitalFlow.start({ note, target }),
    forget: () => capitalFlow.forget(),
    dismissRefused: () => capitalFlow.dismissRefused(),
  }
}
