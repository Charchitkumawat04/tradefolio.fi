import { describe, expect, it } from 'vitest'

import type { SetupCard, SetupFeed } from '@/features/data/api'

import { feedSections, feedView, freshnessText, TRIGGERS_SUMMARY_SUFFIX } from './feed-view'

const card = (i: number, grade: SetupCard['evidence_grade'] = 'NO_EDGE'): SetupCard => ({
  data_cutoff_ts: 1,
  direction: 'LONG',
  evidence_grade: grade,
  family: 'R72',
  horizon_bars: 24,
  id: `s${i}`,
  market_id: 'ETH-USD-1H',
  name: 'x',
  outcomes: { n: 10, sl_first: 0.5, timeout: 0.2, tp_first: 0.3 },
  published_ts: 1,
  sparkline: [],
  strategy_version: 'v',
})

function feed(state: SetupFeed['state'], n = 24, grade: SetupCard['evidence_grade'] = 'NO_EDGE'): SetupFeed {
  return {
    as_of_ts: 1,
    data_cutoff_ts: 1,
    freshness: {} as SetupFeed['freshness'],
    reason: 'server reason',
    setups: Array.from({ length: n }, (_, i) => card(i, grade)),
    source: {} as SetupFeed['source'],
    state,
    strategy_version: 'v',
  }
}

describe('Discover feed summary (T-A5-12 item 3, narrowed by T-A5-14 UX01)', () => {
  it('compacts NO_RELIABLE_SETUP with listed pairs, describing only what was returned', () => {
    expect(feedView(feed('NO_RELIABLE_SETUP', 24), true)).toEqual({
      kind: 'summary',
      text: '0 of 24 listed rule–coin pairs are evidence-qualified. Triggers are shown for transparency.',
    })
  })

  it('uses the number returned, not a fixed tracked count (partial subset)', () => {
    const v = feedView(feed('NO_RELIABLE_SETUP', 6), true)
    expect(v.kind === 'summary' && v.text.startsWith('0 of 6 listed rule–coin pairs are evidence-qualified.')).toBe(
      true,
    )
  })

  it('never says "passed the test", which claims a complete test ledger', () => {
    const v = feedView(feed('NO_RELIABLE_SETUP', 24), true)
    expect(v.kind === 'summary' && /passed/.test(v.text)).toBe(false)
  })

  it('keeps INSUFFICIENT_EVIDENCE as its own card with the server reason, even with triggers', () => {
    expect(feedView(feed('INSUFFICIENT_EVIDENCE', 6), true)).toEqual({ kind: 'card', state: 'INSUFFICIENT_EVIDENCE' })
    expect(feedView(feed('INSUFFICIENT_EVIDENCE', 0), true)).toEqual({ kind: 'card', state: 'INSUFFICIENT_EVIDENCE' })
  })

  it('keeps the state card for an empty list: no count claim from nothing', () => {
    expect(feedView(feed('NO_RELIABLE_SETUP', 0), true)).toEqual({ kind: 'card', state: 'NO_RELIABLE_SETUP' })
  })

  it('keeps the state card when there are no triggers', () => {
    expect(feedView(feed('NO_RELIABLE_SETUP'), false)).toEqual({ kind: 'card', state: 'NO_RELIABLE_SETUP' })
    expect(feedView(feed('INSUFFICIENT_EVIDENCE'), false)).toEqual({ kind: 'card', state: 'INSUFFICIENT_EVIDENCE' })
  })

  it('never hides stale data behind a summary', () => {
    expect(feedView(feed('DATA_STALE'), true)).toEqual({ kind: 'card', state: 'DATA_STALE' })
  })

  it('lists tested setups when the server has some', () => {
    expect(feedView(feed('SETUPS', 3, 'EVIDENCE_QUALIFIED'), true)).toEqual({ kind: 'list' })
    expect(feedView(feed('SETUPS', 3, 'EVIDENCE_QUALIFIED'), false)).toEqual({ kind: 'list' })
  })

  it('says nothing until the feed has loaded', () => {
    expect(feedView(undefined, true)).toEqual({ kind: 'none' })
  })

  it('keeps the suffix text', () => {
    expect(TRIGGERS_SUMMARY_SUFFIX).toBe('Triggers are shown for transparency.')
  })
})

describe('Discover render order (T-A5-14 UX02; T-DT-07 moves the summary): warnings first, then the triggers, then the summary', () => {
  const base = { setupsError: false, setupsLoading: false, signals: 'triggers' as const }

  it('puts the stale warning above the trigger cards', () => {
    expect(feedSections({ ...base, feed: feed('DATA_STALE') })).toEqual(['stale', 'triggers', 'explainer'])
  })

  it('puts a setups load error above the trigger cards', () => {
    expect(feedSections({ ...base, feed: undefined, setupsError: true })).toEqual([
      'setups_error',
      'triggers',
      'explainer',
    ])
  })

  // T-DT-07 (SIMPLIFY.md note 4, SIMPLE_CHANGES.md §2.1): Discover opens on the signals; the summary moves to the end of
  // the feed, before the timing line, until A0 decides. It replaces T-DT-05 A-14's "first thing read".
  it('puts the compact summary after the signal rows, before the timing line', () => {
    expect(feedSections({ ...base, feed: feed('NO_RELIABLE_SETUP', 24) })).toEqual(['triggers', 'summary', 'explainer'])
  })

  it('keeps the insufficient-evidence card below the triggers (it is not a warning)', () => {
    expect(feedSections({ ...base, feed: feed('INSUFFICIENT_EVIDENCE', 6) })).toEqual(['triggers', 'card', 'explainer'])
  })

  it('shows the tested list below the triggers', () => {
    expect(feedSections({ ...base, feed: feed('SETUPS', 3, 'EVIDENCE_QUALIFIED') })).toEqual([
      'triggers',
      'list',
      'explainer',
    ])
  })

  it('without triggers: the warning, then the empty-feed card, so nothing is above a warning', () => {
    const none = { ...base, signals: 'empty' as const }
    expect(feedSections({ ...none, feed: feed('DATA_STALE') })).toEqual(['stale', 'empty', 'explainer'])
    expect(feedSections({ ...none, feed: feed('NO_RELIABLE_SETUP', 24) })).toEqual(['card', 'empty', 'explainer'])
  })

  it('a signals load error is shown where the triggers would be, after any warning', () => {
    expect(feedSections({ ...base, feed: feed('DATA_STALE'), signals: 'error' })).toEqual([
      'stale',
      'signals_error',
      'explainer',
    ])
  })

  it('while loading: skeletons first, and no setup block under triggers that are still loading', () => {
    expect(feedSections({ ...base, feed: undefined, setupsLoading: true, signals: 'loading' })).toEqual([
      'signals_loading',
      'setups_loading',
      'explainer',
    ])
    expect(feedSections({ ...base, feed: undefined, setupsLoading: true })).toEqual(['triggers', 'explainer'])
  })
})

describe('freshness pill (T-A5-12 item 7)', () => {
  it('reads as a sentence, not a code', () => {
    // T-DT-07 (SIMPLE_CHANGES.md §1.6): one plain line at the right of the bar, not a two-line pill.
    expect(freshnessText(false, '01:00 UTC')).toBe('Hourly close 01:00 UTC')
    expect(freshnessText(true, '01:00 UTC')).toBe('Stale · hourly close 01:00 UTC')
  })
})
