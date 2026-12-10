import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { type Bar, resolve } from "../src/lib/challenge.ts";
import { assertContract, b64, call, clock, H, HOUR, newWallet, post, resetDb } from "./helpers.ts";

const enc = new TextEncoder();

beforeEach(async () => { await resetDb(); clock.t = H; });

async function seedCandles() {
  for (const [id, vol] of [["SOL-USD-1H", null], ["SOL-USDC-ORCA-1H", 123_456_789], ["BTC-USD-1H", null], ["ETH-USD-1H", null]] as const) {
    for (let i = 5; i >= 1; i--) {
      await env.DB.prepare("INSERT INTO candles (market_id, open_ts, close_ts, o,h,l,c,v,is_flat,first_seen_ts) VALUES (?1,?2,?3,100,120,90,110,?4,0,?2)")
        .bind(id, H - i * HOUR - HOUR, H - i * HOUR, vol).run();
    }
  }
}

async function seedChallenge() {
  const cutoff = Date.UTC(2022, 5, 1) / 1000;
  const mk = (n: number, start: number): Bar[] => Array.from({ length: n }, (_, i) => {
    const close = start + (i + 1) * HOUR;
    return [close - HOUR, close, 100_000_000 + i, 101_000_000 + i, 99_000_000 + i, 100_500_000 + i * 1000] as Bar;
  });
  const visible = mk(72, cutoff - 72 * HOUR);
  const future = mk(24, cutoff);
  const r = resolve(visible, future);
  await env.DB.prepare("INSERT INTO challenges (id, position, market_id, cutoff_ts, horizon_bars, visible_json, future_json, actual, change_pct, explanation_json, seed_label) VALUES ('ch_contract',0,'SOL-USD-1H',?1,24,?2,?3,?4,?5,?6,'t')")
    .bind(cutoff, JSON.stringify(visible), JSON.stringify(future), r.actual, r.changePct, JSON.stringify(r.explanation)).run();
}

describe("validator is not vacuous", () => {
  it("rejects bodies that break the contract", () => {
    expect(() => assertContract("/health", "get", 200, { status: "ok" })).toThrow();
    expect(() => assertContract("/health", "get", 200, { status: "fine", version: "1", time: 1, data: { last_bar_close_ts: 1, age_seconds: 1, stale: false } })).toThrow();
    expect(() => assertContract("/v1/signals", "get", 200, { signals: [{ id: "x" }] })).toThrow();
  });
});

describe("every implemented response validates against contracts/openapi.yaml", () => {
  it("system, market and audit endpoints", async () => {
    await seedCandles();
    let r = await call("/health");
    assertContract("/health", "get", 200, r.json);
    r = await call("/v1/markets");
    assertContract("/v1/markets", "get", 200, r.json);
    for (const id of ["SOL-USD-1H", "SOL-USDC-ORCA-1H", "BTC-USD-1H", "ETH-USD-1H"]) {
      r = await call(`/v1/markets/${id}/candles?limit=3`);
      assertContract("/v1/markets/{marketId}/candles", "get", 200, r.json);
    }
    r = await call("/v1/markets/NOPE/candles");
    assertContract("/v1/markets/{marketId}/candles", "get", 404, r.json);
    await env.DB.prepare("INSERT INTO signals (id, published_ts, observed_ts, strategy_version, config_digest, data_cutoff_ts, market_id, direction, entry_policy, sl_price, tp_price, horizon_bars, status, record_hash, commitment_cluster, commitment_tx) VALUES ('c1',1,1,'v0','d',1,'SOL-USD-1H','SHORT','NEXT_OPEN',2,1,24,'PUBLISHED','h','devnet','sig')").run();
    r = await call("/v1/signals");
    expect(r.json.signals[0].commitment).toEqual({ cluster: "devnet", tx_signature: "sig" });
    assertContract("/v1/signals", "get", 200, r.json);
  });

  it("auth endpoints, including error shapes", async () => {
    const w = await newWallet();
    let r = await post("/v1/auth/challenge", { address: "bad" });
    assertContract("/v1/auth/challenge", "post", 400, r.json);
    r = await post("/v1/auth/challenge", { address: w.address });
    assertContract("/v1/auth/challenge", "post", 200, r.json);
    const ch = r.json;
    const bytes = enc.encode(ch.message);
    const body = { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) };
    const bad = await post("/v1/auth/verify", { ...body, signature: b64(new Uint8Array(64)) });
    assertContract("/v1/auth/verify", "post", 401, bad.json);
    const ok = await post("/v1/auth/verify", body);
    assertContract("/v1/auth/verify", "post", 200, ok.json);
    const replay = await post("/v1/auth/verify", body);
    assertContract("/v1/auth/verify", "post", 401, replay.json);
    for (let i = 0; i < 21; i++) r = await post("/v1/auth/challenge", { address: w.address });
    assertContract("/v1/auth/challenge", "post", 429, r.json);
    const del = await call("/v1/auth/session", { method: "DELETE", headers: { authorization: `Bearer ${ok.json.token}` } });
    expect(del.status).toBe(204);
    expect(del.text).toBe("");
  });

  it("challenge endpoints", async () => {
    await seedChallenge();
    const next = await call("/v1/challenges/next");
    assertContract("/v1/challenges/next", "get", 200, next.json);
    const rev = await post("/v1/challenges/ch_contract/reveal", { choice: "UP", attempt_id: "attempt-contract" });
    assertContract("/v1/challenges/{challengeId}/reveal", "post", 200, rev.json);
    const nf = await post("/v1/challenges/zzz/reveal", { choice: "UP", attempt_id: "attempt-contract2" });
    assertContract("/v1/challenges/{challengeId}/reveal", "post", 404, nf.json);
    const none = await call("/v1/challenges/next?exclude=ch_contract");
    assertContract("/v1/challenges/next", "get", 404, none.json);
  });
});
