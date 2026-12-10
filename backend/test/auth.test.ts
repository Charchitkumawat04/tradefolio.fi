import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { authenticate } from "../src/lib/auth.ts";
import { sha256Hex } from "../src/lib/encoding.ts";
import { b64, call, clock, H, newWallet, post, resetDb } from "./helpers.ts";

const enc = new TextEncoder();

async function challenge(address: string) {
  const r = await post("/v1/auth/challenge", { address });
  expect(r.status).toBe(200);
  return r.json as { nonce: string; message: string; expires_ts: number };
}
async function signIn(w: Awaited<ReturnType<typeof newWallet>>, over: Partial<{ message: string; signedWith: Uint8Array; nonce: string }> = {}) {
  const ch = await challenge(w.address);
  const bytes = enc.encode(over.message ?? ch.message);
  const sig = await w.sign(over.signedWith ?? bytes);
  return { ch, res: await post("/v1/auth/verify", { address: w.address, nonce: over.nonce ?? ch.nonce, signed_message: b64(bytes), signature: b64(sig) }) };
}

beforeEach(async () => { await resetDb(); clock.t = H; });

describe("wallet auth", () => {
  it("happy path: real ed25519 keypair, session usable, token stored only as SHA-256", async () => {
    const w = await newWallet();
    const { ch, res } = await signIn(w);
    expect(res.status).toBe(200);
    expect(res.json.address).toBe(w.address);
    expect(res.json.expires_ts).toBe(H + 86400);
    expect(ch.expires_ts).toBe(H + 300);
    const stored = await env.DB.prepare("SELECT token_hash FROM sessions").first<{ token_hash: string }>();
    expect(stored!.token_hash).toBe(await sha256Hex(res.json.token));
    expect(stored!.token_hash).not.toBe(res.json.token);
    expect(res.json.token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 256 bits
    const me = await authenticate(env, `Bearer ${res.json.token}`, clock.t);
    expect(me.address).toBe(w.address);
  });

  it("challenge message is bound to domain, URI, chain id, 128-bit nonce, issued-at and expiry", async () => {
    const w = await newWallet();
    const ch = await challenge(w.address);
    expect(ch.nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(ch.message).toContain("tradefolio.fi wants you to sign in with your Solana account:");
    expect(ch.message).toContain(w.address);
    expect(ch.message).toContain("URI: https://tradefolio.fi");
    expect(ch.message).toContain("Chain ID: mainnet");
    expect(ch.message).toContain(`Nonce: ${ch.nonce}`);
    expect(ch.message).toContain("Issued At: 2027-01-15T08:00:00Z");
    expect(ch.message).toContain("Expiration Time: 2027-01-15T08:05:00Z");
  });

  it("replayed nonce -> NONCE_USED", async () => {
    const w = await newWallet();
    const { ch, res } = await signIn(w);
    expect(res.status).toBe(200);
    const bytes = enc.encode(ch.message);
    const again = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
    expect(again.status).toBe(401);
    expect(again.json.code).toBe("NONCE_USED");
  });

  it("two concurrent verifications of one nonce: exactly one wins", async () => {
    const w = await newWallet();
    const ch = await challenge(w.address);
    const bytes = enc.encode(ch.message);
    const body = { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) };
    const [a, b] = await Promise.all([post("/v1/auth/verify", body), post("/v1/auth/verify", body)]);
    expect([a.status, b.status].sort()).toEqual([200, 401]);
    const sessions = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions").first<{ n: number }>();
    expect(sessions!.n).toBe(1);
  });

  it("expired -> NONCE_EXPIRED", async () => {
    const w = await newWallet();
    const ch = await challenge(w.address);
    clock.t = H + 300; // expiry instant
    const bytes = enc.encode(ch.message);
    const r = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
    expect(r.status).toBe(401);
    expect(r.json.code).toBe("NONCE_EXPIRED");
  });

  it("unknown nonce -> NONCE_UNKNOWN", async () => {
    const w = await newWallet();
    const r = await post("/v1/auth/verify", { address: w.address, nonce: "0".repeat(32), signed_message: b64(enc.encode("x")), signature: b64(new Uint8Array(64)) });
    expect(r.json.code).toBe("NONCE_UNKNOWN");
  });

  it("signature from another key -> SIGNATURE_INVALID, and the nonce is NOT burned", async () => {
    const w = await newWallet();
    const other = await newWallet();
    const ch = await challenge(w.address);
    const bytes = enc.encode(ch.message);
    const bad = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await other.sign(bytes)) });
    expect(bad.status).toBe(401);
    expect(bad.json.code).toBe("SIGNATURE_INVALID");
    const good = await post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
    expect(good.status).toBe(200);
  });

  it("altered message -> MESSAGE_MISMATCH even with a valid signature over the altered text", async () => {
    const w = await newWallet();
    const ch = await challenge(w.address);
    const altered = ch.message.replace("tradefolio.fi wants", "evil.example wants");
    const { res } = await signIn(w, { message: altered, nonce: undefined });
    expect(res.status).toBe(401);
    expect(res.json.code).toBe("MESSAGE_MISMATCH");
  });

  it("a nonce issued to one address cannot be redeemed by another", async () => {
    const a = await newWallet();
    const b = await newWallet();
    const ch = await challenge(a.address);
    const bytes = enc.encode(ch.message);
    const r = await post("/v1/auth/verify", { address: b.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await b.sign(bytes)) });
    expect(r.status).toBe(401);
    expect(r.json.code).toBe("NONCE_UNKNOWN");
  });

  it("DELETE session revokes; a revoked token is rejected", async () => {
    const w = await newWallet();
    const { res } = await signIn(w);
    const token = res.json.token;
    const del = await call("/v1/auth/session", { method: "DELETE", headers: { authorization: `Bearer ${token}` } });
    expect(del.status).toBe(204);
    const again = await call("/v1/auth/session", { method: "DELETE", headers: { authorization: `Bearer ${token}` } });
    expect(again.status).toBe(401);
    await expect(authenticate(env, `Bearer ${token}`, clock.t)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("session expires after 24 hours; missing or malformed bearer is 401", async () => {
    const w = await newWallet();
    const { res } = await signIn(w);
    await expect(authenticate(env, `Bearer ${res.json.token}`, H + 86399)).resolves.toBeTruthy();
    await expect(authenticate(env, `Bearer ${res.json.token}`, H + 86400)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect((await call("/v1/auth/session", { method: "DELETE" })).status).toBe(401);
    expect((await call("/v1/auth/session", { method: "DELETE", headers: { authorization: "Bearer nope" } })).status).toBe(401);
  });

  it("rate-limits challenge issuance per address (5 per 10 minutes), other addresses unaffected", async () => {
    const w = await newWallet();
    for (let i = 0; i < 5; i++) expect((await post("/v1/auth/challenge", { address: w.address })).status).toBe(200);
    const limited = await post("/v1/auth/challenge", { address: w.address });
    expect(limited.status).toBe(429);
    expect(limited.json.code).toBe("RATE_LIMITED");
    expect((await post("/v1/auth/challenge", { address: (await newWallet()).address })).status).toBe(200);
    clock.t = H + 601;
    expect((await post("/v1/auth/challenge", { address: w.address })).status).toBe(200);
  });

  it("rejects invalid addresses and bodies", async () => {
    expect((await post("/v1/auth/challenge", { address: "not-base58-0OIl" })).status).toBe(400);
    expect((await post("/v1/auth/challenge", { address: "11111111111111111111111111111111" })).status).toBe(200); // 32 zero bytes is a well-formed key
    expect((await post("/v1/auth/challenge", {})).status).toBe(400);
    expect((await call("/v1/auth/challenge", { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" })).json.code).toBe("INVALID_JSON");
    expect((await post("/v1/auth/verify", { address: "x" })).status).toBe(400);
  });
});
