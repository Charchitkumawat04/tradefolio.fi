import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { assertContract, b64, call, clock, H, HOUR, grandfather, newWallet, post, resetDb } from "./helpers.ts";
import { MARKER_MAX_LIMIT } from "../src/research/setups.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const P = 100_000_000; // 100 USD in micro-USD

async function session() {
  const w = await newWallet();
  const ch = (await post("/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const r = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  expect(r.status).toBe(200);
  await grandfather(w.address); // T-PD-05: stands for a wallet migration 0007 grandfathered
  return { address: w.address, auth: { authorization: `Bearer ${r.json.token}` } };
}

async function bar(closeTs: number, o: number, h: number, l: number, c: number, market = MKT) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?8)")
    .bind(market, closeTs - HOUR, closeTs, o, h, l, c, closeTs).run();
}
const order = (over: Record<string, unknown> = {}) => ({ market_id: MKT, direction: "LONG", notional_micro_usd: 1_000_000_000, sl_price: 99 * 1_000_000, tp_price: 102 * 1_000_000, horizon_bars: 24, ...over });
let n = 0;
const key = () => `key-${++n}-abcdefgh`;
const placeOrder = (auth: Record<string, string>, body: unknown, k = key()) => post("/v1/paper/orders", body, { ...auth, "idempotency-key": k });

beforeEach(async () => { await resetDb(); clock.t = H + 600; });

describe("setups feed", () => {
  it("lists 24 rule x asset setups, never qualified, state is the honest no-setup state", async () => {
    for (const m of ["SOL-USD-1H", "BTC-USD-1H", "ETH-USD-1H"]) for (let i = 0; i < 3; i++) await bar(H - i * HOUR, P, P + 1_000_000, P - 1_000_000, P, m);
    const r = await call("/v1/setups");
    expect(r.status).toBe(200);
    assertContract("/v1/setups", "get", 200, r.json);
    expect(r.json.setups).toHaveLength(24);
    expect(r.json.state).toBe("NO_RELIABLE_SETUP");
    for (const s of r.json.setups) {
      expect(["NO_EDGE", "INSUFFICIENT_EVIDENCE"]).toContain(s.evidence_grade);
      expect(s.evidence_grade).not.toBe("EVIDENCE_QUALIFIED");
      expect(typeof s.rule_id).toBe("string");
      expect(s.outcome_period.to_ts).toBeGreaterThan(s.outcome_period.from_ts);
      expect(["VALIDATION_GATE_FAILED", "NOT_SELECTED_TRAIN_VALIDATION_DESCRIPTIVE_ONLY"]).toContain(s.evidence_basis);
      expect(s.outcomes.n).toBeGreaterThan(0);
    }
    expect(JSON.stringify(r.json)).not.toContain("EVIDENCE_QUALIFIED");
  });
  it("says DATA_STALE when the newest bar is old", async () => {
    await bar(H - 10 * HOUR, P, P + 1_000_000, P - 1_000_000, P);
    const r = await call("/v1/setups");
    expect(r.json.state).toBe("DATA_STALE");
    assertContract("/v1/setups", "get", 200, r.json);
  });
});

describe("evidence", () => {
  const id = `${MKT}:B24-1`;
  const checked = (body: any) => assertContract("/v1/setups/{setupId}/evidence", "get", 200, body);

  it("serves methodology, outcomes, costs, band and capped markers with a null locked payload", async () => {
    const r = await call(`/v1/setups/${encodeURIComponent(id)}/evidence`);
    expect(r.status).toBe(200);
    expect(r.json.state).toBe("PRE_FINAL");
    expect(r.json.locked_evidence).toBeNull();
    expect(r.json.net_expectancy_r).toBeUndefined();
    expect(r.json.baseline).toBeUndefined();
    expect(r.json.past_triggers).toHaveLength(500);
    expect(r.json.past_triggers_total).toBe(2850);
    expect(r.json.past_triggers_next_offset).toBe(500);
    expect(r.json.forward_band.n).toBeGreaterThan(0);
    expect(r.json.costs.fee_bps_per_side).toBe(10);
    checked(r.json);
  });
  it("pages markers and enforces the cap", async () => {
    const q = (s: string) => call(`/v1/setups/${encodeURIComponent(id)}/evidence?${s}`);
    const a = await q("limit=1000&offset=0");
    expect(a.json.past_triggers).toHaveLength(MARKER_MAX_LIMIT);
    const last = await q("limit=1000&offset=2500");
    expect(last.json.past_triggers).toHaveLength(350);
    expect(last.json.past_triggers_next_offset).toBeNull();
    expect((await q("limit=1001")).status).toBe(400);
    expect((await q("limit=0")).status).toBe(400);
    expect((await q("offset=-1")).status).toBe(400);
    const ts = a.json.past_triggers.map((m: any) => m.trigger_close_ts);
    expect([...ts].sort((x: number, y: number) => x - y)).toEqual(ts);
  });
  it("never reports a qualified grade; unknown setups are 404", async () => {
    for (const rule of ["B24-1", "B72-2", "R168-2"]) {
      const r = await call(`/v1/setups/${encodeURIComponent(`${MKT}:${rule}`)}/evidence?limit=1`);
      expect(r.json.evidence_grade).not.toBe("EVIDENCE_QUALIFIED");
      expect(r.json.locked_evidence).toBeNull();
    }
    const bad = await call("/v1/setups/nope/evidence");
    expect(bad.status).toBe(404);
    assertContract("/v1/setups/{setupId}/evidence", "get", 404, bad.json);
  });
});

describe("experiments", () => {
  const body = { market_id: MKT, family: "B24", direction: "LONG", sl: { kind: "PERCENT", value: 1 }, tp: { kind: "PERCENT", value: 1.5 }, horizon_bars: 24 };
  it("returns the precomputed preset exploratorily, and 422 EXPERIMENT_UNAVAILABLE for anything else", async () => {
    const ok = await post("/v1/research/experiments", body);
    expect(ok.status).toBe(200);
    expect(ok.json.label).toBe("EXPLORATORY");
    const no = await post("/v1/research/experiments", { ...body, sl: { kind: "PERCENT", value: 1.7 } });
    expect(no.status).toBe(422);
    expect(no.json.code).toBe("EXPERIMENT_UNAVAILABLE");
    assertContract("/v1/research/experiments", "post", 422, no.json);
    expect((await post("/v1/research/experiments", { ...body, direction: "SHORT" })).status).toBe(422);
  });
});

describe("paper ledger", () => {
  it("requires a session on every route", async () => {
    const un = await post("/v1/paper/reset", {});
    expect(un.status).toBe(401);
    assertContract("/v1/paper/reset", "post", 401, un.json);
    expect((await call("/v1/paper/portfolio")).status).toBe(401);
    expect((await post("/v1/paper/orders", order(), { "idempotency-key": key() })).status).toBe(401);
    expect((await post("/v1/paper/positions/x/close", {})).status).toBe(401);
    expect((await post("/v1/paper/reset", {})).status).toBe(401);
  });

  it("opens, fills at the next hour's open, and closes on take-profit with an integer ledger", async () => {
    const u = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    const created = await placeOrder(u.auth, order());
    expect(created.status).toBe(201);
    assertContract("/v1/paper/orders", "post", 201, created.json);
    expect(created.json.status).toBe("PENDING");
    // entry bar (open at H+1h), then a take-profit bar
    await bar(H + 2 * HOUR, 100 * 1_000_000, 100_500_000, 99_800_000, 100_200_000);
    await bar(H + 3 * HOUR, 100_200_000, 103_000_000, 100_000_000, 102_500_000);
    clock.t = H + 3 * HOUR + 60;
    const p = await call("/v1/paper/portfolio", { headers: u.auth });
    assertContract("/v1/paper/portfolio", "get", 200, p.json);
    const o = p.json.orders[0];
    expect(o.status).toBe("CLOSED");
    expect(o.exit_reason).toBe("TP");
    expect(o.entry_price).toBeGreaterThan(100_000_000);
    expect(Number.isInteger(p.json.cash_micro_usd) && Number.isInteger(p.json.equity_micro_usd)).toBe(true);
    expect(p.json.equity_micro_usd).toBe(p.json.cash_micro_usd);
    expect(p.json.cash_micro_usd - p.json.starting_cash_micro_usd).toBe(o.pnl_micro_usd);
    expect(p.json.realized_pnl_micro_usd).toBe(o.pnl_micro_usd);
    // reading again does not apply anything twice
    const again = await call("/v1/paper/portfolio", { headers: u.auth });
    expect(again.json.cash_micro_usd).toBe(p.json.cash_micro_usd);
    const ev = await env.DB.prepare("SELECT kind FROM ledger_events WHERE address = ?1 ORDER BY id").bind(u.address).all<{ kind: string }>();
    expect(ev.results.map((e) => e.kind)).toEqual(["RESERVE", "OPEN", "CLOSE"]);
  });

  it("replays an idempotency key and rejects a second concurrent position", async () => {
    const u = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    const k = key();
    const a = await placeOrder(u.auth, order(), k);
    const b = await placeOrder(u.auth, order(), k);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.json.id).toBe(a.json.id);
    assertContract("/v1/paper/orders", "post", 200, b.json);
    const c = await placeOrder(u.auth, order());
    expect(c.status).toBe(409);
    assertContract("/v1/paper/orders", "post", 409, c.json);
    expect(c.json.code).toBe("POSITION_ALREADY_OPEN");
    const rows = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE address = ?1").bind(u.address).first<{ n: number }>();
    expect(rows!.n).toBe(1);
  });

  it("validates inputs with the contract's codes", async () => {
    const u = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    const code = async (over: Record<string, unknown>) => (await placeOrder(u.auth, order(over))).json?.code;
    expect(await code({ notional_micro_usd: 10 })).toBe("INVALID_AMOUNT");
    expect(await code({ notional_micro_usd: 99_000_000_000_000 })).toBe("INSUFFICIENT_CASH");
    expect(await code({ leverage: 126 })).toBe("INVALID_LEVERAGE"); // T-PD-27: 1 to 125 is accepted
    expect(await code({ sl_price: 101_000_000 })).toBe("INVALID_SL_TP");
    const bad = async (body: unknown, headers: Record<string, string>, want: string) => {
      const r = await post("/v1/paper/orders", body, { ...u.auth, ...headers });
      expect(r.status).toBe(400);
      expect(r.json.code).toBe(want);
      assertContract("/v1/paper/orders", "post", 400, r.json);
    };
    await bad(order(), {}, "INVALID_IDEMPOTENCY_KEY");
    await bad(order(), { "idempotency-key": "short" }, "INVALID_IDEMPOTENCY_KEY");
    await bad(order({ market_id: "XRP-USD-1H" }), { "idempotency-key": key() }, "INVALID_MARKET");
    await bad(order({ setup_id: "nope" }), { "idempotency-key": key() }, "INVALID_SETUP_ID");
    await bad(order({ direction: "SIDEWAYS" }), { "idempotency-key": key() }, "BAD_REQUEST");
    await bad(order({ horizon_bars: 0 }), { "idempotency-key": key() }, "BAD_REQUEST");
    clock.t = H + 5 * HOUR;
    expect((await placeOrder(u.auth, order())).json.code).toBe("DATA_STALE");
  });

  it("cancels a pending order and releases cash; reset is refused once capital is committed (T-PD-03) and history stays in the ledger", async () => {
    const u = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    const o = await placeOrder(u.auth, order());
    const cancelled = await post(`/v1/paper/positions/${o.json.id}/close`, {}, u.auth);
    expect(cancelled.status).toBe(200);
    expect(cancelled.json.status).toBe("CANCELLED");
    expect(cancelled.json.cancel_reason).toBe("USER_CANCELLED");
    assertContract("/v1/paper/positions/{orderId}/close", "post", 200, cancelled.json);
    const again = await post(`/v1/paper/positions/${o.json.id}/close`, {}, u.auth);
    expect(again.status).toBe(409);
    const p = await call("/v1/paper/portfolio", { headers: u.auth });
    expect(p.json.cash_micro_usd).toBe(p.json.starting_cash_micro_usd);
    await placeOrder(u.auth, order());
    // T-PD-03: the first order gave this wallet a legacy commitment, so its capital is fixed; the kill switch is the only restart
    const reset = await post("/v1/paper/reset", {}, u.auth);
    expect(reset.status).toBe(409);
    expect(reset.json.code).toBe("CAPITAL_FIXED");
    assertContract("/v1/paper/reset", "post", 409, reset.json);
    const kinds = await env.DB.prepare("SELECT kind FROM ledger_events WHERE address = ?1").bind(u.address).all<{ kind: string }>();
    expect(kinds.results.map((e) => e.kind)).not.toContain("RESET");
    expect(kinds.results.length).toBeGreaterThan(2); // history retained
  });

  it("owner isolation: another wallet cannot see, close or replay someone else's order", async () => {
    const a = await session();
    const b = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    const k = key();
    const o = await placeOrder(a.auth, order(), k);
    expect(o.status).toBe(201);
    const pb = await call("/v1/paper/portfolio", { headers: b.auth });
    expect(pb.json.orders).toEqual([]);
    expect(pb.json.address).toBe(b.address);
    const steal = await post(`/v1/paper/positions/${o.json.id}/close`, {}, b.auth);
    expect(steal.status).toBe(404);
    // the same idempotency key under another wallet is its own order, not A's
    const own = await placeOrder(b.auth, order(), k);
    expect(own.status).toBe(201);
    expect(own.json.id).not.toBe(o.json.id);
    // A's order is untouched by B's reset
    await post("/v1/paper/reset", {}, b.auth);
    const pa = await call("/v1/paper/portfolio", { headers: a.auth });
    expect(pa.json.orders).toHaveLength(1);
    expect(pa.json.orders[0].status).toBe("PENDING");
  });

  it("serializes concurrent orders: exactly one position, cash reserved once", async () => {
    const u = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    const rs = await Promise.all([1, 2, 3].map(() => placeOrder(u.auth, order())));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(rs.filter((r) => r.status === 409)).toHaveLength(2);
    const p = await call("/v1/paper/portfolio", { headers: u.auth });
    expect(p.json.cash_micro_usd).toBe(p.json.starting_cash_micro_usd - 1_000_000_000);
    expect(p.json.equity_micro_usd).toBe(p.json.starting_cash_micro_usd);
  });

  it("emits BARRIERS_AT_FILL and SIZE_TOO_SMALL cancel reasons", async () => {
    const u = await session();
    await bar(H, P, P + 1_000_000, P - 1_000_000, P);
    // stop 0.5 USD below the decision close; the next open gaps below it, so the barriers no longer bracket the fill
    const o = await placeOrder(u.auth, order({ sl_price: P - 500_000 }));
    expect(o.status).toBe(201);
    await bar(H + 2 * HOUR, P - 2_000_000, P - 1_500_000, P - 2_500_000, P - 2_000_000);
    clock.t = H + 2 * HOUR + 60;
    const p = await call("/v1/paper/portfolio", { headers: u.auth });
    assertContract("/v1/paper/portfolio", "get", 200, p.json);
    expect(p.json.orders[0].status).toBe("CANCELLED");
    expect(p.json.orders[0].cancel_reason).toBe("BARRIERS_AT_FILL");
    expect(p.json.cash_micro_usd).toBe(p.json.starting_cash_micro_usd);
    const v = await post("/v1/paper/reset", {}, u.auth);
    expect(v.json.code).toBe("CAPITAL_FIXED"); // T-PD-03: no reset needed, the cancelled order left no reservation
    // a budget too small to buy one nano-unit at a very high price, with barriers that still bracket the fill
    const BIG = 2 * 10 ** 15;
    await bar(H + 3 * HOUR, BIG, BIG + 2_000_000, BIG - 2_000_000, BIG);
    clock.t = H + 3 * HOUR + 600;
    const t = await placeOrder(u.auth, order({ notional_micro_usd: 1_000_000, sl_price: BIG - 10 ** 13, tp_price: BIG + 10 ** 13 }));
    expect(t.status).toBe(201);
    await bar(H + 5 * HOUR, BIG, BIG + 1_000, BIG - 1_000, BIG);
    clock.t = H + 5 * HOUR + 60;
    const q = await call("/v1/paper/portfolio", { headers: u.auth });
    assertContract("/v1/paper/portfolio", "get", 200, q.json);
    expect(q.json.orders[0].status).toBe("CANCELLED");
    expect(q.json.orders[0].cancel_reason).toBe("SIZE_TOO_SMALL");
  });
});
