import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { authenticate, issueChallenge, validAddress, verifySignIn } from "./lib/auth.ts";
import { type Bar, HORIZON_BARS } from "./lib/challenge.ts";
import { ApiError } from "./lib/errors.ts";
import { admit, clientId, LIMITS } from "./lib/limits.ts";
import { getQuote } from "./lib/quote.ts";
import { type Clock, closeOrder, createOrder, getPortfolio, lookupOrderByKey, resetPortfolio } from "./paper/paper.ts";
import { capitalPolicy, capitalView, commitCapital, issueCapitalChallenge, journeyHistory } from "./paper/capital.ts";
import { rpcFrom } from "./lib/solana.ts";
import { entitlement, paymentInstructions, paymentIntent, paymentsOpen, verifyPayment } from "./pay/subscription.ts";
import { coachReply } from "./coach/coach.ts";
import { evidenceFor, experimentLookup, MARKER_DEFAULT_LIMIT, parseMarkerPaging, parseSetupId, setupFeed } from "./research/setups.ts";
import { freshness, getMarket, type MarketConfig, MARKETS, sourceFor } from "./lib/markets.ts";

export interface AppDeps {
  now?: () => number; // UNIX seconds
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Test seam: SQL expression for database time in the paper write guard. Production leaves it unset and uses `unixepoch()`. */
  dbNow?: string;
  /** Test seam: the coach's provider timeout in ms. Production leaves it unset (25 s). */
  coachTimeoutMs?: number;
}

type Env = { Bindings: Cloudflare.Env; Variables: { now: number } };

const INDEX_MARKET = MARKETS[0]!;
const GRADES = ["EVIDENCE_QUALIFIED", "NO_EDGE", "INSUFFICIENT_EVIDENCE", "PENDING"];

/** Fields the contract allows to be null; any other null (a column a legacy row never had) is omitted. */
const NULLABLE = new Set(["resolution", "net_r", "setup_id", "reference_entry_price", "resolved_ts", "outcomes", "indicators", "forward_band", "commitment"]);

function projectSignal(r: Record<string, unknown>): Record<string, unknown> {
  const { commitment_cluster, commitment_tx, outcomes_json, indicators_json, forward_band_json, ...rest } = r;
  const parse = (x: unknown) => (typeof x === "string" ? JSON.parse(x) : null);
  const full: Record<string, unknown> = {
    ...rest,
    outcomes: parse(outcomes_json), indicators: parse(indicators_json), forward_band: parse(forward_band_json),
    commitment: commitment_tx ? { cluster: commitment_cluster, tx_signature: commitment_tx } : null,
  };
  if (typeof full.rule_id === "string") full.rule_family = full.rule_id.split("-")[0];
  return Object.fromEntries(Object.entries(full).filter(([k, v]) => v !== null || NULLABLE.has(k)));
}

async function readObject(c: { req: { json(): Promise<unknown> } }): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError(400, "INVALID_JSON", "Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

const str = (x: unknown, max: number): string | null => (typeof x === "string" && x.length > 0 && x.length <= max ? x : null);

interface MarketAgg { n: number; first_open: number | null; last_open: number | null; last_close: number | null; flat: number }

async function aggregate(db: D1Database, m: MarketConfig, now: number): Promise<MarketAgg> {
  const row = await db.prepare(
    // Coverage and freshness describe usable bars only: a flat (o=h=l=c) row never makes a market look fresh.
    "SELECT COALESCE(SUM(is_flat = 0),0) AS n, MIN(CASE WHEN is_flat = 0 THEN open_ts END) AS first_open, MAX(CASE WHEN is_flat = 0 THEN open_ts END) AS last_open, MAX(CASE WHEN is_flat = 0 THEN close_ts END) AS last_close, COALESCE(SUM(is_flat),0) AS flat FROM candles WHERE market_id = ?1 AND close_ts <= ?2",
  ).bind(m.id, now).first<MarketAgg>();
  return row ?? { n: 0, first_open: null, last_open: null, last_close: null, flat: 0 };
}

export function createApp(deps: AppDeps = {}) {
  const app = new Hono<Env>();
  const wall = deps.now ?? (() => Math.floor(Date.now() / 1000));
  const clock: Clock = Object.assign(() => wall(), deps.dbNow ? { sql: deps.dbNow } : {});
  const netFetch: typeof fetch = deps.fetch ?? ((i, init) => fetch(i, init));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  app.use("*", async (c, next) => {
    c.set("now", clock());
    const origin = c.req.header("origin");
    const allowed = (c.env.CORS_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const ok = origin !== undefined && allowed.includes(origin);
    if (c.req.method === "OPTIONS") {
      const h: Record<string, string> = { vary: "Origin", "x-content-type-options": "nosniff" };
      if (!ok) return c.body(null, 403, h);
      return c.body(null, 204, {
        ...h,
        "access-control-allow-origin": origin!,
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
        "access-control-allow-headers": "content-type,authorization,idempotency-key",
        "access-control-max-age": "600",
      });
    }
    await next();
    if (ok) c.res.headers.set("access-control-allow-origin", origin!);
    c.res.headers.append("vary", "Origin"); // every response varies by Origin, matching or not
    c.res.headers.set("x-content-type-options", "nosniff");
    if (c.req.path.startsWith("/v1/auth/")) c.res.headers.set("cache-control", "no-store");
    if (c.req.path.startsWith("/v1/paper/") || c.req.path === "/v1/subscription" || c.req.path.startsWith("/v1/subscription/") || c.req.path.startsWith("/v1/diary/")) {
      c.res.headers.set("cache-control", "private, no-store"); // N03: wallet-linked state, also on errors
    }
  });

  const tooLarge = (c: Context) => c.json({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413);
  const defaultLimit = bodyLimit({ maxSize: 16 * 1024, onError: tooLarge });
  // T-PD-27 B / T-PD-32: the coach's largest valid body is 20 messages of up to 4,000 characters (signed assistant replies) with their
  // signatures (about 80,000 characters; up to 3 bytes each in UTF-8, more when JSON-escaped). Its own route checks every field.
  const coachLimit = bodyLimit({ maxSize: 512 * 1024, onError: tooLarge });
  app.use("/v1/*", (c, next) => (c.req.path === "/v1/diary/coach" ? coachLimit(c, next) : defaultLimit(c, next)));

  app.onError((e, c) => {
    if (e instanceof ApiError) return c.json({ ...e.details, code: e.code, message: e.message }, e.status as 400, e.headers);
    // No stack traces, no internals, no secrets in responses.
    return c.json({ code: "INTERNAL", message: "Internal error." }, 500);
  });
  app.notFound((c) => c.json({ code: "NOT_FOUND", message: "No such route." }, 404));

  // ---- health -------------------------------------------------------------------------------
  app.get("/health", async (c) => {
    const now = c.get("now");
    let db: "ok" | "error" = "ok";
    let revisions = 0;
    let worst = freshness(null, now, INDEX_MARKET.intervalSeconds);
    let degraded = false;
    const ingest: Record<string, { status: string; finished_ts: number; http_status: number | null }> = {};
    try {
      let first = true;
      for (const m of MARKETS) {
        const a = await aggregate(c.env.DB, m, now);
        const f = freshness(a.last_close, now, m.intervalSeconds);
        if (first || f.age_seconds > worst.age_seconds) worst = f;
        first = false;
        if (f.stale) degraded = true;
        const run = await c.env.DB.prepare(
          "SELECT status, finished_ts, http_status FROM ingest_runs WHERE market_id = ?1 ORDER BY id DESC LIMIT 1",
        ).bind(m.id).first<{ status: string; finished_ts: number; http_status: number | null }>();
        if (run) {
          ingest[m.id] = run;
          if (run.status !== "ok") degraded = true;
        }
      }
      const rv = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM candle_revisions").first<{ n: number }>();
      revisions = rv?.n ?? 0;
    } catch {
      db = "error";
      degraded = true;
    }
    return c.json({
      status: degraded ? "degraded" : "ok",
      version: c.env.APP_VERSION,
      time: now,
      data: worst,
      db,
      candle_revisions: revisions,
      ingest,
    });
  });

  // ---- markets ------------------------------------------------------------------------------
  app.get("/v1/markets", async (c) => {
    const now = c.get("now");
    const markets = [];
    for (const m of MARKETS) {
      const a = await aggregate(c.env.DB, m, now);
      const expected = a.n === 0 ? 0 : (a.last_open! - a.first_open!) / m.intervalSeconds + 1;
      markets.push({
        id: m.id,
        base: m.base,
        quote: m.quote,
        interval_seconds: m.intervalSeconds,
        price_kind: m.priceKind,
        venue: m.venue,
        pool_address: m.poolAddress,
        coverage: {
          first_ts: a.first_open ?? 0,
          last_ts: a.last_close ?? 0,
          bars: a.n,
          missing_bars: Math.max(0, expected - a.n),
          flat_bars: a.flat, // extra, not in contract v0.1: bars with o=h=l=c are invalid for signals
        },
        freshness: freshness(a.last_close, now, m.intervalSeconds),
        source: sourceFor(m),
      });
    }
    return c.json({ markets });
  });

  app.get("/v1/markets/:marketId/candles", async (c) => {
    const m = getMarket(c.req.param("marketId"));
    if (!m) throw new ApiError(404, "MARKET_NOT_FOUND", "Unknown market.");
    const raw = c.req.query("limit");
    let limit = 120;
    if (raw !== undefined) {
      if (!/^\d{1,3}$/.test(raw) || Number(raw) < 1 || Number(raw) > 500) {
        throw new ApiError(400, "INVALID_LIMIT", "limit must be an integer from 1 to 500.");
      }
      limit = Number(raw);
    }
    const now = c.get("now");
    const rows = await c.env.DB.prepare(
      "SELECT open_ts, close_ts, o, h, l, c, v FROM candles WHERE market_id = ?1 AND close_ts <= ?2 AND is_flat = 0 ORDER BY open_ts DESC LIMIT ?3",
    ).bind(m.id, now - m.settleMarginSeconds, limit).all<{ open_ts: number; close_ts: number; o: number; h: number; l: number; c: number; v: number | null }>();
    const candles = rows.results.reverse();
    return c.json({
      market_id: m.id,
      data_cutoff_ts: candles.length ? candles[candles.length - 1]!.close_ts : 0,
      candles,
      source: sourceFor(m),
    });
  });

  app.get("/v1/markets/:marketId/quote", async (c) => {
    const m = getMarket(c.req.param("marketId"));
    if (!m) throw new ApiError(404, "MARKET_NOT_FOUND", "Unknown market.");
    const q = await getQuote(c.env, clock, m.id, m.coinId);
    return c.json({
      ...q,
      source: { provider: "coingecko" as const, dataset: "simple/price", attribution: m.attribution, attribution_url: m.attributionUrl },
    });
  });

  // ---- signals ------------------------------------------------------------------------------
  app.get("/v1/signals", async (c) => {
    const raw = c.req.query("limit");
    let limit = 50;
    if (raw !== undefined) {
      if (!/^\d{1,3}$/.test(raw) || Number(raw) < 1 || Number(raw) > 200) {
        throw new ApiError(400, "INVALID_LIMIT", "limit must be an integer from 1 to 200.");
      }
      limit = Number(raw);
    }
    // Every contract filter is validated and applied in SQL before the limit (B06).
    const where: string[] = [];
    const args: unknown[] = [];
    const marketId = c.req.query("market_id");
    if (marketId !== undefined) {
      if (!getMarket(marketId)) throw new ApiError(400, "INVALID_MARKET_ID", "market_id is not a known market.");
      args.push(marketId); where.push(`market_id = ?${args.length}`);
    }
    const status = c.req.query("status");
    if (status !== undefined) {
      if (status !== "PUBLISHED" && status !== "OPEN" && status !== "RESOLVED") throw new ApiError(400, "INVALID_STATUS", "status must be PUBLISHED, OPEN or RESOLVED.");
      args.push(status); where.push(`status = ?${args.length}`);
    }
    const grades = c.req.query("evidence_grade");
    if (grades !== undefined) {
      const list = grades.split(",");
      if (list.length > 4 || list.some((g) => !GRADES.includes(g))) throw new ApiError(400, "INVALID_EVIDENCE_GRADE", "evidence_grade must be a comma-separated list of EVIDENCE_QUALIFIED, NO_EDGE, INSUFFICIENT_EVIDENCE, PENDING.");
      const marks = list.map((g) => { args.push(g); return `?${args.length}`; });
      where.push(`evidence_grade IN (${marks.join(",")})`);
    }
    const since = c.req.query("since_ts");
    if (since !== undefined) {
      if (!/^\d{1,12}$/.test(since)) throw new ApiError(400, "INVALID_SINCE_TS", "since_ts must be a UNIX timestamp in seconds.");
      args.push(Number(since)); where.push(`published_ts >= ?${args.length}`);
    }
    args.push(limit);
    const rows = await c.env.DB.prepare(
      `SELECT * FROM signals ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY published_ts DESC, id DESC LIMIT ?${args.length}`,
    ).bind(...args).all<Record<string, unknown>>();
    const signals = rows.results.map(projectSignal);
    return c.json({ signals });
  });

  // ---- setups, evidence, experiments (PROVISIONAL contract; served from precomputed artifacts only) ----
  app.get("/v1/setups", async (c) => c.json(await setupFeed(c.env.DB, c.get("now"))));

  app.get("/v1/setups/:setupId/evidence", async (c) => {
    const parsed = parseSetupId(c.req.param("setupId"));
    if (!parsed) throw new ApiError(404, "SETUP_NOT_FOUND", "No such setup.");
    return c.json(evidenceFor(parsed.market, parsed.rule, parseMarkerPaging({ limit: c.req.query("limit"), offset: c.req.query("offset") })));
  });

  app.post("/v1/research/experiments", async (c) => {
    const body = await readObject(c);
    const hit = experimentLookup(body);
    if (!hit) {
      throw new ApiError(422, "EXPERIMENT_UNAVAILABLE", "Only the eight preset rules on SOL, BTC and ETH have precomputed outcomes. Custom stop, target and horizon values are not available yet.");
    }
    return c.json(evidenceFor(hit.market, hit.rule, { limit: MARKER_DEFAULT_LIMIT, offset: 0 }, "EXPLORATORY"));
  });

  const paperThrottle = (db: D1Database, address: string, now: number) =>
    admit(db, "paper", `wallet:${address}`, LIMITS.paperWallet, LIMITS.paperGlobal, now);

  // ---- paper ledger (wallet session; every query is scoped to the session address) ----------
  app.get("/v1/paper/portfolio", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    return c.json(await getPortfolio(c.env.DB, address, clock));
  });

  // Read-only: never creates an account, never persists advancement, debits no limiter row (like GET portfolio).
  app.get("/v1/paper/orders/by-key/:key", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    const key = c.req.param("key");
    if (key.length < 8 || key.length > 64 || !/^[A-Za-z0-9_-]+$/.test(key)) {
      throw new ApiError(400, "INVALID_IDEMPOTENCY_KEY", "The key must be 8 to 64 characters of letters, digits, _ or -.");
    }
    const order = await lookupOrderByKey(c.env.DB, address, key, clock);
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "No order was accepted for this key.");
    return c.json(order);
  });

  app.post("/v1/paper/orders", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await paperThrottle(c.env.DB, address, now);
    const key = c.req.header("idempotency-key");
    if (!key || key.length < 8 || key.length > 64 || !/^[A-Za-z0-9_-]+$/.test(key)) {
      throw new ApiError(400, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key must be 8 to 64 characters of letters, digits, _ or -.");
    }
    const body = await readObject(c);
    const r = await createOrder(c.env.DB, address, clock, key, body);
    return c.json(r.order, r.status);
  });

  // ---- paper capital and journeys (T-PD-03): committed once per journey; the kill switch starts the next journey --------------
  const capitalThrottle = (db: D1Database, address: string, now: number) =>
    admit(db, "capital", `wallet:${address}`, LIMITS.capitalWallet, LIMITS.capitalGlobal, now);

  // T-PD-05 (review P2): authenticated reads have their own bounded budget, separate from writes and verification.
  const readThrottle = (db: D1Database, address: string, now: number) => admit(db, "read", `wallet:${address}`, LIMITS.readWallet, LIMITS.readGlobal, now);

  app.get("/v1/paper/capital", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await readThrottle(c.env.DB, address, now);
    return c.json(await capitalView(c.env.DB, c.env, address));
  });

  app.get("/v1/paper/journeys", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await readThrottle(c.env.DB, address, now);
    return c.json(await journeyHistory(c.env.DB, address, clock));
  });

  app.post("/v1/paper/capital/challenge", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    const body = await readObject(c);
    await capitalThrottle(c.env.DB, address, now);
    return c.json(await issueCapitalChallenge(c.env.DB, c.env, address, body, now));
  });

  app.post("/v1/paper/capital/commit", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    const body = await readObject(c);
    await capitalThrottle(c.env.DB, address, now);
    return c.json(await commitCapital(c.env.DB, c.env, rpcFrom(c.env.SOLANA_RPC_URL, netFetch, c.env.SOLANA_RPC_URL_2), address, body, clock), 201);
  });

  // ---- diary coach (T-PD-27 B): plan access, consent, 30 replies per wallet per UTC day; never logs the key or the text ----------
  app.post("/v1/diary/coach", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    const body = await readObject(c);
    return c.json(await coachReply(c.env.DB, c.env, netFetch, address, body, now, deps.coachTimeoutMs));
  });

  // ---- subscription (T-PD-03): 30 days per verified payment; the backend never signs or moves funds ---------------------------
  const payThrottle = (db: D1Database, address: string, now: number) => admit(db, "pay", `wallet:${address}`, LIMITS.payWallet, LIMITS.payGlobal, now);
  const notOpen = () => new ApiError(403, "PAYMENTS_NOT_OPEN", "Payments are not open yet.");

  app.get("/v1/subscription", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await readThrottle(c.env.DB, address, now);
    return c.json(await entitlement(c.env.DB, c.env, address, now));
  });

  app.get("/v1/subscription/payment-intents/:reference", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await readThrottle(c.env.DB, address, now);
    return c.json(await paymentIntent(c.env.DB, address, c.req.param("reference"), now));
  });

  app.get("/v1/subscription/payment-instructions", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    if (!paymentsOpen(c.env)) throw notOpen();
    await payThrottle(c.env.DB, address, now);
    return c.json(await paymentInstructions(c.env.DB, c.env, netFetch, address, now, c.req.query("reference") ?? null));
  });

  app.post("/v1/subscription/verify", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    const body = await readObject(c);
    if (!paymentsOpen(c.env)) throw notOpen();
    await admit(c.env.DB, "payverify", `wallet:${address}`, LIMITS.payVerifyWallet, LIMITS.payVerifyGlobal, now);
    return c.json(await verifyPayment(c.env.DB, c.env, netFetch, address, body.signature, clock, body.reference));
  });

  app.post("/v1/paper/positions/:orderId/close", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await paperThrottle(c.env.DB, address, now);
    return c.json(await closeOrder(c.env.DB, address, clock, c.req.param("orderId")));
  });

  app.post("/v1/paper/reset", async (c) => {
    const now = c.get("now");
    const { address } = await authenticate(c.env, c.req.header("authorization"), now);
    await paperThrottle(c.env.DB, address, now);
    return c.json(await resetPortfolio(c.env.DB, address, clock));
  });

  // ---- auth ---------------------------------------------------------------------------------
  // Per-IP and global caps, counted atomically before any nonce or session write. Deliberately not per-address:
  // an address-only limit would let anyone lock a wallet out of sign-in.
  async function throttle(
    c: { env: Cloudflare.Env; req: { header(n: string): string | undefined }; get(k: "now"): number },
    scope: string,
    perIp: { max: number; windowS: number },
    global: { max: number; windowS: number },
  ) {
    await admit(c.env.DB, scope, `ip:${clientId(c.req)}`, perIp, global, c.get("now"));
  }

  app.post("/v1/auth/challenge", async (c) => {
    const body = await readObject(c);
    if (!validAddress(body.address)) throw new ApiError(400, "INVALID_ADDRESS", "address must be a base58 ed25519 public key.");
    await throttle(c, "challenge", LIMITS.challengeIp, LIMITS.challengeGlobal);
    return c.json(await issueChallenge(c.env, body.address, c.get("now")));
  });

  app.post("/v1/auth/verify", async (c) => {
    const body = await readObject(c);
    const nonce = str(body.nonce, 64);
    const signedMessage = str(body.signed_message, 4096);
    const signature = str(body.signature, 256);
    if (!validAddress(body.address) || !nonce || !signedMessage || !signature) {
      throw new ApiError(400, "BAD_REQUEST", "address, nonce, signed_message and signature are required.");
    }
    await throttle(c, "verify", LIMITS.verifyIp, LIMITS.verifyGlobal);
    return c.json(await verifySignIn(c.env, { address: body.address, nonce, signedMessage, signature }, clock));
  });

  app.delete("/v1/auth/session", async (c) => {
    const now = c.get("now");
    const { tokenHash } = await authenticate(c.env, c.req.header("authorization"), now);
    await c.env.DB.prepare("UPDATE sessions SET revoked_ts = ?1 WHERE token_hash = ?2 AND revoked_ts IS NULL").bind(now, tokenHash).run();
    return c.body(null, 204);
  });

  // ---- challenges ---------------------------------------------------------------------------
  interface ChallengeRow {
    id: string; market_id: string; cutoff_ts: number; horizon_bars: number; visible_json: string; future_json: string;
    actual: string; change_pct: number; explanation_json: string;
  }

  app.get("/v1/challenges/next", async (c) => {
    const excludeRaw = c.req.query("exclude") ?? "";
    const exclude = excludeRaw ? excludeRaw.split(",") : [];
    if (exclude.length > 200 || exclude.some((id) => !/^[A-Za-z0-9_-]{1,32}$/.test(id))) {
      throw new ApiError(400, "INVALID_EXCLUDE", "exclude must be comma-separated challenge ids.");
    }
    const marks = exclude.map((_, i) => `?${i + 1}`).join(",");
    const row = await c.env.DB.prepare(
      `SELECT id, market_id, cutoff_ts, horizon_bars, visible_json FROM challenges ${exclude.length ? `WHERE id NOT IN (${marks})` : ""} ORDER BY position LIMIT 1`,
    ).bind(...exclude).first<ChallengeRow>();
    if (!row) throw new ApiError(404, "NO_CHALLENGE_LEFT", "No unseen challenge is available.");
    const visible = JSON.parse(row.visible_json) as Bar[];
    const m = getMarket(row.market_id) ?? INDEX_MARKET;
    // Relative offsets only: 0 = cutoff close, so nothing here reveals a calendar date, and no bar after the cutoff exists.
    const candles = visible.map((b) => ({
      open_ts: b[0] - row.cutoff_ts, close_ts: b[1] - row.cutoff_ts, o: b[2], h: b[3], l: b[4], c: b[5], v: null,
    }));
    return c.json({
      id: row.id,
      market_id: row.market_id,
      cutoff_ts: 0,
      horizon_bars: row.horizon_bars,
      question: "Will SOL be higher or lower 24 hours after this point?",
      candles,
      context: [
        { label: "Market", value: `${m.base}/${m.quote} hourly (${m.priceKind === "aggregated_index" ? "aggregated index" : "DEX pool"})` },
        { label: "Time axis", value: "Seconds relative to the last visible close (0)" },
      ],
      source: sourceFor(m),
    });
  });

  app.post("/v1/challenges/:challengeId/reveal", async (c) => {
    const body = await readObject(c);
    const choice = body.choice;
    const attemptId = body.attempt_id;
    if (choice !== "UP" && choice !== "DOWN" && choice !== "SKIP") throw new ApiError(400, "INVALID_CHOICE", "choice must be UP, DOWN or SKIP.");
    if (typeof attemptId !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(attemptId)) {
      throw new ApiError(400, "INVALID_ATTEMPT_ID", "attempt_id must be 8 to 64 characters of letters, digits, _ or -.");
    }
    const id = c.req.param("challengeId");
    const ch = await c.env.DB.prepare("SELECT * FROM challenges WHERE id = ?1").bind(id).first<ChallengeRow>();
    if (!ch) throw new ApiError(404, "CHALLENGE_NOT_FOUND", "Unknown challenge.");

    // Stateless (B03): nothing is written. The same (challenge, choice) always gives the same result; attempt_id is validated and echoed.
    const future = JSON.parse(ch.future_json) as Bar[];
    if (future.length !== HORIZON_BARS) throw new ApiError(500, "INTERNAL", "Internal error.");
    const m = getMarket(ch.market_id) ?? INDEX_MARKET;
    return c.json({
      challenge_id: id,
      attempt_id: attemptId,
      choice,
      actual: ch.actual,
      change_pct: ch.change_pct,
      result: scoreOf(choice, ch.actual),
      cutoff_ts: ch.cutoff_ts,
      future_candles: future.map((b) => ({ open_ts: b[0], close_ts: b[1], o: b[2], h: b[3], l: b[4], c: b[5], v: null })),
      explanation: JSON.parse((ch as ChallengeRow).explanation_json) as string[],
      source: sourceFor(m),
    });
  });

  return app;
}

export function scoreOf(choice: string, actual: string): string {
  if (choice === "SKIP") return "SKIPPED";
  if (actual === "FLAT") return "FLAT_NO_SCORE";
  return choice === actual ? "CORRECT" : "INCORRECT";
}

