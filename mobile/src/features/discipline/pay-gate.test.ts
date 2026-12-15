import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { diaryAccess } from './access'

// T-PD-10 (EL): a release build with EXPO_PUBLIC_DIARY_PAYWALL off shows no route to the pay screen.

const SRC = path.resolve(__dirname, '../..')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : []
  })
}
const rel = (p: string) => path.relative(SRC, p).split(path.sep).join('/')
const read = (r: string) => readFileSync(path.join(SRC, r), 'utf8')

describe('T-PD-10: with the diary paywall off there is no route to the pay screen', () => {
  it('flag off: every user is open, so the locked screen and its pay buttons never render', () => {
    for (const signedIn of [true, false])
      for (const entitlement of [
        undefined,
        'error' as const,
        { active: false, until: null },
        { active: true, until: 1 },
      ])
        expect(diaryAccess({ entitlement, nowSec: 100, paywall: false, signedIn })).toBe('open')
  })

  it('only the known places push the pay route, and each is gated', () => {
    const pushers = files(SRC)
      .filter((f) => /router\.(push|replace)\((PAY_ROUTE|'\/play\/pay')/.test(readFileSync(f, 'utf8')))
      .map(rel)
      .sort()
    expect(pushers).toEqual([
      'features/discipline/check-preview.tsx', // development only (the route is registered under __DEV__)
      'features/discipline/paywall.tsx', // DiaryLocked: rendered only when access is not open, i.e. the flag is on
      'features/subscription/paywall-offer.tsx', // PaywallOffer (inside DiaryLocked) and PlanAccessRow (gated below)
    ])
  })

  it('Profile shows the "Plan and diary" row only with the flag on', () => {
    expect(read('features/profile/profile-screen.tsx')).toMatch(/PAYWALL \? <PlanAccessRow/)
  })

  it('the pay route itself, opened by a link, sends the user away when the flag is off', () => {
    expect(read('app/(tabs)/play/pay.tsx')).toMatch(/if \(!PAYWALL\) return <Redirect href="\/play" \/>/)
  })
})
