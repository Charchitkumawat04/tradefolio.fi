// The evidence screen's sections in order (SIMPLE_CHANGES.md §2.2): what triggered with its grade, the plan tabs, the
// chart, the selected plan's levels, then "More" with four closed disclosures (past results, market context, live record,
// chart key), the order panel and one full notice. Pure, so the order and the closed-by-default rule are tested without
// a screen.

import type { SignalRecord } from '@/features/data/api'

export type DetailSectionKey =
  'header' | 'grade' | 'plan_tabs' | 'chart' | 'plan' | 'past' | 'context' | 'live' | 'chart_key' | 'order' | 'disclaimer'

export interface DetailSection {
  key: DetailSectionKey
  /** Shown as a tap-to-open row instead of an open card. */
  disclosure: boolean
  /** Always false: nothing opens by itself. */
  openByDefault: false
}

const section = (key: DetailSectionKey, disclosure = false): DetailSection => ({
  disclosure,
  key,
  openByDefault: false,
})

export function detailSections(planCount: number): DetailSection[] {
  return [
    section('header'),
    section('grade'),
    ...(planCount > 1 ? [section('plan_tabs')] : []),
    section('chart'),
    section('plan'),
    section('past', true),
    section('context', true),
    section('live', true),
    section('chart_key', true),
    section('order'),
    section('disclaimer'),
  ]
}

/** Only the plan the tabs select is shown; the tabs already switch it. Always exactly one entry. */
export function plansToRender<V>(variants: readonly V[], selectedIndex: number) {
  const index = Math.min(Math.max(selectedIndex, 0), variants.length - 1)
  return [{ index, number: index + 1, variant: variants[index]! }]
}

/** Resolved live signals of this group's rules on this market, newest first (from the latest signals the app loaded). */
export function resolvedRows(
  group: { market_id: string; variants: readonly { rule_id?: string }[] },
  signals: readonly SignalRecord[],
): SignalRecord[] {
  const rules = new Set(group.variants.map((v) => v.rule_id))
  return signals
    .filter((s) => s.market_id === group.market_id && rules.has(s.rule_id) && s.status === 'RESOLVED')
    .sort((a, b) => (b.resolved_ts ?? 0) - (a.resolved_ts ?? 0))
}

export function liveRecordSummary(resolvedCount: number): string {
  // The unit (plan results, both variants) and the window (the latest 200 signals the app loads), also when it is zero.
  return resolvedCount > 0
    ? `${resolvedCount} plan result${resolvedCount === 1 ? '' : 's'} · latest 200`
    : 'none in the latest 200'
}
