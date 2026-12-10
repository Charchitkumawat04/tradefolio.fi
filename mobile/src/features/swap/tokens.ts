// Mint allow-list for in-app swaps (ADR 0004 §2, P0): native SOL and native USDC only. Anything else is rejected
// before any network call and checked again before signing. No React or React Native imports: pure logic.

import { SwapError } from './errors'

export const SOL_MINT = 'So11111111111111111111111111111111111111112' // wrapped SOL mint, used by Jupiter for native SOL
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

export type TokenSymbol = 'SOL' | 'USDC'

export interface SwapToken {
  symbol: TokenSymbol
  mint: string
  decimals: number
}

export const TOKENS: Readonly<Record<TokenSymbol, SwapToken>> = Object.freeze({
  SOL: Object.freeze({ decimals: 9, mint: SOL_MINT, symbol: 'SOL' as const }),
  USDC: Object.freeze({ decimals: 6, mint: USDC_MINT, symbol: 'USDC' as const }),
})

export function tokenByMint(mint: unknown): SwapToken | undefined {
  if (typeof mint !== 'string') return undefined
  return mint === SOL_MINT ? TOKENS.SOL : mint === USDC_MINT ? TOKENS.USDC : undefined
}

export function assertAllowedMint(mint: unknown): SwapToken {
  const token = tokenByMint(mint)
  if (!token) throw new SwapError('MINT_NOT_ALLOWED', typeof mint === 'string' ? mint.slice(0, 64) : undefined)
  return token
}

// Both mints must be listed and the pair must be SOL <-> USDC (never the same token on both sides).
export function assertAllowedPair(inputMint: unknown, outputMint: unknown): { input: SwapToken; output: SwapToken } {
  const input = assertAllowedMint(inputMint)
  const output = assertAllowedMint(outputMint)
  if (input.mint === output.mint) throw new SwapError('MINT_NOT_ALLOWED', 'same token on both sides')
  return { input, output }
}

const DECIMAL = /^(\d+)(?:\.(\d*))?$/

// Decimal string -> integer base units. No floating point. Throws INVALID_AMOUNT on anything that is not an exact,
// positive amount with at most `decimals` fractional digits.
export function toBaseUnits(amount: string, token: SwapToken): bigint {
  const match = typeof amount === 'string' ? DECIMAL.exec(amount.trim()) : null
  if (!match) throw new SwapError('INVALID_AMOUNT')
  const whole = match[1] ?? '0'
  const frac = match[2] ?? ''
  if (frac.length > token.decimals) throw new SwapError('INVALID_AMOUNT')
  const base =
    BigInt(whole) * 10n ** BigInt(token.decimals) +
    BigInt((frac + '0'.repeat(token.decimals)).slice(0, token.decimals) || '0')
  if (base <= 0n) throw new SwapError('INVALID_AMOUNT')
  return base
}

// Integer base units -> decimal string, trimmed of trailing zeros (at least `minFraction` digits kept).
export function fromBaseUnits(base: bigint, token: SwapToken, minFraction = 0): string {
  const negative = base < 0n
  const abs = negative ? -base : base
  const scale = 10n ** BigInt(token.decimals)
  const whole = (abs / scale).toString()
  let frac = (abs % scale).toString().padStart(token.decimals, '0')
  frac = frac.replace(/0+$/, '')
  while (frac.length < minFraction) frac += '0'
  return `${negative ? '-' : ''}${whole}${frac ? `.${frac}` : ''}`
}
