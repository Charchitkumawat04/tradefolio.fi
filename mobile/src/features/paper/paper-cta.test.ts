import { describe, expect, it } from 'vitest'

import { paperCta } from './paper-cta'

const ok = { ok: true } as const
const pending = { intent: 'x', key: 'k' } as never

describe('sticky paper-trade bar (T-A5-12 item 13)', () => {
  it('signed out: asks to sign in, naming the plan the segment shows', () => {
    const s = paperCta({ eligible: ok, pending: null, plan: 2, planCount: 2, signedIn: false })
    expect(s).toMatchObject({ action: 'sign_in', disabled: false, kind: 'signed_out', label: 'Paper-trade plan 2' })
  })

  it('signed in: opens the order panel for the selected plan', () => {
    const s = paperCta({ eligible: ok, pending: null, plan: 1, planCount: 2, signedIn: true })
    expect(s).toMatchObject({ action: 'open_order', disabled: false, kind: 'ready', label: 'Paper-trade plan 1' })
  })

  it('signed in with an order waiting: shows Order waiting · Check instead, and goes to the check', () => {
    const s = paperCta({ eligible: ok, pending, plan: 1, planCount: 2, signedIn: true })
    expect(s).toMatchObject({ action: 'open_order', kind: 'pending', label: 'Order waiting · Check' })
  })

  it('the waiting order wins over a plan that is no longer tradeable', () => {
    const s = paperCta({
      eligible: { ok: false, why: 'The time limit has passed.' },
      pending,
      plan: 1,
      planCount: 2,
      signedIn: true,
    })
    expect(s.kind).toBe('pending')
  })

  it('is disabled while the saved order is still being read', () => {
    const s = paperCta({ eligible: ok, pending: undefined, plan: 1, planCount: 2, signedIn: true })
    expect(s).toMatchObject({ disabled: true, kind: 'ready' })
  })

  it('says why when the plan cannot be paper-traded, and offers no action', () => {
    const s = paperCta({
      eligible: { ok: false, why: 'The time limit has passed.' },
      pending: null,
      plan: 1,
      planCount: 2,
      signedIn: true,
    })
    expect(s).toMatchObject({ action: 'none', disabled: true, kind: 'unavailable', note: 'The time limit has passed.' })
  })

  it('does not number a single plan', () => {
    const s = paperCta({ eligible: ok, pending: null, plan: 1, planCount: 1, signedIn: true })
    expect(s.label).toBe('Paper-trade this plan')
  })
})
