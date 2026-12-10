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

describe("B05: candle quality", () => {
  it("public candles exclude flat rows; freshness and coverage use the latest usable bar", async () => {
    const f = mockFetch(() => jsonResponse([
      [(H - 2 * HOUR) * 1000, 100, 102, 99, 101],
      [(H - HOUR) * 1000, 101, 103, 100, 102],
      [H * 1000, 50, 50, 50, 50], // newest bar is flat
    ]));
    await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    clock.t = H + 3 * HOUR; // the flat bar closed at H; usable bar closed at H - HOUR: 4 h old, stale
    const c = await call(`/v1/markets/${IDX.id}/candles`);
    expect(c.json.candles.map((x: any) => x.close_ts)).toEqual([H - 2 * HOUR, H - HOUR]);
    expect(c.json.data_cutoff_ts).toBe(H - HOUR);
    const m = (await call("/v1/markets")).json.markets.find((x: any) => x.id === IDX.id);
    expect(m.freshness.last_bar_close_ts).toBe(H - HOUR);
    expect(m.freshness.stale).toBe(true);
    expect(m.coverage.bars).toBe(2);
    expect(m.coverage.flat_bars).toBe(1);
  });

  it("validates unrounded OHLC: a sub-micro violation that rounding would repair is rejected", async () => {
    // low 1.0000004 > open 1.0000001 only before rounding
    const f = mockFetch(() => jsonResponse([[H * 1000, 1.0000001, 1.5, 1.0000004, 1.2]]));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("error");
    expect(r.error).toContain("ohlc violation");
    expect(await rows(IDX.id)).toHaveLength(0);
  });

  it("rejects values outside the safe integer range", async () => {
    const f = mockFetch(() => jsonResponse([[H * 1000, 1e12, 1e12, 1e12 - 1, 1e12]]));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("error");
    expect(r.error).toContain("safe integer");
  });

  it("zero-volume pool placeholder bars are not stored", async () => {
    const body = poolBody([H - 2 * HOUR, H - HOUR]);
    (body.data.attributes.ohlcv_list[1] as number[])[5] = 0;
    const r = await ingestMarket(fullEnv(), POOL, ingestDeps(mockFetch(() => jsonResponse(body)).fn));
    expect(r.status).toBe("ok");
    expect((await rows(POOL.id)).map((x) => x.open_ts)).toEqual([H - 2 * HOUR]);
  });
});

describe("B07: upstream bounds", () => {
  it("an oversized body is rejected before parsing (declared and streamed)", async () => {
    const big = "[" + "0,".repeat(200_000) + "0]";
    const r1 = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => new Response(big, { headers: { "content-length": String(big.length) } })).fn));
    expect(r1.status).toBe("error");
    expect(r1.error).toContain("too large");
    const r2 = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => new Response(big)).fn));
    expect(r2.status).toBe("error");
    expect(r2.error).toContain("too large");
  });

  it("too many rows is an error and writes nothing", async () => {
    const stamps = Array.from({ length: 40 }, (_, i) => H - i * HOUR);
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody(stamps))).fn));
    expect(r.status).toBe("error");
    expect(r.error).toContain("too many rows");
    expect(await rows(IDX.id)).toHaveLength(0);
  });

  it("rows older than the requested window are ignored", async () => {
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody([H - 10 * HOUR, H - HOUR, H]))).fn));
    expect(r.status).toBe("ok");
    expect((await rows(IDX.id)).map((x) => x.close_ts)).toEqual([H - HOUR, H]);
  });
});

describe("B10: key destination", () => {
  it("refuses to attach the key to any origin but https://pro-api.coingecko.com, with no network call", async () => {
    for (const base of ["http://pro-api.coingecko.com/api/v3", "https://evil.example/api/v3", "https://pro-api.coingecko.com.evil.example/x", "not a url"]) {
      const f = mockFetch(() => jsonResponse(indexBody([H])));
      const r = await ingestMarket({ ...fullEnv(), COINGECKO_BASE_URL: base }, IDX, ingestDeps(f.fn));
      expect(r.status).toBe("error");
      expect(f.calls).toHaveLength(0);
      expect(r.error).toContain("non-canonical origin");
    }
  });

  it("a redirect response is not followed", async () => {
    const f = mockFetch(() => new Response(null, { status: 302, headers: { location: "https://evil.example/" } }));
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(f.fn));
    expect(r.status).toBe("error");
    expect(f.calls).toHaveLength(1);
    expect((f.calls[0]!.init as RequestInit).redirect).toBe("manual");
  });
});

describe("B07 remainder: endpoint-specific bounds before parsing", () => {
  it("a pool answer with more than the 6 requested rows is rejected on the raw count, even if extras are zero-volume", async () => {
    const stamps = Array.from({ length: 8 }, (_, i) => H - (i + 1) * HOUR);
    const body = poolBody(stamps);
    for (const row of body.data.attributes.ohlcv_list.slice(6)) (row as number[])[5] = 0; // would be discarded after parsing
    const r = await ingestMarket(fullEnv(), POOL, ingestDeps(mockFetch(() => jsonResponse(body)).fn));
    expect(r.status).toBe("error");
    expect(r.error).toContain("too many rows");
    expect(await rows(POOL.id)).toHaveLength(0);
  });

  it("pool rows older than the six requested bars are ignored; index uses its own window", async () => {
    // now = H + 600: the six latest bars open at H-5h .. H
    const r = await ingestMarket(fullEnv(), POOL, ingestDeps(mockFetch(() => jsonResponse(poolBody([H - 7 * HOUR, H - 6 * HOUR, H - 5 * HOUR, H - HOUR]))).fn));
    expect(r.status).toBe("ok");
    expect((await rows(POOL.id)).map((x) => x.open_ts)).toEqual([H - 5 * HOUR, H - HOUR]);
  });

  it("an index answer with more than 8 rows is rejected before any row is parsed (malformed rows do not matter)", async () => {
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(Array.from({ length: 9 }, () => "garbage"))).fn));
    expect(r.status).toBe("error");
    expect(r.error).toContain("too many rows");
  });
});

describe("B08: replay does not append", () => {
  it("an identical disagreement seen again is recorded once; a different one is a new revision", async () => {
    await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody([H], 100))).fn));
    for (let i = 0; i < 3; i++) {
      clock.t += 60;
      const r = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody([H], 105))).fn));
      expect(r.revisions).toBe(i === 0 ? 1 : 0);
    }
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM candle_revisions").first<any>()).n).toBe(1);
    clock.t += 60;
    const r = await ingestMarket(fullEnv(), IDX, ingestDeps(mockFetch(() => jsonResponse(indexBody([H], 110))).fn));
    expect(r.revisions).toBe(1);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM candle_revisions").first<any>()).n).toBe(2);
  });

  it("run logs are keyed by scheduled time: a retried event updates its row", async () => {
    const f = mockFetch(() => jsonResponse(indexBody([H])));
    const bad = mockFetch(() => new Response("x", { status: 500 }));
    await ingestMarket(fullEnv(), IDX, { ...ingestDeps(bad.fn), scheduledTs: H + 300 });
    await ingestMarket(fullEnv(), IDX, { ...ingestDeps(f.fn), scheduledTs: H + 300 });
    const runs = await env.DB.prepare("SELECT status, scheduled_ts FROM ingest_runs WHERE market_id = ?1").bind(IDX.id).all<any>();
    expect(runs.results).toEqual([{ status: "ok", scheduled_ts: H + 300 }]);
    await ingestMarket(fullEnv(), IDX, { ...ingestDeps(f.fn), scheduledTs: H + 3900 });
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM ingest_runs WHERE market_id = ?1").bind(IDX.id).first<any>()).n).toBe(2);
  });
});
