import { describe, expect, it } from 'vitest'

import { APP_IDENTITY } from './app-identity'
import { parseSwapLink } from './deep-link'

describe('parseSwapLink', () => {
  it('recognises the swap link with or without parameters', () => {
    expect(parseSwapLink('tradefolio://discover/swap')).toEqual({})
    expect(parseSwapLink('tradefolio:///discover/swap')).toEqual({})
    expect(parseSwapLink('tradefolio://discover/swap/')).toEqual({})
    expect(parseSwapLink('tradefolio://discover/swap?market=SOL-USD-1H')).toEqual({ market: 'SOL-USD-1H' })
    expect(parseSwapLink('tradefolio://discover/swap?market=SOL-USD-1H&signal=abc_123')).toEqual({
      market: 'SOL-USD-1H',
      signal: 'abc_123',
    })
  })

  it('ignores every other link', () => {
    for (const u of [
      'tradefolio://discover',
      'tradefolio://profile/swap',
      'tradefolio://discover/swap/extra',
      'https://tradefolio.fi/discover/swap',
      'tradefolio://evil.example/discover/swap',
      '',
      null,
      undefined,
    ]) {
      expect(parseSwapLink(u as string)).toBeNull()
    }
  })

  it('drops parameters that are not what they should be', () => {
    expect(parseSwapLink('tradefolio://discover/swap?market=<script>&signal=../../x')).toEqual({})
    expect(parseSwapLink('tradefolio://discover/swap?market=sol&unknown=1&signal=')).toEqual({})
    expect(parseSwapLink('tradefolio://discover/swap?signal=' + 'a'.repeat(200))).toEqual({})
    expect(parseSwapLink('tradefolio://discover/swap?market=%E0%A4%A')).toEqual({})
  })
})

describe('wallet identity', () => {
  it('is tradefolio.fi, an https URI and a relative icon', () => {
    expect(APP_IDENTITY.name).toBe('tradefolio.fi')
    expect(APP_IDENTITY.uri).toBe('https://tradefolio.fi')
    expect(APP_IDENTITY.icon).not.toMatch(/^[a-z]+:/)
    expect(JSON.stringify(APP_IDENTITY)).not.toContain('mobile')
  })
})
