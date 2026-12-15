import type { SetupFeed, SetupFeedState } from '@/features/data/api'

// What Discover shows for the tested-rule feed (T-A5-12 items 3 and 7, narrowed by T-A5-14 UX01 and UX02).
//
// The setups array is not a complete test ledger (the backend skips rules whose artifacts or outcomes are missing), so a
// summary may only describe what was returned. Only NO_RELIABLE_SETUP with a non-empty list is compacted; every other
// state keeps its own card and the server's reason. Stale data and load errors are warnings and go above the triggers.

export const TRIGGERS_SUMMARY_SUFFIX = 'Triggers are shown for transparency.'

export type FeedView =
  | { kind: 'none' }
  | { kind: 'list' }
  | { kind: 'summary'; text: string }
  | { kind: 'card'; state: Exclude<SetupFeedState, 'SETUPS'> }

export function feedView(feed: SetupFeed | undefined, hasTriggers: boolean): FeedView {
  if (!feed) return { kind: 'none' }
  if (feed.state === 'SETUPS') return { kind: 'list' }
  if (feed.state === 'NO_RELIABLE_SETUP' && hasTriggers && feed.setups.length > 0) {
    const listed = feed.setups.length
    const qualified = feed.setups.filter((s) => s.evidence_grade === 'EVIDENCE_QUALIFIED').length
    return {
      kind: 'summary',
      text: `${qualified} of ${listed} listed rule–coin pairs are evidence-qualified. ${TRIGGERS_SUMMARY_SUFFIX}`,
    }
  }
  return { kind: 'card', state: feed.state }
}

export type FeedSection =
  | 'stale'
  | 'setups_error'
  | 'signals_loading'
  | 'signals_error'
  | 'triggers'
  | 'setups_loading'
  | 'summary'
  | 'list'
  | 'card'
  | 'empty'
  | 'explainer'

/**
 * The Discover feed's blocks in render order, so the order is testable without a screen. Warnings (stale data, a failed
 * setups load) come first, then the signal rows; the tested list and the state card follow them, then the compact
 * summary and the timing line.
 */
export function feedSections(input: {
  signals: 'loading' | 'error' | 'triggers' | 'empty'
  feed: SetupFeed | undefined
  setupsLoading: boolean
  setupsError: boolean
}): FeedSection[] {
  const out: FeedSection[] = []
  const stale = !input.setupsError && input.feed?.state === 'DATA_STALE'
  if (input.setupsError) out.push('setups_error')
  else if (stale) out.push('stale')

  const hasTriggers = input.signals === 'triggers'
  const view = !input.setupsLoading && !input.setupsError && !stale ? feedView(input.feed, hasTriggers) : null
  if (input.signals === 'loading') out.push('signals_loading')
  else if (input.signals === 'error') out.push('signals_error')
  else if (input.signals === 'triggers') out.push('triggers')

  if (input.setupsLoading) {
    if (!hasTriggers) out.push('setups_loading')
  } else if (view?.kind === 'list' || view?.kind === 'card') {
    out.push(view.kind)
  }

  if (input.signals === 'empty') out.push('empty')
  // T-DT-07 (SIMPLIFY.md note 4, SIMPLE_CHANGES.md §2.1): the one-line summary ("0 of 24 listed rule–coin pairs are
  // evidence-qualified…") moves from the top (T-DT-05 A-14) to the end of the feed, with the timing line, until A0
  // decides. Discover now opens on the signals.
  if (view?.kind === 'summary') out.push('summary')
  out.push('explainer')
  return out
}

/** The freshness line at the right of Discover's bar (SIMPLE_CHANGES.md §1.6): "Hourly close 06:00 UTC". */
export function freshnessText(stale: boolean, closeTime: string): string {
  return stale ? `Stale · hourly close ${closeTime}` : `Hourly close ${closeTime}`
}
