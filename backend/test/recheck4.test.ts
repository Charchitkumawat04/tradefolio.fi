import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import worker from "../src/index.ts";
import { PAPER_RECEIPT_RETENTION_S, runPaperCleanup } from "../src/lib/limits.ts";
import { assertContract, b64, clock, H, HOUR, grandfather, newWallet, resetDb } from "./helpers.ts";
import { hooked } from "./d1hook.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const P = 100_000_000;
const T = { now: H + 600 };
// Test seam for database time: the write guard reads this table instead of unixepoch(), so a test can move "database time".
const DB_NOW = "(SELECT t FROM test_clock WHERE id = 1)";
const setDbTime = async (t: number) => { await env.DB.prepare("INSERT INTO test_clock (id, t) VALUES (1, ?1) ON CONFLICT(id) DO UPDATE SET t = excluded.t").bind(t).run(); };
let n = 0;
const key = () => `k4-${++n}-abcdefgh`;

const appWith = (db: D1Database = env.DB) => {
  const a = createApp({ now: () => T.now, dbNow: DB_NOW });
  return (path: string, init?: RequestInit) => a.request(path, init, { ...env, DB: db } as any);
};
type R = ReturnType<typeof appWith>;
const send = async (r: R, path: string, init?: RequestInit) => {
  const res = await r(path, init);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
};
const postJson = (r: R, path: string, body: unknown, headers: Record<string, string> = {}) =>
  send(r, path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

async function session() {
  const r = appWith();
  const w = await newWallet();
  const ch = (await postJson(r, "/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const v = await postJson(r, "/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  await grandfather(w.address); // T-PD-05: stands for a wallet migration 0007 grandfathered
  return { address: w.address, auth: { authorization: `Bearer ${v.json.token}` } };
}
async function bar(closeTs: number, o = P, h = P + 1_000_000, l = P - 1_000_000, c = P) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?8)")
    .bind(MKT, closeTs - HOUR, closeTs, o, h, l, c, closeTs).run();
}
const order = (over: Record<string, unknown> = {}) => ({ market_id: MKT, direction: "LONG", notional_micro_usd: 1_000_000_000, sl_price: 99_000_000, tp_price: 102_000_000, horizon_bars: 24, ...over });
const place = (r: R, auth: Record<string, string>, body: unknown = order(), k = key()) => postJson(r, "/v1/paper/orders", body, { ...auth, "idempotency-key": k });
const count = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;
const nothingWritten = async () => {
  expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
  expect(await count("SELECT COUNT(*) AS n FROM idempotency_receipts")).toBe(0);
  expect(await count("SELECT COUNT(*) AS n FROM ledger_events")).toBe(0);
  const acc = await env.DB.prepare("SELECT ledger_json, active_json FROM paper_accounts").first<any>();
  expect(JSON.parse(acc.ledger_json).reservation).toBeNull();
  expect(acc.active_json).toBeNull();
};
const bump = async () => { await env.DB.prepare("UPDATE paper_accounts SET version = version + 1").run(); };
const GUARDED_UPDATE = /UPDATE paper_accounts SET epoch/;

beforeEach(async () => {
  await resetDb();
  await env.DB.exec("CREATE TABLE IF NOT EXISTS test_clock (id INTEGER PRIMARY KEY, t INTEGER)");
  await env.DB.prepare("DELETE FROM paper_accounts").run();
  await env.DB.prepare("DELETE FROM idempotency_receipts").run();
  await env.DB.prepare("DELETE FROM job_status").run();
  T.now = H + 600;
  clock.t = H + 600;
  await setDbTime(H + 600);
});

describe("N02/T3-01: the entry deadline is a condition of the D1 write", () => {
  it("database time one second before the entry open accepts; at the open it refuses and writes nothing", async () => {
    const u = await session();
    await bar(H);
    await setDbTime(H + HOUR - 1);
    const ok = await place(appWith(), u.auth);
    expect(ok.status).toBe(201);
    expect(await count("SELECT COUNT(*) AS n FROM idempotency_receipts")).toBe(1);

    await env.DB.prepare("DELETE FROM orders").run();
    await env.DB.prepare("DELETE FROM idempotency_receipts").run();
    await env.DB.prepare("DELETE FROM ledger_events").run();
    await env.DB.prepare("DELETE FROM paper_accounts").run();
    await setDbTime(H + HOUR); // the worker's own clock still says H+600; only database time has crossed the open
    const late = await place(appWith(), u.auth);
    expect(late.status).toBe(409);
    expect(late.json.code).toBe("DATA_STALE");
    assertContract("/v1/paper/orders", "post", 409, late.json);
    await nothingWritten();
  });

  it("database time that crosses the open between building the write and executing it refuses the order", async () => {
    const u = await session();
    await bar(H);
    const db = hooked(GUARDED_UPDATE, { before: () => setDbTime(H + HOUR + 1), once: true });
    const r = await place(appWith(db), u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("DATA_STALE");
    await nothingWritten();
  });

  it("a CAS retry that crosses the boundary is refused; one that stays inside it succeeds", async () => {
    const u = await session();
    await bar(H);
    // attempt 1 loses the version race while database time passes the open; attempt 2 reads a still-valid worker clock but the write guard refuses it
    const crossing = hooked(GUARDED_UPDATE, { before: async () => { await bump(); await setDbTime(H + HOUR + 1); }, once: true });
    const r = await place(appWith(crossing), u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("DATA_STALE");
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM idempotency_receipts")).toBe(0);

    await setDbTime(H + 600);
    const inside = hooked(GUARDED_UPDATE, { before: () => bump(), once: true });
    const ok = await place(appWith(inside), u.auth);
    expect(ok.status).toBe(201);
    expect(ok.json.created_ts).toBe(H + 600);
  });

  it("the worker-clock check is strict too: acceptance at the open itself is refused", async () => {
    const u = await session();
    await bar(H);
    T.now = H + HOUR;
    await setDbTime(H + 10);
    expect((await place(appWith(), u.auth)).json.code).toBe("DATA_STALE");
    T.now = H + HOUR - 1;
    expect((await place(appWith(), u.auth)).status).toBe(201);
  });
});

describe("T3-03: a receipt outlives its order row, never the other way round", () => {
  it("an aged pending order keeps its receipt; cancelling it and reusing the key replays it, with no 500", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const a = await place(appWith(), u.auth, order(), k);
    expect(a.status).toBe(201);
    const aged = T.now - PAPER_RECEIPT_RETENTION_S - 100;
    await env.DB.prepare("UPDATE orders SET created_ts = ?1").bind(aged).run();
    await env.DB.prepare("UPDATE idempotency_receipts SET created_ts = ?1").bind(aged).run();
    const r = await runPaperCleanup(env.DB, T.now);
    expect(r.receipts).toBe(0); // the pending order still holds the key
    expect(await count("SELECT COUNT(*) AS n FROM idempotency_receipts")).toBe(1);
    const cancelled = await postJson(appWith(), `/v1/paper/positions/${a.json.id}/close`, {}, u.auth);
    expect(cancelled.status).toBe(200);
    const again = await place(appWith(), u.auth, order(), k);
    expect(again.status).toBe(200);
    expect(again.json.id).toBe(a.json.id);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(1);
  });
  it("once the order is gone the old receipt is deleted", async () => {
    const u = await session();
    await bar(H);
    const a = await place(appWith(), u.auth, order(), key());
    await postJson(appWith(), `/v1/paper/positions/${a.json.id}/close`, {}, u.auth);
    const aged = T.now - PAPER_RECEIPT_RETENTION_S - 100;
    await env.DB.prepare("UPDATE orders SET created_ts = ?1").bind(aged).run();
    await env.DB.prepare("UPDATE idempotency_receipts SET created_ts = ?1").bind(aged).run();
    const r = await runPaperCleanup(env.DB, T.now);
    expect(r.orders).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
    // the receipt was not deletable in the same batch as the order's removal order (orders go first); a second run takes it
    const r2 = await runPaperCleanup(env.DB, T.now);
    expect(r.receipts + r2.receipts).toBe(1);
  });
  it("the receipt selector is still an index range scan", async () => {
    const plan = (await env.DB.prepare(
      `EXPLAIN QUERY PLAN SELECT r.address, r.key FROM idempotency_receipts r WHERE r.created_ts < 1
       AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.address = r.address AND o.idempotency_key = r.key) ORDER BY r.created_ts LIMIT 500`,
    ).all<{ detail: string }>()).results.map((x) => x.detail).join(" | ");
    expect(plan).toMatch(/idx_receipts_created/);
    expect(plan).not.toMatch(/TEMP B-TREE/);
    expect(plan).not.toMatch(/SCAN o\b(?! USING)/);
  });
});

describe("T3-04: advancement that cannot be saved is a retryable conflict", () => {
  async function takeProfitOrder() {
    const u = await session();
    await bar(H);
    const o = await place(appWith(), u.auth);
    await bar(H + 2 * HOUR, P, P + 500_000, P - 200_000, P + 200_000);
    await bar(H + 3 * HOUR, P + 200_000, 103_000_000, P, 102_500_000);
    T.now = H + 3 * HOUR + 60;
    await setDbTime(T.now);
    return { u, o };
  }
  it("three lost compare-and-sets with the settlement still due give 409 CONFLICT, not ORDER_NOT_ACTIVE", async () => {
    const { u, o } = await takeProfitOrder();
    const hostile = hooked(GUARDED_UPDATE, { before: () => bump() }); // every attempt loses
    const r = await postJson(appWith(hostile), `/v1/paper/positions/${o.json.id}/close`, {}, u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("CONFLICT");
    assertContract("/v1/paper/positions/{orderId}/close", "post", 409, r.json);
    const row = await env.DB.prepare("SELECT status FROM orders WHERE id = ?1").bind(o.json.id).first<any>();
    expect(row.status).toBe("PENDING"); // not persisted, and the response did not claim otherwise
  });
  it("when the settlement does land, the rejection stays ORDER_NOT_ACTIVE", async () => {
    const { u, o } = await takeProfitOrder();
    const once = hooked(GUARDED_UPDATE, { before: () => bump(), once: true });
    const r = await postJson(appWith(once), `/v1/paper/positions/${o.json.id}/close`, {}, u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("ORDER_NOT_ACTIVE");
    expect((await env.DB.prepare("SELECT status FROM orders WHERE id = ?1").bind(o.json.id).first<any>()).status).toBe("CLOSED");
  });
});

describe("cron dispatch", () => {
  const ctx = () => { const p: Promise<unknown>[] = []; return { p, c: { waitUntil: (x: Promise<unknown>) => { p.push(x); }, passThroughOnException() {} } as unknown as ExecutionContext }; };
  const fire = async (cron: string) => {
    const calls: string[] = [];
    // an empty but valid answer, so ingest finishes at once instead of backing off
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => { calls.push(String(input)); return new Response("[]", { status: 200, headers: { "content-type": "application/json" } }); });
    try {
      const a = ctx();
      await worker.scheduled({ cron, scheduledTime: Date.now(), type: "scheduled" } as unknown as ScheduledController, env as any, a.c);
      await Promise.all(a.p);
    } finally {
      vi.unstubAllGlobals();
    }
    return { calls, jobs: (await env.DB.prepare("SELECT name, status, detail FROM job_status ORDER BY name").all<any>()).results };
  };
  it("an unknown expression does no work and is recorded as an error", async () => {
    const r = await fire("*/7 * * * *");
    expect(r.calls).toEqual([]);
    expect(r.jobs).toHaveLength(1);
    expect(r.jobs[0]).toMatchObject({ name: "cron_dispatch", status: "error" });
    expect(r.jobs[0].detail).toContain("*/7 * * * *");
  });
  it("the hourly expression runs housekeeping and ingest", async () => {
    const r = await fire("5 * * * *");
    expect(r.calls.length).toBeGreaterThan(0);
    expect(r.jobs.map((j: any) => j.name)).toContain("housekeeping");
  });
});

describe("setup feed copy", () => {
  it("the no-setup reason no longer mentions cards", async () => {
    for (const m of ["SOL-USD-1H", "BTC-USD-1H", "ETH-USD-1H"]) {
      await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?3)").bind(m, H - HOUR, H, P, P + 1_000_000, P - 1_000_000, P).run();
    }
    const r = await send(appWith(), "/v1/setups");
    expect(r.json.state).toBe("NO_RELIABLE_SETUP");
    expect(r.json.reason).toBe("All 24 tested rule and coin combinations failed the validation test or were not selected; none shows a reliable edge after costs.");
  });
});
