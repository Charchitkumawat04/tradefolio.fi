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

/**
 * Atomic two-counter admission (R01). One D1 batch (a transaction) of two conditional statements:
 * 1. debit the shared global counter, but only if the per-subject counter is under its cap and the global one is too;
 * 2. debit the per-subject counter, but only if step 1 changed a row (`changes()`).
 * So either both counters move or neither does: a request refused by either cap writes nothing, an IP-denied request never
 * spends global budget, and a global counter that fills in between cannot leave a stray subject debit.
 */
export async function admit(
  db: D1Database, scope: string, subject: string, perSubject: { max: number; windowS: number }, global: { max: number; windowS: number }, now: number,
): Promise<void> {
  const gKey = `${scope}:global:${Math.floor(now / global.windowS)}`;
  const sKey = `${scope}:${subject}:${Math.floor(now / perSubject.windowS)}`;
  const gExp = (Math.floor(now / global.windowS) + 1) * global.windowS;
  const sExp = (Math.floor(now / perSubject.windowS) + 1) * perSubject.windowS;
  const [g, s] = await db.batch([
    db.prepare(
      `INSERT INTO rate_limits (key, count, expires_ts) SELECT ?1, 1, ?2
         WHERE COALESCE((SELECT count FROM rate_limits WHERE key = ?3), 0) < ?4
       ON CONFLICT(key) DO UPDATE SET count = count + 1 WHERE count < ?5`,
    ).bind(gKey, gExp, sKey, perSubject.max, global.max),
    db.prepare("INSERT INTO rate_limits (key, count, expires_ts) SELECT ?1, 1, ?2 WHERE changes() = 1 ON CONFLICT(key) DO UPDATE SET count = count + 1").bind(sKey, sExp),
  ]);
  if ((g!.meta.changes ?? 0) !== 1 || (s!.meta.changes ?? 0) !== 1) {
    throw new ApiError(429, "RATE_LIMITED", "Too many requests. Try again in a few minutes.", { "retry-after": String(Math.max(1, Math.min(gExp, sExp) - now)) });
  }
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
  // capital challenge and commit (T-PD-03): a commit may cost two RPC calls
  capitalWallet: { max: 30, windowS: 600 },
  capitalGlobal: { max: 600, windowS: 600 },
  // subscription instructions (T-PD-03): no RPC call
  payWallet: { max: 20, windowS: 600 },
  payGlobal: { max: 600, windowS: 600 },
  // subscription verification (T-PD-05): its own budget, so asking for instructions can never delay verifying a payment already
  // made; a verify may cost two to four RPC calls
  payVerifyWallet: { max: 30, windowS: 600 },
  payVerifyGlobal: { max: 600, windowS: 600 },
  // authenticated reads of capital, journeys, entitlement and intents (T-PD-05, review P2)
  readWallet: { max: 120, windowS: 600 },
  readGlobal: { max: 6000, windowS: 600 },
} as const;

/**
 * Retention (N01, T3-02, T3-03), enforced by `runPaperCleanup`:
 * finished orders and ledger events 90 days; idempotency receipts 180 days (the documented idempotency lifetime, so a key
 * still replays after its finished order is pruned); accounts idle 180 days with no active order.
 */
export const PAPER_ORDER_RETENTION_S = 90 * 86_400;
export const PAPER_RECEIPT_RETENTION_S = 180 * 86_400;
export const CLEANUP_BATCH = 500;
export const CLEANUP_BATCHES_PER_RUN = 4;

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
    // T-PD-03: issued commitment messages, kept through the late-report day (CAPITAL_LATE_REPORT_S); T-PD-17: a paid restart's
    // terms through its 7 late-report days (RESTART_FEE_LATE_REPORT_S). Commitments and journey summaries are never deleted.
    db.prepare("DELETE FROM capital_nonces WHERE expires_ts < ?1 - (CASE WHEN restart_fee_base_units IS NULL THEN 86400 ELSE 604800 END)").bind(cutoff),
    // T-PD-03: payment references, spent or not, after 7 days (longer than any accepted payment age). Payments are kept.
    db.prepare("DELETE FROM payment_references WHERE created_ts < ?1").bind(now - 7 * 86_400),
  ]);
}

export interface CleanupResult { ledger_events: number; orders: number; receipts: number; accounts: number; backlog: boolean }

/**
 * Paper cleanup, sized to admission. Admission allows 1,200 paper commands per 10 minutes service-wide, so at most about
 * 7,200 commands and roughly 21,600 event rows per hour can age out. This runs every 2 minutes with up to 4 batches of 500
 * per table (a statement budget of at most 16 batches), which drains up to 60,000 rows per table per hour. Every selector
 * is an indexed range scan (see the EXPLAIN QUERY PLAN test). `backlog` is true when a table still had a full batch left.
 */
export async function runPaperCleanup(db: D1Database, now: number): Promise<CleanupResult> {
  const oCut = now - PAPER_ORDER_RETENTION_S;
  const rCut = now - PAPER_RECEIPT_RETENTION_S;
  const tables: { key: keyof Omit<CleanupResult, "backlog">; build: () => D1PreparedStatement[]; }[] = [
    { key: "ledger_events", build: () => [db.prepare("DELETE FROM ledger_events WHERE id IN (SELECT id FROM ledger_events WHERE ts < ?1 ORDER BY ts LIMIT ?2)").bind(oCut, CLEANUP_BATCH)] },
    {
      key: "orders",
      // the final projection moves to the receipt first, in the same transaction, so a replay after pruning is stable
      build: () => [
        db.prepare(
          `UPDATE idempotency_receipts SET order_json = (SELECT json_object('id', o.id, 'status', o.status, 'market_id', o.market_id, 'setup_id', o.setup_id,
              'direction', o.direction, 'notional_micro_usd', o.notional_micro_usd, 'qty_nano', o.qty_nano, 'sl_price', o.sl_price, 'tp_price', o.tp_price,
              'horizon_bars', o.horizon_bars, 'created_ts', o.created_ts, 'entry_ts', o.entry_ts, 'entry_price', o.entry_price, 'exit_ts', o.exit_ts,
              'exit_price', o.exit_price, 'exit_reason', o.exit_reason, 'cancel_reason', o.cancel_reason, 'fees_micro_usd', o.fees_micro_usd,
              'pnl_micro_usd', o.pnl_micro_usd, 'close_requested', json(CASE WHEN o.close_requested = 1 THEN 'true' ELSE 'false' END),
              'leverage', o.leverage, 'liquidation_price', o.liquidation_price, 'max_loss_micro_usd', o.max_loss_micro_usd)
              FROM orders o WHERE o.id = idempotency_receipts.order_id)
           WHERE order_id IN (SELECT id FROM orders WHERE created_ts < ?1 AND status IN ('CLOSED', 'CANCELLED') ORDER BY created_ts LIMIT ?2)`,
        ).bind(oCut, CLEANUP_BATCH),
        db.prepare("DELETE FROM orders WHERE id IN (SELECT id FROM orders WHERE created_ts < ?1 AND status IN ('CLOSED', 'CANCELLED') ORDER BY created_ts LIMIT ?2)").bind(oCut, CLEANUP_BATCH),
      ],
    },
    {
      // A receipt is kept while an order with the same (address, key) still exists: that row still reserves the unique key, so
      // deleting the receipt first would turn a replay into a constraint failure (T3-03).
      key: "receipts",
      build: () => [db.prepare(
        `DELETE FROM idempotency_receipts WHERE (address, key) IN (
           SELECT r.address, r.key FROM idempotency_receipts r
           WHERE r.created_ts < ?1 AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.address = r.address AND o.idempotency_key = r.key)
           ORDER BY r.created_ts LIMIT ?2)`,
      ).bind(rCut, CLEANUP_BATCH)],
    },
    // T-PD-05 finding 5: an account holding a capital commitment is never deleted (its ledger is the journey: cash, realized result,
    // fees, epoch, and the epoch's order count in epoch_orders). Pruning order rows changes no total: the ledger and the count are
    // kept on the account, never recomputed from order rows.
    { key: "accounts", build: () => [db.prepare("DELETE FROM paper_accounts WHERE address IN (SELECT address FROM paper_accounts p WHERE updated_ts < ?1 AND active_json IS NULL AND NOT EXISTS (SELECT 1 FROM capital_commitments c WHERE c.address = p.address) ORDER BY updated_ts LIMIT ?2)").bind(rCut, CLEANUP_BATCH)] },
  ];
  const out: CleanupResult = { ledger_events: 0, orders: 0, receipts: 0, accounts: 0, backlog: false };
  for (const t of tables) {
    for (let i = 0; i < CLEANUP_BATCHES_PER_RUN; i++) {
      const res = await db.batch(t.build());
      const n = res[res.length - 1]!.meta.changes ?? 0;
      out[t.key] += n;
      if (n < CLEANUP_BATCH) break;
      if (i === CLEANUP_BATCHES_PER_RUN - 1) out.backlog = true;
    }
  }
  return out;
}

/** Record a job outcome (including failures) where it can be read: `SELECT * FROM job_status`. */
export async function recordJob(db: D1Database, name: string, now: number, error: unknown, detail?: unknown): Promise<void> {
  const failed = error !== undefined && error !== null;
  const text = failed ? `${error instanceof Error ? error.message : String(error)}`.slice(0, 300) : JSON.stringify(detail ?? null).slice(0, 300);
  await db.prepare(
    "INSERT INTO job_status (name, last_run_ts, status, detail) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(name) DO UPDATE SET last_run_ts = excluded.last_run_ts, status = excluded.status, detail = excluded.detail",
  ).bind(name, now, failed ? "error" : "ok", text).run().catch(() => undefined);
}
