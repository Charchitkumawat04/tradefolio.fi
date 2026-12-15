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
  currentJourneyOf,
  isReplayCode,
  type CapitalState,
  type Challenge,
} from './capital-api'
import { PINNED_MINT } from '@/features/subscription/instructions'
import { payBackendVerdict } from '@/features/subscription/subscription-api'
import { deriveAssociatedTokenAddress, TOKEN_ACCOUNT_RENT_LAMPORTS } from '@/features/swap/verify'

import { COMMIT_UNIT_LIMIT, feeLamports, RESTART_UNIT_LIMIT } from './compute-budget'
import { attemptFor } from './restart-attempt'
import { recheckRestart } from './restart-recheck'
import { checkRestartFee, type RestartFee } from './restart-fee'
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

const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))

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

async function fetchNote(wallet: string, target: CommitTarget, attemptId?: string): Promise<Challenge> {
  const raw = await call(
    (t, g) =>
      capitalApi.challenge(
        t,
        { amountMicroUsd: target.amountMicroUsd, attemptId, restart: target.endsJourney !== null },
        g,
      ),
    wallet,
  )
  const note = checkChallenge(raw, { ...target, wallet }, Math.floor(Date.now() / 1000))
  // T-PD-13: the restart fee is checked here, before the note is shown or anything is built.
  return { ...note, restartFee: await checkRestartFee(raw.restartFeeRaw, { journey: note.journey, wallet }) }
}

export interface UsdcBalances {
  usdc: bigint | null
  lamports: bigint | null
  needLamports: bigint
  /** T-PD-10 F4: the one-time deposit to open the recipient's USDC account; 0 when it exists. */
  depositLamports: bigint
}

/**
 * The wallet's own USDC (its canonical account; none = 0), its SOL, and the SOL a USDC transfer to
 * `recipientTokenAccount` needs with `units` compute units. Shared by the payment and the T-PD-13 restart fee.
 */
export function useUsdcBalances(wallet: string | null, recipientTokenAccount: string | null, units: number) {
  return useQuery({
    enabled: wallet !== null && recipientTokenAccount !== null,
    queryFn: async (): Promise<UsdcBalances> => {
      const w = wallet as string
      const ata = await deriveAssociatedTokenAddress(w, PINNED_MINT)
      const [acct, lamports, recipientExists] = await Promise.all([
        txRpc.tokenAccount(ata),
        txRpc.lamports(w),
        txRpc.accountExists(recipientTokenAccount as string),
      ])
      const usdc = acct === null ? 0n : acct.mint === PINNED_MINT && acct.owner === w ? acct.amount : null
      const depositLamports = recipientExists ? 0n : TOKEN_ACCOUNT_RENT_LAMPORTS
      return { depositLamports, lamports, needLamports: feeLamports(units) + depositLamports, usdc }
    },
    queryKey: ['usdc-balances', wallet ?? 'none', recipientTokenAccount ?? 'none', units],
    retry: 1,
    staleTime: 15_000,
  })
}

/** T-PD-13: the wallet's USDC and SOL for a restart that carries the fee. */
export function useRestartBalances(wallet: string | null, fee: RestartFee | null | undefined) {
  return useUsdcBalances(wallet, fee?.recipientTokenAccount ?? null, RESTART_UNIT_LIMIT)
}

// ---- the flow (one per app: a note that may be on Solana belongs to the wallet, not to a screen) ------------------

let liveSign: ((tx: Transaction) => Promise<Transaction>) | null = null

export const capitalFlow = createWalletTxFlow<{ note: Challenge; target: CommitTarget }, CapitalState>({
  alreadyDone: async (p, error) => {
    if (!isReplayCode(error)) return null
    const c = await call((t, g) => capitalApi.capital(t, g), p.wallet)
    return c.committed && c.txSignature === p.signature ? c : null
  },
  // T-PD-13: a restart moves 5 USDC, so, as for the payment (T-PD-10 F1), its record is cleared only when the backend
  // agrees (404 TX_NOT_FOUND after the expiry, or 422 TX_FAILED). The commit endpoint answers both.
  backendVerdict: payBackendVerdict,
  finalityBudgetMs: 75_000,
  // T-PD-17 (c): a paid restart, or one whose fee is not known on this phone, may have moved 5 USDC.
  mayHaveMovedFunds: (p) =>
    p.capital?.restartFee === undefined ? p.capital?.endsJourney !== null : p.capital.restartFee !== null,
  // T-PD-17 (c): a submitted nonce is never signed again.
  submissionId: (d) => d.capital?.nonce ?? null,
  isPermanent: capitalIsPermanent,
  // T-PD-22: the journey in force named by RESTART_FEE_UNMATCHED or a lost race, saved with the refusal.
  refusedJourney: currentJourneyOf,
  kind: 'capital',
  now: () => Date.now(),
  post: (p) =>
    call(
      (t, g) =>
        capitalApi.commit(t, { attemptId: p.capital!.attemptId, nonce: p.capital!.nonce, txSignature: p.signature }, g),
      p.wallet,
    ),
  prepare: async ({ note, target }, wallet) => {
    // T-PD-10 F5/F8: only the note on screen is ever signed. Too close to expiry: stop; the screen shows the new one.
    assertShownIsUsable(note.expiresTs, Date.now())
    const fresh = note
    const lifetime = await txRpc.latestBlockhash()
    // T-PD-30 (finding 1): a restart's note is asked for again right before the wallet opens. A hold shows the held
    // receipt; any other difference shows the new note for review; the cached note is never signed on its own word.
    // T-PD-37: a paid restart reserves the note for one signing attempt, its id kept per reviewed note, so a decline
    // or a cold restart retries with the same id. Another attempt holding it: 409 RESTART_SIGNING_IN_PROGRESS.
    const attemptId = note.restartFee ? attemptFor(storage, wallet, note.nonce, randomBytes) : undefined
    await recheckRestart(note, () => fetchNote(wallet, target, attemptId))
    assertShownIsUsable(note.expiresTs, Date.now())
    return {
      // T-PD-13: journey 2+ pays its 5 USDC restart fee in this same transaction (the note's checked fee only).
      built: buildCommitmentTransaction({ fee: fresh.restartFee ?? null, lifetime, memo: fresh.memo, wallet }),
      detail: {
        capital: {
          amountMicroUsd: fresh.amountMicroUsd,
          endsJourney: fresh.endsJourney,
          journey: fresh.journey,
          nonce: fresh.nonce,
          // T-PD-17 (a): the reviewed fee and payee, kept with the record through approval and a cold resume.
          restartFee: fresh.restartFee
            ? { recipient: fresh.restartFee.recipient, units: fresh.restartFee.amount.toString() }
            : null,
          ...(attemptId ? { attemptId } : {}),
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
  /** T-PD-10 F6: the user removes a refused record on purpose (never a possibly paid one, T-PD-17 c). */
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
    // T-PD-22: a refusal may follow another receipt's win; the journey shown elsewhere is read again.
    if (state.status === 'refused') void qc.invalidateQueries({ queryKey: CAPITAL_KEY })
  }, [state.status, qc])
  return {
    ...state,
    checkAgain: () => void capitalFlow.checkAgain(),
    commit: (note, target) => void capitalFlow.start({ note, target }),
    forget: () => capitalFlow.forget(),
    dismissRefused: () => capitalFlow.dismissRefused(),
  }
}
