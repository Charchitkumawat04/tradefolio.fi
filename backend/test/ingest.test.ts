import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { ingestMarket, runIngest } from "../src/lib/ingest.ts";
import { getMarket } from "../src/lib/markets.ts";
import { call, clock, H, HOUR, indexBody, ingestDeps, jsonResponse, mockFetch, poolBody, resetDb } from "./helpers.ts";

const IDX = getMarket("SOL-USD-1H")!;
const POOL = getMarket("SOL-USDC-ORCA-1H")!;
const fullEnv = () => env as unknown as Parameters<typeof ingestMarket>[0];

const rows = (id: string) =>
  env.DB.prepare("SELECT open_ts, close_ts, is_flat, first_seen_ts FROM candles WHERE market_id = ?1 ORDER BY open_ts").bind(id).all<any>().then((r) => r.results);

beforeEach(async () => {
  await resetDb();
  clock.t = H + 600;
});

describe("ingest: forming bar", () => {
  it("index: drops a bar stamped after now, keeps the completed one", async () => {
    const f = mockFetch(() => jsonResponse(indexBody([H - 2 * HOUR, H - HOUR, H, H + HOUR])));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("ok");
    expect(r.droppedForming).toBe(1);
    const stored = await rows(IDX.id);
    expect(stored.map((x) => x.close_ts)).toEqual([H - 2 * HOUR, H - HOUR, H]);
    expect(stored.map((x) => x.open_ts)).toEqual([H - 3 * HOUR, H - 2 * HOUR, H - HOUR]); // stamp is close; open = close - 1h
  });

  it("pool: drops the bar whose close is in the future (stamp = open)", async () => {
    const f = mockFetch(() => jsonResponse(poolBody([H, H - HOUR, H - 2 * HOUR])));
    const r = await ingestMarket(fullEnv(), POOL, ingestDeps(f.fn));
    expect(r.droppedForming).toBe(1);
    const stored = await rows(POOL.id);
    expect(stored.map((x) => x.open_ts)).toEqual([H - 2 * HOUR, H - HOUR]);
    expect(stored.map((x) => x.close_ts)).toEqual([H - HOUR, H]);
  });

  it("pool: settle margin 120 s, a bar closed 60 s ago is not stored yet", async () => {
    clock.t = H + 60;
    const f = mockFetch(() => jsonResponse(poolBody([H - HOUR, H - 2 * HOUR])));
    const r = await ingestMarket(fullEnv(), POOL, ingestDeps(f.fn));
    expect(r.droppedForming).toBe(1);
    expect((await rows(POOL.id)).map((x) => x.open_ts)).toEqual([H - 2 * HOUR]);
    clock.t = H + 120; // exactly at the margin: stored
    await ingestMarket(fullEnv(), POOL, ingestDeps(f.fn));
    expect((await rows(POOL.id)).map((x) => x.open_ts)).toEqual([H - 2 * HOUR, H - HOUR]);
  });
});

describe("ingest: idempotence, order, gaps", () => {
  it("a duplicate upsert leaves one row and keeps first_seen_ts", async () => {
    const f = mockFetch(() => jsonResponse(indexBody([H - HOUR, H])));
    await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    const first = await rows(IDX.id);
    clock.t += 300;
    const r2 = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r2.inserted).toBe(0);
    expect(r2.unchanged).toBe(2);
    const second = await rows(IDX.id);
    expect(second).toHaveLength(2);
    expect(second).toEqual(first);
  });

  it("repeated stamps inside one response collapse to one row", async () => {
    const body = indexBody([H, H]);
    const f = mockFetch(() => jsonResponse(body));
    await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(await rows(IDX.id)).toHaveLength(1);
  });

  it("out-of-order input ends sorted", async () => {
    const f = mockFetch(() => jsonResponse(indexBody([H, H - 3 * HOUR, H - 2 * HOUR, H - HOUR])));
    await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    const stored = (await rows(IDX.id)).map((x) => x.open_ts);
    expect(stored).toEqual([...stored].sort((a, b) => a - b));
    const { json } = await call(`/v1/markets/${IDX.id}/candles`);
    const opens = json.candles.map((x: any) => x.open_ts);
    expect(opens).toEqual([...opens].sort((a: number, b: number) => a - b));
    expect(opens).toHaveLength(4);
  });

  it("a gap is reported, not filled", async () => {
    const f = mockFetch(() => jsonResponse(indexBody([H - 4 * HOUR, H - 3 * HOUR, H - HOUR])));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.gapsInWindow).toBe(1);
    expect(await rows(IDX.id)).toHaveLength(3); // nothing synthesized for H-2h
    const { json } = await call("/v1/markets");
    const m = json.markets.find((x: any) => x.id === IDX.id);
    expect(m.coverage.bars).toBe(3);
    expect(m.coverage.missing_bars).toBe(1);
  });

  it("flat bars are stored with is_flat = 1", async () => {
    const flat = [[(H) * 1000, 50, 50, 50, 50]];
    const f = mockFetch(() => jsonResponse(flat));
    await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect((await rows(IDX.id))[0].is_flat).toBe(1);
    const { json } = await call("/v1/markets");
    expect(json.markets[0].coverage.flat_bars).toBe(1);
  });

  it("stores integer micro-USD and per-bar pool volume; index volume is NULL", async () => {
    await ingestMarket(fullEnv(), POOL, ingestDeps(mockFetch(() => jsonResponse(poolBody([H - HOUR], 61.234567))).fn));
    await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody([H], 61.234567))).fn));
    const p = await env.DB.prepare("SELECT o, v FROM candles WHERE market_id = ?1").bind(POOL.id).first<any>();
    const i = await env.DB.prepare("SELECT o, v FROM candles WHERE market_id = ?1").bind(IDX.id).first<any>();
    expect(p.o).toBe(61_234_567);
    expect(p.v).toBe(1_000_000_000);
    expect(i.o).toBe(61_234_567);
    expect(i.v).toBeNull();
  });
});

describe("ingest: closed bars are not rewritten", () => {
  it("a disagreeing refetch keeps the stored row and appends to candle_revisions; health reports the count", async () => {
    const f1 = mockFetch(() => jsonResponse(indexBody([H], 100)));
    await ingestMarket(fullEnv(), IDX, ingestDeps(f1.fn));
    clock.t += 60;
    const f2 = mockFetch(() => jsonResponse(indexBody([H], 105)));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f2.fn));
    expect(r.revisions).toBe(1);
    expect(r.inserted).toBe(0);
    const kept = await env.DB.prepare("SELECT o, c FROM candles WHERE market_id = ?1").bind(IDX.id).first<any>();
    expect(kept.o).toBe(100_000_000);
    const rev = await env.DB.prepare("SELECT old_o, new_o, seen_ts FROM candle_revisions").first<any>();
    expect(rev).toMatchObject({ old_o: 100_000_000, new_o: 105_000_000, seen_ts: H + 660 });
    const { json } = await call("/health");
    expect(json.candle_revisions).toBe(1);
  });
});

describe("ingest: provider failure", () => {
  it("a 500 leaves existing data untouched and marks health degraded", async () => {
    await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody([H - HOUR, H]))).fn));
    const before = await rows(IDX.id);
    clock.t += 30;
    const bad = mockFetch(() => new Response("boom", { status: 500 }));
    const deps = ingestDeps(bad.fn);
    const r = await ingestMarket(fullEnv(), IDX, deps);
    expect(r.status).toBe("error");
    expect(r.attempts).toBe(3); // bounded retry
    expect(bad.calls).toHaveLength(3);
    expect(deps.sleeps).toEqual([500, 1000]);
    expect(await rows(IDX.id)).toEqual(before);
    const { json } = await call("/health");
    expect(json.status).toBe("degraded");
    expect(json.ingest[IDX.id].status).toBe("error");
  });

  it("recovers from one 429 with backoff", async () => {
    let n = 0;
    const f = mockFetch(() => (n++ === 0 ? new Response("slow down", { status: 429, headers: { "retry-after": "2" } }) : jsonResponse(indexBody([H]))));
    const deps = ingestDeps(f.fn);
    const r = await ingestMarket(fullEnv(), IDX, deps);
    expect(r.status).toBe("ok");
    expect(r.attempts).toBe(2);
    expect(deps.sleeps).toEqual([2000]);
  });

  it("a 4xx other than 429 is not retried", async () => {
    const f = mockFetch(() => new Response("{}", { status: 401 }));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("error");
    expect(f.calls).toHaveLength(1);
  });

  it("malformed provider data is rejected whole, nothing is stored", async () => {
    const f = mockFetch(() => jsonResponse([[H * 1000, 10, 5, 20, 12]])); // high < open
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("error");
    expect(r.error).toContain("malformed");
    expect(await rows(IDX.id)).toHaveLength(0);
  });

  it("a network error is retried and then recorded", async () => {
    const f = mockFetch(() => { throw new TypeError("network"); });
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("error");
    expect(r.attempts).toBe(3);
  });
});

describe("ingest: secret handling and budget", () => {
  it("sends the key only in the x-cg-pro-api-key header, never in a URL, and never records it", async () => {
    const f = mockFetch(() => new Response("key=test-key-not-real rejected", { status: 400 }));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(f.calls[0]!.url).not.toContain("test-key-not-real");
    expect((f.calls[0]!.init.headers as Record<string, string>)["x-cg-pro-api-key"]).toBe("test-key-not-real");
    expect(JSON.stringify(r)).not.toContain("test-key-not-real");
    const run = await env.DB.prepare("SELECT * FROM ingest_runs").first<any>();
    expect(JSON.stringify(run)).not.toContain("test-key-not-real");
  });

  it("one scheduled run makes 4 provider calls and bounded D1 statements (budget: 50 subrequests)", async () => {
    const f = mockFetch((url) => jsonResponse(url.includes("/onchain/") ? poolBody([H - HOUR, H - 2 * HOUR]) : indexBody([H - HOUR, H])));
    const results = await runIngest(fullEnv(), ingestDeps(f.fn));
    expect(f.calls).toHaveLength(4);
    expect(results.every((r) => r.status === "ok")).toBe(true);
    const d1 = results.reduce((s, r) => s + r.d1Statements, 0);
    console.log(`BUDGET provider_calls=${f.calls.length} d1_statements=${d1}`);
    expect(f.calls.length + d1).toBeLessThan(50);
  });

  it("CPU-side work (parse, normalise, plan) over a 6-bar response", async () => {
    const f = mockFetch(() => jsonResponse(indexBody([H - 5 * HOUR, H - 4 * HOUR, H - 3 * HOUR, H - 2 * HOUR, H - HOUR, H])));
    const t0 = performance.now();
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    const ms = performance.now() - t0;
    console.log(`INGEST wall (mock provider, local D1, includes D1 I/O) = ${ms.toFixed(1)} ms for ${r.fetched} bars`);
    expect(r.inserted).toBe(6);
  });
});

describe("BTC and ETH index markets", () => {
  it("ingest with the same conventions, each from its own coin endpoint; the cron covers all four markets", async () => {
    const f = mockFetch((url) => jsonResponse(url.includes("/onchain/") ? poolBody([H - HOUR]) : indexBody([H - HOUR, H, H + HOUR])));
    const results = await runIngest(fullEnv(), ingestDeps(f.fn));
    expect(results.map((r) => r.marketId)).toEqual(["SOL-USD-1H", "SOL-USDC-ORCA-1H", "BTC-USD-1H", "ETH-USD-1H"]);
    expect(f.calls.map((c) => c.url.match(/coins\/(\w+)\/ohlc/)?.[1]).filter(Boolean)).toEqual(["solana", "bitcoin", "ethereum"]);
    for (const id of ["BTC-USD-1H", "ETH-USD-1H"]) {
      const stored = await rows(id);
      expect(stored.map((x) => x.close_ts)).toEqual([H - HOUR, H]); // forming (future-stamped) bar dropped, stamp is close
    }
  });
});
