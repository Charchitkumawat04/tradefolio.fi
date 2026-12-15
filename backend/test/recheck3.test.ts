import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import worker from "../src/index.ts";
import { admit, CLEANUP_BATCH, LIMITS, PAPER_ORDER_RETENTION_S, PAPER_RECEIPT_RETENTION_S, runPaperCleanup } from "../src/lib/limits.ts";
import { getPortfolio } from "../src/paper/paper.ts";
import { assertContract, b64, clock, H, HOUR, grandfather, newWallet, resetDb } from "./helpers.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const P = 100_000_000;
let n = 0;
const key = () => `k3-${++n}-abcdefgh`;
const T = { now: H + 600 };

/** A D1 wrapper that can run code before or after a matching statement executes (to move the clock or race a writer at an exact point). */
function hooked(match: RegExp, opts: { before?: () => Promise<void> | void; after?: () => Promise<void> | void; once?: boolean }) {
  const real = new WeakMap<object, any>();
  const sqlOf = new WeakMap<object, string>();
  let fired = false;
  const wrapStmt = (st: any, sql: string, bound: boolean) => {
    const w = new Proxy(st, {
      get(t, p) {
        if (p === "bind") return (...a: unknown[]) => wrapStmt(t.bind(...a), sql, true);
        if (bound && (p === "first" || p === "all" || p === "run")) {
          return async (...a: unknown[]) => {
            const hit = match.test(sql) && !(opts.once && fired);
            if (hit) { fired = true; await opts.before?.(); }
            const r = await t[p](...a);
            if (hit) await opts.after?.();
            return r;
          };
        }
        const v = t[p];
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
    real.set(w, st);
    sqlOf.set(w, sql);
    return w;
  };
  return new Proxy(env.DB, {
    get(t: any, p) {
      if (p === "prepare") return (sql: string) => wrapStmt(t.prepare(sql), sql, false);
      if (p === "batch") return async (stmts: any[]) => {
        const hit = stmts.some((x) => match.test(sqlOf.get(x) ?? "")) && !(opts.once && fired);
        if (hit) { fired = true; await opts.before?.(); }
        const r = await t.batch(stmts.map((x) => real.get(x) ?? x));
        if (hit) await opts.after?.();
        return r;
      };
      const v = t[p];
      return typeof v === "function" ? v.bind(t) : v;
    },
  }) as D1Database;
}
const appWith = (db: D1Database = env.DB) => {
  const a = createApp({ now: () => T.now });
  return (path: string, init?: RequestInit) => a.request(path, init, { ...env, DB: db } as any);
};
const send = async (r: ReturnType<typeof appWith>, path: string, init?: RequestInit) => {
  const res = await r(path, init);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
};
const postJson = (r: ReturnType<typeof appWith>, path: string, body: unknown, headers: Record<string, string> = {}) =>
  send(r, path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

async function session(fresh = false) {
  const r = appWith();
  const w = await newWallet();
  const ch = (await postJson(r, "/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const v = await postJson(r, "/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  if (!fresh) await grandfather(w.address); // T-PD-05: stands for a wallet migration 0007 grandfathered; `fresh` = a new wallet with no commitment
  return { address: w.address, auth: { authorization: `Bearer ${v.json.token}` } };
}
async function bar(closeTs: number, o = P, h = P + 1_000_000, l = P - 1_000_000, c = P) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?8)")
    .bind(MKT, closeTs - HOUR, closeTs, o, h, l, c, closeTs).run();
}
const order = (over: Record<string, unknown> = {}) => ({ market_id: MKT, direction: "LONG", notional_micro_usd: 1_000_000_000, sl_price: 99_000_000, tp_price: 102_000_000, horizon_bars: 24, ...over });
const place = (r: ReturnType<typeof appWith>, auth: Record<string, string>, body: unknown = order(), k = key()) => postJson(r, "/v1/paper/orders", body, { ...auth, "idempotency-key": k });
const count = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;

beforeEach(async () => {
  await resetDb();
  await env.DB.prepare("DELETE FROM paper_accounts").run();
  await env.DB.prepare("DELETE FROM idempotency_receipts").run();
  await env.DB.prepare("DELETE FROM job_status").run();
  T.now = H + 600;
  clock.t = H + 600;
});

describe("T3-01: the entry deadline is enforced at acceptance, not at request start", () => {
  it("an open that passes during the request refuses the order and writes nothing", async () => {
    const u = await session();
    await bar(H);
    // the request started at H+600; while it reads the decision bar the next hour's open (H+3600) goes by
    const db = hooked(/FROM candles WHERE market_id = \?1 AND is_flat = 0 AND close_ts <= \?2 ORDER BY close_ts DESC LIMIT 1/, { after: () => { T.now = H + HOUR + 5; } });
    const r = await place(appWith(db), u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("DATA_STALE");
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM idempotency_receipts")).toBe(0);
    const acc = JSON.parse((await env.DB.prepare("SELECT ledger_json FROM paper_accounts").first<any>()).ledger_json);
    expect(acc.reservation).toBeNull();
  });
  it("created_ts is the acceptance time, and the entry open is never before it", async () => {
    const u = await session();
    await bar(H);
    const db = hooked(/FROM candles WHERE market_id = \?1 AND is_flat = 0 AND close_ts <= \?2 ORDER BY close_ts DESC LIMIT 1/, { after: () => { T.now = H + 3000; } });
    const r = await place(appWith(db), u.auth);
    expect(r.status).toBe(201);
    expect(r.json.created_ts).toBe(H + 3000);
    await bar(H + 2 * HOUR, P, P + 500_000, P - 500_000, P);
    T.now = H + 2 * HOUR + 60;
    const p = await send(appWith(), "/v1/paper/portfolio", { headers: u.auth });
    expect(p.json.orders[0].entry_ts).toBeGreaterThanOrEqual(p.json.orders[0].created_ts);
  });
});

describe("T3-02: reads create nothing; cleanup is indexed, sized and visible", () => {
  it("GET portfolio and a first reset for a new wallet write no rows and show the default portfolio", async () => {
    const u = await session(true);
    const p = await send(appWith(), "/v1/paper/portfolio", { headers: u.auth });
    expect(p.status).toBe(200);
    expect(p.json).toMatchObject({ address: u.address, starting_cash_micro_usd: 10_000_000_000, cash_micro_usd: 10_000_000_000, equity_micro_usd: 10_000_000_000, orders: [] });
    assertContract("/v1/paper/portfolio", "get", 200, p.json);
    const r = await postJson(appWith(), "/v1/paper/reset", {}, u.auth);
    expect(r.status).toBe(200);
    assertContract("/v1/paper/reset", "post", 200, r.json);
    expect((await postJson(appWith(), "/v1/paper/positions/nope/close", {}, u.auth)).status).toBe(404);
    expect(await count("SELECT COUNT(*) AS n FROM paper_accounts")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events")).toBe(0);
    await bar(H);
    await grandfather(u.address); // T-PD-05: an order needs committed capital
    expect((await place(appWith(), u.auth)).status).toBe(201);
    expect(await count("SELECT COUNT(*) AS n FROM paper_accounts")).toBe(1);
  });

  it("every cleanup selector is an index range scan: no table scan, no temp sort (EXPLAIN QUERY PLAN)", async () => {
    const selectors = [
      "SELECT id FROM ledger_events WHERE ts < 1 ORDER BY ts LIMIT 500",
      "SELECT id FROM orders WHERE created_ts < 1 AND status IN ('CLOSED', 'CANCELLED') ORDER BY created_ts LIMIT 500",
      "SELECT address, key FROM idempotency_receipts WHERE created_ts < 1 ORDER BY created_ts LIMIT 500",
      "SELECT address FROM paper_accounts p WHERE updated_ts < 1 AND active_json IS NULL AND NOT EXISTS (SELECT 1 FROM capital_commitments c WHERE c.address = p.address) ORDER BY updated_ts LIMIT 500",
    ];
    for (const sql of selectors) {
      const plan = (await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).all<{ detail: string }>()).results.map((r) => r.detail).join(" | ");
      expect(plan, sql).toMatch(/USING (COVERING )?INDEX/);
      expect(plan, sql).not.toMatch(/SCAN (ledger_events|orders|idempotency_receipts|paper_accounts)(?! USING)/);
      expect(plan, sql).not.toMatch(/TEMP B-TREE/);
    }
  });

  it("drains a backlog in bounded batches, reports it, and finishes on the next run", async () => {
    const old = T.now - PAPER_ORDER_RETENTION_S - 100;
    const total = CLEANUP_BATCH * 4 + 300;
    await env.DB.prepare(
      "WITH RECURSIVE s(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < ?1) INSERT INTO ledger_events (address, kind, order_id, ts, payload_json) SELECT 'a', 'RESET', NULL, ?2, '{}' FROM s",
    ).bind(total, old).run();
    const first = await runPaperCleanup(env.DB, T.now);
    expect(first.ledger_events).toBe(CLEANUP_BATCH * 4);
    expect(first.backlog).toBe(true);
    const second = await runPaperCleanup(env.DB, T.now);
    expect(second.ledger_events).toBe(300);
    expect(second.backlog).toBe(false);
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events")).toBe(0);
  });

  it("idle accounts are removed after 180 days, accounts with an active order are not", async () => {
    const old = T.now - PAPER_RECEIPT_RETENTION_S - 10;
    for (const [a, active] of [["idle", null], ["busy", "{}"]] as const) {
      await env.DB.prepare("INSERT INTO paper_accounts (address, epoch, starting_cash_micro_usd, ledger_json, active_json, version, updated_ts) VALUES (?1,0,1,'{}',?2,0,?3)").bind(a, active, old).run();
    }
    const r = await runPaperCleanup(env.DB, T.now);
    expect(r.accounts).toBe(1);
    expect((await env.DB.prepare("SELECT address FROM paper_accounts").all<any>()).results).toEqual([{ address: "busy" }]);
  });

  it("a failing cleanup is recorded in job_status", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    await env.DB.exec("ALTER TABLE ledger_events RENAME TO ledger_events_x");
    try {
      const p: Promise<unknown>[] = [];
      await worker.scheduled({ cron: "*/2 * * * *", scheduledTime: Date.now(), type: "scheduled" } as unknown as ScheduledController, env as any, { waitUntil: (x: Promise<unknown>) => { p.push(x); }, passThroughOnException() {} } as unknown as ExecutionContext);
      await Promise.all(p);
      const j = await env.DB.prepare("SELECT status, detail FROM job_status WHERE name = 'paper_cleanup'").first<any>();
      expect(j.status).toBe("error");
      expect(j.detail).toMatch(/ledger_events/);
    } finally {
      await env.DB.exec("ALTER TABLE ledger_events_x RENAME TO ledger_events");
      vi.unstubAllGlobals();
    }
  });
});

describe("T3-03: idempotency receipts", () => {
  it("a key still replays after its finished order is pruned, and is released after 180 days", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const a = await place(appWith(), u.auth, order(), k);
    expect(a.status).toBe(201);
    // cancel it, then age the order past the 90-day order retention
    await postJson(appWith(), `/v1/paper/positions/${a.json.id}/close`, {}, u.auth);
    const aged = H - PAPER_ORDER_RETENTION_S - 1000;
    await env.DB.prepare("UPDATE orders SET created_ts = ?1").bind(aged).run();
    await env.DB.prepare("UPDATE idempotency_receipts SET created_ts = ?1").bind(aged).run();
    T.now = H + 600;
    const r = await runPaperCleanup(env.DB, T.now);
    expect(r.orders).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
    const again = await place(appWith(), u.auth, order(), k);
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ id: a.json.id, status: "CANCELLED", cancel_reason: "USER_CANCELLED" });
    assertContract("/v1/paper/orders", "post", 200, again.json);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
    // after the receipt lifetime the key is free
    await env.DB.prepare("UPDATE idempotency_receipts SET created_ts = ?1").bind(T.now - PAPER_RECEIPT_RETENTION_S - 1).run();
    expect((await runPaperCleanup(env.DB, T.now)).receipts).toBe(1);
  });

  it("a replay that races a prune still returns the order", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const a = await place(appWith(), u.auth, order(), k);
    await postJson(appWith(), `/v1/paper/positions/${a.json.id}/close`, {}, u.auth);
    const aged = H - PAPER_ORDER_RETENTION_S - 1000;
    await env.DB.prepare("UPDATE orders SET created_ts = ?1").bind(aged).run();
    // cleanup runs between the receipt read and the order read
    const db = hooked(/SELECT order_id, order_json FROM idempotency_receipts/, { after: async () => { await runPaperCleanup(env.DB, T.now); }, once: true });
    const again = await place(appWith(db), u.auth, order(), k);
    expect(again.status).toBe(200);
    expect(again.json.id).toBe(a.json.id);
  });

  it("concurrent requests with one key give one order, never a conflict", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const rs = await Promise.all([1, 2, 3, 4].map(() => place(appWith(), u.auth, order(), k)));
    expect(rs.map((r) => r.status).sort()).not.toContain(409);
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(new Set(rs.map((r) => r.json.id)).size).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(1);
  });
});

describe("T3-04: outcomes are reported truthfully under contention", () => {
  async function takeProfitOrder() {
    const u = await session();
    await bar(H);
    const o = await place(appWith(), u.auth);
    await bar(H + 2 * HOUR, P, P + 500_000, P - 200_000, P + 200_000);
    await bar(H + 3 * HOUR, P + 200_000, 103_000_000, P, 102_500_000);
    T.now = H + 3 * HOUR + 60;
    return { u, o };
  }
  it("advancement is persisted even when a competing write wins the first compare-and-set", async () => {
    const { u, o } = await takeProfitOrder();
    const db = hooked(/UPDATE paper_accounts SET epoch/, { before: async () => { await env.DB.prepare("UPDATE paper_accounts SET version = version + 1").run(); }, once: true });
    const r = await postJson(appWith(db), `/v1/paper/positions/${o.json.id}/close`, {}, u.auth);
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("ORDER_NOT_ACTIVE");
    const row = await env.DB.prepare("SELECT status, exit_reason FROM orders WHERE id = ?1").bind(o.json.id).first<any>();
    expect(row).toEqual({ status: "CLOSED", exit_reason: "TP" });
  });
  it("a committed reset is returned as a success even when the follow-up read keeps conflicting", async () => {
    const u = await session();
    await bar(H);
    await place(appWith(), u.auth);
    // T-PD-03 refuses reset for a committed wallet. The reset path is kept for a wallet without a commitment, so this T3-04
    // regression runs it on one: the legacy commitment the order created is removed first.
    await env.DB.prepare("DELETE FROM capital_commitments WHERE address = ?1").bind(u.address).run();
    const bump = hooked(/SELECT version FROM paper_accounts/, { before: async () => { await env.DB.prepare("UPDATE paper_accounts SET version = version + 1").run(); } });
    const r = await postJson(appWith(bump), "/v1/paper/reset", {}, u.auth);
    expect(r.status).toBe(200);
    assertContract("/v1/paper/reset", "post", 200, r.json);
    expect(r.json.orders).toEqual([]);
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events WHERE kind = 'RESET'")).toBe(1);
  });
  it("a read that cannot get a consistent snapshot is a documented 409 CONFLICT", async () => {
    const u = await session();
    await bar(H);
    await place(appWith(), u.auth);
    const bump = hooked(/SELECT version FROM paper_accounts/, { before: async () => { await env.DB.prepare("UPDATE paper_accounts SET version = version + 1").run(); } });
    const r = await send(appWith(bump), "/v1/paper/portfolio", { headers: u.auth });
    expect(r.status).toBe(409);
    expect(r.json.code).toBe("CONFLICT");
    assertContract("/v1/paper/portfolio", "get", 409, r.json);
  });
});

describe("R01: two-counter admission is atomic", () => {
  const caps = { perSubject: { max: 3, windowS: 600 }, global: { max: 5, windowS: 600 } };
  const rows = async (prefix: string) => (await env.DB.prepare("SELECT key, count FROM rate_limits WHERE key LIKE ?1 ORDER BY key").bind(`${prefix}%`).all<any>()).results;
  it("a spent global cap leaves no per-subject row; a spent subject cap leaves the global counter alone", async () => {
    const idx = Math.floor(T.now / 600);
    await env.DB.prepare("INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, 5, ?2)").bind(`t:global:${idx}`, (idx + 1) * 600).run();
    await expect(admit(env.DB, "t", "a", caps.perSubject, caps.global, T.now)).rejects.toMatchObject({ status: 429 });
    expect(await rows("t:a")).toEqual([]);
    await env.DB.prepare("UPDATE rate_limits SET count = 1 WHERE key = ?1").bind(`t:global:${idx}`).run();
    await env.DB.prepare("INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, 3, ?2)").bind(`t:b:${idx}`, (idx + 1) * 600).run();
    await expect(admit(env.DB, "t", "b", caps.perSubject, caps.global, T.now)).rejects.toMatchObject({ status: 429, headers: expect.objectContaining({ "retry-after": expect.any(String) }) });
    expect((await rows("t:global"))[0].count).toBe(1);
  });
  it("concurrent subjects racing for the last global slot: exactly one is admitted and the loser leaves no debit", async () => {
    const idx = Math.floor(T.now / 600);
    await env.DB.prepare("INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, 4, ?2)").bind(`t:global:${idx}`, (idx + 1) * 600).run();
    const out = await Promise.allSettled(["x", "y", "z"].map((s) => admit(env.DB, "t", s, caps.perSubject, caps.global, T.now)));
    expect(out.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    expect((await rows("t:global"))[0].count).toBe(5);
    expect((await rows("t:")).filter((r) => !r.key.startsWith("t:global"))).toHaveLength(1);
  });
});

describe("contract v0.5.1: 429 on paper mutations", () => {
  it("order, close and reset return a contract-valid 429 with Retry-After once the wallet cap is spent", async () => {
    const u = await session();
    const idx = Math.floor(T.now / LIMITS.paperWallet.windowS);
    await env.DB.prepare("INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, ?2, ?3)").bind(`paper:wallet:${u.address}:${idx}`, LIMITS.paperWallet.max, (idx + 1) * LIMITS.paperWallet.windowS).run();
    const cases: [string, string, string, () => Promise<any>][] = [
      ["/v1/paper/orders", "post", "o", () => place(appWith(), u.auth)],
      ["/v1/paper/positions/{orderId}/close", "post", "c", () => postJson(appWith(), "/v1/paper/positions/x/close", {}, u.auth)],
      ["/v1/paper/reset", "post", "r", () => postJson(appWith(), "/v1/paper/reset", {}, u.auth)],
    ];
    for (const [path, method, , run] of cases) {
      const r = await run();
      expect(r.status).toBe(429);
      expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
      assertContract(path, method, 429, r.json);
    }
  });
});
