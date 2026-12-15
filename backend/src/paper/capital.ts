// T-PD-03 part A: paper capital committed by the wallet, one commitment per numbered journey.
// The backend issues a human-readable message (wallet, journey, amount, nonce, time); the wallet proves it in an on-chain memo
// transaction (the production form) or, in test configuration only, by signing the message. Nothing here signs or moves funds.
import { validAddress } from "../lib/auth.ts";
import { ApiError } from "../lib/errors.ts";
import { base58Decode, base64Decode, bytesEqual, randomBytes, sha256Hex, toHex } from "../lib/encoding.ts";
import { ASSOCIATED_TOKEN_PROGRAM, associatedTokenAddress, CHAIN_CLOCK_SKEW_S, COMPUTE_BUDGET_PROGRAM, LIGHTHOUSE_PROGRAM, MEMO_PROGRAMS, recordedTransaction, type Rpc, TOKEN_PROGRAM, tokenDelta, type Tx, USDC_MINT, validTxSignature } from "../lib/solana.ts";
import { type Clock, completeTransition, latestCommitment } from "./paper.ts";

export const CAPITAL_NONCE_TTL_S = 900; // time to approve and land the memo transaction
/** A memo transaction that landed before its message expired may still be reported this long after (app or server unreachable). */
export const CAPITAL_LATE_REPORT_S = 86_400;
/** T-PD-17: a paid restart that landed in time commits when reported up to 7 days after its note expired; its terms are kept that long. */
export const RESTART_FEE_LATE_REPORT_S = 7 * 86_400;
/** T-PD-17: the app's cap on what a paid restart may cost in network fees: 5,000 base + 100,000 priority (MAX_PRIORITY_FEE_LAMPORTS). */
export const MAX_NETWORK_FEE_LAMPORTS = 105_000n;
const USD = 1_000_000;

export interface CapitalEnv {
  CAPITAL_COMMITMENT_FORM?: string;
  CAPITAL_REQUIRED?: string;
  CAPITAL_MIN_MICRO_USD?: string;
  CAPITAL_MAX_MICRO_USD?: string;
  SIWS_CHAIN_ID: string;
  RESTART_FEE_USDC_BASE_UNITS?: string; // T-PD-13: "0" switches the restart fee off
  PAYMENT_RECIPIENT?: string;
}

// ---- T-PD-13: the restart fee ---------------------------------------------------------------------------------------------------
const USDC_DECIMALS = 6;
/** Rent-exempt minimum of a 165-byte token account. The most a restart may pay to create the recipient's USDC account. */
export const TOKEN_ACCOUNT_RENT_MAX = 2_039_280n;

export interface RestartFee { baseUnits: bigint; recipient: string; tokenAccount: string }

/** The fee for a restart, null when switched off ("0"). Anything missing or malformed fails closed: no restart without the fee. */
async function restartFeeConfig(env: CapitalEnv): Promise<RestartFee | null> {
  const units = env.RESTART_FEE_USDC_BASE_UNITS;
  if (units === "0") return null;
  const bad = () => new ApiError(503, "RESTART_FEE_MISCONFIGURED", "A restart is not available right now.");
  if (typeof units !== "string" || !/^[1-9]\d{0,11}$/.test(units) || !validAddress(env.PAYMENT_RECIPIENT)) throw bad();
  return { baseUnits: BigInt(units), recipient: env.PAYMENT_RECIPIENT, tokenAccount: await associatedTokenAddress(env.PAYMENT_RECIPIENT, USDC_MINT) };
}

/** 5000000 -> "5.00": USDC with at least two decimals, never rounded. */
export function usdcText(baseUnits: bigint | string): string {
  const b = BigInt(baseUnits);
  const frac = (b % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${b / 1_000_000n}.${frac}`;
}

function restartFeeView(f: RestartFee | null) {
  return f === null ? null : {
    amount: usdcText(f.baseUnits), currency: "USDC", base_units: f.baseUnits.toString(), mint: USDC_MINT, decimals: USDC_DECIMALS,
    recipient: f.recipient, recipient_token_account: f.tokenAccount,
  };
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
export function commitmentMessage(env: CapitalEnv, address: string, journey: number, amount: number, nonce: string, issued: number, expires: number,
  fee: RestartFee | null = null): string {
  return [
    "tradefolio.fi paper capital commitment",
    `Wallet: ${address}`,
    `Journey: ${journey}`,
    `Capital: ${usd(amount)} USD (virtual)`,
    // T-PD-13: with a restart fee, USDC moves, so the line says so (EL3 matches this byte for byte). Without one it is unchanged.
    fee ? `This commits virtual capital. Restart fee: ${usdcText(fee.baseUnits)} USDC to tradefolio.fi. It cannot be changed.`
      : "This commits virtual capital. It moves no funds. It cannot be changed.",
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
  let attempt: string | null = null;
  if (body.reserve !== undefined) {
    const r = body.reserve as Record<string, unknown> | null;
    attempt = typeof r === "object" && r !== null && !Array.isArray(r) ? attemptOf(r.attempt_id) : null;
    if (!attempt) throw new ApiError(400, "BAD_REQUEST", "reserve.attempt_id must be 16 to 64 characters of A-Z, a-z, 0-9, _ or -.");
  }
  const current = await latestCommitment(db, address);
  if (current && body.restart !== true) {
    throw new ApiError(409, "CAPITAL_ALREADY_COMMITTED", "Your paper capital for this journey is committed and cannot be changed. Use the kill switch to start the next journey.");
  }
  const journey = (current?.journey ?? 0) + 1;
  // T-PD-21: while an unmatched restart fee is open (not yet reconciled), no restart is quoted: the answer is that receipt instead.
  if (journey > 1) {
    const hold = await openHold(db, address);
    if (hold) throw holdError(hold, { current_journey: current?.journey ?? null });
  }
  const nonce = toHex(randomBytes(16));
  const expires = now + CAPITAL_NONCE_TTL_S;
  // T-PD-13: journey 2 and later pay the restart fee. Its terms are fixed on the nonce now, so a later config change cannot alter them.
  const fee = journey > 1 ? await restartFeeConfig(env) : null;
  const message = commitmentMessage(env, address, journey, amount, nonce, now, expires, fee);
  const view = async (n: string, amt: number, msg: string, exp: number, f: RestartFee | null) => ({
    nonce: n, journey, ends_journey: journey > 1 ? journey - 1 : null, amount_micro_usd: amt, message: msg, memo: msg, message_sha256: await sha256Hex(msg),
    expires_ts: exp, form: policy.form, restart_fee: restartFeeView(f),
  });
  const insert = `INSERT INTO capital_nonces (nonce, address, journey, amount_micro_usd, message, issued_ts, expires_ts, restart_fee_base_units, restart_fee_recipient,
                    restart_fee_token_account) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10`;
  const args = [nonce, address, journey, amount, message, now, expires, fee?.baseUnits.toString() ?? null, fee?.recipient ?? null, fee?.tokenAccount ?? null];
  if (!fee) {
    await db.prepare(insert).bind(...args).run();
    return view(nonce, amount, message, expires, null);
  }
  // T-PD-17: one outstanding paid challenge per wallet and journey. While one is unused and unexpired, it is the answer (one atomic
  // insert-if-none, then read the outstanding one), so a wallet is never offered two paid notes for the same journey at once.
  // T-PD-30 finding 1: issuing AND returning a payable note are each one statement conditioned on no open restart hold and on the
  // journey still being the one after the current commitment. A refusal recorded between the hold read above and these statements
  // (or a commitment that moved the journey) therefore yields no note: the answer is the held receipt (or a conflict), never a payable
  // quote, and an outstanding quote is never re-returned while a hold is open.
  const OUTSTANDING = "address = ?2 AND journey = ?3 AND used_ts IS NULL AND expires_ts > ?6 AND restart_fee_base_units IS NOT NULL";
  const PAYABLE = `NOT EXISTS (SELECT 1 FROM payment_reconciliation WHERE address = ?2 AND reference LIKE 'restart:%' AND resolved_ts IS NULL)
                   AND COALESCE((SELECT MAX(journey) FROM capital_commitments WHERE address = ?2), 0) = ?3 - 1`;
  await db.prepare(`${insert} WHERE NOT EXISTS (SELECT 1 FROM capital_nonces WHERE ${OUTSTANDING}) AND ${PAYABLE}`).bind(...args).run();
  const out = await db.prepare(`SELECT nonce, address, journey, amount_micro_usd, message, issued_ts, expires_ts, used_ts, restart_fee_base_units, restart_fee_recipient,
                                       restart_fee_token_account FROM capital_nonces WHERE ${OUTSTANDING} AND ${PAYABLE} ORDER BY issued_ts, nonce LIMIT 1`)
    .bind(null, address, journey, null, null, now).first<NonceRow>();
  if (!out) {
    const held = await openHold(db, address);
    if (held) throw holdError(held, { current_journey: current?.journey ?? null });
    throw new ApiError(409, "CONFLICT", "Your journey changed. Try again.");
  }
  if (attempt) {
    // T-PD-37 finding 1: one atomic statement takes the note for this attempt, only if it is free, already this attempt's, or a lapsed
    // reservation (older than 600 s with no transaction reported). Still conditioned on no hold and the current journey.
    const took = await db.prepare(`UPDATE capital_nonces SET reserve_attempt = ?4, reserve_ts = ?6
       WHERE nonce = ?1 AND ${OUTSTANDING} AND ${PAYABLE}
         AND (reserve_attempt IS NULL OR reserve_attempt = ?4 OR (reserve_ts <= ?6 - ${RESTART_RESERVATION_S} AND reported_ts IS NULL))`)
      .bind(out.nonce, address, journey, attempt, null, now).run();
    if ((took.meta.changes ?? 0) !== 1) {
      const held = await openHold(db, address);
      if (held) throw holdError(held, { current_journey: current?.journey ?? null });
      const cur = await db.prepare("SELECT reserve_ts, reported_ts FROM capital_nonces WHERE nonce = ?1").bind(out.nonce).first<{ reserve_ts: number | null; reported_ts: number | null }>();
      const left = cur?.reported_ts == null && cur?.reserve_ts != null ? cur.reserve_ts + RESTART_RESERVATION_S - now : RESTART_RESERVATION_S;
      throw signingInProgress(Math.max(1, left));
    }
  }
  return view(out.nonce, out.amount_micro_usd, out.message, out.expires_ts, feeOf(out));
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

interface NonceRow {
  nonce: string; address: string; journey: number; amount_micro_usd: number; message: string; issued_ts: number; expires_ts: number; used_ts: number | null;
  restart_fee_base_units: string | null; restart_fee_recipient: string | null; restart_fee_token_account: string | null;
  reserve_attempt?: string | null;
}

/** T-PD-37 finding 1: a reservation lapses after this long, but only if no transaction was reported for the note. */
export const RESTART_RESERVATION_S = 600;
const attemptOf = (x: unknown): string | null => (typeof x === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(x) ? x : null);
const signingInProgress = (retryAfter: number) =>
  new ApiError(409, "RESTART_SIGNING_IN_PROGRESS", "A restart is already being signed for this wallet. Do not approve it twice.",
    { "retry-after": String(retryAfter) }, { retry_after_s: retryAfter });

const feeOf = (row: NonceRow): RestartFee | null =>
  row.restart_fee_base_units && row.restart_fee_recipient && row.restart_fee_token_account
    ? { baseUnits: BigInt(row.restart_fee_base_units), recipient: row.restart_fee_recipient, tokenAccount: row.restart_fee_token_account }
    : null;

/**
 * T-PD-13: a restart that pays the fee. Besides ComputeBudget and Lighthouse, the top level is exactly: ATA createIdempotent for the
 * recipient's USDC account, a classic Token transferChecked of exactly the fee in native USDC from the wallet, and the one memo.
 * The effects are read from the meta: the recipient's balance rose by exactly the fee and the wallet's source fell by exactly it,
 * nothing else in tokens moved, and lamports moved only for the network fee and, when this transaction created the recipient's
 * account, that account's rent (paid by the fee payer). Fee mistakes are RESTART_FEE_INVALID; anything else that moves or any
 * other program is TX_EXTRA_INSTRUCTION. Nothing is written on a refusal.
 */
function checkRestartFeeTx(tx: Tx, address: string, message: string, issuedTs: number, fee: RestartFee): void {
  if (tx.failed) throw new ApiError(422, "TX_FAILED", "That transaction failed on chain.");
  const invalid = (why: string) => new ApiError(422, "RESTART_FEE_INVALID", `The restart fee payment is not valid (${why}). Nothing was recorded.`);
  const extra = () => new ApiError(422, "TX_EXTRA_INSTRUCTION", "The restart transaction must hold the fee, one memo and nothing else that moves funds.");
  const core = tx.instructions.map((ix, index) => ({ ix, index })).filter(({ ix }) => !MEMO_TX_COMPANIONS.has(ix.programId));
  if (core.some(({ ix }) => ix.programId !== ASSOCIATED_TOKEN_PROGRAM && ix.programId !== TOKEN_PROGRAM && !MEMO_PROGRAMS.has(ix.programId))) throw extra();
  if (core.filter(({ ix }) => MEMO_PROGRAMS.has(ix.programId)).length !== 1) throw extra();
  if (core.length !== 3) throw invalid("expected the account create, one USDC transfer and the memo");
  const [create, transfer, memo] = core as [typeof core[0], typeof core[0], typeof core[0]];
  const ci = (create.ix.parsed as any)?.info;
  if (create.ix.programId !== ASSOCIATED_TOKEN_PROGRAM || (create.ix.parsed as any)?.type !== "createIdempotent" || !ci || ci.account !== fee.tokenAccount
    || ci.wallet !== fee.recipient || ci.mint !== USDC_MINT || ci.tokenProgram !== TOKEN_PROGRAM) throw invalid("the recipient account create");
  const ti = (transfer.ix.parsed as any)?.info;
  if (transfer.ix.programId !== TOKEN_PROGRAM || (transfer.ix.parsed as any)?.type !== "transferChecked" || !ti || ti.destination !== fee.tokenAccount
    || ti.mint !== USDC_MINT || ti.authority !== address || ti.multisigAuthority !== undefined || ti.tokenAmount?.amount !== fee.baseUnits.toString()
    || ti.tokenAmount?.decimals !== USDC_DECIMALS || typeof ti.source !== "string" || ti.source === fee.tokenAccount) throw invalid("the USDC transfer");
  if (!MEMO_PROGRAMS.has(memo.ix.programId)) throw invalid("the order of instructions");
  if (tx.inner.some((i) => i.programId !== LIGHTHOUSE_PROGRAM && i.parent !== create.index)) throw extra();
  if (!tx.keys.some((k) => k.pubkey === address && k.signer)) throw new ApiError(422, "TX_WRONG_SIGNER", "The transaction was not signed by this wallet.");
  if (memo.ix.parsed !== message) throw new ApiError(422, "MEMO_MISMATCH", "The memo does not match the issued commitment message.");
  if (tx.blockTime < issuedTs - CHAIN_CLOCK_SKEW_S) throw new ApiError(422, "TX_TOO_OLD", "The transaction is older than the commitment message.");
  if (tx.fee > MAX_NETWORK_FEE_LAMPORTS) throw invalid("the network fee is above the app's cap");

  // Token effects, from the meta.
  const dstIdx = tx.keys.findIndex((k) => k.pubkey === fee.tokenAccount);
  const srcIdx = tx.keys.findIndex((k) => k.pubkey === ti.source);
  if (dstIdx < 0 || srcIdx < 0) throw invalid("the accounts are not in the transaction");
  const entry = (l: Tx["preTokens"], i: number) => l.filter((b) => b.index === i);
  for (const l of [tx.preTokens, tx.postTokens]) if (new Set(l.map((b) => b.index)).size !== l.length) throw invalid("duplicate balance records");
  const [dPre, dPost, sPre, sPost] = [entry(tx.preTokens, dstIdx)[0], entry(tx.postTokens, dstIdx)[0], entry(tx.preTokens, srcIdx)[0], entry(tx.postTokens, srcIdx)[0]];
  // T-PD-17: classic Token and 6 decimals on both sides, before and after; a missing program or decimals is refused, as in the app.
  const usdcOf = (b: Tx["preTokens"][number] | undefined, owner: string) =>
    b === undefined || (b.mint === USDC_MINT && b.owner === owner && b.programId === TOKEN_PROGRAM && b.decimals === USDC_DECIMALS);
  if (!dPost || !sPre || !sPost || !usdcOf(dPre, fee.recipient) || !usdcOf(dPost, fee.recipient) || !usdcOf(sPre, address) || !usdcOf(sPost, address)) throw invalid("the balance records");
  const created = dPre === undefined;
  if (dPost.amount - (dPre?.amount ?? 0n) !== fee.baseUnits || sPre.amount - sPost.amount !== fee.baseUnits) throw invalid("the balances do not show exactly the fee");
  const others = (l: Tx["preTokens"]) => new Map(l.filter((b) => b.index !== dstIdx && b.index !== srcIdx).map((b) => [`${b.index}:${b.mint}`, b.amount]));
  const [oPre, oPost] = [others(tx.preTokens), others(tx.postTokens)];
  if (oPre.size !== oPost.size || [...oPre].some(([k, v]) => oPost.get(k) !== v)) throw extra();

  // Lamports: the fee payer pays the network fee and, when the account was created here, its rent; nothing else moves.
  const rent = tx.postLamports[dstIdx]! - tx.preLamports[dstIdx]!;
  if (created ? !(tx.preLamports[dstIdx] === 0n && rent > 0n && rent <= TOKEN_ACCOUNT_RENT_MAX) : rent !== 0n) throw extra();
  const moved = tx.preLamports.some((pre, i) => i !== dstIdx && tx.postLamports[i] !== pre - (i === 0 ? tx.fee + rent : 0n));
  if (moved || dstIdx === 0) throw extra();
}

/** What a transaction paid the fee recipient for this note, in USDC base units: 0n unless it succeeded, was signed by the wallet,
 *  carries this note's memo, and the recipient's USDC account rose. (T-PD-17: such a receipt is never dropped.) */
function feePaid(tx: Tx, address: string, message: string, fee: RestartFee): bigint {
  if (tx.failed || !tx.keys.some((k) => k.pubkey === address && k.signer)) return 0n;
  if (!tx.instructions.some((i) => MEMO_PROGRAMS.has(i.programId) && i.parsed === message)) return 0n;
  const idx = tx.keys.findIndex((k) => k.pubkey === fee.tokenAccount);
  const paid = idx < 0 ? 0n : tokenDelta(tx, (b) => b.index === idx && b.mint === USDC_MINT);
  return paid > 0n ? paid : 0n;
}

const receiptFields = (sig: string, paid: bigint) => ({ signature: sig, unmatched_fee: { signature: sig, amount: usdcText(paid), base_units: paid.toString() } });

/**
 * Record a paid receipt that started no journey (once per signature); returns the body fields that tell the app not to pay again.
 * T-PD-21: the row is a hold on the wallet's paid restarts until reconciliation sets `resolved_ts`. A signature that granted a journey
 * never gets a row: the insert itself checks it, so a lost race against an identical commit cannot record its winning signature.
 */
export async function keepReceipt(db: D1Database, address: string, nonce: string, sig: string, tx: Tx, paid: bigint, reason: string, now: number) {
  await db.prepare(`INSERT OR IGNORE INTO payment_reconciliation (signature, address, reference, amount, paid_ts, reason, recorded_ts)
                    SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE NOT EXISTS (SELECT 1 FROM capital_commitments WHERE tx_signature = ?1)`)
    .bind(sig, address, `restart:${nonce}`, paid.toString(), tx.blockTime, reason, now).run();
  return receiptFields(sig, paid);
}

const unmatched = (details: Record<string, unknown>) => new ApiError(409, "RESTART_FEE_UNMATCHED",
  "This payment reached tradefolio.fi but could not start a journey. It is recorded; do not pay again. Contact support with its signature.", {}, details);

/** T-PD-21: an open hold is a recorded restart-fee receipt that reconciliation has not resolved. Bound as ?1 = wallet. */
const OPEN_HOLD = "address = ?1 AND reference LIKE 'restart:%' AND resolved_ts IS NULL";
interface HoldRow { signature: string; amount: string }
async function openHold(db: D1Database, address: string): Promise<HoldRow | null> {
  return db.prepare(`SELECT signature, amount FROM payment_reconciliation WHERE ${OPEN_HOLD} ORDER BY recorded_ts, signature LIMIT 1`).bind(address).first<HoldRow>();
}
const holdError = (h: HoldRow, extra: Record<string, unknown> = {}) =>
  unmatched({ ...receiptFields(h.signature, /^\d+$/.test(h.amount) ? BigInt(h.amount) : 0n), ...extra });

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
  const row = nonce ? await db.prepare(`SELECT address, journey, amount_micro_usd, message, issued_ts, expires_ts, used_ts, restart_fee_base_units, restart_fee_recipient,
                                               restart_fee_token_account, reserve_attempt FROM capital_nonces WHERE nonce = ?1`).bind(nonce).first<NonceRow>() : null;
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
  const fee = feeOf(row);
  const current = await latestCommitment(db, address);
  // T-PD-21: while a hold is open, no restart is granted. Another paid receipt reported meanwhile is recorded too, never dropped.
  if (row.journey > 1) {
    const hold = await openHold(db, address);
    if (hold) {
      if (fee && typeof txSig === "string" && txSig !== hold.signature && rpc) {
        const found = await recordedTransaction(db, rpc, txSig, now, "capital", address);
        const paid = found.kind === "ok" ? feePaid(found.tx, address, row.message, fee) : 0n;
        if (found.kind === "ok" && paid > 0n) await keepReceipt(db, address, nonce!, txSig, found.tx, paid, "RESTART_FEE_HELD", now);
      }
      throw holdError(hold, { current_journey: current?.journey ?? null });
    }
  }
  const taken = (current?.journey ?? 0) >= row.journey;
  // T-PD-17: a paid receipt for a journey that another receipt already started (or for a used note) is kept, not refused away.
  if (fee && typeof txSig === "string" && (taken || row.used_ts !== null) && rpc) {
    if (await db.prepare("SELECT 1 AS x FROM capital_commitments WHERE tx_signature = ?1").bind(txSig).first()) {
      throw new ApiError(409, "TX_ALREADY_USED", "That transaction already committed capital.");
    }
    const found = await recordedTransaction(db, rpc, txSig, now, "capital", address);
    if (found.kind === "not_found") throw new ApiError(404, "TX_NOT_FOUND", "That transaction was not found on chain yet.");
    if (found.kind === "not_finalized") throw new ApiError(409, "TX_NOT_FINALIZED", "That transaction is not finalized yet. Try again in a few seconds.");
    const paid = feePaid(found.tx, address, row.message, fee);
    if (paid > 0n) throw unmatched({ ...(await keepReceipt(db, address, nonce!, txSig, found.tx, paid, "RESTART_FEE_UNMATCHED", now)), current_journey: current?.journey ?? null });
  }
  if (taken) throw new ApiError(409, "CAPITAL_ALREADY_COMMITTED", "This journey's capital is already committed and cannot be changed.");
  if (row.used_ts !== null) throw new ApiError(409, "CAPITAL_NONCE_USED", "This commitment request was already used.");
  // A memo transaction may be reported late (the app or this server was unreachable after it landed). It still counts if Solana put
  // it in a block before the message expired; the block time is checked once the transaction is read.
  const lateMemo = policy.form === "memo_tx" && txSig !== undefined && signedB64 === null && sigB64 === null;
  const deadline = row.expires_ts + (feeOf(row) && txSig !== undefined ? RESTART_FEE_LATE_REPORT_S : lateMemo ? CAPITAL_LATE_REPORT_S : 0);
  if (now >= deadline) throw new ApiError(409, "CAPITAL_NONCE_EXPIRED", "This commitment request has expired. Ask for a new one.");

  if (fee && txSig === undefined) throw new ApiError(422, "RESTART_FEE_INVALID", "This restart costs a fee, paid in the commitment transaction. Nothing was recorded.");
  if (fee && typeof txSig === "string") {
    // T-PD-37 finding 1: a paid restart commits only with the attempt that holds the note's reservation. A paid receipt from any other
    // attempt is kept as unmatched (a hold), never dropped; anything else is refused while the reservation stands.
    const attemptId = attemptOf(body.attempt_id);
    if (!attemptId || row.reserve_attempt == null || attemptId !== row.reserve_attempt) {
      if (rpc) {
        const found = await recordedTransaction(db, rpc, txSig, now, "capital", address);
        const paid = found.kind === "ok" ? feePaid(found.tx, address, row.message, fee) : 0n;
        if (found.kind === "ok" && paid > 0n) {
          throw unmatched({ ...(await keepReceipt(db, address, nonce!, txSig, found.tx, paid, "RESTART_FEE_UNMATCHED", now)), current_journey: current?.journey ?? null });
        }
      }
      throw signingInProgress(RESTART_RESERVATION_S);
    }
    // from now on the reservation stays until the receipt is committed or held: it no longer lapses
    await db.prepare("UPDATE capital_nonces SET reported_ts = COALESCE(reported_ts, ?2) WHERE nonce = ?1").bind(nonce, now).run();
  }
  if (policy.form === "message" && txSig !== undefined && !fee) throw new ApiError(422, "TX_NOT_ACCEPTED", "This server is configured for a signed message, not a transaction.");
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

  let landedTx: Tx | null = null;
  if (txSig !== undefined) {
    if (await db.prepare("SELECT 1 AS x FROM capital_commitments WHERE tx_signature = ?1").bind(txSig).first()) {
      throw new ApiError(409, "TX_ALREADY_USED", "That transaction already committed capital.");
    }
    if (!rpc) throw new ApiError(503, "RPC_NOT_CONFIGURED", "On-chain verification is not configured on this server.");
    const found = await recordedTransaction(db, rpc, txSig, now, "capital", address);
    if (found.kind === "not_found") throw new ApiError(404, "TX_NOT_FOUND", "That transaction was not found on chain yet.");
    if (found.kind === "not_finalized") throw new ApiError(409, "TX_NOT_FINALIZED", "That transaction is not finalized yet. Try again in a few seconds.");
    landedTx = found.tx;
    try {
      if (fee) checkRestartFeeTx(found.tx, address, row.message, row.issued_ts, fee);
      else checkMemoTx(found.tx, address, row.message, row.issued_ts);
    } catch (e) {
      // T-PD-17: a refused transaction that nonetheless paid the fee keeps its code, and its receipt is recorded and returned.
      const paid = fee && e instanceof ApiError ? feePaid(found.tx, address, row.message, fee) : 0n;
      if (paid > 0n) Object.assign((e as ApiError).details, await keepReceipt(db, address, nonce!, txSig, found.tx, paid, (e as ApiError).code, now));
      throw e;
    }
    const landed = found.tx.blockTime;
    if (landed > row.expires_ts) {
      const paid = fee ? feePaid(found.tx, address, row.message, fee) : 0n;
      if (paid > 0n) throw unmatched(await keepReceipt(db, address, nonce!, txSig, found.tx, paid, "RESTART_FEE_LANDED_LATE", now));
      throw new ApiError(409, "CAPITAL_NONCE_EXPIRED", "This commitment request has expired. Ask for a new one.");
    }
  }

  // T-PD-17: a paid receipt that loses the write below to a concurrent commit is kept and answered RESTART_FEE_UNMATCHED.
  // T-PD-21 P1.2: first re-read the winner. The same nonce and signature won: this is an identical concurrent retry, answered as a
  // sequential retry is (finish the transition, 201), with no reconciliation row. Otherwise the answer carries the current journey.
  const currentJourney = async () => ({ current_journey: (await latestCommitment(db, address))?.journey ?? null });
  const sameWinner = async () => {
    const w = await db.prepare("SELECT nonce, tx_signature FROM capital_commitments WHERE address = ?1 AND journey = ?2").bind(address, row.journey)
      .first<{ nonce: string | null; tx_signature: string | null }>();
    return w !== null && w.nonce === nonce && typeof txSig === "string" && w.tx_signature === txSig;
  };
  const keepIfPaid = async (reason: string) => {
    const paid = fee && landedTx && typeof txSig === "string" ? feePaid(landedTx, address, row.message, fee) : 0n;
    if (paid > 0n) throw unmatched({ ...(await keepReceipt(db, address, nonce!, txSig as string, landedTx!, paid, reason, now)), ...(await currentJourney()) });
  };
  const restartGuard = row.journey > 1 ? 1 : 0;
  // One transaction: consume the nonce (still unexpired at write time), insert this journey's commitment, and, when the wallet has no
  // stored account in an earlier journey, close the previous journey's summary from its commitment (nothing was traded in it).
  const ts = clock();
  let results: D1Result[];
  try {
    results = await db.batch([
      // T-PD-21: a restart is never granted while a hold is open, checked in the same statement that consumes the nonce
      db.prepare(`UPDATE capital_nonces SET used_ts = ?1 WHERE nonce = ?2 AND address = ?3 AND used_ts IS NULL AND expires_ts + ?4 > max(?1, unixepoch())
                    AND (?5 = 0 OR NOT EXISTS (SELECT 1 FROM payment_reconciliation WHERE address = ?3 AND reference LIKE 'restart:%' AND resolved_ts IS NULL))`)
        .bind(ts, nonce, address, deadline - row.expires_ts, restartGuard),
      db.prepare(`INSERT INTO capital_commitments (address, journey, amount_micro_usd, committed_ts, nonce, message, signature, tx_signature, legacy, restart_fee_base_units)
                  SELECT ?1,?2,?3,?4,?5,?6,?7,?8,0,?9 WHERE changes() = 1`).bind(address, row.journey, row.amount_micro_usd, ts, nonce, row.message, signature, txSig ?? null, fee?.baseUnits.toString() ?? null),
      db.prepare(`INSERT OR IGNORE INTO journey_summaries (address, journey, epoch, capital_micro_usd, started_ts, ended_ts, final_cash_micro_usd, final_equity_micro_usd,
                    realized_pnl_micro_usd, fees_paid_micro_usd, orders_total, orders_open_at_end)
                  SELECT c.address, c.journey, NULL, c.amount_micro_usd, c.committed_ts, ?3, c.amount_micro_usd, c.amount_micro_usd, 0, 0, 0, 0
                  FROM capital_commitments c WHERE c.address = ?1 AND c.journey = ?2 - 1 AND changes() = 1
                    AND NOT EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND journey < ?2)`).bind(address, row.journey, ts),
    ]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/UNIQUE|PRIMARY KEY/i.test(msg) && await sameWinner()) {
      await completeTransition(db, address, clock);
      return capitalView(db, env, address);
    }
    if (/UNIQUE|PRIMARY KEY/i.test(msg) && /tx_signature/.test(msg)) throw new ApiError(409, "TX_ALREADY_USED", "That transaction already committed capital.");
    if (/UNIQUE|PRIMARY KEY/i.test(msg)) {
      await keepIfPaid("RESTART_FEE_UNMATCHED");
      throw new ApiError(409, "CAPITAL_ALREADY_COMMITTED", "This journey's capital is already committed and cannot be changed.", {}, await currentJourney());
    }
    throw e;
  }
  if ((results[0]!.meta.changes ?? 0) !== 1) {
    if (await sameWinner()) {
      await completeTransition(db, address, clock);
      return capitalView(db, env, address);
    }
    const cur = await db.prepare("SELECT used_ts FROM capital_nonces WHERE nonce = ?1").bind(nonce).first<{ used_ts: number | null }>();
    if (cur?.used_ts == null && restartGuard) { // a hold opened while this receipt was verified: keep this receipt too, grant nothing
      const hold = await openHold(db, address);
      if (hold) {
        const paid = fee && landedTx && typeof txSig === "string" ? feePaid(landedTx, address, row.message, fee) : 0n;
        if (paid > 0n) await keepReceipt(db, address, nonce!, txSig as string, landedTx!, paid, "RESTART_FEE_HELD", now);
        throw holdError(hold, await currentJourney());
      }
    }
    await keepIfPaid(cur?.used_ts != null ? "RESTART_FEE_UNMATCHED" : "RESTART_FEE_LANDED_LATE");
    if (cur?.used_ts != null) throw new ApiError(409, "CAPITAL_NONCE_USED", "This commitment request was already used.", {}, await currentJourney());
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
    `SELECT s.journey, s.capital_micro_usd, s.started_ts, s.ended_ts, s.final_cash_micro_usd, s.final_equity_micro_usd, s.realized_pnl_micro_usd, s.fees_paid_micro_usd,
            s.orders_total, s.orders_open_at_end, c.restart_fee_base_units
     FROM journey_summaries s LEFT JOIN capital_commitments c ON c.address = s.address AND c.journey = s.journey
     WHERE s.address = ?1 ORDER BY s.journey DESC LIMIT 200`,
  ).bind(address).all<Record<string, number> & { restart_fee_base_units: string | null }>();
  // T-PD-13: what each journey's start paid, "5.00", or null (journey 1, legacy, fee off).
  const journeys = rows.results.map(({ restart_fee_base_units: f, ...j }) => ({ ...j, restart_fee: f ? usdcText(f) : null }));
  return { address, current_journey: current?.journey ?? null, journeys };
}
