import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { TAB_STACK_SETTINGS } from './stack-header'

// Phone finding (A0): "How we test" on Discover pushes /profile/methodology. Without an anchor the Profile stack held
// only that screen: no back arrow, a Profile re-press had nothing to pop to, and Android back left for Discover. With
// `unstable_settings.anchor = 'index'` every tab stack keeps its root under a pushed screen, so the native back arrow
// shows, hardware back pops within the stack first, and the tab re-press (tabPress → popToTop) returns to the root.
const TABS = ['discover', 'play', 'diary', 'profile']
const layout = (tab: string) =>
  readFileSync(path.resolve(__dirname, `../app/(tabs)/${tab}/_layout.tsx`), 'utf8')

describe('every tab stack is anchored at its root', () => {
  it('the shared settings anchor the stack at index', () => {
    expect(TAB_STACK_SETTINGS).toEqual({ anchor: 'index' })
  })

  it.each(TABS)('%s/_layout exports unstable_settings = TAB_STACK_SETTINGS and declares index first', (tab) => {
    const src = layout(tab)
    expect(src).toMatch(/export const unstable_settings = TAB_STACK_SETTINGS/)
    expect(src.indexOf('<Stack.Screen name="index"')).toBeGreaterThan(-1)
  })
})
