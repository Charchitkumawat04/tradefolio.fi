// T-PD-03 part B: the plan-and-diary entitlement. 30 days per verified USDC payment to the founder's wallet, no automatic renewal.
// The backend holds no key, never signs and never moves funds: it hands out payment instructions and reads finalized transactions.
// The recipient address, the RPC URL and the allow-list come only from Worker configuration (secrets), never from a committed file.
import { validAddress } from "../lib/auth.ts";
import { base58Encode, randomBytes } from "../lib/encoding.ts";
import { ApiError } from "../lib/errors.ts";
import { ASSOCIATED_TOKEN_PROGRAM, associatedTokenAddress, CHAIN_CLOCK_SKEW_S, type Instruction, MEMO_PROGRAMS, recordedTransaction, type Rpc, rpcFrom, TOKEN_2022_PROGRAM, TOKEN_PROGRAM, type TokenBalance, tokenDelta, type Tx, TxVersionUnsupported, validTxSignature } from "../lib/solana.ts";

export const PERIOD_DAYS = 30;
const PERIOD_S = PERIOD_DAYS * 86_400;
export const REFERENCE_RETENTION_S = 7 * 86_400; // housekeeping; above the largest allowed PAYMENT_MAX_AGE_S
const LABEL = "tradefolio.fi";
const PAY_MESSAGE = `tradefolio.fi plan and diary, ${PERIOD_DAYS} days`;

export interface PayEnv {
  PAYMENTS_ENABLED?: string;
  PAYMENT_RECIPIENT?: string;
  PAYMENT_MINT?: string;
  PAYMENT_AMOUNT?: string;
  PAYMENT_DECIMALS?: string;
  PAYMENT_TOKEN_SYMBOL?: string;
  PAYMENT_MAX_AGE_S?: string;
  SOLANA_RPC_URL?: string;
  SOLANA_RPC_URL_2?: string;
  SUBSCRIPTION_ALLOWLIST?: string;
}

interface PayConfig { recipient: string; recipientAta: string; mint: string; amount: bigint; decimals: number; symbol: string; maxAgeS: number; rpc: Rpc }

/** Only the exact word "true" opens payments. */
export const paymentsOpen = (env: PayEnv): boolean => env.PAYMENTS_ENABLED === "true";

function allowlist(env: PayEnv): Set<string> {
  return new Set((env.SUBSCRIPTION_ALLOWLIST ?? "").split(",").map((s) => s.trim()).filter((s) => validAddress(s)));
}

/** The payment configuration, or a clear refusal: 403 when payments are off, 503 when a setting is missing or malformed. */
async function payConfig(env: PayEnv, fetchFn: typeof fetch): Promise<PayConfig> {
  if (!paymentsOpen(env)) throw new ApiError(403, "PAYMENTS_NOT_OPEN", "Payments are not open yet.");
  const bad = () => new ApiError(503, "PAYMENTS_MISCONFIGURED", "Payments are not available right now.");
  const { PAYMENT_RECIPIENT: recipient, PAYMENT_MINT: mint, PAYMENT_AMOUNT: amount, PAYMENT_DECIMALS: decimals } = env;
  const maxAge = env.PAYMENT_MAX_AGE_S ?? "86400";
  const rpc = rpcFrom(env.SOLANA_RPC_URL, fetchFn, env.SOLANA_RPC_URL_2);
  if (!validAddress(recipient) || !validAddress(mint) || !amount || !/^[1-9]\d{0,18}$/.test(amount) || !decimals || !/^\d{1,2}$/.test(decimals) || Number(decimals) > 18
    || !/^\d{1,7}$/.test(maxAge) || Number(maxAge) < 600 || Number(maxAge) > 3 * 86_400 || !rpc) throw bad();
  return {
    recipient, recipientAta: await associatedTokenAddress(recipient, mint), mint, amount: BigInt(amount), decimals: Number(decimals),
    symbol: /^[A-Za-z0-9]{1,10}$/.test(env.PAYMENT_TOKEN_SYMBOL ?? "") ? env.PAYMENT_TOKEN_SYMBOL! : "USDC", maxAgeS: Number(maxAge), rpc,
  };
}

/** 12000000 with 6 decimals -> "12"; 12500000 -> "12.5". */
export function formatUnits(amount: bigint, decimals: number): string {
  const s = amount.toString().padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals) || "0";
  const frac = decimals ? s.slice(s.length - decimals).replace(/0+$/, "") : "";
  return frac ? `${whole}.${frac}` : whole;
}
const display = (amount: bigint, decimals: number) => {
  const [w, f = ""] = formatUnits(amount, decimals).split(".");
  return `${w}.${f.padEnd(2, "0")}`;
};
const memoFor = (reference: string) => `tradefolio.fi subscription ${reference}`;

/** Active or not, and until when. An allow-listed wallet (testing) is active with no end; a paid one until its latest expiry. */
export async function entitlement(db: D1Database, env: PayEnv, address: string, now: number) {
  const open = paymentsOpen(env);
  if (allowlist(env).has(address)) return { address, active: true, until_ts: null as number | null, source: "ALLOWLIST" as string | null, payments_open: open };
  const row = await db.prepare("SELECT MAX(expires_ts) AS until FROM subscription_payments WHERE address = ?1").bind(address).first<{ until: number | null }>();
  const until = row?.until ?? null;
  const active = until !== null && now < until;
  return { address, active, until_ts: until, source: active ? "PAYMENT" : null, payments_open: open };
}

/**
 * What to pay (T-PD-05 finding 7): each purchase gets its own durable intent, a one-time reference bound to this wallet, stored with
 * the terms it was issued with and its expiry. `reference` reads an existing pending intent back (a retry of the same purchase).
 */
export const MAX_OPEN_INTENTS = 10;

interface IntentRow {
  reference: string; address: string; created_ts: number; used_signature: string | null; used_ts: number | null; expires_ts: number | null;
  recipient: string | null; recipient_ata: string | null; mint: string | null; amount: string | null; decimals: number | null; symbol: string | null;
}
const INTENT_COLUMNS = "reference, address, created_ts, used_signature, used_ts, expires_ts, recipient, recipient_ata, mint, amount, decimals, symbol";
const unknownIntent = () => new ApiError(404, "PAYMENT_INTENT_UNKNOWN", "No such payment for this wallet.");

/** The terms an intent was issued with, or null for a row without terms (issued before migration 0009). */
function termsOf(row: IntentRow) {
  if (row.expires_ts === null || !row.recipient || !row.recipient_ata || !row.mint || !row.amount || !/^[1-9]\d{0,18}$/.test(row.amount) || row.decimals === null) return null;
  return { recipient: row.recipient, recipientAta: row.recipient_ata, mint: row.mint, amount: BigInt(row.amount), decimals: row.decimals, symbol: row.symbol ?? "USDC", expiresTs: row.expires_ts };
}

async function intentOf(db: D1Database, address: string, reference: string): Promise<IntentRow | null> {
  const row = await db.prepare(`SELECT ${INTENT_COLUMNS} FROM payment_references WHERE reference = ?1`).bind(reference).first<IntentRow>();
  return row && row.address === address ? row : null;
}

function instructionsBody(row: IntentRow) {
  const t = termsOf(row)!;
  const memo = memoFor(row.reference);
  const q = [
    ["amount", formatUnits(t.amount, t.decimals)], ["spl-token", t.mint], ["reference", row.reference], ["label", LABEL], ["message", PAY_MESSAGE], ["memo", memo],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
  return {
    recipient: t.recipient, recipient_token_account: t.recipientAta, mint: t.mint, token_symbol: t.symbol, decimals: t.decimals,
    amount: t.amount.toString(), amount_display: display(t.amount, t.decimals), period_days: PERIOD_DAYS, auto_renew: false,
    reference: row.reference, memo, reference_expires_ts: t.expiresTs, solana_pay_url: `solana:${t.recipient}?${q}`,
  };
}

export async function paymentInstructions(db: D1Database, env: PayEnv, fetchFn: typeof fetch, address: string, now: number, reference?: string | null) {
  const cfg = await payConfig(env, fetchFn);
  if (reference !== undefined && reference !== null) {
    const row = validAddress(reference) ? await intentOf(db, address, reference) : null;
    const t = row ? termsOf(row) : null;
    if (!row || !t || row.used_signature !== null || now >= t.expiresTs) throw unknownIntent();
    return instructionsBody(row);
  }
  const open = await db.prepare("SELECT COUNT(*) AS n FROM payment_references WHERE address = ?1 AND used_signature IS NULL AND expires_ts > ?2").bind(address, now).first<{ n: number }>();
  if ((open?.n ?? 0) >= MAX_OPEN_INTENTS) throw new ApiError(429, "TOO_MANY_OPEN_PAYMENTS", "Too many unfinished payments. Finish one or wait until they expire.");
  const row: IntentRow = {
    reference: base58Encode(randomBytes(32)), address, created_ts: now, used_signature: null, used_ts: null, expires_ts: now + cfg.maxAgeS,
    recipient: cfg.recipient, recipient_ata: cfg.recipientAta, mint: cfg.mint, amount: cfg.amount.toString(), decimals: cfg.decimals, symbol: cfg.symbol,
  };
  await db.prepare("INSERT INTO payment_references (reference, address, created_ts, expires_ts, recipient, recipient_ata, mint, amount, decimals, symbol) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)")
    .bind(row.reference, address, now, row.expires_ts, row.recipient, row.recipient_ata, row.mint, row.amount, row.decimals, row.symbol).run();
  return instructionsBody(row);
}

/** Pending, paid or expired: the wallet's own intent only. */
export async function paymentIntent(db: D1Database, address: string, reference: string, now: number) {
  const row = validAddress(reference) ? await intentOf(db, address, reference) : null;
  if (!row) throw unknownIntent();
  const t = termsOf(row);
  const status = row.used_signature !== null ? "paid" : t && now < t.expiresTs ? "pending" : "expired";
  const paid = row.used_signature !== null
    ? await db.prepare("SELECT paid_ts FROM subscription_payments WHERE signature = ?1").bind(row.used_signature).first<{ paid_ts: number }>()
    : null;
  return { reference: row.reference, status, expires_ts: row.expires_ts, signature: row.used_signature, paid_ts: paid?.paid_ts ?? null };
}

const refuse = (status: number, code: string, message: string) => new ApiError(status, code, message);
const incomplete = () => refuse(503, "RPC_UNAVAILABLE", "The Solana network gave incomplete or contradictory evidence. Nothing was recorded. Try again shortly.");

type Info = Record<string, unknown>;
const infoOf = (i: Instruction): Info | null => {
  const p = i.parsed as { info?: unknown } | null;
  return p && typeof p === "object" && p.info && typeof p.info === "object" ? (p.info as Info) : null;
};
const typeOf = (i: Instruction): string | null => {
  const p = i.parsed as { type?: unknown } | null;
  return p && typeof p === "object" && typeof p.type === "string" ? p.type : null;
};
const TOKEN_PROGRAMS = new Set([TOKEN_PROGRAM, TOKEN_2022_PROGRAM]);
const isTransfer = (i: Instruction) => TOKEN_PROGRAMS.has(i.programId) && (typeOf(i) === "transfer" || typeOf(i) === "transferChecked");
const destinationOf = (i: Instruction) => infoOf(i)?.destination;

/**
 * Finding 2 (T-PD-05): the payment is attributed from the one top-level classic SPL Token transfer into the recipient's derived
 * associated token account, signed by the session wallet as authority, from a token account the session wallet owns, for the
 * configured mint and decimals. The transaction's own balance records must agree with it: unique entries, right owner, right
 * program, right decimals, and a credit equal to the transfer. An absent pre-balance of the payment account counts as zero only when
 * the same transaction creates that account. Transfers made through a program (inner instructions) are declined explicitly.
 * Returns the amount paid (at least the price).
 */
export function attributePayment(tx: Tx, cfg: { mint: string; decimals: number; amount: bigint; recipient: string; recipientAta: string; symbol: string }, address: string): bigint {
  const wrongToken = () => refuse(422, "WRONG_TOKEN", `The payment must be in ${cfg.symbol}.`);
  const wrongPayer = () => refuse(422, "WRONG_PAYER", "That payment was not made by this wallet.");
  if (tx.inner.some((i) => isTransfer(i) && destinationOf(i) === cfg.recipientAta)) {
    throw refuse(422, "TRANSFER_NOT_TOP_LEVEL", "The payment was made through a program call. Only a direct token transfer is accepted.");
  }
  const top = tx.instructions.filter((i) => isTransfer(i) && destinationOf(i) === cfg.recipientAta);
  if (top.length > 1) throw refuse(422, "AMBIGUOUS_PAYMENT", "The transaction holds more than one transfer to the payment account.");
  if (top.length === 0) {
    const recipientIndex = tx.keys.findIndex((k) => k.pubkey === cfg.recipient);
    const otherToken = tokenDelta(tx, (b) => b.owner === cfg.recipient && b.mint !== cfg.mint) > 0n
      || (recipientIndex >= 0 && tx.postLamports[recipientIndex]! > tx.preLamports[recipientIndex]!);
    if (otherToken) throw wrongToken();
    throw refuse(422, "WRONG_RECIPIENT", "The payment did not reach the tradefolio.fi payment account.");
  }
  const t = top[0]!;
  if (t.programId !== TOKEN_PROGRAM) throw wrongToken(); // Token-2022 and anything else
  const info = infoOf(t)!;
  if (info.multisigAuthority !== undefined || info.authority !== address || !tx.keys.some((k) => k.pubkey === address && k.signer)) throw wrongPayer();
  const source = info.source;
  if (typeof source !== "string" || source === cfg.recipientAta) throw wrongPayer();
  let amount: bigint | null;
  if (typeOf(t) === "transferChecked") {
    const ta = info.tokenAmount as { amount?: unknown; decimals?: unknown } | undefined;
    if (info.mint !== cfg.mint || ta?.decimals !== cfg.decimals) throw wrongToken();
    amount = typeof ta?.amount === "string" && /^\d{1,20}$/.test(ta.amount) ? BigInt(ta.amount) : null;
  } else {
    amount = typeof info.amount === "string" && /^\d{1,20}$/.test(info.amount) ? BigInt(info.amount) : null;
  }
  if (amount === null) throw incomplete();

  // The balance records, one entry per account and side at most.
  const one = (list: TokenBalance[], index: number): TokenBalance | null => {
    const found = list.filter((b) => b.index === index);
    if (found.length > 1) throw incomplete();
    return found[0] ?? null;
  };
  const check = (b: TokenBalance, owner: string, onOwner: () => ApiError) => {
    if (b.mint !== cfg.mint || b.programId !== TOKEN_PROGRAM || b.decimals !== cfg.decimals) throw wrongToken();
    if (b.owner !== owner) throw onOwner();
  };
  const ataIndex = tx.keys.findIndex((k) => k.pubkey === cfg.recipientAta);
  const srcIndex = tx.keys.findIndex((k) => k.pubkey === source);
  if (ataIndex < 0 || srcIndex < 0) throw incomplete();
  const wrongRecipient = () => refuse(422, "WRONG_RECIPIENT", "The payment did not reach the tradefolio.fi payment account.");
  const dstPost = one(tx.postTokens, ataIndex);
  const srcPre = one(tx.preTokens, srcIndex);
  const srcPost = one(tx.postTokens, srcIndex);
  if (!dstPost || !srcPre || !srcPost) throw incomplete();
  check(dstPost, cfg.recipient, wrongRecipient);
  check(srcPre, address, wrongPayer);
  check(srcPost, address, wrongPayer);
  let dstPre = one(tx.preTokens, ataIndex);
  if (dstPre) check(dstPre, cfg.recipient, wrongRecipient);
  else {
    const created = tx.instructions.some((i) => {
      const x = infoOf(i);
      return i.programId === ASSOCIATED_TOKEN_PROGRAM && (typeOf(i) === "create" || typeOf(i) === "createIdempotent")
        && x?.account === cfg.recipientAta && x?.wallet === cfg.recipient && x?.mint === cfg.mint && x?.tokenProgram === TOKEN_PROGRAM;
    });
    if (!created) throw incomplete();
    dstPre = { ...dstPost, amount: 0n };
  }
  const credit = dstPost.amount - dstPre.amount;
  const debit = srcPre.amount - srcPost.amount;
  if (credit !== amount || debit < amount) throw incomplete();
  if (amount < cfg.amount) throw refuse(422, "AMOUNT_TOO_LOW", `The payment is below ${display(cfg.amount, cfg.decimals)} ${cfg.symbol}.`);
  return amount;
}

/** References the transaction names: the reference of each tradefolio.fi memo, and each account key (Solana Pay). Bounded. */
export function namedReferences(tx: Tx): string[] { // exported for bench/cpu.ts
  const prefix = memoFor("");
  const fromMemo = [...tx.instructions, ...tx.inner]
    .filter((i) => MEMO_PROGRAMS.has(i.programId) && typeof i.parsed === "string" && (i.parsed as string).startsWith(prefix))
    .map((i) => (i.parsed as string).slice(prefix.length));
  return [...new Set([...fromMemo, ...tx.keys.map((k) => k.pubkey)])].filter((r) => validAddress(r)).slice(0, 90);
}

/**
 * Grant 30 days for a finalized payment, only if every check holds; otherwise refuse with a specific code and write nothing.
 * T-PD-05 finding 7: the payment belongs to exactly one of this wallet's intents (named in the body, or the one the transaction
 * carries), is checked against that intent's own terms, and must have landed before the intent expired. A second genuine payment for
 * an intent that is already paid grants nothing and is recorded for reconciliation. Cheap checks run before any RPC call.
 */
export async function verifyPayment(db: D1Database, env: PayEnv, fetchFn: typeof fetch, address: string, signature: unknown, clock: () => number, reference?: unknown) {
  const cfg = await payConfig(env, fetchFn);
  if (!validTxSignature(signature)) throw refuse(400, "INVALID_SIGNATURE", "signature must be a base58 transaction signature.");
  const redeemed = () => refuse(409, "SIGNATURE_ALREADY_REDEEMED", "That payment was already redeemed.");
  if (await db.prepare("SELECT 1 AS x FROM subscription_payments WHERE signature = ?1").bind(signature).first()) throw redeemed();
  const noRef = () => refuse(422, "REFERENCE_MISSING", "The payment does not carry a payment reference issued to this wallet.");
  let named: IntentRow | null = null;
  if (reference !== undefined && reference !== null) {
    named = typeof reference === "string" && validAddress(reference) ? await intentOf(db, address, reference) : null;
    if (!named) throw noRef();
  } else if (!(await db.prepare("SELECT 1 AS x FROM payment_references WHERE address = ?1 LIMIT 1").bind(address).first())) throw noRef();

  const found = await recordedTransaction(db, cfg.rpc, signature, clock(), "payment", address).catch(async (e) => {
    // T-PD-05 addendum: a version 1 transaction is not read. It may still be a real payment, so it is kept for reconciliation
    // (amount and reference unknown until the founder reads it) and the answer is final, not a retry loop.
    if (e instanceof TxVersionUnsupported) {
      await db.prepare("INSERT OR IGNORE INTO payment_reconciliation (signature, address, reference, amount, paid_ts, reason, recorded_ts) VALUES (?1,?2,?3,'unknown',?4,'TX_VERSION_UNSUPPORTED',?4)")
        .bind(signature, address, named?.reference ?? "unknown", clock()).run();
    }
    throw e;
  });
  if (found.kind === "not_found") throw refuse(404, "TX_NOT_FOUND", "That transaction was not found on chain yet.");
  if (found.kind === "not_finalized") throw refuse(409, "TX_NOT_FINALIZED", "That transaction is not finalized yet. Try again in a few seconds.");
  const tx = found.tx;
  // T-PD-10 F2: no age limit on the report. A payment is bound to one of this wallet's intents by the rules below, and the
  // signature is a primary key, so a payment that landed inside its intent counts however late it is reported, for as long as the
  // intent is retained (7 days). Every final refusal from here on, for a transaction that credited the recipient's account, is
  // recorded for reconciliation: the money may be real.
  try {
    return await grant(db, env, cfg, address, signature, tx, named, clock, noRef, redeemed);
  } catch (e) {
    if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.code !== "SIGNATURE_ALREADY_REDEEMED") {
      // QAS recheck P1.1: the credit is measured against the terms of every intent of this wallet the request or the transaction
      // names (the recipient account and mint they were issued with) as well as the current configuration, so a change of
      // recipient cannot hide a real payment. A failed transaction is reverted on chain: it moved nothing.
      const refs = [...new Set([...(named ? [named.reference] : []), ...namedReferences(tx)])];
      const intents = refs.length === 0 ? [] : (await db.prepare(`SELECT reference, recipient_ata, mint FROM payment_references WHERE address = ?1 AND reference IN (${refs.map((_, i) => `?${i + 2}`).join(",")})`)
        .bind(address, ...refs).all<{ reference: string; recipient_ata: string | null; mint: string | null }>()).results;
      const places = [{ mint: cfg.mint, ata: cfg.recipientAta }, ...intents.filter((i) => i.recipient_ata && i.mint).map((i) => ({ mint: i.mint!, ata: i.recipient_ata! }))];
      const unique = [...new Map(places.map((p) => [`${p.mint}:${p.ata}`, p])).values()];
      const credit = tx.failed ? 0n : unique.reduce((best, p) => {
        const d = tokenDelta(tx, (b) => b.mint === p.mint && tx.keys[b.index]?.pubkey === p.ata);
        return d > best ? d : best;
      }, 0n);
      if (credit > 0n) {
        const ref = named?.reference ?? intents[0]?.reference ?? namedReferences(tx)[0] ?? "unknown";
        await db.prepare("INSERT OR IGNORE INTO payment_reconciliation (signature, address, reference, amount, paid_ts, reason, recorded_ts) VALUES (?1,?2,?3,?4,?5,?6,?7)")
          .bind(signature, address, ref, credit.toString(), tx.blockTime, e.code, clock()).run();
      }
    }
    throw e;
  }
}

async function grant(
  db: D1Database, env: PayEnv, cfg: PayConfig, address: string, signature: string, tx: Tx, named: IntentRow | null, clock: () => number,
  noRef: () => ApiError, redeemed: () => ApiError,
) {
  if (tx.failed) throw refuse(422, "TX_FAILED", "That transaction failed on chain. Nothing was paid.");

  // Exactly one of this wallet's intents, looked up directly by the references the transaction names.
  const names = namedReferences(tx);
  const mine = names.length === 0 ? [] : (await db.prepare(`SELECT ${INTENT_COLUMNS} FROM payment_references WHERE address = ?1 AND reference IN (${names.map((_, i) => `?${i + 2}`).join(",")})`)
    .bind(address, ...names).all<IntentRow>()).results;
  if (mine.length > 1) throw refuse(422, "AMBIGUOUS_PAYMENT", "The transaction carries more than one of this wallet's payment references.");
  const intent = mine[0] ?? null;
  if (!intent || (named && named.reference !== intent.reference)) throw noRef();
  const terms = termsOf(intent);
  if (!terms) throw refuse(422, "REFERENCE_EXPIRED", "That payment reference has expired. Nothing was granted.");

  const received = attributePayment(tx, terms, address);
  if (tx.blockTime < intent.created_ts - CHAIN_CLOCK_SKEW_S) throw refuse(422, "TX_TOO_OLD", "That transaction is older than its payment reference.");
  if (tx.blockTime > terms.expiresTs) throw refuse(422, "REFERENCE_EXPIRED", "The payment landed after its payment reference expired. Nothing was granted.");

  const alreadyPaid = async () => {
    await db.prepare("INSERT OR IGNORE INTO payment_reconciliation (signature, address, reference, amount, paid_ts, reason, recorded_ts) VALUES (?1,?2,?3,?4,?5,'INTENT_ALREADY_PAID',?6)")
      .bind(signature, address, intent.reference, received.toString(), tx.blockTime, clock()).run();
    return refuse(409, "REFERENCE_ALREADY_PAID", "This payment reference was already paid by another transaction. This payment was recorded for the team to settle by hand. Nothing more was granted.");
  };
  if (intent.used_signature !== null) throw await alreadyPaid();

  // One transaction: spend the intent (still unpaid, and the payment landed before its expiry), then record the payment only if that
  // changed a row. The signature is the primary key.
  const ts = clock();
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare("UPDATE payment_references SET used_signature = ?1, used_ts = ?2 WHERE reference = ?3 AND address = ?4 AND used_signature IS NULL AND expires_ts >= ?5")
        .bind(signature, ts, intent.reference, address, tx.blockTime),
      db.prepare(`INSERT INTO subscription_payments (signature, address, amount, paid_ts, expires_ts)
                  SELECT ?1, ?2, ?3, ?4, max(?5, COALESCE((SELECT MAX(expires_ts) FROM subscription_payments WHERE address = ?2), 0)) + ?6 WHERE changes() = 1`)
        .bind(signature, address, received.toString(), tx.blockTime, ts, PERIOD_S),
    ]);
  } catch (e) {
    if (/UNIQUE|PRIMARY KEY/i.test(e instanceof Error ? e.message : "")) throw redeemed();
    throw e;
  }
  if ((results[1]!.meta.changes ?? 0) !== 1) {
    if (await db.prepare("SELECT 1 AS x FROM subscription_payments WHERE signature = ?1").bind(signature).first()) throw redeemed();
    throw await alreadyPaid(); // another signature paid this intent in the meantime
  }
  return { ...(await entitlement(db, env, address, ts)), signature };
}
