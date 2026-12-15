// React wiring for the 12 USDC subscription (T-PD-04 part B). Decisions live in the pure modules (instructions.ts,
// payment-tx.ts, subscription-api.ts, pay-copy.ts and the shared capital/wallet-flow.ts).

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import type { Transaction } from '@solana/kit'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { createMMKV } from 'react-native-mmkv'

import { useActiveSession } from '@/features/auth/active-session'
import { sessionStore } from '@/features/auth/session-store'
import { feeLamports, PAY_UNIT_LIMIT } from '@/features/capital/compute-budget'
import { pendingTxStore, sessionWallet, txRpc } from '@/features/capital/use-capital'
import { assertShownIsUsable, createWalletTxFlow, type FlowState } from '@/features/capital/wallet-flow'
import { ApiError } from '@/features/data/api'
import type { Entitlement } from '@/features/discipline/access'
import { captureSession, paperCall } from '@/features/paper/paper-ops'
import { cooldown } from '@/features/paper/use-paper'
import { deriveAssociatedTokenAddress } from '@/features/swap/verify'

import { amountText, PINNED_MINT, type PaymentInstructions } from './instructions'
import { resolveInstructions, verifyBody } from './intent'
import { keptRefusal } from './pay-copy'
import { buildPaymentTransaction } from './payment-tx'
import {
  effectiveEntitlement,
  isPayReplay,
  parseRemembered,
  payBackendVerdict,
  payIsPermanent,
  subscriptionApi,
  type RememberedEntitlement,
  type SubscriptionState,
} from './subscription-api'

export const SUBSCRIPTION_KEY = ['subscription'] as const
/** Rent-exempt minimum for a token account, paid by the payer only if the recipient's USDC account does not exist. */
export const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n

// The remembered answer and the purchase in progress, per wallet, on their own MMKV instance (not wiped by "Clear local
// data"): the end date of a paid period, and the reference of the one intent being paid (T-PD-05 app rule).
const storage = createMMKV({ id: 'tradefolio-subscription' })
const rememberKey = (w: string) => `entitlement-v1:${w}`
const intentKey = (w: string) => `pay-intent-v1:${w}`
const lastPayKey = (w: string) => `last-pay-v1:${w}`

/** The signature of the last payment this phone saw recorded for `wallet` ((e).5), or null. */
export function lastPaymentSignature(wallet: string): string | null {
  const s = storage.getString(lastPayKey(wallet))
  return s && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(s) ? s : null
}

function remembered(wallet: string): RememberedEntitlement | null {
  try {
    const raw = storage.getString(rememberKey(wallet))
    return raw ? parseRemembered(raw) : null
  } catch {
    return null
  }
}
/** T-PD-10 F9: with the server's time of the answer, so offline access is bounded by it (never a clock set back). */
function remember(wallet: string, s: SubscriptionState) {
  const seenTs = s.serverTs ?? Math.floor(Date.now() / 1000)
  storage.set(rememberKey(wallet), JSON.stringify({ active: s.active, seenTs, until: s.until }))
}
export const intentStore = {
  clear: (wallet: string) => void storage.remove(intentKey(wallet)),
  get: (wallet: string) => storage.getString(intentKey(wallet)) ?? null,
  set: (wallet: string, reference: string) => storage.set(intentKey(wallet), reference),
}

const env = { cooldown, store: sessionStore }
function call<T>(fn: (token: string, guard: () => boolean) => Promise<T>, wallet?: string): Promise<T> {
  const s = captureSession(sessionStore)
  if (wallet && s.wallet !== wallet)
    throw new ApiError(0, 'STALE_SESSION', 'The wallet or sign-in changed before this was sent, so nothing was sent.')
  return paperCall(env, s, fn)
}

/** GET /v1/subscription, read at start and whenever the app comes back to the front (criterion 6). */
export function useSubscription() {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  const q = useQuery({
    enabled: wallet !== null,
    queryFn: async () => {
      const s = await call((t, g) => subscriptionApi.entitlement(t, g), wallet ?? undefined)
      if (wallet) remember(wallet, s)
      return s
    },
    queryKey: [...SUBSCRIPTION_KEY, wallet ?? 'none'],
    retry: 1,
    staleTime: 60_000,
  })
  const refetch = q.refetch
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && wallet) void refetch()
    })
    return () => sub.remove()
  }, [wallet, refetch])
  return q
}

/** The time in Unix seconds, refreshed each minute (an end date passes while the screen is open). */
export function useNowSec(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000))
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 60_000)
    return () => clearInterval(id)
  }, [])
  return now
}

/** Seam for the plan and diary (features/discipline/seams.ts). */
export function useEntitlement(): Entitlement | 'error' | undefined {
  const session = useActiveSession()
  const q = useSubscription()
  const nowSec = useNowSec()
  const wallet = session?.address ?? null
  return effectiveEntitlement({ data: q.data, error: q.isError }, wallet ? remembered(wallet) : null, nowSec)
}

/** T-PD-08 A5/A7: the entitlement read again from the backend now (at a tap or on focus). */
export function useEntitlementAtTap(): () => Promise<Entitlement | 'error' | undefined> {
  const session = useActiveSession()
  const q = useSubscription()
  const refetch = q.refetch
  const wallet = session?.address ?? null
  return useCallback(async () => {
    if (!wallet) return undefined
    const r = await refetch().catch(() => null)
    return effectiveEntitlement(
      { data: r?.isSuccess ? r.data : undefined, error: !r || r.isError },
      remembered(wallet),
      Math.floor(Date.now() / 1000),
    )
  }, [wallet, refetch])
}

/** The instructions of the purchase in progress (T-PD-05 rule (a), intent.ts). */
export function loadInstructions(wallet: string): Promise<PaymentInstructions> {
  return resolveInstructions({
    instructions: (reference) => call((t, g) => subscriptionApi.instructions(t, reference, g), wallet),
    intent: (reference) => call((t, g) => subscriptionApi.intent(t, reference, g), wallet),
    nowSec: () => Math.floor(Date.now() / 1000),
    store: intentStore,
    wallet,
  })
}

export function usePayInstructions(enabled: boolean) {
  const session = useActiveSession()
  const wallet = session?.address ?? null
  return useQuery({
    enabled: enabled && wallet !== null,
    gcTime: 0,
    queryFn: () => loadInstructions(wallet as string),
    queryKey: ['pay-instructions', wallet ?? 'none'],
    retry: false,
    staleTime: 5 * 60_000,
  })
}

export interface PayBalances {
  usdc: bigint | null
  lamports: bigint | null
  needLamports: bigint
  /** T-PD-10 F4: the one-time deposit to open the recipient's USDC account; 0 when it exists. */
  depositLamports: bigint
}

/** The wallet's own USDC (its canonical account; none = 0), its SOL, and the SOL the payment needs. */
export function usePayBalances(wallet: string | null, i: PaymentInstructions | undefined) {
  return useQuery({
    enabled: wallet !== null && i !== undefined,
    queryFn: async (): Promise<PayBalances> => {
      const w = wallet as string
      const ata = await deriveAssociatedTokenAddress(w, PINNED_MINT)
      const [acct, lamports, recipientExists] = await Promise.all([
        txRpc.tokenAccount(ata),
        txRpc.lamports(w),
        txRpc.accountExists((i as PaymentInstructions).recipientTokenAccount),
      ])
      const usdc = acct === null ? 0n : acct.mint === PINNED_MINT && acct.owner === w ? acct.amount : null
      const depositLamports = recipientExists ? 0n : TOKEN_ACCOUNT_RENT_LAMPORTS
      return { depositLamports, lamports, needLamports: feeLamports(PAY_UNIT_LIMIT) + depositLamports, usdc }
    },
    queryKey: ['pay-balances', wallet ?? 'none', i?.recipientTokenAccount ?? 'none'],
    retry: 1,
    staleTime: 15_000,
  })
}

export const usdcText = (base: bigint) => `${amountText(base, 6)} USDC`

// ---- the flow (one per app: a payment that may be on Solana belongs to the wallet, not to a screen) ---------------

let liveSign: ((tx: Transaction) => Promise<Transaction>) | null = null

async function grantedFor(p: { wallet: string; signature: string; payment?: { reference: string } }) {
  // The answer to an earlier verify was lost: if this signature paid this intent, the entitlement is the result.
  const ref = p.payment?.reference
  if (!ref) return null
  const intent = await call((t, g) => subscriptionApi.intent(t, ref, g), p.wallet)
  if (intent.status !== 'paid' || intent.signature !== p.signature) return null
  return call((t, g) => subscriptionApi.entitlement(t, g), p.wallet)
}

export const payFlow = createWalletTxFlow<{ instructions: PaymentInstructions }, SubscriptionState>({
  alreadyDone: async (p, error) => (isPayReplay(error) ? grantedFor(p) : null),
  // T-PD-10 F1: "expired" and "failed on chain" only when the backend agrees.
  backendVerdict: payBackendVerdict,
  finalityBudgetMs: 75_000,
  isPermanent: payIsPermanent,
  kind: 'payment',
  now: () => Date.now(),
  post: async (p) => {
    const s = await call(
      (t, g) => subscriptionApi.verify(t, verifyBody(p), g),
      p.wallet,
    )
    remember(p.wallet, s)
    storage.set(lastPayKey(p.wallet), p.signature)
    intentStore.clear(p.wallet)
    return s
  },
  prepare: async ({ instructions }, wallet) => {
    // T-PD-10 F5: only the instructions on screen are ever built. Too close to expiry: stop, and the screen shows the
    // renewed ones before anything is signed.
    assertShownIsUsable(instructions.referenceExpiresTs, Date.now())
    const fresh = instructions
    const lifetime = await txRpc.latestBlockhash()
    return {
      built: await buildPaymentTransaction({ instructions: fresh, lifetime, wallet }),
      detail: {
        payment: {
          amountDisplay: fresh.amountDisplay,
          recipient: fresh.recipient,
          reference: fresh.reference,
          tokenSymbol: 'USDC',
        },
      },
      expiresTs: fresh.referenceExpiresTs,
    }
  },
  rpc: txRpc,
  sign: (tx) => (liveSign ? liveSign(tx) : Promise.reject({ code: 'ERROR_WALLET_NOT_FOUND' })),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  store: pendingTxStore,
  wallet: sessionWallet,
})

export function usePayFlow(): FlowState<SubscriptionState> & {
  pay: (i: PaymentInstructions) => void
  checkAgain: () => void
  forget: () => void
  dismissRefused: () => void
} {
  const { signTransactions } = useMobileWallet()
  const qc = useQueryClient()
  const session = useActiveSession()
  useEffect(() => {
    liveSign = (tx) => signTransactions(tx)
  }, [signTransactions])
  useEffect(() => {
    payFlow.resume()
  }, [session?.address])
  const state = useSyncExternalStore(payFlow.subscribe, payFlow.getState, payFlow.getState)
  useEffect(() => {
    if (state.status === 'done') void qc.invalidateQueries({ queryKey: SUBSCRIPTION_KEY })
  }, [state.status, qc])
  return {
    ...state,
    checkAgain: () => void payFlow.checkAgain(),
    forget: () => payFlow.forget(),
    dismissRefused: () => payFlow.dismissRefused(),
    pay: (i) => void payFlow.start({ instructions: i }),
  }
}

/** T-PD-10 F2: this wallet's refused payment kept on the phone ("Plan and diary"), and the explicit removal. */
export function useKeptRefusal(): { view: ReturnType<typeof keptRefusal>; remove: () => void } {
  const session = useActiveSession()
  useSyncExternalStore(payFlow.subscribe, payFlow.getState, payFlow.getState)
  const w = session?.address
  return {
    remove: () => payFlow.dismissRefused(),
    view: w ? keptRefusal(pendingTxStore.load('payment', w)) : null,
  }
}

/**
 * True while a payment may have been sent and is not settled (or its record cannot be read): the Diary tab then opens
 * on the pay screen's state instead of the paywall, every time, until it is settled ((e).1).
 */
export function usePaymentOutstanding(): boolean {
  const session = useActiveSession()
  useSyncExternalStore(payFlow.subscribe, payFlow.getState, payFlow.getState)
  const w = session?.address
  return w ? pendingTxStore.load('payment', w) !== null : false
}
