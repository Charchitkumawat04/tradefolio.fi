import { describe, expect, it } from 'vitest'

import fs from 'node:fs'
import path from 'node:path'

import { barHidden, guardedBarPress, panelOnScreen, showStickyBar, stickyBarVisible } from './bar-visibility'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

describe('render-time hiding (T-A5-16 BAR01)', () => {
  const geometry = { coveredBottom: 90, panelBottom: 1800, panelTop: 1500, scrollY: 1200, viewportH: 800 }

  it('the panel test alone says nothing about the bar: it is the panel on screen or not', () => {
    expect(panelOnScreen(geometry)).toBe(true)
    expect(panelOnScreen({ ...geometry, scrollY: 0 })).toBe(false)
    expect(panelOnScreen({ ...geometry, panelTop: null, panelBottom: null })).toBe(false)
    expect(panelOnScreen({ ...geometry, viewportH: 0 })).toBe(false)
  })

  it('ready with the panel on screen: hidden', () => {
    expect(barHidden('ready', true)).toBe(true)
  })

  it('ready with the panel off screen: shown', () => {
    expect(barHidden('ready', false)).toBe(false)
  })

  it('pending, signed out and unavailable are never hidden, whatever the panel state', () => {
    for (const kind of ['pending', 'signed_out', 'unavailable'] as const) {
      expect(barHidden(kind, true), kind).toBe(false)
      expect(barHidden(kind, false), kind).toBe(false)
    }
  })

  it('a hidden ready bar that turns pending is shown on that same render, with no scroll or metrics event', () => {
    // The retained state from the ready render: the panel was on screen, so the bar was hidden.
    const retainedPanelOnScreen = panelOnScreen(geometry)
    expect(barHidden('ready', retainedPanelOnScreen)).toBe(true)
    // Only the CTA kind changes (an order could not be confirmed). Nothing re-measured.
    expect(barHidden('pending', retainedPanelOnScreen)).toBe(false)
    // And back: when it is ready again the retained panel state hides it again.
    expect(barHidden('ready', retainedPanelOnScreen)).toBe(true)
  })

  it('stickyBarVisible agrees with the two parts for every kind', () => {
    for (const kind of ['ready', 'pending', 'signed_out', 'unavailable'] as const) {
      for (const scrollY of [0, 1200, 2400]) {
        const g = { ...geometry, scrollY }
        expect(stickyBarVisible({ ...g, kind }), `${kind} ${scrollY}`).toBe(!barHidden(kind, panelOnScreen(g)))
      }
    }
  })

  it('the screen derives hidden from the current CTA at render, not from a state set by an effect', () => {
    const src = read('src/features/signals/signal-screen.tsx')
    expect(src).toMatch(/barHidden\(cta\.kind,/)
    expect(src).not.toMatch(/kindRef/)
    expect(src).not.toMatch(/hidden=\{!barVisible\}/)
  })
})

describe('no bar at all when it cannot do anything (T-A5-19)', () => {
  it('unavailable (the signal is over): no bar', () => {
    expect(showStickyBar('unavailable')).toBe(false)
  })

  it('signed out, ready and pending keep the bar', () => {
    for (const kind of ['signed_out', 'ready', 'pending'] as const) expect(showStickyBar(kind), kind).toBe(true)
  })

  it('the screen passes no footer when the bar is not shown', () => {
    const src = read('src/features/signals/signal-screen.tsx')
    expect(src).toMatch(/footer=\{\s*showStickyBar\(cta\.kind\)\s*\?/)
    expect(src).toMatch(/:\s*undefined\s*\}/)
  })

  it('Screen gives the footer padding only while there is a footer', () => {
    const src = read('src/ui/primitives.tsx')
    expect(src).toMatch(/paddingBottom: 32 \+ \(footer \? footerH : 0\)/)
  })
})

describe('a hidden bar does nothing when pressed (T-A5-16 BAR02)', () => {
  it('runs the action when the bar is visible', () => {
    let calls = 0
    guardedBarPress(false, () => (calls += 1))
    expect(calls).toBe(1)
  })

  it('is a no-op when hidden, including a press that began while it was visible', () => {
    let calls = 0
    const press = () => guardedBarPress(hidden, () => (calls += 1))
    let hidden = false
    // the press begins while visible, the bar is then hidden (panel scrolled into view), the press ends
    hidden = true
    press()
    expect(calls).toBe(0)
  })

  it('the bar disables its button and checks hidden at press time', () => {
    const src = read('src/features/signals/signal-screen.tsx')
    expect(src).toMatch(/disabled=\{cta\.disabled \|\| hidden\}/)
    expect(src).toMatch(/guardedBarPress\(hiddenRef\.current/)
  })
})

describe('the footer lets touches through where the bar is not (T-A5-16)', () => {
  it('the absolute footer wrapper is box-none and still measures itself', () => {
    const src = read('src/ui/primitives.tsx')
    const wrapper = src.slice(src.indexOf('{footer ? ('), src.indexOf('{footer}') + 40)
    expect(wrapper).toContain('pointerEvents="box-none"')
    expect(wrapper).toContain('onLayout')
  })
})

// Viewport 800 tall, the bar covers the bottom 90, the order panel is 300 tall and starts at y = 1500.
const base = { coveredBottom: 90, panelBottom: 1800, panelTop: 1500, scrollY: 0, viewportH: 800 }

describe('sticky paper bar visibility (T-A5-13 item 1)', () => {
  it('is shown while the order panel is out of view, so there is one primary button', () => {
    expect(stickyBarVisible({ ...base, kind: 'ready' })).toBe(true)
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 600 })).toBe(true) // panel top 1500 is below 600+800-90
  })

  it('is hidden once the panel enters the visible area', () => {
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 800 })).toBe(false)
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 1200 })).toBe(false) // panel fills the middle
  })

  it('does not count the part of the viewport the bar itself covers', () => {
    // Panel top at 1500 is inside the viewport (scrollY 800 → 800..1600) but under the 90 px bar (visible to 1510)?
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 720 })).toBe(true) // visible area ends 1430
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 800 })).toBe(false) // visible area ends 1510
  })

  it('comes back when the panel has scrolled out of the top', () => {
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 1800 })).toBe(true)
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 2400 })).toBe(true)
  })

  it('keeps Order waiting · Check visible at all times (a status, not a duplicate)', () => {
    for (const scrollY of [0, 900, 1500, 2400])
      expect(stickyBarVisible({ ...base, kind: 'pending', scrollY })).toBe(true)
  })

  it('keeps the bar when the panel has no order button of its own (signed out, unavailable)', () => {
    expect(stickyBarVisible({ ...base, kind: 'signed_out', scrollY: 1200 })).toBe(true)
    expect(stickyBarVisible({ ...base, kind: 'unavailable', scrollY: 1200 })).toBe(true)
  })

  it('shows the bar until the panel and viewport have been measured', () => {
    expect(stickyBarVisible({ ...base, kind: 'ready', panelBottom: null, panelTop: null, scrollY: 1200 })).toBe(true)
    expect(stickyBarVisible({ ...base, kind: 'ready', scrollY: 1200, viewportH: 0 })).toBe(true)
  })
})
