// T-PD-25 (A0's addition): the direction the visible screen was last scrolled in. The tab bar is drawn outside the
// navigator, so the screens report here and the bar reads it: scrolling down collapses the active tab to its icon;
// scrolling up, or reaching the top, brings its name back.
import { useSyncExternalStore } from 'react'

/** dp. At or above `top` the page counts as "at the top". A move shorter than `step` changes nothing. */
export const SCROLL = { step: 6, top: 8 } as const

export interface ScrollTrack {
  /** The offset the direction was last decided at. */
  y: number
  /** True after a scroll down, away from the top. */
  down: boolean
}

export const AT_TOP: ScrollTrack = { down: false, y: 0 }

/** The next state for a new scroll offset. Pure. Small moves keep the anchor, so a slow drag still adds up. */
export function trackScroll(prev: ScrollTrack, y: number): ScrollTrack {
  if (y <= SCROLL.top) return prev.down || prev.y !== y ? { down: false, y } : prev
  const moved = y - prev.y
  if (Math.abs(moved) < SCROLL.step) return prev
  return { down: moved > 0, y }
}

let track: ScrollTrack = AT_TOP
const listeners = new Set<() => void>()

function set(next: ScrollTrack) {
  const changed = next.down !== track.down
  track = next
  if (changed) listeners.forEach((l) => l())
}

/** Called by `Screen` on every scroll event. Listeners hear only a change of direction. */
export function reportScroll(y: number) {
  set(trackScroll(track, y))
}

/** A new screen is in front (a tab change): its bar starts with the name showing. */
export function resetScroll() {
  set(AT_TOP)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** True while the screen in front was last scrolled down. */
export function useScrolledDown(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => track.down,
    () => false,
  )
}
