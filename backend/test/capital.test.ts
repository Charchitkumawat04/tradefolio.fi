// T-PD-03 part A: the paper account's starting capital is committed once by the wallet and then fixed.
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import migration from "../migrations/0007_capital.sql?raw";
import { createApp } from "../src/app.ts";
import { keepReceipt } from "../src/paper/capital.ts";
import { runHousekeeping, runPaperCleanup } from "../src/lib/limits.ts";
import { base64Decode, sha256Hex } from "../src/lib/encoding.ts";
import { assertContract, b64, grandfather, H, HOUR, newWallet, resetDb } from "./helpers.ts";
import { ATA_VECTORS, COMPUTE_BUDGET_PROGRAM, computeUnitLimit, restartFeeTx, TOKEN_ACCOUNT_RENT, USDC_MINT, computeUnitPrice, type Entry, FAKE_RPC_URL, fakeRpc, LIGHTHOUSE_PROGRAM, lighthouseAssert, MEMO_PROGRAM, memoTx, type RpcControl, SYSTEM_PROGRAM, txSig } from "./solana-fixtures.ts";

const enc = new TextEncoder();
const MKT = "SOL-USD-1H";
const P = 100_000_000;
const USD = 1_000_000;
const T = { now: H + 600 };
const BASE = { CAPITAL_COMMITMENT_FORM: "message", CAPITAL_MIN_MICRO_USD: String(100 * USD), CAPITAL_MAX_MICRO_USD: String(1_000_000 * USD), CAPITAL_REQUIRED: "false", SOLANA_RPC_URL: FAKE_RPC_URL, RESTART_FEE_USDC_BASE_UNITS: "0" }; // T-PD-13 fee tests switch it on

let entries: Map<string, Entry>;
let control: RpcControl;
let rpc: ReturnType<typeof fakeRpc>;

function appWith(vars: Record<string, string> = {}) {
  const a = createApp({ now: () => T.now, fetch: rpc.fn });
  const e = { ...env, ...BASE, ...vars } as any;
  const send = async (path: string, init?: RequestInit) => {
    const res = await a.request(path, init, e);
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
  };
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    send(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { send, post };
}

async function session(r = appWith(), existing?: Awaited<ReturnType<typeof newWallet>>) {
  const w = existing ?? (await newWallet());
  const ch = (await r.post("/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const v = await r.post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  expect(v.status).toBe(200);
  return { ...w, auth: { authorization: `Bearer ${v.json.token}` } };
}
type Session = Awaited<ReturnType<typeof session>>;
/** T-PD-37: the attempt a paid restart reserves its note with and commits with */
const ATT = "att_test_attempt_000001";

async function bar(closeTs: number, o = P, h = P + USD, l = P - USD, c = P) {
  await env.DB.prepare("INSERT OR REPLACE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,NULL,0,?8)")
    .bind(MKT, closeTs - HOUR, closeTs, o, h, l, c, closeTs).run();
}
let n = 0;
const order = (over: Record<string, unknown> = {}) => ({ market_id: MKT, direction: "LONG", notional_micro_usd: 1_000 * USD, sl_price: 99 * USD, tp_price: 102 * USD, horizon_bars: 24, ...over });
const place = (r: ReturnType<typeof appWith>, u: Session, body = order()) => r.post("/v1/paper/orders", body, { ...u.auth, "idempotency-key": `cap-${++n}-abcdefgh` });
const count = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;

/** challenge + sign + commit in message form */
async function commit(r: ReturnType<typeof appWith>, u: Session, amount: number, extra: Record<string, unknown> = {}) {
  const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: amount }, u.auth);
  expect(ch.status).toBe(200);
  const bytes = enc.encode(ch.json.message);
  return r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, signed_message: b64(bytes), signature: b64(await u.sign(bytes)), ...extra }, u.auth);
}

beforeEach(async () => {
  await resetDb();
  await env.DB.prepare("DELETE FROM idempotency_receipts").run();
  T.now = H + 600;
  entries = new Map();
  control = { fail: null };
  rpc = fakeRpc(entries, control);
});

describe("capital commitment: signed message", () => {
  it("issues a human-readable message bound to the wallet, the amount and a server nonce", async () => {
    const r = appWith();
    const u = await session(r);
    const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
    expect(ch.status).toBe(200);
    expect(ch.headers.get("cache-control")).toBe("private, no-store");
    const m: string = ch.json.message;
    expect(m).toContain(u.address);
    expect(m).toContain("2,500.00 USD");
    expect(m).toContain("Journey: 1");
    expect(m).not.toMatch(/kill switch/i);
    expect(ch.json.journey).toBe(1);
    expect(ch.json.ends_journey).toBeNull();
    expect(m).toContain(`Nonce: ${ch.json.nonce}`);
    expect(m).toMatch(/commits virtual/i);
    expect(m).toMatch(/moves no funds/i);
    expect(m).toMatch(/cannot be changed/i);
    expect(m).toMatch(/Issued At: \d{4}-\d\d-\d\dT/);
    expect(ch.json.nonce).toMatch(/^[0-9a-f]{32}$/);
    // founder 2026-12-15: the memo carries the issued message itself; it must fit a memo instruction in one transaction
    expect(ch.json.memo).toBe(m);
    expect(enc.encode(m).length).toBeLessThanOrEqual(400);
    expect(ch.json.message_sha256).toBe(await sha256Hex(m));
    expect(ch.json.amount_micro_usd).toBe(2_500 * USD);
    expect(ch.json.form).toBe("message");
    expect(ch.json.expires_ts).toBeGreaterThan(T.now);
  });

  it("refuses amounts outside the configured range, not in whole cents, or not integers", async () => {
    const r = appWith();
    const u = await session(r);
    for (const amount of [99 * USD, 1_000_001 * USD, 0, -5, 2_500 * USD + 1, 1.5, "2500000000", null]) {
      const res = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: amount }, u.auth);
      expect(res.status, String(amount)).toBe(422);
      expect(res.json.code).toBe("CAPITAL_OUT_OF_RANGE");
    }
    expect(await count("SELECT COUNT(*) AS n FROM capital_nonces")).toBe(0);
  });

  it("commits once with a valid signature, and the portfolio starts from it", async () => {
    const r = appWith();
    const u = await session(r);
    const c = await commit(r, u, 2_500 * USD);
    expect(c.status).toBe(201);
    expect(c.json).toMatchObject({ address: u.address, journey: 1, committed: true, amount_micro_usd: 2_500 * USD, legacy: false, signature_verified: true, tx_signature: null });
    expect(c.json.committed_ts).toBe(T.now);
    const g = await r.send("/v1/paper/capital", { headers: u.auth });
    expect(g.status).toBe(200);
    expect(g.json).toEqual(c.json);
    const row = await env.DB.prepare("SELECT * FROM capital_commitments WHERE address = ?1").bind(u.address).first<any>();
    expect(row.nonce).toMatch(/^[0-9a-f]{32}$/);
    expect(row.signature).toBeTruthy();
    expect(base64Decode(row.signature)!.length).toBe(64);
    expect(row.legacy).toBe(0);
    const p = await r.send("/v1/paper/portfolio", { headers: u.auth });
    expect(p.json.starting_cash_micro_usd).toBe(2_500 * USD);
    expect(p.json.cash_micro_usd).toBe(2_500 * USD);
    expect(p.json.equity_micro_usd).toBe(2_500 * USD);
    assertContract("/v1/paper/portfolio", "get", 200, p.json);
  });

  it("the committed capital never changes: a new challenge or a second commit is refused", async () => {
    const r = appWith();
    const u = await session(r);
    // two challenges issued before the first commit
    const a = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
    const b = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 50_000 * USD }, u.auth);
    const sign = async (ch: any) => { const bytes = enc.encode(ch.message); return { nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await u.sign(bytes)) }; };
    expect((await r.post("/v1/paper/capital/commit", await sign(a.json), u.auth)).status).toBe(201);
    const second = await r.post("/v1/paper/capital/commit", await sign(b.json), u.auth);
    expect(second.status).toBe(409);
    expect(second.json.code).toBe("CAPITAL_ALREADY_COMMITTED");
    const again = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 50_000 * USD }, u.auth);
    expect(again.status).toBe(409);
    expect(again.json.code).toBe("CAPITAL_ALREADY_COMMITTED");
    expect((await r.send("/v1/paper/capital", { headers: u.auth })).json.amount_micro_usd).toBe(2_500 * USD);
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.starting_cash_micro_usd).toBe(2_500 * USD);
  });

  it("refuses a bad signature, a changed message, another wallet's nonce, an expired nonce and a used nonce", async () => {
    const r = appWith();
    const u = await session(r);
    const other = await session(r);
    const ch = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth)).json;
    const bytes = enc.encode(ch.message);
    const good = { nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await u.sign(bytes)) };

    const forged = await r.post("/v1/paper/capital/commit", { ...good, signature: b64(await other.sign(bytes)) }, u.auth);
    expect([forged.status, forged.json.code]).toEqual([422, "SIGNATURE_INVALID"]);
    const changed = enc.encode(ch.message.replace("2,500.00", "9,500.00"));
    const mism = await r.post("/v1/paper/capital/commit", { ...good, signed_message: b64(changed), signature: b64(await u.sign(changed)) }, u.auth);
    expect([mism.status, mism.json.code]).toEqual([422, "MESSAGE_MISMATCH"]);
    const theirs = await r.post("/v1/paper/capital/commit", good, other.auth); // u's nonce on another wallet's session
    expect([theirs.status, theirs.json.code]).toEqual([422, "CAPITAL_NONCE_UNKNOWN"]);
    const missing = await r.post("/v1/paper/capital/commit", { nonce: ch.nonce }, u.auth);
    expect([missing.status, missing.json.code]).toEqual([422, "SIGNATURE_REQUIRED"]);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);

    expect((await r.post("/v1/paper/capital/commit", good, u.auth)).status).toBe(201);
    // the nonce is spent even for the same wallet (and the wallet is committed anyway)
    const used = await r.post("/v1/paper/capital/commit", good, u.auth);
    expect(used.status).toBe(409);
    expect(["CAPITAL_NONCE_USED", "CAPITAL_ALREADY_COMMITTED"]).toContain(used.json.code);

    const v = await session(r);
    const late = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, v.auth)).json;
    T.now = late.expires_ts;
    const lb = enc.encode(late.message);
    const exp = await r.post("/v1/paper/capital/commit", { nonce: late.nonce, signed_message: b64(lb), signature: b64(await v.sign(lb)) }, v.auth);
    expect([exp.status, exp.json.code]).toEqual([409, "CAPITAL_NONCE_EXPIRED"]);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", v.address)).toBe(0);
  });

  it("reset is refused for a committed account with a clear error, and changes nothing", async () => {
    const r = appWith();
    const u = await session(r);
    expect((await commit(r, u, 2_500 * USD)).status).toBe(201);
    await bar(H);
    expect((await place(r, u)).status).toBe(201);
    const before = await env.DB.prepare("SELECT epoch, ledger_json, version FROM paper_accounts WHERE address = ?1").bind(u.address).first<any>();
    const res = await r.post("/v1/paper/reset", {}, u.auth);
    expect(res.status).toBe(409);
    expect(res.json.code).toBe("CAPITAL_FIXED");
    expect(res.json.message).toMatch(/cannot be reset/i);
    expect(await env.DB.prepare("SELECT epoch, ledger_json, version FROM paper_accounts WHERE address = ?1").bind(u.address).first<any>()).toEqual(before);
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events WHERE kind = 'RESET'")).toBe(0);
    // also refused for a committed account that never traded
    const v = await session(r);
    expect((await commit(r, v, 500 * USD)).status).toBe(201);
    expect((await r.post("/v1/paper/reset", {}, v.auth)).json.code).toBe("CAPITAL_FIXED");
  });

  it("min = max lets the founder set one amount for everyone", async () => {
    const r = appWith({ CAPITAL_MIN_MICRO_USD: String(10_000 * USD), CAPITAL_MAX_MICRO_USD: String(10_000 * USD) });
    const u = await session(r);
    expect((await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD }, u.auth)).json.code).toBe("CAPITAL_OUT_OF_RANGE");
    expect((await commit(r, u, 10_000 * USD)).status).toBe(201);
    const g = await r.send("/v1/paper/capital", { headers: u.auth });
    expect(g.json.policy).toEqual({ form: "message", required: true, min_micro_usd: 10_000 * USD, max_micro_usd: 10_000 * USD });
  });

  it("makes no RPC call in message form, even when a transaction signature is sent", async () => {
    const r = appWith();
    const u = await session(r);
    const c = await commit(r, u, 2_500 * USD, { tx_signature: txSig() });
    expect(c.status).toBe(422);
    expect(c.json.code).toBe("TX_NOT_ACCEPTED");
    expect((await commit(r, u, 2_500 * USD)).status).toBe(201);
    expect(rpc.calls).toHaveLength(0);
  });

  it("requires a session", async () => {
    const r = appWith();
    expect((await r.send("/v1/paper/capital")).status).toBe(401);
    expect((await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD })).status).toBe(401);
    expect((await r.post("/v1/paper/capital/commit", { nonce: "x" })).status).toBe(401);
  });

  it("an uncommitted wallet reads as not committed, with the policy", async () => {
    const r = appWith({ CAPITAL_REQUIRED: "true", CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const g = await r.send("/v1/paper/capital", { headers: u.auth });
    expect(g.json).toEqual({
      address: u.address, journey: null, committed: false, amount_micro_usd: null, committed_ts: null, legacy: false, signature_verified: false, tx_signature: null,
      policy: { form: "memo_tx", required: true, min_micro_usd: 100 * USD, max_micro_usd: 1_000_000 * USD },
    });
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
  });
});

describe("legacy accounts and the order path", () => {
  it("the migration backfill flags existing accounts as committed at 10,000 with no signature", async () => {
    const backfill = migration.split(";").map((s) => s.replace(/--.*$/gm, "").trim()).filter((s) => /^INSERT/i.test(s));
    expect(backfill).toHaveLength(1);
    await env.DB.prepare("INSERT INTO paper_accounts (address, epoch, starting_cash_micro_usd, ledger_json, version, updated_ts) VALUES ('legacyWalletFixture', 3, 10000000000, '{}', 7, 1)").run();
    await env.DB.prepare(backfill[0]!).run();
    await env.DB.prepare(backfill[0]!).run(); // idempotent
    const row = await env.DB.prepare("SELECT * FROM capital_commitments WHERE address = 'legacyWalletFixture'").first<any>();
    expect(row).toMatchObject({ journey: 1, amount_micro_usd: 10_000 * USD, legacy: 1, signature: null, nonce: null, tx_signature: null });
  });

  it("T-PD-05 finding 4: no capital is ever created at run time, whatever CAPITAL_REQUIRED says; a refused order fixes nothing", async () => {
    await bar(H);
    for (const required of ["false", "", "TRUE", "yes", undefined]) {
      const vars: Record<string, string> = {};
      if (required !== undefined) vars.CAPITAL_REQUIRED = required;
      const r = appWith(vars);
      const u = await session(r);
      const res = await place(r, u);
      expect([res.status, res.json.code], String(required)).toEqual([409, "CAPITAL_NOT_COMMITTED"]);
      const g = (await r.send("/v1/paper/capital", { headers: u.auth })).json;
      expect(g.committed, String(required)).toBe(false);
      expect(g.policy.required, String(required)).toBe(true);
    }
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM paper_accounts")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
  });

  it("a grandfathered (migration 0007) legacy wallet trades on its 10,000; reset and a new challenge are refused", async () => {
    const r = appWith();
    const u = await session(r);
    await grandfather(u.address);
    await bar(H);
    expect((await place(r, u)).status).toBe(201);
    const g = (await r.send("/v1/paper/capital", { headers: u.auth })).json;
    expect(g).toMatchObject({ committed: true, amount_micro_usd: 10_000 * USD, legacy: true, signature_verified: false, tx_signature: null });
    expect((await r.post("/v1/paper/reset", {}, u.auth)).json.code).toBe("CAPITAL_FIXED");
    expect((await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth)).json.code).toBe("CAPITAL_ALREADY_COMMITTED");
  });

  it("production configuration requires the memo transaction and commitment", () => {
    const e = env as any;
    expect([e.CAPITAL_COMMITMENT_FORM, e.CAPITAL_REQUIRED]).toEqual(["memo_tx", "true"]);
  });

  it("with commitment required, an uncommitted wallet cannot place an order and nothing is written", async () => {
    const r = appWith({ CAPITAL_REQUIRED: "true" });
    const u = await session(r);
    await bar(H);
    const res = await place(r, u);
    expect(res.status).toBe(409);
    expect(res.json.code).toBe("CAPITAL_NOT_COMMITTED");
    expect(await count("SELECT COUNT(*) AS n FROM paper_accounts")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM orders")).toBe(0);
    expect((await commit(r, u, 2_500 * USD)).status).toBe(201);
    expect((await place(r, u)).status).toBe(201);
  });

  it("orders run on the committed capital: cash and the insufficient-cash bound follow it", async () => {
    const r = appWith();
    const u = await session(r);
    expect((await commit(r, u, 500 * USD)).status).toBe(201);
    await bar(H);
    const big = await place(r, u, order({ notional_micro_usd: 600 * USD }));
    expect([big.status, big.json.code]).toEqual([422, "INSUFFICIENT_CASH"]);
    const ok = await place(r, u, order({ notional_micro_usd: 400 * USD }));
    expect(ok.status).toBe(201);
    const p = (await r.send("/v1/paper/portfolio", { headers: u.auth })).json;
    expect(p.starting_cash_micro_usd).toBe(500 * USD);
    expect(p.cash_micro_usd).toBe(100 * USD);
  });

  it("an account pruned for idleness comes back from its commitment, not the default", async () => {
    const r = appWith();
    const u = await session(r);
    expect((await commit(r, u, 2_500 * USD)).status).toBe(201);
    await env.DB.prepare("DELETE FROM paper_accounts").run();
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.starting_cash_micro_usd).toBe(2_500 * USD);
    await bar(H);
    expect((await place(r, u)).status).toBe(201);
    const p = (await r.send("/v1/paper/portfolio", { headers: u.auth })).json;
    expect(p.starting_cash_micro_usd).toBe(2_500 * USD);
    expect(p.cash_micro_usd).toBe(1_500 * USD);
  });

  it("an uncommitted new wallet's reset stays a no-op that writes nothing", async () => {
    const r = appWith();
    const u = await session(r);
    const res = await r.post("/v1/paper/reset", {}, u.auth);
    expect(res.status).toBe(200);
    assertContract("/v1/paper/reset", "post", 200, res.json);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM paper_accounts")).toBe(0);
  });
});

describe("capital commitment: memo transaction", () => {
  type MemoOpts = { signer?: string; memo?: (m: string) => string; status?: Entry["status"]; err?: unknown; sign?: boolean; extra?: unknown[]; before?: unknown[]; inner?: unknown[]; keys?: string[]; meta?: Record<string, unknown> };
  async function memoFlow(r: ReturnType<typeof appWith>, u: Session, opts: MemoOpts = {}) {
    const ch = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth)).json;
    const sig = txSig();
    entries.set(sig, {
      status: opts.status === undefined ? "finalized" : opts.status,
      tx: memoTx({ sig, signer: opts.signer ?? u.address, memo: (opts.memo ?? ((m) => m))(ch.memo), blockTime: T.now + 5, err: opts.err, extra: opts.extra, before: opts.before, inner: opts.inner, keys: opts.keys, meta: opts.meta }),
    });
    T.now += 10; // reported after it landed (QAS recheck P1.2: a block time ahead of the backend clock is not accepted)
    const body: Record<string, unknown> = { nonce: ch.nonce, tx_signature: sig, attempt_id: ATT };
    if (opts.sign) { const bytes = enc.encode(ch.message); Object.assign(body, { signed_message: b64(bytes), signature: b64(await u.sign(bytes)) }); }
    return { ch, sig, body };
  }

  it("commits with a finalized memo transaction signed by the session wallet", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const f = await memoFlow(r, u);
    T.now += 30;
    const c = await r.post("/v1/paper/capital/commit", f.body, u.auth);
    expect(c.status).toBe(201);
    expect(c.json).toMatchObject({ committed: true, amount_micro_usd: 2_500 * USD, tx_signature: f.sig, signature_verified: false, legacy: false });
    expect(rpc.calls.every((x) => x.url === FAKE_RPC_URL)).toBe(true);
    const gt = rpc.calls.find((x) => x.method === "getTransaction")!;
    expect(gt.params[1]).toMatchObject({ commitment: "finalized", encoding: "jsonParsed", maxSupportedTransactionVersion: 0 });
  });

  it("the memo transaction is the required form: a signed message alone is refused; an added signature is still verified", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const c = await commit(r, u, 2_500 * USD);
    expect([c.status, c.json.code]).toEqual([422, "TX_REQUIRED"]);
    const other = await session(r);
    const bad = await memoFlow(r, u);
    const bytes = enc.encode(bad.ch.message);
    const forged = await r.post("/v1/paper/capital/commit", { ...bad.body, signed_message: b64(bytes), signature: b64(await other.sign(bytes)) }, u.auth);
    expect([forged.status, forged.json.code]).toEqual([422, "SIGNATURE_INVALID"]);
    const both = await memoFlow(r, u, { sign: true });
    const ok = await r.post("/v1/paper/capital/commit", both.body, u.auth);
    expect(ok.status).toBe(201);
    expect(ok.json).toMatchObject({ signature_verified: true, tx_signature: both.sig });
  });

  it("an unknown or missing form setting falls back to the memo transaction (fail closed)", async () => {
    for (const form of ["", "MESSAGE", "anything"]) {
      const r = appWith({ CAPITAL_COMMITMENT_FORM: form });
      const u = await session(r);
      const c = await commit(r, u, 2_500 * USD);
      expect([c.status, c.json.code], form).toEqual([422, "TX_REQUIRED"]);
    }
  });

  it("allows compute-budget instructions next to the memo", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const cb = { programId: COMPUTE_BUDGET_PROGRAM, program: "compute-budget", stackHeight: null, data: "3DdGGhkhJbjm" };
    const f = await memoFlow(r, u, { before: [cb, { ...cb, data: "Fj2Eoy" }] });
    expect((await r.post("/v1/paper/capital/commit", f.body, u.auth)).status).toBe(201);
  });

  it("a memo that landed before the message expired is still recorded when the app reports it late (within a day)", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const f = await memoFlow(r, u); // lands at issue + 5 s
    T.now = f.ch.expires_ts + 2 * 3600; // backend unreachable for two hours after the nonce expired
    const c = await r.post("/v1/paper/capital/commit", f.body, u.auth);
    expect(c.status).toBe(201);
    expect(c.json).toMatchObject({ committed: true, tx_signature: f.sig });
  });

  it("a memo that landed after the message expired, or a report after the grace day, is refused as expired", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const ch = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth)).json;
    const sig = txSig();
    entries.set(sig, { status: "finalized", tx: memoTx({ sig, signer: u.address, memo: ch.memo, blockTime: ch.expires_ts + 1 }) });
    T.now = ch.expires_ts + 60;
    const landedLate = await r.post("/v1/paper/capital/commit", { nonce: ch.nonce, tx_signature: sig, attempt_id: ATT }, u.auth);
    expect([landedLate.status, landedLate.json.code]).toEqual([409, "CAPITAL_NONCE_EXPIRED"]);

    const f = await memoFlow(r, u);
    T.now = f.ch.expires_ts + 86_400;
    const v = await session(r, u); // the 24 h session ran out too
    const tooLate = await r.post("/v1/paper/capital/commit", f.body, v.auth);
    expect([tooLate.status, tooLate.json.code]).toEqual([409, "CAPITAL_NONCE_EXPIRED"]);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address)).toBe(0);
  });

  it("refuses a wrong memo, a second memo, any other instruction, another signer, a failed, an unfinalized and an unknown transaction", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const other = await session(r);
    const transfer = { program: "system", programId: SYSTEM_PROGRAM, stackHeight: null, parsed: { type: "transfer", info: { source: "a", destination: "b", lamports: 1 } } };
    const cases: [MemoOpts, number, string][] = [
      [{ memo: (m) => m.replace(/.$/, (c) => (c === "0" ? "1" : "0")) }, 422, "MEMO_MISMATCH"],
      [{ memo: (m) => `sha256:${m.length}` }, 422, "MEMO_MISMATCH"],
      [{ extra: [{ program: "spl-memo", programId: MEMO_PROGRAM, parsed: "second memo", stackHeight: null }] }, 422, "TX_EXTRA_INSTRUCTION"],
      [{ extra: [transfer] }, 422, "TX_EXTRA_INSTRUCTION"],
      [{ before: [{ programId: "So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo", accounts: [], data: "1" }] }, 422, "TX_EXTRA_INSTRUCTION"],
      [{ inner: [{ index: 0, instructions: [transfer] }] }, 422, "TX_EXTRA_INSTRUCTION"],
      [{ signer: other.address }, 422, "TX_WRONG_SIGNER"],
      [{ err: { InstructionError: [0, "Custom"] } }, 422, "TX_FAILED"],
      [{ status: "confirmed" }, 409, "TX_NOT_FINALIZED"],
      [{ status: null }, 404, "TX_NOT_FOUND"],
    ];
    for (const [opts, status, code] of cases) {
      const f = await memoFlow(r, u, opts);
      const res = await r.post("/v1/paper/capital/commit", f.body, u.auth);
      expect([res.status, res.json.code], code).toEqual([status, code]);
    }
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE used_ts IS NOT NULL")).toBe(0);
  });

  describe("T-PD-12: a wallet that adds ComputeBudget and Lighthouse instructions (Phantom)", () => {
    const ASSERTED = "LighthouseAssertedTokenAccountFixture1111111"; // an account Lighthouse asserts on; nothing about it changes
    const unchanged = (amount: string) => ({ accountIndex: 2, mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", owner: "SomeOwnerFixture", programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", uiTokenAmount: { amount, decimals: 6, uiAmount: null, uiAmountString: "" } });
    const phantom: MemoOpts = {
      before: [computeUnitLimit, computeUnitPrice], extra: [lighthouseAssert(ASSERTED)], keys: [ASSERTED],
      inner: [{ index: 3, instructions: [{ ...lighthouseAssert(ASSERTED), stackHeight: 2 }] }],
      meta: { preTokenBalances: [unchanged("5000000")], postTokenBalances: [unchanged("5000000")] },
    };

    it("accepts the one exact memo beside ComputeBudget and Lighthouse instructions, with only the fee paid", async () => {
      const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
      const u = await session(r);
      const f = await memoFlow(r, u, phantom);
      const res = await r.post("/v1/paper/capital/commit", f.body, u.auth);
      expect(res.status).toBe(201);
      expect(res.json).toMatchObject({ committed: true, amount_micro_usd: 2_500 * USD });
    });

    it("still refuses anything else as TX_EXTRA_INSTRUCTION: other programs, inner moves, lamport or token changes", async () => {
      const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
      const u = await session(r);
      const sysTransfer = { program: "system", programId: SYSTEM_PROGRAM, stackHeight: null, parsed: { type: "transfer", info: { source: u.address, destination: "b", lamports: 1 } } };
      const tokenTransfer = { program: "spl-token", programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", stackHeight: null, parsed: { type: "transfer", info: { source: "a", destination: "b", authority: u.address, amount: "1" } } };
      const lookalike = { ...lighthouseAssert(ASSERTED), programId: LIGHTHOUSE_PROGRAM.replace(/.$/, "6") };
      const cases: [string, MemoOpts][] = [
        ["a System transfer beside Lighthouse", { ...phantom, extra: [lighthouseAssert(ASSERTED), sysTransfer] }],
        ["a Token transfer beside ComputeBudget", { ...phantom, before: [computeUnitLimit, tokenTransfer] }],
        ["a program one character off the Lighthouse id", { ...phantom, extra: [lookalike] }],
        ["a System transfer inside Lighthouse", { ...phantom, inner: [{ index: 3, instructions: [{ ...sysTransfer, stackHeight: 2 }] }] }],
        ["the wallet pays more than the fee", { ...phantom, meta: { ...phantom.meta, postBalances: [999_994_999, 1, 2_039_280] } }],
        ["another account gains lamports", { ...phantom, meta: { ...phantom.meta, postBalances: [999_995_000, 1, 2_039_281] } }],
        ["a token balance changes", { ...phantom, meta: { preTokenBalances: [unchanged("5000000")], postTokenBalances: [unchanged("4999999")] } }],
        ["a token balance appears", { ...phantom, meta: { preTokenBalances: [], postTokenBalances: [unchanged("1")] } }],
      ];
      for (const [label, opts] of cases) {
        const f = await memoFlow(r, u, opts);
        const res = await r.post("/v1/paper/capital/commit", f.body, u.auth);
        expect([res.status, res.json.code], label).toEqual([422, "TX_EXTRA_INSTRUCTION"]);
      }
      expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
      expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE used_ts IS NOT NULL")).toBe(0);
    });
  });

  it("an RPC failure grants nothing and leaves the nonce usable", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const f = await memoFlow(r, u);
    for (const mode of ["throw", "http", "rpc-error", "garbage"] as const) {
      control.fail = mode;
      const res = await r.post("/v1/paper/capital/commit", f.body, u.auth);
      expect([res.status, res.json.code], mode).toEqual([503, "RPC_UNAVAILABLE"]);
      expect(JSON.stringify(res.json)).not.toContain("fixture.invalid");
    }
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments")).toBe(0);
    control.fail = null;
    expect((await r.post("/v1/paper/capital/commit", f.body, u.auth)).status).toBe(201);
  });

  it("an unset RPC endpoint is a clear configuration error", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx", SOLANA_RPC_URL: "" });
    const u = await session(r);
    const f = await memoFlow(r, u);
    const res = await r.post("/v1/paper/capital/commit", f.body, u.auth);
    expect([res.status, res.json.code]).toEqual([503, "RPC_NOT_CONFIGURED"]);
  });

  it("one transaction signature commits at most one wallet", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const v = await session(r);
    const f = await memoFlow(r, u);
    expect((await r.post("/v1/paper/capital/commit", f.body, u.auth)).status).toBe(201);
    const ch = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, v.auth)).json;
    const res = await r.post("/v1/paper/capital/commit", { nonce: ch.nonce, tx_signature: f.sig }, v.auth);
    expect([res.status, res.json.code]).toEqual([409, "TX_ALREADY_USED"]);
  });

  it("refuses a malformed transaction signature without calling the RPC", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const u = await session(r);
    const ch = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth)).json;
    for (const bad of ["abc", "0OIl".repeat(22), 42]) {
      const res = await r.post("/v1/paper/capital/commit", { nonce: ch.nonce, tx_signature: bad, attempt_id: ATT }, u.auth);
      expect([res.status, res.json.code]).toEqual([400, "INVALID_TX_SIGNATURE"]);
    }
    expect(rpc.calls).toHaveLength(0);
  });

  it("T-PD-05 finding 1: incomplete or contradictory evidence is refused before any write, and the nonce stays usable", async () => {
    const r = appWith({ CAPITAL_COMMITMENT_FORM: "memo_tx" });
    const del = (k: string) => (t: any) => { delete t.meta[k]; };
    const cases: [string, { status?: Record<string, unknown>; tx?: (t: any) => void }][] = [
      ["status without err", { status: { err: undefined } }],
      ["status slot differs", { status: { slot: 9 } }],
      ["status failed, meta success", { status: { err: { InstructionError: [0, "Custom"] } } }],
      ["no meta.err", { tx: del("err") }],
      ["no inner instructions", { tx: del("innerInstructions") }],
      ["no block time", { tx: (t) => { t.blockTime = null; } }],
      ["block time in the future", { tx: (t) => { t.blockTime = T.now + 3600; } }],
    ];
    for (const [name, m] of cases) {
      const u = await session(r);
      const f = await memoFlow(r, u);
      const e = entries.get(f.sig)!;
      if (m.tx) m.tx(e.tx);
      if (m.status) e.statusOver = m.status;
      const res = await r.post("/v1/paper/capital/commit", f.body, u.auth);
      expect([res.status, res.json.code], name).toEqual([503, "RPC_UNAVAILABLE"]);
      expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address), name).toBe(0);
      const good = txSig();
      entries.set(good, { status: "finalized", tx: memoTx({ sig: good, signer: u.address, memo: f.ch.memo, blockTime: T.now }) });
      expect((await r.post("/v1/paper/capital/commit", { nonce: f.ch.nonce, tx_signature: good, attempt_id: ATT }, u.auth)).status, name).toBe(201);
    }
  });
});

describe("kill switch: numbered journeys", () => {
  const PROD = { CAPITAL_COMMITMENT_FORM: "memo_tx" };
  /** challenge (optionally the kill switch) + a matching finalized memo transaction + commit */
  async function memoCommit(r: ReturnType<typeof appWith>, u: Session, amount: number, restart?: boolean) {
    const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: amount, ...(restart === undefined ? {} : { restart }) }, u.auth);
    expect(ch.status).toBe(200);
    const sig = txSig();
    entries.set(sig, { status: "finalized", tx: memoTx({ sig, signer: u.address, memo: ch.json.memo, blockTime: T.now }) });
    T.now += 15;
    return { ch: ch.json, res: await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth) };
  }
  const summaries = async (r: ReturnType<typeof appWith>, u: Session) => (await r.send("/v1/paper/journeys", { headers: u.auth })).json;

  it("ends journey 1 and starts journey 2 with new capital; orders are closed by the reset rules; a read-only summary is kept", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
    await bar(H);
    const o = await place(r, u);
    expect(o.status).toBe(201);
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.journey).toBe(1);

    const { ch, res } = await memoCommit(r, u, 5_000 * USD, true);
    expect(ch.journey).toBe(2);
    expect(ch.ends_journey).toBe(1);
    expect(ch.message).toContain("Journey: 2");
    expect(ch.message).toContain("Kill switch: this ends journey 1 and starts journey 2.");
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({ journey: 2, committed: true, amount_micro_usd: 5_000 * USD, legacy: false });

    const p = (await r.send("/v1/paper/portfolio", { headers: u.auth })).json;
    expect(p).toMatchObject({ journey: 2, starting_cash_micro_usd: 5_000 * USD, cash_micro_usd: 5_000 * USD, equity_micro_usd: 5_000 * USD, realized_pnl_micro_usd: 0, orders: [] });
    assertContract("/v1/paper/portfolio", "get", 200, p);
    const old = await env.DB.prepare("SELECT status, cancel_reason FROM orders WHERE id = ?1").bind(o.json.id).first<any>();
    expect(old).toEqual({ status: "CANCELLED", cancel_reason: "USER_CANCELLED" });
    expect(await count("SELECT COUNT(*) AS n FROM ledger_events WHERE kind = 'JOURNEY_END' AND address = ?1", u.address)).toBe(1);

    const h = await summaries(r, u);
    expect(h.current_journey).toBe(2);
    expect(h.journeys).toEqual([{
      journey: 1, capital_micro_usd: 2_500 * USD, started_ts: H + 615, ended_ts: res.json.committed_ts, final_cash_micro_usd: 1_500 * USD,
      final_equity_micro_usd: 2_500 * USD, realized_pnl_micro_usd: 0, fees_paid_micro_usd: 0, orders_total: 1, orders_open_at_end: 1, restart_fee: null, // T-PD-13: journey 1 is free
    }]);
    // read-only, never deleted
    await expect(env.DB.prepare("UPDATE journey_summaries SET final_cash_micro_usd = 1 WHERE address = ?1").bind(u.address).run()).rejects.toThrow(/read-only/);
    await expect(env.DB.prepare("DELETE FROM journey_summaries WHERE address = ?1").bind(u.address).run()).rejects.toThrow(/never deleted/);
    await expect(env.DB.prepare("UPDATE capital_commitments SET amount_micro_usd = 1 WHERE address = ?1").bind(u.address).run()).rejects.toThrow(/cannot be changed/);
    // the new journey trades on its own capital, and reset stays refused
    expect((await place(r, u, order({ notional_micro_usd: 4_000 * USD }))).status).toBe(201);
    expect((await r.post("/v1/paper/reset", {}, u.auth)).json.code).toBe("CAPITAL_FIXED");
  });

  it("a commitment for an already-started journey is refused (a stale kill switch cannot run twice)", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
    const a = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 3_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
    const b = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 9_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
    expect(a.json.journey).toBe(2);
    expect(b.json.journey).toBe(2);
    const sa = txSig();
    const sb = txSig();
    entries.set(sa, { status: "finalized", tx: memoTx({ sig: sa, signer: u.address, memo: a.json.memo, blockTime: T.now }) });
    entries.set(sb, { status: "finalized", tx: memoTx({ sig: sb, signer: u.address, memo: b.json.memo, blockTime: T.now }) });
    expect((await r.post("/v1/paper/capital/commit", { nonce: a.json.nonce, tx_signature: sa, attempt_id: ATT }, u.auth)).status).toBe(201);
    const late = await r.post("/v1/paper/capital/commit", { nonce: b.json.nonce, tx_signature: sb, attempt_id: ATT }, u.auth);
    expect([late.status, late.json.code]).toEqual([409, "CAPITAL_ALREADY_COMMITTED"]);
    expect((await r.send("/v1/paper/capital", { headers: u.auth })).json).toMatchObject({ journey: 2, amount_micro_usd: 3_000 * USD });
  });

  it("a journey that never traded is summarized from its commitment", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    const first = await memoCommit(r, u, 2_500 * USD);
    const second = await memoCommit(r, u, 700 * USD, true);
    expect(second.res.status).toBe(201);
    expect((await summaries(r, u)).journeys).toEqual([{
      journey: 1, capital_micro_usd: 2_500 * USD, started_ts: first.res.json.committed_ts, ended_ts: second.res.json.committed_ts, final_cash_micro_usd: 2_500 * USD,
      final_equity_micro_usd: 2_500 * USD, realized_pnl_micro_usd: 0, fees_paid_micro_usd: 0, orders_total: 0, orders_open_at_end: 0, restart_fee: null, // T-PD-13: journey 1 is free
    }]);
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json).toMatchObject({ journey: 2, starting_cash_micro_usd: 700 * USD });
  });

  it("a legacy account can use the kill switch, and restart without a commitment is just journey 1", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    const first = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
    expect([first.json.journey, first.json.ends_journey]).toEqual([1, null]);
    await bar(H);
    await grandfather(u.address); // T-PD-05: legacy capital exists only from migration 0007
    expect((await place(r, u)).status).toBe(201); // legacy journey 1 at 10,000
    const { res } = await memoCommit(r, u, 20_000 * USD, true);
    expect(res.json).toMatchObject({ journey: 2, amount_micro_usd: 20_000 * USD, legacy: false });
    const h = await summaries(r, u);
    expect(h.journeys[0]).toMatchObject({ journey: 1, capital_micro_usd: 10_000 * USD, final_cash_micro_usd: 9_000 * USD, orders_total: 1, orders_open_at_end: 1 });
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json).toMatchObject({ journey: 2, cash_micro_usd: 20_000 * USD });
  });

  it("the rollover is applied by the next account read when it could not run at commit time, including a skipped journey", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
    await bar(H);
    expect((await place(r, u)).status).toBe(201);
    // two later commitments land without the account being synced (as if the follow-up write lost every race)
    for (const [j, amt, ts] of [[2, 3_000, H + 1000], [3, 4_000, H + 2000]] as const) {
      await env.DB.prepare("INSERT INTO capital_commitments (address, journey, amount_micro_usd, committed_ts, legacy) VALUES (?1, ?2, ?3, ?4, 0)").bind(u.address, j, amt * USD, ts).run();
    }
    const p = (await r.send("/v1/paper/portfolio", { headers: u.auth })).json;
    expect(p).toMatchObject({ journey: 3, starting_cash_micro_usd: 4_000 * USD, cash_micro_usd: 4_000 * USD, orders: [] });
    const h = await summaries(r, u);
    expect(h.journeys.map((j: any) => [j.journey, j.capital_micro_usd, j.final_cash_micro_usd, j.orders_total, j.ended_ts])).toEqual([
      [2, 3_000 * USD, 3_000 * USD, 0, H + 2000],
      [1, 2_500 * USD, 1_500 * USD, 1, H + 1000],
    ]);
    // idempotent: a second read writes nothing more
    const v = await count("SELECT version AS n FROM paper_accounts WHERE address = ?1", u.address);
    await r.send("/v1/paper/portfolio", { headers: u.auth });
    expect(await count("SELECT version AS n FROM paper_accounts WHERE address = ?1", u.address)).toBe(v);
  });

  describe("T-PD-05 finding 6: a restart is one transition", () => {
    const commitDirect = (u: Session, journey: number, amount: number, ts: number) =>
      env.DB.prepare("INSERT INTO capital_commitments (address, journey, amount_micro_usd, committed_ts, legacy) VALUES (?1, ?2, ?3, ?4, 0)").bind(u.address, journey, amount, ts).run();

    it("an order racing a restart never lands in the ended journey", async () => {
      const r = appWith(PROD);
      const u = await session(r);
      expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
      await bar(H);
      expect((await place(r, u)).status).toBe(201); // journey 1 has an account
      await r.send(`/v1/paper/positions/${(await env.DB.prepare("SELECT id FROM orders WHERE address = ?1").bind(u.address).first<{ id: string }>())!.id}/close`, { method: "POST", headers: u.auth });
      // the restart's commitment lands between the order's read and its write
      let armed = true;
      const db = new Proxy(env.DB, {
        get(t, k) {
          if (k === "batch") return async (stmts: D1PreparedStatement[]) => {
            if (armed && stmts.length >= 3) { armed = false; await commitDirect(u, 2, 4_000 * USD, T.now); } // the account write (the limiter batch has 2)
            return t.batch(stmts);
          };
          const v = (t as any)[k];
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
      const a = createApp({ now: () => T.now, fetch: rpc.fn });
      const res = await a.request("/v1/paper/orders", { method: "POST", headers: { "content-type": "application/json", ...u.auth, "idempotency-key": "race-order-abcdefgh" }, body: JSON.stringify(order()) }, { ...env, ...BASE, ...PROD, DB: db } as any);
      expect(armed).toBe(false);
      expect(res.status).toBe(201);
      const placed = (await res.json()) as { id: string };
      const acc = await env.DB.prepare("SELECT epoch, journey FROM paper_accounts WHERE address = ?1").bind(u.address).first<{ epoch: number; journey: number }>();
      expect(acc!.journey).toBe(2);
      const o = await env.DB.prepare("SELECT epoch, status FROM orders WHERE id = ?1").bind(placed.id).first<{ epoch: number; status: string }>();
      expect(o).toEqual({ epoch: acc!.epoch, status: "PENDING" }); // in journey 2's ledger, not cancelled with journey 1
      const h = await summaries(r, u);
      expect(h.journeys.find((j: any) => j.journey === 1)).toMatchObject({ orders_total: 1, orders_open_at_end: 0 });
    });

    it("an interrupted rollover is completed before a history read answers", async () => {
      const r = appWith(PROD);
      const u = await session(r);
      expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
      await bar(H);
      expect((await place(r, u)).status).toBe(201);
      await commitDirect(u, 2, 4_000 * USD, T.now); // the commit's follow-up write never ran
      const h = await summaries(r, u);
      expect(h.current_journey).toBe(2);
      expect(h.journeys.map((j: any) => j.journey)).toEqual([1]);
    });

    it("a bar arriving after the cutoff does not move the ended journey; marks stop at the cutoff", async () => {
      const r = appWith(PROD);
      const u = await session(r);
      expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
      await bar(H);
      const o = await place(r, u);
      T.now = H + 2 * HOUR + 100;
      await bar(H + 2 * HOUR, P, P + USD, P - USD / 2, P); // the first bar opening after the order (opens at H + 1 h): fills at its open
      expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.orders[0].status).toBe("OPEN");
      const cutoff = T.now + 10;
      await commitDirect(u, 2, 4_000 * USD, cutoff);
      await bar(H + 3 * HOUR, P, 103 * USD, P, 103 * USD); // after the cutoff: would hit the target and move the mark
      T.now = H + 3 * HOUR + 600;
      expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.journey).toBe(2);
      const old = await env.DB.prepare("SELECT status, cancel_reason, exit_reason FROM orders WHERE id = ?1").bind(o.json.id).first<any>();
      expect(old).toEqual({ status: "CANCELLED", cancel_reason: "USER_CANCELLED", exit_reason: null });
      const s = (await summaries(r, u)).journeys.find((j: any) => j.journey === 1);
      expect(s).toMatchObject({ ended_ts: cutoff, realized_pnl_micro_usd: 0, orders_open_at_end: 1 });
      expect(s.final_equity_micro_usd).toBeLessThan(2_500 * USD); // marked at the last close before the cutoff (fees paid), not at 103
    });

    it("counts at the end come from the state after advancement up to the cutoff", async () => {
      const r = appWith(PROD);
      const u = await session(r);
      expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
      await bar(H);
      expect((await place(r, u)).status).toBe(201);
      await bar(H + 2 * HOUR, P, P + USD, P - USD / 2, P); // fills
      await bar(H + 3 * HOUR, P, 103 * USD, P, 103 * USD); // hits the target before the cutoff
      await commitDirect(u, 2, 4_000 * USD, H + 3 * HOUR + 60);
      T.now = H + 3 * HOUR + 600;
      const s = (await summaries(r, u)).journeys.find((j: any) => j.journey === 1);
      expect(s).toMatchObject({ orders_total: 1, orders_open_at_end: 0 });
      expect(s.realized_pnl_micro_usd).toBeGreaterThan(0);
    });
  });

  it("T-PD-05 finding 5: cleanup never resets a journey; losses, fees and lifetime counts survive 200 idle days", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
    await bar(H);
    const o = await place(r, u);
    await bar(H + 2 * HOUR, P, P + USD, P - USD / 2, P); // fills
    await bar(H + 3 * HOUR, P, P, 98 * USD, 98 * USD); // stop at 99: a realized loss, fees on both sides
    T.now = H + 3 * HOUR + 600;
    const before = (await r.send("/v1/paper/portfolio", { headers: u.auth })).json;
    expect(before.orders[0]).toMatchObject({ id: o.json.id, status: "CLOSED", exit_reason: "SL" });
    expect(before.realized_pnl_micro_usd).toBeLessThan(0);
    expect(before.fees_paid_micro_usd).toBeGreaterThan(0);

    T.now += 200 * 86_400;
    const swept = await runPaperCleanup(env.DB, T.now);
    expect(swept).toMatchObject({ accounts: 0, orders: 1 }); // the finished order row is pruned; the account (the journey) is kept
    const s = await session(r, u);
    const after = (await r.send("/v1/paper/portfolio", { headers: s.auth })).json;
    for (const k of ["journey", "starting_cash_micro_usd", "cash_micro_usd", "equity_micro_usd", "realized_pnl_micro_usd", "fees_paid_micro_usd"]) expect(after[k], k).toBe(before[k]);
    expect(after.orders).toEqual([]);

    const { res } = await memoCommit(r, s, 4_000 * USD, true);
    expect(res.status).toBe(201);
    const h = (await summaries(r, s)).journeys.find((j: any) => j.journey === 1);
    expect(h).toMatchObject({ orders_total: 1, final_cash_micro_usd: before.cash_micro_usd, realized_pnl_micro_usd: before.realized_pnl_micro_usd, fees_paid_micro_usd: before.fees_paid_micro_usd });
    // the order count of journey 1 came from the account, not from the pruned rows; the new journey starts at zero
    expect(await count("SELECT epoch_orders AS n FROM paper_accounts WHERE address = ?1", u.address)).toBe(0);
  });

  it("T-PD-05 finding 3: a commitment needs both endpoints to agree; a disagreement commits nothing, is recorded, and the nonce stays usable", async () => {
    const second = "https://second-capital.rpc.invalid";
    const entries2 = new Map<string, Entry>();
    const rpc2 = fakeRpc(entries2, { fail: null });
    const first = rpc;
    rpc = { calls: first.calls, fn: ((input: RequestInfo | URL, init?: RequestInit) => (String(input) === second ? rpc2.fn(input, init) : first.fn(input, init))) as typeof fetch };
    const r = appWith({ ...PROD, SOLANA_RPC_URL_2: second });
    const u = await session(r);
    const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
    const sig = txSig();
    entries.set(sig, { status: "finalized", tx: memoTx({ sig, signer: u.address, memo: ch.json.memo, blockTime: T.now }) }); // the second endpoint has not seen it
    T.now += 15;
    const res = await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth);
    expect([res.status, res.json.code]).toEqual([503, "RPC_DISAGREEMENT"]);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address)).toBe(0);
    expect(await env.DB.prepare("SELECT purpose, address, seen FROM rpc_disagreements WHERE signature = ?1").bind(sig).first()).toEqual({ purpose: "capital", address: u.address, seen: 1 });
    entries2.set(sig, entries.get(sig)!);
    expect((await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth)).status).toBe(201);
  });

  it("T-PD-05 addendum: a version 1 memo transaction is a final 422 TX_VERSION_UNSUPPORTED; nothing written, the nonce stays usable", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
    const v1 = txSig();
    entries.set(v1, { status: "finalized", version1: true, tx: memoTx({ sig: v1, signer: u.address, memo: ch.json.memo, blockTime: T.now }) });
    T.now += 15;
    const res = await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: v1, attempt_id: ATT }, u.auth);
    expect([res.status, res.json.code]).toEqual([422, "TX_VERSION_UNSUPPORTED"]);
    expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address)).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE nonce = ?1 AND used_ts IS NULL", ch.json.nonce)).toBe(1);
    const v0 = txSig(); // the same message sent again as a version 0 transaction
    entries.set(v0, { status: "finalized", tx: memoTx({ sig: v0, signer: u.address, memo: ch.json.memo, blockTime: T.now }) });
    expect((await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: v0, attempt_id: ATT }, u.auth)).status).toBe(201);
  });

  describe("QAS recheck P1.2: the commitment window, both boundaries", () => {
    async function memoAt(r: ReturnType<typeof appWith>, u: Session, blockTimeOf: (issued: number, expires: number) => number) {
      const issued = T.now;
      const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
      const sig = txSig();
      entries.set(sig, { status: "finalized", tx: memoTx({ sig, signer: u.address, memo: ch.json.memo, blockTime: blockTimeOf(issued, ch.json.expires_ts) }) });
      return { ch: ch.json, sig, commit: () => r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth) };
    }

    it("a block time ahead of the backend clock is retryable, the nonce stays unused, and it commits once backend time catches up", async () => {
      const r = appWith(PROD);
      const u = await session(r);
      const m = await memoAt(r, u, (issued) => issued + 30);
      T.now += 29;
      const res = await m.commit();
      expect([res.status, res.json.code]).toEqual([409, "TX_NOT_FINALIZED"]);
      expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE nonce = ?1 AND used_ts IS NULL", m.ch.nonce)).toBe(1);
      expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address)).toBe(0);
      T.now += 1;
      expect((await m.commit()).status).toBe(201);
    });

    it("lower bound: issue time minus 120 s is accepted, one second earlier is TX_TOO_OLD", async () => {
      for (const [skew, status] of [[121, 422], [120, 201]] as const) {
        const r = appWith(PROD);
        const u = await session(r);
        const m = await memoAt(r, u, (issued) => issued - skew);
        const res = await m.commit();
        expect(res.status, `-${skew}`).toBe(status);
        if (status === 422) expect(res.json.code).toBe("TX_TOO_OLD");
      }
    });

    it("upper bound: exactly the message's expiry is accepted, one second later is CAPITAL_NONCE_EXPIRED", async () => {
      for (const [late, status] of [[1, 409], [0, 201]] as const) {
        T.now = H + 600;
        const r = appWith(PROD);
        let u = await session(r);
        const m = await memoAt(r, u, (_issued, expires) => expires + late);
        T.now = m.ch.expires_ts + 30; // reported late, within the 24 h grace for a memo
        u = await session(r, u);
        const res = await r.post("/v1/paper/capital/commit", { nonce: m.ch.nonce, tx_signature: m.sig }, u.auth);
        expect(res.status, `+${late}`).toBe(status);
        if (status === 409) expect(res.json.code).toBe("CAPITAL_NONCE_EXPIRED");
      }
    });
  });

  describe("T-PD-13: 5 USDC restart fee", () => {
    const REC = ATA_VECTORS.recipient;
    const OTHER = ATA_VECTORS["other-recipient"];
    const FEE = { ...PROD, RESTART_FEE_USDC_BASE_UNITS: "5000000", PAYMENT_RECIPIENT: REC.owner };
    type Tx = ReturnType<typeof restartFeeTx>;
    const ixs = (t: Tx) => t.transaction.message.instructions as any[];
    const transferOf = (t: Tx) => ixs(t).find((i) => i.parsed?.type === "transferChecked" || i.parsed?.type === "transfer");

    async function journeyOne(r: ReturnType<typeof appWith>, u: Session) {
      expect((await memoCommit(r, u, 2_500 * USD)).res.status).toBe(201);
    }
    /** challenge a restart, put a fee transaction on the fake chain (mutated by `edit`), commit it */
    /** the operator's reconciliation path (T-PD-21): mark the wallet's recorded receipts resolved, which releases a hold */
    const reconcile = (u: Session) => env.DB.prepare("UPDATE payment_reconciliation SET resolved_ts = ?2 WHERE address = ?1 AND resolved_ts IS NULL").bind(u.address, T.now).run();
    async function restart(r: ReturnType<typeof appWith>, u: Session, edit: (t: Tx) => void = () => {}, opts: { created?: boolean; before?: unknown[]; after?: unknown[]; amount?: bigint } = {}) {
      await reconcile(u); // T-PD-21: an earlier case's paid refusal is a hold; support reconciles it before the next case
      const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
      expect(ch.status).toBe(200);
      const sig = txSig();
      const tx = restartFeeTx({ sig, signer: u.address, memo: ch.json.memo, blockTime: T.now, feeAta: REC.ata, feeOwner: REC.owner, ...opts });
      edit(tx);
      entries.set(sig, { status: "finalized", tx });
      T.now += 15;
      const res = await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth);
      return { ch: ch.json, sig, res };
    }
    const nothingWritten = async (u: Session, nonce: string) => {
      expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1 AND journey > 1", u.address)).toBe(0);
      expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE nonce = ?1 AND used_ts IS NULL", nonce)).toBe(1);
    };

    it("journey 1 is free: no restart_fee, and a fee transfer in a first commitment is refused as before", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
      expect(ch.json.restart_fee).toBeNull();
      const sig = txSig();
      entries.set(sig, { status: "finalized", tx: restartFeeTx({ sig, signer: u.address, memo: ch.json.memo, blockTime: T.now, feeAta: REC.ata, feeOwner: REC.owner }) });
      T.now += 15;
      const res = await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth);
      expect([res.status, res.json.code]).toEqual([422, "TX_EXTRA_INSTRUCTION"]);
      await journeyOne(r, u);
    });

    it("journey 2 with the exact fee is accepted, recorded, and shown per journey", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const { ch, sig, res } = await restart(r, u);
      expect(ch.restart_fee).toEqual({ amount: "5.00", currency: "USDC", base_units: "5000000", mint: USDC_MINT, decimals: 6, recipient: REC.owner, recipient_token_account: REC.ata });
      expect(res.status).toBe(201);
      expect(res.json).toMatchObject({ journey: 2, amount_micro_usd: 5_000 * USD, tx_signature: sig });
      expect(await env.DB.prepare("SELECT restart_fee_base_units AS f FROM capital_commitments WHERE address = ?1 AND journey = 2").bind(u.address).first()).toEqual({ f: "5000000" });
      expect((await restart(r, u)).res.status).toBe(201); // journey 3 pays again
      const h = await summaries(r, u);
      expect(h.journeys.map((j: any) => [j.journey, j.restart_fee])).toEqual([[2, "5.00"], [1, null]]);
    });

    // T-PD-13 truth fix: with a fee, 5 USDC moves, so the note must not say "It moves no funds".
    const OLD_LINE = "This commits virtual capital. It moves no funds. It cannot be changed.";
    const FEE_LINE = "This commits virtual capital. Restart fee: 5.00 USDC to tradefolio.fi. It cannot be changed.";
    const lines = (m: string) => m.split("\n");

    it("the note names the restart fee when one is charged; journey 1 and fee-off keep the old line", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      const first = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, u.auth);
      expect(lines(first.json.message)[4]).toBe(OLD_LINE);
      await journeyOne(r, u);
      const { ch, res } = await restart(r, u);
      expect(lines(ch.message)[4]).toBe(FEE_LINE);
      expect(ch.message).not.toMatch(/moves no funds/i);
      expect(ch.memo).toBe(ch.message);
      expect(new TextEncoder().encode(ch.message).length).toBeLessThanOrEqual(440); // 420 at the 1,000,000.00 USD maximum and journey 99
      expect(res.status).toBe(201);
      const off = appWith({ ...FEE, RESTART_FEE_USDC_BASE_UNITS: "0" });
      const v = await session(off);
      await journeyOne(off, v);
      const free = await off.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, v.auth);
      expect(free.json.restart_fee).toBeNull();
      expect(lines(free.json.message)[4]).toBe(OLD_LINE);
    });

    it("a fee nonce issued with the old line before this fix still verifies with that line", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const ch = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth)).json;
      const old = ch.message.replace(FEE_LINE, OLD_LINE);
      expect(old).not.toBe(ch.message);
      await env.DB.prepare("UPDATE capital_nonces SET message = ?1 WHERE nonce = ?2").bind(old, ch.nonce).run();
      const sig = txSig();
      entries.set(sig, { status: "finalized", tx: restartFeeTx({ sig, signer: u.address, memo: old, blockTime: T.now, feeAta: REC.ata, feeOwner: REC.owner }) });
      T.now += 15;
      const res = await r.post("/v1/paper/capital/commit", { nonce: ch.nonce, tx_signature: sig, attempt_id: ATT }, u.auth);
      expect(res.status).toBe(201);
      expect(await env.DB.prepare("SELECT message FROM capital_commitments WHERE address = ?1 AND journey = 2").bind(u.address).first()).toEqual({ message: old });
    });

    it("creating the recipient's account in the same transaction: its rent is allowed, and only for that account", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const overRent = await restart(r, u, (t) => { (t.meta as any).postBalances[2] = TOKEN_ACCOUNT_RENT + 1; (t.meta as any).postBalances[0] -= 1; }, { created: true });
      expect([overRent.res.status, overRent.res.json.code]).toEqual([422, "TX_EXTRA_INSTRUCTION"]);
      const elsewhere = await restart(r, u, (t) => { (t.meta as any).preBalances[3] = 0; (t.meta as any).postBalances[3] = TOKEN_ACCOUNT_RENT; (t.meta as any).postBalances[0] -= TOKEN_ACCOUNT_RENT; });
      expect([elsewhere.res.status, elsewhere.res.json.code]).toEqual([422, "TX_EXTRA_INSTRUCTION"]);
      await nothingWritten(u, elsewhere.ch.nonce);
      expect((await restart(r, u, () => {}, { created: true })).res.status).toBe(201);
    });

    it("refuses a wrong fee as RESTART_FEE_INVALID and writes nothing", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const cases: [string, (t: Tx) => void, { amount?: bigint }?][] = [
        ["4.999999 USDC", () => {}, { amount: 4_999_999n }],
        ["5.000001 USDC", () => {}, { amount: 5_000_001n }],
        ["wrong mint", (t) => { transferOf(t).parsed.info.mint = "So11111111111111111111111111111111111111112"; }],
        ["wrong decimals", (t) => { transferOf(t).parsed.info.tokenAmount.decimals = 9; }],
        ["wrong recipient account", (t) => { transferOf(t).parsed.info.destination = OTHER.ata; ixs(t)[0].parsed.info.account = OTHER.ata; ixs(t)[0].parsed.info.wallet = OTHER.owner; }],
        ["missing transfer", (t) => { ixs(t).splice(1, 1); }],
        ["plain transfer, not transferChecked", (t) => { const x = transferOf(t); x.parsed = { type: "transfer", info: { source: x.parsed.info.source, destination: REC.ata, authority: u.address, amount: "5000000" } }; }],
        ["another authority", (t) => { transferOf(t).parsed.info.authority = OTHER.owner; }],
        ["missing account create", (t) => { ixs(t).splice(0, 1); }],
        ["two transfers", (t) => { ixs(t).splice(1, 0, transferOf(t)); }],
        ["memo before the transfer", (t) => { const [c, x, m] = ixs(t); t.transaction.message.instructions = [c, m, x]; }],
        ["balances disagree with the instruction", (t) => { t.meta.postTokenBalances[1]!.uiTokenAmount.amount = "11000000"; }],
      ];
      for (const [label, edit, opts] of cases) {
        const { ch, res } = await restart(r, u, edit, opts ?? {});
        expect([res.status, res.json.code], label).toEqual([422, "RESTART_FEE_INVALID"]);
        await nothingWritten(u, ch.nonce);
      }
    });

    it("refuses anything else that moves as TX_EXTRA_INSTRUCTION", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const sys = { program: "system", programId: SYSTEM_PROGRAM, stackHeight: null, parsed: { type: "transfer", info: { source: u.address, destination: OTHER.owner, lamports: 1 } } };
      const cases: [string, (t: Tx) => void][] = [
        ["a System transfer", (t) => { ixs(t).push(sys); }],
        ["another token balance changes", (t) => {
          t.meta.preTokenBalances.push({ ...t.meta.preTokenBalances[0]!, accountIndex: 3, owner: "x", uiTokenAmount: { ...t.meta.preTokenBalances[0]!.uiTokenAmount, amount: "5" } });
          t.meta.postTokenBalances.push({ ...t.meta.postTokenBalances[0]!, accountIndex: 3, owner: "x", uiTokenAmount: { ...t.meta.postTokenBalances[0]!.uiTokenAmount, amount: "4" } });
        }],
        ["the wallet pays more than fee and rent", (t) => { (t.meta as any).postBalances[0] -= 1; (t.meta as any).postBalances[3] += 1; }],
      ];
      for (const [label, edit] of cases) {
        const { ch, res } = await restart(r, u, edit);
        expect([res.status, res.json.code], label).toEqual([422, "TX_EXTRA_INSTRUCTION"]);
        await nothingWritten(u, ch.nonce);
      }
    });

    it("accepts ComputeBudget and Lighthouse beside the fee", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      expect((await restart(r, u, () => {}, { before: [computeUnitLimit, computeUnitPrice], after: [lighthouseAssert(REC.ata)] })).res.status).toBe(201);
    });

    it("a signature pays one restart only", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const first = await restart(r, u);
      expect(first.res.status).toBe(201);
      const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
      const res = await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: first.sig, attempt_id: ATT }, u.auth);
      expect([res.status, res.json.code]).toEqual([409, "TX_ALREADY_USED"]);
      expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address)).toBe(2);
    });

    it("RESTART_FEE_USDC_BASE_UNITS \"0\" switches the fee off and restores the T-PD-12 rule for every journey", async () => {
      const r = appWith({ ...FEE, RESTART_FEE_USDC_BASE_UNITS: "0" });
      const u = await session(r);
      await journeyOne(r, u);
      const withFee = await restart(r, u);
      expect(withFee.ch.restart_fee).toBeNull();
      expect([withFee.res.status, withFee.res.json.code]).toEqual([422, "TX_EXTRA_INSTRUCTION"]);
      const { ch, res } = await memoCommit(r, u, 5_000 * USD, true);
      expect(ch.restart_fee).toBeNull();
      expect(res.status).toBe(201);
    });

    it("the fee is fixed when the challenge is issued: a config change before the commit does not drop it", async () => {
      const r = appWith(FEE);
      const u = await session(r);
      await journeyOne(r, u);
      const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
      const off = appWith({ ...FEE, RESTART_FEE_USDC_BASE_UNITS: "0" });
      const sig = txSig();
      entries.set(sig, { status: "finalized", tx: memoTx({ sig, signer: u.address, memo: ch.json.memo, blockTime: T.now }) });
      T.now += 15;
      const res = await off.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, tx_signature: sig, attempt_id: ATT }, u.auth);
      expect([res.status, res.json.code]).toEqual([422, "RESTART_FEE_INVALID"]);
    });

    it("fails closed when the fee is on but misconfigured; a first journey is unaffected", async () => {
      // "" stands for a missing setting (BASE sets "0" for the older tests)
      for (const bad of [{ PAYMENT_RECIPIENT: "" }, { PAYMENT_RECIPIENT: "not-base58-0OIl" }, { RESTART_FEE_USDC_BASE_UNITS: "5.00" }, { RESTART_FEE_USDC_BASE_UNITS: "" }]) {
        const r = appWith({ ...FEE, ...bad });
        const u = await session(r);
        await journeyOne(r, u);
        const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
        expect([ch.status, ch.json.code], JSON.stringify(bad)).toEqual([503, "RESTART_FEE_MISCONFIGURED"]);
      }
    });

    it("a restart in the test-only message form cannot pay the fee", async () => {
      const r = appWith({ ...FEE, CAPITAL_COMMITMENT_FORM: "message" });
      const u = await session(r);
      expect((await commit(r, u, 2_500 * USD)).status).toBe(201);
      const ch = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: ATT } }, u.auth);
      const bytes = enc.encode(ch.json.message);
      const res = await r.post("/v1/paper/capital/commit", { nonce: ch.json.nonce, signed_message: b64(bytes), signature: b64(await u.sign(bytes)) }, u.auth);
      expect([res.status, res.json.code]).toEqual([422, "RESTART_FEE_INVALID"]);
    });

    describe("T-PD-17: a paid restart is never lost", () => {
      type App = ReturnType<typeof appWith>;
      /** T-PD-37: the app's attempt for this wallet (one per review); paid restarts reserve the note with it and commit with it */
      const attemptFor = (_u: Session) => ATT;
      const challenge = (r: App, u: Session, amount = 5_000 * USD) =>
        r.post("/v1/paper/capital/challenge", { amount_micro_usd: amount, restart: true, reserve: { attempt_id: attemptFor(u) } }, u.auth);
      /** a finalized fee transaction for `memo`, landed at `blockTime`, on the fake chain */
      const land = (u: Session, memo: string, blockTime: number, edit: (t: Tx) => void = () => {}) => {
        const sig = txSig();
        const tx = restartFeeTx({ sig, signer: u.address, memo, blockTime, feeAta: REC.ata, feeOwner: REC.owner });
        edit(tx);
        entries.set(sig, { status: "finalized", tx });
        return sig;
      };
      const report = (r: App, u: Session, nonce: string, sig: string) => r.post("/v1/paper/capital/commit", { nonce, tx_signature: sig, attempt_id: attemptFor(u) }, u.auth);
      const recon = (sig: string) => env.DB.prepare("SELECT address, reference, amount, reason FROM payment_reconciliation WHERE signature = ?1").bind(sig).first();
      const paid = (sig: string) => ({ signature: sig, amount: "5.00", base_units: "5000000" });
      const commitments = (u: Session) => count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1 AND journey = 2", u.address);

      it("(1) a payment that landed inside the note's window commits however late it is reported, up to 7 days", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        const ch = (await challenge(r, u)).json;
        const sig = land(u, ch.memo, T.now + 10);
        T.now = ch.expires_ts + 6 * 86_400; // reported six days after the note expired
        const again = await session(r, u);
        const res = await report(r, again, ch.nonce, sig);
        expect(res.status).toBe(201);
        expect(res.json).toMatchObject({ journey: 2, tx_signature: sig });

        const v = await session(r);
        await journeyOne(r, v);
        const old = (await challenge(r, v)).json;
        const oldSig = land(v, old.memo, T.now + 10);
        T.now = old.expires_ts + 7 * 86_400; // the 7 days are over
        const late = await report(r, await session(r, v), old.nonce, oldSig);
        expect([late.status, late.json.code]).toEqual([409, "CAPITAL_NONCE_EXPIRED"]);
      });

      it("(1) housekeeping keeps a paid challenge's terms for 7 days after expiry; a free one for 1 day as before", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        const paidCh = (await challenge(r, u)).json;
        const w = await session(r);
        const freeCh = (await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, w.auth)).json;
        const exists = (n: string) => count("SELECT COUNT(*) AS n FROM capital_nonces WHERE nonce = ?1", n);
        await runHousekeeping(env.DB, freeCh.expires_ts + 3_600 + 86_400 + 1);
        expect([await exists(freeCh.nonce), await exists(paidCh.nonce)]).toEqual([0, 1]);
        await runHousekeeping(env.DB, paidCh.expires_ts + 3_600 + 7 * 86_400 - 1);
        expect(await exists(paidCh.nonce)).toBe(1);
        await runHousekeeping(env.DB, paidCh.expires_ts + 3_600 + 7 * 86_400 + 1);
        expect(await exists(paidCh.nonce)).toBe(0);
      });

      it("(1) a payment that landed after the note expired is recorded as an unmatched fee and never commits", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        const ch = (await challenge(r, u)).json;
        const sig = land(u, ch.memo, ch.expires_ts + 5);
        T.now = ch.expires_ts + 20;
        const res = await report(r, u, ch.nonce, sig);
        expect([res.status, res.json.code, res.json.signature]).toEqual([409, "RESTART_FEE_UNMATCHED", sig]);
        expect(res.json.unmatched_fee).toEqual(paid(sig));
        expect(await recon(sig)).toEqual({ address: u.address, reference: `restart:${ch.nonce}`, amount: "5000000", reason: "RESTART_FEE_LANDED_LATE" });
        expect(await commitments(u)).toBe(0);
      });

      it("(2) competing paid receipts for one journey: one commits, the other is recorded and answered RESTART_FEE_UNMATCHED", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        // two receipts for the same note (the wallet signed twice)
        const ch = (await challenge(r, u)).json;
        const a = land(u, ch.memo, T.now + 1);
        const b = land(u, ch.memo, T.now + 2);
        T.now += 15;
        expect((await report(r, u, ch.nonce, a)).status).toBe(201);
        for (let i = 0; i < 2; i++) { // a repeat answers the same and records once
          const res = await report(r, u, ch.nonce, b);
          expect([res.status, res.json.code, res.json.signature, res.json.unmatched_fee]).toEqual([409, "RESTART_FEE_UNMATCHED", b, paid(b)]);
        }
        expect(await recon(b)).toEqual({ address: u.address, reference: `restart:${ch.nonce}`, amount: "5000000", reason: "RESTART_FEE_UNMATCHED" });
        expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation WHERE address = ?1", u.address)).toBe(1);
        expect(await env.DB.prepare("SELECT tx_signature AS s FROM capital_commitments WHERE address = ?1 AND journey = 2").bind(u.address).first()).toEqual({ s: a });
        expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1", u.address)).toBe(2);
      });

      it("(2) a receipt for an older note of the same journey, reported after another committed, is an unmatched fee", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        const first = (await challenge(r, u)).json;
        const early = land(u, first.memo, T.now + 10);
        T.now = first.expires_ts + 1;
        const second = (await challenge(r, u)).json;
        expect(second.nonce).not.toBe(first.nonce);
        const won = land(u, second.memo, T.now);
        T.now += 15;
        expect((await report(r, u, second.nonce, won)).status).toBe(201);
        // a receipt that paid nothing to the recipient keeps the old answer and records nothing
        const free = txSig();
        entries.set(free, { status: "finalized", tx: memoTx({ sig: free, signer: u.address, memo: first.memo, blockTime: first.expires_ts - 5 }) as any });
        const plain = await report(r, u, first.nonce, free);
        expect([plain.status, plain.json.code]).toEqual([409, "CAPITAL_ALREADY_COMMITTED"]);
        expect(await recon(free)).toBeNull();
        const res = await report(r, u, first.nonce, early);
        expect([res.status, res.json.code, res.json.signature]).toEqual([409, "RESTART_FEE_UNMATCHED", early]);
        expect((await recon(early))?.reason).toBe("RESTART_FEE_UNMATCHED");
      });

      it("(3) one outstanding paid challenge per wallet and journey: a new challenge returns the unexpired one", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        const one = (await challenge(r, u, 5_000 * USD)).json;
        const two = (await challenge(r, u, 7_000 * USD)).json;
        expect(two).toEqual(one); // same nonce, note, amount and fee terms
        const [x, y] = await Promise.all([challenge(r, u), challenge(r, u)]);
        expect([x.json.nonce, y.json.nonce]).toEqual([one.nonce, one.nonce]);
        expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE address = ?1 AND journey = 2", u.address)).toBe(1);
        T.now = one.expires_ts;
        const next = (await challenge(r, u, 7_000 * USD)).json;
        expect(next.nonce).not.toBe(one.nonce);
        expect(next.amount_micro_usd).toBe(7_000 * USD);
        // with the fee off, each challenge is new, as before
        const off = appWith({ ...FEE, RESTART_FEE_USDC_BASE_UNITS: "0" });
        const v = await session(off);
        await journeyOne(off, v);
        expect((await challenge(off, v)).json.nonce).not.toBe((await challenge(off, v)).json.nonce);
      });

      it("(4) the same limits as the app: network fee cap, classic Token and 6 decimals on both balances", async () => {
        const r = appWith(FEE);
        const u = await session(r);
        await journeyOne(r, u);
        const fee = (lamports: number) => (t: Tx) => { (t.meta as any).postBalances[0] -= lamports - (t.meta as any).fee; (t.meta as any).fee = lamports; };
        const bal = (list: "preTokenBalances" | "postTokenBalances", idx: number, edit: (b: any) => void) => (t: Tx) => edit((t.meta as any)[list].find((b: any) => b.accountIndex === idx));
        const refusals: [string, (t: Tx) => void][] = [
          ["network fee 105,001 lamports", fee(105_001)],
          ["recipient after: 2 decimals", bal("postTokenBalances", 2, (b) => { b.uiTokenAmount.decimals = 2; })],
          ["recipient before: 2 decimals", bal("preTokenBalances", 2, (b) => { b.uiTokenAmount.decimals = 2; })],
          ["source before: decimals missing", bal("preTokenBalances", 1, (b) => { delete b.uiTokenAmount.decimals; })],
          ["source after: Token-2022", bal("postTokenBalances", 1, (b) => { b.programId = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"; })],
          ["recipient after: token program missing", bal("postTokenBalances", 2, (b) => { delete b.programId; })],
        ];
        for (const [why, edit] of refusals) {
          const { sig, res, ch } = await restart(r, u, edit);
          expect([res.status, res.json.code], why).toEqual([422, "RESTART_FEE_INVALID"]);
          await nothingWritten(u, ch.nonce);
          // the recipient was paid: the receipt is kept for reconciliation and the app is told not to pay again
          expect(res.json.unmatched_fee, why).toEqual(paid(sig));
          expect(await recon(sig), why).toEqual({ address: u.address, reference: `restart:${ch.nonce}`, amount: "5000000", reason: "RESTART_FEE_INVALID" });
        }
        expect((await restart(r, u, fee(105_000))).res.status).toBe(201); // the app's cap itself: 5,000 base + 100,000 priority
      });

      describe("T-PD-21: a hold after an unmatched payment, and identical concurrent retries", () => {
        /** a paid receipt that is refused (extra lamports move: TX_EXTRA_INSTRUCTION) and so opens a hold */
        const refusedPaid = (t: Tx) => { (t.meta as any).postBalances[0] -= 1; (t.meta as any).postBalances[3] += 1; };
        async function held(r: App, u: Session) {
          await journeyOne(r, u);
          const ch = (await challenge(r, u)).json;
          const sig = land(u, ch.memo, T.now + 1, refusedPaid);
          T.now += 15;
          const res = await report(r, u, ch.nonce, sig);
          expect([res.status, res.json.code, res.json.unmatched_fee]).toEqual([422, "TX_EXTRA_INSTRUCTION", paid(sig)]);
          return { ch, sig };
        }
        const expectHold = (res: { status: number; json: any }, sig: string) => {
          expect([res.status, res.json.code, res.json.signature, res.json.unmatched_fee]).toEqual([409, "RESTART_FEE_UNMATCHED", sig, paid(sig)]);
          expect(res.json.nonce).toBeUndefined(); // no payable quote
          expect(res.json.restart_fee).toBeUndefined();
        };

        /** an app whose database records a restart hold for `u` right before the statement matching `when` runs (an interleaved refusal) */
        function appWithHoldBefore(when: RegExp, address: () => string, sig: string) {
          let armed = true;
          const db = new Proxy(env.DB, { get(target, prop) {
            if (prop !== "prepare") return (target as any)[prop].bind ? (target as any)[prop].bind(target) : (target as any)[prop];
            return (sql: string) => {
              const stmt = target.prepare(sql);
              if (!armed || !when.test(sql)) return stmt;
              return new Proxy(stmt, { get(st, p2) {
                if (p2 !== "bind") return (st as any)[p2].bind ? (st as any)[p2].bind(st) : (st as any)[p2];
                return (...args: unknown[]) => {
                  const bound = st.bind(...args);
                  const fire = async () => {
                    if (!armed) return;
                    armed = false;
                    await target.prepare("INSERT INTO payment_reconciliation (signature, address, reference, amount, paid_ts, reason, recorded_ts) VALUES (?1, ?2, 'restart:x', '5000000', ?3, 'TX_EXTRA_INSTRUCTION', ?3)")
                      .bind(sig, address(), T.now).run();
                  };
                  return new Proxy(bound, { get(b, p3) {
                    const f = (b as any)[p3];
                    if (p3 === "run" || p3 === "first" || p3 === "all") return async (...x: unknown[]) => { await fire(); return f.apply(b, x); };
                    return typeof f === "function" ? f.bind(b) : f;
                  } });
                };
              } });
            };
          } });
          return appWith({ ...FEE, DB: db as any });
        }

        describe("T-PD-37 finding 1: one signing attempt per wallet and journey", () => {
          const reserve = (r: App, u: Session, attempt_id: string) =>
            r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id } }, u.auth);
          const commitWith = (r: App, u: Session, nonce: string, sig: string, attempt_id?: string) =>
            r.post("/v1/paper/capital/commit", { nonce, tx_signature: sig, ...(attempt_id ? { attempt_id } : {}) }, u.auth);
          const A = "attempt_aaaaaaaaaaaa", B = "attempt_bbbbbbbbbbbb";

          it("concurrent reserving challenges: exactly one succeeds, the rest answer RESTART_SIGNING_IN_PROGRESS", async () => {
            const r = appWith(FEE);
            const u = await session(r);
            await journeyOne(r, u);
            const ids = ["attempt_concurrent_1", "attempt_concurrent_2", "attempt_concurrent_3", "attempt_concurrent_4"];
            const all = await Promise.all(ids.map((id) => reserve(r, u, id)));
            expect(all.filter((x) => x.status === 200)).toHaveLength(1);
            for (const x of all.filter((y) => y.status !== 200)) {
              expect([x.status, x.json.code]).toEqual([409, "RESTART_SIGNING_IN_PROGRESS"]);
              expect(x.json.nonce).toBeUndefined();
              expect(x.json.retry_after_s).toBeGreaterThan(0);
            }
          });

          it("deterministically: B is refused while A holds the note; A may refresh; B takes over only after 600 s with nothing reported", async () => {
            const r = appWith(FEE);
            const u = await session(r);
            await journeyOne(r, u);
            const a = await reserve(r, u, A);
            expect(a.status).toBe(200);
            const b = await reserve(r, u, B);
            expect([b.status, b.json.code, b.json.retry_after_s]).toEqual([409, "RESTART_SIGNING_IN_PROGRESS", 600]);
            expect((await reserve(r, u, A)).json.nonce).toBe(a.json.nonce); // the same attempt refreshes its note
            T.now += 599;
            expect((await reserve(r, u, B)).status).toBe(409);
            T.now += 2;
            const taken = await reserve(r, u, B);
            expect([taken.status, taken.json.nonce]).toEqual([200, a.json.nonce]);
            expect((await reserve(r, u, A)).status).toBe(409); // A lost it
          });

          it("a reported transaction keeps the reservation past 600 s; the commit must carry the holding attempt", async () => {
            const r = appWith(FEE);
            const u = await session(r);
            await journeyOne(r, u);
            const a = (await reserve(r, u, A)).json;
            const sig = land(u, a.memo, T.now + 1);
            T.now += 15;
            // no attempt, or another attempt: refused; this paid receipt is kept as unmatched (a hold), never dropped
            const wrong = await commitWith(r, u, a.nonce, sig, B);
            expect([wrong.status, wrong.json.code]).toEqual([409, "RESTART_FEE_UNMATCHED"]);
            expect(await commitments(u)).toBe(0); // no journey 2
          });

          it("the holding attempt commits; a report fixes the reservation so it does not lapse", async () => {
            const r = appWith(FEE);
            const u = await session(r);
            await journeyOne(r, u);
            const a = (await reserve(r, u, A)).json;
            const pending = land(u, a.memo, T.now + 1, () => {}); // reported while not yet final
            T.now += 15;
            const noAttempt = await commitWith(r, u, a.nonce, "1".repeat(64));
            expect([noAttempt.status, noAttempt.json.code]).toEqual([409, "RESTART_SIGNING_IN_PROGRESS"]);
            const ok = await commitWith(r, u, a.nonce, pending, A);
            expect(ok.status).toBe(201);
            expect(await commitments(u)).toBe(1); // journey 2 granted once
          });

          it("reported but unresolved: B cannot take the note even after 600 s", async () => {
            const r = appWith(FEE);
            const u = await session(r);
            await journeyOne(r, u);
            const a = (await reserve(r, u, A)).json;
            await env.DB.prepare("UPDATE capital_nonces SET reported_ts = ?2 WHERE nonce = ?1").bind(a.nonce, T.now).run(); // an uncertain send
            T.now += 700; // past 600 s, inside the note's lifetime
            const b = await reserve(r, u, B);
            expect([b.status, b.json.code]).toEqual([409, "RESTART_SIGNING_IN_PROGRESS"]);
          });

          it("journey 1 is unaffected: reserve is ignored and no attempt is needed", async () => {
            const r = appWith(FEE);
            const u = await session(r);
            const first = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD, reserve: { attempt_id: A } }, u.auth);
            expect([first.status, first.json.restart_fee]).toEqual([200, null]);
            await journeyOne(r, u);
            const bad = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 5_000 * USD, restart: true, reserve: { attempt_id: "short" } }, u.auth);
            expect(bad.status).toBe(400);
          });
        });

        it("T-PD-30 finding 1: a refusal recorded between the hold read and the quote insert yields the held receipt, not a payable note", async () => {
          let who = "";
          const r = appWithHoldBefore(/INSERT INTO capital_nonces[\s\S]*WHERE NOT EXISTS/, () => who, "HoldSig1111111111111111111111111111111111111111111111");
          const u = await session(r);
          who = u.address;
          await journeyOne(r, u);
          const res = await challenge(r, u);
          expect([res.status, res.json.code, res.json.signature]).toEqual([409, "RESTART_FEE_UNMATCHED", "HoldSig1111111111111111111111111111111111111111111111"]);
          expect(res.json.nonce).toBeUndefined();
          expect(res.json.restart_fee).toBeUndefined();
          expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE address = ?1 AND journey = 2", u.address)).toBe(0);
        });

        it("T-PD-30 finding 1: an outstanding quote is not re-returned once a hold opens, even if the hold lands between the reads", async () => {
          let who = "";
          const sig = "HoldSig2222222222222222222222222222222222222222222222";
          const r = appWithHoldBefore(/FROM capital_nonces WHERE address = \?2 AND journey = \?3 AND used_ts IS NULL/, () => who, sig);
          const plain = appWith(FEE);
          const u = await session(plain);
          await journeyOne(plain, u);
          const first = await challenge(plain, u); // an outstanding payable quote
          expect([first.status, typeof first.json.nonce]).toEqual([200, "string"]);
          who = u.address;
          const again = await challenge(r, await session(r, u)); // the hold lands after the insert, before the read
          expect([again.status, again.json.code, again.json.signature]).toEqual([409, "RESTART_FEE_UNMATCHED", sig]);
          expect(again.json.nonce).toBeUndefined();
        });

        it("P1.1 an open hold blocks a new challenge, also after the nonce expires; journey 1 is unaffected", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          const { ch, sig } = await held(r, u);
          expectHold(await challenge(r, u), sig);
          expectHold(await challenge(r, u, 7_000 * USD), sig);
          T.now = ch.expires_ts + 10;
          expectHold(await challenge(r, await session(r, u)), sig);
          T.now = ch.expires_ts + 8 * 86_400; // past the nonce's 7-day retention: the hold does not depend on the nonce
          await runHousekeeping(env.DB, T.now);
          expect(await count("SELECT COUNT(*) AS n FROM capital_nonces WHERE nonce = ?1", ch.nonce)).toBe(0);
          expectHold(await challenge(r, await session(r, u)), sig);
          // journey 1 of another wallet: free, as before
          const w = await session(r);
          const first = await r.post("/v1/paper/capital/challenge", { amount_micro_usd: 2_500 * USD }, w.auth);
          expect([first.status, first.json.restart_fee]).toEqual([200, null]);
          await journeyOne(r, w);
        });

        it("P1.1 an open hold blocks a second distinct receipt: no journey is granted, and that receipt is kept too", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          const { ch, sig } = await held(r, u);
          const second = land(u, ch.memo, T.now, () => {}); // a valid 5 USDC receipt for the same note
          T.now += 15;
          expectHold(await report(r, u, ch.nonce, second), sig);
          expect(await commitments(u)).toBe(0);
          expect(await recon(second)).toEqual({ address: u.address, reference: `restart:${ch.nonce}`, amount: "5000000", reason: "RESTART_FEE_HELD" });
          expectHold(await report(r, u, ch.nonce, sig), sig); // the held receipt itself never grants either
          expect(await commitments(u)).toBe(0);
        });

        it("P1.1 reconciliation releases the hold", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          await held(r, u);
          await reconcile(u);
          const ch = await challenge(r, u);
          expect([ch.status, ch.json.restart_fee?.amount]).toEqual([200, "5.00"]);
          const sig = land(u, ch.json.memo, T.now);
          T.now += 15;
          expect((await report(r, u, ch.json.nonce, sig)).status).toBe(201);
          expect(await commitments(u)).toBe(1);
        });

        it("P1.1 a hold that opens while another receipt is being verified stops that grant", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          await journeyOne(r, u);
          const ch = (await challenge(r, u)).json;
          const bad = land(u, ch.memo, T.now + 1, refusedPaid);
          const good = land(u, ch.memo, T.now + 2);
          T.now += 15;
          const [x, y] = await Promise.all([report(r, u, ch.nonce, bad), report(r, u, ch.nonce, good)]);
          expect(x.json.code).toBe("TX_EXTRA_INSTRUCTION");
          // either the good receipt won before the hold (one grant, and the refused one is held), or the hold came first (no grant)
          const grants = await commitments(u);
          expect(grants === 1 ? y.status : y.json.code).toBe(grants === 1 ? 201 : "RESTART_FEE_UNMATCHED");
          expect(await count("SELECT COUNT(*) AS n FROM capital_commitments WHERE address = ?1 AND journey > 2", u.address)).toBe(0);
        });

        it("P1.1 a hold recorded while a receipt is being verified stops its grant (checked in the write itself)", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          await journeyOne(r, u);
          const ch = (await challenge(r, u)).json;
          const good = land(u, ch.memo, T.now);
          const other = txSig();
          // the hold appears after the commit's own hold check, while the chain is read
          const entry = entries.get(good)!;
          let armed = true;
          entries.set(good, { status: entry.status, get tx() {
            if (armed) {
              armed = false;
              void env.DB.prepare("INSERT INTO payment_reconciliation (signature, address, reference, amount, paid_ts, reason, recorded_ts) VALUES (?1,?2,?3,'5000000',?4,'TX_EXTRA_INSTRUCTION',?4)")
                .bind(other, u.address, `restart:${ch.nonce}`, T.now).run();
            }
            return entry.tx;
          } } as any);
          T.now += 15;
          const res = await report(r, u, ch.nonce, good);
          expectHold(res, other);
          expect(await commitments(u)).toBe(0);
          expect((await recon(good))?.reason).toBe("RESTART_FEE_HELD");
        });

        it("P1.2 a signature that granted a journey never gets a reconciliation row", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          await journeyOne(r, u);
          const ch = (await challenge(r, u)).json;
          const sig = land(u, ch.memo, T.now);
          T.now += 15;
          expect((await report(r, u, ch.nonce, sig)).status).toBe(201);
          await keepReceipt(env.DB, u.address, ch.nonce, sig, { blockTime: T.now } as any, 5_000_000n, "RESTART_FEE_UNMATCHED", T.now);
          expect(await recon(sig)).toBeNull();
        });

        it("P1.2 two concurrent commits of the same signature both succeed: one grant, no reconciliation row", async () => {
          for (let round = 0; round < 3; round++) {
            const r = appWith(FEE);
            const u = await session(r);
            await journeyOne(r, u);
            const ch = (await challenge(r, u)).json;
            const sig = land(u, ch.memo, T.now);
            T.now += 15;
            const both = await Promise.all([report(r, u, ch.nonce, sig), report(r, u, ch.nonce, sig)]);
            expect(both.map((b) => [b.status, b.json.journey, b.json.tx_signature])).toEqual([[201, 2, sig], [201, 2, sig]]);
            expect(await commitments(u)).toBe(1);
            expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation WHERE address = ?1", u.address)).toBe(0);
            expect((await challenge(r, u)).status).toBe(200); // no hold
          }
        });

        it("P1.2 a different signature that lost the race is told the current journey, and only it is recorded", async () => {
          const r = appWith(FEE);
          const u = await session(r);
          await journeyOne(r, u);
          const ch = (await challenge(r, u)).json;
          const a = land(u, ch.memo, T.now + 1);
          const b = land(u, ch.memo, T.now + 2);
          T.now += 15;
          const res = await Promise.all([report(r, u, ch.nonce, a), report(r, u, ch.nonce, b)]);
          const won = res.findIndex((x) => x.status === 201);
          expect(won).toBeGreaterThanOrEqual(0);
          const [winSig, loseSig] = won === 0 ? [a, b] : [b, a];
          const lost = res[1 - won]!;
          expect([lost.status, lost.json.code, lost.json.signature, lost.json.current_journey]).toEqual([409, "RESTART_FEE_UNMATCHED", loseSig, 2]);
          expect(await recon(winSig)).toBeNull();
          expect((await recon(loseSig))?.reason).toBe("RESTART_FEE_UNMATCHED");
          expect(await commitments(u)).toBe(1);
        });
      });
    });
  });

  it("every account read carries the journey number", async () => {
    const r = appWith(PROD);
    const u = await session(r);
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.journey).toBeNull();
    expect((await r.send("/v1/paper/capital", { headers: u.auth })).json.journey).toBeNull();
    expect((await summaries(r, u)).current_journey).toBeNull();
    await memoCommit(r, u, 2_500 * USD);
    expect((await r.send("/v1/paper/portfolio", { headers: u.auth })).json.journey).toBe(1);
    expect((await r.send("/v1/paper/capital", { headers: u.auth })).json.journey).toBe(1);
    expect((await summaries(r, u)).current_journey).toBe(1);
    const j = await r.send("/v1/paper/journeys", { headers: u.auth });
    expect(j.headers.get("cache-control")).toBe("private, no-store");
    expect((await r.send("/v1/paper/journeys")).status).toBe(401);
  });
});
