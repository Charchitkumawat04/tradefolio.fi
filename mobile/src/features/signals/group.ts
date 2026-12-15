// One card per condition (ADR 0003 §2a): the -1 and -2 variants of a rule family on the same market and trigger bar are
// the same observed condition with two tested plans, so they are grouped and shown together.

import type { EvidenceGrade, SignalRecord } from '@/features/data/api'

export interface SignalGroup {
  key: string
  market_id: string
  rule_family: string
  trigger_close_ts: number
  /** Sorted by rule id, so the -1 plan comes before the -2 plan. */
  variants: SignalRecord[]
  /** The most cautious grade among the variants, so one card never claims more than its weakest plan. */
  grade: EvidenceGrade
  gradesDiffer: boolean
}

// Higher = fewer claims. Used to pick the row's grade (the weakest of its plans).
const RANK: Record<EvidenceGrade, number> = { EVIDENCE_QUALIFIED: 0, PENDING: 1, INSUFFICIENT_EVIDENCE: 2, NO_EDGE: 3 }

export function familyOf(s: Pick<SignalRecord, 'rule_family' | 'rule_id'>): string {
  if (s.rule_family) return s.rule_family
  return (s.rule_id ?? 'UNKNOWN').split('-')[0] ?? 'UNKNOWN'
}

export function triggerOf(s: Pick<SignalRecord, 'trigger_close_ts' | 'data_cutoff_ts'>): number {
  return s.trigger_close_ts ?? s.data_cutoff_ts
}

export function gradeRank(g: EvidenceGrade | undefined): number {
  return RANK[g ?? 'PENDING']
}

export function groupSignals(signals: SignalRecord[]): SignalGroup[] {
  const map = new Map<string, SignalRecord[]>()
  for (const s of signals) {
    const key = `${s.market_id}|${triggerOf(s)}|${familyOf(s)}`
    const list = map.get(key)
    if (list) list.push(s)
    else map.set(key, [s])
  }
  const groups: SignalGroup[] = []
  for (const [key, list] of map) {
    const variants = [...list].sort((a, b) => (a.rule_id ?? a.id).localeCompare(b.rule_id ?? b.id))
    const first = variants[0]!
    const grades = variants.map((v) => v.evidence_grade ?? 'PENDING')
    const grade = grades.reduce((worst, g) => (RANK[g] > RANK[worst] ? g : worst), grades[0]!)
    groups.push({
      grade,
      gradesDiffer: new Set(grades).size > 1,
      key,
      market_id: first.market_id,
      rule_family: familyOf(first),
      trigger_close_ts: triggerOf(first),
      variants,
    })
  }
  return sortGroups(groups)
}

/**
 * Newest first (SIMPLE_CHANGES.md §2.1, T-DT-07). This replaces A7's grade-first order: each row states its grade in
 * words, so the order no longer has to carry it.
 */
export function sortGroups(groups: SignalGroup[]): SignalGroup[] {
  return [...groups].sort((a, b) => b.trigger_close_ts - a.trigger_close_ts || a.key.localeCompare(b.key))
}

export function findGroup(groups: SignalGroup[], signalId: string): SignalGroup | undefined {
  return groups.find((g) => g.variants.some((v) => v.id === signalId))
}

/** The latest closed bar's family name for headings, e.g. "24h-high breakout" (both variants share the name). */
export function groupTitle(g: SignalGroup): string {
  const v = g.variants[0]!
  return v.rule_name ?? v.rule_id ?? g.rule_family
}
