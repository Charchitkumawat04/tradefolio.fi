// Descriptive indicator context and evidence lookup (ADR 0003 §4). Never used to make a signal.
import { atr, realizedVolatility, rsi, sma } from "./engine.ts";
import type { Bar } from "./engine.ts";
import evidenceFile from "./evidence.generated.json";
import { HOUR } from "./rules.ts";

type Quantiles = { n: number; quantiles: (number | null)[] };
interface RuleEvidence {
  evidence_grade: string;
  grade_basis: string;
  setup_id: string | null;
  outcomes: { n: number; n_effective: number | null; tp_first: number; sl_first: number; timeout: number } | null;
  outcome_period: { from_ts: number; to_ts: number } | null;
  forward_band: { n: number; offsets_h: number[]; p10: number[]; p50: number[]; p90: number[] } | null;
}
interface MarketEvidence { state: string; strategy_version: string; rules: Record<string, RuleEvidence>; indicators: Record<string, Quantiles> }
const EVIDENCE = evidenceFile as unknown as Record<string, MarketEvidence>;

export type Grade = "EVIDENCE_QUALIFIED" | "NO_EDGE" | "INSUFFICIENT_EVIDENCE" | "PENDING";

/** Grade from the locked-test evidence file. A signal is never EVIDENCE_QUALIFIED (ADR 0003 §2a addendum), and a missing file or rule is PENDING. */
export function gradeFor(marketId: string, ruleId: string): { grade: Grade; evidence: RuleEvidence | null } {
  const e = EVIDENCE[marketId]?.rules[ruleId] ?? null;
  if (!e) return { grade: "PENDING", evidence: null };
  const g = e.evidence_grade;
  if (g === "NO_EDGE" || g === "INSUFFICIENT_EVIDENCE") return { grade: g, evidence: e };
  return { grade: "PENDING", evidence: e }; // includes EVIDENCE_QUALIFIED: refused here until A0 decides otherwise
}

/** Percentile (0-100) of `value` within a 101-point quantile table, by linear interpolation. */
export function pctRank(value: number, q: (number | null)[]): number | null {
  if (q.length !== 101 || q.some((x) => x === null)) return null;
  const t = q as number[];
  if (value <= t[0]!) return 0;
  if (value >= t[100]!) return 100;
  let lo = 0;
  let hi = 100;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid]! <= value) lo = mid; else hi = mid;
  }
  const span = t[hi]! - t[lo]!;
  return span === 0 ? lo : lo + (value - t[lo]!) / span;
}

type Ind = { value: number; pct_rank?: number } | null;
export interface IndicatorContext { rsi_14: Ind; atr_14_pct: Ind; dist_mean_24h_pct: Ind; dist_mean_72h_pct: Ind; dist_mean_168h_pct: Ind; realized_vol_24h: Ind }

/** Causal values at `bars[index]` (completed bars only), defined exactly as in research/src/artifacts.ts. pct_rank is omitted when no table exists. */
export function indicatorContext(marketId: string, bars: readonly Bar[], index: number): IndicatorContext {
  const upto = bars.slice(0, index + 1);
  const tables = EVIDENCE[marketId]?.indicators ?? {};
  const mk = (name: string, value: number | null | undefined): Ind => {
    if (value === null || value === undefined || !Number.isFinite(value)) return null;
    const t = tables[name];
    const pr = t ? pctRank(value, t.quantiles) : null;
    return pr === null ? { value } : { value, pct_rank: pr };
  };
  const at = (xs: (number | null)[]) => xs[index] ?? null;
  const last = upto[index]!;
  const out: IndicatorContext = {
    rsi_14: null, atr_14_pct: null, dist_mean_24h_pct: null, dist_mean_72h_pct: null, dist_mean_168h_pct: null, realized_vol_24h: null,
  };
  try {
    out.rsi_14 = mk("rsi_14", at(rsi(upto, 14, HOUR)));
    const a = at(atr(upto, 14, HOUR));
    out.atr_14_pct = mk("atr_14_pct", a === null ? null : (100 * a) / last.c);
    out.realized_vol_24h = mk("realized_vol_24h", at(realizedVolatility(upto, 25, HOUR)));
    for (const w of [24, 72, 168] as const) {
      const prior = index >= 1 && index >= w ? sma(upto, w, HOUR)[index - 1] ?? null : null;
      const key = `dist_mean_${w}h_pct` as const;
      out[key] = mk(key, prior === null ? null : 100 * (last.c / prior - 1));
    }
  } catch {
    // a malformed series never blocks a signal; context is descriptive only
  }
  return out;
}
