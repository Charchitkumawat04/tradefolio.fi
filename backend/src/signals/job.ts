// Hourly signal job (ADR 0003 §2, §2a). Event-driven: a record exists only when a rule's condition holds on the
// just-completed bar. Append-only: published fields are never updated; resolution is written once.
import { sha256Hex } from "../lib/encoding.ts";
import { orderLevels } from "../lib/levels.ts";
import { MARKETS } from "../lib/markets.ts";
import { gradeFor, indicatorContext } from "./context.ts";
import { simulateTrade } from "./engine.ts";
import type { Bar } from "./engine.ts";
import { COSTS, FAMILIES, familyOf, HORIZON_BARS, HOUR, RESERVE_BARS, ruleFor, RULES, STRATEGY_VERSION, triggers } from "./rules.ts";
import type { Rule } from "./rules.ts";

export const DISCLAIMER =
  "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps.";
const MAX_AGE_S = 2 * HOUR; // the newest completed bar must be this fresh, otherwise the feed is stale and nothing is published
const DECISION_BARS = 400; // the recent decision window: latest bars only, independent of how old any pending signal is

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

/**
 * Forward resolution of one signal against stored bars, with the engine's execution rules at base costs.
 * `bars` must hold the decision bar, every stored bar up to the horizon end, and the first usable settled bar after it:
 * when the horizon bar is missing or flagged, that later bar is what lets the engine exit (GAP) or cancel (NO_FILL),
 * so a signal can never be stranded behind a hole in the data (R03).
 */
export function resolveOne(bars: readonly Bar[], s: Pick<Pending, "trigger_close_ts" | "sl_pct" | "tp_pct">) {
  const d = bars.findIndex((b) => b.closeTs === s.trigger_close_ts);
  if (d < 0 || !bars[d]!.valid) return { kind: "SKIP" as const };
  const horizonEnd = s.trigger_close_ts + (1 + HORIZON_BARS) * HOUR;
  let end = d;
  while (end + 1 < bars.length && bars[end + 1]!.closeTs <= horizonEnd) end++;
  const horizonBar = bars[end]!.closeTs === horizonEnd ? bars[end]! : null;
  if (!horizonBar || !horizonBar.valid) {
    // include later bars up to and including the first usable one
    while (end + 1 < bars.length) {
      end++;
      if (bars[end]!.valid) break;
    }
  }
  const entryBar = bars.find((b) => b.openTs === s.trigger_close_ts + HOUR);
  const result = simulateTrade({
    decisionBar: bars[d]!, bars: bars.slice(d + 1, end + 1), costs: COSTS, sameBarRule: "STOP_FIRST", intervalSeconds: HOUR, entryDelayBars: 1,
    spec: { direction: "LONG", horizonBars: HORIZON_BARS, slPct: s.sl_pct, tpPct: s.tp_pct },
  });
  const entryPrice = entryBar && entryBar.valid ? entryBar.o : null;
  if (result.status === "CLOSED") {
    const resolution = result.exitReason === "TP" ? "TP" : result.exitReason === "TIMEOUT" ? "TIMEOUT" : result.exitReason === "GAP" ? "GAP" : "SL";
    return { kind: "RESOLVED" as const, resolution, net_r: result.r, resolved_ts: result.exitTs, entryPrice };
  }
  if (result.status === "NO_FILL") {
    // No trade happened (entry bar flat or missing): contract v0.4.1 NO_FILL with net_r null.
    if (result.resolvedTs !== null) {
      return { kind: "RESOLVED" as const, resolution: "NO_FILL" as const, net_r: null, resolved_ts: Math.max(result.resolvedTs, s.trigger_close_ts), entryPrice: null };
    }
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
    // Recent decision window: the latest bars, newest first then reversed. Never widened by an old pending signal (R04).
    const rows = await env.DB.prepare(
      "SELECT open_ts, close_ts, o, h, l, c, v, is_flat FROM candles WHERE market_id = ?1 AND close_ts <= ?2 ORDER BY close_ts DESC LIMIT ?3",
    ).bind(m.id, now, DECISION_BARS).all<Row>();
    out.d1Statements++;
    const bars = rows.results.reverse().map(toBar);
    const stmts: D1PreparedStatement[] = [];
    const resolvedIds = new Set<string>();
    const insertAt: number[] = [];
    const open = pend.filter((p) => p.status !== "RESOLVED");
    // Targeted reads per pending signal: its own window, plus the first usable settled bar after the horizon.
    const reads = open.flatMap((s) => {
      const horizonEnd = s.trigger_close_ts + (1 + HORIZON_BARS) * HOUR;
      return [
        env.DB.prepare("SELECT open_ts, close_ts, o, h, l, c, v, is_flat FROM candles WHERE market_id = ?1 AND close_ts >= ?2 AND close_ts <= ?3 AND close_ts <= ?4 ORDER BY close_ts")
          .bind(m.id, s.trigger_close_ts, horizonEnd, now),
        env.DB.prepare("SELECT open_ts, close_ts, o, h, l, c, v, is_flat FROM candles WHERE market_id = ?1 AND close_ts > ?2 AND close_ts <= ?3 AND is_flat = 0 ORDER BY close_ts LIMIT 1")
          .bind(m.id, horizonEnd, now),
      ];
    });
    const readRes = reads.length ? await env.DB.batch<Row>(reads) : [];
    out.d1Statements += reads.length;

    // 1. forward resolution of unresolved signals
    for (const [k, s] of open.entries()) {
      let r: ReturnType<typeof resolveOne>;
      try { r = resolveOne([...readRes[2 * k]!.results, ...readRes[2 * k + 1]!.results].map(toBar), s); } catch (e) { out.notes.push(`${s.id}: ${e instanceof Error ? e.message : "error"}`); continue; }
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
  // Exact integer levels (A05). The locked rules always give usable levels; refuse loudly rather than publish a rounded-by-float guess.
  const levels = orderLevels(last.c, rule.sl, rule.tp);
  if (!levels) throw new RangeError(`no usable stop/target levels for ${marketId} ${rule.id} at close ${last.c}`);
  const pub: Publication = {
    id: await signalId(marketId, rule.id, last.closeTs), published_ts: now, observed_ts: last.closeTs, strategy_version: STRATEGY_VERSION,
    config_digest: digest, data_cutoff_ts: last.closeTs, market_id: marketId, direction: "LONG", entry_policy: "NEXT_HOUR_OPEN_AFTER_1H_DELAY",
    sl_price: levels.sl_price, tp_price: levels.tp_price, horizon_bars: HORIZON_BARS,
    rule_id: rule.id, rule_name: rule.name, setup_id: evidence?.setup_id ?? null, evidence_grade: grade, trigger_close_ts: last.closeTs,
    reference_entry_ts: last.closeTs + HOUR, sl_pct: rule.sl, tp_pct: rule.tp, outcomes: evidence?.outcomes ?? null, indicators: ctx,
    forward_band: fb && period ? { n: fb.n, period_from_ts: period.from_ts, period_to_ts: period.to_ts, offsets_h: fb.offsets_h, p10: fb.p10, p50: fb.p50, p90: fb.p90 } : null,
    disclaimer: DISCLAIMER,
  };
  return db.prepare(
    `INSERT OR IGNORE INTO signals (id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy,
       sl_price, tp_price, horizon_bars, status, record_hash, rule_id, rule_name, setup_id, evidence_grade, trigger_close_ts, reference_entry_ts,
       sl_pct, tp_pct, outcomes_json, indicators_json, forward_band_json, disclaimer)
     SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,'PUBLISHED',?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?24,?25
     WHERE NOT EXISTS (
       SELECT 1 FROM signals WHERE market_id = ?7 AND rule_id LIKE ?26 AND trigger_close_ts <> ?18
         AND (status <> 'RESOLVED' OR trigger_close_ts + ?27 > ?18))`,
  ).bind(
    pub.id, pub.published_ts, pub.observed_ts, pub.strategy_version, pub.config_digest, pub.data_cutoff_ts, pub.market_id, pub.direction, pub.entry_policy,
    pub.sl_price, pub.tp_price, pub.horizon_bars, await recordHash(pub), pub.rule_id, pub.rule_name, pub.setup_id, pub.evidence_grade,
    pub.trigger_close_ts, pub.reference_entry_ts, pub.sl_pct, pub.tp_pct,
    pub.outcomes === null ? null : canonical(pub.outcomes), canonical(pub.indicators), pub.forward_band === null ? null : canonical(pub.forward_band), pub.disclaimer,
    `${rule.family}-%`, RESERVE_BARS * HOUR,
  );
}
