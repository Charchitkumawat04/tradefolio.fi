import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { TABS } from '@/ui/icons.generated'

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8')

describe('floating glass tab bar (T-PD-11)', () => {
  const layout = read('app/(tabs)/_layout.tsx')
  const bar = read('ui/tab-bar.tsx')

  it('keeps the four tabs, their routes and their order', () => {
    const names = [...layout.matchAll(/name: '(\w+)', title: '(\w+)'/g)].map((m) => `${m[1]}:${m[2]}`)
    expect(names).toEqual(['discover:Discover', 'play:Play', 'diary:Diary', 'profile:Profile'])
  })

  it('has an outline and a filled icon for every tab, drawn in currentColor', () => {
    for (const n of ['discover', 'play', 'diary', 'profile'] as const) {
      expect(TABS[n]).toContain('stroke="currentColor"')
      expect(TABS[`${n}-fill`]).toContain('fill="currentColor"')
      expect(TABS[n]).toContain('viewBox="0 0 24 24"')
    }
  })

  it('keeps tab roles, labels and selected state, and 48 dp targets', () => {
    expect(bar).toContain('accessibilityRole="tablist"')
    expect(bar).toContain('accessibilityRole="tab"')
    expect(bar).toContain('accessibilityState={{ selected }}')
    expect(bar).toContain('accessibilityLabel={item.title}')
    expect(bar).toMatch(/minWidth: 48/)
    expect(bar).toMatch(/minHeight: (4[89]|[5-9]\d)/)
  })

  it('marks the selected tab by shape, not colour alone: filled icon, pill and weight', () => {
    expect(bar).toContain('filled={selected}')
    expect(bar).toContain('s.pill')
    expect(bar).toMatch(/fontFamily: selected \? font\.display : font\.displayMedium/)
  })

  it('respects reduced motion and falls back to a solid bar without blur', () => {
    expect(bar).toContain('useReducedMotion()')
    expect(bar).toContain('isReduceTransparencyEnabled')
    expect(bar).toContain("backgroundColor: blur ? 'transparent' : color.paper")
  })

  it('gives every tab screen room below its content, and lifts a pinned footer above the bar', () => {
    const prim = read('ui/primitives.tsx')
    expect(prim).toContain('useTabBarSpace()')
    expect(prim).toMatch(/paddingBottom: 32 \+ \(footer \? footerH : 0\) \+ bar/)
    expect(prim).toContain('bottom: bar,')
  })
})
