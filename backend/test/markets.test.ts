import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { call, clock, H, HOUR, resetDb } from "./helpers.ts";

async function put(market: string, open: number) {
  await env.DB.prepare("INSERT INTO candles (market_id, open_ts, close_ts, o,h,l,c,v,is_flat,first_seen_ts) VALUES (?1,?2,?3,1,2,1,2,NULL,0,?2)")
    .bind(market, open, open + HOUR).run();
}

beforeEach(async () => { await resetDb(); clock.t = H; });

describe("markets freshness", () => {
  it("stale flips when the newest completed bar is MORE than 2 intervals old", async () => {
    await put("SOL-USD-1H", H - 3 * HOUR); // close = H - 2h  => age exactly 7200
    let m = (await call("/v1/markets")).json.markets[0];
    expect(m.freshness).toEqual({ last_bar_close_ts: H - 2 * HOUR, age_seconds: 7200, stale: false });
    clock.t = H + 1; // age 7201
    m = (await call("/v1/markets")).json.markets[0];
    expect(m.freshness.age_seconds).toBe(7201);
    expect(m.freshness.stale).toBe(true);
  });

  it("empty store is stale with age = now, health degraded", async () => {
    const { json } = await call("/v1/markets");
    expect(json.markets.map((x: any) => x.id)).toEqual(["SOL-USD-1H", "SOL-USDC-ORCA-1H", "BTC-USD-1H", "ETH-USD-1H"]);
    expect(json.markets[0].freshness.stale).toBe(true);
    expect((await call("/health")).json.status).toBe("degraded");
  });

  it("coverage and metadata come from stored rows and config", async () => {
    await put("SOL-USDC-ORCA-1H", H - 10 * HOUR);
    await put("SOL-USDC-ORCA-1H", H - 9 * HOUR);
    const m = (await call("/v1/markets")).json.markets[1];
    expect(m).toMatchObject({ price_kind: "dex_pool", venue: "orca", pool_address: "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE" });
    expect(m.coverage).toMatchObject({ first_ts: H - 10 * HOUR, last_ts: H - 8 * HOUR, bars: 2, missing_bars: 0 });
    expect(m.source).toMatchObject({ provider: "coingecko", attribution_url: "https://www.coingecko.com/en/api" });
    expect(m.source.attribution).toMatch(/CoinGecko/);
  });

  it("health is ok with fresh data and no failed ingest", async () => {
    for (const id of ["SOL-USD-1H", "SOL-USDC-ORCA-1H", "BTC-USD-1H", "ETH-USD-1H"]) await put(id, H - HOUR);
    const { json } = await call("/health");
    expect(json).toMatchObject({ status: "ok", db: "ok", candle_revisions: 0 });
    expect(JSON.stringify(json)).not.toMatch(/key|secret|token/i);
  });
});

describe("candles endpoint", () => {
  it("returns the newest N oldest-first, defaults to 120, rejects bad limits, 404s unknown market", async () => {
    for (let i = 0; i < 130; i++) await put("SOL-USD-1H", H - (131 - i) * HOUR);
    const d = (await call("/v1/markets/SOL-USD-1H/candles")).json;
    expect(d.candles).toHaveLength(120);
    expect(d.data_cutoff_ts).toBe(d.candles[119].close_ts);
    expect(d.candles[0].open_ts).toBeLessThan(d.candles[1].open_ts);
    expect((await call("/v1/markets/SOL-USD-1H/candles?limit=5")).json.candles).toHaveLength(5);
    expect((await call("/v1/markets/SOL-USD-1H/candles?limit=501")).status).toBe(400);
    expect((await call("/v1/markets/SOL-USD-1H/candles?limit=0")).status).toBe(400);
    const nf = await call("/v1/markets/NOPE/candles");
    expect(nf.status).toBe(404);
    expect(nf.json.code).toBe("MARKET_NOT_FOUND");
  });

  it("never serves a bar that closes after now", async () => {
    await put("SOL-USD-1H", H - 2 * HOUR);
    await put("SOL-USD-1H", H); // closes at H + 1h, in the future
    const d = (await call("/v1/markets/SOL-USD-1H/candles")).json;
    expect(d.candles.map((c: any) => c.open_ts)).toEqual([H - 2 * HOUR]);
  });
});
