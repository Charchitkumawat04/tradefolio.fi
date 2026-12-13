import { type PaperCheck, WHY_OVER, WHY_PAST_LIMIT } from '@/features/paper/order-plan'

// What the order panel says when no paper trade can start from this signal (T-DT-05 A-11). It never carries the action's
// own heading ("Paper trade this plan"), and when the signal is over it offers the next useful step: the current signals.
export interface UnavailablePanel {
  title: string
  body: string
  /** Show a "See current signals" button (to Discover). */
  offerCurrent: boolean
}

export function unavailablePanel(check: PaperCheck): UnavailablePanel | null {
  if (check.ok) return null
  if (check.why === WHY_OVER || check.why === WHY_PAST_LIMIT) {
    return {
      body: 'Paper trades start from a current signal. Discover has the latest ones.',
      offerCurrent: true,
      title: 'This signal is over',
    }
  }
  return { body: check.why, offerCurrent: false, title: 'No paper trade from this signal' }
}
