import type { SignalRecord } from '@/features/signals/signal-types'
import { SIGNAL_NOTICE } from '@/features/signals/signal-types'

// FIXTURES ONLY. Not market data, not evaluation results. Rule definitions follow ADR 0002 §2 (breakout above the
// prior 24h/72h high, reclaim of the 72h/168h mean; stop/target 1.0%/1.5% or 2.0%/3.0%, 24 h limit). Every number
// below is a round placeholder so the four evidence grades can be designed before /v1/signals v0.3 exists (T-A4-03).
// Trigger times are fixed in the past on purpose so no fixture reads as "now".
const T0 = 1796515200 // fixed fixture anchor (6 Dec 2026 00:00 UTC); never derived from the clock

function base(
  id: string,
  market: string,
  hoursAgo: number,
): Omit<SignalRecord, 'rule_id' | 'rule_name' | 'evidence_grade' | 'sl_pct' | 'tp_pct'> {
  const trig = T0 - hoursAgo * 3600
  return {
    config_digest: 'fixture',
    data_cutoff_ts: trig,
    direction: 'LONG',
    disclaimer: SIGNAL_NOTICE,
    entry_policy: 'NEXT_OPEN_AFTER_PUBLICATION_LAG',
    horizon_bars: 24,
    id,
    market_id: market,
    observed_ts: trig + 360,
    published_ts: trig + 420,
    record_hash: 'fixture',
    reference_entry_price: null,
    reference_entry_ts: trig + 3600,
    sl_price: 0,
    status: 'PUBLISHED',
    strategy_version: 'fixture',
    tp_price: 0,
    trigger_close_ts: trig,
  }
}

export const FIXTURE_SIGNALS: SignalRecord[] = [
  {
    ...base('fx-sol-b24', 'SOL-USD-1H', 0),
    evidence_grade: 'EVIDENCE_QUALIFIED',
    indicators: {
      atr_14_pct: { pct_rank: 50, value: 1.0 },
      dist_mean_168h_pct: { pct_rank: 70, value: 3.0 },
      dist_mean_24h_pct: { pct_rank: 80, value: 1.0 },
      dist_mean_72h_pct: { pct_rank: 75, value: 2.0 },
      realized_vol_24h: { pct_rank: 50, value: 0.0053 },
      rsi_14: { pct_rank: 80, value: 60 },
    },
    outcomes: { n: 200, n_effective: 150, sl_first: 0.4, timeout: 0.2, tp_first: 0.4 },
    rule_id: 'B24-1',
    rule_name: '24h-high breakout',
    sl_pct: 0.01,
    tp_pct: 0.015,
  },
  {
    ...base('fx-eth-m72', 'ETH-USD-1H', 2),
    evidence_grade: 'PENDING',
    indicators: {
      atr_14_pct: { pct_rank: 40, value: 1.0 },
      dist_mean_168h_pct: { pct_rank: 30, value: -1.0 },
      dist_mean_24h_pct: { pct_rank: 60, value: 0.5 },
      dist_mean_72h_pct: { pct_rank: 55, value: 0.2 },
      realized_vol_24h: { pct_rank: 40, value: 0.0048 },
      rsi_14: { pct_rank: 50, value: 50 },
    },
    outcomes: null,
    rule_id: 'M72-2',
    rule_name: '72h-mean reclaim',
    sl_pct: 0.02,
    tp_pct: 0.03,
  },
  {
    ...base('fx-btc-b72', 'BTC-USD-1H', 1),
    evidence_grade: 'NO_EDGE',
    indicators: {
      atr_14_pct: { pct_rank: 30, value: 0.5 },
      dist_mean_168h_pct: { pct_rank: 60, value: 1.0 },
      dist_mean_24h_pct: { pct_rank: 70, value: 0.5 },
      dist_mean_72h_pct: { pct_rank: 65, value: 1.0 },
      realized_vol_24h: { pct_rank: 30, value: 0.0095 },
      rsi_14: { pct_rank: 70, value: 60 },
    },
    outcomes: { n: 200, n_effective: 150, sl_first: 0.5, timeout: 0.2, tp_first: 0.3 },
    rule_id: 'B72-1',
    rule_name: '72h-high breakout',
    sl_pct: 0.01,
    tp_pct: 0.015,
  },
  {
    ...base('fx-sol-m168', 'SOL-USD-1H', 3),
    evidence_grade: 'INSUFFICIENT_EVIDENCE',
    indicators: null,
    outcomes: { n: 50, n_effective: 40, sl_first: 0.4, timeout: 0.3, tp_first: 0.3 },
    rule_id: 'M168-1',
    rule_name: '168h-mean reclaim',
    sl_pct: 0.01,
    tp_pct: 0.015,
  },
]

// Placeholder forward record for the detail screen design (resolved later from real candles in T-A4-03).
export const FIXTURE_FORWARD: { ts: number; resolution: 'TP' | 'SL' | 'TIMEOUT'; net_r: number }[] = [
  { net_r: 1.0, resolution: 'TP', ts: T0 - 30 * 3600 },
  { net_r: -1.0, resolution: 'SL', ts: T0 - 75 * 3600 },
  { net_r: 0.0, resolution: 'TIMEOUT', ts: T0 - 120 * 3600 },
]
