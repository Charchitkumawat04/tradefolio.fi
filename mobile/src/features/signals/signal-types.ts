// Shapes from contracts/openapi.yaml v0.3 `SignalRecord` (ADR 0003). /v1/signals v0.3 is not live yet
// (T-A4-03), so Discover renders FIXTURES of this exact shape, labelled as fixtures on screen.

import type { IconName } from '@/ui/primitives'
import { color } from '@/theme/tokens'

export type EvidenceGrade = 'EVIDENCE_QUALIFIED' | 'NO_EDGE' | 'INSUFFICIENT_EVIDENCE' | 'PENDING'

export interface IndicatorValue {
  value: number
  pct_rank: number
}

export interface SignalRecord {
  id: string
  published_ts: number
  observed_ts: number
  strategy_version: string
  config_digest: string
  data_cutoff_ts: number
  market_id: string
  direction: 'LONG' | 'SHORT'
  entry_policy: string
  sl_price: number
  tp_price: number
  horizon_bars: number
  status: 'PUBLISHED' | 'OPEN' | 'RESOLVED'
  resolution?: 'TP' | 'SL' | 'TIMEOUT' | null
  net_r?: number | null
  record_hash: string
  rule_id?: string
  rule_name?: string
  setup_id?: string | null
  evidence_grade?: EvidenceGrade
  trigger_close_ts?: number
  reference_entry_ts?: number
  reference_entry_price?: number | null
  sl_pct?: number
  tp_pct?: number
  outcomes?: { n: number; n_effective?: number | null; tp_first: number; sl_first: number; timeout: number } | null
  indicators?: {
    rsi_14?: IndicatorValue | null
    atr_14_pct?: IndicatorValue | null
    dist_mean_24h_pct?: IndicatorValue | null
    dist_mean_72h_pct?: IndicatorValue | null
    dist_mean_168h_pct?: IndicatorValue | null
    realized_vol_24h?: IndicatorValue | null
  } | null
  resolved_ts?: number | null
  disclaimer?: string
}

export const SIGNAL_NOTICE =
  "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps."

// Grade presentation. Every grade carries icon + text, never colour alone. "No edge" is neutral, never a winner style.
export const GRADE: Record<EvidenceGrade, { label: string; icon: IconName; bg: string; fg: string; rank: number; kind: string }> = {
  EVIDENCE_QUALIFIED: { bg: color.mint100, fg: color.brand, icon: 'check-circle', kind: 'Signal', label: 'Evidence-qualified', rank: 0 },
  INSUFFICIENT_EVIDENCE: { bg: color.grey50, fg: color.inkMuted, icon: 'layers', kind: 'Rule triggered', label: 'Insufficient evidence', rank: 2 },
  NO_EDGE: { bg: color.grey50, fg: color.inkMuted, icon: 'minus-circle', kind: 'Rule triggered', label: 'No edge after costs', rank: 3 },
  PENDING: { bg: color.amberTint, fg: color.amberInk, icon: 'clock', kind: 'Rule triggered', label: 'Evaluation pending', rank: 1 },
}

export function sortSignals(list: SignalRecord[]) {
  return [...list].sort(
    (a, b) =>
      GRADE[a.evidence_grade ?? 'PENDING'].rank - GRADE[b.evidence_grade ?? 'PENDING'].rank ||
      (b.trigger_close_ts ?? 0) - (a.trigger_close_ts ?? 0),
  )
}
