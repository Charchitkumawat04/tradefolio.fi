// Setups and evidence served from precomputed research artifacts (research/evidence/*.json via build-evidence.mjs).
// PRE_FINAL: train + validation only, descriptive. No rule is evidence-qualified; nothing is computed here.
import { ApiError } from "../lib/errors.ts";
import { freshness, getMarket, MARKETS, sourceFor } from "../lib/markets.ts";
import evidenceFile from "../signals/evidence.generated.json";
import { COSTS, HORIZON_BARS, RULES, STRATEGY_VERSION } from "../signals/rules.ts";
import type { Rule } from "../signals/rules.ts";
import markersFile from "./markers.generated.json";

type Outcomes = { n: number; n_effective: number | null; tp_first: number; sl_first: number; timeout: number };
type Band = { n: number; offsets_h: number[]; p10: number[]; p50: number[]; p90: number[] };
interface RuleEv { evidence_grade: string; grade_basis: string; outcomes: Outcomes | null; outcome_period: { from_ts: number; to_ts: number; segment: string } | null; forward_band: Band | null }
const EV = evidenceFile as unknown as Record<string, { state: string; strategy_version: string; rules: Record<string, RuleEv> }>;
const MK = markersFile as unknown as Record<string, { dataset_digest: string; rules: Record<string, { t0: number; d: number[]; o: string }> }>;
const OUTCOME: Record<string, string> = { T: "TP", S: "SL", O: "TIMEOUT", G: "GAP", U: "UNRESOLVED", N: "NO_FILL" };

export const MARKER_DEFAULT_LIMIT = 500;
export const MARKER_MAX_LIMIT = 1000;
export const SETUP_MARKETS = MARKETS.filter((m) => m.priceKind === "aggregated_index");

export const setupId = (marketId: string, ruleId: string) => `${marketId}:${ruleId}`;
export function parseSetupId(id: string): { market: string; rule: Rule } | null {
  const i = id.lastIndexOf(":");
  if (i < 0) return null;
  const market = id.slice(0, i);
  const rule = RULES.find((r) => r.id === id.slice(i + 1));
  if (!rule || !SETUP_MARKETS.some((m) => m.id === market) || !EV[market]?.rules[rule.id]) return null;
  return { market, rule };
}

/** The contract's setup grade never says MEETS_THRESHOLD here: the locked test has not passed for any rule. */
const cardGrade = (g: string) => (g === "INSUFFICIENT_EVIDENCE" ? "INSUFFICIENT" : "WEAK");

export async function setupFeed(db: D1Database, now: number) {
  const cards = [];
  let worst: ReturnType<typeof freshness> | null = null;
  let cutoff: number | null = null;
  for (const m of SETUP_MARKETS) {
    const closes = await db.prepare(
      "SELECT close_ts, c FROM candles WHERE market_id = ?1 AND is_flat = 0 AND close_ts <= ?2 ORDER BY close_ts DESC LIMIT 48",
    ).bind(m.id, now).all<{ close_ts: number; c: number }>();
    const last = closes.results[0]?.close_ts ?? null;
    const f = freshness(last, now, m.intervalSeconds);
    if (worst === null || f.age_seconds > worst.age_seconds) worst = f;
    if (last !== null) cutoff = cutoff === null ? last : Math.min(cutoff, last);
    const spark = closes.results.map((r) => r.c).reverse();
    for (const rule of RULES) {
      const ev = EV[m.id]?.rules[rule.id];
      if (!ev || !ev.outcomes) continue;
      cards.push({
        id: setupId(m.id, rule.id), market_id: m.id, family: rule.family, name: rule.name, direction: "LONG" as const,
        published_ts: ev.outcome_period?.to_ts ?? 0, data_cutoff_ts: last ?? 0, strategy_version: STRATEGY_VERSION, horizon_bars: HORIZON_BARS,
        evidence_grade: cardGrade(ev.evidence_grade), outcomes: ev.outcomes, sparkline: spark,
        // extras proposed to A0 (not in contract v0.4.1): the grade as published and why, and the period the outcomes cover
        rule_id: rule.id, evidence_basis: ev.grade_basis, outcome_period: ev.outcome_period,
      });
    }
  }
  const fresh = worst ?? freshness(null, now, 3600);
  const allInsufficient = cards.length > 0 && cards.every((c) => c.evidence_grade === "INSUFFICIENT");
  let state: "NO_RELIABLE_SETUP" | "INSUFFICIENT_EVIDENCE" | "DATA_STALE" = allInsufficient ? "INSUFFICIENT_EVIDENCE" : "NO_RELIABLE_SETUP";
  let reason = allInsufficient
    ? "Every tested rule has too little evidence."
    : "All 24 tested rule and coin combinations failed the validation test or were not selected; none shows a reliable edge after costs. The cards below are descriptive history, not recommendations.";
  if (fresh.stale) {
    state = "DATA_STALE";
    reason = "The newest market data is older than two hours, so nothing is shown as current.";
  }
  return {
    state, reason, as_of_ts: now, data_cutoff_ts: cutoff ?? 0, strategy_version: STRATEGY_VERSION, setups: cards, freshness: fresh,
    source: { provider: "coingecko" as const, dataset: "coins/{solana,bitcoin,ethereum}/ohlc/range hourly", attribution: "Data provided by CoinGecko", attribution_url: "https://www.coingecko.com/en/api" },
  };
}

export function parseMarkerPaging(q: { limit?: string; offset?: string }) {
  let limit = MARKER_DEFAULT_LIMIT;
  let offset = 0;
  if (q.limit !== undefined) {
    if (!/^\d{1,4}$/.test(q.limit) || Number(q.limit) < 1 || Number(q.limit) > MARKER_MAX_LIMIT) {
      throw new ApiError(400, "INVALID_LIMIT", `limit must be an integer from 1 to ${MARKER_MAX_LIMIT}.`);
    }
    limit = Number(q.limit);
  }
  if (q.offset !== undefined) {
    if (!/^\d{1,6}$/.test(q.offset)) throw new ApiError(400, "INVALID_OFFSET", "offset must be a non-negative integer.");
    offset = Number(q.offset);
  }
  return { limit, offset };
}

/** Evidence-shaped payload for one rule on one market, from the pre-final artifact. */
export function evidenceFor(marketId: string, rule: Rule, paging: { limit: number; offset: number }, label: "PRESET_EVALUATED" | "EXPLORATORY" = "EXPLORATORY") {
  const ev = EV[marketId]!.rules[rule.id]!;
  const mk = MK[marketId]!;
  const m = getMarket(marketId)!;
  const raw = mk.rules[rule.id] ?? { t0: 0, d: [], o: "" };
  const total = raw.o.length;
  const markers: { trigger_close_ts: number; outcome: string }[] = [];
  let ts = raw.t0;
  for (let i = 0; i < total; i++) {
    ts += (raw.d[i] ?? 0) * 3600;
    if (i >= paging.offset && markers.length < paging.limit) markers.push({ trigger_close_ts: ts, outcome: OUTCOME[raw.o[i]!]! });
  }
  const period = ev.outcome_period!;
  const band = ev.forward_band;
  return {
    setup_id: setupId(marketId, rule.id),
    // These numbers come from train and validation only; the sealed final test was never run (the validation gate failed).
    label,
    market_id: marketId,
    direction: "LONG" as const,
    params: { sl: { kind: "PERCENT" as const, value: rule.sl * 100 }, tp: { kind: "PERCENT" as const, value: rule.tp * 100 }, horizon_bars: HORIZON_BARS },
    test_window: { segment: "ALL_HISTORY" as const, from_ts: period.from_ts, to_ts: period.to_ts },
    outcomes: ev.outcomes,
    costs: { fee_bps_per_side: COSTS.feeBpsPerSide, slippage_bps_per_side: COSTS.slippageBpsPerSide, half_spread_bps: COSTS.halfSpreadBps },
    same_bar_rule: "STOP_FIRST",
    methodology:
      "ADR 0002 (adr0002-v1): one of eight predeclared rules on CoinGecko aggregated hourly USD candles, long only, entry at the open one hour after the trigger close, stop and target as a percent of the fill, 24-hour limit, stop-first ties, base costs. The outcome mix and forward band cover the development history (train and validation, 2020-04 to 2025-06) for every trigger of the rule; they are descriptive. The sealed final test was not run because validation failed, so there is no locked evidence.",
    limitations: [
      "Pre-final and descriptive: no locked-test result exists for any rule.",
      "Aggregated index prices cannot be traded directly; fills, fees and slippage are modelled.",
      "Outcome fractions are historical frequencies, not probabilities of a future outcome.",
      "Triggers within 26 hours of each other overlap; n_effective is the non-overlapping count.",
    ],
    strategy_version: STRATEGY_VERSION,
    dataset_digest: mk.dataset_digest,
    source: sourceFor(m),
    forward_band: band ? { n: band.n, period_from_ts: period.from_ts, period_to_ts: period.to_ts, offsets_h: band.offsets_h, p10: band.p10, p50: band.p50, p90: band.p90 } : null,
    past_triggers: markers,
    // extras proposed to A0 (not in contract v0.4.1)
    state: "PRE_FINAL" as const,
    evidence_grade: ev.evidence_grade,
    grade_basis: ev.grade_basis,
    locked_evidence: null,
    past_triggers_total: total,
    past_triggers_next_offset: paging.offset + markers.length < total ? paging.offset + markers.length : null,
  };
}

/** A custom parameter set is served only when it is exactly one of the eight precomputed presets (no new research). */
export function experimentLookup(body: Record<string, unknown>): { market: string; rule: Rule } | null {
  const sl = body.sl as { kind?: unknown; value?: unknown } | undefined;
  const tp = body.tp as { kind?: unknown; value?: unknown } | undefined;
  if (typeof body.market_id !== "string" || typeof body.family !== "string" || body.direction !== "LONG") return null;
  if (!sl || !tp || sl.kind !== "PERCENT" || tp.kind !== "PERCENT") return null;
  if (body.horizon_bars !== HORIZON_BARS) return null;
  const rule = RULES.find((r) => r.family === body.family && Math.abs(r.sl * 100 - Number(sl.value)) < 1e-9 && Math.abs(r.tp * 100 - Number(tp.value)) < 1e-9);
  if (!rule || !SETUP_MARKETS.some((m) => m.id === body.market_id) || !EV[body.market_id]?.rules[rule.id]) return null;
  return { market: body.market_id, rule };
}
