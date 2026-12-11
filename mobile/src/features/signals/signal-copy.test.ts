import { describe, expect, it } from 'vitest'

import {
  GRADE,
  GRADE_EXPLAINER,
  gradeBadgeText,
  gradeSpoken,
  NET_RESULT_NOT_MEASURED,
  notMeasuredText,
  outcomeLegend,
  PAST_TRADES_LABEL,
  pastSummary,
  pastTradesCaption,
  shortSampleLine,
  SIGNAL_NOTICE,
} from './signal-types'

describe('one vocabulary for outcomes (T-A5-12 item 11)', () => {
  it('says Target first / Stop first / Timeout, never TP / SL', () => {
    const l = outcomeLegend({ sl: 0.62, timeout: 0.06, tp: 0.31 })
    expect(l.map((x) => x.label)).toEqual(['Target first 31%', 'Stop first 62%', 'Timeout 6%'])
    for (const x of l) expect(x.label).not.toMatch(/TP|SL/)
  })
})

describe('past simulated trades (T-A5-12 item 10)', () => {
  it('calls the population past simulated trades', () => {
    expect(PAST_TRADES_LABEL).toBe('Past simulated trades')
  })

  it('keeps the sample, the period and the not-a-probability statement', () => {
    const t = pastTradesCaption({ n: 627, n_effective: 331 }, 'Apr 2020 – Jul 2025')
    expect(t).toContain('Past simulated trades')
    expect(t).toContain('Apr 2020 – Jul 2025')
    expect(t).toContain('627')
    expect(t).toContain('331 non-overlapping')
    expect(t).toContain('observed fractions, not a probability')
    expect(t).not.toContain('Past cases')
  })

  it('still reads when the period is not known', () => {
    expect(pastTradesCaption({ n: 50 }, null)).toContain('train and validation')
  })
})

describe('short sample line on the Discover card (T-A5-18 item 2)', () => {
  const period = { from_ts: Date.UTC(2020, 3, 1) / 1000, to_ts: Date.UTC(2025, 6, 1) / 1000 }

  it('keeps the sample, the period and "not a probability" in one line', () => {
    const t = shortSampleLine({ n: 627 }, period)
    expect(t).toBe('627 past cases · 2020–2025 · not a probability')
    expect(t).not.toContain('\n')
  })

  it('one year reads as that year; an unknown period says what the numbers are from', () => {
    const y = Date.UTC(2023, 5, 1) / 1000
    expect(shortSampleLine({ n: 40 }, { from_ts: y, to_ts: y })).toBe('40 past cases · 2023 · not a probability')
    expect(shortSampleLine({ n: 50 }, undefined)).toBe('50 past cases · train and validation · not a probability')
  })
})

describe('the detail summary next to the percentages (T-A5-18 item 4.6)', () => {
  it('names the first outcome, the sample and the period', () => {
    const period = { from_ts: Date.UTC(2020, 3, 1) / 1000, to_ts: Date.UTC(2025, 6, 1) / 1000 }
    expect(pastSummary({ n: 627, tp_first: 0.31 }, period)).toBe('Target first 31% · 627 cases · 2020–2025')
    expect(pastSummary({ n: 627, tp_first: 0.31 }, undefined)).toBe('Target first 31% · 627 cases')
  })
})

describe('the grade explainer is one short sentence (T-A5-18 item 4.2)', () => {
  it('says it plainly for every grade', () => {
    expect(GRADE_EXPLAINER.NO_EDGE).toBe('Tested, but no reliable edge after costs. Shown for transparency.')
    for (const g of Object.values(GRADE_EXPLAINER)) expect(g.split(/\s+/).length, g).toBeLessThanOrEqual(20)
  })

  it('never calls an unqualified trigger a signal or promises anything', () => {
    for (const g of ['NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING'] as const) {
      expect(GRADE_EXPLAINER[g]).not.toMatch(/signal|guarantee|predict/i)
    }
  })
})

describe('copy that must stay', () => {
  it('keeps the legal notice and the grade wording', () => {
    expect(SIGNAL_NOTICE).toContain('Historical research, not financial advice')
    expect(GRADE.NO_EDGE.label).toBe('No edge after costs')
  })

  it('says why the net result is missing, in the words of the task', () => {
    expect(NET_RESULT_NOT_MEASURED).toBe('Not measured — the rule was not selected, so its final test was never run.')
  })
})

describe('"Not measured" picks its reason from the evidence (T-A5-14 UX05)', () => {
  it('not selected: the rule was never picked for the final test', () => {
    expect(notMeasuredText({ grade_basis: 'NOT_SELECTED_TRAIN_VALIDATION_DESCRIPTIVE_ONLY', state: 'PRE_FINAL' })).toBe(
      'Not measured — the rule was not selected, so its final test was never run.',
    )
  })

  it('failed the validation gate: says so, not "not selected"', () => {
    const t = notMeasuredText({ grade_basis: 'VALIDATION_GATE_FAILED', state: 'PRE_FINAL' })
    expect(t).toBe('Not measured — the rule failed validation, so its final test was never run.')
    expect(t).not.toMatch(/not selected/)
  })

  it('unknown or missing basis on pre-final evidence: the cause is not claimed', () => {
    expect(notMeasuredText({ grade_basis: 'SOMETHING_NEW', state: 'PRE_FINAL' })).toBe(
      'Not measured — the sealed final test was not run.',
    )
    expect(notMeasuredText({ state: 'PRE_FINAL' })).toBe('Not measured — the sealed final test was not run.')
    expect(notMeasuredText({})).toBe('Not measured — the sealed final test was not run.')
  })

  it('a finished final test with no figure does not claim the test was not run', () => {
    expect(notMeasuredText({ state: 'LOCKED_FINAL' })).toBe('Not measured — no net result is recorded for this test.')
  })
})

describe('"Rule triggered" stays visible on unqualified cards (T-A5-14 UX03)', () => {
  it('shows it once, next to the grade, for every unqualified grade (ADR 0003)', () => {
    expect(gradeBadgeText('NO_EDGE', true)).toBe('Rule triggered · No edge after costs')
    expect(gradeBadgeText('INSUFFICIENT_EVIDENCE', true)).toBe('Rule triggered · Not enough history to judge')
    expect(gradeBadgeText('PENDING', true)).toBe('Rule triggered · Evaluation pending')
  })

  it('reserves "Signal" for evidence-qualified cards, which keep the plain grade', () => {
    expect(gradeBadgeText('EVIDENCE_QUALIFIED', true)).toBe('Evidence-qualified')
    for (const g of ['NO_EDGE', 'INSUFFICIENT_EVIDENCE', 'PENDING'] as const) {
      expect(gradeBadgeText(g, true)).not.toMatch(/signal/i)
      expect(gradeSpoken(g, 'long')).not.toMatch(/signal/i)
    }
    expect(gradeSpoken('EVIDENCE_QUALIFIED', 'long')).toMatch(/^Signal/)
  })

  it('the detail screen already says it in its headline, so the large badge stays the plain grade', () => {
    expect(gradeBadgeText('NO_EDGE', false)).toBe('No edge after costs')
  })

  it('the spoken label says it once and keeps the grade and direction', () => {
    const s = gradeSpoken('NO_EDGE', 'long')
    expect(s).toBe('Rule triggered, no edge after costs, long.')
    expect(s.match(/rule triggered/gi)).toHaveLength(1)
  })
})
