import { describe, expect, it } from 'vitest'

import { isOnOrigin, resolveApiOrigin } from './api-origin'

describe('resolveApiOrigin', () => {
  it('release: requires a configured https origin', () => {
    expect(resolveApiOrigin(undefined, false)).toBeNull()
    expect(resolveApiOrigin('', false)).toBeNull()
    expect(resolveApiOrigin('   ', false)).toBeNull()
    expect(resolveApiOrigin('https://api.tradefolio.fi', false)).toBe('https://api.tradefolio.fi')
    expect(resolveApiOrigin('https://api.tradefolio.fi/', false)).toBe('https://api.tradefolio.fi')
    expect(resolveApiOrigin(' HTTPS://API.TradeFolio.fi:8443 ', false)).toBe('https://api.tradefolio.fi:8443')
  })

  it('release: never plain http, not even to loopback', () => {
    expect(resolveApiOrigin('http://api.tradefolio.fi', false)).toBeNull()
    expect(resolveApiOrigin('http://localhost:8787', false)).toBeNull()
    expect(resolveApiOrigin('http://127.0.0.1:8787', false)).toBeNull()
    expect(resolveApiOrigin('http://10.0.2.2:8787', false)).toBeNull()
  })

  it('device-test release opt-in: phone loopback only, never a default, never another host', () => {
    expect(resolveApiOrigin('http://localhost:8787', false, true)).toBe('http://localhost:8787')
    expect(resolveApiOrigin('http://127.0.0.1:8787', false, true)).toBe('http://127.0.0.1:8787')
    expect(resolveApiOrigin(undefined, false, true)).toBeNull()
    expect(resolveApiOrigin('http://10.0.2.2:8787', false, true)).toBeNull()
    expect(resolveApiOrigin('http://api.tradefolio.fi', false, true)).toBeNull()
    expect(resolveApiOrigin('http://localhost.evil.example', false, true)).toBeNull()
    expect(resolveApiOrigin('http://192.168.1.20:8787', false, true)).toBeNull()
  })

  it('development: defaults to the local Worker and allows http only to local hosts', () => {
    expect(resolveApiOrigin(undefined, true)).toBe('http://localhost:8787')
    expect(resolveApiOrigin('http://localhost:8787', true)).toBe('http://localhost:8787')
    expect(resolveApiOrigin('http://127.0.0.1:8787/', true)).toBe('http://127.0.0.1:8787')
    expect(resolveApiOrigin('http://10.0.2.2:8787', true)).toBe('http://10.0.2.2:8787')
    expect(resolveApiOrigin('https://api.tradefolio.fi', true)).toBe('https://api.tradefolio.fi')
    expect(resolveApiOrigin('http://api.tradefolio.fi', true)).toBeNull()
    expect(resolveApiOrigin('http://localhost.evil.example', true)).toBeNull()
    expect(resolveApiOrigin('http://192.168.1.20:8787', true)).toBeNull()
  })

  it('rejects anything that is not a bare origin', () => {
    for (const bad of [
      'ftp://api.tradefolio.fi',
      'api.tradefolio.fi',
      '//api.tradefolio.fi',
      'https://user:pw@api.tradefolio.fi',
      'https://api.tradefolio.fi@evil.example',
      'https://api.tradefolio.fi/v1',
      'https://api.tradefolio.fi?x=1',
      'https://api.tradefolio.fi#x',
      'https://api tradefolio.fi',
      'https://-bad.example',
      'https://api.tradefolio.fi:0',
      'https://api.tradefolio.fi:99999',
      'https://api.tradefolio.fi:abc',
      'https://',
      'javascript:alert(1)',
    ]) {
      expect(resolveApiOrigin(bad, true), bad).toBeNull()
      expect(resolveApiOrigin(bad, false), bad).toBeNull()
    }
  })
})

describe('A08: EXPO_PUBLIC_API_ORIGIN_PIN', () => {
  const PIN = 'https://tradefolio-api.example.workers.dev'
  it('release: the configured origin must equal the pin exactly, or there is no origin', () => {
    expect(resolveApiOrigin(PIN, false, false, PIN)).toBe(PIN)
    expect(resolveApiOrigin(`${PIN}/`, false, false, ` ${PIN}/ `)).toBe(PIN) // same origin after normalizing both
    expect(resolveApiOrigin(PIN.toUpperCase(), false, false, PIN)).toBe(PIN)
    expect(resolveApiOrigin('https://tradefolio-api.example.workers.dev:8443', false, false, PIN)).toBeNull()
    expect(resolveApiOrigin('https://tradefolio-api.example.workers.dev.evil.example', false, false, PIN)).toBeNull()
    expect(resolveApiOrigin('https://api.tradefolio.fi', false, false, PIN)).toBeNull()
    expect(resolveApiOrigin(undefined, false, false, PIN)).toBeNull()
  })

  it('release: a pin that is not itself an https origin pins nothing usable (fails closed)', () => {
    for (const bad of ['http://tradefolio-api.example.workers.dev', 'not a url', 'https://x.example/path']) {
      expect(resolveApiOrigin('https://x.example', false, false, bad), bad).toBeNull()
      expect(resolveApiOrigin(bad, false, false, bad), bad).toBeNull()
    }
  })

  it('release: the loopback opt-in cannot get around a pin', () => {
    expect(resolveApiOrigin('http://localhost:8787', false, true, PIN)).toBeNull()
    expect(resolveApiOrigin('http://127.0.0.1:8787', false, true, PIN)).toBeNull()
  })

  it('an empty or blank pin is no pin; development ignores the pin', () => {
    expect(resolveApiOrigin('https://api.tradefolio.fi', false, false, '')).toBe('https://api.tradefolio.fi')
    expect(resolveApiOrigin('https://api.tradefolio.fi', false, false, '   ')).toBe('https://api.tradefolio.fi')
    expect(resolveApiOrigin('https://api.tradefolio.fi', false, false, undefined)).toBe('https://api.tradefolio.fi')
    expect(resolveApiOrigin(undefined, true, false, PIN)).toBe('http://localhost:8787')
  })
})

describe('isOnOrigin', () => {
  it('matches the exact origin only', () => {
    const o = 'https://api.tradefolio.fi'
    expect(isOnOrigin('https://api.tradefolio.fi/v1/x', o)).toBe(true)
    expect(isOnOrigin('https://api.tradefolio.fi', o)).toBe(true)
    expect(isOnOrigin('https://api.tradefolio.fi.evil.example/v1/x', o)).toBe(false)
    expect(isOnOrigin('https://evil.example/v1/x', o)).toBe(false)
    expect(isOnOrigin('http://api.tradefolio.fi/v1/x', o)).toBe(false)
  })
})
