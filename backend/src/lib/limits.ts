import { ApiError } from "./errors.ts";

/**
 * Atomic fixed-window counter in D1 (one upsert, no read-then-write). Throws 429 once the count in the current
 * window exceeds `max`. Counters for a window expire with it and are purged in bounded batches by housekeeping.
 */
export async function hit(db: D1Database, scope: string, subject: string, max: number, windowS: number, now: number): Promise<void> {
  const index = Math.floor(now / windowS);
  const row = await db.prepare(
    "INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count",
  ).bind(`${scope}:${subject}:${index}`, (index + 1) * windowS).first<{ count: number }>();
  if ((row?.count ?? 0) > max) {
    throw new ApiError(429, "RATE_LIMITED", "Too many requests. Try again in a few minutes.");
  }
}

/** Trusted ingress identity. Cloudflare sets CF-Connecting-IP; locally and in tests it is absent. */
export function clientId(req: { header(name: string): string | undefined }): string {
  const ip = req.header("cf-connecting-ip");
  return ip && ip.length <= 64 ? ip : "unknown";
}

export const LIMITS = {
  challengeIp: { max: 20, windowS: 600 },
  challengeGlobal: { max: 600, windowS: 600 },
  verifyIp: { max: 30, windowS: 600 },
  verifyGlobal: { max: 900, windowS: 600 },
} as const;

/** Bounded cleanup, separate from provider ingest: each statement deletes at most `batch` rows. */
export async function runHousekeeping(db: D1Database, now: number, batch = 200): Promise<void> {
  const cutoff = now - 86400;
  await db.batch([
    db.prepare("DELETE FROM auth_nonces WHERE nonce IN (SELECT nonce FROM auth_nonces WHERE expires_ts < ?1 LIMIT ?2)").bind(cutoff, batch),
    db.prepare("DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_ts < ?1 LIMIT ?2)").bind(cutoff, batch),
    db.prepare("DELETE FROM rate_limits WHERE key IN (SELECT key FROM rate_limits WHERE expires_ts < ?1 LIMIT ?2)").bind(now, batch),
  ]);
}
