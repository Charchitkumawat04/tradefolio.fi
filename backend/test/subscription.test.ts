// T-PD-03 part B: a 30-day entitlement granted only after the backend has verified a USDC payment on Solana.
// Every address here is a label-derived fixture; the RPC is fake; nothing reaches a network.
import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { runHousekeeping } from "../src/lib/limits.ts";
import { associatedTokenAddress } from "../src/lib/solana.ts";
import { b64, H, newWallet, resetDb } from "./helpers.ts";
import { ATA_VECTORS, computeUnitLimit, computeUnitPrice, type Entry, FAKE_RPC_URL, fakeRpc, fixtureAddress, lighthouseAssert, type RpcControl, TOKEN_2022, tokenPayTx, txSig, USDC_MINT } from "./solana-fixtures.ts";

const enc = new TextEncoder();
const DAY = 86_400;
const T = { now: H + 600 };
const REC = ATA_VECTORS.recipient;
const OTHER = ATA_VECTORS["other-recipient"];
const VARS = {
  PAYMENTS_ENABLED: "true", PAYMENT_RECIPIENT: REC.owner, PAYMENT_MINT: USDC_MINT, PAYMENT_AMOUNT: "12000000", PAYMENT_DECIMALS: "6", PAYMENT_TOKEN_SYMBOL: "USDC",
  PAYMENT_MAX_AGE_S: String(DAY), SOLANA_RPC_URL: FAKE_RPC_URL, SUBSCRIPTION_ALLOWLIST: "",
};

let entries: Map<string, Entry>;
let control: RpcControl;
let rpc: ReturnType<typeof fakeRpc>;

function appWith(vars: Record<string, string> = {}) {
  const a = createApp({ now: () => T.now, fetch: rpc.fn });
  const e = { ...env, ...VARS, ...vars } as any;
  const send = async (path: string, init?: RequestInit) => {
    const res = await a.request(path, init, e);
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null, headers: res.headers };
  };
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    send(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { send, post };
}
type R = ReturnType<typeof appWith>;

/** Sign in (a fresh wallet, or the same wallet again after a session expired). */
async function session(r: R = appWith(), existing?: Awaited<ReturnType<typeof newWallet>>) {
  const w = existing ?? (await newWallet());
  const ch = (await r.post("/v1/auth/challenge", { address: w.address })).json;
  const bytes = enc.encode(ch.message);
  const v = await r.post("/v1/auth/verify", { address: w.address, nonce: ch.nonce, signed_message: b64(bytes), signature: b64(await w.sign(bytes)) });
  expect(v.status).toBe(200);
  return { ...w, auth: { authorization: `Bearer ${v.json.token}` } };
}
type Session = Awaited<ReturnType<typeof session>>;

const instructions = (r: R, u: Session) => r.send("/v1/subscription/payment-instructions", { headers: u.auth });
const entitlement = (r: R, u: Session) => r.send("/v1/subscription", { headers: u.auth });
const verify = (r: R, u: Session, signature: unknown) => r.post("/v1/subscription/verify", { signature }, u.auth);
const count = async (sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<{ n: number }>())!.n;

/** Fetch instructions, put a matching finalized payment on the fake chain (overridable), and return its signature. */
async function payment(r: R, u: Session, over: Partial<Parameters<typeof tokenPayTx>[0]> & { status?: Entry["status"] } = {}) {
  const ins = (await instructions(r, u)).json;
  const sig = txSig();
  const { status, ...txOver } = over;
  entries.set(sig, {
    status: status === undefined ? "finalized" : status,
    tx: tokenPayTx({ sig, payer: u.address, dstAta: REC.ata, dstOwner: REC.owner, mint: USDC_MINT, amount: 12_000_000n, memos: [ins.memo], blockTime: T.now - 20, ...txOver }),
  });
  return { ins, sig };
}

beforeEach(async () => {
  await resetDb();
  T.now = H + 600;
  entries = new Map();
  control = { fail: null };
  rpc = fakeRpc(entries, control);
});

describe("RPC trust (T-PD-05 finding 3)", () => {
  const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
  let uniq = 0;
  /** A second fake endpoint with its own chain view; requests are routed by URL. */
  function twoEndpoints() {
    const second = `https://second-${++uniq}.rpc.invalid`;
    const entries2 = new Map<string, Entry>();
    const rpc2 = fakeRpc(entries2, { fail: null });
    const first = rpc;
    rpc = { calls: first.calls, fn: ((input: RequestInfo | URL, init?: RequestInit) => (String(input) === second ? rpc2.fn(input, init) : first.fn(input, init))) as typeof fetch };
    return { second, entries2, rpc2 };
  }
  const paid = () => count("SELECT COUNT(*) AS n FROM subscription_payments");

  it("refuses an endpoint that does not serve mainnet; only a confirmed match is cached", async () => {
    const r = appWith({ SOLANA_RPC_URL: `https://wrong-cluster-${++uniq}.rpc.invalid` });
    const u = await session(r);
    const p = await payment(r, u);
    control.genesis = DEVNET_GENESIS;
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([503, "RPC_UNAVAILABLE"]);
    expect(rpc.calls.map((c) => c.method)).toEqual(["getGenesisHash"]); // nothing else was asked
    expect(await paid()).toBe(0);
    control.genesis = undefined;
    expect((await verify(r, u, p.sig)).status).toBe(200);
    const q = await payment(r, u);
    const before = rpc.calls.filter((c) => c.method === "getGenesisHash").length;
    await verify(r, u, q.sig);
    expect(rpc.calls.filter((c) => c.method === "getGenesisHash").length).toBe(before); // cached after the match
  });

  it("a second endpoint must be https and differ from the first, or payments fail closed", async () => {
    // QAS recheck P2: compared by parsed origin, so a trailing slash, a path, a query or letter case is the same endpoint
    for (const bad of ["http://second.rpc.invalid", FAKE_RPC_URL, "not a url", `${FAKE_RPC_URL}/`, `${FAKE_RPC_URL}/v1?key=x`, FAKE_RPC_URL.toUpperCase().replace("HTTPS", "https"), "https://user:pw@rpc.fixture.invalid"]) {
      const r = appWith({ SOLANA_RPC_URL_2: bad });
      const u = await session(r);
      const res = await instructions(r, u);
      expect([res.status, res.json.code]).toEqual([503, "PAYMENTS_MISCONFIGURED"]);
    }
  });

  it("grants only when both endpoints agree, and checks the second one's cluster too", async () => {
    const { second, entries2, rpc2 } = twoEndpoints();
    const r = appWith({ SOLANA_RPC_URL_2: second });
    const u = await session(r);
    const p = await payment(r, u);
    entries2.set(p.sig, entries.get(p.sig)!);
    expect((await verify(r, u, p.sig)).status).toBe(200);
    expect(rpc2.calls.map((c) => c.method)).toEqual(["getGenesisHash", "getSignatureStatuses", "getTransaction"]);
  });

  for (const [label, skew] of [
    ["the status (the second endpoint has not seen it)", (_e: Entry) => undefined],
    ["the slot", (e: Entry) => { const t = JSON.parse(JSON.stringify(e.tx)); t.slot += 1; return { ...e, tx: t }; }],
    ["an effect (a lamport balance)", (e: Entry) => { const t = JSON.parse(JSON.stringify(e.tx)); t.meta.postBalances[0] -= 1; return { ...e, tx: t }; }],
  ] as const) {
    it(`a disagreement on ${label} grants nothing, is recorded, and leaves the intent usable`, async () => {
      const { second, entries2 } = twoEndpoints();
      const r = appWith({ SOLANA_RPC_URL_2: second });
      const u = await session(r);
      const p = await payment(r, u);
      const other = skew(entries.get(p.sig)!);
      if (other) entries2.set(p.sig, other);
      const v = await verify(r, u, p.sig);
      expect([v.status, v.json.code]).toEqual([503, "RPC_DISAGREEMENT"]);
      expect(await paid()).toBe(0);
      expect((await entitlement(r, u)).json.active).toBe(false);
      const rec = await env.DB.prepare("SELECT signature, purpose, address, seen FROM rpc_disagreements").all<any>();
      expect(rec.results).toEqual([{ signature: p.sig, purpose: "payment", address: u.address, seen: 1 }]);
      const row = await env.DB.prepare("SELECT * FROM rpc_disagreements").first<Record<string, unknown>>();
      expect(JSON.stringify(row)).not.toContain(".rpc.invalid"); // no endpoint URL is stored
      entries2.set(p.sig, entries.get(p.sig)!); // the endpoints converge
      expect((await verify(r, u, p.sig)).status).toBe(200);
    });
  }
});

describe("T-PD-05 addendum: rate-limited RPC and unsupported transaction versions", () => {
  for (const kind of ["http", "rpc"] as const) {
    it(`retries a rate limit (${kind === "http" ? "HTTP 429" : "error -32005"}) at most twice inside the request, then answers 503 RPC_UNAVAILABLE`, async () => {
      const r = appWith();
      const u = await session(r);
      const p = await payment(r, u);
      const lookups = () => rpc.calls.filter((c) => c.method !== "getGenesisHash").length;
      control.limitKind = kind;
      control.limited = 2; // two refusals, then an answer: granted within the same request
      const t0 = Date.now();
      expect((await verify(r, u, p.sig)).status).toBe(200);
      expect(Date.now() - t0).toBeLessThan(2000);
      const q = await payment(r, u);
      const before = lookups();
      control.limited = 3; // three refusals in a row: the bounded retry gives up
      const t1 = Date.now();
      const v = await verify(r, u, q.sig);
      expect([v.status, v.json.code]).toEqual([503, "RPC_UNAVAILABLE"]);
      expect(Date.now() - t1).toBeLessThan(2000);
      expect(lookups() - before).toBe(3); // one call and two retries, no more
      expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(1);
      expect((await verify(r, u, q.sig)).status).toBe(200); // the intent is still usable
    });
  }

  it("a version 1 payment is a final 422 TX_VERSION_UNSUPPORTED: nothing granted, recorded for reconciliation, no retry loop", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    entries.get(p.sig)!.version1 = true;
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([422, "TX_VERSION_UNSUPPORTED"]);
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
    expect((await entitlement(r, u)).json.active).toBe(false);
    expect(await env.DB.prepare("SELECT signature, address, reason FROM payment_reconciliation").all()).toMatchObject({ results: [{ signature: p.sig, address: u.address, reason: "TX_VERSION_UNSUPPORTED" }] });
    expect(rpc.calls.filter((c) => c.method === "getTransaction")).toHaveLength(1); // a final answer is not retried
    expect((await verify(r, u, p.sig)).json.code).toBe("TX_VERSION_UNSUPPORTED"); // stable, and recorded once
    expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation")).toBe(1);
  });
});

describe("T-PD-10 F2: a real payment is never refused for good without a record", () => {
  const recon = () => env.DB.prepare("SELECT signature, address, reason, amount, paid_ts FROM payment_reconciliation ORDER BY recorded_ts, signature").all<any>().then((x) => x.results);

  it("a payment that landed inside its intent is accepted however late it is reported, while the intent is retained", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u); // lands inside the intent, 20 s before now
    T.now += 6 * DAY + 23 * 3600; // reported 6 days 23 hours later (the app or the backend was unreachable)
    await runHousekeeping(env.DB, T.now); // the intent is still retained
    const v = await verify(r, await session(r, u), p.sig);
    expect(v.status).toBe(200);
    expect(v.json).toMatchObject({ active: true, until_ts: T.now + 30 * DAY, signature: p.sig });
    expect(await recon()).toEqual([]);
  });

  it("after the 7-day retention the intent is gone: refused before any RPC call, as before", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    T.now += 7 * DAY + 60;
    await runHousekeeping(env.DB, T.now);
    const s2 = await session(r, u);
    const calls = rpc.calls.length;
    expect((await verify(r, s2, p.sig)).json.code).toBe("REFERENCE_MISSING");
    expect(rpc.calls.length).toBe(calls);
  });

  it("every final refusal after a credit into the recipient's account was seen is recorded once, with its code", async () => {
    const r = appWith();
    const other = await fixtureAddress("someone-else");
    const cases: [string, Parameters<typeof payment>[2]][] = [
      ["REFERENCE_EXPIRED", { blockTime: T.now + DAY + 10 }], // landed after the intent expired
      ["TX_TOO_OLD", { blockTime: T.now - 3600 }], // landed before the intent was issued
      ["AMOUNT_TOO_LOW", { amount: 1_000_000n }],
      ["WRONG_PAYER", { authority: other }],
      ["REFERENCE_MISSING", { memos: [] }],
    ];
    const expected: any[] = [];
    for (const [code, over] of cases) {
      T.now = H + 600;
      let u = await session(r);
      const p = await payment(r, u, over);
      if (code === "REFERENCE_EXPIRED") { T.now += DAY + 60; u = await session(r, u); }
      const v = await verify(r, u, p.sig);
      expect([v.status, v.json.code], code).toEqual([422, code]);
      expect((await verify(r, u, p.sig)).json.code, code).toBe(code); // the same answer again, recorded once
      const tx = entries.get(p.sig)!.tx as any;
      expected.push({ signature: p.sig, address: u.address, reason: code, amount: String(over?.amount ?? 12_000_000n), paid_ts: tx.blockTime });
    }
    const rows = await recon();
    expect(rows).toHaveLength(cases.length);
    for (const e of expected) expect(rows).toContainEqual(e);
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
  });

  it("records nothing when no credit into the recipient's account was seen, or the answer is retryable", async () => {
    const r = appWith();
    const cases: [string, Parameters<typeof payment>[2]][] = [
      ["TX_FAILED", { err: { InstructionError: [0, { Custom: 1 }] } }],
      ["WRONG_RECIPIENT", { dstAta: OTHER.ata, dstOwner: OTHER.owner }],
      ["TX_NOT_FINALIZED", { status: "confirmed" }],
      ["TX_NOT_FOUND", { status: null }],
    ];
    for (const [code, over] of cases) {
      const u = await session(r);
      const p = await payment(r, u, over);
      expect((await verify(r, u, p.sig)).json.code, code).toBe(code);
    }
    expect(await recon()).toEqual([]);
  });
});

describe("QAS recheck P1.1: a refusal reconciles against the intent's own terms across a change of recipient", () => {
  for (const form of ["memo", "reference"] as const) {
    it(`found by ${form}: a late payment to the old recipient is recorded once and grants nothing`, async () => {
      const r = appWith(); // recipient A
      const u = await session(r);
      const p = await payment(r, u, { blockTime: T.now + DAY + 1 }); // lands one second after the intent expired
      T.now += DAY + 60;
      const r2 = appWith({ PAYMENT_RECIPIENT: OTHER.owner }); // the configuration now names recipient B
      const s = await session(r2, u);
      const send = () => (form === "memo" ? verify(r2, s, p.sig) : r2.post("/v1/subscription/verify", { signature: p.sig, reference: p.ins.reference }, s.auth));
      for (let i = 0; i < 2; i++) {
        const v = await send();
        expect([v.status, v.json.code]).toEqual([422, "REFERENCE_EXPIRED"]);
      }
      const rows = (await env.DB.prepare("SELECT signature, address, reference, reason, amount FROM payment_reconciliation").all()).results;
      expect(rows).toEqual([{ signature: p.sig, address: u.address, reference: p.ins.reference, reason: "REFERENCE_EXPIRED", amount: "12000000" }]);
      expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
    });

    it(`found by ${form}: an in-window payment to the old recipient still grants after the change`, async () => {
      const r = appWith();
      const u = await session(r);
      const p = await payment(r, u);
      const r2 = appWith({ PAYMENT_RECIPIENT: OTHER.owner });
      const v = form === "memo" ? await verify(r2, u, p.sig) : await r2.post("/v1/subscription/verify", { signature: p.sig, reference: p.ins.reference }, u.auth);
      expect(v.status).toBe(200);
      expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation")).toBe(0);
    });
  }
});

describe("QAS recheck P1.2: the payment window, both boundaries", () => {
  it("a block time ahead of the backend clock is retryable and consumes nothing; it grants once backend time catches up", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u, { blockTime: T.now + 1 });
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([409, "TX_NOT_FINALIZED"]);
    expect(await count("SELECT COUNT(*) AS n FROM payment_references WHERE used_signature IS NOT NULL")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
    T.now += 1; // block time == backend time: accepted
    expect((await verify(r, u, p.sig)).status).toBe(200);
  });

  it("lower bound: issue time minus 120 s is accepted, one second earlier is TX_TOO_OLD", async () => {
    const r = appWith();
    for (const [skew, status] of [[120, 200], [121, 422]] as const) {
      const u = await session(r);
      const p = await payment(r, u, { blockTime: T.now - skew }); // the intent is issued at T.now
      const v = await verify(r, u, p.sig);
      expect(v.status, `-${skew}`).toBe(status);
      if (status === 422) expect(v.json.code).toBe("TX_TOO_OLD");
    }
  });

  it("upper bound: exactly the intent's expiry is accepted, one second later is REFERENCE_EXPIRED", async () => {
    for (const [late, status] of [[0, 200], [1, 422]] as const) {
      T.now = H + 600;
      const r = appWith();
      let u = await session(r);
      const p = await payment(r, u, { blockTime: p0(T.now) + late });
      T.now += DAY + 5;
      u = await session(r, u);
      const v = await verify(r, u, p.sig);
      expect(v.status, `+${late}`).toBe(status);
      if (status === 422) expect(v.json.code).toBe("REFERENCE_EXPIRED");
    }
    function p0(issued: number) { return issued + DAY; } // expires_ts = issue + PAYMENT_MAX_AGE_S
  });

  it("no RPC call follows a redirect (QAS recheck P2), and a redirect answer is a retryable 503", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    control.fail = "redirect";
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([503, "RPC_UNAVAILABLE"]);
    control.fail = null;
    expect((await verify(r, u, p.sig)).status).toBe(200);
    expect(rpc.calls.length).toBeGreaterThan(0);
    expect(rpc.calls.every((c) => c.redirect === "manual")).toBe(true);
  });
});

describe("T-PD-12: a wallet that adds ComputeBudget and Lighthouse instructions (Phantom)", () => {
  const phantom = { before: [computeUnitLimit, computeUnitPrice], after: [lighthouseAssert(REC.ata)] };

  it("accepts the single top-level transfer beside the idempotent ATA create, the memo, ComputeBudget and Lighthouse", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u, phantom); // the fixture creates the recipient's account with createIdempotent
    const ixs = (entries.get(p.sig)!.tx as any).transaction.message.instructions.map((i: any) => i.programId);
    expect(new Set(ixs).size).toBe(5); // ComputeBudget, ATA, Token, Memo, Lighthouse
    const v = await verify(r, u, p.sig);
    expect(v.status).toBe(200);
    expect(await env.DB.prepare("SELECT amount FROM subscription_payments WHERE signature = ?1").bind(p.sig).first()).toEqual({ amount: "12000000" });
  });

  it("attributes by the same rules: a short amount, a CPI transfer and two transfers are still refused", async () => {
    const r = appWith();
    for (const [over, code] of [[{ amount: 1_000_000n }, "AMOUNT_TOO_LOW"], [{ cpi: true }, "TRANSFER_NOT_TOP_LEVEL"], [{ twice: true }, "AMBIGUOUS_PAYMENT"]] as const) {
      const u = await session(r);
      const p = await payment(r, u, { ...phantom, ...over });
      expect((await verify(r, u, p.sig)).json.code, code).toBe(code);
    }
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
  });
});

describe("separate verify and read budgets (T-PD-05, review P2)", () => {
  it("an exhausted instructions budget never delays verifying a payment already made", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    let last = 0;
    for (let i = 0; i < 25 && last !== 429; i++) last = (await r.send(`/v1/subscription/payment-instructions?reference=${p.ins.reference}`, { headers: u.auth })).status;
    expect(last).toBe(429);
    expect((await verify(r, u, p.sig)).status).toBe(200);
  });

  it("authenticated reads have a bounded per-wallet budget", async () => {
    const r = appWith();
    const u = await session(r);
    const codes: number[] = [];
    for (let i = 0; i < 121; i++) codes.push((await entitlement(r, u)).status);
    expect(codes.slice(0, 120).every((c) => c === 200)).toBe(true);
    expect(codes[120]).toBe(429);
    expect((await verify(r, u, "1".repeat(64))).status).not.toBe(429); // reads and verification do not share a budget
  });
});

describe("associated token account derivation", () => {
  it("matches vectors computed independently with @solana/addresses", async () => {
    for (const v of Object.values(ATA_VECTORS)) expect(await associatedTokenAddress(v.owner, USDC_MINT)).toBe(v.ata);
    expect(await fixtureAddress("recipient")).toBe(REC.owner);
  });

  it("matches synthetic vectors for the classic token and Token-2022 programs (QAS recheck P2: no real wallet in this file)", async () => {
    // Computed independently with @solana/kit getProgramDerivedAddress, owner fixtureAddress("synthetic-taker"). The program ids
    // themselves are pinned against the app's swap code in "uses the real Memo and associated-token program ids".
    const owner = await fixtureAddress("synthetic-taker");
    expect(owner).toBe("FZ7VBqtrGE9hPeBJhDU79C2Ndz5onWvxJR64krZDGJSM");
    expect(await associatedTokenAddress(owner, USDC_MINT)).toBe("GxJ8hohg54juS9b2Nj4zK88bJGQA8xm82Qk8RBkY8Kx8");
    expect(await associatedTokenAddress(owner, USDC_MINT, TOKEN_2022)).toBe("Fa3XJfMDgTp9oZ7sPZKVDz6WTMcxwc1JikCeAq9XyKnv");
  });

  it("uses the real program ids (Memo v1 and v2, Associated Token Account)", async () => {
    const s = await import("../src/lib/solana.ts");
    expect([...s.MEMO_PROGRAMS].sort()).toEqual(["Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo", "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"]);
    expect(s.ASSOCIATED_TOKEN_PROGRAM).toBe("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL");
    expect(s.TOKEN_PROGRAM).toBe("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  });
});

describe("production configuration (wrangler.toml)", () => {
  it("ships payments on, the memo transaction required, 12 USDC, and no recipient or allow-list in the file", () => {
    const e = env as any;
    expect(e.PAYMENTS_ENABLED).toBe("true");
    expect(e.CAPITAL_COMMITMENT_FORM).toBe("memo_tx");
    expect(e.PAYMENT_MINT).toBe(USDC_MINT);
    expect(e.PAYMENT_AMOUNT).toBe("12000000");
    expect(e.PAYMENT_DECIMALS).toBe("6");
    expect(e.PAYMENT_RECIPIENT).toBeUndefined();
    expect(e.SUBSCRIPTION_ALLOWLIST).toBeUndefined();
  });
});

describe("payments switched off", () => {
  it("instructions and verify say not open yet; entitlement is inactive unless allow-listed", async () => {
    const r = appWith({ PAYMENTS_ENABLED: "false" });
    const u = await session(r);
    for (const res of [await instructions(r, u), await verify(r, u, txSig())]) {
      expect(res.status).toBe(403);
      expect(res.json.code).toBe("PAYMENTS_NOT_OPEN");
      expect(res.json.message).toMatch(/not open yet/i);
    }
    expect(rpc.calls).toHaveLength(0);
    expect((await entitlement(r, u)).json).toEqual({ address: u.address, active: false, until_ts: null, source: null, payments_open: false });
    const listed = appWith({ PAYMENTS_ENABLED: "false", SUBSCRIPTION_ALLOWLIST: ` not-an-address, ${u.address} ` });
    const e = await entitlement(listed, u);
    expect(e.status).toBe(200);
    expect(e.headers.get("cache-control")).toBe("private, no-store");
    expect(e.json).toEqual({ address: u.address, active: true, until_ts: null, source: "ALLOWLIST", payments_open: false });
    expect(await count("SELECT COUNT(*) AS n FROM payment_references")).toBe(0);
  });

  it("anything other than the exact word true is off", async () => {
    for (const v of ["", "TRUE", "1", "yes"]) {
      const r = appWith({ PAYMENTS_ENABLED: v });
      const u = await session(r);
      expect((await instructions(r, u)).json.code, v).toBe("PAYMENTS_NOT_OPEN");
    }
  });

  it("an entitlement already paid for stays active after payments are switched off", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    expect((await verify(r, u, p.sig)).status).toBe(200);
    const off = await entitlement(appWith({ PAYMENTS_ENABLED: "false" }), u);
    expect(off.json).toMatchObject({ active: true, source: "PAYMENT", until_ts: T.now + 30 * DAY, payments_open: false });
  });

  it("every endpoint needs a session", async () => {
    const r = appWith();
    expect((await r.send("/v1/subscription")).status).toBe(401);
    expect((await r.send("/v1/subscription/payment-instructions")).status).toBe(401);
    expect((await r.post("/v1/subscription/verify", { signature: txSig() })).status).toBe(401);
  });
});

describe("payment instructions", () => {
  it("come from configuration, with a new reference (intent) per purchase; a retry of the same purchase reads the same intent", async () => {
    const r = appWith();
    const u = await session(r);
    const a = await instructions(r, u);
    expect(a.status).toBe(200);
    expect(a.headers.get("cache-control")).toBe("private, no-store");
    expect(a.json).toMatchObject({
      recipient: REC.owner, recipient_token_account: REC.ata, mint: USDC_MINT, token_symbol: "USDC", decimals: 6, amount: "12000000", amount_display: "12.00",
      period_days: 30, auto_renew: false,
    });
    expect(a.json.reference).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    expect(a.json.memo).toBe(`tradefolio.fi subscription ${a.json.reference}`);
    expect(a.json.reference_expires_ts).toBe(T.now + DAY);
    const url = new URL(a.json.solana_pay_url);
    expect(url.protocol).toBe("solana:");
    expect(url.pathname).toBe(REC.owner);
    expect(Object.fromEntries(url.searchParams)).toEqual({ amount: "12", "spl-token": USDC_MINT, reference: a.json.reference, label: "tradefolio.fi", message: "tradefolio.fi plan and diary, 30 days", memo: a.json.memo });
    T.now += 60;
    // T-PD-05 finding 7: a second purchase gets its own intent; a retry of the first reads the same body back
    const second = await instructions(r, u);
    expect(second.json.reference).not.toBe(a.json.reference);
    const retry = await r.send(`/v1/subscription/payment-instructions?reference=${a.json.reference}`, { headers: u.auth });
    expect(retry.json).toEqual(a.json);
    const v = await session(r);
    expect((await r.send(`/v1/subscription/payment-instructions?reference=${a.json.reference}`, { headers: v.auth })).json.code).toBe("PAYMENT_INTENT_UNKNOWN");
    expect((await instructions(r, v)).json.reference).not.toBe(a.json.reference);
    expect(await count("SELECT COUNT(*) AS n FROM payment_references")).toBe(3);
  });

  it("stores each intent's terms, so a later price change does not change what an open intent requires", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    const raised = appWith({ PAYMENT_AMOUNT: "15000000" });
    expect((await r.send(`/v1/subscription/payment-instructions?reference=${p.ins.reference}`, { headers: u.auth })).json.amount).toBe("12000000");
    expect((await verify(raised, u, p.sig)).status).toBe(200);
  });

  it("refuses an 11th open intent for one wallet", async () => {
    const r = appWith();
    const u = await session(r);
    for (let i = 0; i < 10; i++) expect((await instructions(r, u)).status).toBe(200);
    const more = await instructions(r, u);
    expect([more.status, more.json.code]).toEqual([429, "TOO_MANY_OPEN_PAYMENTS"]);
    T.now += DAY + 1; // they expire
    expect((await instructions(r, await session(r, u))).status).toBe(200);
  });

  it("a misconfigured payment setting is a clear 503, never a half-built answer", async () => {
    for (const bad of [{ PAYMENT_RECIPIENT: "" }, { PAYMENT_RECIPIENT: "not-base58-0OIl" }, { PAYMENT_MINT: "" }, { PAYMENT_AMOUNT: "12.5" }, { PAYMENT_AMOUNT: "0" }, { PAYMENT_DECIMALS: "x" }, { SOLANA_RPC_URL: "http://insecure.invalid" }] as Record<string, string>[]) {
      const r = appWith(bad);
      const u = await session(r);
      const i = await instructions(r, u);
      expect([i.status, i.json.code], JSON.stringify(bad)).toEqual([503, "PAYMENTS_MISCONFIGURED"]);
      expect((await verify(r, u, txSig())).json.code).toBe("PAYMENTS_MISCONFIGURED");
    }
    expect(rpc.calls).toHaveLength(0);
  });
});

describe("payment verification", () => {
  it("grants 30 days for a finalized payment of the configured USDC amount to the recipient's token account, carrying the reference", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    T.now += 40;
    const v = await verify(r, u, p.sig);
    expect(v.status).toBe(200);
    expect(v.headers.get("cache-control")).toBe("private, no-store");
    expect(v.json).toEqual({ address: u.address, active: true, until_ts: T.now + 30 * DAY, source: "PAYMENT", payments_open: true, signature: p.sig });
    expect((await entitlement(r, u)).json).toEqual({ address: u.address, active: true, until_ts: T.now + 30 * DAY, source: "PAYMENT", payments_open: true });
    // stores no more than wallet, signature, amount, time, expiry
    const cols = (await env.DB.prepare("PRAGMA table_info(subscription_payments)").all<{ name: string }>()).results.map((c) => c.name).sort();
    expect(cols).toEqual(["address", "amount", "expires_ts", "paid_ts", "signature"]);
    const row = await env.DB.prepare("SELECT * FROM subscription_payments").first<any>();
    expect(row).toEqual({ signature: p.sig, address: u.address, amount: "12000000", paid_ts: H + 580, expires_ts: T.now + 30 * DAY });
    const lookups = rpc.calls.filter((c) => c.method !== "getGenesisHash"); // the mainnet check is cached per isolate (finding 3)
    expect(lookups.map((c) => c.method)).toEqual(["getSignatureStatuses", "getTransaction"]);
    expect(lookups[1]!.params[1]).toMatchObject({ commitment: "finalized", encoding: "jsonParsed", maxSupportedTransactionVersion: 0 });
  });

  it("accepts the reference as a read-only account key (Solana Pay) as well as in the memo", async () => {
    const r = appWith();
    const u = await session(r);
    const ins = (await instructions(r, u)).json;
    const p = await payment(r, u, { memos: [], refKeys: [ins.reference] });
    expect((await verify(r, u, p.sig)).status).toBe(200);
  });

  it("counts only the increase of a destination that already held USDC", async () => {
    const r = appWith();
    const u = await session(r);
    const ok = await payment(r, u, { dstPre: 500_000_000n });
    expect((await verify(r, u, ok.sig)).status).toBe(200);
    const v = await session(r);
    const short = await payment(r, v, { dstPre: 500_000_000n, amount: 1n });
    expect((await verify(r, v, short.sig)).json.code).toBe("AMOUNT_TOO_LOW");
  });

  it("a replayed signature is refused for the same and for another wallet, before any RPC call, and extends nothing", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    const first = await verify(r, u, p.sig);
    expect(first.status).toBe(200);
    const calls = rpc.calls.length;
    const again = await verify(r, u, p.sig);
    expect([again.status, again.json.code]).toEqual([409, "SIGNATURE_ALREADY_REDEEMED"]);
    const v = await session(r);
    await instructions(r, v);
    const theirs = await verify(r, v, p.sig);
    expect([theirs.status, theirs.json.code]).toEqual([409, "SIGNATURE_ALREADY_REDEEMED"]);
    expect(rpc.calls.length).toBe(calls);
    expect((await entitlement(r, u)).json.until_ts).toBe(first.json.until_ts);
    expect((await entitlement(r, v)).json.active).toBe(false);
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(1);
  });

  it("two verifications of one signature racing each other grant once", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    const [a, b] = await Promise.all([verify(r, u, p.sig), verify(r, u, p.sig)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(1);
  });

  it("refuses the wrong recipient, a non-associated account of the recipient, the wrong token and a short amount", async () => {
    const r = appWith();
    const otherMint = await fixtureAddress("other-mint");
    const cases: [Parameters<typeof payment>[2], string][] = [
      [{ dstAta: OTHER.ata, dstOwner: OTHER.owner }, "WRONG_RECIPIENT"],
      [{ dstAta: "RecipientsSecondUsdcAccountFixture", dstOwner: REC.owner }, "WRONG_RECIPIENT"],
      [{ mint: otherMint, dstAta: "RecipientsOtherMintAccountFixture" }, "WRONG_TOKEN"],
      [{ amount: 11_999_999n }, "AMOUNT_TOO_LOW"],
    ];
    for (const [over, code] of cases) {
      const u = await session(r);
      const p = await payment(r, u, over);
      const v = await verify(r, u, p.sig);
      expect([v.status, v.json.code], code).toEqual([422, code]);
      expect((await entitlement(r, u)).json.active).toBe(false);
    }
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM payment_references WHERE used_signature IS NOT NULL")).toBe(0);
  });

  it("refuses another wallet's payment; accepts a payment whose source owner is the session wallet when someone else paid the fee", async () => {
    const r = appWith();
    const u = await session(r);
    const other = await session(r);
    const p = await payment(r, u, { payer: other.address });
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([422, "WRONG_PAYER"]);
    const q = await payment(r, u, { payer: other.address, sourceOwner: u.address });
    expect((await verify(r, u, q.sig)).status).toBe(200);
  });

  it("refuses a missing reference, another wallet's reference and a spent reference", async () => {
    const r = appWith();
    const u = await session(r);
    const v = await session(r);
    const none = await payment(r, u, { memos: [] });
    expect((await verify(r, u, none.sig)).json.code).toBe("REFERENCE_MISSING");
    const vIns = (await instructions(r, v)).json;
    const theirs = await payment(r, u, { memos: [vIns.memo] });
    expect((await verify(r, u, theirs.sig)).json.code).toBe("REFERENCE_MISSING");
    const ok = await payment(r, u);
    expect((await verify(r, u, ok.sig)).status).toBe(200);
    const sig = txSig(); // a second transaction reusing the spent reference
    entries.set(sig, { status: "finalized", tx: tokenPayTx({ sig, payer: u.address, dstAta: REC.ata, dstOwner: REC.owner, mint: USDC_MINT, amount: 12_000_000n, memos: [ok.ins.memo], blockTime: T.now - 5 }) });
    const spent = await verify(r, u, sig);
    expect([spent.status, spent.json.code]).toEqual([409, "REFERENCE_ALREADY_PAID"]); // T-PD-05: recorded for reconciliation, nothing granted
    expect((await instructions(r, u)).json.reference).not.toBe(ok.ins.reference); // a fresh one is issued after use
  });

  it("refuses unfinalized, unknown, failed, too old and pre-reference transactions", async () => {
    const r = appWith();
    const cases: [Parameters<typeof payment>[2], number, string][] = [
      [{ status: "confirmed" }, 409, "TX_NOT_FINALIZED"],
      [{ status: "processed" }, 409, "TX_NOT_FINALIZED"],
      [{ status: null }, 404, "TX_NOT_FOUND"],
      [{ err: { InstructionError: [0, { Custom: 1 }] } }, 422, "TX_FAILED"],
      [{ blockTime: T.now - DAY - 1 }, 422, "TX_TOO_OLD"],
      [{ blockTime: T.now - 3600 }, 422, "TX_TOO_OLD"], // before its reference was issued
    ];
    for (const [over, status, code] of cases) {
      const u = await session(r);
      const p = await payment(r, u, over);
      const v = await verify(r, u, p.sig);
      expect([v.status, v.json.code], code).toEqual([status, code]);
    }
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
  });

  it("an RPC failure grants nothing, does not spend the reference, and a retry succeeds", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u);
    for (const mode of ["throw", "http", "rpc-error", "garbage"] as const) {
      control.fail = mode;
      const v = await verify(r, u, p.sig);
      expect([v.status, v.json.code], mode).toEqual([503, "RPC_UNAVAILABLE"]);
      expect(JSON.stringify(v.json)).not.toContain("fixture.invalid");
    }
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
    expect(await count("SELECT COUNT(*) AS n FROM payment_references WHERE used_signature IS NOT NULL")).toBe(0);
    control.fail = null;
    expect((await verify(r, u, p.sig)).status).toBe(200);
  });

  it("an entitlement expires after 30 days; a payment while active extends it; one after expiry starts again from now", async () => {
    const r = appWith();
    const u = await session(r);
    const start = T.now;
    expect((await verify(r, u, (await payment(r, u)).sig)).status).toBe(200);
    // sessions last 24 hours, so the same wallet signs in again after each jump
    T.now = start + 10 * DAY;
    let s = await session(r, u);
    const ext = await verify(r, s, (await payment(r, s)).sig);
    expect(ext.json.until_ts).toBe(start + 60 * DAY);
    T.now = start + 60 * DAY - 1;
    s = await session(r, u);
    expect((await entitlement(r, s)).json.active).toBe(true);
    T.now = start + 60 * DAY; // the instant of expiry is already expired
    expect((await entitlement(r, s)).json).toEqual({ address: u.address, active: false, until_ts: start + 60 * DAY, source: null, payments_open: true });
    T.now = start + 70 * DAY;
    s = await session(r, u);
    const again = await verify(r, s, (await payment(r, s)).sig);
    expect(again.json.until_ts).toBe(start + 100 * DAY);
  });

  it("refuses a malformed signature without calling the RPC", async () => {
    const r = appWith();
    const u = await session(r);
    for (const bad of ["abc", "0OIl".repeat(22), 7, null, "1".repeat(90)]) {
      const v = await verify(r, u, bad);
      expect([v.status, v.json.code], String(bad)).toEqual([400, "INVALID_SIGNATURE"]);
    }
    expect(rpc.calls).toHaveLength(0);
  });

  it("refuses verification before any instructions were issued to the wallet", async () => {
    const r = appWith();
    const u = await session(r);
    const v = await verify(r, u, txSig());
    expect([v.status, v.json.code]).toEqual([422, "REFERENCE_MISSING"]);
    expect(rpc.calls).toHaveLength(0);
  });
});

describe("payment attribution (T-PD-05 finding 2)", () => {
  async function verdict(over: Parameters<typeof payment>[2]) {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u, typeof over === "function" ? (over as any)(u) : over);
    const v = await verify(r, u, p.sig);
    return { v, u, r, refUsed: await count("SELECT COUNT(*) AS n FROM payment_references WHERE address = ?1 AND used_signature IS NOT NULL", u.address) };
  }

  it("accepts a sponsored fee payer when the wallet is the transfer's signing authority and owns the source", async () => {
    const r = appWith();
    const u = await session(r);
    const sponsor = await fixtureAddress("sponsor");
    const p = await payment(r, u, { payer: sponsor, sourceOwner: u.address });
    expect((await verify(r, u, p.sig)).status).toBe(200);
  });

  it("accepts a plain transfer (unchecked) and ignores unrelated balance changes in the same transaction", async () => {
    expect((await verdict({ kind: "transfer" })).v.status).toBe(200);
    expect((await verdict({ unrelated: true })).v.status).toBe(200);
  });

  it("accepts a destination that already existed without a create instruction", async () => {
    expect((await verdict({ dstPre: 3_000_000n, create: false })).v.status).toBe(200);
  });

  it("declines each tampered or unprovable shape, grants nothing and leaves the reference usable", async () => {
    const delegate = await fixtureAddress("delegate");
    const cases: [Parameters<typeof payment>[2], number, string][] = [
      [{ twice: true }, 422, "AMBIGUOUS_PAYMENT"],
      [{ cpi: true }, 422, "TRANSFER_NOT_TOP_LEVEL"],
      [{ tokenProgram: TOKEN_2022 }, 422, "WRONG_TOKEN"],
      [{ decimals: 9 }, 422, "WRONG_TOKEN"],
      [{ authority: delegate }, 422, "WRONG_PAYER"], // a delegate, not the wallet, signed the transfer
      [{ create: false }, 503, "RPC_UNAVAILABLE"], // absent pre-balance and no creation: not evidence of zero
      [{ dropBalances: "dstPost" }, 503, "RPC_UNAVAILABLE"],
      [{ dropBalances: "srcPre" }, 503, "RPC_UNAVAILABLE"],
      [{ dupBalance: true }, 503, "RPC_UNAVAILABLE"],
    ];
    for (const [over, status, code] of cases) {
      const { v, refUsed } = await verdict(over);
      expect([v.status, v.json.code], JSON.stringify(over)).toEqual([status, code]);
      expect(refUsed).toBe(0);
    }
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(0);
  });

  it("a source account owned by someone else is refused even when the wallet signs as authority", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u, { sourceOwner: await fixtureAddress("someone"), authority: u.address });
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([422, "WRONG_PAYER"]);
  });
});

describe("complete chain evidence (T-PD-05 finding 1)", () => {
  type Mutation = { status?: Record<string, unknown>; tx?: (tx: any) => void };
  const del = (path: string) => (tx: any) => {
    const parts = path.split(".");
    const last = parts.pop()!;
    delete parts.reduce((o, p) => o[p], tx)[last];
  };
  const cases: [string, Mutation][] = [
    ["status without err", { status: { err: undefined } }],
    ["status without slot", { status: { slot: undefined } }],
    ["status slot differs from the transaction's", { status: { slot: 7 } }],
    ["status says failed, metadata says success", { status: { err: { InstructionError: [0, "Custom"] } } }],
    ["no meta.err", { tx: del("meta.err") }],
    ["no inner instructions", { tx: del("meta.innerInstructions") }],
    ["no pre token balances", { tx: del("meta.preTokenBalances") }],
    ["no post token balances", { tx: del("meta.postTokenBalances") }],
    ["no block time", { tx: (t) => { t.blockTime = null; } }],
    ["a block time in the future", { tx: (t) => { t.blockTime = T.now + 3600; } }],
    ["no slot", { tx: del("slot") }],
    ["another signature first", { tx: (t) => { t.transaction.signatures = [txSig()]; } }],
  ];

  it("refuses each missing field and each contradiction before any write; the same reference then still pays", async () => {
    const r = appWith();
    for (const [name, m] of cases) {
      const u = await session(r);
      const p = await payment(r, u);
      const e = entries.get(p.sig)!;
      if (m.tx) m.tx(e.tx);
      if (m.status) e.statusOver = m.status;
      const v = await verify(r, u, p.sig);
      expect([v.status, v.json.code], name).toEqual([503, "RPC_UNAVAILABLE"]);
      expect(await count("SELECT COUNT(*) AS n FROM subscription_payments WHERE address = ?1", u.address), name).toBe(0);
      // the intent stays usable: a complete transaction for the same reference is granted
      const good = txSig();
      entries.set(good, { status: "finalized", tx: tokenPayTx({ sig: good, payer: u.address, dstAta: REC.ata, dstOwner: REC.owner, mint: USDC_MINT, amount: 12_000_000n, memos: [p.ins.memo], blockTime: T.now - 5 }) });
      expect((await r.post("/v1/subscription/verify", { signature: good, reference: p.ins.reference }, u.auth)).status, name).toBe(200);
    }
  });

  it("a failure agreed by status and metadata is TX_FAILED", async () => {
    const r = appWith();
    const u = await session(r);
    const p = await payment(r, u, { err: { InstructionError: [0, "Custom"] } });
    const v = await verify(r, u, p.sig);
    expect([v.status, v.json.code]).toEqual([422, "TX_FAILED"]);
  });
});

describe("one intent per purchase (T-PD-05 finding 7)", () => {
  const intent = (r: R, u: Session, ref: string) => r.send(`/v1/subscription/payment-intents/${ref}`, { headers: u.auth });
  const payWith = (u: Session, memo: string, blockTime = T.now - 5, extra: Partial<Parameters<typeof tokenPayTx>[0]> = {}) => {
    const sig = txSig();
    entries.set(sig, { status: "finalized", tx: tokenPayTx({ sig, payer: u.address, dstAta: REC.ata, dstOwner: REC.owner, mint: USDC_MINT, amount: 12_000_000n, memos: [memo], blockTime, ...extra }) });
    return sig;
  };

  it("two purchases each get their own intent and each payment its own 30 days", async () => {
    const r = appWith();
    const u = await session(r);
    const a = (await instructions(r, u)).json;
    const b = (await instructions(r, u)).json;
    expect(a.reference).not.toBe(b.reference);
    const sa = payWith(u, a.memo);
    const sb = payWith(u, b.memo);
    expect((await verify(r, u, sa)).status).toBe(200);
    const vb = await r.post("/v1/subscription/verify", { signature: sb, reference: b.reference }, u.auth);
    expect(vb.status).toBe(200);
    expect(vb.json.until_ts).toBe(T.now + 60 * DAY);
  });

  it("reads pending, then paid, then a pending intent becomes expired", async () => {
    const r = appWith();
    const u = await session(r);
    const a = (await instructions(r, u)).json;
    expect((await intent(r, u, a.reference)).json).toEqual({ reference: a.reference, status: "pending", expires_ts: a.reference_expires_ts, signature: null, paid_ts: null });
    const sig = payWith(u, a.memo);
    expect((await verify(r, u, sig)).status).toBe(200);
    expect((await intent(r, u, a.reference)).json).toMatchObject({ status: "paid", signature: sig, paid_ts: T.now - 5 });
    const b = (await instructions(r, u)).json;
    T.now = b.reference_expires_ts;
    expect((await intent(r, await session(r, u), b.reference)).json.status).toBe("expired");
    const other = await session(r);
    expect((await intent(r, other, a.reference)).status).toBe(404);
    expect((await intent(r, other, a.reference)).json.code).toBe("PAYMENT_INTENT_UNKNOWN");
  });

  it("a second genuine payment for an already paid intent grants nothing and is recorded for reconciliation", async () => {
    const r = appWith();
    const u = await session(r);
    const a = (await instructions(r, u)).json;
    expect((await verify(r, u, payWith(u, a.memo))).status).toBe(200);
    const second = payWith(u, a.memo);
    const v = await verify(r, u, second);
    expect([v.status, v.json.code]).toEqual([409, "REFERENCE_ALREADY_PAID"]);
    expect(await count("SELECT COUNT(*) AS n FROM subscription_payments")).toBe(1);
    expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation WHERE signature = ?1 AND reference = ?2 AND address = ?3", second, a.reference, u.address)).toBe(1);
    expect((await verify(r, u, second)).json.code).toBe("REFERENCE_ALREADY_PAID"); // asking again records it once
    expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation")).toBe(1);
  });

  it("a payment that landed after the intent expired is refused; one that landed before is granted even when verified later", async () => {
    const r = appWith();
    const u = await session(r);
    const a = (await instructions(r, u)).json;
    const late = payWith(u, a.memo, a.reference_expires_ts + 10);
    T.now = a.reference_expires_ts + 60;
    const s = await session(r, u);
    const v = await verify(r, s, late);
    expect([v.status, v.json.code]).toEqual([422, "REFERENCE_EXPIRED"]);
    const b = (await instructions(r, s)).json;
    const onTime = payWith(u, b.memo, b.reference_expires_ts - 60);
    T.now = b.reference_expires_ts + 30; // verified after expiry, landed before
    const s2 = await session(r, u);
    expect((await verify(r, s2, onTime)).status).toBe(200);
  });

  it("an intent named in the body must be the one the transaction carries; two of the wallet's intents in one transaction are ambiguous", async () => {
    const r = appWith();
    const u = await session(r);
    const a = (await instructions(r, u)).json;
    const b = (await instructions(r, u)).json;
    const sig = payWith(u, a.memo);
    const wrong = await r.post("/v1/subscription/verify", { signature: sig, reference: b.reference }, u.auth);
    expect([wrong.status, wrong.json.code]).toEqual([422, "REFERENCE_MISSING"]);
    const both = payWith(u, a.memo, T.now - 5, { memos: [a.memo, b.memo] });
    const amb = await verify(r, u, both);
    expect([amb.status, amb.json.code]).toEqual([422, "AMBIGUOUS_PAYMENT"]);
    expect(await count("SELECT COUNT(*) AS n FROM payment_references WHERE used_signature IS NOT NULL")).toBe(0);
    expect((await verify(r, u, sig)).status).toBe(200);
  });

  it("a payment of one signature replayed is still refused by the unique signature, separately from a second payment", async () => {
    const r = appWith();
    const u = await session(r);
    const a = (await instructions(r, u)).json;
    const sig = payWith(u, a.memo);
    expect((await verify(r, u, sig)).status).toBe(200);
    expect((await verify(r, u, sig)).json.code).toBe("SIGNATURE_ALREADY_REDEEMED");
    expect(await count("SELECT COUNT(*) AS n FROM payment_reconciliation")).toBe(0);
  });
});
