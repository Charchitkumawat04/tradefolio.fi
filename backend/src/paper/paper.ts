// Paper ledger (virtual money only). Every transition goes through packages/engine; balances are integer micro-USD / nano-units.
// Wallet-session scoped: the owner is the authenticated address, never a client-supplied id.
import { ApiError } from "../lib/errors.ts";
import { randomBytes, toHex } from "../lib/encoding.ts";
import { getMarket } from "../lib/markets.ts";
import { applyLedgerEvents, createLedger, equityMicroUsd, lossAtStop, MAX_LEVERAGE, placeOrder, positionNotionalMicroUsd, requestManualClose, step } from "../signals/engine.ts";
import type { Bar, Ledger, LedgerEvent, PaperOrder } from "../signals/engine.ts";
import { COSTS, HOUR } from "../signals/rules.ts";
import { parseSetupId, SETUP_MARKETS } from "../research/setups.ts";

export const STARTING_CASH_MICRO_USD = 10_000_000_000; // 10,000 virtual USD
const MAX_BARS_PER_SYNC = 900;
const MAX_ORDERS_LISTED = 100;

interface Meta { id: string; market_id: string; setup_id: string | null; created_ts: number; key: string; closeRequested: boolean }
interface Active { order: PaperOrder; meta: Meta }
interface Account { address: string; epoch: number; starting: number; ledger: Ledger; active: Active | null; version: number; journey: number | null }
interface BarRow { open_ts: number; close_ts: number; o: number; h: number; l: number; c: number; v: number | null; is_flat: number }
const toBar = (r: BarRow): Bar => ({ openTs: r.open_ts, closeTs: r.close_ts, o: r.o, h: r.h, l: r.l, c: r.c, v: r.v, valid: r.is_flat === 0 });
const COLS = "open_ts, close_ts, o, h, l, c, v, is_flat";

export interface OrderView {
  id: string; status: string; market_id: string; setup_id: string | null; direction: string; notional_micro_usd: number; qty_nano: number | null;
  sl_price: number; tp_price: number; horizon_bars: number; created_ts: number; entry_ts: number | null; entry_price: number | null;
  exit_ts: number | null; exit_price: number | null; exit_reason: string | null; cancel_reason: string | null; fees_micro_usd: number;
  pnl_micro_usd: number | null; close_requested: boolean;
  // T-PD-27: leverage. `notional_micro_usd` stays the margin taken from paper cash.
  side: "long" | "short"; leverage: number;
  /** T-PD-30: margin × L / (1 + fee × L) until filled (the entry fee comes out of the margin); then filled quantity × entry price */
  position_notional_micro_usd: number;
  /** null for a 1x long, and until filled */
  liquidation_price: number | null;
  /** T-PD-30: what closing at the stop loses, with the stop's fill cost and both fees, exactly as settlement books it; null until filled */
  loss_at_stop_micro_usd: number | null;
  /** T-PD-30: the plan's limit sent with the order (null if none); the order is refused or cancelled before opening above it */
  max_loss_micro_usd: number | null;
}

/** T-PD-27: the leverage fields, derived from the stored order fields (rows written before T-PD-27 are 1x). */
function leverageFields(direction: string, margin: number, leverage: number | null | undefined, qtyNano: number | null, entryPrice: number | null,
  slPrice: number, liquidation: number | null | undefined, maxLoss: number | null | undefined) {
  const lev = leverage ?? 1;
  const filled = qtyNano !== null && entryPrice !== null;
  const fee = COSTS.feeBpsPerSide;
  // the open position, rebuilt exactly as the ledger sized it (collateral = notional / L rounded up; entry fee on the notional, rounded down)
  const position = filled ? {
    qtyNano, entryPrice, direction: direction as "LONG" | "SHORT", feeBpsPerSide: fee, leverage: lev,
    collateralMicroUsd: Number((BigInt(qtyNano) * BigInt(entryPrice) + 1_000_000_000n * BigInt(lev) - 1n) / (1_000_000_000n * BigInt(lev))),
    entryFeeMicroUsd: Number(BigInt(qtyNano) * BigInt(entryPrice) * BigInt(fee) / (1_000_000_000n * 10_000n)),
  } : null;
  return {
    side: (direction === "SHORT" ? "short" : "long") as "long" | "short", leverage: lev,
    position_notional_micro_usd: filled ? Number(BigInt(qtyNano) * BigInt(entryPrice) / 1_000_000_000n) : positionNotionalMicroUsd(margin, lev, fee),
    liquidation_price: liquidation ?? null,
    loss_at_stop_micro_usd: position ? lossAtStop(position, slPrice, COSTS.halfSpreadBps + COSTS.slippageBpsPerSide) : null,
    max_loss_micro_usd: maxLoss ?? null,
  };
}

const CANCEL: Record<string, string | null> = {
  MISSING_ENTRY_BAR: "ENTRY_BAR_MISSING", INVALID_ENTRY_BAR: "ENTRY_BAR_INVALID",
  BARRIERS_AT_FILL: "BARRIERS_AT_FILL", SIZE_TOO_SMALL: "SIZE_TOO_SMALL", PLAN_LOSS_EXCEEDED: "PLAN_LOSS_EXCEEDED",
};

/** The contract Order, derived only from engine state. */
export function viewOf(a: Active, userCancelled = false): OrderView {
  const o = a.order as any;
  const req = o.context.request;
  const entry = o.status === "OPEN" || o.status === "CLOSED" ? o.entry : null;
  const closed = o.status === "CLOSED";
  return {
    id: a.meta.id, status: userCancelled ? "CANCELLED" : o.status, market_id: a.meta.market_id, setup_id: a.meta.setup_id, direction: req.direction,
    notional_micro_usd: req.notionalMicroUsd, qty_nano: entry ? entry.qtyNano : null, sl_price: entry ? entry.slPrice : req.slPrice, tp_price: entry ? entry.tpPrice : req.tpPrice,
    horizon_bars: req.horizonBars, created_ts: a.meta.created_ts, entry_ts: entry ? entry.entryTs : null, entry_price: entry ? entry.entryPrice : null,
    exit_ts: closed ? o.exit.ts : null, exit_price: closed ? o.exitPrice : null, exit_reason: closed ? o.exit.reason : null,
    cancel_reason: userCancelled ? "USER_CANCELLED" : o.status === "CANCELLED" ? CANCEL[o.reason] ?? null : null,
    fees_micro_usd: closed ? o.settlement.fees : entry ? entry.entryFeeMicroUsd : 0, pnl_micro_usd: closed ? o.settlement.netPnl : null,
    close_requested: a.meta.closeRequested,
    ...leverageFields(req.direction, req.notionalMicroUsd, req.leverage, entry ? entry.qtyNano : null, entry ? entry.entryPrice : null,
      entry ? entry.slPrice : req.slPrice, entry ? entry.liquidationPrice : null, req.maxLossMicroUsd),
  };
}

/** Wall clock in UNIX seconds; `sql` optionally overrides the database time expression (see `sqlNow`). */
export type Clock = { (): number; sql?: string };

/** The stored account, or null when the wallet has never placed an order (reads never create one, T3-02). */
async function readAccount(db: D1Database, address: string): Promise<Account | null> {
  const r = await db.prepare("SELECT epoch, starting_cash_micro_usd, ledger_json, active_json, version, journey FROM paper_accounts WHERE address = ?1").bind(address)
    .first<{ epoch: number; starting_cash_micro_usd: number; ledger_json: string; active_json: string | null; version: number; journey: number }>();
  if (!r) return null;
  return {
    address, epoch: r.epoch, starting: r.starting_cash_micro_usd, ledger: JSON.parse(r.ledger_json), active: r.active_json ? JSON.parse(r.active_json) : null,
    version: r.version, journey: r.journey,
  };
}

/** A wallet's capital commitment for one journey (T-PD-03). The latest one is the current journey. */
export interface Commitment { journey: number; amount: number; committedTs: number }
export async function latestCommitment(db: D1Database, address: string): Promise<Commitment | null> {
  return db.prepare("SELECT journey, amount_micro_usd AS amount, committed_ts AS committedTs FROM capital_commitments WHERE address = ?1 ORDER BY journey DESC LIMIT 1")
    .bind(address).first<Commitment>();
}

/** The account a wallet without a stored row is shown: its current commitment's capital, or the default when it has none. */
async function virtualAccount(db: D1Database, address: string): Promise<Account> {
  const c = await latestCommitment(db, address);
  const starting = c?.amount ?? STARTING_CASH_MICRO_USD;
  return { address, epoch: 0, starting, ledger: createLedger(starting), active: null, version: -1, journey: c?.journey ?? null };
}

/**
 * Accounts are created only by an admitted order creation, always from the wallet's current commitment. T-PD-05 finding 4: a wallet
 * with none is refused; no capital is ever created at run time (legacy capital comes only from migration 0007's backfill).
 */
async function ensureAccount(db: D1Database, address: string, now: number): Promise<void> {
  const c = await latestCommitment(db, address);
  if (!c) throw new ApiError(409, "CAPITAL_NOT_COMMITTED", "Commit your paper capital before placing a virtual order.");
  await db.prepare("INSERT OR IGNORE INTO paper_accounts (address, epoch, starting_cash_micro_usd, ledger_json, version, updated_ts, journey) VALUES (?1, 0, ?2, ?3, 0, ?4, ?5)")
    .bind(address, c.amount, JSON.stringify(createLedger(c.amount)), now, c.journey).run();
}

interface Write { stmts: D1PreparedStatement[]; token: string }

function guard(db: D1Database, address: string, token: string) {
  return { sql: "EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?98 AND last_write = ?99)", bind: [address, token], db };
}

function upsertOrder(db: D1Database, acc: Account, v: OrderView, key: string, token: string) {
  return db.prepare(
    `INSERT INTO orders (id, address, idempotency_key, status, market_id, setup_id, direction, notional_micro_usd, qty_nano, sl_price, tp_price, horizon_bars,
       created_ts, entry_ts, entry_price, exit_ts, exit_price, exit_reason, fees_micro_usd, pnl_micro_usd, close_requested, epoch, cancel_reason, leverage, liquidation_price, max_loss_micro_usd)
     SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22,?23,?25,?26,?27
     WHERE EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?2 AND last_write = ?24)
     ON CONFLICT(id) DO UPDATE SET status=excluded.status, qty_nano=excluded.qty_nano, sl_price=excluded.sl_price, tp_price=excluded.tp_price, entry_ts=excluded.entry_ts,
       entry_price=excluded.entry_price, exit_ts=excluded.exit_ts, exit_price=excluded.exit_price, exit_reason=excluded.exit_reason, fees_micro_usd=excluded.fees_micro_usd,
       pnl_micro_usd=excluded.pnl_micro_usd, close_requested=excluded.close_requested, cancel_reason=excluded.cancel_reason, liquidation_price=excluded.liquidation_price`,
  ).bind(v.id, acc.address, key, v.status, v.market_id, v.setup_id, v.direction, v.notional_micro_usd, v.qty_nano, v.sl_price, v.tp_price, v.horizon_bars, v.created_ts,
    v.entry_ts, v.entry_price, v.exit_ts, v.exit_price, v.exit_reason, v.fees_micro_usd, v.pnl_micro_usd, v.close_requested ? 1 : 0, acc.epoch, v.cancel_reason, token,
    v.leverage, v.liquidation_price, v.max_loss_micro_usd);
}

function eventStmt(db: D1Database, address: string, kind: string, orderId: string | null, ts: number, payload: unknown, token: string) {
  return db.prepare(
    "INSERT INTO ledger_events (address, kind, order_id, ts, payload_json) SELECT ?1,?2,?3,?4,?5 WHERE EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND last_write = ?6)",
  ).bind(address, kind, orderId, ts, JSON.stringify(payload), token);
}

/**
 * The database time source, in one place. Production evaluates SQL `unixepoch()` inside the write itself. Tests may give the app a
 * different SQL expression (for example a SELECT from a table they control) because `unixepoch()` cannot be moved in a test.
 */
const sqlNow = (clock: Clock): string => clock.sql ?? "unixepoch()";

/**
 * One guarded transition: the account UPDATE succeeds only for the version we read and, when `deadline` is given, only while
 * database time is strictly before it (N02/T3-01). Every other statement needs our write token, which only a successful UPDATE sets,
 * so a failed guard writes no order, receipt, event or reservation. Result: "ok", "lost" (version race, retry) or "late" (deadline passed).
 */
type Saved = "ok" | "lost" | "late";
async function save(db: D1Database, acc: Account, now: number, token: string, extra: D1PreparedStatement[], clock: Clock, deadline: number | null = null): Promise<Saved> {
  const results = await db.batch([
    db.prepare(`UPDATE paper_accounts SET epoch_orders = CASE WHEN epoch = ?2 THEN epoch_orders ELSE 0 END, epoch = ?2, ledger_json = ?3, active_json = ?4, version = version + 1, last_write = ?5, updated_ts = ?6,
                starting_cash_micro_usd = ?9, journey = ?10
                WHERE address = ?1 AND version = ?7 AND (?8 IS NULL OR ${sqlNow(clock)} < ?8)
                  AND ?10 IS COALESCE((SELECT MAX(journey) FROM capital_commitments WHERE address = ?1), ?10)`)
      .bind(acc.address, acc.epoch, JSON.stringify(acc.ledger), acc.active ? JSON.stringify(acc.active) : null, token, now, acc.version, deadline, acc.starting, acc.journey),
    ...extra,
  ]);
  if ((results[0]!.meta.changes ?? 0) === 1) return "ok";
  if (deadline !== null) {
    // Distinguish a lost version race from a missed deadline: an unchanged version with database time at or past the deadline is "late".
    const s = await db.prepare(`SELECT version, (${sqlNow(clock)} < ?2) AS ontime FROM paper_accounts WHERE address = ?1`).bind(acc.address, deadline).first<{ version: number; ontime: number }>();
    if (s && s.version === acc.version && s.ontime === 0) return "late";
  }
  return "lost";
}

/** Feed stored bars to the active order (lazy: no timer needed). Returns the bookkeeping to persist. */
async function advance(db: D1Database, acc: Account, now: number, token: string) {
  const stmts: D1PreparedStatement[] = [];
  let dirty = false;
  const a = acc.active;
  if (!a) return { stmts, dirty };
  let order = a.order;
  for (;;) {
    if (order.status !== "PENDING" && order.status !== "OPEN") break;
    const rows = await db.prepare(`SELECT ${COLS} FROM candles WHERE market_id = ?1 AND close_ts > ?2 AND close_ts <= ?3 ORDER BY close_ts LIMIT ?4`)
      .bind(a.meta.market_id, order.lastBar.closeTs, now, MAX_BARS_PER_SYNC).all<BarRow>();
    if (rows.results.length === 0) break;
    for (const bar of rows.results.map(toBar)) {
      const r = step(order, bar, COSTS);
      order = r.order;
      dirty = true;
      if (r.events.length) {
        acc.ledger = applyLedgerEvents(acc.ledger, r.events);
        for (const e of r.events as LedgerEvent[]) stmts.push(eventStmt(db, acc.address, e.type, a.meta.id, bar.closeTs, e, token));
      }
      if (order.status === "CLOSED" || order.status === "CANCELLED") break;
    }
    if (rows.results.length < MAX_BARS_PER_SYNC || order.status === "CLOSED" || order.status === "CANCELLED") break;
  }
  if (dirty) {
    a.order = order;
    stmts.push(upsertOrder(db, acc, viewOf(a), a.meta.key, token));
    if (order.status === "CLOSED" || order.status === "CANCELLED") acc.active = null;
  }
  return { stmts, dirty };
}

/**
 * Journey rollover (T-PD-03 kill switch), applied lazily like bar advancement: when the wallet holds a commitment for a later journey
 * than its stored account, the account's journey is closed by the reset rules (pending and open orders cancelled as USER_CANCELLED,
 * a new epoch, a fresh ledger at the new capital) and its final figures go to a read-only summary. A journey that never had an
 * account row (committed and ended without trading) is summarized from its commitment. Every statement needs the write token.
 */
async function journeyCommitments(db: D1Database, acc: Account): Promise<{ own: Commitment | undefined; later: Commitment[] }> {
  if (acc.version < 0 || acc.journey === null) return { own: undefined, later: [] };
  const rows = (await db.prepare("SELECT journey, amount_micro_usd AS amount, committed_ts AS committedTs FROM capital_commitments WHERE address = ?1 AND journey >= ?2 ORDER BY journey")
    .bind(acc.address, acc.journey).all<Commitment>()).results;
  return { own: rows.find((r) => r.journey === acc.journey), later: rows.filter((r) => r.journey > acc.journey!) };
}

/**
 * T-PD-05 finding 6: the old journey is closed as of its cutoff (the next commitment's time). The caller has advanced it only up to
 * that cutoff; the mark is the last usable close at or before it; the open count comes from this same post-advance state.
 */
async function rollJourney(db: D1Database, acc: Account, cutoff: number, token: string, own: Commitment | undefined, later: Commitment[]): Promise<D1PreparedStatement[]> {
  if (later.length === 0 || acc.journey === null) return [];
  const now = cutoff;
  const guard = "WHERE EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND last_write = ?13)";
  const summary = (journey: number, epoch: number | null, capital: number, started: number, ended: number, cash: number, equity: number, pnl: number, fees: number, total: number, open: number) =>
    db.prepare(`INSERT OR IGNORE INTO journey_summaries (address, journey, epoch, capital_micro_usd, started_ts, ended_ts, final_cash_micro_usd, final_equity_micro_usd,
                  realized_pnl_micro_usd, fees_paid_micro_usd, orders_total, orders_open_at_end) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12 ${guard}`)
      .bind(acc.address, journey, epoch, capital, started, ended, cash, equity, pnl, fees, total, open, token);
  let mark: number | undefined;
  if (acc.ledger.reservation?.status === "OPEN" && acc.active) {
    const m = await db.prepare("SELECT c FROM candles WHERE market_id = ?1 AND is_flat = 0 AND close_ts <= ?2 ORDER BY close_ts DESC LIMIT 1").bind(acc.active.meta.market_id, now).first<{ c: number }>();
    mark = m?.c ?? acc.ledger.reservation.position.entryPrice;
  }
  // The epoch's order count is kept on the account (finding 5: pruning order rows cannot change it); advancement never creates an
  // order, and the save is fenced on this version. Whether one is still open comes from the advanced state.
  const counts = await db.prepare("SELECT epoch_orders AS total FROM paper_accounts WHERE address = ?1 AND version = ?2").bind(acc.address, acc.version).first<{ total: number }>();
  const openAtEnd = acc.active && (acc.active.order.status === "PENDING" || acc.active.order.status === "OPEN") ? 1 : 0;
  const stmts = [summary(acc.journey, acc.epoch, acc.starting, own?.committedTs ?? 0, later[0]!.committedTs, acc.ledger.cashMicroUsd, equityMicroUsd(acc.ledger, mark),
    acc.ledger.realizedPnlMicroUsd, acc.ledger.feesPaidMicroUsd, counts?.total ?? 0, openAtEnd)];
  for (let i = 0; i < later.length - 1; i++) {
    const j = later[i]!;
    stmts.push(summary(j.journey, null, j.amount, j.committedTs, later[i + 1]!.committedTs, j.amount, j.amount, 0, 0, 0, 0));
  }
  const next = later[later.length - 1]!;
  stmts.push(
    eventStmt(db, acc.address, "JOURNEY_END", null, next.committedTs, { journey_from: acc.journey, journey_to: next.journey, epoch_from: acc.epoch, epoch_to: acc.epoch + 1, starting_cash_micro_usd: next.amount }, token),
    db.prepare("UPDATE orders SET status = 'CANCELLED', cancel_reason = 'USER_CANCELLED' WHERE address = ?1 AND epoch = ?2 AND status IN ('PENDING','OPEN') AND EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND last_write = ?3)")
      .bind(acc.address, acc.epoch, token),
  );
  acc.epoch += 1;
  acc.ledger = createLedger(next.amount);
  acc.active = null;
  acc.starting = next.amount;
  acc.journey = next.journey;
  return stmts;
}

/**
 * Everything that is due without a command: bar advancement, then any journey rollover. When a later commitment exists, the old
 * journey is advanced only up to that commitment's time (its cutoff), never through `now` (T-PD-05 finding 6).
 */
async function catchUp(db: D1Database, acc: Account, now: number, token: string) {
  const { own, later } = await journeyCommitments(db, acc);
  const cutoff = later.length > 0 ? Math.min(now, later[0]!.committedTs) : now;
  const adv = await advance(db, acc, cutoff, token);
  const roll = await rollJourney(db, acc, cutoff, token, own, later);
  return { stmts: [...adv.stmts, ...roll], dirty: adv.dirty || roll.length > 0 };
}

/**
 * T-PD-05 finding 6: complete any pending journey transition, then confirm it is complete. A wallet whose stored account is behind
 * its latest commitment is answered with a retryable conflict, never with a success or a history that skips the transition.
 */
export async function completeTransition(db: D1Database, address: string, clock: Clock): Promise<void> {
  await syncAccount(db, address, clock);
  const s = await db.prepare("SELECT a.journey AS stored, (SELECT MAX(journey) FROM capital_commitments WHERE address = ?1) AS latest FROM paper_accounts a WHERE a.address = ?1")
    .bind(address).first<{ stored: number | null; latest: number | null }>();
  if (s && s.latest !== null && s.stored !== s.latest) throw new ApiError(409, "CONFLICT", "The portfolio changed at the same time. Try again.");
}

/**
 * Load, advance with stored bars, run `fn`, save; retried on a lost race with a fresh clock reading each time. `fn` returns the
 * response and any extra statements (built with the given token). Valid advancement is persisted even when the command is
 * rejected (N04, T3-04): if `fn` throws, the advancement alone is saved with a bounded retry, then the error is rethrown.
 * A wallet with no stored account is a virtual default account; only `create` makes the row.
 */
async function transact<T>(
  db: D1Database, address: string, clock: Clock, fn: (acc: Account, token: string, now: number) => Promise<{ result: T; stmts: D1PreparedStatement[]; dirty: boolean; deadline?: number }>,
  opts: { create?: boolean } = {},
): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const now = clock();
    if (opts.create) await ensureAccount(db, address, now);
    const acc = (await readAccount(db, address)) ?? (await virtualAccount(db, address));
    const token = toHex(randomBytes(8));
    const adv = await catchUp(db, acc, now, token);
    let out;
    try {
      out = await fn(acc, token, now);
    } catch (e) {
      // The command was rejected, but any valid advancement must still land. If it cannot (still due after the bounded retries),
      // the rejection may describe a stale view, so answer with a retryable conflict instead of the original error (T3-04).
      if (adv.dirty && !(await persistAdvancement(db, address, clock))) {
        throw new ApiError(409, "CONFLICT", "The portfolio changed at the same time. Try again.");
      }
      throw e;
    }
    if (!adv.dirty && !out.dirty) return out.result;
    const saved = await save(db, acc, now, token, [...adv.stmts, ...out.stmts], clock, out.deadline ?? null);
    if (saved === "ok") return out.result;
    if (saved === "late") {
      if (adv.dirty) await persistAdvancement(db, address, clock); // the refused order wrote nothing; valid advancement still lands
      throw new ApiError(409, "DATA_STALE", "Market data is too old to place a virtual order.");
    }
  }
  throw new ApiError(409, "CONFLICT", "The portfolio changed at the same time. Try again.");
}

/**
 * Save only the lazy advancement from a fresh read, retried up to 3 times. True when nothing is left to advance or it was saved;
 * false when advancement was still due after the last attempt.
 */
async function persistAdvancement(db: D1Database, address: string, clock: Clock): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const now = clock();
    const acc = await readAccount(db, address);
    if (!acc) return true;
    const token = toHex(randomBytes(8));
    const adv = await catchUp(db, acc, now, token);
    if (!adv.dirty || (await save(db, acc, now, token, adv.stmts, clock)) === "ok") return true;
  }
  return false;
}

async function listOrders(db: D1Database, acc: Account): Promise<OrderView[]> {
  const r = await db.prepare(
    "SELECT * FROM orders WHERE address = ?1 AND epoch = ?2 ORDER BY created_ts DESC, id DESC LIMIT ?3",
  ).bind(acc.address, acc.epoch, MAX_ORDERS_LISTED).all<any>();
  return r.results.map(rowView);
}
const rowView = (r: any): OrderView => ({
  id: r.id, status: r.status, market_id: r.market_id, setup_id: r.setup_id, direction: r.direction, notional_micro_usd: r.notional_micro_usd, qty_nano: r.qty_nano,
  sl_price: r.sl_price, tp_price: r.tp_price, horizon_bars: r.horizon_bars, created_ts: r.created_ts, entry_ts: r.entry_ts, entry_price: r.entry_price,
  exit_ts: r.exit_ts, exit_price: r.exit_price, exit_reason: r.exit_reason, cancel_reason: r.cancel_reason, fees_micro_usd: r.fees_micro_usd,
  pnl_micro_usd: r.pnl_micro_usd, close_requested: r.close_requested === 1 || r.close_requested === true,
  ...leverageFields(r.direction, r.notional_micro_usd, r.leverage, r.qty_nano, r.entry_price, r.sl_price, r.liquidation_price, r.max_loss_micro_usd),
});

type JourneyStats = { wins: number; losses: number; wins_micro_usd: number; losses_micro_usd: number; largest_loss_micro_usd: number };
const NO_STATS: JourneyStats = { wins: 0, losses: 0, wins_micro_usd: 0, losses_micro_usd: 0, largest_loss_micro_usd: 0 };

/**
 * T-PD-30 finding 5: figures over every closed order of the current journey (the account's epoch), not the listed page. Wins and
 * losses are magnitudes (losses positive). Realized P&L and fees come from the ledger, which every close updates exactly.
 */
async function journeyStats(db: D1Database, acc: Account): Promise<JourneyStats> {
  const r = await db.prepare(
    `SELECT COALESCE(SUM(pnl_micro_usd > 0), 0) AS wins, COALESCE(SUM(pnl_micro_usd < 0), 0) AS losses,
            COALESCE(SUM(CASE WHEN pnl_micro_usd > 0 THEN pnl_micro_usd ELSE 0 END), 0) AS wins_micro_usd,
            COALESCE(SUM(CASE WHEN pnl_micro_usd < 0 THEN -pnl_micro_usd ELSE 0 END), 0) AS losses_micro_usd,
            COALESCE(MAX(CASE WHEN pnl_micro_usd < 0 THEN -pnl_micro_usd ELSE 0 END), 0) AS largest_loss_micro_usd
     FROM orders WHERE address = ?1 AND epoch = ?2 AND status = 'CLOSED'`,
  ).bind(acc.address, acc.epoch).first<JourneyStats>();
  return r ?? NO_STATS;
}

const portfolioView = (acc: Account, orders: OrderView[], mark: number | undefined, now: number, stats: JourneyStats) => ({
  address: acc.address, journey: acc.journey, starting_cash_micro_usd: acc.starting, cash_micro_usd: acc.ledger.cashMicroUsd, equity_micro_usd: equityMicroUsd(acc.ledger, mark),
  realized_pnl_micro_usd: acc.ledger.realizedPnlMicroUsd, fees_paid_micro_usd: acc.ledger.feesPaidMicroUsd, orders, as_of_ts: now,
  journey_stats: { realized_pnl_micro_usd: acc.ledger.realizedPnlMicroUsd, fees_micro_usd: acc.ledger.feesPaidMicroUsd, ...stats },
});

/** Render from one consistent snapshot: read account, orders and mark, then confirm the account version did not move. */
async function snapshotPortfolio(db: D1Database, address: string, clock: Clock) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const now = clock();
    const stored = await readAccount(db, address);
    if (!stored) return portfolioView(await virtualAccount(db, address), [], undefined, now, NO_STATS);
    const orders = await listOrders(db, stored);
    const stats = await journeyStats(db, stored);
    let mark: number | undefined;
    if (stored.ledger.reservation?.status === "OPEN" && stored.active) {
      const m = await db.prepare("SELECT c FROM candles WHERE market_id = ?1 AND is_flat = 0 AND close_ts <= ?2 ORDER BY close_ts DESC LIMIT 1").bind(stored.active.meta.market_id, now).first<{ c: number }>();
      mark = m?.c ?? stored.ledger.reservation.position.entryPrice;
    }
    const v = await db.prepare("SELECT version FROM paper_accounts WHERE address = ?1").bind(address).first<{ version: number }>();
    if (v?.version !== stored.version) continue;
    return portfolioView(stored, orders, mark, now, stats);
  }
  throw new ApiError(409, "CONFLICT", "The portfolio changed at the same time. Try again.");
}

/**
 * Advance and persist first (a wallet with no account is shown the default virtual portfolio and nothing is written), then
 * render from a snapshot. A lost advancement race is not an error for a read: whoever won persisted it.
 */
export async function getPortfolio(db: D1Database, address: string, clock: Clock) {
  await completeTransition(db, address, clock);
  return snapshotPortfolio(db, address, clock);
}

/** Persist whatever is due (bar advancement, journey rollover) without a command. A lost race is fine: the winner persisted it. */
export async function syncAccount(db: D1Database, address: string, clock: Clock): Promise<void> {
  await transact(db, address, clock, async () => ({ result: null, stmts: [], dirty: false })).catch((e) => {
    if (!(e instanceof ApiError && e.code === "CONFLICT")) throw e;
  });
}

const int = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x);

/**
 * Idempotency: a reused key returns the CURRENT projection of the order it first created (it may since have filled or closed),
 * scoped to the wallet, and survives resets. The request body is not fingerprinted: a different body under the same key is ignored.
 */
export async function createOrder(
  db: D1Database, address: string, clock: Clock, key: string, body: Record<string, unknown>,
): Promise<{ status: 200 | 201; order: OrderView }> {
  const replayed = await replay(db, address, key, clock);
  if (replayed) return { status: 200, order: replayed };
  const market = typeof body.market_id === "string" ? getMarket(body.market_id) : undefined;
  if (!market || !SETUP_MARKETS.some((m) => m.id === market.id)) throw new ApiError(400, "INVALID_MARKET", "market_id must be SOL-USD-1H, BTC-USD-1H or ETH-USD-1H.");
  // T-PD-27: `side` ("long" | "short") may stand in for `direction`; when both are sent they must agree.
  if (body.side !== undefined && body.side !== "long" && body.side !== "short") throw new ApiError(422, "INVALID_SIDE", "side must be long or short.");
  const direction = body.direction ?? (body.side === undefined ? undefined : (body.side as string).toUpperCase());
  if (direction !== "LONG" && direction !== "SHORT") throw new ApiError(400, "BAD_REQUEST", "direction must be LONG or SHORT.");
  if (body.side !== undefined && (body.side as string).toUpperCase() !== direction) throw new ApiError(422, "INVALID_SIDE", "side and direction disagree.");
  const leverage = body.leverage === undefined ? 1 : body.leverage;
  if (!int(leverage) || leverage < 1 || leverage > MAX_LEVERAGE) throw new ApiError(422, "INVALID_LEVERAGE", `leverage must be a whole number from 1 to ${MAX_LEVERAGE}.`);
  if (!int(body.notional_micro_usd) || body.notional_micro_usd < 1_000_000) throw new ApiError(422, "INVALID_AMOUNT", "notional_micro_usd must be an integer of at least 1,000,000.");
  if (leverage > 1 && (body.sl_price === undefined || body.sl_price === null)) throw new ApiError(422, "STOP_REQUIRED", "A stop is required above 1x.");
  const maxLoss = body.max_loss_micro_usd ?? undefined;
  if (maxLoss !== undefined && (!int(maxLoss) || maxLoss < 0)) throw new ApiError(422, "INVALID_MAX_LOSS", "max_loss_micro_usd must be a whole number of at least 0.");
  if (!int(body.sl_price) || !int(body.tp_price) || body.sl_price < 1 || body.tp_price < 1) throw new ApiError(422, "INVALID_SL_TP", "sl_price and tp_price must be positive integers.");
  if (!int(body.horizon_bars) || body.horizon_bars < 1 || body.horizon_bars > 720) throw new ApiError(400, "BAD_REQUEST", "horizon_bars must be an integer from 1 to 720.");
  let setupId: string | null = null;
  if (body.setup_id !== undefined && body.setup_id !== null) {
    if (typeof body.setup_id !== "string" || !parseSetupId(body.setup_id)) throw new ApiError(400, "INVALID_SETUP_ID", "setup_id is not a known setup.");
    setupId = body.setup_id;
  }
  const request = { notional: body.notional_micro_usd, sl: body.sl_price, tp: body.tp_price, horizon: body.horizon_bars };

  try {
    return await transact<{ status: 200 | 201; order: OrderView }>(db, address, clock, async (acc, token) => {
      // idempotency again inside the transaction: a concurrent request with the same key may have won
      const dup = await receiptView(db, address, key);
      if (dup) return { result: { status: 200 as const, order: dup }, stmts: [], dirty: false };
      if (acc.ledger.reservation !== null) throw new ApiError(409, "POSITION_ALREADY_OPEN", "A virtual order is already pending or open. Only one at a time.");
      const bar = await db.prepare(`SELECT ${COLS} FROM candles WHERE market_id = ?1 AND is_flat = 0 AND close_ts <= ?2 ORDER BY close_ts DESC LIMIT 1`).bind(market.id, clock()).first<BarRow>();
      // Acceptance (N02, T3-01): sampled with a fresh clock after every read, on each attempt, immediately before the guarded write.
      // The order enters at the open one bar after this close; if that open is already behind the acceptance time (delayed ingest, or
      // a missing or invalid bar since) it would fill before it was accepted, so refuse. created_ts is this same acceptance time.
      const accepted = clock();
      if (!bar || bar.close_ts + HOUR <= accepted) throw new ApiError(409, "DATA_STALE", "Market data is too old to place a virtual order.");
      if (request.notional > acc.ledger.cashMicroUsd) throw new ApiError(422, "INSUFFICIENT_CASH", "Not enough virtual cash.");
      const id = `ord_${toHex(randomBytes(10))}`;
      let placed;
      try {
        placed = placeOrder(acc.ledger, {
          id, direction, horizonBars: request.horizon, notionalMicroUsd: request.notional, leverage, ...(maxLoss === undefined ? {} : { maxLossMicroUsd: maxLoss }), slPrice: request.sl, tpPrice: request.tp, intervalSeconds: HOUR, entryDelayBars: 1,
        } as any, toBar(bar), COSTS);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "";
        if (/plan limit/i.test(msg)) throw new ApiError(422, "PLAN_LOSS_EXCEEDED", "The loss at the stop, with costs, is more than your plan allows.");
        if (/liquidation/i.test(msg)) throw new ApiError(422, "STOP_BEYOND_LIQUIDATION", "The stop is at or beyond the liquidation price. Move it nearer to the price.");
        if (/barrier/i.test(msg)) throw new ApiError(422, "INVALID_SL_TP", "Stop and target must be on either side of the latest close.");
        if (/cash/i.test(msg)) throw new ApiError(422, "INSUFFICIENT_CASH", "Not enough virtual cash.");
        throw new ApiError(400, "BAD_REQUEST", "The order is not valid.");
      }
      acc.ledger = applyLedgerEvents(acc.ledger, placed.events);
      const active: Active = { order: placed.order, meta: { id, market_id: market.id, setup_id: setupId, created_ts: accepted, key, closeRequested: false } };
      acc.active = active;
      const view = viewOf(active);
      return {
        result: { status: 201 as const, order: view },
        stmts: [
          upsertOrder(db, acc, view, key, token), eventStmt(db, address, "RESERVE", id, accepted, placed.events[0], token),
          db.prepare("UPDATE paper_accounts SET epoch_orders = epoch_orders + 1 WHERE address = ?1 AND last_write = ?2").bind(address, token),
          db.prepare("INSERT INTO idempotency_receipts (address, key, order_id, created_ts) SELECT ?1,?2,?3,?4 WHERE EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND last_write = ?5)")
            .bind(address, key, id, accepted, token),
        ],
        dirty: true,
        // The entry open (decision close + 1 bar). The guarded write requires database time to be strictly before it.
        deadline: bar.close_ts + HOUR,
      };
    }, { create: true });
  } catch (e) {
    // a same-key request that committed first is the answer, not a conflict (T3-04)
    if (e instanceof ApiError && e.code === "CONFLICT") {
      const won = await replay(db, address, key, clock);
      if (won) return { status: 200, order: won };
    }
    throw e;
  }
}

/** The order a receipt points to: its current row, or the projection frozen into the receipt when the finished order was pruned. */
async function receiptView(db: D1Database, address: string, key: string): Promise<OrderView | null> {
  const rc = await db.prepare("SELECT order_id, order_json FROM idempotency_receipts WHERE address = ?1 AND key = ?2").bind(address, key).first<{ order_id: string; order_json: string | null }>();
  if (!rc) return null;
  const row = await db.prepare("SELECT * FROM orders WHERE id = ?1 AND address = ?2").bind(rc.order_id, address).first<any>();
  if (row) return rowView(row);
  if (rc.order_json) return rowView(JSON.parse(rc.order_json)); // T-PD-27: copies frozen before leverage existed are 1x
  // pruned between the two reads: the copy was written in the same transaction as the delete, so look once more
  const again = await db.prepare("SELECT order_json FROM idempotency_receipts WHERE address = ?1 AND key = ?2").bind(address, key).first<{ order_json: string | null }>();
  if (again?.order_json) return rowView(JSON.parse(again.order_json));
  throw new ApiError(409, "CONFLICT", "The portfolio changed at the same time. Try again.");
}

/**
 * Read-only lookup of the order accepted for (wallet, key) (T-A4-11): the receipt's order row, or the projection frozen into the
 * receipt if the finished order was pruned. It never writes: no account is created, nothing is persisted. If the order is the
 * wallet's active one, the lazy advancement from stored bars is computed in memory only, so the answer matches what the next
 * portfolio read would persist. Null when no receipt exists (no order was ever accepted for this key for this wallet).
 */
export async function lookupOrderByKey(db: D1Database, address: string, key: string, clock: Clock): Promise<OrderView | null> {
  const view = await receiptView(db, address, key);
  if (!view) return null;
  if (view.status !== "PENDING" && view.status !== "OPEN") return view;
  const acc = await readAccount(db, address);
  const a = acc?.active;
  if (!acc || !a || a.meta.id !== view.id) return view;
  const adv = await advance(db, acc, clock(), ""); // statements are built but never executed
  return adv.dirty ? viewOf(a) : view;
}

async function replay(db: D1Database, address: string, key: string, clock: Clock): Promise<OrderView | null> {
  if (!(await db.prepare("SELECT 1 AS x FROM idempotency_receipts WHERE address = ?1 AND key = ?2").bind(address, key).first())) return null;
  await getPortfolio(db, address, clock); // bring it up to date before returning
  return receiptView(db, address, key);
}

export async function closeOrder(db: D1Database, address: string, clock: Clock, orderId: string): Promise<OrderView> {
  // Owner check by construction: the row is looked up by (id, authenticated address); anything else is a plain 404.
  return transact(db, address, clock, async (acc, token, now) => {
    const row = await db.prepare("SELECT * FROM orders WHERE id = ?1 AND address = ?2").bind(orderId, address).first<any>();
    if (!row) throw new ApiError(404, "ORDER_NOT_FOUND", "No such order.");
    const a = acc.active;
    if (row.status === "CLOSED" || row.status === "CANCELLED" || !a || a.meta.id !== orderId) throw new ApiError(409, "ORDER_NOT_ACTIVE", "This order is already closed or cancelled.");
    if (a.order.status === "PENDING") {
      const rel: LedgerEvent = { type: "RELEASE", orderId };
      acc.ledger = applyLedgerEvents(acc.ledger, [rel]);
      const view = viewOf(a, true);
      acc.active = null;
      return { result: view, stmts: [upsertOrder(db, acc, view, a.meta.key, token), eventStmt(db, address, "RELEASE", orderId, now, rel, token)], dirty: true };
    }
    if (a.meta.closeRequested) return { result: viewOf(a), stmts: [], dirty: false };
    a.order = requestManualClose(a.order, Math.max(now, a.order.lastBar.closeTs));
    a.meta.closeRequested = true;
    const view = viewOf(a);
    return { result: view, stmts: [upsertOrder(db, acc, view, a.meta.key, token), eventStmt(db, address, "CLOSE_REQUESTED", orderId, now, { requested_ts: now }, token)], dirty: true };
  });
}

export async function resetPortfolio(db: D1Database, address: string, clock: Clock) {
  return transact(db, address, clock, async (acc, token, now) => {
    // T-PD-03: committed capital is fixed. The kill switch (a new on-chain commitment for the next journey) is the only restart.
    if (await latestCommitment(db, address)) {
      throw new ApiError(409, "CAPITAL_FIXED", "Your paper capital is committed and the portfolio cannot be reset. Use the kill switch to end this journey and start the next one.");
    }
    // a reset of an untouched or never-created account writes nothing (N01, T3-02)
    const untouched = acc.version < 0 || (acc.active === null && acc.ledger.reservation === null && acc.ledger.cashMicroUsd === acc.starting
      && acc.ledger.realizedPnlMicroUsd === 0 && acc.ledger.feesPaidMicroUsd === 0
      && (await db.prepare("SELECT COUNT(*) AS n FROM orders WHERE address = ?1 AND epoch = ?2").bind(address, acc.epoch).first<{ n: number }>())!.n === 0);
    if (untouched) return { result: portfolioView(acc, [], undefined, now, NO_STATS), stmts: [], dirty: false };
    const stmts: D1PreparedStatement[] = [
      eventStmt(db, address, "RESET", null, now, { epoch_from: acc.epoch, epoch_to: acc.epoch + 1, starting_cash_micro_usd: acc.starting }, token),
      db.prepare("UPDATE orders SET status = 'CANCELLED', cancel_reason = 'USER_CANCELLED' WHERE address = ?1 AND epoch = ?2 AND status IN ('PENDING','OPEN') AND EXISTS (SELECT 1 FROM paper_accounts WHERE address = ?1 AND last_write = ?3)")
        .bind(address, acc.epoch, token),
    ];
    acc.epoch += 1;
    acc.ledger = createLedger(acc.starting);
    acc.active = null;
    // The response is built from what this write committed, never from a second read that could conflict (T3-04).
    return { result: portfolioView(acc, [], undefined, now, NO_STATS), stmts, dirty: true };
  });
}
