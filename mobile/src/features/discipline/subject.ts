// T-PD-16: what the pre-trade check and the diary entry are about. A signal, or the user's own idea (no signal,
// `setup_id: null`). Pure; no React.

import type { EvidenceGrade, SignalRecord } from '@/features/data/api'
import { OWN_IDEA_CLAIM, OWN_IDEA_ID } from '@/features/paper/own-idea'
import { plainRuleName } from '@/features/signals/plain-names'

export interface TradeSubject {
  /** The signal id, or OWN_IDEA_ID. */
  id: string
  market_id: string
  sl_pct?: number
  tp_pct?: number
  /** The diary's sentence: the rule name, or "Own idea". */
  claim: string
  grade: EvidenceGrade | null
  /** True for the user's own idea: the exits are the user's, not a signal's. */
  own: boolean
  /** T-PD-28: what the order is sent as; kept on the diary entry. */
  side?: 'long' | 'short'
  leverage?: number
}

export function signalSubject(s: SignalRecord): TradeSubject {
  return {
    claim: plainRuleName(s),
    grade: s.evidence_grade ?? null,
    id: s.id,
    market_id: s.market_id,
    own: false,
    sl_pct: s.sl_pct,
    tp_pct: s.tp_pct,
  }
}

export function ownIdeaSubject(a: { market_id: string; sl_pct: number | undefined; tp_pct: number | undefined }): TradeSubject {
  return { claim: OWN_IDEA_CLAIM, grade: null, id: OWN_IDEA_ID, market_id: a.market_id, own: true, sl_pct: a.sl_pct, tp_pct: a.tp_pct }
}

/** A diary entry with no signal behind it (no link to a signal page). */
export const isOwnIdea = (e: { signalId: string }) => e.signalId === OWN_IDEA_ID

/**
 * T-PD-18: a saved check row as shown on the entry. An own idea is measured at the user's own stop; entries saved before
 * the wording fix said "at this signal's stop", so that phrase is corrected when shown.
 */
export function entryRowText(e: { signalId: string }, r: { text: string }): string {
  return isOwnIdea(e) ? r.text.replaceAll("at this signal's stop", 'at your stop') : r.text
}
