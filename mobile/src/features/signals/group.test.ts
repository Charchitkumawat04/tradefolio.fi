import { describe, expect, it } from 'vitest'

import type { EvidenceGrade, SignalRecord } from '@/features/data/api'

import { familyOf, findGroup, groupSignals, groupTitle } from './group'
import { GRADE, netRText, provisionalChartNote, statusText } from './signal-types'

const HOUR = 3600
function sig(over: Partial<SignalRecord> & { id: string }): SignalRecord {
  return {
    config_digest: 'd',
    data_cutoff_ts: 1_800_000_000,
    direction: 'LONG',
    entry_policy: 'NEXT_HOUR_OPEN_AFTER_1H_DELAY',
    evidence_grade: 'NO_EDGE',
    horizon_bars: 24,
    market_id: 'SOL-USD-1H',
    observed_ts: 1,
    published_ts: 1_800_000_400,
    record_hash: 'h'.repeat(64),
    rule_id: 'B24-1',
    rule_name: '24h-high breakout',
    sl_price: 1,
    status: 'PUBLISHED',
    strategy_version: 'v',
    tp_price: 2,
    trigger_close_ts: 1_800_000_000,
    ...over,
  }
}

describe('groupSignals', () => {
  it('puts the -1 and -2 variants of one trigger on one card, in plan order', () => {
    const groups = groupSignals([
      sig({ id: 'b', rule_id: 'B24-2', sl_pct: 0.02 }),
      sig({ id: 'a', rule_id: 'B24-1', sl_pct: 0.01 }),
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0]!.variants.map((v) => v.id)).toEqual(['a', 'b'])
    expect(groups[0]!.rule_family).toBe('B24')
  })

  it('keeps different markets, trigger bars and families apart', () => {
    const groups = groupSignals([
      sig({ id: '1' }),
      sig({ id: '2', market_id: 'BTC-USD-1H' }),
      sig({ id: '3', trigger_close_ts: 1_800_000_000 - HOUR }),
      sig({ id: '4', rule_family: 'B72', rule_id: 'B72-1' }),
    ])
    expect(groups).toHaveLength(4)
  })

  it('uses rule_family from the API, and falls back to the rule id prefix', () => {
    expect(familyOf({ rule_family: 'R168', rule_id: 'M168-1' })).toBe('R168')
    expect(familyOf({ rule_id: 'B72-2' })).toBe('B72')
  })

  it('shows the most cautious grade on a card whose plans differ, and flags it', () => {
    const grades = (a: EvidenceGrade, b: EvidenceGrade) =>
      groupSignals([
        sig({ evidence_grade: a, id: 'x', rule_id: 'B24-1' }),
        sig({ evidence_grade: b, id: 'y', rule_id: 'B24-2' }),
      ])[0]!
    expect(grades('EVIDENCE_QUALIFIED', 'NO_EDGE').grade).toBe('NO_EDGE')
    expect(grades('EVIDENCE_QUALIFIED', 'NO_EDGE').gradesDiffer).toBe(true)
    expect(grades('PENDING', 'PENDING').gradesDiffer).toBe(false)
    expect(grades('INSUFFICIENT_EVIDENCE', 'PENDING').grade).toBe('INSUFFICIENT_EVIDENCE')
  })

  // T-DT-07 (SIMPLE_CHANGES.md §2.1): newest first, whatever the grade; this replaces A7's grade-first order.
  it('sorts newest first, whatever the grade', () => {
    const groups = groupSignals([
      sig({ evidence_grade: 'NO_EDGE', id: 'old-noedge', trigger_close_ts: 100 }),
      sig({ evidence_grade: 'NO_EDGE', id: 'new-noedge', market_id: 'ETH-USD-1H', trigger_close_ts: 200 }),
      sig({ evidence_grade: 'PENDING', id: 'pending', market_id: 'BTC-USD-1H', trigger_close_ts: 50 }),
      sig({
        evidence_grade: 'EVIDENCE_QUALIFIED',
        id: 'q',
        market_id: 'SOL-USD-1H',
        rule_id: 'B72-1',
        trigger_close_ts: 10,
      }),
    ])
    expect(groups.map((g) => g.variants[0]!.id)).toEqual(['new-noedge', 'old-noedge', 'pending', 'q'])
  })

  it('finds the group a signal id belongs to, and titles it from the rule name', () => {
    const groups = groupSignals([sig({ id: 'a', rule_id: 'B24-1' }), sig({ id: 'b', rule_id: 'B24-2' })])
    expect(findGroup(groups, 'b')).toBe(groups[0])
    expect(findGroup(groups, 'zzz')).toBeUndefined()
    expect(groupTitle(groups[0]!)).toBe('24h-high breakout')
  })

  it('returns nothing for an empty feed', () => {
    expect(groupSignals([])).toEqual([])
  })
})

describe('grade and status copy', () => {
  it('uses the exact wording the task fixes', () => {
    expect(GRADE.NO_EDGE.text).toBe('Rule triggered · No edge after costs')
    expect(GRADE.INSUFFICIENT_EVIDENCE.text).toBe('Not enough history to judge')
    expect(GRADE.PENDING.text).toBe('Evaluation pending')
  })

  it('never calls a rule that failed the test a plain signal', () => {
    for (const g of ['NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING'] as const)
      expect(GRADE[g].kind).toBe('Rule triggered')
    expect(GRADE.EVIDENCE_QUALIFIED.kind).toBe('Signal')
  })

  it('describes every status and outcome in plain words', () => {
    const now = 1_800_000_000
    expect(statusText({ resolution: null, status: 'OPEN' }, now)).toBe('Open')
    expect(statusText({ resolution: 'TP', status: 'RESOLVED' }, now)).toBe('Target hit first')
    expect(statusText({ resolution: 'SL', status: 'RESOLVED' }, now)).toBe('Stop hit first')
    expect(statusText({ resolution: 'TIMEOUT', status: 'RESOLVED' }, now)).toBe('Time limit reached')
    expect(statusText({ resolution: 'GAP', status: 'RESOLVED' }, now)).toBe('Closed after a data gap')
    expect(statusText({ resolution: 'NO_FILL', status: 'RESOLVED' }, now)).toBe('No trade (entry bar missing)')
  })

  it('PUBLISHED reads by the clock against the reference entry (T-A5-15)', () => {
    const entry = 1_800_003_600 // a whole UTC hour
    const hhmm = new Date(entry * 1000).toISOString().slice(11, 16)
    const published = { reference_entry_ts: entry, resolution: null, status: 'PUBLISHED' as const }
    expect(statusText(published, entry - 1)).toBe(`Published · waiting for the ${hhmm} UTC open`)
    // the boundary: at the entry open the hour has started
    expect(statusText(published, entry)).toBe(`Entry hour started ${hhmm} UTC · confirmed after it closes`)
    expect(statusText(published, entry + 3599)).toBe(`Entry hour started ${hhmm} UTC · confirmed after it closes`)
    // never says "waiting" once the open has passed
    expect(statusText(published, entry + 600)).not.toMatch(/waiting/)
  })

  it('the provisional chart note follows the clock too (T-A5-17)', () => {
    const entry = 1_800_003_600
    const hhmm = new Date(entry * 1000).toISOString().slice(11, 16)
    const before = `The ${hhmm} UTC entry hour has not opened yet, so the plan is drawn from the trigger close. It moves to the real entry after that hour closes.`
    const during = `The entry hour started ${hhmm} UTC. Until it closes, the plan is drawn from the trigger close; then it moves to the real entry.`
    expect(provisionalChartNote(entry, entry - 1)).toBe(before)
    expect(provisionalChartNote(entry, entry)).toBe(during)
    expect(provisionalChartNote(entry, entry + 3599)).toBe(during)
    // never "has not opened" at or after the entry, and never "once that hour opens"
    for (const now of [entry, entry + 1, entry + 3599]) {
      expect(provisionalChartNote(entry, now)).not.toMatch(/has not opened/)
    }
    expect(before).not.toMatch(/once that hour opens/)
  })

  it('the provisional chart note without an entry time says only what is known', () => {
    expect(provisionalChartNote(undefined, 1_800_000_000)).toBe(
      'The entry price is not known yet, so the plan is drawn from the trigger close.',
    )
  })

  it('PUBLISHED without a reference entry time keeps the generic wording rather than guessing', () => {
    expect(statusText({ resolution: null, status: 'PUBLISHED' }, 1_800_000_000)).toBe(
      'Published · waiting for the next hourly open',
    )
  })

  it('formats net R with a true minus and never invents a value', () => {
    expect(netRText(-1.04)).toBe('−1.04R after costs')
    expect(netRText(0.5)).toBe('+0.50R after costs')
    expect(netRText(null)).toBeNull()
    expect(netRText(undefined)).toBeNull()
  })
})
