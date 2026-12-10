// Review model for the swap screen (ADR 0004 §4). Pure: turns a verified Jupiter order plus the wallet's balances,
// a USD price from our backend quote endpoint and the source signal into the numbers the screen shows, and decides
// whether the swap button may be enabled. No React or React Native imports.

import { SwapError } from './errors'
import type { SwapIntent } from './intent'
import { MAX_MANUAL_SLIPPAGE_BPS, type JupiterOrder } from './jupiter'
import { fromBaseUnits, TOKENS, tokenByMint, type SwapToken, type TokenSymbol } from './tokens'
import type { VerifiedTransaction } from './verify'

export const SWAP_RISK =
  'You are swapping real funds from your wallet. tradefolio.fi does not hold your funds and cannot reverse a swap.'

export const PRICE_IMPACT_WARN_PCT = 1
export const PRICE_IMPACT_BLOCK_PCT = 5
export const QUOTE_MAX_AGE_MS = 30_000
// Independent price bound (SW-03): the enforceable minimum, valued at tradefolio.fi's own SOL/USD quote, must be worth at
// least 97% of what is paid (1% max slippage + fees + spread + quote age). USDC is valued at $1.00 (flagged on screen).
export const PRICE_BOUND_TOLERANCE_BPS = 300
// Kept in the wallet by the "max" preset and required before any swap: covers the network fee and the one-off rent
// for a missing token account (0.00204 SOL), with room to spare.
export const FEE_RESERVE_LAMPORTS = 10_000_000n

export type PresetPercent = 25 | 50 | 100
export type ImpactLevel = 'ok' | 'warn' | 'block'

export interface Balances {
  SOL: bigint | null // lamports; null = not loaded yet
  USDC: bigint | null // base units (6 decimals) of the wallet's canonical USDC account, the one a swap debits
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
  priceBound: 'ok' | 'failed' | 'unavailable' // independent check against tradefolio.fi's SOL/USD quote
  canSwap: boolean
  blockReason: 'PRICE_IMPACT_BLOCKED' | 'PRICE_BOUND_FAILED' | 'PRICE_BOUND_UNAVAILABLE' | null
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
  if (token === null || sol === null) throw new SwapError('BALANCE_UNAVAILABLE') // never quote against an unknown balance
  if (symbol === 'SOL') {
    if (amountBase + FEE_RESERVE_LAMPORTS > token) {
      throw new SwapError(amountBase > token ? 'INSUFFICIENT_FUNDS' : 'INSUFFICIENT_SOL_FEES')
    }
    return
  }
  if (amountBase > token) throw new SwapError('INSUFFICIENT_FUNDS')
  if (sol < FEE_RESERVE_LAMPORTS) throw new SwapError('INSUFFICIENT_SOL_FEES')
}

// After verification (SW-02): the decoded spend, fees and rent must fit the balance of the account actually debited.
// SOL input: the wrap (= swap input) must leave the reserve, and fees + rent must fit inside that reserve.
// USDC input: the canonical USDC account must hold the decoded input; SOL must hold the reserve and cover fees + rent.
export function assertSpendCovered(intent: SwapIntent, verified: VerifiedTransaction, balances: Balances): void {
  const sol = balances.SOL
  const exposure = verified.signatureFeeLamports + verified.priorityFeeLamports + verified.rentLamports
  if (sol === null) throw new SwapError('BALANCE_UNAVAILABLE')
  if (intent.input === 'SOL') {
    if (verified.wrapLamports > sol) throw new SwapError('INSUFFICIENT_FUNDS')
    if (verified.wrapLamports + FEE_RESERVE_LAMPORTS > sol || exposure > FEE_RESERVE_LAMPORTS)
      throw new SwapError('INSUFFICIENT_SOL_FEES')
    return
  }
  const usdc = balances.USDC
  if (usdc === null) throw new SwapError('BALANCE_UNAVAILABLE')
  if (verified.inAmount > usdc) throw new SwapError('INSUFFICIENT_FUNDS')
  if (sol < FEE_RESERVE_LAMPORTS || exposure > sol) throw new SwapError('INSUFFICIENT_SOL_FEES')
}

// SW-03: does the enforceable minimum hold up against an independent price? Integer maths in micro-dollars.
export function checkPriceBound(args: {
  input: TokenSymbol
  inAmount: bigint
  minOutAmount: bigint
  usdPerSol: number | null
}): 'ok' | 'failed' | 'unavailable' {
  const { usdPerSol } = args
  if (usdPerSol === null || !Number.isFinite(usdPerSol) || usdPerSol <= 0) return 'unavailable'
  const microUsdPerSol = BigInt(Math.round(usdPerSol * 1_000_000))
  const lamportsToMicroUsd = (lamports: bigint) => (lamports * microUsdPerSol) / 1_000_000_000n
  // USDC base units are micro-dollars at par.
  const paid = args.input === 'SOL' ? lamportsToMicroUsd(args.inAmount) : args.inAmount
  const minimum = args.input === 'SOL' ? args.minOutAmount : lamportsToMicroUsd(args.minOutAmount)
  return minimum * 10_000n >= paid * BigInt(10_000 - PRICE_BOUND_TOLERANCE_BPS) ? 'ok' : 'failed'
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

// All consent figures (pay, quoted receive, minimum, slippage, platform fee) come from the DECODED transaction
// (VerifiedTransaction), not from Jupiter's JSON. Provider price impact is shown as advisory.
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
  const priceBound = checkPriceBound({
    inAmount: verified.inAmount,
    input: input.symbol,
    minOutAmount: verified.minOutAmount,
    usdPerSol: usd,
  })

  // Platform fee from the decoded instruction, on the side of its fee mint (rounded up: an estimate, never understated).
  const feeToken = (verified.feeMint && tokenByMint(verified.feeMint)) || output
  const feeSide = feeToken.mint === input.mint ? verified.inAmount : verified.quotedOutAmount
  const feeBase = (feeSide * BigInt(verified.platformFeeBps) + 9_999n) / 10_000n

  const networkLamports = verified.signatureFeeLamports + verified.priorityFeeLamports
  const sol = TOKENS.SOL
  const blockReason =
    priceBound === 'unavailable'
      ? ('PRICE_BOUND_UNAVAILABLE' as const)
      : priceBound === 'failed'
        ? ('PRICE_BOUND_FAILED' as const)
        : level === 'block'
          ? ('PRICE_IMPACT_BLOCKED' as const)
          : null

  return {
    accountRent:
      verified.rentLamports > 0n
        ? { lamports: verified.rentLamports, sol: fromBaseUnits(verified.rentLamports, sol) }
        : null,
    blockReason,
    canSwap: blockReason === null,
    impact: level,
    jupiterFee: { ...tokenAmount(feeToken, feeBase, usd), bps: verified.platformFeeBps, estimated: true },
    minReceived: tokenAmount(output, verified.minOutAmount, usd),
    networkFee: {
      estimated: true,
      lamports: networkLamports,
      sol: fromBaseUnits(networkLamports, sol),
      usd: usd === null ? null : Number(fromBaseUnits(networkLamports, sol)) * usd,
    },
    pay: tokenAmount(input, verified.inAmount, usd),
    priceBound,
    priceImpactPct: order.priceImpactPct,
    quoteReceivedAtMs: order.receivedAtMs,
    receive: tokenAmount(output, verified.quotedOutAmount, usd),
    requestId: order.requestId,
    riskLine: SWAP_RISK,
    route: order.routeLabels.length > 0 ? order.routeLabels.join(' → ') : `${input.symbol} → ${output.symbol}`,
    signal: context.signal ? { ...context.signal, noEdge: context.signal.grade === 'NO_EDGE' } : null,
    slippage: { bps: verified.slippageBps, mode: requestedSlippageBps === undefined ? 'auto' : 'manual' },
    usdcAssumedAtPar: input.symbol === 'USDC' || output.symbol === 'USDC',
  }
}
