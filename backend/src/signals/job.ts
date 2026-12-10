// Hourly signal job (ADR 0003 §2, §2a). Event-driven: a record exists only when a rule's condition holds on the
// just-completed bar. Append-only: published fields are never updated; resolution is written once.
import { sha256Hex } from "../lib/encoding.ts";
import { MARKETS } from "../lib/markets.ts";
import { gradeFor, indicatorContext } from "./context.ts";
import { simulateTrade } from "./engine.ts";
import type { Bar } from "./engine.ts";
import { COSTS, FAMILIES, familyOf, HORIZON_BARS, HOUR, RESERVE_BARS, ruleFor, RULES, STRATEGY_VERSION, triggers } from "./rules.ts";
import type { Rule } from "./rules.ts";

export const DISCLAIMER =
  "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps.";
const MAX_AGE_S = 2 * HOUR; // the newest completed bar must be this fresh, otherwise the feed is stale and nothing is published
const LOAD_BARS = 300;
const MAX_ROWS = 2500;

export interface JobResult { published: number; opened: number; resolved: number; d1Statements: number; notes: string[] }

/** Deterministic JSON: keys sorted at every level. The same bytes are hashed at publication and by any verifier. */
export function canonical(x: unknown): string {
  if (x === null || typeof x !== "object") return JSON.stringify(x);
  if (Array.isArray(x)) return `[${x.map(canonical).join(",")}]`;
  const o = x as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}

export const signalId = async (marketId: string, ruleId: string, triggerCloseTs: number) =>
  `sg_${(await sha256Hex(`${marketId}|${ruleId}|${triggerCloseTs}`)).slice(0, 20)}`;

export const configDigest = () =>
  sha256Hex(canonical({ strategy_version: STRATEGY_VERSION, rules: RULES.map((r) => ({ id: r.id, kind: r.kind, window: r.window, sl: r.sl, tp: r.tp })), costs: COSTS, horizon_bars: HORIZON_BARS, entry_delay_bars: 1, same_bar: "STOP_FIRST" }));

/** The publication record that record_hash covers. Rebuildable from the public API output. */
export interface Publication {
  id: string; published_ts: number; observed_ts: number; strategy_version: string; config_digest: string; data_cutoff_ts: number;
  market_id: string; direction: "LONG"; entry_policy: string; sl_price: number; tp_price: number; horizon_bars: number;
  rule_id: string; rule_name: string; setup_id: string | null; evidence_grade: string; trigger_close_ts: number; reference_entry_ts: number;
  sl_pct: number; tp_pct: number; outcomes: unknown; indicators: unknown; forward_band: unknown; disclaimer: string;
}
export const recordHash = (p: Publication) => sha256Hex(canonical(p));

interface Row { open_ts: number; close_ts: number; o: number; h: number; l: number; c: number; v: number | null; is_flat: number }
interface Pending { id: string; rule_id: string; trigger_close_ts: number; sl_pct: number; tp_pct: number; status: string; reference_entry_price: number | null }

const toBar = (r: Row): Bar => ({ openTs: r.open_ts, closeTs: r.close_ts, o: r.o, h: r.h, l: r.l, c: r.c, v: r.v, valid: r.is_flat === 0 });

/** Forward resolution of one signal against stored bars, with the engine's execution rules at base costs. */
export function resolveOne(bars: readonly Bar[], s: Pick<Pending, "trigger_close_ts" | "sl_pct" | "tp_pct">) {
  const d = bars.findIndex((b) => b.closeTs === s.trigger_close_ts);
  if (d < 0 || !bars[d]!.valid) return { kind: "SKIP" as const };
  let end = d;
  while (end + 1 < bars.length && bars[end + 1]!.closeTs <= s.trigger_close_ts + (1 + HORIZON_BARS) * HOUR) end++;
  while (end + 1 < bars.length && !bars[end]!.valid) end++; // an invalid last bar: include up to the next usable one
  const entryBar = bars.find((b) => b.openTs === s.trigger_close_ts + HOUR);
  const result = simulateTrade({
    decisionBar: bars[d]!, bars: bars.slice(d + 1, end + 1), costs: COSTS, sameBarRule: "STOP_FIRST", intervalSeconds: HOUR, entryDelayBars: 1,
    spec: { direction: "LONG", horizonBars: HORIZON_BARS, slPct: s.sl_pct, tpPct: s.tp_pct },
  });
  const entryPrice = entryBar && entryBar.valid ? entryBar.o : null;
  if (result.status === "CLOSED") {
    // The contract has no GAP resolution: a gap exit is a stop-type exit (worse of open and stop), reported as SL.
    const resolution = result.exitReason === "TP" ? "TP" : result.exitReason === "TIMEOUT" ? "TIMEOUT" : "SL";
    return { kind: "RESOLVED" as const, resolution, net_r: result.r, resolved_ts: result.exitTs, entryPrice };
  }
  if (result.status === "NO_FILL") {
    // No trade happened (entry bar flat/missing). Recorded as TIMEOUT with net_r null so the signal stops blocking its family.
    if (result.resolvedTs !== null) return { kind: "RESOLVED" as const, resolution: "TIMEOUT" as const, net_r: null, resolved_ts: result.resolvedTs, entryPrice: null };
    return { kind: "WAIT" as const };
  }
  return { kind: "OPEN" as const, entryPrice };
}

export async function runSignalJob(env: { DB: D1Database }, now: number): Promise<JobResult> {
  const out: JobResult = { published: 0, opened: 0, resolved: 0, d1Statements: 0, notes: [] };
  const digest = await configDigest();
  for (const m of MARKETS) {
    if (m.priceKind !== "aggregated_index") continue; // signals come from the research series only
    const sig = await env.DB.prepare(
      "SELECT id, rule_id, trigger_close_ts, sl_pct, tp_pct, status, reference_entry_price FROM signals WHERE market_id = ?1 AND rule_id IS NOT NULL AND (status <> 'RESOLVED' OR trigger_close_ts + ?2 > ?3)",
    ).bind(m.id, RESERVE_BARS * HOUR, now - MAX_AGE_S).all<Pending>();
    out.d1Statements++;
    const pend = sig.results;
    const oldest = pend.reduce((a, s) => Math.min(a, s.trigger_close_ts), now);
    const since = Math.min(now - LOAD_BARS * HOUR, oldest - 2 * HOUR);
    const rows = await env.DB.prepare(
      "SELECT open_ts, close_ts, o, h, l, c, v, is_flat FROM candles WHERE market_id = ?1 AND close_ts <= ?2 AND close_ts >= ?3 ORDER BY open_ts LIMIT ?4",
    ).bind(m.id, now, since, MAX_ROWS).all<Row>();
    out.d1Statements++;
    const bars = rows.results.map(toBar);
    const stmts: D1PreparedStatement[] = [];
    const resolvedIds = new Set<string>();
    const insertAt: number[] = [];

    // 1. forward resolution of unresolved signals
    for (const s of pend.filter((p) => p.status !== "RESOLVED")) {
      let r: ReturnType<typeof resolveOne>;
      try { r = resolveOne(bars, s); } catch (e) { out.notes.push(`${s.id}: ${e instanceof Error ? e.message : "error"}`); continue; }
      if (r.kind === "RESOLVED") {
        stmts.push(env.DB.prepare(
          "UPDATE signals SET reference_entry_price = COALESCE(reference_entry_price, ?2), status = 'RESOLVED', resolution = ?3, net_r = ?4, resolved_ts = ?5 WHERE id = ?1 AND status <> 'RESOLVED'",
        ).bind(s.id, r.entryPrice, r.resolution, r.net_r, r.resolved_ts));
        resolvedIds.add(s.id);
        out.resolved++;
      } else if (r.kind === "OPEN" && s.status === "PUBLISHED" && r.entryPrice !== null) {
        stmts.push(env.DB.prepare("UPDATE signals SET reference_entry_price = ?2, status = 'OPEN' WHERE id = ?1 AND status = 'PUBLISHED'").bind(s.id, r.entryPrice));
        out.opened++;
      }
    }

    // 2. event-driven evaluation of the newest completed bar
    const idx = bars.length - 1;
    const last = bars[idx];
    if (!last || !last.valid || now - last.closeTs > MAX_AGE_S) {
      out.notes.push(`${m.id}: no fresh usable bar, nothing evaluated`);
    } else {
      const ctx = indicatorContext(m.id, bars, idx);
      for (const fam of FAMILIES) {
        const rule0 = ruleFor(fam);
        if (!triggers(bars, idx, rule0)) continue;
        const blocked = pend.some((p) =>
          familyOf(p.rule_id) === fam && p.trigger_close_ts !== last.closeTs
          && ((p.status !== "RESOLVED" && !resolvedIds.has(p.id)) || p.trigger_close_ts + RESERVE_BARS * HOUR > last.closeTs));
        if (blocked) { out.notes.push(`${m.id} ${fam}: trigger skipped (open signal or 26 h reservation)`); continue; }
        for (const rule of RULES.filter((r) => r.family === fam)) {
          insertAt.push(stmts.length);
          stmts.push(await insertStatement(env.DB, m.id, rule, last, ctx, now, digest));
        }
      }
    }

    if (stmts.length) {
      const res = await env.DB.batch(stmts);
      out.d1Statements += stmts.length;
      out.published += insertAt.filter((i) => (res[i]!.meta.changes ?? 0) === 1).length;
    }
  }
  return out;
}

async function insertStatement(db: D1Database, marketId: string, rule: Rule, last: Bar, ctx: unknown, now: number, digest: string) {
  const { grade, evidence } = gradeFor(marketId, rule.id);
  const period = evidence?.outcome_period;
  const fb = evidence?.forward_band;
  const pub: Publication = {
    id: await signalId(marketId, rule.id, last.closeTs), published_ts: now, observed_ts: last.closeTs, strategy_version: STRATEGY_VERSION,
    config_digest: digest, data_cutoff_ts: last.closeTs, market_id: marketId, direction: "LONG", entry_policy: "NEXT_HOUR_OPEN_AFTER_1H_DELAY",
    sl_price: Math.round(last.c * (1 - rule.sl)), tp_price: Math.round(last.c * (1 + rule.tp)), horizon_bars: HORIZON_BARS,
    rule_id: rule.id, rule_name: rule.name, setup_id: evidence?.setup_id ?? null, evidence_grade: grade, trigger_close_ts: last.closeTs,
    reference_entry_ts: last.closeTs + HOUR, sl_pct: rule.sl, tp_pct: rule.tp, outcomes: evidence?.outcomes ?? null, indicators: ctx,
    forward_band: fb && period ? { n: fb.n, period_from_ts: period.from_ts, period_to_ts: period.to_ts, offsets_h: fb.offsets_h, p10: fb.p10, p50: fb.p50, p90: fb.p90 } : null,
    disclaimer: DISCLAIMER,
  };
  return db.prepare(
    `INSERT OR IGNORE INTO signals (id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy,
       sl_price, tp_price, horizon_bars, status, record_hash, rule_id, rule_name, setup_id, evidence_grade, trigger_close_ts, reference_entry_ts,
       sl_pct, tp_pct, outcomes_json, indicators_json, forward_band_json, disclaimer)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'PUBLISHED',?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25)`,
  ).bind(
    pub.id, pub.published_ts, pub.observed_ts, pub.strategy_version, pub.config_digest, pub.data_cutoff_ts, pub.market_id, pub.direction, pub.entry_policy,
    pub.sl_price, pub.tp_price, pub.horizon_bars, await recordHash(pub), pub.rule_id, pub.rule_name, pub.setup_id, pub.evidence_grade,
    pub.trigger_close_ts, pub.reference_entry_ts, pub.sl_pct, pub.tp_pct,
    pub.outcomes === null ? null : canonical(pub.outcomes), canonical(pub.indicators), pub.forward_band === null ? null : canonical(pub.forward_band), pub.disclaimer,
  );
}
