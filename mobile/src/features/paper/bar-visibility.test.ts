import { describe, expect, it } from 'vitest'

import { stickyBarVisible } from './bar-visibility'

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
