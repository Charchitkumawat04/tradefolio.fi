import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { call } from "./helpers.ts";

const ins = () =>
  env.DB.prepare("INSERT INTO signals (id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy, sl_price, tp_price, horizon_bars, status, record_hash) VALUES ('s1',1,1,'v0','d','1','SOL-USD-1H','LONG','NEXT_OPEN',1,2,24,'PUBLISHED','h')")
    .run();

describe("signals log", () => {
  it("GET is empty-ok, then lists records with no user data", async () => {
    expect((await call("/v1/signals")).json).toEqual({ signals: [] });
    await ins();
    const r = (await call("/v1/signals")).json.signals[0];
    expect(r).toMatchObject({ id: "s1", direction: "LONG", commitment: null });
    expect(Object.keys(r)).not.toContain("address");
    expect((await call("/v1/signals?limit=201")).status).toBe(400);
  });

  it("is append-only: published fields cannot change, rows cannot be deleted, resolution is written once", async () => {
    await expect(env.DB.prepare("UPDATE signals SET sl_price = 9 WHERE id='s1'").run()).rejects.toThrow();
    await expect(env.DB.prepare("UPDATE signals SET record_hash = 'x' WHERE id='s1'").run()).rejects.toThrow();
    await expect(env.DB.prepare("DELETE FROM signals WHERE id='s1'").run()).rejects.toThrow();
    await env.DB.prepare("UPDATE signals SET status='RESOLVED', resolution='TP', net_r=1.5 WHERE id='s1'").run();
    await expect(env.DB.prepare("UPDATE signals SET resolution='SL', net_r=-1 WHERE id='s1'").run()).rejects.toThrow();
    expect((await env.DB.prepare("SELECT resolution, net_r FROM signals").first<any>())).toEqual({ resolution: "TP", net_r: 1.5 });
  });
});
