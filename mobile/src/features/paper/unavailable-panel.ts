import { type PaperCheck, WHY_OVER, WHY_PAST_LIMIT } from '@/features/paper/order-plan'

// What the order panel says when no paper trade can start from this signal (T-DT-05 A-11). It never carries the action's
// own heading ("Paper trade this plan"). When the signal is over it keeps the sentence "This signal is over" and offers no
// button: the back arrow does the same (SIMPLE_CHANGES.md §2.2, MOBILE_IA.md 7.5 PO-5).
export interface UnavailablePanel {
  title: string
  body: string
  /** Show a "See current signals" button (to Discover). */
  offerCurrent: boolean
  /** T-PD-16: show a "New paper trade" button (a trade from the user's own idea), when the signal is over. */
  offerOwnIdea: boolean
}

export function unavailablePanel(check: PaperCheck): UnavailablePanel | null {
  if (check.ok) return null
  if (check.why === WHY_OVER || check.why === WHY_PAST_LIMIT) {
    return {
      body: 'Discover has the current signals. You can also place a paper trade from your own idea.',
      offerCurrent: false,
      offerOwnIdea: true,
      title: 'This signal is over',
    }
  }
  return { body: check.why, offerCurrent: false, offerOwnIdea: false, title: 'No paper trade from this signal' }
}
