// Swap state machine (ADR 0004 §3, T-A5-03 §5): idle -> quoting -> review -> awaiting-wallet -> executing -> success,
// with plain errors. All side effects (Jupiter, the wallet, the clock, balances) are injected, so the whole flow runs
// in unit tests without React Native. The React hook in use-swap.ts only wires real dependencies into this.
//
// Safety properties enforced here:
//  - nothing reaches the wallet without a verified transaction (verify.ts) for the exact order on screen;
//  - a quote older than 30 s is refreshed and shown again; it is never signed silently;
//  - a swap whose price impact is above 5% cannot be signed;
//  - MWA `signTransactions` is used (the app, not the wallet, submits through Jupiter), and the signed message must be
//    byte-identical to the verified one;
//  - /execute is called at most once per approved signature and never retried;
//  - every step moves the status synchronously first, so a double tap cannot start a second signature.

import { getBase64EncodedWireTransaction, type Transaction } from '@solana/kit'

import { isSwapError, SwapError, type SwapErrorCode } from './errors'
import { assertSwapEnabled } from './flags'
import type { ExecuteResult, JupiterClient, JupiterOrder } from './jupiter'
import { buildReview, isQuoteStale, assertSufficientBalance, type ReviewContext, type ReviewModel } from './review'
import { assertAllowedPair, TOKENS, type TokenSymbol } from './tokens'
import { assertSignedMatchesVerified, verifyOrderTransaction, type VerifiedTransaction } from './verify'
import { mapWalletError } from './wallet-errors'

export const MAINNET_CLUSTER_ID = 'solana:mainnet'
export const EXPLORER_TX_URL = 'https://explorer.solana.com/tx/'

export type SwapStatus = 'idle' | 'quoting' | 'review' | 'awaiting-wallet' | 'executing' | 'success' | 'error'

export interface QuoteRequest {
  input: TokenSymbol
  output: TokenSymbol
  amountBase: bigint
  slippageBps?: number // manual slippage in basis points, 1..100; omit for Jupiter's automatic setting
}

export interface SwapErrorState {
  code: SwapErrorCode
  message: string
  detail: string | undefined
  signature: string | undefined
}

export interface SwapSuccess {
  signature: string
  explorerUrl: string
  paid: { symbol: TokenSymbol; base: bigint }
  received: { symbol: TokenSymbol; base: bigint } // from Jupiter's execute result when it reports it, else the quote
  receivedFromExecute: boolean
}

export interface SwapState {
  status: SwapStatus
  request: QuoteRequest | null
  review: ReviewModel | null
  error: SwapErrorState | null
  success: SwapSuccess | null
}

export interface SwapDeps {
  jupiter: Pick<JupiterClient, 'getOrder' | 'execute'>
  getWallet: () => { address: string | null; clusterId: string | null }
  signTransactions: (transaction: Transaction) => Promise<Transaction>
  getContext: () => ReviewContext
  now: () => number
  verify?: typeof verifyOrderTransaction
}

const INITIAL: SwapState = { error: null, request: null, review: null, status: 'idle', success: null }

function toErrorState(error: SwapError): SwapErrorState {
  return { code: error.code, detail: error.detail, message: error.message, signature: error.signature }
}

function normalise(error: unknown): SwapError {
  if (isSwapError(error)) return error
  return new SwapError('WALLET_ERROR', error instanceof Error ? error.name : 'unknown')
}

export function createSwapController(deps: SwapDeps) {
  const verify = deps.verify ?? verifyOrderTransaction
  let state: SwapState = INITIAL
  let current: { order: JupiterOrder; verified: VerifiedTransaction; request: QuoteRequest } | null = null
  let generation = 0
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

  function requireWallet(): string {
    const w = deps.getWallet()
    if (!w.address) throw new SwapError('NOT_CONNECTED')
    // Swaps are mainnet-only (Jupiter has no devnet). The app cluster must be mainnet before any quote or signature.
    if (w.clusterId !== MAINNET_CLUSTER_ID) throw new SwapError('WRONG_CLUSTER', `app cluster ${String(w.clusterId)}`)
    return w.address
  }

  async function requestQuote(request: QuoteRequest): Promise<void> {
    const mine = ++generation
    current = null
    set({ error: null, request, review: null, status: 'quoting', success: null })
    try {
      assertSwapEnabled('requestQuote')
      const wallet = requireWallet()
      const { input, output } = assertAllowedPair(TOKENS[request.input].mint, TOKENS[request.output].mint)
      const context = deps.getContext()
      assertSufficientBalance(input.symbol, request.amountBase, context.balances)

      const order = await deps.jupiter.getOrder({
        amount: request.amountBase,
        inputMint: input.mint,
        outputMint: output.mint,
        slippageBps: request.slippageBps,
        taker: wallet,
      })
      if (mine !== generation) return // a newer request replaced this one
      const verified = await verify({ order, wallet })
      if (mine !== generation) return
      const review = buildReview({ context, order, requestedSlippageBps: request.slippageBps, verified })
      current = { order, request, verified }
      set({ error: null, review, status: 'review' })
    } catch (error) {
      if (mine !== generation) return
      fail(error)
    }
  }

  // Review -> wallet -> Jupiter. Returns 'refreshed' when the quote was too old and a new one is now on screen
  // (nothing was signed), otherwise 'done'. Errors land in `state.error`; this method does not throw.
  async function confirmAndSign(): Promise<'done' | 'refreshed' | 'ignored'> {
    if (state.status !== 'review' || !current || !state.review) return 'ignored'
    const snapshot = current
    const review = state.review

    if (!review.canSwap) {
      fail(new SwapError('PRICE_IMPACT_BLOCKED'), true)
      return 'done'
    }
    if (isQuoteStale(snapshot.order.receivedAtMs, deps.now())) {
      await requestQuote(snapshot.request)
      return 'refreshed'
    }

    generation++ // any late quote result is now irrelevant
    let wallet: string
    try {
      assertSwapEnabled('confirmAndSign')
      wallet = requireWallet()
    } catch (error) {
      fail(error, true)
      return 'done'
    }
    set({ error: null, status: 'awaiting-wallet' })

    let signed: Transaction
    try {
      assertSwapEnabled('signTransactions')
      signed = await deps.signTransactions(snapshot.verified.transaction)
    } catch (error) {
      fail(mapWalletError(error), true)
      return 'done'
    }

    let signedBase64: string
    try {
      assertSignedMatchesVerified(signed, snapshot.verified, wallet)
      signedBase64 = getBase64EncodedWireTransaction(signed)
    } catch (error) {
      fail(error, true)
      return 'done'
    }

    set({ status: 'executing' })
    let result: ExecuteResult
    try {
      // One call, no retry: a second POST could not be told apart from a duplicate submission.
      assertSwapEnabled('execute')
      result = await deps.jupiter.execute({ requestId: snapshot.order.requestId, signedTransaction: signedBase64 })
    } catch (error) {
      fail(error, true)
      return 'done'
    }

    const out = review.receive
    const reportedOut =
      result.totalOutputAmount && /^\d{1,30}$/.test(result.totalOutputAmount) ? BigInt(result.totalOutputAmount) : null
    const reportedIn =
      result.totalInputAmount && /^\d{1,30}$/.test(result.totalInputAmount) ? BigInt(result.totalInputAmount) : null
    current = null
    set({
      error: null,
      status: 'success',
      success: {
        explorerUrl: `${EXPLORER_TX_URL}${result.signature}`,
        paid: { base: reportedIn ?? review.pay.base, symbol: review.pay.symbol },
        received: { base: reportedOut ?? out.base, symbol: out.symbol },
        receivedFromExecute: reportedOut !== null,
        signature: result.signature,
      },
    })
    return 'done'
  }

  async function retryQuote(): Promise<void> {
    if (state.request) await requestQuote(state.request)
  }

  function reset() {
    generation++
    current = null
    state = INITIAL
    listeners.forEach((l) => l())
  }

  return {
    confirmAndSign,
    getState: () => state,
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
