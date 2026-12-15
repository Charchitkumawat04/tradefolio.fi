// T-PD-03 part A: paper capital committed by the wallet, one commitment per numbered journey.
// The backend issues a human-readable message (wallet, journey, amount, nonce, time); the wallet proves it in an on-chain memo
// transaction (the production form) or, in test configuration only, by signing the message. Nothing here signs or moves funds.
import { ApiError } from "../lib/errors.ts";
import { base58Decode, base64Decode, bytesEqual, randomBytes, sha256Hex, toHex } from "../lib/encoding.ts";
import { CHAIN_CLOCK_SKEW_S, COMPUTE_BUDGET_PROGRAM, LIGHTHOUSE_PROGRAM, MEMO_PROGRAMS, recordedTransaction, type Rpc, type Tx, validTxSignature } from "../lib/solana.ts";
import { type Clock, completeTransition, latestCommitment } from "./paper.ts";

export const CAPITAL_NONCE_TTL_S = 900; // time to approve and land the memo transaction
/** A memo transaction that landed before its message expired may still be reported this long after (app or server unreachable). */
export const CAPITAL_LATE_REPORT_S = 86_400;
const USD = 1_000_000;

export interface CapitalEnv {
  CAPITAL_COMMITMENT_FORM?: string;
  CAPITAL_REQUIRED?: string;
  CAPITAL_MIN_MICRO_USD?: string;
  CAPITAL_MAX_MICRO_USD?: string;
  SIWS_CHAIN_ID: string;
}

export type CapitalForm = "memo_tx" | "message";
export interface CapitalPolicy { form: CapitalForm; required: boolean; min_micro_usd: number; max_micro_usd: number }

const posInt = (s: string | undefined, fallback: number) => (s !== undefined && /^\d{1,15}$/.test(s) && Number(s) > 0 ? Number(s) : fallback);

/** Configuration. Anything but the exact word "message" means the memo transaction is required (fail closed). */
export function capitalPolicy(env: CapitalEnv): CapitalPolicy {
  const min = posInt(env.CAPITAL_MIN_MICRO_USD, 100 * USD);
  const max = posInt(env.CAPITAL_MAX_MICRO_USD, 1_000_000 * USD);
  return { form: env.CAPITAL_COMMITMENT_FORM === "message" ? "message" : "memo_tx", required: true, min_micro_usd: min, max_micro_usd: Math.max(min, max) };
}

function iso(ts: number): string {
  return new Date(ts * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** 2500000000 -> "2,500.00" (whole cents only; enforced on input). */
export function usd(micro: number): string {
  const dollars = Math.floor(micro / USD).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${dollars}.${String(Math.floor((micro % USD) / 10_000)).padStart(2, "0")}`;
}

/** The committed text. It is carried verbatim in the memo, so it stays short (well under one transaction). */
export function commitmentMessage(env: CapitalEnv, address: string, journey: number, amount: number, nonce: string, issued: number, expires: number): string {
  return [
    "tradefolio.fi paper capital commitment",
    `Wallet: ${address}`,
    `Journey: ${journey}`,
    `Capital: ${usd(amount)} USD (virtual)`,
    "This commits virtual capital. It moves no funds. It cannot be changed.",
    ...(journey > 1 ? [`Kill switch: this ends journey ${journey - 1} and starts journey ${journey}.`] : []),
    `Chain ID: ${env.SIWS_CHAIN_ID}`,
    `Nonce: ${nonce}`,
    `Issued At: ${iso(issued)}`,
    `Expires At: ${iso(expires)}`,
  ].join("\n");
}

interface CommitmentRow { journey: number; amount_micro_usd: number; committed_ts: number; legacy: number; signature: string | null; tx_signature: string | null }

/** The current journey's commitment, as every capital read returns it. */
export async function capitalView(db: D1Database, env: CapitalEnv, address: string) {
  const r = await db.prepare("SELECT journey, amount_micro_usd, committed_ts, legacy, signature, tx_signature FROM capital_commitments WHERE address = ?1 ORDER BY journey DESC LIMIT 1")
    .bind(address).first<CommitmentRow>();
  return {
    address, journey: r?.journey ?? null, committed: r !== null, amount_micro_usd: r?.amount_micro_usd ?? null, committed_ts: r?.committed_ts ?? null,
    legacy: r?.legacy === 1, signature_verified: r?.signature != null, tx_signature: r?.tx_signature ?? null, policy: capitalPolicy(env),
  };
}

/**
 * Issue the message for the wallet's first journey, or (kill switch, `restart: true`) for the journey after its current one.
 * Without `restart` a committed wallet is refused: committed capital never changes.
 */
export async function issueCapitalChallenge(db: D1Database, env: CapitalEnv, address: string, body: Record<string, unknown>, now: number) {
  const policy = capitalPolicy(env);
  const amount = body.amount_micro_usd;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < policy.min_micro_usd || amount > policy.max_micro_usd || amount % 10_000 !== 0) {
    throw new ApiError(422, "CAPITAL_OUT_OF_RANGE", `amount_micro_usd must be whole cents from ${usd(policy.min_micro_usd)} to ${usd(policy.max_micro_usd)} USD.`);
  }
  if (body.restart !== undefined && typeof body.restart !== "boolean") throw new ApiError(400, "BAD_REQUEST", "restart must be true or false.");
  const current = await latestCommitment(db, address);
  if (current && body.restart !== true) {
    throw new ApiError(409, "CAPITAL_ALREADY_COMMITTED", "Your paper capital for this journey is committed and cannot be changed. Use the kill switch to start the next journey.");
  }
  const journey = (current?.journey ?? 0) + 1;
  const nonce = toHex(randomBytes(16));
  const expires = now + CAPITAL_NONCE_TTL_S;
  const message = commitmentMessage(env, address, journey, amount, nonce, now, expires);
  await db.prepare("INSERT INTO capital_nonces (nonce, address, journey, amount_micro_usd, message, issued_ts, expires_ts) VALUES (?1,?2,?3,?4,?5,?6,?7)")
    .bind(nonce, address, journey, amount, message, now, expires).run();
  return { nonce, journey, ends_journey: journey > 1 ? journey - 1 : null, amount_micro_usd: amount, message, memo: message, message_sha256: await sha256Hex(message), expires_ts: expires, form: policy.form };
}

async function ed25519Verify(pub: Uint8Array, sig: Uint8Array, msg: Uint8Array): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, msg);
  } catch {
    return false;
  }
}

/** Programs a wallet may add beside the memo without changing what it proves (T-PD-12: Phantom adds both). */
const MEMO_TX_COMPANIONS: ReadonlySet<string> = new Set([COMPUTE_BUDGET_PROGRAM, LIGHTHOUSE_PROGRAM]);

/**
 * Founder rule: the transaction holds exactly one memo, equal to the issued message. Besides it, only ComputeBudget and Lighthouse
 * assertion instructions (T-PD-12), and inner instructions only from Lighthouse. Nothing moves: every lamport balance is unchanged
 * except the fee payer's, which falls by exactly the fee, and no token balance changes.
 */
export function checkMemoTx(tx: Tx, address: string, message: string, issuedTs: number): void { // exported for bench/cpu.ts
  if (tx.failed) throw new ApiError(422, "TX_FAILED", "That transaction failed on chain.");
  const memos = tx.instructions.filter((i) => MEMO_PROGRAMS.has(i.programId));
  const others = tx.instructions.filter((i) => !MEMO_PROGRAMS.has(i.programId) && !MEMO_TX_COMPANIONS.has(i.programId));
  const innerOthers = tx.inner.filter((i) => i.programId !== LIGHTHOUSE_PROGRAM);
  const lamportsMoved = tx.preLamports.some((pre, i) => tx.postLamports[i] !== pre - (i === 0 ? tx.fee : 0n));
  if (memos.length !== 1 || others.length > 0 || innerOthers.length > 0 || lamportsMoved || tokensMoved(tx)) {
    throw new ApiError(422, "TX_EXTRA_INSTRUCTION", "The commitment transaction must hold one memo and move nothing.");
  }
  if (!tx.keys.some((k) => k.pubkey === address && k.signer)) throw new ApiError(422, "TX_WRONG_SIGNER", "The transaction was not signed by this wallet.");
  if (memos[0]!.parsed !== message) throw new ApiError(422, "MEMO_MISMATCH", "The memo does not match the issued commitment message.");
  if (tx.blockTime < issuedTs - CHAIN_CLOCK_SKEW_S) throw new ApiError(422, "TX_TOO_OLD", "The transaction is older than the commitment message.");
}

/** True when any token balance differs between before and after (an entry that appears or disappears counts as a change). */
function tokensMoved(tx: Tx): boolean {
  const map = (l: Tx["preTokens"]) => new Map(l.map((b) => [`${b.index}:${b.mint}`, b.amount]));
  const pre = map(tx.preTokens);
  const post = map(tx.postTokens);
  if (pre.size !== post.size || pre.size !== tx.preTokens.length || post.size !== tx.postTokens.length) return true; // duplicates too
  for (const [k, v] of pre) if (post.get(k) !== v) return true;
  return false;
}

interface NonceRow { address: string; journey: number; amount_micro_usd: number; message: string; issued_ts: number; expires_ts: number; used_ts: number | null }

/**
 * Verify the proof(s) for an issued message and record the commitment. Whatever proof is sent is verified; the configured form says
 * which is required. The nonce is consumed and the commitment inserted in one transaction; (address, journey) is the primary key,
 * so a journey gets exactly one commitment, and a restart is accepted only as the journey right after the current one.
 */
export async function commitCapital(db: D1Database, env: CapitalEnv, rpc: Rpc | null, address: string, body: Record<string, unknown>, clock: Clock) {
  const policy = capitalPolicy(env);
  const nonce = typeof body.nonce === "string" && /^[0-9a-f]{32}$/.test(body.nonce) ? body.nonce : null;
  const txSig = body.tx_signature;
  if (txSig !== undefined && !validTxSignature(txSig)) throw new ApiError(400, "INVALID_TX_SIGNATURE", "tx_signature must be a base58 transaction signature.");
  const signedB64 = typeof body.signed_message === "string" && body.signed_message.length <= 4096 ? body.signed_message : null;
  const sigB64 = typeof body.signature === "string" && body.signature.length <= 256 ? body.signature : null;

  const now = clock();
  const row = nonce ? await db.prepare("SELECT address, journey, amount_micro_usd, message, issued_ts, expires_ts, used_ts FROM capital_nonces WHERE nonce = ?1").bind(nonce).first<NonceRow>() : null;
  if (!row || row.address !== address) throw new ApiError(422, "CAPITAL_NONCE_UNKNOWN", "Unknown commitment request. Ask for a new one.");
  // T-PD-05 finding 6: a retry of the same commit (same nonce, same transaction) is idempotent: it completes the journey transition
  // if that is still pending and answers as the first time did.
  if (row.used_ts !== null && txSig !== undefined) {
    const done = await db.prepare("SELECT tx_signature FROM capital_commitments WHERE address = ?1 AND nonce = ?2").bind(address, nonce).first<{ tx_signature: string | null }>();
    if (done?.tx_signature === txSig) {
      await completeTransition(db, address, clock);
      return capitalView(db, env, address);
    }
  }
  const current = await latestCommitment(db, address);
  if ((current?.journey ?? 0) >= row.journey) throw new ApiError(409, "CAPITAL_ALREADY_COMMITTED", "This journey's capital is already committed and cannot be changed.");
  if (row.used_ts !== null) throw new ApiError(409, "CAPITAL_NONCE_USED", "This commitment request was already used.");
  // A memo transaction may be reported late (the app or this server was unreachable after it landed). It still counts if Solana put
  // it in a block before the message expired; the block time is checked once the transaction is read.
  const lateMemo = policy.form === "memo_tx" && txSig !== undefined && signedB64 === null && sigB64 === null;
  const deadline = row.expires_ts + (lateMemo ? CAPITAL_LATE_REPORT_S : 0);
  if (now >= deadline) throw new ApiError(409, "CAPITAL_NONCE_EXPIRED", "This commitment request has expired. Ask for a new one.");

  if (policy.form === "message" && txSig !== undefined) throw new ApiError(422, "TX_NOT_ACCEPTED", "This server is configured for a signed message, not a transaction.");
  if (policy.form === "memo_tx" && txSig === undefined) throw new ApiError(422, "TX_REQUIRED", "Commit with the on-chain memo transaction.");
  if (policy.form === "message" && (!signedB64 || !sigB64)) throw new ApiError(422, "SIGNATURE_REQUIRED", "signed_message and signature are required.");

  let signature: string | null = null;
  if (signedB64 || sigB64) {
    const signed = signedB64 ? base64Decode(signedB64) : null;
    const sig = sigB64 ? base64Decode(sigB64) : null;
    if (!signed || !sig) throw new ApiError(400, "BAD_REQUEST", "signed_message and signature must both be base64.");
    if (!bytesEqual(signed, new TextEncoder().encode(row.message))) throw new ApiError(422, "MESSAGE_MISMATCH", "The signed message differs from the issued message.");
    if (sig.length !== 64 || !(await ed25519Verify(base58Decode(address)!, sig, signed))) throw new ApiError(422, "SIGNATURE_INVALID", "The signature is not valid for this wallet.");
    signature = sigB64;
  }

  if (txSig !== undefined) {
    if (await db.prepare("SELECT 1 AS x FROM capital_commitments WHERE tx_signature = ?1").bind(txSig).first()) {
      throw new ApiError(409, "TX_ALREADY_USED", "That transaction already committed capital.");
    }
    if (!rpc) throw new ApiError(503, "RPC_NOT_CONFIGURED", "On-chain verification is not configured on this server.");
    const found = await recordedTransaction(db, rpc, txSig, now, "capital", address);
    if (found.kind === "not_found") throw new ApiError(404, "TX_NOT_FOUND", "That transaction was not found on chain yet.");
    if (found.kind === "not_finalized") throw new ApiError(409, "TX_NOT_FINALIZED", "That transaction is not finalized yet. Try again in a few seconds.");
    checkMemoTx(found.tx, address, row.message, row.issued_ts);
    const landed = found.tx.blockTime;
    if (landed > row.expires_ts) {
      throw new ApiError(409, "CAPITAL_NONCE_EXPIRED", "This commitment request has expired. Ask for a new one.");
    }
  }

  // One transaction: consume the nonce (still unexpired at write time), insert this journey's commitment, and, when the wallet has no
  // stored account in an earlier journey, close the previous journey's summary from its commitment (nothing was traded in it).
  const ts = clock();
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare("UPDATE capital_nonces SET used_ts = ?1 WHERE nonce = ?2 AND address = ?3 AND used_ts IS NULL AND expires_ts + ?4 > max(?1, unixepoch())").bind(ts, nonce, address, deadline - row.expires_ts),
      db.prepare(`INSERT INTO capital_commitments (address, journey, amount_micro_usd, committed_ts, nonce, message, signature, tx_signature, legacy)
                  SELECT ?1,?2,?3,?4,?5,?6,?7,?8,0 WHERE changes() = 1`).bind(address, row.journey, row.amount_micro_usd, ts, nonce, row.message, signature, txSig ?? null),
      db.prepare(`INSERT OR IGNORE INTO journey_summaries (address, journey, epoch, capital_micro_usd, started_ts, ended_ts, final_cash_micro_usd, final_equity_micro_usd,
                    realized_pnl_micro_usd, fees_paid_micro_usd, orders_total, orders_open_at_end)
                  SELECT c.address, c.journey, NULL, c.amount_micro_usd, c.committed_ts, ?3, c.amount_micro_usd, c.amount_micro_usd, 0, 0, 0, 0
                  FROM capital_commitments c WHERE c.address = ?1 AND c.journey = ?2 - 1 AND changes() = 1
                    AND NOT EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND journey < ?2)`).bind(address, row.journey, ts),
    ]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/UNIQUE|PRIMARY KEY/i.test(msg) && /tx_signature/.test(msg)) throw new ApiError(409, "TX_ALREADY_USED", "That transaction already committed capital.");
    if (/UNIQUE|PRIMARY KEY/i.test(msg)) throw new ApiError(409, "CAPITAL_ALREADY_COMMITTED", "This journey's capital is already committed and cannot be changed.");
    throw e;
  }
  if ((results[0]!.meta.changes ?? 0) !== 1) {
    const cur = await db.prepare("SELECT used_ts FROM capital_nonces WHERE nonce = ?1").bind(nonce).first<{ used_ts: number | null }>();
    if (cur?.used_ts != null) throw new ApiError(409, "CAPITAL_NONCE_USED", "This commitment request was already used.");
    throw new ApiError(409, "CAPITAL_NONCE_EXPIRED", "This commitment request has expired. Ask for a new one.");
  }
  // Close the previous journey before answering (T-PD-05 finding 6). The commitment is recorded and blocks orders in the old journey
  // (the account write is fenced on it); if the closing write keeps losing races this answers a retryable conflict, and a retry of
  // this same commit completes it and answers 201.
  if (row.journey > 1) await completeTransition(db, address, clock);
  return capitalView(db, env, address);
}

/** The read-only history: every ended journey's summary, newest first, and the current journey number. */
export async function journeyHistory(db: D1Database, address: string, clock: Clock) {
  await completeTransition(db, address, clock); // T-PD-05 finding 6: history never skips a pending transition
  const current = await latestCommitment(db, address);
  const rows = await db.prepare(
    `SELECT journey, capital_micro_usd, started_ts, ended_ts, final_cash_micro_usd, final_equity_micro_usd, realized_pnl_micro_usd, fees_paid_micro_usd,
            orders_total, orders_open_at_end FROM journey_summaries WHERE address = ?1 ORDER BY journey DESC LIMIT 200`,
  ).bind(address).all<Record<string, number>>();
  return { address, current_journey: current?.journey ?? null, journeys: rows.results };
}
