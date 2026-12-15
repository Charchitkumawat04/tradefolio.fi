import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

// Phone finding (A0): the commit button sat under the floating tab bar until scrolled. The primary action of the kill
// switch, the capital commitment and the pay screen is pinned above the bar, as "Save plan" is (Screen's footer).
const src = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8')
const between = (s: string, open: string) => {
  const start = s.indexOf(open)
  return start < 0 ? '' : s.slice(start, s.indexOf('</PinnedFooter>', start))
}

describe('primary actions are pinned above the tab bar', () => {
  it('Screen takes a footer from any descendant through PinnedFooter', () => {
    const p = src('ui/primitives.tsx')
    expect(p).toMatch(/export function PinnedFooter/)
    expect(p).toMatch(/<FooterSlot\.Provider value=\{setPinned\}>/)
  })

  it.each([
    ['capital commit', 'features/capital/commit-screen.tsx', 'label={commitLabel}'],
    ['kill switch', 'features/capital/kill-switch-screen.tsx', 'label={`End journey ${n}`}'],
    ['pay', 'features/subscription/pay-screen.tsx', 'label={`Pay ${i.priceText}`}'],
  ])('%s: the button is inside <PinnedFooter>', (_name, file, label) => {
    const inside = between(src(file), '<PinnedFooter>')
    expect(inside).toContain(label)
  })
})
