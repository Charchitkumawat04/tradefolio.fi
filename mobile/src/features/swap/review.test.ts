import { describe, expect, it } from 'vitest'

import { SwapError } from './errors'
import {
  assertSpendCovered,
  assertSufficientBalance,
  buildReview,
  checkPriceBound,
  FEE_RESERVE_LAMPORTS,
  impactLevel,
  isQuoteStale,
  presetAmount,
  QUOTE_MAX_AGE_MS,
  quoteAgeMs,
  resolveSlippage,
  SWAP_RISK,
  type Balances,
  type ReviewContext,
} from './review'
import { intentFor, orderOf, type RawOrder, rawSolUsdc, rawUsdcSol, recordedTables } from './test-utils'
import { TOKEN_ACCOUNT_RENT_LAMPORTS, verifyOrderTransaction } from './verify'

const BAL: Balances = { SOL: 2_000_000_000n, USDC: 50_000_000n }
// The recorded orders imply about 59.6–59.8 USD per SOL; 60 is within the price-bound tolerance of both.
const CTX: ReviewContext = { balances: BAL, signal: null, usdPerSol: 60 }

const verify = (raw: RawOrder, manualSlippageBps?: number) =>
  verifyOrderTransaction({
    intent: intentFor(raw, { manualSlippageBps }),
    loadLookupTables: recordedTables,
    order: orderOf(raw),
  })

describe('price impact thresholds (warn > 1%, block > 5%)', () => {
  it.each([
    [0, 'ok'],
    [0.99, 'ok'],
    [1, 'ok'], // not strictly above 1
    [1.01, 'warn'],
    [4.99, 'warn'],
    [5, 'warn'], // not strictly above 5
    [5.01, 'block'],
    [62, 'block'],
  ] as const)('%s%% → %s', (pct, level) => {
    expect(impactLevel(pct)).toBe(level)
  })

  it('a blocked swap cannot be signed (canSwap false)', async () => {
    const verified = await verify(rawSolUsdc)
    const hot = buildReview({ context: CTX, order: orderOf({ ...rawSolUsdc, priceImpact: -6.2 }), verified })
    expect(hot.impact).toBe('block')
    expect(hot.canSwap).toBe(false)
    expect(hot.blockReason).toBe('PRICE_IMPACT_BLOCKED')
    const warn = buildReview({ context: CTX, order: orderOf({ ...rawSolUsdc, priceImpact: 2 }), verified })
    expect(warn.impact).toBe('warn')
    expect(warn.canSwap).toBe(true)
  })
})

describe('quote age (refresh when older than 30 s)', () => {
  it('is stale only strictly after 30 s', () => {
    expect(QUOTE_MAX_AGE_MS).toBe(30_000)
    expect(isQuoteStale(1_000, 1_000 + 30_000)).toBe(false)
    expect(isQuoteStale(1_000, 1_000 + 30_001)).toBe(true)
    expect(isQuoteStale(1_000, 1_000)).toBe(false)
  })
  it('never reports a negative age', () => {
    expect(quoteAgeMs(5_000, 4_000)).toBe(0)
  })
})

describe('slippage', () => {
  it('is automatic unless the user chooses, and manual is capped at 1% (100 bps)', () => {
    expect(resolveSlippage()).toEqual({ bps: undefined, mode: 'auto' })
    expect(resolveSlippage(10)).toEqual({ bps: 10, mode: 'manual' })
    expect(resolveSlippage(100)).toEqual({ bps: 100, mode: 'manual' })
    for (const bad of [0, 101, 1000, -5, 0.5, Number.NaN]) {
      expect(() => resolveSlippage(bad)).toThrowError(SwapError)
    }
  })
})

describe('balance presets (25 / 50 / max minus a SOL fee reserve; never the signal)', () => {
  it('SOL: 25% and 50% of the balance, max = balance minus the reserve', () => {
    expect(FEE_RESERVE_LAMPORTS).toBe(10_000_000n)
    expect(presetAmount(25, 'SOL', BAL)).toBe(500_000_000n)
    expect(presetAmount(50, 'SOL', BAL)).toBe(1_000_000_000n)
    expect(presetAmount(100, 'SOL', BAL)).toBe(1_990_000_000n)
  })
  it('SOL: never spends into the reserve, and a tiny balance gives zero', () => {
    expect(presetAmount(50, 'SOL', { SOL: 12_000_000n, USDC: 0n })).toBe(2_000_000n)
    expect(presetAmount(25, 'SOL', { SOL: 12_000_000n, USDC: 0n })).toBe(2_000_000n) // capped to spendable
    expect(presetAmount(100, 'SOL', { SOL: 9_000_000n, USDC: 0n })).toBe(0n)
    expect(presetAmount(100, 'SOL', { SOL: null, USDC: null })).toBe(0n)
  })
  it('USDC: plain shares of the balance (fees are paid in SOL)', () => {
    expect(presetAmount(25, 'USDC', BAL)).toBe(12_500_000n)
    expect(presetAmount(100, 'USDC', BAL)).toBe(50_000_000n)
  })
})

describe('balance gate (before the quote)', () => {
  it('SOL payments must leave the fee reserve', () => {
    expect(() => assertSufficientBalance('SOL', 1_990_000_000n, BAL)).not.toThrow()
    expect(() => assertSufficientBalance('SOL', 1_990_000_001n, BAL)).toThrowError(/more SOL/) // fees, not "funds"
    expect(() => assertSufficientBalance('SOL', 2_000_000_001n, BAL)).toThrowError(/does not hold enough/)
  })
  it('USDC payments need the USDC and some SOL for fees', () => {
    expect(() => assertSufficientBalance('USDC', 50_000_000n, BAL)).not.toThrow()
    expect(() => assertSufficientBalance('USDC', 50_000_001n, BAL)).toThrowError(/does not hold enough/)
    expect(() => assertSufficientBalance('USDC', 1n, { SOL: 1_000n, USDC: 50_000_000n })).toThrowError(/more SOL/)
  })
  it('SW-02: refuses to quote against a balance that is not loaded (was: allowed)', () => {
    expect(() => assertSufficientBalance('SOL', 5n, { SOL: null, USDC: null })).toThrowError(
      expect.objectContaining({ code: 'BALANCE_UNAVAILABLE' }),
    )
    expect(() => assertSufficientBalance('USDC', 5n, { SOL: 1_000_000_000n, USDC: null })).toThrowError(
      expect.objectContaining({ code: 'BALANCE_UNAVAILABLE' }),
    )
  })
})

describe('SW-02: the decoded spend must fit the balance of the account actually debited', () => {
  const code = (fn: () => void) => {
    try {
      fn()
    } catch (e) {
      return (e as SwapError).code
    }
    return 'OK'
  }

  it('SOL input: wrap + reserve must fit, and fees + rent must fit in the reserve', async () => {
    const v = await verify(rawSolUsdc)
    const intent = intentFor(rawSolUsdc)
    expect(code(() => assertSpendCovered(intent, v, { SOL: 11_000_000n, USDC: 0n }))).toBe('OK')
    expect(code(() => assertSpendCovered(intent, v, { SOL: 10_999_999n, USDC: 0n }))).toBe('INSUFFICIENT_SOL_FEES')
    expect(code(() => assertSpendCovered(intent, v, { SOL: 999_999n, USDC: 0n }))).toBe('INSUFFICIENT_FUNDS')
    expect(code(() => assertSpendCovered(intent, v, { SOL: null, USDC: 0n }))).toBe('BALANCE_UNAVAILABLE')
    const hungry = { ...v, rentLamports: 3n * TOKEN_ACCOUNT_RENT_LAMPORTS + FEE_RESERVE_LAMPORTS }
    expect(code(() => assertSpendCovered(intent, hungry, BAL))).toBe('INSUFFICIENT_SOL_FEES')
  })

  it('USDC input: the canonical USDC account must hold the decoded input, SOL must cover fees', async () => {
    const v = await verify(rawUsdcSol)
    const intent = intentFor(rawUsdcSol)
    expect(code(() => assertSpendCovered(intent, v, { SOL: 20_000_000n, USDC: 100_000n }))).toBe('OK')
    expect(code(() => assertSpendCovered(intent, v, { SOL: 20_000_000n, USDC: 99_999n }))).toBe('INSUFFICIENT_FUNDS')
    expect(code(() => assertSpendCovered(intent, v, { SOL: 9_999_999n, USDC: 100_000n }))).toBe('INSUFFICIENT_SOL_FEES')
    expect(code(() => assertSpendCovered(intent, v, { SOL: 20_000_000n, USDC: null }))).toBe('BALANCE_UNAVAILABLE')
  })
})

describe('SW-03: independent price bound on the enforceable minimum', () => {
  it('passes within 3% of the backend price, fails beyond it, and is unavailable without a price', () => {
    // 0.001 SOL at 60 USD = 60,000 micro-USD; 3% tolerance floor = 58,200.
    const sol = (minOut: bigint, usd: number | null) =>
      checkPriceBound({ inAmount: 1_000_000n, input: 'SOL', minOutAmount: minOut, usdPerSol: usd })
    expect(sol(58_200n, 60)).toBe('ok')
    expect(sol(58_199n, 60)).toBe('failed')
    expect(sol(59_541n, null)).toBe('unavailable')
    expect(sol(59_541n, 0)).toBe('unavailable')
    expect(sol(59_541n, Number.NaN)).toBe('unavailable')
    // 0.1 USDC → SOL at 60 USD: minimum 1,616,667 lamports = 97,000 micro-USD.
    const usdc = (minOut: bigint) =>
      checkPriceBound({ inAmount: 100_000n, input: 'USDC', minOutAmount: minOut, usdPerSol: 60 })
    expect(usdc(1_616_667n)).toBe('ok')
    expect(usdc(1_600_000n)).toBe('failed')
  })

  it('blocks signing when the bound fails or no independent price is available', async () => {
    const order = orderOf(rawSolUsdc)
    const verified = await verify(rawSolUsdc)
    const cheap = buildReview({ context: { ...CTX, usdPerSol: 100 }, order, verified }) // minimum ≈ 59.5 USD/SOL
    expect(cheap.priceBound).toBe('failed')
    expect(cheap.blockReason).toBe('PRICE_BOUND_FAILED')
    expect(cheap.canSwap).toBe(false)
    const none = buildReview({ context: { ...CTX, usdPerSol: null }, order, verified })
    expect(none.blockReason).toBe('PRICE_BOUND_UNAVAILABLE')
    expect(none.canSwap).toBe(false)
  })
})

describe('buildReview from the recorded SOL→USDC order', () => {
  it('shows decoded pay, receive, minimum, fees and slippage (not Jupiter’s JSON), plus impact and route', async () => {
    const order = orderOf(rawSolUsdc, 7_000)
    const verified = await verify(rawSolUsdc)
    const r = buildReview({
      context: {
        ...CTX,
        signal: { grade: 'EVIDENCE_QUALIFIED', id: 's1', marketLabel: 'SOL', ruleName: 'Mean reversion' },
      },
      order,
      verified,
    })
    expect(r.pay).toMatchObject({ amount: '0.001', base: 1_000_000n, symbol: 'SOL' })
    expect(r.pay.usd).toBeCloseTo(0.06, 10) // 0.001 SOL at the supplied 60 USD
    expect(r.receive).toMatchObject({ amount: '0.059679', base: 59_679n, symbol: 'USDC' })
    expect(r.receive.usd).toBeCloseTo(0.059679, 10) // USDC valued at par
    expect(r.usdcAssumedAtPar).toBe(true)
    expect(r.minReceived).toMatchObject({ amount: '0.059541', base: 59_541n, symbol: 'USDC' })
    expect(r.priceImpactPct).toBeCloseTo(0.0435564, 6)
    expect(r.impact).toBe('ok')
    expect(r.priceBound).toBe('ok')
    expect(r.route).toBe('Meteora DLMM Pro → Raydium CLMM → PancakeSwap')
    expect(r.slippage).toEqual({ bps: 23, mode: 'auto' })
    // Jupiter fee: 2 bps (decoded) of the fee-mint side (SOL = the input here) = 200 lamports
    expect(r.jupiterFee).toMatchObject({ base: 200n, bps: 2, estimated: true, symbol: 'SOL' })
    // network fee = 5000 signature + 687 priority
    expect(r.networkFee).toMatchObject({ estimated: true, lamports: 5_687n, sol: '0.000005687' })
    expect(r.accountRent).toBeNull()
    expect(r.quoteReceivedAtMs).toBe(7_000)
    expect(r.riskLine).toBe(SWAP_RISK)
    expect(r.riskLine).toBe(
      'You are swapping real funds from your wallet. tradefolio.fi does not hold your funds and cannot reverse a swap.',
    )
    expect(r.signal).toMatchObject({ grade: 'EVIDENCE_QUALIFIED', noEdge: false })
    expect(r.canSwap).toBe(true)
  })

  it('USDC→SOL: the minimum shown is the decoded one net of the output-side fee, below Jupiter’s JSON', async () => {
    const order = orderOf(rawUsdcSol)
    const verified = await verify(rawUsdcSol)
    const r = buildReview({ context: CTX, order, verified })
    expect(r.minReceived.base).toBe(1_671_774n)
    expect(order.otherAmountThreshold).toBe(1_672_109n)
    expect(r.jupiterFee).toMatchObject({ bps: 2, symbol: 'SOL' })
  })

  it('flags a "No edge after costs" source signal so the screen can say so above the button', async () => {
    const order = orderOf(rawUsdcSol)
    const verified = await verify(rawUsdcSol)
    const r = buildReview({
      context: { ...CTX, signal: { grade: 'NO_EDGE', id: 's2', marketLabel: 'SOL', ruleName: 'Rule' } },
      order,
      verified,
    })
    expect(r.signal?.noEdge).toBe(true)
  })

  it('shows no USD for SOL amounts when the backend price is unavailable (never invents one)', async () => {
    const order = orderOf(rawSolUsdc)
    const verified = await verify(rawSolUsdc)
    const r = buildReview({ context: { ...CTX, usdPerSol: null }, order, verified })
    expect(r.pay.usd).toBeNull()
    expect(r.networkFee.usd).toBeNull()
    expect(r.receive.usd).not.toBeNull() // USDC at par
  })

  it('marks manual slippage when the user chose it', async () => {
    const order = orderOf(rawSolUsdc)
    const verified = await verify(rawSolUsdc, 50)
    expect(buildReview({ context: CTX, order, requestedSlippageBps: 50, verified }).slippage.mode).toBe('manual')
  })
})
