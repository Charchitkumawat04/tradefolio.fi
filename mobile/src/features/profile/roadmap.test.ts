import { describe, expect, it } from 'vitest'

import { PROFILE_FEATURES, ROADMAP } from './roadmap'

describe('features that do not work in this build (T-A5-12 item 24)', () => {
  it('are switched off in Profile, not deleted', () => {
    expect(PROFILE_FEATURES).toEqual({ connectApps: false, futuresRow: false, notifications: false })
  })

  it('are listed once, each marked Not in this build', () => {
    expect(ROADMAP.map((r) => r.title)).toEqual([
      'Signal alerts',
      'Futures view',
      'Connect your trading apps',
      'In-app swap',
    ])
    for (const r of ROADMAP) expect(r.status).toBe('Not in this build')
  })

  it('says the swap is in security review, and names no third-party app', () => {
    const swap = ROADMAP.find((r) => r.id === 'swap')!
    expect(swap.detail).toMatch(/security review/i)
    const all = ROADMAP.map((r) => `${r.title} ${r.detail}`).join(' ')
    expect(all).not.toMatch(/phantom|solflare|binance|coinbase|kraken|jupiter|okx|bybit/i)
  })
})
