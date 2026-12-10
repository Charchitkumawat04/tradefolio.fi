import { describe, expect, it } from 'vitest'

import { APP_IDENTITY } from './app-identity'
import { parseSwapLink, routeForSystemPath, swapHref, validMarket, validSignalId } from './deep-link'

describe('parseSwapLink', () => {
  it('recognises the swap link with or without parameters, as a URL or a path', () => {
    expect(parseSwapLink('tradefolio://discover/swap')).toEqual({})
    expect(parseSwapLink('tradefolio:///discover/swap')).toEqual({})
    expect(parseSwapLink('tradefolio://discover/swap/')).toEqual({})
    expect(parseSwapLink('/discover/swap')).toEqual({})
    expect(parseSwapLink('/discover/swap?market=SOL-USD-1H')).toEqual({ market: 'SOL-USD-1H' })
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
      'tradefolio://profile/wallet-actions',
      'tradefolio://profile/cluster',
      'https://tradefolio.fi/discover/swap',
      'tradefolio://evil.example/discover/swap',
      '/profile/cluster',
      '/(tabs)/discover/swap',
      '//discover/swap',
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

  it('drops a parameter given twice instead of choosing one', () => {
    expect(parseSwapLink('/discover/swap?market=SOL-USD-1H&market=BTC-USD-1H&signal=a')).toEqual({ signal: 'a' })
  })
})

describe('A10: routeForSystemPath is the allowlist at the router entry', () => {
  it('rebuilds the swap route from validated parameters only', () => {
    expect(routeForSystemPath('tradefolio://discover/swap?market=SOL-USD-1H&signal=abc:1&x=1')).toBe(
      '/discover/swap?market=SOL-USD-1H&signal=abc%3A1',
    )
    expect(routeForSystemPath('/discover/swap?market=bad&signal=%3Cscript%3E')).toBe('/discover/swap')
    expect(routeForSystemPath('tradefolio://discover/swap')).toBe('/discover/swap')
  })

  it('leaves a normal launch alone', () => {
    for (const p of ['/', '', 'tradefolio://', 'tradefolio:///', null, undefined]) {
      expect(routeForSystemPath(p)).toBe('/')
    }
  })

  it('sends every other path, including real routes of the app, to Discover', () => {
    for (const p of [
      'tradefolio://profile/wallet-actions',
      'tradefolio://profile/cluster',
      'tradefolio://play',
      '/profile/futures',
      '/onboarding',
      '/(tabs)/discover/swap?signal=a',
      'tradefolio://discover/signal/abc',
      'tradefolio://discover/swap/../profile/cluster',
      'https://evil.example/discover/swap',
      'javascript:alert(1)',
      'tradefolio://expo-development-client/?url=http://evil.example',
    ]) {
      expect(routeForSystemPath(p, false), p).toBe('/discover')
    }
  })

  it('lets only the dev-client launcher link through, and only in development', () => {
    const p = 'tradefolio://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081'
    expect(routeForSystemPath(p, true)).toBe(p)
    expect(routeForSystemPath(p, false)).toBe('/discover')
  })

  it('swapHref encodes what it is given', () => {
    expect(swapHref({})).toBe('/discover/swap')
    expect(swapHref({ market: 'SOL-USD-1H' })).toBe('/discover/swap?market=SOL-USD-1H')
  })
})

describe('A10: the swap screen validates its own parameters', () => {
  it('accepts a plain signal id and rejects arrays, objects and odd strings', () => {
    expect(validSignalId('abc_123:1.x-y')).toBe('abc_123:1.x-y')
    for (const v of [undefined, null, ['a'], { a: 1 }, '', 'a b', '<x>', 'a'.repeat(97), '../../x', 5]) {
      expect(validSignalId(v)).toBeUndefined()
    }
    expect(validMarket('SOL-USD-1H')).toBe('SOL-USD-1H')
    expect(validMarket('sol')).toBeUndefined()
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
