import { describe, expect, it } from 'vitest'

import { formFromPlan, parseNumber, planFromForm, samePlan } from './form'
import { EMPTY_PLAN } from './plan'
import { PLAN } from './test-fixtures'

// The My plan form keeps what the user typed as text; the plan is parsed from it on every change.

describe('parseNumber', () => {
  it('empty is null; commas and spaces are ignored; anything else that is not a number is NaN', () => {
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('  ')).toBeNull()
    expect(parseNumber('1,000.50')).toBe(1000.5)
    expect(parseNumber(' 5 ')).toBe(5)
    expect(parseNumber('5.')).toBe(5)
    expect(Number.isNaN(parseNumber('abc'))).toBe(true)
    expect(Number.isNaN(parseNumber('1.2.3'))).toBe(true)
  })
})

describe('form ⇄ plan', () => {
  it('round-trips a saved plan', () => {
    expect(planFromForm(formFromPlan(PLAN))).toEqual(PLAN)
  })

  it('an empty plan gives empty boxes', () => {
    const f = formFromPlan(EMPTY_PLAN)
    expect(f.capitalUsd).toBe('')
    expect(f.maxTradesPerDay).toBe('')
    expect(planFromForm(f)).toEqual(EMPTY_PLAN)
  })

  it('a typed value that is not a number reaches planProblems as not a number', () => {
    const p = planFromForm({ ...formFromPlan(PLAN), capitalUsd: 'abc' })
    expect(Number.isNaN(p.capitalUsd)).toBe(true)
  })
})

describe('samePlan', () => {
  it('ignores blank rules and whitespace in rules, as a save would', () => {
    expect(samePlan(PLAN, { ...PLAN, rules: [...PLAN.rules, { id: 'x', text: '  ' }] })).toBe(true)
    expect(samePlan(PLAN, { ...PLAN, maxTradesPerDay: 2 })).toBe(false)
  })

  it('nothing saved yet: an untouched empty form is "unchanged"', () => {
    expect(samePlan(null, EMPTY_PLAN)).toBe(true)
    expect(samePlan(null, { ...EMPTY_PLAN, capitalUsd: 1 })).toBe(false)
  })
})
