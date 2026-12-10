import { ApiError } from "./errors.ts";

/**
 * Atomic fixed-window counter in D1 (one upsert, no read-then-write). The conditional DO UPDATE means a request that is
 * already over the cap changes nothing: limited traffic does not write (R01). Throws 429 when the cap is reached.
 */
export async function hit(db: D1Database, scope: string, subject: string, max: number, windowS: number, now: number): Promise<void> {
  const index = Math.floor(now / windowS);
  const row = await db.prepare(
    "INSERT INTO rate_limits (key, count, expires_ts) VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET count = count + 1 WHERE count < ?3 RETURNING count",
  ).bind(`${scope}:${subject}:${index}`, (index + 1) * windowS, max).first<{ count: number }>();
  if (!row) throw new ApiError(429, "RATE_LIMITED", "Too many requests. Try again in a few minutes.");
}

/** Read-only: is this counter still under its cap? Writes nothing (used to refuse before debiting anything). */
export async function underCap(db: D1Database, scope: string, subject: string, max: number, windowS: number, now: number): Promise<boolean> {
  const index = Math.floor(now / windowS);
  const row = await db.prepare("SELECT count FROM rate_limits WHERE key = ?1").bind(`${scope}:${subject}:${index}`).first<{ count: number }>();
  return (row?.count ?? 0) < max;
}

/**
 * Admission against a per-subject cap and a shared global cap. Order matters (B02/R01):
 * 1. peek at the global counter (no write): when it is exhausted nothing is written, so distinct subjects cannot grow limiter state;
 * 2. debit the per-subject counter: a subject over its own cap is refused here and never spends the global budget;
 * 3. debit the global counter only for an admitted request.
 */
export async function admit(
  db: D1Database, scope: string, subject: string, perSubject: { max: number; windowS: number }, global: { max: number; windowS: number }, now: number,
): Promise<void> {
  if (!(await underCap(db, scope, "global", global.max, global.windowS, now))) {
    throw new ApiError(429, "RATE_LIMITED", "Too many requests. Try again in a few minutes.");
  }
  await hit(db, scope, subject, perSubject.max, perSubject.windowS, now);
  await hit(db, scope, "global", global.max, global.windowS, now);
}

/**
 * Trusted ingress identity. Trust assumption: the Worker is reached only through Cloudflare's edge, which sets and
 * overwrites CF-Connecting-IP; no other header (X-Forwarded-For etc.) is read. A request that reaches the Worker by
 * another path (for example a workers.dev route left enabled) could spoof it; keep the Worker on the zone route only.
 * Locally and in tests the header is absent and every client shares the id "unknown".
 * A Workers Rate Limiting binding in front of D1 would be preferable; its free-plan availability could not be verified
 * offline, so it is not used.
 */
export function clientId(req: { header(name: string): string | undefined }): string {
  const ip = req.header("cf-connecting-ip");
  return ip && ip.length <= 64 ? ip : "unknown";
}

export const LIMITS = {
  challengeIp: { max: 20, windowS: 600 },
  challengeGlobal: { max: 600, windowS: 600 },
  verifyIp: { max: 30, windowS: 600 },
  verifyGlobal: { max: 900, windowS: 600 },
  // paper writes (order, close, reset): per wallet and global (N01)
  paperWallet: { max: 30, windowS: 600 },
  paperGlobal: { max: 1200, windowS: 600 },
} as const;

/** Retention (N01): the paper audit trail is kept 180 days, then pruned in the hourly housekeeping run. */
export const PAPER_RETENTION_S = 180 * 86_400;

/**
 * Cleanup by indexed expiry, sized to admitted throughput: the limiter caps admitted rows per window (auth nonces at most
 * 3,600 per hour, limiter rows fewer), so each hourly run deletes everything that expired more than an hour ago in three
 * statements. Runs in its own waitUntil, separate from provider ingest.
 */
export async function runHousekeeping(db: D1Database, now: number): Promise<void> {
  const cutoff = now - 3600;
  await db.batch([
    db.prepare("DELETE FROM auth_nonces WHERE expires_ts < ?1").bind(cutoff),
    db.prepare("DELETE FROM sessions WHERE expires_ts < ?1").bind(cutoff),
    db.prepare("DELETE FROM rate_limits WHERE expires_ts < ?1").bind(cutoff),
    // bounded per run so one hourly invocation stays small; the next run continues
    db.prepare("DELETE FROM ledger_events WHERE id IN (SELECT id FROM ledger_events WHERE ts < ?1 ORDER BY ts LIMIT 500)").bind(now - PAPER_RETENTION_S),
    db.prepare("DELETE FROM orders WHERE id IN (SELECT id FROM orders WHERE created_ts < ?1 AND status IN ('CLOSED','CANCELLED') ORDER BY created_ts LIMIT 500)").bind(now - PAPER_RETENTION_S),
  ]);
}
