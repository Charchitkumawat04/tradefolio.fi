import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { assertContract, H, jsonResponse, mockFetch } from "./helpers.ts";

const T = { now: H };
function setup(handler: Parameters<typeof mockFetch>[0]) {
  const f = mockFetch(handler);
  const sleeps: number[] = [];
  const app = createApp({ now: () => T.now, fetch: f.fn, sleep: async (ms) => { sleeps.push(ms); } });
  const get = async (id: string) => {
    const res = await app.request(`/v1/markets/${id}/quote`, {}, env);
    return { status: res.status, json: (await res.json()) as any };
  };
  return { f, get, sleeps };
}
const provider = (updated = H - 10) => () =>
  jsonResponse({
    solana: { usd: 61.234567, usd_24h_change: -1.2345, last_updated_at: updated },
    bitcoin: { usd: 97000.5, usd_24h_change: 2.5, last_updated_at: updated },
    ethereum: { usd: 3500.25, usd_24h_change: 0, last_updated_at: updated },
  });

beforeEach(async () => {
  T.now = H;
  await env.DB.prepare("DELETE FROM quote_cache").run();
  await env.DB.prepare("DELETE FROM candles").run();
  await env.DB.prepare("UPDATE upstream_state SET lease_until = 0, cooldown_until = 0, hour_bucket = 0, hour_count = 0").run();
});

describe("GET /v1/markets/{id}/quote", () => {
  it("one /simple/price call for all three coins, key in the header only, units and contract correct", async () => {
    const { f, get } = setup(provider());
    const r = await get("SOL-USD-1H");
    expect(r.status).toBe(200);
    expect(f.calls).toHaveLength(1);
    const u = new URL(f.calls[0]!.url);
    expect(u.pathname.endsWith("/simple/price")).toBe(true);
    expect(u.searchParams.get("ids")).toBe("solana,bitcoin,ethereum");
    expect(u.searchParams.get("vs_currencies")).toBe("usd");
    expect(u.searchParams.get("include_24hr_change")).toBe("true");
    expect(u.searchParams.get("include_last_updated_at")).toBe("true");
    expect(f.calls[0]!.url).not.toContain("test-key-not-real");
    expect((f.calls[0]!.init.headers as Record<string, string>)["x-cg-pro-api-key"]).toBe("test-key-not-real");
    expect(r.json).toMatchObject({ market_id: "SOL-USD-1H", price: 61_234_567, change_24h_bp: -123, source_updated_ts: H - 10, fetched_ts: H, stale: false });
    assertContract("/v1/markets/{marketId}/quote", "get", 200, r.json);
  });

  it("serves all three assets from one cached call for 60 s, then refreshes", async () => {
    const { f, get } = setup(provider());
    await get("SOL-USD-1H");
    const btc = await get("BTC-USD-1H");
    const eth = await get("ETH-USD-1H");
    expect(f.calls).toHaveLength(1);
    expect(btc.json.price).toBe(97_000_500_000);
    expect(btc.json.change_24h_bp).toBe(250);
    expect(eth.json.price).toBe(3_500_250_000);
    expect(eth.json.change_24h_bp).toBe(0);
    T.now = H + 59;
    await get("SOL-USD-1H");
    expect(f.calls).toHaveLength(1);
    T.now = H + 60;
    await get("SOL-USD-1H");
    expect(f.calls).toHaveLength(2);
  });

  it("the pool market quotes its base asset (SOL), not the pool", async () => {
    const { get } = setup(provider());
    expect((await get("SOL-USDC-ORCA-1H")).json.price).toBe(61_234_567);
  });

  it("stale flips when last_updated_at is older than 300 s", async () => {
    const a = setup(provider(H - 300));
    expect((await a.get("SOL-USD-1H")).json.stale).toBe(false);
    await env.DB.prepare("DELETE FROM quote_cache").run();
    const b = setup(provider(H - 301));
    const r = await b.get("SOL-USD-1H");
    expect(r.json.stale).toBe(true);
    assertContract("/v1/markets/{marketId}/quote", "get", 200, r.json);
  });

  it("provider failure with no cached value is 503 in the Error shape (bounded retry)", async () => {
    const { f, get, sleeps } = setup(() => new Response("down", { status: 500 }));
    const r = await get("SOL-USD-1H");
    expect(r.status).toBe(503);
    expect(r.json.code).toBe("QUOTE_UNAVAILABLE");
    assertContract("/v1/markets/{marketId}/quote", "get", 503, r.json);
    expect(f.calls).toHaveLength(1); // one attempt: a failure is not retried inside a public request
    expect(sleeps).toHaveLength(0);
    expect(JSON.stringify(r.json)).not.toContain("test-key-not-real");
  });

  it("provider failure with a cached value serves the cache, marked stale once the source is old", async () => {
    let ok = true;
    const { get } = setup(() => (ok ? provider(H - 10)() : new Response("down", { status: 502 })));
    await get("SOL-USD-1H");
    ok = false;
    T.now = H + 400; // cache expired and source older than 300 s
    const r = await get("SOL-USD-1H");
    expect(r.status).toBe(200);
    expect(r.status).toBe(200);
    expect(r.json.price).toBe(61_234_567);
    expect(r.json.fetched_ts).toBe(H);
    expect(r.json.stale).toBe(true);
  });

  it("a malformed provider answer does not poison the cache", async () => {
    let bad = false;
    const { get } = setup(() => (bad ? jsonResponse({ solana: { usd: -1, last_updated_at: H } }) : provider()()));
    await get("SOL-USD-1H");
    bad = true;
    T.now = H + 61;
    const r = await get("SOL-USD-1H");
    expect(r.json.price).toBe(61_234_567);
    expect(r.json.fetched_ts).toBe(H);
  });

  it("unknown market is 404; a quote is never written to candles", async () => {
    const { get } = setup(provider());
    const nf = await get("DOGE-USD-1H");
    expect(nf.status).toBe(404);
    assertContract("/v1/markets/{marketId}/quote", "get", 404, nf.json);
    await get("SOL-USD-1H");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM candles").first<{ n: number }>())!.n).toBe(0);
  });
});

describe("B01: public requests never fan out to the provider", () => {
  it("20 concurrent requests on an empty cache make at most one upstream call; the rest get a bounded 503", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { f, get } = setup(async () => { await gate; return provider()(); });
    const all = Array.from({ length: 20 }, () => get("SOL-USD-1H"));
    await new Promise((r) => setTimeout(r, 50));
    release();
    const results = await Promise.all(all);
    expect(f.calls.length).toBeLessThanOrEqual(1);
    expect(results.filter((r) => r.status === 200).length).toBeGreaterThanOrEqual(1);
    for (const r of results) expect([200, 503]).toContain(r.status);
  });

  it("concurrent requests with an expired cache serve the cached value while one refreshes", async () => {
    const a = setup(provider());
    await a.get("SOL-USD-1H");
    T.now = H + 61;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const b = setup(async () => { await gate; return provider(H + 50)(); });
    const all = Array.from({ length: 10 }, () => b.get("SOL-USD-1H"));
    await new Promise((r) => setTimeout(r, 50));
    release();
    const results = await Promise.all(all);
    expect(b.f.calls).toHaveLength(1);
    for (const r of results) expect(r.status).toBe(200);
  });

  it("after a provider failure, N requests inside the cooldown make no further call; one call after it", async () => {
    const { f, get } = setup(() => new Response("down", { status: 500 }));
    expect((await get("SOL-USD-1H")).status).toBe(503);
    for (let i = 0; i < 25; i++) {
      T.now = H + 1 + (i % 50);
      expect((await get("SOL-USD-1H")).status).toBe(503);
    }
    expect(f.calls).toHaveLength(1);
    T.now = H + 60;
    await get("SOL-USD-1H");
    expect(f.calls).toHaveLength(2);
  });

  it("hourly cap: at most 90 refreshes per clock hour, then the cache is served stale", async () => {
    const { f, get } = setup(provider(H - 10));
    const hourStart = Math.floor(H / 3600) * 3600;
    let n = 0;
    for (let t = hourStart; t < hourStart + 3600 && n < 95; t += 60, n++) {
      T.now = t;
      await get("SOL-USD-1H");
    }
    // 60 minutes at a 60 s TTL is 60 refreshes at most; force the cap by lowering the counter window with direct SQL
    expect(f.calls.length).toBeLessThanOrEqual(60);
    await env.DB.prepare("UPDATE upstream_state SET hour_bucket = ?1, hour_count = 90").bind(Math.floor((hourStart + 3599) / 3600)).run();
    await env.DB.prepare("UPDATE quote_cache SET fetched_ts = ?1").bind(hourStart).run(); // cache is long expired
    const before = f.calls.length;
    T.now = hourStart + 3599;
    const r = await get("SOL-USD-1H");
    expect(f.calls.length).toBe(before);
    expect(r.status).toBe(200);
    expect(r.json.stale).toBe(true);
  });
});

describe("R02: lease ownership and cold-cache behaviour", () => {
  it("a cold-cache contender gets 503 with Retry-After, and no extra upstream call", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { f, get } = setup(async () => { await gate; return provider()(); });
    const first = get("SOL-USD-1H");
    await new Promise((r) => setTimeout(r, 30));
    const app = createApp({ now: () => T.now, fetch: f.fn, sleep: async () => {} });
    const res = await app.request("/v1/markets/SOL-USD-1H/quote", {}, env);
    expect(res.status).toBe(503);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    release();
    expect((await first).status).toBe(200);
    expect(f.calls).toHaveLength(1);
  });

  it("after a failure the 503 carries Retry-After for the cooldown", async () => {
    const { get } = setup(() => new Response("down", { status: 500 }));
    await get("SOL-USD-1H");
    const app = createApp({ now: () => T.now, fetch: mockFetch(provider()).fn });
    const res = await app.request("/v1/markets/SOL-USD-1H/quote", {}, env);
    expect(res.status).toBe(503);
    expect(Number(res.headers.get("retry-after"))).toBe(60);
  });

  it("freshness is re-checked after acquiring: a reader that was slow to acquire does not call the provider again", async () => {
    const a = setup(provider());
    await a.get("SOL-USD-1H"); // cache filled at H
    // a stale reader decided to refresh from an old read, but the cache is fresh by the time it holds the lease
    await env.DB.prepare("UPDATE upstream_state SET lease_until = 0, cooldown_until = 0").run();
    await env.DB.prepare("UPDATE quote_cache SET fetched_ts = ?1").bind(H - 61).run();
    const b = setup(provider());
    let reads = 0;
    const db = env.DB;
    const proxy = new Proxy(db, { get(t, k, r) {
      if (k === "prepare") return (sql: string) => {
        const st = t.prepare(sql);
        if (sql.startsWith("SELECT * FROM quote_cache") && ++reads === 2) {
          // between the first read and the acquire, someone else refreshed
          return { bind: (...a: unknown[]) => ({ first: async () => { await t.prepare("UPDATE quote_cache SET fetched_ts = ?1").bind(H).run(); return st.bind(...a).first(); } }) } as any;
        }
        return st;
      };
      return Reflect.get(t, k, r);
    } });
    const app = createApp({ now: () => T.now, fetch: b.f.fn, sleep: async () => {} });
    const res = await app.request("/v1/markets/SOL-USD-1H/quote", {}, { ...env, DB: proxy } as any);
    expect(res.status).toBe(200);
    expect(b.f.calls).toHaveLength(0);
    void reads;
  });

  it("a failed release never turns a servable response into a 500", async () => {
    const a = setup(provider());
    await a.get("SOL-USD-1H");
    T.now = H + 100; // cache expired but present
    const db = env.DB;
    const proxy = new Proxy(db, { get(t, k, r) {
      if (k === "prepare") return (sql: string) => {
        if (sql.startsWith("UPDATE upstream_state SET lease_until = 0")) throw new Error("d1 down");
        return t.prepare(sql);
      };
      return Reflect.get(t, k, r);
    } });
    const b = setup(provider(H + 90));
    const app = createApp({ now: () => T.now, fetch: b.f.fn, sleep: async () => {} });
    const res = await app.request("/v1/markets/SOL-USD-1H/quote", {}, { ...env, DB: proxy } as any);
    expect(res.status).toBe(200);
  });

  it("a late finisher cannot overwrite the cache or clear a successor's lease (owner fence)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const slow = setup(async () => { await gate; return provider(H - 5)(); });
    const pending = slow.get("SOL-USD-1H");
    await new Promise((r) => setTimeout(r, 30));
    // the lease expires and a successor takes it, fills the cache with newer data
    T.now = H + 20;
    await env.DB.prepare("UPDATE upstream_state SET lease_until = 0, lease_owner = NULL").run();
    const fast = setup(provider(H + 15));
    expect((await fast.get("SOL-USD-1H")).status).toBe(200);
    await env.DB.prepare("UPDATE upstream_state SET lease_until = ?1, lease_owner = 'successor'").bind(H + 40).run();
    release();
    await pending;
    const cache = await env.DB.prepare("SELECT source_updated_ts FROM quote_cache WHERE coin_id = 'solana'").first<{ source_updated_ts: number }>();
    expect(cache!.source_updated_ts).toBe(H + 15); // the late result (H - 5) did not replace newer data
    const st = await env.DB.prepare("SELECT lease_owner, lease_until FROM upstream_state").first<any>();
    expect(st).toMatchObject({ lease_owner: "successor", lease_until: H + 40 });
  });
});
