// Signal presentation helpers. The wire shapes live in features/data/api.ts (contract v0.5.0, ADR 0003).

import type { IconName } from '@/ui/primitives'
import { color } from '@/theme/tokens'

import type { EvidenceGrade, SignalRecord, SignalResolution } from '@/features/data/api'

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
    bg: color.mint100,
    fg: color.brand,
    icon: 'circle-check',
    kind: 'Signal',
    label: 'Evidence-qualified',
    rank: 0,
    text: 'Evidence-qualified',
  },
  INSUFFICIENT_EVIDENCE: {
    bg: color.grey50,
    fg: color.inkMuted,
    icon: 'layers',
    kind: 'Rule triggered',
    label: 'Not enough history to judge',
    rank: 2,
    text: 'Not enough history to judge',
  },
  NO_EDGE: {
    bg: color.grey50,
    fg: color.inkMuted,
    icon: 'circle-minus',
    kind: 'Rule triggered',
    label: 'No edge after costs',
    rank: 3,
    text: 'Rule triggered · No edge after costs',
  },
  PENDING: {
    bg: color.amberTint,
    fg: color.amberInk,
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

export const NET_RESULT_NOT_MEASURED = 'Not measured — the rule was not selected, so its final test was never run.'

export function statusText(s: Pick<SignalRecord, 'status' | 'resolution'>): string {
  if (s.status === 'RESOLVED') return s.resolution ? RESOLUTION_TEXT[s.resolution].short : 'Resolved'
  if (s.status === 'OPEN') return 'Open'
  return 'Published · waiting for the next hourly open'
}

export function netRText(netR: number | null | undefined): string | null {
  if (netR === null || netR === undefined || !Number.isFinite(netR)) return null
  return `${netR > 0 ? '+' : netR < 0 ? '−' : ''}${Math.abs(netR).toFixed(2)}R after costs`
}
