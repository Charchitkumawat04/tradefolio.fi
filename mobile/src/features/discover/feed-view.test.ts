import { describe, expect, it } from 'vitest'

import type { SetupCard, SetupFeed } from '@/features/data/api'

import { feedView, freshnessText, TRIGGERS_SUMMARY_SUFFIX } from './feed-view'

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

describe('Discover feed order (T-A5-12 item 3)', () => {
  it('replaces the "No reliable setup" card with a one-line summary when a live trigger exists', () => {
    const v = feedView(feed('NO_RELIABLE_SETUP'), true)
    expect(v).toEqual({
      kind: 'summary',
      text: '0 of 24 rule–coin pairs passed the test after costs. Triggers are shown for transparency.',
    })
  })

  it('keeps the empty-state card when there are no triggers', () => {
    expect(feedView(feed('NO_RELIABLE_SETUP'), false)).toEqual({ kind: 'card', state: 'NO_RELIABLE_SETUP' })
    expect(feedView(feed('INSUFFICIENT_EVIDENCE'), false)).toEqual({ kind: 'card', state: 'INSUFFICIENT_EVIDENCE' })
  })

  it('counts only evidence-qualified pairs as passed', () => {
    const f = feed('INSUFFICIENT_EVIDENCE', 24)
    f.setups[0]!.evidence_grade = 'EVIDENCE_QUALIFIED'
    const v = feedView(f, true)
    expect(v.kind === 'summary' && v.text.startsWith('1 of 24 rule–coin pairs passed')).toBe(true)
  })

  it('never hides stale data behind a summary', () => {
    expect(feedView(feed('DATA_STALE'), true)).toEqual({ kind: 'card', state: 'DATA_STALE' })
  })

  it('lists tested setups when the server has some', () => {
    expect(feedView(feed('SETUPS', 3, 'EVIDENCE_QUALIFIED'), true)).toEqual({ kind: 'list' })
    expect(feedView(feed('SETUPS', 3, 'EVIDENCE_QUALIFIED'), false)).toEqual({ kind: 'list' })
  })

  it('says nothing until the feed has loaded, and does not invent a count when none is listed', () => {
    expect(feedView(undefined, true)).toEqual({ kind: 'none' })
    const v = feedView(feed('NO_RELIABLE_SETUP', 0), true)
    expect(v.kind === 'summary' && v.text.endsWith(TRIGGERS_SUMMARY_SUFFIX)).toBe(true)
    expect(v.kind === 'summary' && /\d/.test(v.text)).toBe(false)
  })
})

describe('freshness pill (T-A5-12 item 7)', () => {
  it('reads as a sentence, not a code', () => {
    expect(freshnessText(false, '01:00 UTC')).toEqual({ detail: '01:00 UTC', title: 'Last hourly close' })
    expect(freshnessText(true, '01:00 UTC')).toEqual({ detail: '01:00 UTC', title: 'Stale · last hourly close' })
  })
})
