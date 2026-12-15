import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { PAPER_ORDER_RETENTION_S, runPaperCleanup } from "../src/lib/limits.ts";
import { assertContract, b64, call, clock, H, HOUR, grandfather, newWallet, post, resetDb } from "./helpers.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const P = 100_000_000;
let n = 0;
const key = () => `kl-${++n}-abcdefgh`;

async function session() {
  const w = await newWallet();
  const ch = (await post("/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const r = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  await grandfather(w.address); // T-PD-05: stands for a wallet migration 0007 grandfathered
  return { address: w.address, auth: { authorization: `Bearer ${r.json.token}` } };
}
async function bar(closeTs: number, o = P, h = P + 1_000_000, l = P - 1_000_000, c = P) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?8)")
    .bind(MKT, closeTs - HOUR, closeTs, o, h, l, c, closeTs).run();
}
const order = () => ({ market_id: MKT, direction: "LONG", notional_micro_usd: 1_000_000_000, sl_price: 99_000_000, tp_price: 102_000_000, horizon_bars: 24 });
const create = (auth: Record<string, string>, k: string) => post("/v1/paper/orders", order(), { ...auth, "idempotency-key": k });
const byKey = (auth: Record<string, string> | undefined, k: string) => call(`/v1/paper/orders/by-key/${k}`, { headers: auth });
const TABLES = ["paper_accounts", "orders", "idempotency_receipts", "ledger_events", "rate_limits", "sessions"];
const counts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first<{ n: number }>())!.n])));
const dump = async () => JSON.stringify(await Promise.all(["paper_accounts", "orders", "idempotency_receipts", "ledger_events", "rate_limits"].map(async (t) => (await env.DB.prepare(`SELECT * FROM ${t}`).all()).results)));

beforeEach(async () => {
  await resetDb();
  await env.DB.prepare("DELETE FROM paper_accounts").run();
  await env.DB.prepare("DELETE FROM idempotency_receipts").run();
  clock.t = H + 600;
});

describe("GET /v1/paper/orders/by-key/{key}", () => {
  it("finds the order after it was created, with the create's shape", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const made = await create(u.auth, k);
    expect(made.status).toBe(201);
    const r = await byKey(u.auth, k);
    expect(r.status).toBe(200);
    expect(r.json).toEqual(made.json);
    assertContract("/v1/paper/orders/by-key/{key}", "get", 200, r.json);
    expect(r.res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("reports an order that has since filled and closed, computed in memory without persisting it", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    await create(u.auth, k);
    await bar(H + 2 * HOUR, P, P + 500_000, P - 200_000, P + 200_000);
    await bar(H + 3 * HOUR, P + 200_000, 103_000_000, P, 102_500_000); // take profit
    clock.t = H + 3 * HOUR + 60;
    const before = await dump();
    const r = await byKey(u.auth, k);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ status: "CLOSED", exit_reason: "TP" });
    assertContract("/v1/paper/orders/by-key/{key}", "get", 200, r.json);
    expect(await dump()).toBe(before); // the stored order is still PENDING; nothing was written
    expect((await env.DB.prepare("SELECT status FROM orders").first<any>()).status).toBe("PENDING");
  });

  it("finds the order after it was pruned, from the receipt's stored projection", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    const made = await create(u.auth, k);
    await post(`/v1/paper/positions/${made.json.id}/close`, {}, u.auth); // cancelled
    await env.DB.prepare("UPDATE orders SET created_ts = ?1").bind(clock.t - PAPER_ORDER_RETENTION_S - 10).run();
    expect((await runPaperCleanup(env.DB, clock.t)).orders).toBe(1);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM orders").first<any>()).n).toBe(0);
    const before = await dump();
    const r = await byKey(u.auth, k);
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ id: made.json.id, status: "CANCELLED", cancel_reason: "USER_CANCELLED" });
    assertContract("/v1/paper/orders/by-key/{key}", "get", 200, r.json);
    expect(await dump()).toBe(before);
  });

  it("404 ORDER_NOT_FOUND for a key that was never used, and writes nothing, not even an account", async () => {
    const u = await session();
    const before = await counts();
    const r = await byKey(u.auth, key());
    expect(r.status).toBe(404);
    expect(r.json.code).toBe("ORDER_NOT_FOUND");
    assertContract("/v1/paper/orders/by-key/{key}", "get", 404, r.json);
    expect(await counts()).toEqual(before);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM paper_accounts").first<any>()).n).toBe(0);
  });

  it("another wallet's key is a 404, identical to an unknown key (no cross-wallet leak)", async () => {
    const a = await session();
    const b = await session();
    await bar(H);
    const k = key();
    expect((await create(a.auth, k)).status).toBe(201);
    const stranger = await byKey(b.auth, k);
    const unknown = await byKey(b.auth, key());
    expect(stranger.status).toBe(404);
    expect(stranger.json).toEqual(unknown.json);
    expect((await byKey(a.auth, k)).status).toBe(200);
  });

  it("no call writes any row: counts and contents are unchanged across every outcome", async () => {
    const u = await session();
    await bar(H);
    const k = key();
    await create(u.auth, k);
    const before = await counts();
    const content = await dump();
    for (const probe of [k, key(), "short", "bad key!"]) await byKey(u.auth, probe);
    await byKey(undefined, k);
    expect(await counts()).toEqual(before);
    expect(await dump()).toBe(content);
  });

  it("401 without a bearer token or with a bad one", async () => {
    const r = await byKey(undefined, key());
    expect(r.status).toBe(401);
    assertContract("/v1/paper/orders/by-key/{key}", "get", 401, r.json);
    expect((await byKey({ authorization: "Bearer nope" }, key())).status).toBe(401);
  });

  it("400 for a key of the wrong shape", async () => {
    const u = await session();
    for (const bad of ["short", "x".repeat(65), "has%20space1", "dots.dots.dots"]) {
      const r = await byKey(u.auth, bad);
      expect(r.status, bad).toBe(400);
      expect(r.json.code).toBe("INVALID_IDEMPOTENCY_KEY");
      assertContract("/v1/paper/orders/by-key/{key}", "get", 400, r.json);
    }
  });
});
