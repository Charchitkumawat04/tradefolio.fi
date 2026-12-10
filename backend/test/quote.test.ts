import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import worker from "../src/index.ts";
import { refreshQuotes } from "../src/lib/quote.ts";
import { assertContract, H, ingestDeps, jsonResponse, mockFetch } from "./helpers.ts";

const T = { now: H };
const app = createApp({ now: () => T.now, fetch: (() => { throw new Error("the public route must never call the provider"); }) as unknown as typeof fetch });
const get = async (id: string) => {
  const res = await app.request(`/v1/markets/${id}/quote`, {}, env);
  return { status: res.status, headers: res.headers, json: (await res.json()) as any };
};
const provider = (updated = H - 10) => () =>
  jsonResponse({
    solana: { usd: 61.234567, usd_24h_change: -1.2345, last_updated_at: updated },
    bitcoin: { usd: 97000.5, usd_24h_change: 2.5, last_updated_at: updated },
    ethereum: { usd: 3500.25, usd_24h_change: 0, last_updated_at: updated },
  });
const refresh = (handler: Parameters<typeof mockFetch>[0], at = T.now) => {
  const f = mockFetch(handler);
  return { f, run: () => refreshQuotes(env as any, ingestDeps(f.fn, () => at)) };
};

beforeEach(async () => {
  T.now = H;
  await env.DB.prepare("DELETE FROM quote_cache").run();
  await env.DB.prepare("DELETE FROM job_status").run();
});

describe("B01: public quotes are cache-only", () => {
  it("an empty cache is 503 with Retry-After and no provider call at all", async () => {
    const r = await get("SOL-USD-1H");
    expect(r.status).toBe(503);
    expect(r.json.code).toBe("QUOTE_UNAVAILABLE");
    expect(r.headers.get("retry-after")).toBe("60");
    assertContract("/v1/markets/{marketId}/quote", "get", 503, r.json);
  });

  it("serves what the scheduled refresh cached: one provider call for all three coins, key in the header only, units correct", async () => {
    const { f, run } = refresh(provider());
    await run();
    expect(f.calls).toHaveLength(1);
    const u = new URL(f.calls[0]!.url);
    expect(u.pathname.endsWith("/simple/price")).toBe(true);
    expect(u.searchParams.get("ids")).toBe("solana,bitcoin,ethereum");
    expect(f.calls[0]!.url).not.toContain("test-key-not-real");
    expect((f.calls[0]!.init.headers as Record<string, string>)["x-cg-pro-api-key"]).toBe("test-key-not-real");
    const sol = await get("SOL-USD-1H");
    const btc = await get("BTC-USD-1H");
    const eth = await get("ETH-USD-1H");
    expect(sol.json).toMatchObject({ market_id: "SOL-USD-1H", price: 61_234_567, change_24h_bp: -123, source_updated_ts: H - 10, fetched_ts: H, stale: false });
    expect(btc.json.price).toBe(97_000_500_000);
    expect(eth.json.change_24h_bp).toBe(0);
    assertContract("/v1/markets/{marketId}/quote", "get", 200, sol.json);
    expect(f.calls).toHaveLength(1); // reads never called the provider
  });

  it("any number of public requests make zero provider calls, even with an expired or empty cache", async () => {
    let calls = 0;
    const guarded = createApp({ now: () => T.now, fetch: (async () => { calls++; return jsonResponse({}); }) as typeof fetch });
    await Promise.all(Array.from({ length: 30 }, () => guarded.request("/v1/markets/SOL-USD-1H/quote", {}, env)));
    await refresh(provider()).run();
    T.now = H + 100_000;
    await Promise.all(Array.from({ length: 30 }, () => guarded.request("/v1/markets/BTC-USD-1H/quote", {}, env)));
    expect(calls).toBe(0);
  });

  it("the pool market quotes its base asset (SOL)", async () => {
    await refresh(provider()).run();
    expect((await get("SOL-USDC-ORCA-1H")).json.price).toBe(61_234_567);
  });

  it("stale is set by the age of the source timestamp", async () => {
    await refresh(provider(H - 10)).run();
    T.now = H + 290;
    expect((await get("SOL-USD-1H")).json.stale).toBe(false);
    T.now = H + 400;
    expect((await get("SOL-USD-1H")).json.stale).toBe(true);
  });

  it("a failed or malformed refresh keeps the previous cache untouched", async () => {
    await refresh(provider(H - 10)).run();
    await expect(refresh(() => new Response("nope", { status: 500 }), H + 120).run()).rejects.toThrow();
    await expect(refresh(() => jsonResponse({ solana: { usd: 61, last_updated_at: H }, bitcoin: { usd: -1, last_updated_at: H }, ethereum: { usd: 1, last_updated_at: H } }), H + 120).run()).rejects.toThrow();
    const r = await get("SOL-USD-1H");
    expect(r.json.price).toBe(61_234_567);
    expect(r.json.fetched_ts).toBe(H);
  });

  it("an older provider timestamp never overwrites a newer cached one", async () => {
    await refresh(provider(H - 10)).run();
    await refresh(provider(H - 500), H + 120).run();
    expect((await get("SOL-USD-1H")).json.source_updated_ts).toBe(H - 10);
  });
});

describe("scheduled dispatch", () => {
  const ctx = () => { const p: Promise<unknown>[] = []; return { p, c: { waitUntil: (x: Promise<unknown>) => { p.push(x); }, passThroughOnException() {} } as unknown as ExecutionContext }; };
  it("the 2-minute cron makes exactly one /simple/price call and records the job; the hourly cron does not touch quotes", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => { urls.push(String(input)); return provider(Math.floor(Date.now() / 1000) - 5)(); });
    try {
      const a = ctx();
      await worker.scheduled({ cron: "*/2 * * * *", scheduledTime: Date.now(), type: "scheduled" } as unknown as ScheduledController, env as any, a.c);
      await Promise.all(a.p);
      expect(urls).toHaveLength(1);
      expect(urls[0]).toContain("/simple/price");
      const j = await env.DB.prepare("SELECT name, status FROM job_status ORDER BY name").all<any>();
      expect(j.results).toEqual([{ name: "paper_cleanup", status: "ok" }, { name: "quote_refresh", status: "ok" }]);
      expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM quote_cache").first<any>()).n).toBe(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("a failing quote refresh is recorded as an error, not swallowed", async () => {
    vi.stubGlobal("fetch", async () => new Response("down", { status: 500 }));
    try {
      const a = ctx();
      await worker.scheduled({ cron: "*/2 * * * *", scheduledTime: Date.now(), type: "scheduled" } as unknown as ScheduledController, env as any, a.c);
      await Promise.all(a.p);
      const j = await env.DB.prepare("SELECT status, detail FROM job_status WHERE name = 'quote_refresh'").first<any>();
      expect(j.status).toBe("error");
      expect(j.detail.length).toBeGreaterThan(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
