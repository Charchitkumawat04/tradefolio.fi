import { describe, expect, it } from 'vitest'

import { diaryAccess, paywallOn } from './access'

// T-PD-01 criterion 12: EXPO_PUBLIC_DIARY_PAYWALL off → plan and diary open; on → they need an active entitlement.

describe('paywallOn', () => {
  it('only an explicit on value turns it on', () => {
    expect(paywallOn(undefined)).toBe(false)
    expect(paywallOn('')).toBe(false)
    expect(paywallOn('0')).toBe(false)
    expect(paywallOn('false')).toBe(false)
    expect(paywallOn('1')).toBe(true)
    expect(paywallOn('true')).toBe(true)
    expect(paywallOn('on')).toBe(true)
  })
})

describe('diaryAccess', () => {
  const now = 1_000_000
  it('flag off: open, whatever the entitlement', () => {
    expect(diaryAccess({ entitlement: undefined, nowSec: now, paywall: false, signedIn: false })).toBe('open')
  })

  it('flag on and signed out: needs sign-in', () => {
    expect(diaryAccess({ entitlement: undefined, nowSec: now, paywall: true, signedIn: false })).toBe('sign_in')
  })

  it('flag on: checking while the answer is not in, locked on an error or no entitlement', () => {
    expect(diaryAccess({ entitlement: undefined, nowSec: now, paywall: true, signedIn: true })).toBe('checking')
    expect(diaryAccess({ entitlement: 'error', nowSec: now, paywall: true, signedIn: true })).toBe('locked')
    expect(diaryAccess({ entitlement: { active: false, until: null }, nowSec: now, paywall: true, signedIn: true })).toBe(
      'locked',
    )
  })

  it('flag on: open only while the entitlement is active and not past its end', () => {
    expect(diaryAccess({ entitlement: { active: true, until: now + 10 }, nowSec: now, paywall: true, signedIn: true })).toBe(
      'open',
    )
    expect(diaryAccess({ entitlement: { active: true, until: now - 1 }, nowSec: now, paywall: true, signedIn: true })).toBe(
      'locked',
    )
    expect(diaryAccess({ entitlement: { active: true, until: null }, nowSec: now, paywall: true, signedIn: true })).toBe(
      'open',
    )
  })
})
