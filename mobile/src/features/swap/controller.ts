// Swap state machine (ADR 0004 §3; T-A5-03; T-A5-05 for T-A6-03 SW-02, SW-04, SW-05):
// idle → quoting → review → awaiting-wallet → executing → success | pending, plus plain errors.
// All side effects (Jupiter, the wallet, mainnet reads, the clock, balances, persistence) are injected, so the whole
// flow runs in unit tests without React Native. use-swap.ts only wires real dependencies into this.
//
// Safety properties enforced here:
//  - kill switch first (flags.ts): with swap off nothing is quoted, signed or submitted;
//  - an immutable SwapIntent (wallet, cluster, pair, exact-in amount, slippage selection) is bound to the order and the
//    decoded transaction (verify.ts), and the decoded spend is checked against the debited account's balance;
//  - one ATTEMPT binds review → sign → submit. After the wallet returns, the attempt must still be the active one, the
//    quote must still be ≤ 30 s old, wallet and cluster unchanged, the blockhash still valid, the message byte-identical
//    and the Ed25519 signature valid for the wallet. Otherwise the signed bytes are discarded and nothing is sent;
//  - the transaction id is derived locally from the wallet's signature and persisted as PENDING before /execute;
//  - /execute is called at most once per signature and never retried; only a matching `Success` (code 0) is success.
//    Anything else stays pending until mainnet reconciles that exact signature; no new swap starts meanwhile;
//  - every step moves the status synchronously first, so a double tap cannot start a second signature.

import { type Address, getBase64EncodedWireTransaction, type Transaction } from '@solana/kit'

import type { ChainReader } from './chain'
import { isSwapError, SwapError, type SwapErrorCode, verifyFail } from './errors'
import { assertSwapEnabled, isSwapEnabled } from './flags'
import { createIntent, MAINNET_CLUSTER_ID, type SwapIntent } from './intent'
import type { ExecuteOutcome, JupiterClient, JupiterOrder } from './jupiter'
import { reconcilePending, type PendingStore, type PendingSwap } from './pending'
import {
  assertSpendCovered,
  assertSufficientBalance,
  buildReview,
  isQuoteStale,
  type ReviewContext,
  type ReviewModel,
} from './review'
import { signatureToBase58, verifyWalletSignature, type SignatureVerifier } from './signature'
import type { TokenSymbol } from './tokens'
import { assertSignedMatchesVerified, verifyOrderTransaction, type VerifiedTransaction } from './verify'
import { mapWalletError } from './wallet-errors'

export { MAINNET_CLUSTER_ID }
export const EXPLORER_TX_URL = 'https://explorer.solana.com/tx/'

export type SwapStatus =
  'idle' | 'quoting' | 'review' | 'awaiting-wallet' | 'executing' | 'success' | 'pending' | 'error'

export interface QuoteRequest {
  input: TokenSymbol
  output: TokenSymbol
  amountBase: bigint
  slippageBps?: number // manual slippage in basis points, 1..100; omit for Jupiter's automatic setting (capped at 1%)
}

export interface SwapErrorState {
  code: SwapErrorCode
  message: string
  detail: string | undefined
  signature: string | undefined
}

export interface SwapSuccess {
  signature: string // derived locally from the wallet's signature
  explorerUrl: string
  paid: { symbol: TokenSymbol; base: bigint } // the decoded swap input
  minimumReceived: { symbol: TokenSymbol; base: bigint } // the on-chain enforced minimum; actual amount on the explorer
  source: 'execute' | 'chain' // Jupiter's matching Success, or mainnet reconciliation
}

export interface SwapState {
  status: SwapStatus
  request: QuoteRequest | null
  review: ReviewModel | null
  error: SwapErrorState | null
  success: SwapSuccess | null
  pending: PendingSwap | null
}

export interface SwapDeps {
  jupiter: Pick<JupiterClient, 'getOrder' | 'execute'>
  chain: ChainReader
  pendingStore: PendingStore & { isCorrupt?: () => boolean }
  getWallet: () => { address: string | null; clusterId: string | null }
  signTransactions: (transaction: Transaction) => Promise<Transaction>
  getContext: () => ReviewContext
  now: () => number
  verify?: typeof verifyOrderTransaction
  verifySignature?: SignatureVerifier
}

const INITIAL: SwapState = { error: null, pending: null, request: null, review: null, status: 'idle', success: null }

function toErrorState(error: SwapError): SwapErrorState {
  return { code: error.code, detail: error.detail, message: error.message, signature: error.signature }
}

function normalise(error: unknown): SwapError {
  if (isSwapError(error)) return error
  return new SwapError('WALLET_ERROR', error instanceof Error ? error.name : 'unknown')
}

interface Reviewed {
  intent: SwapIntent
  request: QuoteRequest
  order: JupiterOrder
  verified: VerifiedTransaction
}

export function createSwapController(deps: SwapDeps) {
  const verify = deps.verify ?? verifyOrderTransaction
  const verifySig = deps.verifySignature ?? verifyWalletSignature
  let state: SwapState = INITIAL
  let current: Reviewed | null = null
  let generation = 0 // invalidates in-flight quote results
  let attemptSeq = 0
  let activeAttempt: number | null = null // invalidates an in-flight wallet signature
  const listeners = new Set<() => void>()

  function set(next: Partial<SwapState>) {
    state = { ...state, ...next }
    listeners.forEach((l) => l())
  }

  function fail(error: unknown, keepReview = false) {
    const err = normalise(error)
    if (!keepReview) current = null
    set({ error: toErrorState(err), review: keepReview ? state.review : null, status: 'error', success: null })
  }

  function storedPending(): PendingSwap | 'unreadable' | null {
    if (deps.pendingStore.isCorrupt?.()) return 'unreadable'
    return deps.pendingStore.load()
  }

  // True when a previous swap is unresolved; the state then shows it and nothing new may start.
  function blockedByPending(): boolean {
    const p = storedPending()
    if (p === null) return false
    current = null
    activeAttempt = null
    if (p === 'unreadable') {
      set({
        error: toErrorState(new SwapError('EXECUTE_UNKNOWN', 'unreadable pending record')),
        pending: null,
        review: null,
        status: 'error',
      })
    } else {
      set({
        error: toErrorState(new SwapError('PENDING', p.executeHint ?? undefined, p.signature)),
        pending: p,
        review: null,
        status: 'pending',
      })
    }
    return true
  }

  function currentWallet(): { address: string; clusterId: string } {
    const w = deps.getWallet()
    if (!w.address) throw new SwapError('NOT_CONNECTED')
    // Swaps are mainnet-only (Jupiter has no devnet). The app cluster must be mainnet before any quote or signature.
    if (w.clusterId !== MAINNET_CLUSTER_ID) throw new SwapError('WRONG_CLUSTER', `app cluster ${String(w.clusterId)}`)
    return { address: w.address, clusterId: w.clusterId }
  }

  async function requestQuote(request: QuoteRequest): Promise<void> {
    const mine = ++generation
    current = null
    activeAttempt = null
    if (!isSwapEnabled()) {
      fail(new SwapError('SWAP_DISABLED', 'requestQuote'))
      return
    }
    if (blockedByPending()) return
    set({ error: null, request, review: null, status: 'quoting', success: null })
    try {
      assertSwapEnabled('requestQuote')
      const w = currentWallet()
      const intent = createIntent({
        amountBase: request.amountBase,
        clusterId: w.clusterId,
        input: request.input,
        manualSlippageBps: request.slippageBps,
        output: request.output,
        wallet: w.address,
      })
      const context = deps.getContext()
      assertSufficientBalance(intent.input, intent.amountBase, context.balances)

      const order = await deps.jupiter.getOrder({
        amount: intent.amountBase,
        inputMint: intent.inputMint,
        outputMint: intent.outputMint,
        slippageBps: request.slippageBps,
        taker: intent.wallet,
      })
      if (mine !== generation) return // a newer request replaced this one
      const verified = await verify({ intent, loadLookupTables: (a) => deps.chain.getLookupTables(a), order })
      if (mine !== generation) return
      const fresh = deps.getContext()
      assertSpendCovered(intent, verified, fresh.balances)
      const review = buildReview({ context: fresh, order, requestedSlippageBps: request.slippageBps, verified })
      current = { intent, order, request, verified }
      set({ error: null, review, status: 'review' })
    } catch (error) {
      if (mine !== generation) return
      fail(error)
    }
  }

  // Review → wallet → Jupiter. Returns 'refreshed' when the quote was too old and a new one is now on screen
  // (nothing was signed), otherwise 'done'. Errors land in `state.error`; this method does not throw.
  async function confirmAndSign(): Promise<'done' | 'refreshed' | 'ignored'> {
    if (state.status !== 'review' || !current || !state.review) return 'ignored'
    const snap = current
    const review = state.review

    if (!review.canSwap) {
      fail(new SwapError(review.blockReason ?? 'PRICE_IMPACT_BLOCKED'), true)
      return 'done'
    }
    if (isQuoteStale(snap.order.receivedAtMs, deps.now())) {
      await requestQuote(snap.request)
      return 'refreshed'
    }

    generation++ // any late quote result is now irrelevant
    const attempt = ++attemptSeq
    activeAttempt = attempt
    try {
      assertSwapEnabled('confirmAndSign')
      const w = currentWallet()
      if (w.address !== snap.intent.wallet || w.clusterId !== snap.intent.clusterId)
        throw new SwapError('WRONG_CLUSTER', 'wallet or cluster changed since the quote')
    } catch (error) {
      activeAttempt = null
      fail(error, true)
      return 'done'
    }
    set({ error: null, status: 'awaiting-wallet' })

    let signed: Transaction
    try {
      assertSwapEnabled('signTransactions')
      signed = await deps.signTransactions(snap.verified.transaction)
    } catch (error) {
      if (activeAttempt !== attempt) return 'ignored' // reset or invalidated while the wallet was open
      activeAttempt = null
      fail(mapWalletError(error), true)
      return 'done'
    }

    // --- The wallet returned bytes. Re-check everything before anything leaves the phone (SW-05). ---
    const discard = (detail: string) => {
      activeAttempt = null
      current = null
      set({ error: toErrorState(new SwapError('SIGNED_DISCARDED', detail)), review: null, status: 'error' })
    }
    if (activeAttempt !== attempt) {
      // Reset or invalidated while the wallet was open: the signed bytes are dropped, not submitted.
      if ((state.status as SwapStatus) === 'awaiting-wallet') discard('attempt invalidated')
      return 'ignored'
    }

    let signedBase64: string
    let localSignature: string
    try {
      assertSignedMatchesVerified(signed, snap.verified, snap.intent.wallet)
      const sigBytes = signed.signatures[snap.intent.wallet as Address] as Uint8Array
      if (!(await verifySig(snap.intent.wallet, snap.verified.messageBytes, sigBytes)))
        verifyFail('SIG_INVALID', 'signature does not verify for the wallet')
      localSignature = signatureToBase58(sigBytes)
      signedBase64 = getBase64EncodedWireTransaction(signed)
    } catch (error) {
      activeAttempt = null
      fail(error, true)
      return 'done'
    }
    if (activeAttempt !== attempt) return 'ignored'
    if (isQuoteStale(snap.order.receivedAtMs, deps.now())) {
      discard('quote expired while the wallet was open')
      return 'done'
    }
    const w = deps.getWallet()
    if (w.address !== snap.intent.wallet || w.clusterId !== snap.intent.clusterId) {
      discard('wallet or cluster changed while the wallet was open')
      return 'done'
    }
    let blockhashValid = false
    try {
      blockhashValid = await deps.chain.isBlockhashValid(snap.verified.recentBlockhash)
    } catch {
      blockhashValid = false
    }
    if (activeAttempt !== attempt) return 'ignored'
    if (!blockhashValid || !isSwapEnabled()) {
      discard(blockhashValid ? 'swap disabled' : 'blockhash not confirmed valid')
      return 'done'
    }

    // --- Submit once. The identity is persisted first, so a crash or kill after the POST stays reconcilable. ---
    const pending: PendingSwap = {
      createdAtMs: deps.now(),
      executeHint: null,
      inAmount: snap.verified.inAmount.toString(),
      input: snap.intent.input,
      minOutAmount: snap.verified.minOutAmount.toString(),
      output: snap.intent.output,
      recentBlockhash: snap.verified.recentBlockhash,
      signature: localSignature,
      wallet: snap.intent.wallet,
    }
    deps.pendingStore.save(pending)
    activeAttempt = null
    current = null
    set({ pending, status: 'executing' })

    let outcome: ExecuteOutcome
    try {
      outcome = await deps.jupiter.execute({
        expectedSignature: localSignature,
        requestId: snap.order.requestId,
        signedTransaction: signedBase64,
      })
    } catch (error) {
      outcome = { code: null, hint: normalise(error).code, status: 'unconfirmed' }
    }

    if (outcome.status === 'confirmed') {
      settleSuccess(pending, 'execute')
      return 'done'
    }
    const withHint = { ...pending, executeHint: `${outcome.code ?? ''} ${outcome.hint}`.trim().slice(0, 120) }
    deps.pendingStore.save(withHint)
    set({
      error: toErrorState(new SwapError('PENDING', withHint.executeHint ?? undefined, localSignature)),
      pending: withHint,
      review: null,
      status: 'pending',
    })
    await reconcile()
    return 'done'
  }

  function settleSuccess(p: PendingSwap, source: SwapSuccess['source']) {
    deps.pendingStore.clear()
    set({
      error: null,
      pending: null,
      review: null,
      status: 'success',
      success: {
        explorerUrl: `${EXPLORER_TX_URL}${p.signature}`,
        minimumReceived: { base: BigInt(p.minOutAmount), symbol: p.output },
        paid: { base: BigInt(p.inAmount), symbol: p.input },
        signature: p.signature,
        source,
      },
    })
  }

  // Checks the persisted pending swap on mainnet once. Safe to call repeatedly (the UI polls while pending).
  async function reconcile(): Promise<void> {
    const p = deps.pendingStore.load()
    if (!p) return
    const result = await reconcilePending(p, deps.chain)
    if (deps.pendingStore.load()?.signature !== p.signature) return
    if (result === 'landed') settleSuccess(p, 'chain')
    else if (result === 'failed' || result === 'not-landed') {
      deps.pendingStore.clear()
      const code: SwapErrorCode = result === 'failed' ? 'EXECUTE_FAILED' : 'QUOTE_EXPIRED'
      set({
        error: toErrorState(
          new SwapError(code, p.executeHint ?? undefined, result === 'failed' ? p.signature : undefined),
        ),
        pending: null,
        status: 'error',
      })
    } else if (state.status !== 'pending') {
      set({
        error: toErrorState(new SwapError('PENDING', p.executeHint ?? undefined, p.signature)),
        pending: p,
        status: 'pending',
      })
    }
  }

  // Called when the wallet or cluster changes: a reviewed order or an open wallet request for the old identity is void.
  function invalidate() {
    if (state.status === 'quoting' || state.status === 'review') {
      generation++
      current = null
      set({ ...INITIAL })
    } else if (state.status === 'awaiting-wallet') {
      activeAttempt = null
      current = null
      set({
        error: toErrorState(new SwapError('SIGNED_DISCARDED', 'wallet or cluster changed')),
        review: null,
        status: 'error',
      })
    }
  }

  async function retryQuote(): Promise<void> {
    if (state.request) await requestQuote(state.request)
  }

  function reset() {
    generation++
    activeAttempt = null
    current = null
    if (state.status === 'executing') return // the submission in flight settles into success or pending by itself
    state = INITIAL
    listeners.forEach((l) => l())
    blockedByPending()
  }

  return {
    confirmAndSign,
    getState: () => state,
    invalidate,
    reconcile,
    requestQuote,
    reset,
    retryQuote,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export type SwapController = ReturnType<typeof createSwapController>
