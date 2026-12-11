import { describe, expect, it } from 'vitest'

import { FACT_STACK_OVER, factStacked } from './fact-layout'

describe('Fact rows (T-A5-13 item 3)', () => {
  it('keeps short values on the label row', () => {
    expect(factStacked('627 (331 non-overlapping)')).toBe(false)
    expect(factStacked('the stop counts first')).toBe(false)
    expect(factStacked('x'.repeat(FACT_STACK_OVER))).toBe(false)
  })

  it('stacks a value longer than one line under its label', () => {
    expect(factStacked('Not measured — the rule was not selected, so its final test was never run.')).toBe(true)
    expect(factStacked('x'.repeat(FACT_STACK_OVER + 1))).toBe(true)
  })
})
