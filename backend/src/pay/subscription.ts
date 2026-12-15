// T-PD-03 part B: the plan-and-diary entitlement. 30 days per verified USDC payment to the founder's wallet, no automatic renewal.
// The backend holds no key, never signs and never moves funds: it hands out payment instructions and reads finalized transactions.
// The recipient address, the RPC URL and the allow-list come only from Worker configuration (secrets), never from a committed file.
import { validAddress } from "../lib/auth.ts";
import { base58Encode, randomBytes } from "../lib/encoding.ts";
import { ApiError } from "../lib/errors.ts";
import { ASSOCIATED_TOKEN_PROGRAM, associatedTokenAddress, finalizedTransaction, type Instruction, MEMO_PROGRAMS, type Rpc, rpcFrom, TOKEN_2022_PROGRAM, TOKEN_PROGRAM, type TokenBalance, tokenDelta, type Tx, validTxSignature } from "../lib/solana.ts";

export const PERIOD_DAYS = 30;
const PERIOD_S = PERIOD_DAYS * 86_400;
const CLOCK_SKEW_S = 120;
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
  const rpc = rpcFrom(env.SOLANA_RPC_URL, fetchFn);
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
 * What to pay, from configuration only, with a one-time reference bound to this wallet. An unspent reference issued in the first
 * half of the acceptance window is reused, so repeated calls do not grow the table.
 */
export async function paymentInstructions(db: D1Database, env: PayEnv, fetchFn: typeof fetch, address: string, now: number) {
  const cfg = await payConfig(env, fetchFn);
  let ref = await db.prepare("SELECT reference, created_ts FROM payment_references WHERE address = ?1 AND used_signature IS NULL AND created_ts > ?2 ORDER BY created_ts DESC LIMIT 1")
    .bind(address, now - Math.floor(cfg.maxAgeS / 2)).first<{ reference: string; created_ts: number }>();
  if (!ref) {
    ref = { reference: base58Encode(randomBytes(32)), created_ts: now };
    await db.prepare("INSERT INTO payment_references (reference, address, created_ts) VALUES (?1, ?2, ?3)").bind(ref.reference, address, now).run();
  }
  const memo = memoFor(ref.reference);
  const q = [
    ["amount", formatUnits(cfg.amount, cfg.decimals)], ["spl-token", cfg.mint], ["reference", ref.reference], ["label", LABEL], ["message", PAY_MESSAGE], ["memo", memo],
  ].map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
  return {
    recipient: cfg.recipient, recipient_token_account: cfg.recipientAta, mint: cfg.mint, token_symbol: cfg.symbol, decimals: cfg.decimals,
    amount: cfg.amount.toString(), amount_display: display(cfg.amount, cfg.decimals), period_days: PERIOD_DAYS, auto_renew: false,
    reference: ref.reference, memo, reference_expires_ts: ref.created_ts + cfg.maxAgeS, solana_pay_url: `solana:${cfg.recipient}?${q}`,
  };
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

/** Which of the wallet's unspent references this transaction carries, in a memo or as an account key. */
function carriedReference(tx: Tx, refs: { reference: string; created_ts: number }[]) {
  const memos = new Set([...tx.instructions, ...tx.inner].filter((i) => MEMO_PROGRAMS.has(i.programId) && typeof i.parsed === "string").map((i) => i.parsed as string));
  const keys = new Set(tx.keys.map((k) => k.pubkey));
  return refs.find((r) => memos.has(memoFor(r.reference)) || keys.has(r.reference)) ?? null;
}

/**
 * Grant 30 days for a finalized payment, only if every check holds; otherwise refuse with a specific code and write nothing.
 * Cheap checks (format, replay, an unspent reference exists) run before any RPC call.
 */
export async function verifyPayment(db: D1Database, env: PayEnv, fetchFn: typeof fetch, address: string, signature: unknown, clock: () => number) {
  const cfg = await payConfig(env, fetchFn);
  if (!validTxSignature(signature)) throw refuse(400, "INVALID_SIGNATURE", "signature must be a base58 transaction signature.");
  const redeemed = () => refuse(409, "SIGNATURE_ALREADY_REDEEMED", "That payment was already redeemed.");
  if (await db.prepare("SELECT 1 AS x FROM subscription_payments WHERE signature = ?1").bind(signature).first()) throw redeemed();
  const refs = (await db.prepare("SELECT reference, created_ts FROM payment_references WHERE address = ?1 AND used_signature IS NULL ORDER BY created_ts DESC LIMIT 20")
    .bind(address).all<{ reference: string; created_ts: number }>()).results;
  const noRef = () => refuse(422, "REFERENCE_MISSING", "The payment does not carry an unused payment reference issued to this wallet.");
  if (refs.length === 0) throw noRef();

  const found = await finalizedTransaction(cfg.rpc, signature, clock());
  if (found.kind === "not_found") throw refuse(404, "TX_NOT_FOUND", "That transaction was not found on chain yet.");
  if (found.kind === "not_finalized") throw refuse(409, "TX_NOT_FINALIZED", "That transaction is not finalized yet. Try again in a few seconds.");
  const tx = found.tx;
  const now = clock();
  if (tx.failed) throw refuse(422, "TX_FAILED", "That transaction failed on chain. Nothing was paid.");
  if (tx.blockTime === null || tx.blockTime < now - cfg.maxAgeS) throw refuse(422, "TX_TOO_OLD", "That transaction is too old to redeem.");

  const received = attributePayment(tx, cfg, address);

  const ref = carriedReference(tx, refs);
  if (!ref) throw noRef();
  if (tx.blockTime < ref.created_ts - CLOCK_SKEW_S) throw refuse(422, "TX_TOO_OLD", "That transaction is older than its payment reference.");

  // One transaction: spend the reference, then record the payment only if that changed a row. The signature is the primary key.
  const ts = clock();
  let results: D1Result[];
  try {
    results = await db.batch([
      db.prepare("UPDATE payment_references SET used_signature = ?1, used_ts = ?2 WHERE reference = ?3 AND address = ?4 AND used_signature IS NULL").bind(signature, ts, ref.reference, address),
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
    throw noRef();
  }
  return { ...(await entitlement(db, env, address, ts)), signature };
}
