// Read-only Solana helpers (T-PD-03): address checks, associated-token-account derivation, and a JSON-RPC reader for finalized
// transactions. Nothing here holds a key, signs or sends a transaction. Every RPC answer is untrusted data: it is shape-checked and
// anything unexpected fails closed as RPC_UNAVAILABLE. The RPC URL may carry a provider key, so it never appears in a response or log.
import { ApiError } from "./errors.ts";
import { base58Decode, base58Encode } from "./encoding.ts";

export const MEMO_PROGRAMS: ReadonlySet<string> = new Set(["MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo"]);
export const COMPUTE_BUDGET_PROGRAM = "ComputeBudget111111111111111111111111111111";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const ASSOCIATED_TOKEN_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
/** Native USDC on Solana mainnet (Circle). The T-PD-13 restart fee is paid in it; fixed in code, not configurable. */
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
/**
 * Lighthouse (T-PD-12): a program of runtime assertions that Phantom may add to a transaction before signing (docs.phantom.com,
 * "Lighthouse"). Id from the Lighthouse README (github.com/jac0xb/lighthouse, "Addresses": the same on devnet and mainnet-beta).
 */
export const LIGHTHOUSE_PROGRAM = "L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"; // as in mobile/src/features/swap/route.ts; never accepted for payment
const RPC_TIMEOUT_MS = 8000;

/** A base58 transaction signature: 64 bytes. */
export function validTxSignature(s: unknown): s is string {
  if (typeof s !== "string" || s.length < 64 || s.length > 88) return false;
  const raw = base58Decode(s);
  return raw !== null && raw.length === 64;
}

// ---- ed25519 curve membership and program-derived addresses ---------------------------------------
const P = 2n ** 255n - 19n;
const mod = (a: bigint) => ((a % P) + P) % P;
function pow(b: bigint, e: bigint): bigint {
  let r = 1n;
  b = mod(b);
  while (e > 0n) {
    if (e & 1n) r = (r * b) % P;
    b = (b * b) % P;
    e >>= 1n;
  }
  return r;
}
const D = mod(-121665n * pow(121666n, P - 2n));

/**
 * True when 32 bytes decompress to a point on the ed25519 curve (the same test as curve25519-dalek's decompress, which Solana uses):
 * with y the low 255 bits reduced mod p, x² = (y² − 1) / (d·y² + 1) must have a square root.
 */
export function onCurve(bytes: Uint8Array): boolean {
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(bytes[i]! & (i === 31 ? 0x7f : 0xff));
  y = mod(y);
  const y2 = (y * y) % P;
  const x2 = mod((y2 - 1n) * pow(mod(D * y2 + 1n), P - 2n));
  return x2 === 0n || pow(x2, (P - 1n) / 2n) === 1n;
}

/** Solana find_program_address: the first off-curve sha256(seeds ‖ bump ‖ program ‖ "ProgramDerivedAddress"), bump from 255 down. */
export async function findProgramAddress(seeds: Uint8Array[], program: string): Promise<string> {
  const programBytes = base58Decode(program)!;
  const marker = new TextEncoder().encode("ProgramDerivedAddress");
  for (let bump = 255; bump >= 0; bump--) {
    const parts = [...seeds, Uint8Array.of(bump), programBytes, marker];
    const buf = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0;
    for (const p of parts) { buf.set(p, o); o += p.length; }
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
    if (!onCurve(hash)) return base58Encode(hash);
  }
  throw new Error("no program address");
}

/** The associated token account of `owner` for `mint` (classic token program). */
export function associatedTokenAddress(owner: string, mint: string, tokenProgram = TOKEN_PROGRAM): Promise<string> {
  return findProgramAddress([base58Decode(owner)!, base58Decode(tokenProgram)!, base58Decode(mint)!], ASSOCIATED_TOKEN_PROGRAM);
}

// ---- JSON-RPC --------------------------------------------------------------------------------------
export interface Rpc { url: string; fetch: typeof fetch; second?: string }

const httpsUrl = (u: unknown): u is string => typeof u === "string" && /^https:\/\/[^\s]+$/.test(u) && httpsOrigin(u) !== null;

/** The parsed origin of an https URL without credentials, or null. QAS recheck P2: endpoints are compared by origin. */
function httpsOrigin(u: string): string | null {
  try {
    const p = new URL(u);
    return p.protocol === "https:" && p.username === "" && p.password === "" ? p.origin : null;
  } catch {
    return null;
  }
}

/**
 * The configured RPC endpoint, or null when it is unset or not https. T-PD-05 finding 3: an optional second endpoint
 * (SOLANA_RPC_URL_2) must also be https when it is set at all; a malformed second endpoint disables verification (fails closed).
 */
export function rpcFrom(url: string | undefined, fetchFn: typeof fetch, second?: string): Rpc | null {
  if (!httpsUrl(url)) return null;
  if (second === undefined || second === "") return { url, fetch: fetchFn };
  return httpsUrl(second) && httpsOrigin(second) !== httpsOrigin(url) ? { url, fetch: fetchFn, second } : null;
}

/** Solana mainnet-beta's genesis hash. An endpoint serving any other cluster (devnet, testnet, a local validator) is refused. */
export const MAINNET_GENESIS_HASH = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const genesisChecked = new Set<string>(); // per isolate; only a confirmed match is cached

/**
 * T-PD-05 finding 3: the endpoint must serve mainnet. Checked once per isolate and endpoint. Anything else is the existing
 * 503 RPC_UNAVAILABLE (no contract change); the operator sees the cause in the log, which never carries the URL.
 */
async function assertMainnet(rpc: Rpc, url: string): Promise<void> {
  if (genesisChecked.has(url)) return;
  const g = await call({ ...rpc, url }, "getGenesisHash", []);
  if (g !== MAINNET_GENESIS_HASH) {
    console.error("solana rpc: endpoint is not mainnet-beta (genesis hash mismatch); verification refused");
    throw unavailable();
  }
  genesisChecked.add(url);
}

/** Two endpoints answered differently. Nothing is granted; the caller records it for reconciliation. */
export class RpcDisagreement extends ApiError {
  detail: string;
  constructor(detail: string) {
    super(503, "RPC_DISAGREEMENT", "The Solana network gave conflicting answers. Nothing was recorded. Try again shortly.");
    this.detail = detail;
  }
}

const unavailable = () => new ApiError(503, "RPC_UNAVAILABLE", "The Solana network could not be reached. Nothing was recorded. Try again shortly.");

/**
 * T-PD-05 addendum: the transaction is a version this backend does not read (JSON-RPC -32015 at maxSupportedTransactionVersion 0).
 * A final answer, not a retryable 503: the same signature will never verify.
 */
export class TxVersionUnsupported extends ApiError {
  constructor() {
    super(422, "TX_VERSION_UNSUPPORTED", "That transaction uses a version this server cannot read. Do not send it again: keep its signature and contact support.");
  }
}

/** Public endpoints rate-limit bursts (HTTP 429 or JSON-RPC -32005). Retried at most twice inside one request, 150 ms then 300 ms. */
export const RPC_RETRY_DELAYS_MS = [150, 300] as const;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(rpc: Rpc, method: string, params: unknown[]): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    const out = await callOnce(rpc, method, params);
    if (out !== RATE_LIMITED) return out;
    if (attempt >= RPC_RETRY_DELAYS_MS.length) throw unavailable();
    await sleep(RPC_RETRY_DELAYS_MS[attempt]!);
  }
}

const RATE_LIMITED = Symbol("rate-limited");

async function callOnce(rpc: Rpc, method: string, params: unknown[]): Promise<unknown> {
  let res: Response;
  try {
    res = await rpc.fetch(rpc.url, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
      redirect: "manual", // QAS recheck P2: an RPC answer comes from the configured endpoint only; a redirect is not followed
    });
  } catch {
    throw unavailable();
  }
  if (res.status === 429) return RATE_LIMITED;
  if (!res.ok) throw unavailable();
  let body: any;
  try {
    body = await res.json();
  } catch {
    throw unavailable();
  }
  if (body && typeof body === "object" && body.error && typeof body.error === "object") {
    if (body.error.code === -32005) return RATE_LIMITED;
    if (body.error.code === -32015) throw new TxVersionUnsupported();
  }
  if (!body || typeof body !== "object" || body.error !== undefined || !("result" in body)) throw unavailable();
  return body.result;
}

export interface TokenBalance { index: number; mint: string; owner: string | null; amount: bigint; programId: string | null; decimals: number | null }
/** `parent`: for an inner instruction, the index of the top-level instruction that invoked it. */
export interface Instruction { programId: string; parsed: unknown; parent?: number }
export interface Tx {
  slot: number;
  blockTime: number;
  failed: boolean;
  fee: bigint;
  keys: { pubkey: string; signer: boolean }[];
  instructions: Instruction[];
  inner: Instruction[];
  preLamports: bigint[];
  postLamports: bigint[];
  preTokens: TokenBalance[];
  postTokens: TokenBalance[];
}
export type TxLookup = { kind: "not_found" } | { kind: "not_finalized" } | { kind: "ok"; tx: Tx };

const isStr = (x: unknown): x is string => typeof x === "string";
function big(x: unknown): bigint | null {
  if (typeof x === "number" && Number.isSafeInteger(x) && x >= 0) return BigInt(x);
  if (typeof x === "string" && /^\d{1,30}$/.test(x)) return BigInt(x);
  return null;
}
function instr(x: any): Instruction | null {
  if (!x || typeof x !== "object" || !isStr(x.programId)) return null;
  return { programId: x.programId, parsed: x.parsed };
}
function balances(list: unknown): TokenBalance[] | null {
  if (!Array.isArray(list)) return null;
  const out: TokenBalance[] = [];
  for (const b of list as any[]) {
    const amount = big(b?.uiTokenAmount?.amount);
    if (!b || !Number.isInteger(b.accountIndex) || !isStr(b.mint) || amount === null) return null;
    const decimals = b.uiTokenAmount?.decimals;
    out.push({
      index: b.accountIndex, mint: b.mint, owner: isStr(b.owner) ? b.owner : null, amount,
      programId: isStr(b.programId) ? b.programId : null, decimals: Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : null,
    });
  }
  return out;
}

/**
 * Shape-check a jsonParsed getTransaction result (T-PD-05 finding 1: complete evidence only). Null when anything is missing or
 * malformed: `meta` with an explicit `err` (null or an error), the slot, a block time, the inner instructions and both token balance
 * lists (an absent list is not "none"), and the requested signature first. Nothing absent is defaulted.
 */
export function parseTx(raw: any, signature: string): Tx | null {
  const meta = raw?.meta;
  const msg = raw?.transaction?.message;
  if (!meta || typeof meta !== "object" || !msg || typeof msg !== "object") return null;
  if (!("err" in meta) || meta.err === undefined) return null;
  if (!Number.isSafeInteger(raw.slot) || raw.slot < 0 || !Number.isSafeInteger(raw.blockTime) || raw.blockTime <= 0) return null;
  if (!Array.isArray(raw.transaction.signatures) || raw.transaction.signatures[0] !== signature) return null;
  if (!Array.isArray(msg.accountKeys) || !Array.isArray(msg.instructions)) return null;
  if (!Array.isArray(meta.innerInstructions) || !Array.isArray(meta.preTokenBalances) || !Array.isArray(meta.postTokenBalances)) return null;
  const keys = msg.accountKeys.map((k: any) => (k && isStr(k.pubkey) ? { pubkey: k.pubkey, signer: k.signer === true } : null));
  const instructions = msg.instructions.map(instr);
  const innerGroups = meta.innerInstructions;
  const inner: (Instruction | null)[] = [];
  for (const g of innerGroups) {
    if (!g || !Array.isArray(g.instructions) || !Number.isSafeInteger(g.index) || g.index < 0 || g.index >= msg.instructions.length) return null;
    for (const i of g.instructions) {
      const x = instr(i);
      inner.push(x && { ...x, parent: g.index });
    }
  }
  const fee = big(meta.fee);
  if (fee === null) return null;
  const preLamports = Array.isArray(meta.preBalances) ? meta.preBalances.map(big) : null;
  const postLamports = Array.isArray(meta.postBalances) ? meta.postBalances.map(big) : null;
  const preTokens = balances(meta.preTokenBalances);
  const postTokens = balances(meta.postTokenBalances);
  if (keys.includes(null) || instructions.includes(null) || inner.includes(null) || !preLamports || !postLamports || preLamports.includes(null)
    || postLamports.includes(null) || !preTokens || !postTokens || preLamports.length !== keys.length || postLamports.length !== keys.length) return null;
  if ([...preTokens, ...postTokens].some((b) => b.index < 0 || b.index >= keys.length)) return null;
  return {
    slot: raw.slot, blockTime: raw.blockTime, failed: meta.err !== null, fee, keys, instructions, inner: inner as Instruction[],
    preLamports: preLamports as bigint[], postLamports: postLamports as bigint[], preTokens, postTokens,
  };
}

/** Block times may lead the server clock by this much; anything later is not plausible evidence. */
export const BLOCK_TIME_SKEW_S = 120;
/**
 * QAS recheck P1.2: the one agreed lower skew. A transaction may carry a block time up to this much before the backend issued its
 * reference or nonce, because Solana's block time is a stake-weighted estimate that can trail the backend's clock. It grants nothing
 * by itself: the reference and the nonce are random and unknown before they are issued. Upper bounds have no skew.
 */
export const CHAIN_CLOCK_SKEW_S = 120;

/**
 * Look a transaction up at finalized commitment. The status call separates "never seen" from "seen but not yet finalized";
 * only a finalized transaction is fetched and returned. T-PD-05 finding 1: the status must state its error (null or an error) and its
 * slot; the transaction must agree with both (same slot, failed exactly when the status says so); its block time must not be in the
 * future. Anything missing or contradictory is RPC_UNAVAILABLE: nothing is written and the caller's nonce or intent stays usable.
 */
export async function finalizedTransaction(rpc: Rpc, signature: string, now: number): Promise<TxLookup> {
  await assertMainnet(rpc, rpc.url);
  if (rpc.second === undefined) return lookupOne(rpc, signature, now);
  await assertMainnet(rpc, rpc.second);
  const [a, b] = await Promise.all([lookupOne(rpc, signature, now), lookupOne({ ...rpc, url: rpc.second }, signature, now)]);
  // T-PD-05 finding 3: both endpoints must agree on the status, the slot and every effect the backend reads.
  if (a.kind !== b.kind) throw new RpcDisagreement(`status ${a.kind} vs ${b.kind}`);
  if (a.kind === "ok" && b.kind === "ok") {
    if (a.tx.slot !== b.tx.slot) throw new RpcDisagreement(`slot ${a.tx.slot} vs ${b.tx.slot}`);
    if (canonical(a.tx) !== canonical(b.tx)) throw new RpcDisagreement("effects differ");
  }
  return a;
}

/**
 * finalizedTransaction, with any disagreement between the two endpoints recorded for reconciliation before the 503 is answered.
 * The record holds the signature, the wallet and what differed; never an endpoint URL.
 */
export async function recordedTransaction(db: D1Database, rpc: Rpc, signature: string, now: number, purpose: "payment" | "capital", address: string): Promise<TxLookup> {
  try {
    return await finalizedTransaction(rpc, signature, now);
  } catch (e) {
    if (e instanceof RpcDisagreement) {
      await db.prepare(
        `INSERT INTO rpc_disagreements (signature, purpose, address, detail, first_ts, last_ts) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
         ON CONFLICT(signature, purpose) DO UPDATE SET detail = excluded.detail, last_ts = excluded.last_ts, seen = seen + 1`,
      ).bind(signature, purpose, address, e.detail.slice(0, 200), now).run();
    }
    throw e;
  }
}

const canonical = (tx: Tx): string => JSON.stringify(tx, (_k, v) => (typeof v === "bigint" ? v.toString() : v));

async function lookupOne(rpc: Rpc, signature: string, now: number): Promise<TxLookup> {
  const st: any = await call(rpc, "getSignatureStatuses", [[signature], { searchTransactionHistory: true }]);
  if (!st || typeof st !== "object" || !Array.isArray(st.value) || st.value.length !== 1) throw unavailable();
  const s = st.value[0];
  if (s === null) return { kind: "not_found" };
  if (typeof s !== "object") throw unavailable();
  if (s.confirmationStatus !== "finalized") return { kind: "not_finalized" };
  if (!("err" in s) || s.err === undefined || !Number.isSafeInteger(s.slot)) throw unavailable();
  const raw = await call(rpc, "getTransaction", [signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
  if (raw === null) return { kind: "not_finalized" };
  const tx = parseTx(raw, signature);
  if (!tx || tx.slot !== s.slot || tx.failed !== (s.err !== null) || tx.blockTime > now + BLOCK_TIME_SKEW_S) throw unavailable();
  // QAS recheck P1.2: a block time ahead of the backend clock is never accepted. It is retryable and consumes nothing; the same
  // request succeeds once backend time reaches it.
  if (tx.blockTime > now) return { kind: "not_finalized" };
  return { kind: "ok", tx };
}

/** Net change of `mint` held in token accounts matching `where`, from the transaction's own pre/post balances. */
export function tokenDelta(tx: Tx, where: (b: TokenBalance) => boolean): bigint {
  const sum = (l: TokenBalance[]) => l.filter(where).reduce((n, b) => n + b.amount, 0n);
  return sum(tx.postTokens) - sum(tx.preTokens);
}
