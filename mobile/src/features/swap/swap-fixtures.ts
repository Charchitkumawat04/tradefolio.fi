// FIXTURES ONLY for the swap review design (ADR 0004 §4). No Jupiter call is made by this screen; the real client,
// transaction checks and MWA signing are T-A5-03. Amounts are round placeholders and are labelled on screen.

export type SwapState = 'ready' | 'quoting' | 'expired' | 'wallet' | 'declined' | 'failed' | 'success'

export interface FixtureQuote {
  payToken: 'SOL' | 'USDC'
  receiveToken: 'SOL' | 'USDC'
  payAmount: number
  payUsd: number
  receiveAmount: number
  minReceived: number
  priceImpactPct: number
  routeLabel: string
  jupiterFeeUsd: number
  networkFeeSol: number
  networkFeeUsd: number
  slippageBps: number | 'auto'
  quoteAgeS: number
  balance: number
  feeReserve: number
}

export const FIXTURE_QUOTE: FixtureQuote = {
  balance: 2,
  feeReserve: 0.01,
  jupiterFeeUsd: 0.05,
  minReceived: 99.5,
  networkFeeSol: 0.0001,
  networkFeeUsd: 0.01,
  payAmount: 1,
  payToken: 'SOL',
  payUsd: 100,
  priceImpactPct: 0.1,
  quoteAgeS: 12,
  receiveAmount: 100,
  receiveToken: 'USDC',
  routeLabel: 'SOL → USDC · 1 hop',
  slippageBps: 'auto',
}

export const FIXTURE_TX = 'fixture-signature-not-a-real-transaction'
