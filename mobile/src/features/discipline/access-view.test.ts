import { describe, expect, it } from 'vitest'

import { keepTapState, showPlanOffer, startingChip } from './access-view'
import { samplePlan } from './store-fixtures'

// T-PD-08 A7: a user without access gets no plan-derived chip, hint or earlier check result; state is cleared when
// access is lost.

describe('T-PD-08 A7: nothing plan-derived for a user without access', () => {
  const plan = { plan: samplePlan(), savedAt: 1, version: 1 }

  it('the first chip follows the plan only with access; otherwise the default, as if there were no plan', () => {
    const open = startingChip('open', plan)
    expect(open).toBe(startingChip('open', plan))
    for (const a of ['locked', 'checking', 'sign_in'] as const) expect(startingChip(a, plan)).toBe(startingChip(a, null))
    expect(startingChip('locked', plan)).toBe(500)
  })

  it('the "write your plan" offer does not reveal whether a plan exists to a user without access', () => {
    expect(showPlanOffer('open', false, false)).toBe(true)
    expect(showPlanOffer('open', true, false)).toBe(false)
    for (const a of ['locked', 'checking', 'sign_in'] as const) {
      expect(showPlanOffer(a, false, false)).toBe(showPlanOffer(a, true, false))
    }
  })

  it('the ticks, the reason and the last check result are dropped when access is lost or the account changes', () => {
    const k = 'w|j|v|s'
    expect(keepTapState({ access: 'open', key: k }, { access: 'open', key: k })).toBe(true)
    expect(keepTapState({ access: 'open', key: k }, { access: 'locked', key: k })).toBe(false)
    expect(keepTapState({ access: 'open', key: k }, { access: 'checking', key: k })).toBe(false)
    expect(keepTapState({ access: 'open', key: k }, { access: 'open', key: 'other' })).toBe(false)
    expect(keepTapState({ access: 'locked', key: k }, { access: 'locked', key: k })).toBe(true)
  })
})
