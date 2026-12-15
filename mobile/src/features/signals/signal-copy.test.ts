import { describe, expect, it } from 'vitest'

import fs from 'node:fs'
import path from 'node:path'

import {
  CARD_NOTICE,
  datedOutcomes,
  firstValidPeriod,
  GRADE,
  GRADE_EXPLAINER,
  gradeBadgeText,
  gradeSpoken,
  NET_RESULT_NOT_MEASURED,
  notMeasuredText,
  outcomeLegend,
  PAST_TRADES_LABEL,
  pastPeriodLabel,
  pastSummary,
  noDotsText,
  PERIOD_WITHHELD_TEXT,
  pastTradesCaption,
  setupCardView,
  shortSampleLine,
  SIGNAL_NOTICE,
  signalCardLabel,
  validPeriod,
} from './signal-types'

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, '../../..', rel), 'utf8')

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

  it('one year reads as that year', () => {
    const y = Date.UTC(2023, 5, 1) / 1000
    expect(shortSampleLine({ n: 40 }, { from_ts: y, to_ts: y })).toBe('40 past cases · 2023 · not a probability')
  })

  it('a two-plan card says the figures are Plan 1 (T-A5-20 TXT05)', () => {
    const period = { from_ts: Date.UTC(2020, 3, 1) / 1000, to_ts: Date.UTC(2025, 6, 1) / 1000 }
    expect(shortSampleLine({ n: 627 }, period, 1)).toBe('Plan 1 · 627 past cases · 2020–2025 · not a probability')
    expect(shortSampleLine({ n: 627 }, period)).toBe('627 past cases · 2020–2025 · not a probability')
  })
})

describe('the detail summary next to the percentages (T-A5-18 item 4.6)', () => {
  it('names the first outcome, the sample and the period', () => {
    const period = { from_ts: Date.UTC(2020, 3, 1) / 1000, to_ts: Date.UTC(2025, 6, 1) / 1000 }
    expect(pastSummary({ n: 627, tp_first: 0.31 }, period)).toBe('Target first 31% · 627 cases · 2020–2025')
  })
})

describe('percentages are never shown without a dated period (T-A5-20 TXT02)', () => {
  const o = { n: 627, sl_first: 0.62, timeout: 0.06, tp_first: 0.31 }
  const period = { from_ts: Date.UTC(2020, 3, 1) / 1000, to_ts: Date.UTC(2025, 6, 1) / 1000 }

  it('shows the outcomes once both they and their dates are known', () => {
    expect(datedOutcomes(o, period)).toEqual({ o, period })
  })

  it('withholds them while the dates are loading', () => {
    // setups query still loading: no period yet
    expect(datedOutcomes(o, undefined)).toBeNull()
    expect(shortSampleLine(o, undefined)).toBeNull()
    expect(pastSummary(o, undefined)).toBeNull()
  })

  it('withholds them when the dates failed to load or the metadata is missing', () => {
    expect(datedOutcomes(o, null)).toBeNull()
    expect(datedOutcomes(null, period)).toBeNull()
    expect(datedOutcomes(undefined, undefined)).toBeNull()
  })

  // T-A5-21: a period must have two usable, ordered bounds, not just be an object.
  const T0 = Date.UTC(2020, 3, 1) / 1000
  const T1 = Date.UTC(2025, 6, 1) / 1000
  const badWindows: [string, unknown][] = [
    ['a missing from', { to_ts: T1 }],
    ['a missing to', { from_ts: T0 }],
    ['NaN from', { from_ts: NaN, to_ts: T1 }],
    ['NaN to', { from_ts: T0, to_ts: NaN }],
    ['Infinity', { from_ts: T0, to_ts: Infinity }],
    ['from after to', { from_ts: T1, to_ts: T0 }],
    ['strings', { from_ts: '2020', to_ts: '2025' }],
    ['an empty object', {}],
    // T-A5-22: finite, ordered, but not a date JavaScript can format
    ['to_ts 1e13 (past the Date range)', { from_ts: T0, to_ts: 1e13 }],
    ['from_ts -1e13', { from_ts: -1e13, to_ts: T1 }],
    ['both far out of range', { from_ts: -1e13, to_ts: 1e13 }],
    ['from just before 2009-01-01', { from_ts: 1230768000 - 1, to_ts: T1 }],
    ['to just after 2100-01-01', { from_ts: T0, to_ts: 4102444800 + 1 }],
  ]

  it.each(badWindows)('rejects %s and withholds the percentages, with no NaN anywhere', (_name, w) => {
    const p = w as { from_ts: number; to_ts: number }
    expect(validPeriod(p)).toBeNull()
    expect(datedOutcomes(o, p)).toBeNull()
    expect(shortSampleLine(o, p, 1)).toBeNull()
    expect(pastSummary(o, p)).toBeNull()
  })

  it('the sane range is 2009-01-01 to 2100-01-01, both ends inclusive (T-A5-22)', () => {
    const lo = 1230768000
    const hi = 4102444800
    expect(validPeriod({ from_ts: lo, to_ts: hi })).toEqual({ from_ts: lo, to_ts: hi })
    expect(validPeriod({ from_ts: lo - 1, to_ts: hi })).toBeNull()
    expect(validPeriod({ from_ts: lo, to_ts: hi + 1 })).toBeNull()
  })

  it('no formatted output for an out-of-range window contains NaN or undefined (T-A5-22)', () => {
    const windows = [
      { from_ts: T0, to_ts: 1e13 },
      { from_ts: -1e13, to_ts: T1 },
      { from_ts: T0, to_ts: 8.64e12 + 1 }, // just past the largest instant a Date holds, in seconds
    ]
    for (const w of windows) {
      const dated = datedOutcomes(o, w)
      expect(dated).toBeNull()
      const texts = [
        shortSampleLine(o, w),
        shortSampleLine(o, w, 1),
        pastSummary(o, w),
        // the expanded label is only built from a validated window, so a rejected one never gets here
        dated ? pastPeriodLabel(dated.period, null) : null,
        // and a rejected evidence window falls through to a valid setup window
        pastPeriodLabel(firstValidPeriod(w, { from_ts: T0, to_ts: T1 })!, null),
      ]
      expect(firstValidPeriod(w)).toBeNull()
      for (const t of texts) if (t !== null) expect(t).not.toMatch(/NaN|undefined/)
    }
  })

  it('accepts a valid window, including a single instant', () => {
    expect(validPeriod({ from_ts: T0, to_ts: T1 })).toEqual({ from_ts: T0, to_ts: T1 })
    expect(validPeriod({ from_ts: T0, to_ts: T0 })).toEqual({ from_ts: T0, to_ts: T0 })
    expect(datedOutcomes(o, { from_ts: T0, to_ts: T1 })).toEqual({ o, period: { from_ts: T0, to_ts: T1 } })
  })

  it('never prints NaN, for any window', () => {
    const out = [
      pastSummary(o, { from_ts: T0, to_ts: T1 }),
      shortSampleLine(o, { from_ts: T0, to_ts: T1 }),
      pastPeriodLabel({ from_ts: T0, to_ts: T1 }, null),
    ]
    for (const s of out) expect(s).not.toMatch(/NaN|undefined/)
  })

  it('takes the first valid window, from either source (evidence, else setup)', () => {
    const ev = { from_ts: T0, to_ts: T1 }
    const setup = { from_ts: T0 + 86400, to_ts: T1 - 86400 }
    expect(firstValidPeriod(ev, setup)).toEqual(ev)
    // the evidence has no usable window: the setup's supplies it
    expect(firstValidPeriod(undefined, setup)).toEqual(setup)
    expect(firstValidPeriod({ from_ts: T0 } as never, setup)).toEqual(setup)
    expect(firstValidPeriod({ from_ts: T1, to_ts: T0 }, setup)).toEqual(setup)
    expect(firstValidPeriod(undefined, undefined)).toBeNull()
    expect(firstValidPeriod({ from_ts: NaN, to_ts: T1 }, { to_ts: T1 } as never)).toBeNull()
  })

  it('the expanded label is built from the validated window, with the evidence note only when given', () => {
    const p = { from_ts: T0, to_ts: T1 }
    expect(pastPeriodLabel(p, null)).toBe('Apr 2020 – Jul 2025')
    expect(pastPeriodLabel(p, 'train and validation, descriptive only')).toBe(
      'Apr 2020 – Jul 2025 · train and validation, descriptive only',
    )
  })

  it('the detail screen picks and labels the window through the same validation', () => {
    const screen = read('src/features/signals/signal-screen.tsx')
    expect(screen.match(/firstValidPeriod\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2) // the summary and the body
    expect(screen).toMatch(/pastPeriodLabel\(/)
    // the label no longer dereferences the evidence window directly
    expect(screen).not.toMatch(/monthYear\(e\.test_window/)
    expect(screen).not.toMatch(/e\?\.test_window \?\?/)
    expect(screen).not.toMatch(/planEvidence\.data\?\.test_window \?\?/)
  })

  it('the Discover row shows no figure; the line under the grade and the expanded body go through the rule', () => {
    // T-DT-07 (SIMPLE_CHANGES.md §2.1): the row carries no percentage or count any more; they are on the evidence
    // screen, under the grade ("Checked on … past cases, 2020–2025.") and inside "How this plan did before".
    const card = read('src/features/signals/signal-card.tsx')
    expect(card).not.toMatch(/OutcomeBar|shortSampleLine\(|tp_first|outcomes/)
    const screen = read('src/features/signals/signal-screen.tsx')
    expect(screen).toMatch(/checkedLine\(datedPlan\.o, datedPlan\.period\)/)
    expect(screen).toMatch(/datedOutcomes\(/)
    expect(screen).toMatch(/shortSampleLine\(dated\.o, dated\.period\)/)
    expect(screen).not.toMatch(/'train and validation'\)/)
  })
})

describe('the per-card notice is back, in short form (T-A5-20 TXT03)', () => {
  it('is one short line and the full text still lives in SIGNAL_NOTICE', () => {
    expect(CARD_NOTICE).toBe('Historical research, not financial advice.')
    expect(SIGNAL_NOTICE.startsWith(CARD_NOTICE.slice(0, -1))).toBe(true)
  })

  it('the card shows it and speaks it, with the plan-1 figures and their period', () => {
    const label = signalCardLabel({
      asset: 'Ethereum',
      caption: 'Plan 1 · 627 past cases · 2020–2025 · not a probability',
      direction: 'long',
      grade: 'NO_EDGE',
      plans: 2,
      rule: 'Price moved back above its 72h average',
      trigger: 'at the 01:00 UTC close on 11 Dec',
    })
    expect(label).toContain('Rule triggered, no edge after costs, long.')
    expect(label).toContain('Plan 1 · 627 past cases · 2020–2025 · not a probability')
    expect(label.endsWith(CARD_NOTICE)).toBe(true)
    const card = read('src/features/signals/signal-card.tsx')
    expect(card.match(/CARD_NOTICE/g)?.length ?? 0).toBeGreaterThanOrEqual(2) // shown and imported
    expect(card).not.toMatch(/\bSIGNAL_NOTICE\b/)
  })

  it('without figures the spoken label still carries the notice and does not invent a caption', () => {
    const label = signalCardLabel({
      asset: 'Bitcoin',
      caption: null,
      direction: 'long',
      grade: 'PENDING',
      plans: 1,
      rule: 'Price broke above its 24h high',
      trigger: 'at the 02:00 UTC close on 11 Dec',
    })
    expect(label).not.toMatch(/past cases/)
    expect(label.endsWith(CARD_NOTICE)).toBe(true)
  })
})

describe('the chart band keeps its sample and dates visible (T-A5-20 TXT01)', () => {
  const screen = read('src/features/signals/signal-screen.tsx')

  it('shows the band label under the chart, outside the closed Chart key', () => {
    const visible = screen.indexOf('{bandText}')
    expect(visible).toBeGreaterThan(-1)
    expect(visible).toBeLessThan(screen.indexOf('function ChartKey'))
    expect(screen.match(/\bbandText\b/g)?.length ?? 0).toBeGreaterThanOrEqual(4) // the definition, the line, the chart's label
  })

  it('exposes the same text to assistive tech on the chart', () => {
    const chart = screen.slice(screen.indexOf('hourly chart with the plan levels'))
    expect(chart.slice(0, chart.indexOf('height={320}'))).toContain('${bandText}')
  })

  it('the key no longer repeats it', () => {
    // T-DT-07: the key is its own component under "More"; it checks whether a band is drawn but never prints its label.
    const key = screen.slice(screen.indexOf('function ChartKey'), screen.indexOf('function Key('))
    expect(key).not.toContain('{bandText}')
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

// T-A5-23: the tested-setups list and the Chart key use the same date gate as the card and the detail screen.
describe('the setups list and the Chart key validate their dates (T-A5-23)', () => {
  const Ta = Date.UTC(2020, 3, 1) / 1000
  const Tb = Date.UTC(2025, 6, 1) / 1000
  const mix = { n: 627, n_effective: 331, sl_first: 0.62, timeout: 0.07, tp_first: 0.31 }
  // Codex's fixtures, plus the other bad windows
  const bad: [string, unknown][] = [
    ['to_ts 1e13', { from_ts: 1585699200, to_ts: 1e13 }],
    ['from_ts only', { from_ts: 1585699200 }],
    ['NaN', { from_ts: NaN, to_ts: Tb }],
    ['backwards', { from_ts: Tb, to_ts: Ta }],
    ['missing', undefined],
  ]

  it.each(bad)('a setup card with %s shows no percentages and no NaN', (_n, w) => {
    const v = setupCardView({ outcome_period: w as never, outcomes: mix })
    expect(v).toEqual({ kind: 'withheld', text: PERIOD_WITHHELD_TEXT })
    expect(PERIOD_WITHHELD_TEXT).toBe('Past outcomes: — (test period not loaded)')
    expect(JSON.stringify(v)).not.toMatch(/NaN|undefined|31%|627/)
  })

  it('a setup card with a valid window shows the bar and a dated caption', () => {
    const v = setupCardView({ outcome_period: { from_ts: Ta, to_ts: Tb }, outcomes: mix })
    expect(v.kind).toBe('shown')
    if (v.kind !== 'shown') return
    expect(v.o).toBe(mix)
    expect(v.caption).toContain('Apr 2020 – Jul 2025')
    expect(v.caption).toContain('627')
    expect(v.caption).not.toMatch(/NaN|undefined/)
  })

  it('the setups list and the card share one withheld text, and the list formats no dates itself', () => {
    const list = read('src/features/discover/setup-feed.tsx')
    expect(list).toMatch(/setupCardView\(/)
    expect(list).not.toMatch(/monthYear\(/)
    expect(list).not.toMatch(/s\.outcome_period/)
    // the bar is rendered only inside the "shown" branch
    expect(list.indexOf('<OutcomeBar')).toBeGreaterThan(list.indexOf("kind === 'shown'"))
    // T-DT-07: the row shows no figures; the evidence screen's line under the grade uses the shared withheld text.
    expect(read('src/features/signals/signal-screen.tsx')).toContain('PERIOD_WITHHELD_TEXT')
  })

  it.each(bad)('the Chart key sentence with %s has no NaN and no dates', (_n, w) => {
    const t = noDotsText(12, firstValidPeriod(w as never))
    expect(t).not.toMatch(/NaN|undefined/)
    expect(t).toBe(
      'The 12 past triggers behind the evidence are earlier than the candles on this chart, so no dots are drawn.',
    )
  })

  it('the Chart key sentence keeps its dates for a valid window', () => {
    expect(noDotsText(12, { from_ts: Ta, to_ts: Tb })).toBe(
      'The 12 past triggers behind the evidence (Apr 2020 – Jul 2025) are earlier than the candles on this chart, so no dots are drawn.',
    )
  })

  it('the detail screen builds that sentence from the validated window only', () => {
    const screen = read('src/features/signals/signal-screen.tsx')
    expect(screen).toMatch(/noDotsText\(total,/)
    expect(screen).not.toMatch(/monthYear\(/)
    expect(screen).not.toMatch(/ev\.data\.test_window/)
  })
})
