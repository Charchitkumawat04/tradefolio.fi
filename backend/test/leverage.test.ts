// T-PD-27 part A: paper long and short with leverage 1 to 125 through the API (virtual money only).
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { assertContract, b64, call, clock, grandfather, H, HOUR, newWallet, post, resetDb } from "./helpers.ts";
import { lossAtStopMicroUsd } from "../src/signals/engine.ts";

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
    expect(plain.json).toMatchObject({ direction: "LONG", side: "long", leverage: 1, notional_micro_usd: MARGIN, position_notional_micro_usd: MARGIN,
      liquidation_price: null, loss_at_stop_micro_usd: null });
  });

  it("A1: `side` alone sets the direction; leverage 125 is accepted", async () => {
    const u = await session();
    const r = await place(u.auth, { direction: undefined, side: "short", leverage: 125, sl_price: 100_500_000, tp_price: 99 * USD });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ direction: "SHORT", side: "short", leverage: 125, position_notional_micro_usd: MARGIN * 125 });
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
    expect(open.loss_at_stop_micro_usd).toBe(lossAtStopMicroUsd(MARGIN, 5, entry, 99 * USD, 10));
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
    expect(o.exit_price).toBe(buyFill(liq)); // closed at the liquidation price (plus the usual fill cost), not at the 130 open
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
