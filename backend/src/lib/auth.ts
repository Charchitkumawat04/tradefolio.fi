import { ApiError } from "./errors.ts";
import { base58Decode, base64Decode, base64Url, bytesEqual, randomBytes, sha256Hex, toHex } from "./encoding.ts";

export const NONCE_TTL_S = 300; // 5 minutes
export const SESSION_TTL_S = 86400; // 24 hours

export interface AuthEnv {
  DB: D1Database;
  SIWS_DOMAIN: string;
  SIWS_URI: string;
  SIWS_CHAIN_ID: string;
}

export function validAddress(addr: unknown): addr is string {
  if (typeof addr !== "string" || addr.length < 32 || addr.length > 44) return false;
  const raw = base58Decode(addr);
  return raw !== null && raw.length === 32;
}

function iso(ts: number): string {
  return new Date(ts * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function buildMessage(env: AuthEnv, address: string, nonce: string, issued: number, expires: number): string {
  return [
    `${env.SIWS_DOMAIN} wants you to sign in with your Solana account:`,
    address,
    "",
    "Sign in to tradefolio.fi. This is a paper-trading app: signing does not move funds or approve a transaction.",
    "",
    `URI: ${env.SIWS_URI}`,
    "Version: 1",
    `Chain ID: ${env.SIWS_CHAIN_ID}`,
    `Nonce: ${nonce}`,
    `Issued At: ${iso(issued)}`,
    `Expiration Time: ${iso(expires)}`,
  ].join("\n");
}

export async function issueChallenge(env: AuthEnv, address: string, now: number) {
  const nonce = toHex(randomBytes(16)); // 128-bit
  const expires = now + NONCE_TTL_S;
  const message = buildMessage(env, address, nonce, now, expires);
  await env.DB.prepare("INSERT INTO auth_nonces (nonce, address, message, issued_ts, expires_ts) VALUES (?1,?2,?3,?4,?5)")
    .bind(nonce, address, message, now, expires).run();
  return { nonce, message, expires_ts: expires };
}

async function ed25519Verify(pub: Uint8Array, sig: Uint8Array, msg: Uint8Array): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("raw", pub, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, msg);
  } catch {
    return false;
  }
}

export async function verifySignIn(
  env: AuthEnv,
  input: { address: string; nonce: string; signedMessage: string; signature: string },
  clock: () => number,
) {
  const now = clock();
  const row = await env.DB.prepare("SELECT address, message, expires_ts, used_ts FROM auth_nonces WHERE nonce = ?1")
    .bind(input.nonce).first<{ address: string; message: string; expires_ts: number; used_ts: number | null }>();
  if (!row || row.address !== input.address) throw new ApiError(401, "NONCE_UNKNOWN", "Unknown sign-in request.");
  if (now >= row.expires_ts) throw new ApiError(401, "NONCE_EXPIRED", "This sign-in request has expired.");
  if (row.used_ts !== null) throw new ApiError(401, "NONCE_USED", "This sign-in request was already used.");

  const signed = base64Decode(input.signedMessage);
  const sig = base64Decode(input.signature);
  if (!signed || !sig) throw new ApiError(400, "BAD_REQUEST", "signed_message and signature must be base64.");
  if (!bytesEqual(signed, new TextEncoder().encode(row.message))) {
    throw new ApiError(401, "MESSAGE_MISMATCH", "The signed message differs from the issued message.");
  }
  const pub = base58Decode(input.address)!;
  if (sig.length !== 64 || !(await ed25519Verify(pub, sig, signed))) {
    throw new ApiError(401, "SIGNATURE_INVALID", "The signature is not valid for this address.");
  }

  // Consume and create the session in ONE transaction. Expiry is judged inside the conditional write, against the later of a
  // fresh app clock and SQLite's unixepoch() at statement time (so a delayed batch cannot redeem an expired proof; B04). The session row is
  // inserted only if the consume changed exactly one row, so no signed proof is burned without a session.
  const consumeTs = clock();
  const token = base64Url(randomBytes(32)); // 256-bit
  const expires = consumeTs + SESSION_TTL_S;
  const [used] = await env.DB.batch([
    env.DB.prepare("UPDATE auth_nonces SET used_ts = ?1 WHERE nonce = ?2 AND used_ts IS NULL AND expires_ts > max(?1, unixepoch())").bind(consumeTs, input.nonce),
    env.DB.prepare("INSERT INTO sessions (token_hash, address, created_ts, expires_ts) SELECT ?1,?2,?3,?4 WHERE changes() = 1")
      .bind(await sha256Hex(token), input.address, consumeTs, expires),
  ]);
  if ((used!.meta.changes ?? 0) !== 1) {
    const cur = await env.DB.prepare("SELECT used_ts FROM auth_nonces WHERE nonce = ?1").bind(input.nonce).first<{ used_ts: number | null }>();
    if (cur?.used_ts != null) throw new ApiError(401, "NONCE_USED", "This sign-in request was already used.");
    throw new ApiError(401, "NONCE_EXPIRED", "This sign-in request has expired.");
  }
  return { token, address: input.address, expires_ts: expires };
}

/** Resolve a bearer token to an address, or throw 401. Used by every authenticated route. */
export async function authenticate(env: { DB: D1Database }, header: string | undefined, now: number) {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header ?? "");
  if (!m) throw new ApiError(401, "UNAUTHORIZED", "A valid session is required.");
  const hash = await sha256Hex(m[1]!);
  const row = await env.DB.prepare("SELECT address, expires_ts, revoked_ts FROM sessions WHERE token_hash = ?1")
    .bind(hash).first<{ address: string; expires_ts: number; revoked_ts: number | null }>();
  if (!row || row.revoked_ts !== null || now >= row.expires_ts) {
    throw new ApiError(401, "UNAUTHORIZED", "A valid session is required.");
  }
  return { address: row.address, tokenHash: hash };
}
