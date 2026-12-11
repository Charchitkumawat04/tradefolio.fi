import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { DISCLOSURE_OPEN_BY_DEFAULT, disclosureA11yState, nextExpanded } from './disclosure'

describe('Disclosure open/closed rule (T-A5-18)', () => {
  it('is closed by default', () => {
    expect(DISCLOSURE_OPEN_BY_DEFAULT).toBe(false)
  })

  it('a tap flips it, both ways', () => {
    expect(nextExpanded(false)).toBe(true)
    expect(nextExpanded(true)).toBe(false)
  })

  it('reports the state to screen readers', () => {
    expect(disclosureA11yState(true)).toEqual({ expanded: true })
    expect(disclosureA11yState(false)).toEqual({ expanded: false })
  })

  it('the primitive is a button that reports expanded and uses the pure rule', () => {
    const src = fs.readFileSync(path.resolve(__dirname, 'primitives.tsx'), 'utf8')
    const body = src.slice(src.indexOf('export function Disclosure'))
    expect(body).toContain('accessibilityRole="button"')
    expect(body).toContain('disclosureA11yState(')
    expect(body).toContain('nextExpanded(')
  })
})
