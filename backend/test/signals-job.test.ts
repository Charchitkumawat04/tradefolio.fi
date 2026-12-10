import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { indicatorContext, gradeFor, pctRank } from "../src/signals/context.ts";
import { canonical, configDigest, recordHash, resolveOne, runSignalJob } from "../src/signals/job.ts";
import type { Publication } from "../src/signals/job.ts";
import { FAMILIES, RULES, ruleFor, triggers } from "../src/signals/rules.ts";
import type { Bar } from "../src/signals/engine.ts";
import { assertContract, call, H, HOUR, insertSignal, resetDb } from "./helpers.ts";

const MKT = "SOL-USD-1H";
const P = 100_000_000; // 100 USD in micro-USD
interface Row { closeTs: number; o: number; h: number; l: number; c: number; flat?: boolean }

/** `n` consecutive bars ending at close `end`, small alternating wobble around `base`, then the caller's tail. */
function wobble(n: number, end: number, base = P): Row[] {
  const rows: Row[] = [];
  let prev = base;
  for (let i = 0; i < n; i++) {
    const c = base + (i % 2 === 0 ? 1000 : -1000);
    rows.push({ closeTs: end - (n - 1 - i) * HOUR, o: prev, h: Math.max(prev, c) + 500, l: Math.min(prev, c) - 500, c });
    prev = c;
  }
  return rows;
}
const next = (prev: Row, c: number, extra: Partial<Row> = {}): Row => ({
  closeTs: prev.closeTs + HOUR, o: prev.c, h: Math.max(prev.c, c) + 500, l: Math.min(prev.c, c) - 500, c, ...extra,
});
async function insertBars(rows: Row[], market = MKT) {
  const stmts = rows.map((r) =>
    env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o,h,l,c,v,is_flat,first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,?8,?3)")
      .bind(market, r.closeTs - HOUR, r.closeTs, r.o, r.h, r.l, r.c, r.flat ? 1 : 0));
  for (let i = 0; i < stmts.length; i += 80) await env.DB.batch(stmts.slice(i, i + 80));
}
const toBars = (rows: Row[]): Bar[] => rows.map((r) => ({ openTs: r.closeTs - HOUR, closeTs: r.closeTs, o: r.o, h: r.h, l: r.l, c: r.c, v: null, valid: !r.flat }));

async function clearSignals() {
  await env.DB.prepare("DROP TRIGGER signals_no_delete").run();
  await env.DB.prepare("DELETE FROM signals").run();
  await env.DB.prepare("CREATE TRIGGER signals_no_delete BEFORE DELETE ON signals BEGIN SELECT RAISE(ABORT, 'signals is append-only'); END").run();
}
const all = () => env.DB.prepare("SELECT * FROM signals ORDER BY rule_id").all<any>().then((r) => r.results);
const NOW = H + 300;

/** 200 quiet bars, then one close well above every window: a breakout on the last bar. */
function breakoutSeries(end = H): Row[] {
  const quiet = wobble(199, end - HOUR);
  return [...quiet, next(quiet[quiet.length - 1]!, P + 2_000_000)];
}

beforeEach(async () => { await resetDb(); await clearSignals(); });

describe("rules as data", () => {
  it("exactly the eight ADR 0002 rules with their parameters", () => {
    expect(RULES.map((r) => [r.id, r.window, r.sl, r.tp, r.kind])).toEqual([
      ["B24-1", 24, 0.01, 0.015, "BREAKOUT"], ["B24-2", 24, 0.02, 0.03, "BREAKOUT"],
      ["B72-1", 72, 0.01, 0.015, "BREAKOUT"], ["B72-2", 72, 0.02, 0.03, "BREAKOUT"],
      ["R72-1", 72, 0.01, 0.015, "RECLAIM"], ["R72-2", 72, 0.02, 0.03, "RECLAIM"],
      ["R168-1", 168, 0.01, 0.015, "RECLAIM"], ["R168-2", 168, 0.02, 0.03, "RECLAIM"],
    ]);
  });

  it("breakout rules trigger when the close exceeds the prior 24h / 72h high, not at the level", () => {
    const quiet = wobble(199, H - HOUR);
    const last = quiet[quiet.length - 1]!;
    const prior24 = Math.max(...quiet.slice(-24).map((r) => r.h));
    const prior72 = Math.max(...quiet.slice(-72).map((r) => r.h));
    for (const [fam, level] of [["B24", prior24], ["B72", prior72]] as const) {
      const rule = ruleFor(fam);
      expect(triggers(toBars([...quiet, next(last, level)]), 199, rule), `${fam} at the level`).toBe(false);
      expect(triggers(toBars([...quiet, next(last, level + 1)]), 199, rule), `${fam} above the level`).toBe(true);
    }
  });

  it("reclaim rules need the close 72h/168h ago below the mean, the prior close at or below it, and a close above it", () => {
    for (const [fam, w] of [["R72", 72], ["R168", 168]] as const) {
      const n = w + 40;
      const rows = wobble(n, H - HOUR);
      // the bar `w` bars before the trigger closes far below the mean
      const idx = n - w;
      rows[idx] = { ...rows[idx]!, c: P - 5_000_000, l: P - 5_000_500 };
      // the close just before the trigger sits below the mean (about P - 70_000 for 72 bars)
      rows[n - 1] = { ...rows[n - 1]!, c: P - 200_000, l: P - 200_500 };
      const last = rows[rows.length - 1]!;
      const trig = next(last, P + 3000);
      expect(triggers(toBars([...rows, trig]), n, ruleFor(fam)), fam).toBe(true);
      // if the bar w ago is not below the mean, it is not a reclaim
      const control = wobble(n, H - HOUR);
      control[idx] = { ...control[idx]!, c: P + 5_000_000, h: P + 5_000_500 };
      control[n - 1] = { ...control[n - 1]!, c: P - 200_000, l: P - 200_500 };
      expect(triggers(toBars([...control, next(control[control.length - 1]!, P + 3000)]), n, ruleFor(fam)), `${fam} control`).toBe(false);
    }
  });

  it("a flat bar or a missing bar inside the window breaks it", () => {
    const rows = breakoutSeries();
    expect(triggers(toBars(rows), 199, ruleFor("B24"))).toBe(true);
    const flat = rows.map((r, i) => (i === 190 ? { ...r, flat: true } : r));
    expect(triggers(toBars(flat), 199, ruleFor("B24"))).toBe(false);
    const gap = rows.filter((_, i) => i !== 190);
    expect(triggers(toBars(gap), 198, ruleFor("B24"))).toBe(false);
    // outside the 24-bar window the same defects do not matter
    const far = rows.map((r, i) => (i === 100 ? { ...r, flat: true } : r));
    expect(triggers(toBars(far), 199, ruleFor("B24"))).toBe(true);
  });
});

describe("evidence and context", () => {
  it("grades come from research/evidence; EVIDENCE_QUALIFIED is never produced", () => {
    for (const m of ["SOL-USD-1H", "BTC-USD-1H", "ETH-USD-1H"]) {
      for (const r of RULES) expect(["NO_EDGE", "INSUFFICIENT_EVIDENCE"]).toContain(gradeFor(m, r.id).grade);
    }
    expect(gradeFor("DOGE-USD-1H", "B24-1").grade).toBe("PENDING");
    expect(gradeFor("SOL-USD-1H", "B24-9").grade).toBe("PENDING");
  });

  it("percentile ranks interpolate a 101-point table and clamp", () => {
    const q = Array.from({ length: 101 }, (_, i) => i);
    expect(pctRank(50, q)).toBe(50);
    expect(pctRank(12.5, q)).toBeCloseTo(12.5);
    expect(pctRank(-3, q)).toBe(0);
    expect(pctRank(1e9, q)).toBe(100);
    expect(pctRank(5, [1, 2])).toBeNull();
  });

  it("indicator context is causal: changing a later bar does not change the value at an earlier index", () => {
    const rows = toBars(breakoutSeries());
    const at = (b: Bar[]) => indicatorContext(MKT, b, 150);
    const a = at(rows);
    const tampered = rows.map((b, i) => (i > 150 ? { ...b, c: b.c * 2, h: b.h * 2 } : b));
    expect(at(tampered)).toEqual(a);
    expect(a.rsi_14?.value).toBeGreaterThan(0);
    expect(a.rsi_14?.pct_rank).toBeGreaterThanOrEqual(0);
  });
});

describe("signal job: publication", () => {
  it("publishes both variants of a triggered family, with evidence, context, notice and a verifiable hash", async () => {
    await insertBars(breakoutSeries());
    const r = await runSignalJob(env, NOW);
    const rows = await all();
    const b24 = rows.filter((x) => x.rule_id.startsWith("B24-"));
    expect(b24.map((x) => x.rule_id)).toEqual(["B24-1", "B24-2"]);
    expect(r.published).toBe(rows.length);
    const [one, two] = b24;
    expect(one).toMatchObject({
      market_id: MKT, direction: "LONG", status: "PUBLISHED", trigger_close_ts: H, reference_entry_ts: H + HOUR, observed_ts: H, data_cutoff_ts: H,
      published_ts: NOW, sl_pct: 0.01, tp_pct: 0.015, horizon_bars: 24, reference_entry_price: null, resolution: null, net_r: null, resolved_ts: null,
      strategy_version: "adr0002-v1",
    });
    expect(two).toMatchObject({ sl_pct: 0.02, tp_pct: 0.03, trigger_close_ts: H });
    // A05: integer half-up levels from the decision close, computed here with an independent exact formula
    const close = BigInt(P + 2_000_000);
    const hu = (factorBp: bigint) => Number((2n * close * factorBp + 10_000n) / 20_000n);
    expect(one.sl_price).toBe(hu(9_900n));
    expect(one.tp_price).toBe(hu(10_150n));
    expect(two.sl_price).toBe(hu(9_800n));
    expect(two.tp_price).toBe(hu(10_300n));
    expect(["NO_EDGE", "INSUFFICIENT_EVIDENCE"]).toContain(one.evidence_grade);
    expect(rows.every((x) => x.evidence_grade !== "EVIDENCE_QUALIFIED")).toBe(true);
    expect(one.disclaimer).toBe("Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps.");

    const api = await call("/v1/signals");
    expect(api.status).toBe(200);
    assertContract("/v1/signals", "get", 200, api.json);
    const rec = api.json.signals.find((x: any) => x.rule_id === "B24-1");
    expect(rec.outcomes.n).toBeGreaterThan(100);
    expect(rec.forward_band.offsets_h).toHaveLength(25);
    expect(rec.indicators.rsi_14.pct_rank).toBeGreaterThanOrEqual(0);
    // anyone can rebuild the hash from the public fields
    const pub: Publication = {
      id: rec.id, published_ts: rec.published_ts, observed_ts: rec.observed_ts, strategy_version: rec.strategy_version, config_digest: rec.config_digest,
      data_cutoff_ts: rec.data_cutoff_ts, market_id: rec.market_id, direction: rec.direction, entry_policy: rec.entry_policy, sl_price: rec.sl_price,
      tp_price: rec.tp_price, horizon_bars: rec.horizon_bars, rule_id: rec.rule_id, rule_name: rec.rule_name, setup_id: rec.setup_id ?? null,
      evidence_grade: rec.evidence_grade, trigger_close_ts: rec.trigger_close_ts, reference_entry_ts: rec.reference_entry_ts, sl_pct: rec.sl_pct,
      tp_pct: rec.tp_pct, outcomes: rec.outcomes ?? null, indicators: rec.indicators, forward_band: rec.forward_band ?? null, disclaimer: rec.disclaimer,
    };
    expect(await recordHash(pub)).toBe(rec.record_hash);
    expect(rec.config_digest).toBe(await configDigest());
  });

  it("is idempotent: re-running the job at the same time or later publishes nothing new", async () => {
    await insertBars(breakoutSeries());
    await runSignalJob(env, NOW);
    const before = await all();
    const again = await runSignalJob(env, NOW);
    const later = await runSignalJob(env, NOW + 600);
    expect(again.published).toBe(0);
    expect(later.published).toBe(0);
    expect(await all()).toEqual(before);
  });

  it("is event-driven: a quiet market, a stale feed and a flat newest bar publish nothing", async () => {
    await insertBars(wobble(200, H));
    expect((await runSignalJob(env, NOW)).published).toBe(0);
    expect(await all()).toHaveLength(0);

    await resetDb();
    await insertBars(breakoutSeries());
    expect((await runSignalJob(env, H + 3 * HOUR)).published).toBe(0); // newest bar is 3 h old: stale
    const flatLast = breakoutSeries().map((r, i, a) => (i === a.length - 1 ? { ...r, flat: true } : r));
    await resetDb();
    await insertBars(flatLast);
    expect((await runSignalJob(env, NOW)).published).toBe(0);
    expect(await all()).toHaveLength(0);
  });

  it("does not repeat: the same rule family on the same coin is skipped while a signal is open or inside its 26 h reservation", async () => {
    const rows = breakoutSeries();
    await insertBars(rows);
    await runSignalJob(env, NOW);
    expect((await all()).filter((x) => x.rule_id.startsWith("B24-"))).toHaveLength(2);
    // one hour later the market breaks out again
    const again = next(rows[rows.length - 1]!, P + 4_000_000);
    await insertBars([again]);
    const r = await runSignalJob(env, NOW + HOUR);
    expect(r.notes.join("|")).toContain("B24: trigger skipped");
    expect((await all()).filter((x) => x.rule_id.startsWith("B24-"))).toHaveLength(2);
  });

  it("reservation edge: published again once 26 h have passed and the first is resolved; a still-open older signal keeps blocking", async () => {
    await insertBars(breakoutSeries());
    await runSignalJob(env, NOW);
    // 26 h later: first signal's bars (quiet drift) resolve it; a new breakout is then a new event
    let prev = breakoutSeries().slice(-1)[0]!;
    const tail: Row[] = [];
    for (let i = 0; i < 26; i++) { prev = next(prev, P + 2_000_000 + (i % 2 ? 1000 : -1000)); tail.push(prev); }
    tail.push(next(prev, P + 9_000_000));
    await insertBars(tail);
    const trigTs = H + 27 * HOUR;
    const r = await runSignalJob(env, trigTs + 300);
    const b24 = (await all()).filter((x) => x.rule_id.startsWith("B24-"));
    expect(b24.filter((x) => x.trigger_close_ts === H).every((x) => x.status === "RESOLVED")).toBe(true);
    expect(b24.filter((x) => x.trigger_close_ts === trigTs)).toHaveLength(2);
    expect(r.resolved).toBeGreaterThanOrEqual(2);

    // an unresolved older signal blocks even past its reservation
    await clearSignals();
    await insertSignal({ id: "old1", market_id: MKT, status: "OPEN", rule_id: "B24-1", trigger_close_ts: trigTs - 400 * HOUR }); // its bars are not stored, so data cannot resolve it
    const blocked = await runSignalJob(env, trigTs + 300);
    expect(blocked.notes.join("|")).toContain("B24: trigger skipped");
  });
});

describe("signal job: forward resolution", () => {
  const base = () => breakoutSeries();
  const entryOpen = P + 2_000_000; // the entry bar opens at the trigger close
  const friction = 0.0015;
  const fee = 0.001;
  /** Independent net R for a fill at `entryRaw` exiting at `exitRef`. */
  const expectedR = (exitRef: number, sl: number) => {
    const entry = entryOpen * (1 + friction);
    const exit = exitRef * (1 - friction);
    return (exit - entry - fee * entry - fee * exit) / (entry * sl);
  };
  async function setup(tail: (last: Row) => Row[]) {
    const rows = base();
    await insertBars(rows);
    await runSignalJob(env, NOW);
    const t = tail(rows[rows.length - 1]!);
    await insertBars(t);
    return t[t.length - 1]!.closeTs;
  }
  const one = async (rule: string) => (await all()).find((x) => x.rule_id === rule)!;

  it("entry bar known, exit not yet: OPEN with reference_entry_price = that bar's raw open; published fields untouched", async () => {
    const end = await setup((l) => [next(l, entryOpen + 100)]); // the delay bar; the entry bar opens at its close
    const before = await one("B24-1");
    await insertBars([next({ closeTs: end, o: 0, h: 0, l: 0, c: entryOpen + 100 }, entryOpen + 200)]);
    await runSignalJob(env, end + HOUR + 300);
    const s = await one("B24-1");
    expect(s.status).toBe("OPEN");
    expect(s.reference_entry_price).toBe(entryOpen + 100);
    expect(s.resolution).toBeNull();
    for (const k of ["record_hash", "sl_price", "tp_price", "published_ts", "indicators_json", "outcomes_json"]) expect(s[k]).toEqual(before[k]);
  });

  it("take profit: resolves TP with net R from the base-cost model", async () => {
    // bar 1 (opens H) is skipped by the one-hour delay; the entry bar opens at H+1h
    const end = await setup((l) => {
      const skip = next(l, entryOpen);
      const entry: Row = { closeTs: skip.closeTs + HOUR, o: entryOpen, h: entryOpen + 100, l: entryOpen - 100, c: entryOpen };
      const hit: Row = { closeTs: entry.closeTs + HOUR, o: entryOpen, h: entryOpen * 1.05, l: entryOpen - 100, c: entryOpen * 1.02 };
      return [skip, entry, hit];
    });
    await runSignalJob(env, end + 300);
    const s = await one("B24-1");
    expect(s).toMatchObject({ status: "RESOLVED", resolution: "TP", reference_entry_price: entryOpen, resolved_ts: end });
    const tp = entryOpen * (1 + friction) * 1.015;
    expect(s.net_r).toBeCloseTo(expectedR(tp, 0.01), 6);
    expect(s.net_r).toBeGreaterThan(0);
    const wide = await one("B24-2");
    expect(wide.resolution).toBe("TP"); // 3 % target is 1.05 high away: hit as well
    expect(wide.net_r).toBeCloseTo(expectedR(entryOpen * (1 + friction) * 1.03, 0.02), 6);
  });

  it("stop loss, and stop first when one bar reaches both", async () => {
    const end = await setup((l) => {
      const skip = next(l, entryOpen);
      const entry: Row = { closeTs: skip.closeTs + HOUR, o: entryOpen, h: entryOpen + 100, l: entryOpen - 100, c: entryOpen };
      const both: Row = { closeTs: entry.closeTs + HOUR, o: entryOpen, h: entryOpen * 1.05, l: entryOpen * 0.95, c: entryOpen };
      return [skip, entry, both];
    });
    await runSignalJob(env, end + 300);
    const s = await one("B24-1");
    expect(s).toMatchObject({ status: "RESOLVED", resolution: "SL" });
    expect(s.net_r).toBeCloseTo(expectedR(entryOpen * (1 + friction) * 0.99, 0.01), 6);
    expect(s.net_r).toBeLessThan(-1);
  });

  it("timeout after 24 held bars when neither level is reached", async () => {
    const end = await setup((l) => {
      const out: Row[] = [next(l, entryOpen)];
      let prev = out[0]!;
      for (let i = 0; i < 25; i++) { prev = { closeTs: prev.closeTs + HOUR, o: entryOpen, h: entryOpen + 200, l: entryOpen - 200, c: entryOpen + (i % 2 ? 10 : -10) }; out.push(prev); }
      return out;
    });
    await runSignalJob(env, end + 300);
    const s = await one("B24-1");
    expect(s).toMatchObject({ status: "RESOLVED", resolution: "TIMEOUT" });
    expect(s.net_r).toBeLessThan(0); // costs on a flat trade
    expect(s.resolved_ts).toBe(H + 25 * HOUR); // entry bar closes H+2h; the 24th held bar closes H+25h
  });

  it("gap: a missing bar then a reopen below the stop exits at the worse price and is reported as GAP", async () => {
    const end = await setup((l) => {
      const skip = next(l, entryOpen);
      const entry: Row = { closeTs: skip.closeTs + HOUR, o: entryOpen, h: entryOpen + 100, l: entryOpen - 100, c: entryOpen };
      // one hour is missing, the next bar opens 10 % lower
      const after: Row = { closeTs: entry.closeTs + 2 * HOUR, o: entryOpen * 0.9, h: entryOpen * 0.91, l: entryOpen * 0.89, c: entryOpen * 0.9 };
      return [skip, entry, after];
    });
    await runSignalJob(env, end + 300);
    const s = await one("B24-1");
    expect(s).toMatchObject({ status: "RESOLVED", resolution: "GAP" });
    expect(s.net_r).toBeLessThan(-5); // 10 % below a 1 % stop
    assertContract("/v1/signals", "get", 200, (await call("/v1/signals?status=RESOLVED")).json);
  });

  it("resolveOne is pure on bars: the same bars give the same answer", () => {
    const rows = toBars([...base()]);
    const a = resolveOne(rows, { trigger_close_ts: H, sl_pct: 0.01, tp_pct: 0.015 });
    expect(a.kind).toBe("WAIT");
    expect(resolveOne(rows, { trigger_close_ts: H, sl_pct: 0.01, tp_pct: 0.015 })).toEqual(a);
  });
});

describe("append-only schema (B11)", () => {
  async function published() {
    await insertBars(breakoutSeries());
    await runSignalJob(env, NOW);
    return (await all())[0]!;
  }
  const fields: [string, string][] = [
    ["rule_id", "'X'"], ["rule_name", "'X'"], ["setup_id", "'X'"], ["evidence_grade", "'PENDING'"], ["trigger_close_ts", "1"],
    ["reference_entry_ts", "1"], ["sl_pct", "0.5"], ["tp_pct", "0.5"], ["outcomes_json", "'{}'"], ["indicators_json", "'{}'"],
    ["forward_band_json", "'{}'"], ["disclaimer", "'x'"], ["record_hash", "'x'"], ["published_ts", "1"], ["sl_price", "1"], ["market_id", "'BTC-USD-1H'"],
  ];
  it.each(fields)("UPDATE of published field %s fails", async (col, val) => {
    const s = await published();
    await expect(env.DB.prepare(`UPDATE signals SET ${col} = ${val} WHERE id = ?1`).bind(s.id).run()).rejects.toThrow();
  });

  it("entry price and resolved_ts are write-once; commitment is first-write-wins; status never moves backwards", async () => {
    const s = await published();
    await env.DB.prepare("UPDATE signals SET reference_entry_price = 5, status = 'OPEN' WHERE id = ?1").bind(s.id).run();
    await expect(env.DB.prepare("UPDATE signals SET reference_entry_price = 6 WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET status = 'PUBLISHED' WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
    await env.DB.prepare("UPDATE signals SET commitment_cluster = 'devnet', commitment_tx = 'sig1' WHERE id = ?1").bind(s.id).run();
    await expect(env.DB.prepare("UPDATE signals SET commitment_tx = 'sig2' WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET commitment_tx = NULL, commitment_cluster = NULL WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET status = 'RESOLVED' WHERE id = ?1").bind(s.id).run()).rejects.toThrow(); // needs a resolution
    await env.DB.prepare("UPDATE signals SET status = 'RESOLVED', resolution = 'TP', net_r = 1, resolved_ts = 9 WHERE id = ?1").bind(s.id).run();
    await expect(env.DB.prepare("UPDATE signals SET resolved_ts = 10 WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
    await expect(env.DB.prepare("DELETE FROM signals WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
  });

  it("net_r or resolution cannot be set on an unresolved row", async () => {
    const s = await published();
    await expect(env.DB.prepare("UPDATE signals SET net_r = 1 WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET resolution = 'TP' WHERE id = ?1").bind(s.id).run()).rejects.toThrow();
  });
});

describe("GET /v1/signals filters (B06)", () => {
  async function seedMixed() {
    await insertBars(breakoutSeries());
    await insertBars(breakoutSeries(), "BTC-USD-1H");
    await runSignalJob(env, NOW);
    await env.DB.prepare("UPDATE signals SET status = 'OPEN' WHERE market_id = 'BTC-USD-1H' AND rule_id = 'B24-1'").run();
  }
  it("market_id, status, evidence_grade (list), since_ts and limit combine, and the limit applies after the filters", async () => {
    await seedMixed();
    const everything = (await call("/v1/signals?limit=200")).json.signals;
    expect(everything.length).toBeGreaterThanOrEqual(4);
    const btc = (await call("/v1/signals?market_id=BTC-USD-1H")).json.signals;
    expect(btc.length).toBeGreaterThan(0);
    expect(btc.every((x: any) => x.market_id === "BTC-USD-1H")).toBe(true);
    expect((await call("/v1/signals?status=OPEN")).json.signals.map((x: any) => x.id)).toHaveLength(1);
    const grades = everything.map((x: any) => x.evidence_grade);
    const ne = (await call("/v1/signals?evidence_grade=NO_EDGE")).json.signals;
    expect(ne).toHaveLength(grades.filter((g: string) => g === "NO_EDGE").length);
    expect((await call("/v1/signals?evidence_grade=EVIDENCE_QUALIFIED")).json.signals).toHaveLength(0);
    expect((await call("/v1/signals?evidence_grade=NO_EDGE,INSUFFICIENT_EVIDENCE")).json.signals).toHaveLength(everything.length);
    expect((await call(`/v1/signals?since_ts=${NOW + 1}`)).json.signals).toHaveLength(0);
    expect((await call(`/v1/signals?since_ts=${NOW}`)).json.signals).toHaveLength(everything.length);
    // limit after filter: one BTC row even though SOL rows are newer or equal
    const one = (await call("/v1/signals?market_id=BTC-USD-1H&limit=1")).json.signals;
    expect(one).toHaveLength(1);
    expect(one[0].market_id).toBe("BTC-USD-1H");
    assertContract("/v1/signals", "get", 200, (await call("/v1/signals?market_id=BTC-USD-1H&status=OPEN")).json);
  });

  it("invalid filters are 400 in the Error shape", async () => {
    for (const q of ["market_id=DOGE-USD-1H", "status=DONE", "evidence_grade=GOOD", "evidence_grade=NO_EDGE,", "since_ts=abc", "since_ts=-1", "limit=0"]) {
      const r = await call(`/v1/signals?${q}`);
      expect(r.status, q).toBe(400);
      expect(typeof r.json.code).toBe("string");
    }
  });

  it("an empty feed is an empty list", async () => {
    expect((await call("/v1/signals")).json).toEqual({ signals: [] });
  });
});

describe("budget", () => {
  it("one job run: D1 statements and time, with the dominant cost being local compute over 300 bars per market", async () => {
    for (const m of ["SOL-USD-1H", "BTC-USD-1H", "ETH-USD-1H"]) await insertBars(breakoutSeries(), m);
    const t0 = performance.now();
    const r = await runSignalJob(env, NOW);
    const ms = performance.now() - t0;
    console.log(`SIGNAL JOB triggers_published=${r.published} d1_statements=${r.d1Statements} wall_ms=${ms.toFixed(1)} (workerd local, includes D1 I/O)`);
    const bars = toBars(breakoutSeries());
    const c0 = performance.now();
    for (let i = 0; i < 20; i++) { for (const f of FAMILIES) triggers(bars, 199, ruleFor(f)); indicatorContext(MKT, bars, 199); }
    console.log(`SIGNAL COMPUTE per market (4 trigger checks + indicator context, 200 bars) = ${((performance.now() - c0) / 20).toFixed(2)} ms`);
    expect(r.d1Statements).toBeLessThanOrEqual(3 * 3 + 2 * 12);
    expect(canonical({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
  });
});

describe("R03: a signal always resolves", () => {
  const entryOpen = P + 2_000_000;
  const publishThen = async (tail: (l: Row) => Row[]) => {
    const rows = breakoutSeries();
    await insertBars(rows);
    await runSignalJob(env, NOW);
    await insertBars(tail(rows[rows.length - 1]!));
  };
  const one = async (rule = "B24-1") => (await all()).find((x) => x.rule_id === rule)!;
  const quiet = (from: Row, n: number): Row[] => {
    const out: Row[] = [];
    let prev = from;
    for (let i = 0; i < n; i++) { prev = { closeTs: prev.closeTs + HOUR, o: entryOpen, h: entryOpen + 200, l: entryOpen - 200, c: entryOpen + (i % 2 ? 10 : -10) }; out.push(prev); }
    return out;
  };

  it("missing at the horizon: the bar closing at the horizon is absent, the next usable bar closes the signal as GAP", async () => {
    // trigger H; delay bar closes H+1h; entry bar H+2h; held bars up to H+25h. H+25h is missing, H+26h exists.
    let end = 0;
    await publishThen((l) => {
      const q = quiet(l, 26); // closes H+1h .. H+26h
      const kept = q.filter((r) => r.closeTs !== H + 25 * HOUR);
      end = kept[kept.length - 1]!.closeTs;
      return kept;
    });
    await runSignalJob(env, end + 300);
    const s = await one();
    expect(s.status).toBe("RESOLVED");
    expect(s.resolution).toBe("GAP");
    expect(s.resolved_ts).toBe(H + 25 * HOUR); // exit at the open of the first usable bar after the hole
  });

  it("missing entry bar: no usable bar in the entry window resolves as NO_FILL once a later usable bar exists", async () => {
    let end = 0;
    await publishThen((l) => {
      const q = quiet(l, 6).filter((r) => r.closeTs !== H + 2 * HOUR); // the entry bar [H+1h, H+2h) is absent
      end = q[q.length - 1]!.closeTs;
      return q;
    });
    await runSignalJob(env, end + 300);
    const s = await one();
    expect(s).toMatchObject({ status: "RESOLVED", resolution: "NO_FILL", net_r: null, reference_entry_price: null });
    expect(s.resolved_ts).toBeGreaterThanOrEqual(H);
    assertContract("/v1/signals", "get", 200, (await call("/v1/signals?status=RESOLVED")).json);
  });

  it("long outage: nothing for two days, then data returns; the signal resolves on the first usable bar", async () => {
    let end = 0;
    await publishThen((l) => {
      const resume = { ...next(l, entryOpen * 0.97), closeTs: H + 50 * HOUR, o: entryOpen * 0.97 };
      const after = quiet(resume, 1);
      end = after[after.length - 1]!.closeTs;
      return [resume, ...after];
    });
    const stillOpen = await runSignalJob(env, H + 30 * HOUR);
    expect(stillOpen.resolved).toBe(0); // no data yet, nothing to decide on
    await runSignalJob(env, end + 300);
    const s = await one();
    expect(s.status).toBe("RESOLVED");
    expect(["NO_FILL", "GAP"]).toContain(s.resolution);
    // and it no longer blocks a new trigger of its family
    expect((await all()).filter((x) => x.rule_id === "B24-1" && x.status !== "RESOLVED")).toHaveLength(0);
  });
});

describe("R04: windows and atomic no-repeat", () => {
  it("an old unresolved signal does not starve fresh publication: the decision window is the latest 400 bars", async () => {
    await insertSignal({ id: "ancient", market_id: MKT, status: "OPEN", rule_id: "R72-1", trigger_close_ts: H - 2700 * HOUR });
    const long = wobble(2699, H - HOUR); // more than 2,500 stored bars since the old signal
    await insertBars([...long, next(long[long.length - 1]!, P + 2_000_000)]);
    const r = await runSignalJob(env, NOW);
    expect(r.published).toBeGreaterThan(0);
    expect((await all()).filter((x) => x.rule_id.startsWith("B24-"))).toHaveLength(2);
  });

  it("overlapping runs with different trigger snapshots cannot double-publish a family (the guard is part of the INSERT)", async () => {
    const rows = breakoutSeries();
    await insertBars(rows);
    // run A and run B each saw an empty table and different newest bars; both write in the same instant
    await runSignalJob(env, NOW);
    const again = next(rows[rows.length - 1]!, P + 4_000_000);
    await insertBars([again]);
    const [a, b] = await Promise.all([runSignalJob(env, NOW + HOUR), runSignalJob(env, NOW + HOUR + 1)]);
    expect(a.published + b.published).toBe(0);
    expect((await all()).filter((x) => x.rule_id.startsWith("B24-"))).toHaveLength(2);
    // a stale writer inserting a second trigger directly is also refused by the guard
    const stale = await env.DB.prepare(
      `INSERT OR IGNORE INTO signals (id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy, sl_price, tp_price, horizon_bars, status, record_hash, rule_id, rule_name, evidence_grade, trigger_close_ts, reference_entry_ts, sl_pct, tp_pct, indicators_json, disclaimer)
       SELECT 'x2',1,1,'v','d',1,?1,'LONG','p',1,2,24,'PUBLISHED','h','B24-1','n','NO_EDGE',?2,?3,0.01,0.015,'{}','d'
       WHERE NOT EXISTS (SELECT 1 FROM signals WHERE market_id = ?1 AND rule_id LIKE 'B24-%' AND trigger_close_ts <> ?2 AND (status <> 'RESOLVED' OR trigger_close_ts + 93600 > ?2))`,
    ).bind(MKT, H + HOUR, H + 2 * HOUR).run();
    expect(stale.meta.changes).toBe(0);
  });
});

describe("R05 / B11: insert-time and transition checks", () => {
  it.each([
    ["missing rule_id", { rule_id: null }],
    ["missing evidence_grade", { evidence_grade: null }],
    ["missing disclaimer", { disclaimer: null }],
    ["EVIDENCE_QUALIFIED", { evidence_grade: "EVIDENCE_QUALIFIED" }],
    ["RESOLVED without resolved_ts", { status: "RESOLVED", resolution: "TP", net_r: 1 }],
    ["resolved_ts on an unresolved row", { resolved_ts: 5 }],
    ["half a commitment", { commitment_cluster: "devnet" }],
  ])("insert refused: %s", async (_n, over) => {
    await expect(insertSignal(over)).rejects.toThrow();
  });

  it("a complete row is accepted; resolved_ts is required to resolve and cannot be set early; commitment fields move together", async () => {
    await insertSignal({ id: "ok1" });
    await expect(env.DB.prepare("UPDATE signals SET status='RESOLVED', resolution='TP', net_r=1 WHERE id='ok1'").run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET resolved_ts = 5 WHERE id='ok1'").run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET commitment_cluster='devnet' WHERE id='ok1'").run()).rejects.toThrow();
    await env.DB.prepare("UPDATE signals SET status='RESOLVED', resolution='GAP', net_r=-2, resolved_ts=5 WHERE id='ok1'").run();
    await expect(env.DB.prepare("UPDATE signals SET evidence_grade='EVIDENCE_QUALIFIED' WHERE id='ok1'").run()).rejects.toThrow();
  });
});

describe("contract v0.4.1: rule_family", () => {
  it("every job signal carries rule_family shared by its two variants", async () => {
    await insertBars(breakoutSeries());
    await runSignalJob(env, NOW);
    const sigs = (await call("/v1/signals?limit=200")).json.signals;
    expect(sigs.every((x: any) => ["B24", "B72", "R72", "R168"].includes(x.rule_family))).toBe(true);
    const b24 = sigs.filter((x: any) => x.rule_family === "B24");
    expect(b24.map((x: any) => x.rule_id).sort()).toEqual(["B24-1", "B24-2"]);
    expect(new Set(b24.map((x: any) => x.trigger_close_ts)).size).toBe(1);
    assertContract("/v1/signals", "get", 200, { signals: sigs });
  });
});
