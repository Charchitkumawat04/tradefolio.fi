import { describe, expect, it } from 'vitest'

import { entryRoute, FINISHED, finishRoute, LEARN_ROUTE } from './gate'

// T-PD-19: the mascot onboarding (/welcome) shows once, before the tabs, on a device that has not finished it; that
// includes a device that finished the earlier onboarding. Finishing it (Start or Skip) also finishes the earlier one.
describe('T-PD-19 first-run gate', () => {
  it('not finished: /welcome first, whatever the earlier onboarding says', () => {
    expect(entryRoute({ onboarded: false, onboardingV1Done: false })).toBe('/welcome')
    expect(entryRoute({ onboarded: true, onboardingV1Done: false })).toBe('/welcome')
  })

  it('finished: straight to Discover', () => {
    expect(entryRoute({ onboarded: true, onboardingV1Done: true })).toBe('/discover')
  })

  it('finishing sets both flags, so the earlier onboarding does not follow it', () => {
    expect(FINISHED).toEqual({ onboarded: true, onboardingV1Done: true })
    expect(entryRoute(FINISHED)).toBe('/discover')
  })

  it('T-PD-24: the earlier onboarding is removed; an older store without its flag goes to Discover', () => {
    expect(entryRoute({ onboarded: false, onboardingV1Done: true })).toBe('/discover')
  })

  it('T-PD-25: "Start with Learn" opens Play on its Learn view; "Look around" and Skip open Discover', () => {
    expect(finishRoute('learn')).toEqual({ params: { view: 'learn' }, pathname: '/play' })
    expect(finishRoute('learn')).toBe(LEARN_ROUTE)
    expect(finishRoute('look')).toBe('/discover')
    expect(finishRoute('skip')).toBe('/discover')
  })
})
