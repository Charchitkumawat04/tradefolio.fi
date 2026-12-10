import { describe, expect, it } from 'vitest'

import { SwapError } from './errors'
import { assertAllowedMint, assertAllowedPair, fromBaseUnits, SOL_MINT, TOKENS, toBaseUnits, USDC_MINT } from './tokens'

describe('mint allow-list', () => {
  it('lists exactly native SOL (wSOL mint) and native USDC with their decimals', () => {
    expect(SOL_MINT).toBe('So11111111111111111111111111111111111111112')
    expect(USDC_MINT).toBe('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
    expect(Object.keys(TOKENS).sort()).toEqual(['SOL', 'USDC'])
    expect(TOKENS.SOL.decimals).toBe(9)
    expect(TOKENS.USDC.decimals).toBe(6)
  })

  it('accepts the pair in both directions', () => {
    expect(assertAllowedPair(SOL_MINT, USDC_MINT).output.symbol).toBe('USDC')
    expect(assertAllowedPair(USDC_MINT, SOL_MINT).output.symbol).toBe('SOL')
  })

  it.each([
    ['a foreign mint', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'],
    ['an empty string', ''],
    ['a lookalike of the USDC mint (one character changed)', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1w'],
    ['a non-string', 42],
    ['null', null],
  ])('rejects %s before any network call', (_name, mint) => {
    expect(() => assertAllowedMint(mint)).toThrowError(SwapError)
    try {
      assertAllowedMint(mint)
    } catch (e) {
      expect((e as SwapError).code).toBe('MINT_NOT_ALLOWED')
    }
  })

  it('rejects a pair where one side is foreign, or both sides are the same token', () => {
    expect(() => assertAllowedPair(SOL_MINT, 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263')).toThrowError(
      /only swaps SOL and USDC/,
    )
    expect(() => assertAllowedPair('DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', USDC_MINT)).toThrowError(SwapError)
    expect(() => assertAllowedPair(SOL_MINT, SOL_MINT)).toThrowError(SwapError)
  })
})

describe('amounts', () => {
  it('converts decimal strings to exact base units without floating point', () => {
    expect(toBaseUnits('1', TOKENS.SOL)).toBe(1_000_000_000n)
    expect(toBaseUnits('0.001', TOKENS.SOL)).toBe(1_000_000n)
    expect(toBaseUnits('0.1', TOKENS.USDC)).toBe(100_000n)
    expect(toBaseUnits('123456789.123456', TOKENS.USDC)).toBe(123_456_789_123_456n)
    expect(toBaseUnits('0.000000001', TOKENS.SOL)).toBe(1n)
  })

  it.each(['', '0', '0.0', '-1', '1e3', 'abc', '1.0000001', '1,5', ' '])('rejects %j for USDC', (text) => {
    expect(() => toBaseUnits(text, TOKENS.USDC)).toThrowError(SwapError)
  })

  it('formats base units back, trimming zeros', () => {
    expect(fromBaseUnits(1_500_000_000n, TOKENS.SOL)).toBe('1.5')
    expect(fromBaseUnits(59_679n, TOKENS.USDC)).toBe('0.059679')
    expect(fromBaseUnits(2_000_000n, TOKENS.USDC)).toBe('2')
    expect(fromBaseUnits(0n, TOKENS.SOL)).toBe('0')
    expect(fromBaseUnits(5_000n, TOKENS.SOL, 4)).toBe('0.000005')
  })
})
