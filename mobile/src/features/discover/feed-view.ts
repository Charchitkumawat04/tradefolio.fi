import type { SetupFeed, SetupFeedState } from '@/features/data/api'

// What Discover shows for the tested-rule feed (T-A5-12 items 3 and 7). Live triggers always come first; when any exist
// the "No reliable setup right now" card gives way to a one-line summary. Stale data is never reduced to a summary.

export const TRIGGERS_SUMMARY_SUFFIX = 'Triggers are shown for transparency.'

export type FeedView =
  | { kind: 'none' }
  | { kind: 'list' }
  | { kind: 'summary'; text: string }
  | { kind: 'card'; state: Exclude<SetupFeedState, 'SETUPS'> }

export function feedView(feed: SetupFeed | undefined, hasTriggers: boolean): FeedView {
  if (!feed) return { kind: 'none' }
  if (feed.state === 'SETUPS') return { kind: 'list' }
  if (feed.state === 'DATA_STALE' || !hasTriggers) return { kind: 'card', state: feed.state }
  const total = feed.setups.length
  const passed = feed.setups.filter((s) => s.evidence_grade === 'EVIDENCE_QUALIFIED').length
  return {
    kind: 'summary',
    text: total
      ? `${passed} of ${total} rule–coin pairs passed the test after costs. ${TRIGGERS_SUMMARY_SUFFIX}`
      : `No rule–coin pair passed the test after costs. ${TRIGGERS_SUMMARY_SUFFIX}`,
  }
}

/** The header pill: "Last hourly close" over the time, so it reads as a sentence instead of a code. */
export function freshnessText(stale: boolean, closeTime: string): { title: string; detail: string } {
  return { detail: closeTime, title: stale ? 'Stale · last hourly close' : 'Last hourly close' }
}
