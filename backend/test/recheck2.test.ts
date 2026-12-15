import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS, PAPER_ORDER_RETENTION_S, runPaperCleanup } from "../src/lib/limits.ts";
import evidenceFile from "../src/signals/evidence.generated.json";
import { assertPreFinal } from "../src/research/setups.ts";
import { assertContract, b64, call, clock, H, HOUR, grandfather, newWallet, post, resetDb } from "./helpers.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const P = 100_000_000;
let n = 0;
const key = () => `k2-${++n}-abcdefgh`;

async function session(fresh = false) {
  const w = await newWallet();
  const ch = (await post("/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const r = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  if (!fresh) await grandfather(w.address); // T-PD-05: stands for a wallet migration 0007 grandfathered; `fresh` = a new wallet with no commitment
  return { address: w.address, auth: { authorization: `Bearer ${r.json.token}` } };
}
async function bar(closeTs: number, o = P, h = P + 1_000_000, l = P - 1_000_000, c = P, flat = 0) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,?8,?9)")
    .bind(MKT, closeTs - HOUR, closeTs, o, h, l, c, flat, closeTs).run();
}
const order = (over: Record<string, unknown> = {}) => ({ market_id: MKT, direction: "LONG", notional_micro_usd: 1_000_000_000, sl_price: 99_000_000, tp_price: 102_000_000, horizon_bars: 24, ...over });
const place = (auth: Record<string, string>, body: unknown = order()) => post("/v1/paper/orders", body, { ...auth, "idempotency-key": key() });
const count = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;

beforeEach(async () => { await resetDb(); clock.t = H + 600; });

describe("N02: an order never fills before it was accepted", () => {
  it("refuses when the entry open is already in the past (delayed ingest)", async () => {
    const u = await session();
    await bar(H);
    clock.t = H + HOUR + 600; // the next bar already opened and was never ingested
    const r = await place(u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("DATA_STALE");
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
  });
  it("refuses when an invalid bar sits between the last usable close and now", async () => {
    const u = await session();
    await bar(H);
    await bar(H + HOUR, P, P, P, P, 1); // flat/invalid, never usable
    clock.t = H + 2 * HOUR + 60;
    expect((await place(u.auth)).json.code).toBe("DATA_STALE");
  });
  it("an accepted order's entry open is at or after created_ts", async () => {
    const u = await session();
    await bar(H);
    clock.t = H + HOUR; // exactly at the scheduled open: refused (the deadline is strict, T-A4-09)
    expect((await place(u.auth)).json.code).toBe("DATA_STALE");
    clock.t = H + HOUR - 1; // one second earlier: acceptable
    const r = await place(u.auth);
    expect(r.status).toBe(201);
    await bar(H + 2 * HOUR, P, P + 500_000, P - 500_000, P);
    clock.t = H + 2 * HOUR + 60;
    const p = await call("/v1/paper/portfolio", { headers: u.auth });
    expect(p.json.orders[0].status).toBe("OPEN");
    expect(p.json.orders[0].entry_ts).toBeGreaterThanOrEqual(p.json.orders[0].created_ts);
  });
});

describe("N01: paper writes are bounded", () => {
  it("limits each wallet and the whole service, refusing before any further write", async () => {
    const u = await session(true); // resets as the cheap write: a wallet with no commitment, whose reset writes nothing
    await bar(H);
    for (let i = 0; i < LIMITS.paperWallet.max; i++) expect((await post("/v1/paper/reset", {}, u.auth)).status).toBe(200);
    const over = await post("/v1/paper/reset", {}, u.auth);
    expect(over.status).toBe(429);
    expect(over.json.code).toBe("RATE_LIMITED");
    expect((await post("/v1/paper/positions/x/close", {}, u.auth)).status).toBe(429);
    expect((await place(u.auth)).status).toBe(429);
    // another wallet is unaffected, and a wallet over its cap did not spend the global budget
    const other = await session(true);
    expect((await post("/v1/paper/reset", {}, other.auth)).status).toBe(200);
    const idx = Math.floor(clock.t / LIMITS.paperGlobal.windowS);
    const g = await env.DB.prepare("SELECT count FROM rate_limits WHERE key = ?1").bind(`paper:global:${idx}`).first<{ count: number }>();
    expect(g!.count).toBe(LIMITS.paperWallet.max + 1);
  });
  it("a spent global budget refuses without creating limiter rows", async () => {
    const u = await session();
    const idx = Math.floor(clock.t / LIMITS.paperGlobal.windowS);
    await env.DB.prepare("INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, ?2, ?3)").bind(`paper:global:${idx}`, LIMITS.paperGlobal.max, (idx + 1) * LIMITS.paperGlobal.windowS).run();
    const before = await count("SELECT COUNT(*) AS n FROM rate_limits");
    expect((await post("/v1/paper/reset", {}, u.auth)).status).toBe(429);
    expect(await count("SELECT COUNT(*) AS n FROM rate_limits")).toBe(before);
  });
  it("a reset of an untouched account writes nothing", async () => {
    const u = await session(true);
    expect((await post("/v1/paper/reset", {}, u.auth)).status).toBe(200);
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM paper_accounts WHERE version > 0")).toBe(0);
    await bar(H);
    await grandfather(u.address); // T-PD-05: placing an order needs committed capital
    await place(u.auth);
    // T-PD-03: trading gave the wallet a (legacy) capital commitment; a reset is now refused and writes nothing
    const v = await count("SELECT version AS n FROM paper_accounts");
    const refused = await post("/v1/paper/reset", {}, u.auth);
    expect([refused.status, refused.json.code]).toEqual([409, "CAPITAL_FIXED"]);
    expect(await count("SELECT version AS n FROM paper_accounts")).toBe(v);
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events WHERE kind = 'RESET'")).toBe(0);
  });
  it("retention: cleanup prunes events and finished orders after 90 days, never open ones, and a receipt keeps the key replayable", async () => {
    const u = await session();
    const old = clock.t - PAPER_ORDER_RETENTION_S - 10;
    for (const ts of [old, clock.t]) await env.DB.prepare("INSERT INTO ledger_events (address, kind, order_id, ts, payload_json) VALUES (?1,'RESET',NULL,?2,'{}')").bind(u.address, ts).run();
    for (const [id, ts, st] of [["o_old", old, "CLOSED"], ["o_old_open", old, "OPEN"], ["o_new", clock.t, "CLOSED"]] as const) {
      await env.DB.prepare("INSERT INTO orders (id, address, idempotency_key, status, market_id, direction, notional_micro_usd, sl_price, tp_price, horizon_bars, created_ts) VALUES (?1,?2,?1,?3,?4,'LONG',1,1,2,24,?5)")
        .bind(id, u.address, st, MKT, ts).run();
      await env.DB.prepare("INSERT INTO idempotency_receipts (address, key, order_id, created_ts) VALUES (?1,?2,?2,?3)").bind(u.address, id, ts).run();
    }
    const r = await runPaperCleanup(env.DB, clock.t);
    expect(r).toMatchObject({ ledger_events: 1, orders: 1, backlog: false });
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events")).toBe(1);
    const ids = (await env.DB.prepare("SELECT id FROM orders ORDER BY id").all<{ id: string }>()).results.map((x) => x.id);
    expect(ids).toEqual(["o_new", "o_old_open"]);
    const rc = await env.DB.prepare("SELECT order_json FROM idempotency_receipts WHERE key = 'o_old'").first<{ order_json: string }>();
    expect(JSON.parse(rc!.order_json)).toMatchObject({ id: "o_old", status: "CLOSED", close_requested: false });
  });
});

describe("B02 / R01: an IP-denied request does not spend the global budget", () => {
  it("per-IP refusal leaves the global counter untouched", async () => {
    const idx = Math.floor(clock.t / 600);
    await env.DB.prepare("INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, ?2, ?3)").bind(`challenge:ip:unknown:${idx}`, LIMITS.challengeIp.max, (idx + 1) * 600).run();
    const w = await newWallet();
    for (let i = 0; i < 5; i++) expect((await post("/v1/auth/challenge", { address: w.address })).status).toBe(429);
    expect(await count("SELECT COUNT(*) AS n FROM rate_limits WHERE key = ?1", `challenge:global:${idx}`)).toBe(0);
  });
});

describe("N03: paper responses are private", () => {
  it("sets Cache-Control private, no-store on success and on errors", async () => {
    const u = await session();
    await bar(H);
    for (const r of [
      await call("/v1/paper/portfolio", { headers: u.auth }), await call("/v1/paper/portfolio"), await place(u.auth), await place(u.auth),
      await post("/v1/paper/reset", {}, u.auth), await post("/v1/paper/positions/none/close", {}, u.auth),
    ]) expect(r.res.headers.get("cache-control")).toBe("private, no-store");
    expect((await call("/v1/setups")).res.headers.get("cache-control")).not.toBe("private, no-store");
  });
});

describe("N04: valid advancement survives a rejected command", () => {
  it("persists a settlement even when the close request is then refused", async () => {
    const u = await session();
    await bar(H);
    const o = await place(u.auth);
    await bar(H + 2 * HOUR, P, P + 500_000, P - 200_000, P + 200_000);
    await bar(H + 3 * HOUR, P + 200_000, 103_000_000, P, 102_500_000); // take profit
    clock.t = H + 3 * HOUR + 60;
    const r = await post(`/v1/paper/positions/${o.json.id}/close`, {}, u.auth);
    expect(r.status).toBe(409);
    // no portfolio read has happened: the database itself must already hold the settlement
    const row = await env.DB.prepare("SELECT status, exit_reason FROM orders WHERE id = ?1").bind(o.json.id).first<any>();
    expect(row.status).toBe("CLOSED");
    expect(row.exit_reason).toBe("TP");
    const acc = JSON.parse((await env.DB.prepare("SELECT ledger_json FROM paper_accounts").first<any>()).ledger_json);
    expect(acc.reservation).toBeNull();
    expect(acc.realizedPnlMicroUsd).toBeGreaterThan(0);
  });
  it("a reused idempotency key returns the current projection of the original order", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const a = await post("/v1/paper/orders", order(), { ...u.auth, "idempotency-key": k });
    await bar(H + 2 * HOUR, P, P + 500_000, P - 200_000, P + 200_000);
    clock.t = H + 2 * HOUR + 60;
    const b = await post("/v1/paper/orders", order({ notional_micro_usd: 2_000_000_000 }), { ...u.auth, "idempotency-key": k });
    expect(b.status).toBe(200);
    expect(b.json.id).toBe(a.json.id);
    expect(b.json.status).toBe("OPEN");
    expect(b.json.notional_micro_usd).toBe(1_000_000_000);
  });
});

describe("N06: PRE_FINAL grade allowlist", () => {
  it("assertPreFinal refuses qualified grades and non-PRE_FINAL state", () => {
    expect(() => assertPreFinal("PRE_FINAL", "NO_EDGE")).not.toThrow();
    expect(() => assertPreFinal("PRE_FINAL", "INSUFFICIENT_EVIDENCE")).not.toThrow();
    expect(() => assertPreFinal("PRE_FINAL", "EVIDENCE_QUALIFIED")).toThrow();
    expect(() => assertPreFinal("PRE_FINAL", "PENDING")).toThrow();
    expect(() => assertPreFinal("LOCKED_FINAL", "NO_EDGE")).toThrow();
  });
  it("the endpoints fail closed if a bad artifact is bundled", async () => {
    const rules = (evidenceFile as any)[MKT].rules;
    const was = rules["B24-1"].evidence_grade;
    try {
      rules["B24-1"].evidence_grade = "EVIDENCE_QUALIFIED";
      const ev = await call(`/v1/setups/${encodeURIComponent(`${MKT}:B24-1`)}/evidence`);
      expect(ev.status).toBe(500);
      expect(ev.text).not.toContain("EVIDENCE_QUALIFIED");
      const feed = await call("/v1/setups");
      expect(feed.status).toBe(500);
      expect(feed.text).not.toContain("EVIDENCE_QUALIFIED");
    } finally {
      rules["B24-1"].evidence_grade = was;
    }
    expect((await call(`/v1/setups/${encodeURIComponent(`${MKT}:B24-1`)}/evidence?limit=1`)).status).toBe(200);
  });
});

describe("N05: strict research inputs", () => {
  const body = { market_id: MKT, family: "B24", direction: "LONG", sl: { kind: "PERCENT", value: 1 }, tp: { kind: "PERCENT", value: 1.5 }, horizon_bars: 24 };
  it("matches presets exactly and with real numbers only", async () => {
    expect((await post("/v1/research/experiments", body)).status).toBe(200);
    expect((await post("/v1/research/experiments", { ...body, sl: { kind: "PERCENT", value: 3 }, tp: { kind: "PERCENT", value: 4.5 }, family: "B24" })).status).toBe(422);
    for (const sl of [{ kind: "PERCENT", value: "1" }, { kind: "PERCENT", value: 1.0000001 }, { kind: "PERCENT", value: null }, { kind: "PERCENT", value: [1] },
      { kind: "PERCENT", value: { valueOf: 1 } }, { kind: "ATR_MULTIPLE", value: 1 }, null, "1", [1], { kind: "PERCENT" }]) {
      const r = await post("/v1/research/experiments", { ...body, sl });
      expect(r.status).toBe(422);
      expect(r.json.code).toBe("EXPERIMENT_UNAVAILABLE");
    }
    expect((await post("/v1/research/experiments", { ...body, horizon_bars: "24" })).status).toBe(422);
  });
  it("a malformed encoded setup id gets a controlled 4xx, not a 500", async () => {
    for (const p of ["%E0%A4%A", "%25", "SOL-USD-1H%3AB24-1%25", "%00"]) {
      const r = await call(`/v1/setups/${p}/evidence`);
      expect(r.status).toBe(404);
      assertContract("/v1/setups/{setupId}/evidence", "get", 404, r.json);
    }
    expect((await call(`/v1/setups/${encodeURIComponent(`${MKT}:B24-1`)}/evidence?limit=1`)).status).toBe(200);
  });
});
