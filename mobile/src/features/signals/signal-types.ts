// Signal presentation helpers. The wire shapes live in features/data/api.ts (contract v0.5.0, ADR 0003).

import { monthYear } from '@/features/charts/tv/overlays'
import { type Period, validPeriod } from '@/features/data/period'
import type { IconName } from '@/ui/primitives'
import { color } from '@/theme/tokens'

import type { EvidenceGrade, SignalRecord, SignalResolution } from '@/features/data/api'
import { utcTime } from '@/features/data/format'

export type { EvidenceGrade, IndicatorValue, SignalRecord } from '@/features/data/api'

export const SIGNAL_NOTICE =
  "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps."

// Grade presentation. Every grade carries icon + text, never colour alone. "No edge" is neutral, never a winner style.
// `text` is the full badge copy; `kind` is the card's noun ("Signal" only for a rule that passed the locked test).
export const GRADE: Record<
  EvidenceGrade,
  { label: string; text: string; icon: IconName; bg: string; fg: string; rank: number; kind: string }
> = {
  EVIDENCE_QUALIFIED: {
    bg: color.paper,
    fg: color.brand,
    icon: 'circle-check',
    kind: 'Signal',
    label: 'Evidence-qualified',
    rank: 0,
    text: 'Evidence-qualified',
  },
  INSUFFICIENT_EVIDENCE: {
    bg: color.paper,
    fg: color.brand,
    icon: 'layers',
    kind: 'Rule triggered',
    label: 'Not enough history to judge',
    rank: 2,
    text: 'Not enough history to judge',
  },
  NO_EDGE: {
    bg: color.paper,
    fg: color.brand,
    icon: 'circle-minus',
    kind: 'Rule triggered',
    label: 'No edge after costs',
    rank: 3,
    text: 'Rule triggered · No edge after costs',
  },
  PENDING: {
    bg: color.paper,
    fg: color.brand,
    icon: 'clock',
    kind: 'Rule triggered',
    label: 'Evaluation pending',
    rank: 1,
    text: 'Evaluation pending',
  },
}

export const EMPTY_FEED_TEXT = 'No setups right now. We only show one when a tested condition appears.'

/** Outcome of a resolved signal in plain words (contract: TP, SL, TIMEOUT, GAP, NO_FILL). */
export const RESOLUTION_TEXT: Record<SignalResolution, { short: string; long: string }> = {
  GAP: {
    long: 'Closed after a gap in the data, at the worse of the next valid open and the stop.',
    short: 'Closed after a data gap',
  },
  NO_FILL: {
    long: 'No trade: the entry bar was missing or had no movement, so nothing was entered.',
    short: 'No trade (entry bar missing)',
  },
  SL: { long: 'The stop was hit before the target.', short: 'Stop hit first' },
  TIMEOUT: {
    long: 'Neither level was hit within the time limit, so it was closed at the limit.',
    short: 'Time limit reached',
  },
  TP: { long: 'The target was hit before the stop.', short: 'Target hit first' },
}

/** `grade_basis` values from the evidence endpoint, in plain words. Unknown values are simply not shown. */
export const GRADE_BASIS_TEXT: Record<string, string> = {
  NOT_SELECTED_TRAIN_VALIDATION_DESCRIPTIVE_ONLY:
    'This rule was not selected during train and validation, so its numbers are descriptive only.',
  VALIDATION_GATE_FAILED:
    'This rule did not pass the validation gate, so the sealed final test was not run. The numbers above are descriptive only.',
}

/** One vocabulary for how a past trade ended (T-A5-12 item 11): Target first / Stop first / Timeout. */
export function outcomeLegend(o: { tp: number; sl: number; timeout: number }) {
  const p = (v: number) => `${Math.round(v * 100)}%`
  return [
    { key: 'tp' as const, label: `Target first ${p(o.tp)}` },
    { key: 'sl' as const, label: `Stop first ${p(o.sl)}` },
    { key: 'timeout' as const, label: `Timeout ${p(o.timeout)}` },
  ]
}

/** The population behind the outcome bar: every simulated trade of the rule, a different count from the chart band. */
export const PAST_TRADES_LABEL = 'Past simulated trades'

export function pastTradesCaption(o: { n: number; n_effective?: number | null }, period: string | null): string {
  return `${PAST_TRADES_LABEL} (${period ?? 'train and validation'}${period ? ', train and validation' : ''}): ${o.n}${o.n_effective ? `, ${o.n_effective} non-overlapping` : ''} · observed fractions, not a probability`
}

/**
 * The grade badge's visible text. On a card (`withKind`) an unqualified grade is prefixed with the card's noun, "Rule
 * triggered · No edge after costs" (ADR 0003), so a trigger is never mistaken for a validated signal. "Signal" is only
 * ever the noun of an evidence-qualified card, which keeps the plain grade. The detail screen says the noun in its
 * headline, so its badge is the plain grade.
 */
export function gradeBadgeText(grade: EvidenceGrade, withKind: boolean): string {
  const g = GRADE[grade]
  return withKind && grade !== 'EVIDENCE_QUALIFIED' ? `${g.kind} · ${g.label}` : g.label
}

/** What a screen reader says for the card's noun, grade and direction: the noun once. */
export function gradeSpoken(grade: EvidenceGrade, direction: 'long' | 'short'): string {
  const g = GRADE[grade]
  return `${g.kind}, ${g.label.toLowerCase()}, ${direction}.`
}

function yearRange(p: { from_ts: number; to_ts: number }): string {
  const a = new Date(p.from_ts * 1000).getUTCFullYear()
  const b = new Date(p.to_ts * 1000).getUTCFullYear()
  return a === b ? `${a}` : `${a}–${b}`
}

/**
 * The Discover card's one line under the outcome bar (T-A5-18 item 2): the sample, the period and "not a probability",
 * which must stay next to the percentages. The full caption (with non-overlapping count and the exact months) is on
 * the detail screen.
 */
export function shortSampleLine(o: { n: number }, period: Period | null | undefined, plan?: number): string | null {
  // Never a figure without its dates (T-A5-20 TXT02); `plan` names the plan the figures belong to (TXT05).
  const p = validPeriod(period)
  if (!p) return null
  return `${plan ? `Plan ${plan} · ` : ''}${o.n} past cases · ${yearRange(p)} · not a probability`
}

/** 2781 -> "2,781". */
export function thousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/**
 * The line under the grade on the evidence screen (SIMPLE_CHANGES.md §2.2 item 4): the selected plan's existing count
 * and period, "Checked on 2,781 past cases, 2020–2025." Null without a usable dated period (never a count without
 * its dates).
 */
export function checkedLine(o: { n: number }, period: Period | null | undefined): string | null {
  const p = validPeriod(period)
  if (!p) return null
  return `Checked on ${thousands(o.n)} past cases, ${yearRange(p)}.`
}

/** The end text of the closed "How this plan did before" row: the count, "2,781 cases". */
export function casesCount(o: { n: number }): string {
  return `${thousands(o.n)} cases`
}

/** The summary shown on the closed "How this plan did before" row: the headline outcome with its sample and period. */
export function pastSummary(o: { n: number; tp_first: number }, period: Period | null | undefined): string | null {
  const p = validPeriod(period)
  if (!p) return null
  return `Target first ${Math.round(o.tp_first * 100)}% · ${o.n} cases · ${yearRange(p)}`
}

// The date gate lives in data/period.ts (T-A5-24) so the chart label can share it; re-exported for the signal screens.
export { validPeriod }

/** The first usable window of several sources, in order (the evidence's test window, then the setup's period). */
export function firstValidPeriod(...windows: (Partial<Period> | null | undefined)[]): Period | null {
  for (const w of windows) {
    const p = validPeriod(w)
    if (p) return p
  }
  return null
}

/** "Apr 2020 – Jul 2025", with the evidence's own note after it when the window came from the evidence. */
export function pastPeriodLabel(period: Period, note: string | null): string {
  return `${monthYear(period.from_ts)} – ${monthYear(period.to_ts)}${note ? ` · ${note}` : ''}`
}

/**
 * Outcome percentages are shown only together with a dated period (T-A5-20 TXT02, T-A5-21). While the dates are loading,
 * failed, missing or invalid, this returns null and the screen withholds the percentages. The returned window is the
 * validated one, so the outcomes are always paired with the dates that are printed.
 */
export function datedOutcomes<O>(
  o: O | null | undefined,
  period: Partial<Period> | null | undefined,
): { o: O; period: Period } | null {
  const p = validPeriod(period)
  return o && p ? { o, period: p } : null
}

/** The line that stands in for the percentages while their period is not usable (card and setups list). */
export const PERIOD_WITHHELD_TEXT = 'Past outcomes: — (test period not loaded)'

type SetupMix = { n: number; n_effective?: number | null; sl_first: number; timeout: number; tp_first: number }

/**
 * What a tested-setup card shows (T-A5-23): the outcome bar and its caption only when the setup's own period is a usable
 * window, otherwise the same withheld line as the signal card. No date is formatted outside this gate.
 */
export function setupCardView<O extends SetupMix>(s: {
  outcomes: O
  outcome_period?: Partial<Period> | null
}): { kind: 'shown'; o: O; caption: string } | { kind: 'withheld'; text: string } {
  const d = datedOutcomes(s.outcomes, s.outcome_period)
  if (!d) return { kind: 'withheld', text: PERIOD_WITHHELD_TEXT }
  return { caption: pastTradesCaption(d.o, pastPeriodLabel(d.period, null)), kind: 'shown', o: d.o }
}

/** The Chart key's "no dots drawn" sentence; the dates appear only when the evidence window is valid (T-A5-23). */
export function noDotsText(total: number, period: Period | null): string {
  const dates = period ? ` (${pastPeriodLabel(period, null)})` : ''
  return `The ${total} past triggers behind the evidence${dates} are earlier than the candles on this chart, so no dots are drawn.`
}

/** The per-card notice, short form (T-A5-20 TXT03, ADR 0003 §2). The full text is SIGNAL_NOTICE, once at the feed's end. */
export const CARD_NOTICE = 'Historical research, not financial advice.'

/** What a screen reader hears for a feed card: the facts the card shows, the figures with plan and period, the notice. */
export function signalCardLabel(c: {
  asset: string
  rule: string
  grade: EvidenceGrade
  direction: 'long' | 'short'
  trigger: string
  plans: number
  /** The short sample line as shown, or null while the figures are withheld. */
  caption: string | null
}): string {
  return [
    `${c.asset}, ${c.rule}.`,
    `Evidence grade: ${gradeSpoken(c.grade, c.direction)}`,
    `Triggered ${c.trigger}.`,
    `${c.plans} tested plan${c.plans > 1 ? 's' : ''}.`,
    c.caption ? `${c.caption}.` : '',
    CARD_NOTICE,
  ]
    .filter(Boolean)
    .join(' ')
}

/**
 * What a screen reader hears for a Discover row (SIMPLE_CHANGES.md §2.1): exactly what the row shows, the coin, what
 * the rule saw, the grade, the time and the short notice.
 */
export function signalRowLabel(c: { asset: string; rule: string; grade: EvidenceGrade; when: string }): string {
  return [`${c.asset}, ${c.rule}.`, `Evidence grade: ${gradeBadgeText(c.grade, true)}.`, `Triggered ${c.when}.`, CARD_NOTICE].join(' ')
}

/** One sentence under the detail heading, per grade (T-A5-18 item 4.2). Nothing but the grade's meaning. */
export const GRADE_EXPLAINER: Record<EvidenceGrade, string> = {
  EVIDENCE_QUALIFIED: 'Passed the publication bar for this asset in the sealed test.',
  INSUFFICIENT_EVIDENCE: 'Too few trades or incomplete data to judge this rule here. Shown for context only.',
  NO_EDGE: 'Tested, but no reliable edge after costs. Shown for transparency.',
  PENDING: 'The locked evaluation has not run yet, so there is no evidence either way.',
}

export const NET_RESULT_NOT_MEASURED = 'Not measured — the rule was not selected, so its final test was never run.'

/**
 * Why the net result is missing, from the evidence's own `grade_basis` and state. A missing figure alone does not say
 * why, so an unknown basis on pre-final evidence gets the one thing that is true of it: the sealed test was not run.
 */
export function notMeasuredText(e: { grade_basis?: string; state?: string }): string {
  if (e.grade_basis === 'NOT_SELECTED_TRAIN_VALIDATION_DESCRIPTIVE_ONLY') return NET_RESULT_NOT_MEASURED
  if (e.grade_basis === 'VALIDATION_GATE_FAILED') {
    return 'Not measured — the rule failed validation, so its final test was never run.'
  }
  if (e.state === 'LOCKED_FINAL') return 'Not measured — no net result is recorded for this test.'
  return 'Not measured — the sealed final test was not run.'
}

/**
 * The signal's status in plain words. The server keeps PUBLISHED until the entry bar is available to its job (after the
 * entry hour closes), so while PUBLISHED the text follows the clock: before the reference entry open it is waiting, from
 * then on the entry hour has started and is confirmed after it closes. `nowSec` is the app's clock (useNow).
 */
export function statusText(
  s: Pick<SignalRecord, 'status' | 'resolution' | 'reference_entry_ts'>,
  nowSec: number,
): string {
  if (s.status === 'RESOLVED') return s.resolution ? RESOLUTION_TEXT[s.resolution].short : 'Resolved'
  if (s.status === 'OPEN') return 'Open'
  const entry = s.reference_entry_ts
  if (entry === undefined) return 'Published · waiting for the next hourly open'
  return nowSec < entry
    ? `Published · waiting for the ${utcTime(entry)} open`
    : `Entry hour started ${utcTime(entry)} · confirmed after it closes`
}

/**
 * The chart's note while the plan is drawn from the trigger close because the real entry price is not known yet. The
 * real entry is set by the server after the entry hour closes (not when it opens), so the note follows the clock like
 * statusText does: before the reference entry the hour has not opened, from then on it is under way.
 */
export function provisionalChartNote(referenceEntryTs: number | undefined, nowSec: number): string {
  if (referenceEntryTs === undefined) {
    return 'The entry price is not known yet, so the plan is drawn from the trigger close.'
  }
  const at = utcTime(referenceEntryTs)
  return nowSec < referenceEntryTs
    ? `The ${at} entry hour has not opened yet, so the plan is drawn from the trigger close. It moves to the real entry after that hour closes.`
    : `The entry hour started ${at}. Until it closes, the plan is drawn from the trigger close; then it moves to the real entry.`
}

export function netRText(netR: number | null | undefined): string | null {
  if (netR === null || netR === undefined || !Number.isFinite(netR)) return null
  return `${netR > 0 ? '+' : netR < 0 ? '−' : ''}${Math.abs(netR).toFixed(2)}R after costs`
}
