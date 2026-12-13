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
 * setups load) come first, then the compact summary, then the trigger cards; the tested list and the state card follow
 * the triggers.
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
  // T-DT-05 A-14: the one-line summary ("0 of 24 listed rule–coin pairs are evidence-qualified…") leads the feed, so the
  // honest answer is the first thing read. The tested list and the state cards stay after the triggers.
  if (view?.kind === 'summary') out.push('summary')

  if (input.signals === 'loading') out.push('signals_loading')
  else if (input.signals === 'error') out.push('signals_error')
  else if (input.signals === 'triggers') out.push('triggers')

  if (input.setupsLoading) {
    if (!hasTriggers) out.push('setups_loading')
  } else if (view?.kind === 'list' || view?.kind === 'card') {
    out.push(view.kind)
  }

  if (input.signals === 'empty') out.push('empty')
  out.push('explainer')
  return out
}

/** The header pill: "Last hourly close" over the time, so it reads as a sentence instead of a code. */
export function freshnessText(stale: boolean, closeTime: string): { title: string; detail: string } {
  return { detail: closeTime, title: stale ? 'Stale · last hourly close' : 'Last hourly close' }
}
