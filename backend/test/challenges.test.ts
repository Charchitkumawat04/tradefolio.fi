import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { type Bar, classify, resolve, selectChallenges } from "../src/lib/challenge.ts";
import { assertContract, call, clock, HOUR, post, resetDb } from "./helpers.ts";

const T0 = Date.UTC(2020, 3, 10, 5) / 1000;
const GAP_AT = Date.UTC(2021, 5, 1) / 1000; // 6 missing hours
const FLAT_FROM = Date.UTC(2020, 6, 1) / 1000; // 400 flat hours

function history(): Bar[] {
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const out: Bar[] = [];
  let price = 20_000_000;
  const end = Date.UTC(2023, 11, 31, 23) / 1000;
  for (let close = T0; close <= end; close += HOUR) {
    if (close >= GAP_AT && close < GAP_AT + 6 * HOUR) continue;
    const o = price;
    const c = Math.max(1_000_000, Math.round(o * (1 + (rnd() - 0.5) * 0.02)));
    const flat = close >= FLAT_FROM && close < FLAT_FROM + 400 * HOUR;
    out.push(flat ? [close - HOUR, close, o, o, o, o] : [close - HOUR, close, o, Math.max(o, c) + 1000, Math.min(o, c) - 1000, c]);
    price = flat ? o : c;
  }
  return out;
}
const BARS = history();
const sel = selectChallenges(BARS, { seed: "test-seed", perYear: 4 });

async function load(sel2 = sel) {
  for (const ch of sel2.challenges) {
    const r = resolve(ch.visible, ch.future);
    await env.DB.prepare("INSERT INTO challenges (id, position, market_id, cutoff_ts, horizon_bars, visible_json, future_json, actual, change_pct, explanation_json, seed_label) VALUES (?1,?2,?3,?4,24,?5,?6,?7,?8,?9,'test')")
      .bind(ch.id, ch.position, "SOL-USD-1H", ch.cutoffTs, JSON.stringify(ch.visible), JSON.stringify(ch.future), r.actual, r.changePct, JSON.stringify(r.explanation)).run();
  }
}

beforeEach(async () => { await resetDb(); });

describe("challenge selection", () => {
  it("is deterministic for a fixed seed and differs for another", () => {
    const again = selectChallenges(BARS, { seed: "test-seed", perYear: 4 });
    expect(again.challenges.map((c) => [c.id, c.cutoffTs])).toEqual(sel.challenges.map((c) => [c.id, c.cutoffTs]));
    const other = selectChallenges(BARS, { seed: "other", perYear: 4 });
    expect(other.challenges.map((c) => c.cutoffTs)).not.toEqual(sel.challenges.map((c) => c.cutoffTs));
  });

  it("takes an equal number per calendar year present (UTC)", () => {
    const years = Object.keys(sel.log);
    expect(years).toEqual(["2020", "2021", "2022", "2023"]);
    for (const y of years) expect(sel.log[y]!.picked).toBe(4);
    const byYear = new Map<number, number>();
    for (const c of sel.challenges) byYear.set(new Date(c.cutoffTs * 1000).getUTCFullYear(), (byYear.get(new Date(c.cutoffTs * 1000).getUTCFullYear()) ?? 0) + 1);
    expect([...byYear.values()]).toEqual([4, 4, 4, 4]);
  });

  it("every window is 72 visible + 24 outcome bars, contiguous, with no missing or flat bar", () => {
    for (const c of sel.challenges) {
      expect(c.visible).toHaveLength(72);
      expect(c.future).toHaveLength(24);
      const all = [...c.visible, ...c.future];
      for (let i = 1; i < all.length; i++) expect(all[i]![1] - all[i - 1]![1]).toBe(HOUR);
      expect(all.some((b) => b[2] === b[3] && b[3] === b[4] && b[4] === b[5])).toBe(false);
      expect(c.visible[71]![1]).toBe(c.cutoffTs);
    }
  });

  it("logs skips by reason when windows hit a gap or flat bars, and never filters on outcome", () => {
    // squeeze the grid onto the damaged areas so skips are certain: draw many from a small range
    const damaged = BARS.filter((b) => b[1] >= FLAT_FROM - 100 * HOUR && b[1] < FLAT_FROM + 500 * HOUR);
    const s = selectChallenges(damaged, { seed: "skips", perYear: 30 });
    const log = s.log["2020"]!;
    expect(log.skippedFlat).toBeGreaterThan(0);
    expect(log.picked + log.skippedFlat + log.skippedMissing + log.redraws).toBeGreaterThan(0);
    const gapOnly = selectChallenges(BARS.filter((b) => b[1] >= GAP_AT - 60 * HOUR && b[1] < GAP_AT + 80 * HOUR), { seed: "gap", perYear: 25 });
    expect(gapOnly.log["2021"]!.skippedMissing).toBeGreaterThan(0);
    // outcome mix is whatever the data gives: UP, DOWN and FLAT all remain eligible
    const classes = new Set(sel.challenges.map((c) => classify(c.visible[71]![5], c.future[23]![5])));
    expect(classes.size).toBeGreaterThanOrEqual(2);
  });

  it("classification boundary: 0.25% is not FLAT, 0.2499% is", () => {
    expect(classify(1_000_000, 1_002_500)).toBe("UP"); // exactly +0.25%
    expect(classify(1_000_000, 1_002_499)).toBe("FLAT");
    expect(classify(1_000_000, 997_500)).toBe("DOWN");
    expect(classify(1_000_000, 997_501)).toBe("FLAT");
  });
});

describe("GET /v1/challenges/next", () => {
  it("contains no bar after the cutoff, no timestamp >= cutoff other than the cutoff close itself, and no absolute date", async () => {
    await load();
    for (const ch of sel.challenges) {
      const { json, status } = await call("/v1/challenges/next?exclude=" + sel.challenges.filter((x) => x.id !== ch.id).map((x) => x.id).join(","));
      expect(status).toBe(200);
      expect(json.id).toBe(ch.id);
      expect(json.cutoff_ts).toBe(0);
      expect(json.candles).toHaveLength(72);
      for (const c of json.candles) {
        expect(c.open_ts).toBeLessThan(0); // nothing opens at or after the cutoff
        expect(c.close_ts).toBeLessThanOrEqual(0);
      }
      expect(json.candles[71].close_ts).toBe(0);
      const text = JSON.stringify(json);
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(text).not.toContain(String(ch.cutoffTs));
      for (const f of ch.future) expect(text).not.toContain(String(f[1]));
      expect(json.question).toBe("Will SOL be higher or lower 24 hours after this point?");
    }
  });

  it("serves in the stored order, honours exclude, 404 when none left", async () => {
    await load();
    const order = [...sel.challenges].sort((a, b) => a.position - b.position).map((c) => c.id);
    const first = await call("/v1/challenges/next");
    expect(first.json.id).toBe(order[0]);
    const second = await call(`/v1/challenges/next?exclude=${order[0]}`);
    expect(second.json.id).toBe(order[1]);
    const none = await call(`/v1/challenges/next?exclude=${order.join(",")}`);
    expect(none.status).toBe(404);
    expect(none.json.code).toBe("NO_CHALLENGE_LEFT");
    expect((await call("/v1/challenges/next?exclude=a;b")).status).toBe(400);
  });
});

describe("POST /v1/challenges/{id}/reveal", () => {
  it("returns the real cutoff, the 24 future bars and deterministic explanation; outcome matches an independent computation", async () => {
    await load();
    for (const ch of sel.challenges) {
      const visible = JSON.parse((await env.DB.prepare("SELECT visible_json FROM challenges WHERE id=?1").bind(ch.id).first<any>()).visible_json) as Bar[];
      const future = JSON.parse((await env.DB.prepare("SELECT future_json FROM challenges WHERE id=?1").bind(ch.id).first<any>()).future_json) as Bar[];
      // independent computation, straight from stored bars, floating point
      const change = future[23]![5] / visible[71]![5] - 1;
      const expected = Math.abs(change) < 0.0025 ? "FLAT" : change > 0 ? "UP" : "DOWN";
      const { json, status } = await post(`/v1/challenges/${ch.id}/reveal`, { choice: "UP", attempt_id: `att-${ch.id}` });
      expect(status).toBe(200);
      expect(json.actual).toBe(expected);
      expect(Math.abs(json.change_pct - change * 100)).toBeLessThan(1e-4);
      expect(json.cutoff_ts).toBe(ch.cutoffTs);
      expect(json.future_candles).toHaveLength(24);
      expect(json.future_candles[0].open_ts).toBe(ch.cutoffTs); // first outcome bar opens at the cutoff close
      expect(json.result).toBe(expected === "FLAT" ? "FLAT_NO_SCORE" : expected === "UP" ? "CORRECT" : "INCORRECT");
      expect(json.explanation).toHaveLength(3);
      expect(json.explanation[0]).toMatch(/24 hours after the cutoff/);
    }
  });

  it("B03: reveal is stateless: same (challenge, choice) gives the same result, nothing is written, attempt_id is echoed", async () => {
    await load();
    const id = sel.challenges[0]!.id;
    const a = await post(`/v1/challenges/${id}/reveal`, { choice: "DOWN", attempt_id: "attempt-0001" });
    const b = await post(`/v1/challenges/${id}/reveal`, { choice: "DOWN", attempt_id: "attempt-0002" });
    expect(a.status).toBe(200);
    expect(a.json.attempt_id).toBe("attempt-0001");
    expect({ ...b.json, attempt_id: undefined }).toEqual({ ...a.json, attempt_id: undefined });
    // repeated and conflicting attempt ids are no longer errors and never persist
    expect((await post(`/v1/challenges/${id}/reveal`, { choice: "UP", attempt_id: "attempt-0001" })).status).toBe(200);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM challenge_attempts").first<any>()).n).toBe(0);
    assertContract("/v1/challenges/{challengeId}/reveal", "post", 200, a.json);
  });

  it("SKIP is SKIPPED; unknown challenge 404; bad input 400", async () => {
    await load();
    const id = sel.challenges[0]!.id;
    expect((await post(`/v1/challenges/${id}/reveal`, { choice: "SKIP", attempt_id: "skip-attempt-1" })).json.result).toBe("SKIPPED");
    expect((await post("/v1/challenges/ch_nope/reveal", { choice: "UP", attempt_id: "attempt-xyz1" })).status).toBe(404);
    expect((await post(`/v1/challenges/${id}/reveal`, { choice: "MAYBE", attempt_id: "attempt-xyz2" })).status).toBe(400);
    expect((await post(`/v1/challenges/${id}/reveal`, { choice: "UP", attempt_id: "short" })).status).toBe(400);
  });
});
