// Review model for the swap screen (ADR 0004 §4). Pure: turns a verified Jupiter order plus the wallet's balances,
// a USD price from our backend quote endpoint and the source signal into the numbers the screen shows, and decides
// whether the swap button may be enabled. No React or React Native imports.

import { SwapError } from './errors'
import { MAX_MANUAL_SLIPPAGE_BPS, type JupiterOrder } from './jupiter'
import { fromBaseUnits, SOL_MINT, TOKENS, tokenByMint, type SwapToken, type TokenSymbol } from './tokens'
import type { VerifiedTransaction } from './verify'

export const SWAP_RISK =
  'You are swapping real funds from your wallet. tradefolio.fi does not hold your funds and cannot reverse a swap.'

export const PRICE_IMPACT_WARN_PCT = 1
export const PRICE_IMPACT_BLOCK_PCT = 5
export const QUOTE_MAX_AGE_MS = 30_000
// Kept in the wallet by the "max" preset and required before any swap: covers the network fee and the one-off rent
// for a missing token account (0.00204 SOL), with room to spare.
export const FEE_RESERVE_LAMPORTS = 10_000_000n

export type PresetPercent = 25 | 50 | 100
export type ImpactLevel = 'ok' | 'warn' | 'block'

export interface Balances {
  SOL: bigint | null // lamports; null = not loaded yet
  USDC: bigint | null // base units (6 decimals)
}

export interface SignalRef {
  id: string
  ruleName: string
  marketLabel: string
  grade: string // evidence grade key from ADR 0003 (EVIDENCE_QUALIFIED, NO_EDGE, ...)
}

export interface ReviewContext {
  balances: Balances
  usdPerSol: number | null // from the backend quote endpoint; null when unavailable (then USD is simply not shown)
  signal: SignalRef | null
}

export interface TokenAmount {
  symbol: TokenSymbol
  base: bigint
  amount: string // exact decimal string
  usd: number | null
}

export interface ReviewModel {
  pay: TokenAmount
  receive: TokenAmount
  minReceived: TokenAmount
  priceImpactPct: number
  impact: ImpactLevel
  route: string
  jupiterFee: TokenAmount & { bps: number; estimated: true }
  networkFee: { lamports: bigint; sol: string; usd: number | null; estimated: true }
  accountRent: { lamports: bigint; sol: string } | null // a one-off cost when a token account must be created
  slippage: { mode: 'auto' | 'manual'; bps: number }
  quoteReceivedAtMs: number
  requestId: string
  signal: (SignalRef & { noEdge: boolean }) | null
  usdcAssumedAtPar: boolean
  riskLine: string
  canSwap: boolean
  blockReason: 'PRICE_IMPACT_BLOCKED' | null
}

export function resolveSlippage(manualBps?: number): { mode: 'auto' | 'manual'; bps: number | undefined } {
  if (manualBps === undefined) return { bps: undefined, mode: 'auto' }
  if (!Number.isInteger(manualBps) || manualBps < 1 || manualBps > MAX_MANUAL_SLIPPAGE_BPS)
    throw new SwapError('SLIPPAGE_INVALID')
  return { bps: manualBps, mode: 'manual' }
}

export function impactLevel(priceImpactPct: number): ImpactLevel {
  if (priceImpactPct > PRICE_IMPACT_BLOCK_PCT) return 'block'
  if (priceImpactPct > PRICE_IMPACT_WARN_PCT) return 'warn'
  return 'ok'
}

export function quoteAgeMs(receivedAtMs: number, nowMs: number): number {
  return Math.max(0, nowMs - receivedAtMs)
}

// Strictly older than 30 s: the quote is refreshed (and shown again) before anything is signed.
export function isQuoteStale(receivedAtMs: number, nowMs: number): boolean {
  return quoteAgeMs(receivedAtMs, nowMs) > QUOTE_MAX_AGE_MS
}

// Presets are a share of the wallet's balance, never of the signal (ADR 0004 §4). For SOL, "max" is the balance minus
// the fee reserve and 25% / 50% are capped to that same spendable amount. Returns 0n when nothing can be spent.
export function presetAmount(percent: PresetPercent, symbol: TokenSymbol, balances: Balances): bigint {
  const balance = balances[symbol]
  if (balance === null || balance <= 0n) return 0n
  if (symbol === 'USDC') return (balance * BigInt(percent)) / 100n
  const spendable = balance > FEE_RESERVE_LAMPORTS ? balance - FEE_RESERVE_LAMPORTS : 0n
  if (percent === 100) return spendable
  const share = (balance * BigInt(percent)) / 100n
  return share > spendable ? spendable : share
}

// Balance gate before quoting or signing. SOL payments must leave the fee reserve; USDC payments still need SOL for fees.
export function assertSufficientBalance(symbol: TokenSymbol, amountBase: bigint, balances: Balances): void {
  const sol = balances.SOL
  const token = balances[symbol]
  if (token === null || sol === null) return // not loaded: the wallet and Jupiter will still refuse an unfunded swap
  if (symbol === 'SOL') {
    if (amountBase + FEE_RESERVE_LAMPORTS > token) {
      throw new SwapError(amountBase > token ? 'INSUFFICIENT_FUNDS' : 'INSUFFICIENT_SOL_FEES')
    }
    return
  }
  if (amountBase > token) throw new SwapError('INSUFFICIENT_FUNDS')
  if (sol < FEE_RESERVE_LAMPORTS) throw new SwapError('INSUFFICIENT_SOL_FEES')
}

function usdOf(symbol: TokenSymbol, base: bigint, usdPerSol: number | null): number | null {
  const token = TOKENS[symbol]
  const units = Number(fromBaseUnits(base, token))
  if (!Number.isFinite(units)) return null
  if (symbol === 'USDC') return units // USD-pegged stablecoin: valued at par, flagged in the model
  return usdPerSol === null ? null : units * usdPerSol
}

function tokenAmount(token: SwapToken, base: bigint, usdPerSol: number | null): TokenAmount {
  return { amount: fromBaseUnits(base, token), base, symbol: token.symbol, usd: usdOf(token.symbol, base, usdPerSol) }
}

export function buildReview(args: {
  order: JupiterOrder
  verified: VerifiedTransaction
  context: ReviewContext
  requestedSlippageBps?: number // set only when the user chose a manual slippage; otherwise Jupiter's automatic one
}): ReviewModel {
  const { order, verified, context, requestedSlippageBps } = args
  const input = tokenByMint(order.inputMint)
  const output = tokenByMint(order.outputMint)
  if (!input || !output) throw new SwapError('MINT_NOT_ALLOWED')

  const usd = context.usdPerSol
  const level = impactLevel(order.priceImpactPct)

  // Jupiter's fee: feeBps of the fee-mint side. Computed here from the order, so it is labelled as an estimate.
  const feeToken = tokenByMint(order.feeMint ?? '') ?? (order.feeMint === SOL_MINT ? TOKENS.SOL : output)
  const feeSide = feeToken.mint === input.mint ? order.inAmount : order.outAmount
  const feeBase = (feeSide * BigInt(Math.round(order.feeBps))) / 10_000n

  const networkLamports = verified.signatureFeeLamports + verified.priorityFeeLamports
  const sol = TOKENS.SOL

  return {
    accountRent:
      verified.rentLamports > 0n
        ? { lamports: verified.rentLamports, sol: fromBaseUnits(verified.rentLamports, sol) }
        : null,
    blockReason: level === 'block' ? 'PRICE_IMPACT_BLOCKED' : null,
    canSwap: level !== 'block',
    impact: level,
    jupiterFee: { ...tokenAmount(feeToken, feeBase, usd), bps: order.feeBps, estimated: true },
    minReceived: tokenAmount(output, order.otherAmountThreshold, usd),
    networkFee: {
      estimated: true,
      lamports: networkLamports,
      sol: fromBaseUnits(networkLamports, sol),
      usd: usd === null ? null : Number(fromBaseUnits(networkLamports, sol)) * usd,
    },
    pay: tokenAmount(input, order.inAmount, usd),
    priceImpactPct: order.priceImpactPct,
    quoteReceivedAtMs: order.receivedAtMs,
    receive: tokenAmount(output, order.outAmount, usd),
    requestId: order.requestId,
    riskLine: SWAP_RISK,
    route: order.routeLabels.length > 0 ? order.routeLabels.join(' → ') : `${input.symbol} → ${output.symbol}`,
    signal: context.signal ? { ...context.signal, noEdge: context.signal.grade === 'NO_EDGE' } : null,
    slippage: { bps: order.slippageBps, mode: requestedSlippageBps === undefined ? 'auto' : 'manual' },
    usdcAssumedAtPar: input.symbol === 'USDC' || output.symbol === 'USDC',
  }
}
