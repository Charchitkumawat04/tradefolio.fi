import type { PaperCtaState } from '@/features/paper/paper-cta'

// When the sticky "Paper-trade plan N" bar is shown (T-A5-13 item 1, T-A5-16). The order panel has its own "Place paper
// order" button, so while that panel is on screen a second big button right under it is a duplicate. Pure, so it is
// tested without a screen. All numbers are in the same unit (dp) and relative to the scroll content.
//
// Two independent facts decide it: where the panel is (measured on scroll and layout, kept in state) and what the CTA is
// now (read at render). The screen combines them at render with `barHidden`, so a change of CTA is never shown with a
// stale answer from before it.

/** Is the order panel inside the part of the viewport the bar does not cover? Unmeasured counts as not on screen. */
export function panelOnScreen(input: {
  /** Top and bottom of the order panel in the scroll content; null until it has been measured. */
  panelTop: number | null
  panelBottom: number | null
  scrollY: number
  /** Height of the scroll viewport; 0 until measured. */
  viewportH: number
  /** The bottom part of the viewport that the bar itself covers when it is shown. */
  coveredBottom: number
}): boolean {
  if (input.panelTop === null || input.panelBottom === null || input.viewportH <= 0) return false
  const visibleTop = input.scrollY
  const visibleBottom = input.scrollY + input.viewportH - input.coveredBottom
  return input.panelTop < visibleBottom && input.panelBottom > visibleTop
}

/**
 * Hidden only for the ready state with the panel on screen. A pending order is a status, not a duplicate, so it is always
 * shown; signed out and unavailable have no place-order button in the panel, so the bar is the only action there.
 */
export function barHidden(kind: PaperCtaState['kind'], panelIsOnScreen: boolean): boolean {
  return kind === 'ready' && panelIsOnScreen
}

export function stickyBarVisible(
  input: Parameters<typeof panelOnScreen>[0] & { kind: PaperCtaState['kind'] },
): boolean {
  return !barHidden(input.kind, panelOnScreen(input))
}

/**
 * Is there a bar at all? Not when it could do nothing (T-A5-19): "unavailable" is a finished signal, a disabled button
 * with no action, and the order panel already says so in place. Signed out, ready (subject to `barHidden`) and pending
 * keep it.
 */
export function showStickyBar(kind: PaperCtaState['kind']): boolean {
  return kind !== 'unavailable'
}

/** The bar's press handler: does nothing while the bar is hidden, even for a press that began while it was visible. */
export function guardedBarPress(hidden: boolean, action: () => void): void {
  if (hidden) return
  action()
}
