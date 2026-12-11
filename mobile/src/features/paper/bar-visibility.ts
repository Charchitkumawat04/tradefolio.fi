import type { PaperCtaState } from '@/features/paper/paper-cta'

// When the sticky "Paper-trade plan N" bar is shown (T-A5-13 item 1). The order panel has its own "Place paper order"
// button, so while that panel is on screen a second big button right under it is a duplicate. Pure, so it is tested
// without a screen. All numbers are in the same unit (dp) and relative to the scroll content.

export function stickyBarVisible(input: {
  kind: PaperCtaState['kind']
  /** Top and bottom of the order panel in the scroll content; null until it has been measured. */
  panelTop: number | null
  panelBottom: number | null
  scrollY: number
  /** Height of the scroll viewport; 0 until measured. */
  viewportH: number
  /** The bottom part of the viewport that the bar itself covers when it is shown. */
  coveredBottom: number
}): boolean {
  // A status, not a duplicate: an unconfirmed order stays visible at all times.
  if (input.kind === 'pending') return true
  // Only the ready state has a place-order button in the panel. Signed out and unavailable have none, so the bar is
  // the only action there.
  if (input.kind !== 'ready') return true
  if (input.panelTop === null || input.panelBottom === null || input.viewportH <= 0) return true
  const visibleTop = input.scrollY
  const visibleBottom = input.scrollY + input.viewportH - input.coveredBottom
  const panelOnScreen = input.panelTop < visibleBottom && input.panelBottom > visibleTop
  return !panelOnScreen
}
