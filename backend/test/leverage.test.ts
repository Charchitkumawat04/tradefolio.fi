// T-PD-27 part A: paper long and short with leverage 1 to 125 through the API (virtual money only).
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { assertContract, b64, call, clock, grandfather, H, HOUR, newWallet, post, resetDb } from "./helpers.ts";
import { estimateLossAtStop, lossAtStop } from "../src/signals/engine.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const USD = 1_000_000;
const P = 100 * USD;
const MARGIN = 1_000 * USD;

async function session() {
  const w = await newWallet();
  const ch = (await post("/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const r = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  expect(r.status).toBe(200);
  await grandfather(w.address);
  return { address: w.address, auth: { authorization: `Bearer ${r.json.token}` } };
}
async function bar(closeTs: number, o: number, h: number, l: number, c: number) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?8)")
    .bind(MKT, closeTs - HOUR, closeTs, o, h, l, c, closeTs).run();
}
let n = 0;
const place = (auth: Record<string, string>, over: Record<string, unknown>) => post("/v1/paper/orders",
  { market_id: MKT, direction: "LONG", notional_micro_usd: MARGIN, sl_price: 99 * USD, tp_price: 102 * USD, horizon_bars: 24, ...over },
  { ...auth, "idempotency-key": `lev-${++n}-abcdefgh` });
const portfolio = async (auth: Record<string, string>) => (await call("/v1/paper/portfolio", { headers: auth })).json;
const code = async (auth: Record<string, string>, over: Record<string, unknown>) => {
  const r = await place(auth, over);
  return r.status === 201 ? 201 : r.json.code;
};
/** the engine's fills: 15 bps of spread and slippage against the trader */
const buyFill = (p: number) => Math.ceil(p * 10_015 / 10_000);
const sellFill = (p: number) => Math.floor(p * 9_985 / 10_000);

beforeEach(async () => { await resetDb(); clock.t = H + 600; await bar(H, P, P + USD, P - USD, P); });

describe("T-PD-27 A: leveraged paper orders", () => {
  it("A1: side and leverage are validated; a client that sends neither keeps today's behaviour", async () => {
    const u = await session();
    expect(await code(u.auth, { side: "up" })).toBe("INVALID_SIDE");
    expect(await code(u.auth, { side: "LONG" })).toBe("INVALID_SIDE"); // lowercase only
    expect(await code(u.auth, { side: "long", direction: "SHORT", sl_price: 101 * USD, tp_price: 98 * USD })).toBe("INVALID_SIDE");
    for (const leverage of [0, 126, 2.5, "3", -1, null]) expect(await code(u.auth, { leverage }), String(leverage)).toBe("INVALID_LEVERAGE");
    // neither field: 1x long, as before, with the new fields describing it
    const plain = await place(u.auth, {});
    expect(plain.status).toBe(201);
    assertContract("/v1/paper/orders", "post", 201, plain.json);
    expect(plain.json).toMatchObject({ direction: "LONG", side: "long", leverage: 1, notional_micro_usd: MARGIN,
      position_notional_micro_usd: Math.floor(MARGIN / 1.001), liquidation_price: null, loss_at_stop_micro_usd: null, max_loss_micro_usd: null });
  });

  it("A1: `side` alone sets the direction; leverage 125 is accepted", async () => {
    const u = await session();
    const r = await place(u.auth, { direction: undefined, side: "short", leverage: 125, sl_price: 100_500_000, tp_price: 99 * USD });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ direction: "SHORT", side: "short", leverage: 125, position_notional_micro_usd: Math.floor(MARGIN * 125 / 1.125) });
  });

  it("A5: a stop is required above 1x, and a stop at or beyond the liquidation price is refused", async () => {
    const u = await session();
    expect(await code(u.auth, { leverage: 2, sl_price: undefined })).toBe("STOP_REQUIRED");
    expect(await code(u.auth, { leverage: 2, sl_price: null })).toBe("STOP_REQUIRED");
    expect(await code(u.auth, { sl_price: undefined })).toBe("INVALID_SL_TP"); // 1x: today's answer
    // decision close 100: 5x long liquidates at 80, 5x short at 120, 125x long at 99.2
    expect(await code(u.auth, { leverage: 5, sl_price: 80 * USD })).toBe("STOP_BEYOND_LIQUIDATION");
    expect(await code(u.auth, { leverage: 5, sl_price: 70 * USD })).toBe("STOP_BEYOND_LIQUIDATION");
    expect(await code(u.auth, { leverage: 5, direction: "SHORT", sl_price: 120 * USD, tp_price: 90 * USD })).toBe("STOP_BEYOND_LIQUIDATION");
    expect(await code(u.auth, { leverage: 125, sl_price: 99_200_000 })).toBe("STOP_BEYOND_LIQUIDATION");
    expect(await code(u.auth, { leverage: 125, sl_price: 99_200_001 })).toBe(201);
  });

  it("A2/A3/A8: a 5x long fills and reports side, leverage, notional, liquidation and loss at stop; the result is 5x", async () => {
    const u = await session();
    expect((await place(u.auth, { leverage: 5 })).status).toBe(201);
    await bar(H + 2 * HOUR, P, 100_500_000, 99_800_000, 100_200_000); // entry bar
    clock.t = H + 2 * HOUR + 60;
    const open = (await portfolio(u.auth)).orders[0];
    const entry = buyFill(P);
    expect(open.entry_price).toBe(entry);
    expect(open).toMatchObject({ status: "OPEN", side: "long", leverage: 5, liquidation_price: Math.ceil(entry * 4 / 5) });
    // the margin pays the collateral (notional / 5) and the 0.1% entry fee on the notional
    expect(open.position_notional_micro_usd).toBeLessThanOrEqual(MARGIN * 5);
    expect(open.position_notional_micro_usd).toBeGreaterThan(MARGIN * 5 * 0.995);
    expect(open.fees_micro_usd).toBe(Math.floor(open.position_notional_micro_usd * 10 / 10_000));
    expect(open.loss_at_stop_micro_usd).toBe(lossAtStop({ qtyNano: open.qty_nano, entryPrice: entry, direction: "LONG", feeBpsPerSide: 10, leverage: 5,
      collateralMicroUsd: Math.ceil(open.qty_nano * entry / 1e9 / 5), entryFeeMicroUsd: open.fees_micro_usd }, 99 * USD, 15));
    await bar(H + 3 * HOUR, 100_200_000, 103 * USD, 100 * USD, 102_500_000); // take-profit at 102
    clock.t = H + 3 * HOUR + 60;
    const p = await portfolio(u.auth);
    assertContract("/v1/paper/portfolio", "get", 200, p);
    const o = p.orders[0];
    expect([o.status, o.exit_reason, o.leverage, o.side]).toEqual(["CLOSED", "TP", 5, "long"]);
    // the result is the leveraged quantity × the price move, less both fees on the notional
    expect(o.qty_nano * entry / 1e9).toBeGreaterThan(MARGIN * 5 * 0.995);
    expect(o.pnl_micro_usd).toBe(Math.floor(o.qty_nano * (o.exit_price - o.entry_price) / 1e9) - o.fees_micro_usd);
    expect(o.pnl_micro_usd).toBeGreaterThan(MARGIN * 0.07); // ~ +7.4% of the margin for a ~1.7% move after costs
    expect(p.cash_micro_usd - p.starting_cash_micro_usd).toBe(o.pnl_micro_usd);
  });

  it("A3/A4: a 10x short that gaps beyond liquidation closes there as LIQUIDATED, losing at most its margin", async () => {
    const u = await session();
    expect((await place(u.auth, { direction: "SHORT", leverage: 10, sl_price: 101 * USD, tp_price: 95 * USD })).status).toBe(201);
    await bar(H + 2 * HOUR, P, 100_300_000, 99_900_000, 100_100_000);
    clock.t = H + 2 * HOUR + 60;
    const entry = sellFill(P);
    const liq = Math.floor(entry * 11 / 10);
    expect((await portfolio(u.auth)).orders[0]).toMatchObject({ status: "OPEN", side: "short", liquidation_price: liq });
    await bar(H + 3 * HOUR, 130 * USD, 131 * USD, 129 * USD, 130 * USD); // opens 30% higher, far past the stop and liquidation
    clock.t = H + 3 * HOUR + 60;
    const p = await portfolio(u.auth);
    const o = p.orders[0];
    expect([o.status, o.exit_reason]).toEqual(["CLOSED", "LIQUIDATED"]);
    expect(o.exit_price).toBe(liq); // T-PD-30: exactly the liquidation price, no further fill cost, not the 130 open
    expect(-o.pnl_micro_usd).toBeLessThanOrEqual(MARGIN);
    expect(-o.pnl_micro_usd).toBeGreaterThan(MARGIN * 0.99);
    expect(p.cash_micro_usd).toBeGreaterThanOrEqual(p.starting_cash_micro_usd - MARGIN);
  });

  it("A6: a bar that reaches both the stop and liquidation closes at the stop", async () => {
    const u = await session();
    expect((await place(u.auth, { leverage: 5 })).status).toBe(201);
    await bar(H + 2 * HOUR, P, 100_300_000, 99_900_000, 100_100_000);
    await bar(H + 3 * HOUR, 99_500_000, 99_600_000, 70 * USD, 75 * USD); // falls through 99 (stop) and ~80 (liquidation)
    clock.t = H + 3 * HOUR + 60;
    const o = (await portfolio(u.auth)).orders[0];
    expect([o.exit_reason, o.exit_price]).toEqual(["SL", sellFill(99 * USD)]);
  });

  it("125x: liquidation at entry × 124/125; a 1% gap loses exactly the margin, never more", async () => {
    const u = await session();
    expect((await place(u.auth, { leverage: 125, sl_price: 99_800_000, tp_price: 100_800_000 })).status).toBe(201);
    await bar(H + 2 * HOUR, P, 100_100_000, 99_950_000, 100_000_000);
    clock.t = H + 2 * HOUR + 60;
    const open = (await portfolio(u.auth)).orders[0];
    const entry = buyFill(P);
    expect(open).toMatchObject({ status: "OPEN", leverage: 125, liquidation_price: Math.ceil(entry * 124 / 125) });
    await bar(H + 3 * HOUR, 99 * USD, 99_100_000, 98_900_000, 99 * USD); // opens 1% lower: beyond the 0.8% liquidation
    clock.t = H + 3 * HOUR + 60;
    const p = await portfolio(u.auth);
    const o = p.orders[0];
    expect(o.exit_reason).toBe("LIQUIDATED");
    expect(-o.pnl_micro_usd).toBeLessThanOrEqual(MARGIN);
    expect(p.cash_micro_usd).toBeGreaterThanOrEqual(p.starting_cash_micro_usd - MARGIN);
  });

  it("T-PD-30 (Codex): $100 margin, 10x, 1% stop against a $10 plan limit is refused; the loss at the stop includes costs", async () => {
    const u = await session();
    const small = { notional_micro_usd: 100 * USD, leverage: 10, sl_price: 99 * USD, tp_price: 102 * USD };
    expect(await code(u.auth, { ...small, max_loss_micro_usd: 10 * USD })).toBe("PLAN_LOSS_EXCEEDED");
    expect(await code(u.auth, { ...small, direction: "SHORT", sl_price: 101 * USD, tp_price: 98 * USD, max_loss_micro_usd: 10 * USD })).toBe("PLAN_LOSS_EXCEEDED");
    expect(await code(u.auth, { ...small, max_loss_micro_usd: -1 })).toBe("INVALID_MAX_LOSS");
    const ok = await place(u.auth, { ...small, max_loss_micro_usd: 15 * USD });
    expect(ok.status).toBe(201);
    expect(ok.json.max_loss_micro_usd).toBe(15 * USD);
    await bar(H + 2 * HOUR, P, 100_300_000, 99_900_000, 100_100_000);
    clock.t = H + 2 * HOUR + 60;
    const open = (await portfolio(u.auth)).orders[0];
    expect(open.loss_at_stop_micro_usd).toBeGreaterThan(14_700_000);
    expect(open.loss_at_stop_micro_usd).toBeLessThan(14_900_000);
    await bar(H + 3 * HOUR, 100 * USD, 100_100_000, 98 * USD, 98 * USD); // the stop
    clock.t = H + 3 * HOUR + 60;
    const p = await portfolio(u.auth);
    expect([p.orders[0].exit_reason, -p.orders[0].pnl_micro_usd]).toEqual(["SL", open.loss_at_stop_micro_usd]); // the booked loss is the estimate
    const row = await env.DB.prepare("SELECT max_loss_micro_usd FROM orders WHERE address = ?1").bind(u.address).first<any>();
    expect(row.max_loss_micro_usd).toBe(15 * USD);
  });

  it("T-PD-30: an order whose real fill would lose more than the plan limit is cancelled before opening (PLAN_LOSS_EXCEEDED)", async () => {
    const u = await session();
    // the limit is exactly the loss at the stop from the 100 decision close, so placement accepts it
    const limit = estimateLossAtStop("LONG", 100 * USD, 10, P, 99 * USD, { feeBpsPerSide: 10, halfSpreadBps: 5, slippageBpsPerSide: 10 });
    expect(await code(u.auth, { notional_micro_usd: 100 * USD, leverage: 10, sl_price: 99 * USD, tp_price: 102 * USD, max_loss_micro_usd: limit - 1 })).toBe("PLAN_LOSS_EXCEEDED");
    expect(await code(u.auth, { notional_micro_usd: 100 * USD, leverage: 10, sl_price: 99 * USD, tp_price: 102 * USD, max_loss_micro_usd: limit })).toBe(201);
    await bar(H + 2 * HOUR, 100_300_000, 100_400_000, 100_200_000, 100_300_000); // opens higher: the stop is further from the real fill
    clock.t = H + 2 * HOUR + 60;
    const p = await portfolio(u.auth);
    expect(p.orders[0]).toMatchObject({ status: "CANCELLED", cancel_reason: "PLAN_LOSS_EXCEEDED", max_loss_micro_usd: limit });
    expect(p.cash_micro_usd).toBe(p.starting_cash_micro_usd);
  });

  it("T-PD-30: a 1x short reports and uses a liquidation price of twice its entry; a 1x long has none", async () => {
    const u = await session();
    expect(await code(u.auth, { direction: "SHORT", sl_price: 200 * USD, tp_price: 90 * USD })).toBe("STOP_BEYOND_LIQUIDATION");
    expect((await place(u.auth, { direction: "SHORT", sl_price: 150 * USD, tp_price: 90 * USD })).status).toBe(201);
    await bar(H + 2 * HOUR, P, 100_300_000, 99_900_000, 100_100_000);
    clock.t = H + 2 * HOUR + 60;
    const liq = Math.floor(sellFill(P) * 2);
    expect((await portfolio(u.auth)).orders[0]).toMatchObject({ leverage: 1, liquidation_price: liq });
    await bar(H + 3 * HOUR, 250 * USD, 251 * USD, 249 * USD, 250 * USD);
    clock.t = H + 3 * HOUR + 60;
    const o = (await portfolio(u.auth)).orders[0];
    expect([o.exit_reason, o.exit_price]).toEqual(["LIQUIDATED", liq]);
    expect(-o.pnl_micro_usd).toBeLessThanOrEqual(MARGIN);
  });

  it("T-PD-30 (Codex): journey_stats covers every order of the journey: a $200 loss then 100 $1 wins is −$100", async () => {
    const u = await session();
    expect((await place(u.auth, {})).status).toBe(201); // creates the account row
    const acc = await env.DB.prepare("SELECT epoch FROM paper_accounts WHERE address = ?1").bind(u.address).first<{ epoch: number }>();
    const ins = (i: number, pnl: number, ts: number) => env.DB.prepare(`INSERT INTO orders (id, address, idempotency_key, status, market_id, direction, notional_micro_usd,
        sl_price, tp_price, horizon_bars, created_ts, fees_micro_usd, pnl_micro_usd, epoch) VALUES (?1, ?2, ?3, 'CLOSED', ?4, 'LONG', 1000000, 1, 2, 24, ?5, 0, ?6, ?7)`)
      .bind(`ord_s${i}`, u.address, `s-${i}`, MKT, ts, pnl, acc!.epoch);
    await env.DB.batch([ins(0, -200 * USD, H - 300 * HOUR), ...Array.from({ length: 100 }, (_, i) => ins(i + 1, USD, H - 200 * HOUR + i))]);
    // and a closed order from an earlier journey, which must not count
    await env.DB.prepare(`INSERT INTO orders (id, address, idempotency_key, status, market_id, direction, notional_micro_usd, sl_price, tp_price, horizon_bars,
        created_ts, fees_micro_usd, pnl_micro_usd, epoch) VALUES ('ord_old', ?1, 'old', 'CLOSED', ?2, 'LONG', 1, 1, 2, 24, 1, 0, -999000000, ?3)`).bind(u.address, MKT, acc!.epoch - 1).run();
    const p = await portfolio(u.auth);
    expect(p.orders.length).toBeLessThanOrEqual(100); // the list is a page
    expect(p.journey_stats).toMatchObject({ wins: 100, losses: 1, wins_micro_usd: 100 * USD, losses_micro_usd: 200 * USD, largest_loss_micro_usd: 200 * USD });
    expect(p.journey_stats.wins_micro_usd - p.journey_stats.losses_micro_usd).toBe(-100 * USD);
    expect(p.journey_stats.realized_pnl_micro_usd).toBe(p.realized_pnl_micro_usd); // the ledger's exact figure
    expect(p.journey_stats.fees_micro_usd).toBe(p.fees_paid_micro_usd);
  });

  it("A9: the stored row keeps leverage and liquidation; rows written before T-PD-27 read as 1x", async () => {
    const u = await session();
    expect((await place(u.auth, { leverage: 3, sl_price: 95 * USD })).status).toBe(201);
    await bar(H + 2 * HOUR, P, 100_300_000, 99_900_000, 100_100_000);
    clock.t = H + 2 * HOUR + 60;
    await portfolio(u.auth);
    const row = await env.DB.prepare("SELECT leverage, liquidation_price FROM orders WHERE address = ?1").bind(u.address).first<any>();
    expect(row).toEqual({ leverage: 3, liquidation_price: Math.ceil(buyFill(P) * 2 / 3) });
    const cols = await env.DB.prepare("SELECT name, dflt_value FROM pragma_table_info('orders') WHERE name IN ('leverage', 'liquidation_price') ORDER BY name").all();
    expect(cols.results).toEqual([{ name: "leverage", dflt_value: "1" }, { name: "liquidation_price", dflt_value: null }]);
  });
});
