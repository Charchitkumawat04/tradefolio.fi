import { describe, expect, it } from 'vitest'

import {
  GRADE,
  NET_RESULT_NOT_MEASURED,
  outcomeLegend,
  PAST_TRADES_LABEL,
  pastTradesCaption,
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

describe('copy that must stay', () => {
  it('keeps the legal notice and the grade wording', () => {
    expect(SIGNAL_NOTICE).toContain('Historical research, not financial advice')
    expect(GRADE.NO_EDGE.label).toBe('No edge after costs')
  })

  it('says why the net result is missing, in the words of the task', () => {
    expect(NET_RESULT_NOT_MEASURED).toBe('Not measured — the rule was not selected, so its final test was never run.')
  })
})
