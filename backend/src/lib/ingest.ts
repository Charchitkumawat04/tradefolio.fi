import { type Candle, isFlat, parseIndexOhlc, parsePoolOhlcv, ProviderShapeError, sortDedupe, splitSettled } from "./candles.ts";
import { MARKETS, type MarketConfig } from "./markets.ts";

export interface IngestDeps {
  now: () => number; // UNIX seconds
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  /** UNIX seconds of the cron event; keys the run log so a retried event updates its row (B08). Defaults to the start time. */
  scheduledTs?: number;
}

export interface IngestEnv {
  DB: D1Database;
  COINGECKO_API_KEY: string;
  COINGECKO_BASE_URL: string;
}

export interface IngestResult {
  marketId: string;
  status: "ok" | "error";
  httpStatus: number | null;
  attempts: number;
  fetched: number;
  inserted: number;
  unchanged: number;
  droppedForming: number;
  revisions: number;
  /** Hourly stamps absent between consecutive fetched bars. Reported, never filled. */
  gapsInWindow: number;
  d1Statements: number;
  subrequests: number;
  error: string | null;
}

export const RECENT_BARS = 6; // "a handful of rows": the newest few bars per market
const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 8000;
/** The only origin the API key may be sent to (B10). */
export const CG_ORIGIN = "https://pro-api.coingecko.com";
/** B07 bounds: response bytes before parsing, rows per market, D1 statements per market per run. */
export const MAX_RESPONSE_BYTES = 256 * 1024;
export const MAX_D1_STATEMENTS_PER_MARKET = 24;

export class ProviderError extends Error {
  httpStatus: number | null;
  attempts: number;
  constructor(message: string, httpStatus: number | null, attempts: number) {
    super(message);
    this.httpStatus = httpStatus;
    this.attempts = attempts;
  }
}

export function buildUrl(base: string, m: MarketConfig, now: number): string {
  const root = base.replace(/\/+$/, "");
  if (m.priceKind === "aggregated_index") {
    const from = now - (RECENT_BARS + 1) * m.intervalSeconds;
    return `${root}/coins/${m.coinId}/ohlc/range?vs_currency=usd&from=${from}&to=${now}&interval=hourly`;
  }
  return `${root}/onchain/networks/solana/pools/${m.poolAddress}/ohlcv/hour?aggregate=1&limit=${RECENT_BARS}&currency=usd&token=base`;
}

/** Read at most `max` bytes, then parse. A longer body is rejected without being buffered whole. */
async function readJsonCapped(res: Response, max: number): Promise<unknown> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) throw new ProviderError("provider response too large", res.status, 1);
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (res.body) {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => undefined);
        throw new ProviderError("provider response too large", res.status, 1);
      }
      chunks.push(value);
    }
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  try {
    return JSON.parse(new TextDecoder().decode(all));
  } catch {
    throw new ProviderError("provider returned invalid JSON", res.status, 1);
  }
}

export async function fetchJson(env: Pick<IngestEnv, "COINGECKO_API_KEY">, deps: IngestDeps, url: string, maxAttempts = MAX_ATTEMPTS) {
  // The credential is attached only for the canonical HTTPS origin; a misconfigured base URL never receives it.
  let origin: string | null = null;
  try { origin = new URL(url).origin; } catch { /* invalid URL */ }
  if (origin !== CG_ORIGIN) throw new ProviderError("refusing to send credentials to a non-canonical origin", null, 0);
  let lastStatus: number | null = null;
  let attempt = 0;
  while (attempt < maxAttempts) {
    attempt++;
    let retryAfterMs = 0;
    try {
      // The key travels only in this header.
      const res = await deps.fetch(url, {
        headers: { "x-cg-pro-api-key": env.COINGECKO_API_KEY, accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      lastStatus = res.status;
      if (res.ok) {
        try {
          return { body: await readJsonCapped(res, MAX_RESPONSE_BYTES), attempts: attempt, status: res.status };
        } catch (e) {
          if (e instanceof ProviderError) throw new ProviderError(e.message, res.status, attempt);
          throw new ProviderError("provider returned invalid JSON", res.status, attempt);
        }
      }
      if (res.status !== 429 && res.status < 500) {
        throw new ProviderError(`provider rejected request (HTTP ${res.status})`, res.status, attempt);
      }
      const ra = Number(res.headers.get("retry-after"));
      if (Number.isFinite(ra) && ra > 0) retryAfterMs = Math.min(ra * 1000, 5000);
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      lastStatus = null; // network error or timeout: retry
    }
    if (attempt < maxAttempts) await deps.sleep(Math.max(retryAfterMs, 500 * 2 ** (attempt - 1)));
  }
  throw new ProviderError(
    lastStatus === null ? "provider unreachable" : `provider error (HTTP ${lastStatus}) after ${maxAttempts} attempts`,
    lastStatus,
    maxAttempts,
  );
}

function countGaps(bars: Candle[], interval: number): number {
  let gaps = 0;
  for (let i = 1; i < bars.length; i++) gaps += Math.max(0, (bars[i]!.openTs - bars[i - 1]!.openTs) / interval - 1);
  return gaps;
}

function safeMessage(e: unknown, key: string): string {
  const raw = e instanceof Error ? e.message : "unknown error";
  return raw.split(key).join("[redacted]").slice(0, 200);
}

export async function ingestMarket(env: IngestEnv, m: MarketConfig, deps: IngestDeps): Promise<IngestResult> {
  const started = deps.now();
  const r: IngestResult = {
    marketId: m.id, status: "ok", httpStatus: null, attempts: 0, fetched: 0, inserted: 0, unchanged: 0,
    droppedForming: 0, revisions: 0, gapsInWindow: 0, d1Statements: 0, subrequests: 0, error: null,
  };
  try {
    const { body, attempts, status } = await fetchJson(env, deps, buildUrl(env.COINGECKO_BASE_URL, m, started));
    r.attempts = attempts;
    r.httpStatus = status;
    r.subrequests = attempts;
    // Endpoint-specific bounds. Pool: the request asks for exactly RECENT_BARS rows, the latest ones (the forming bar's
    // open is floor(now/interval)*interval). Index: closes in [from, now] where from = now - (RECENT_BARS+1) intervals.
    const index = m.priceKind === "aggregated_index";
    const parsed = index ? parseIndexOhlc(m, body, RECENT_BARS + 2) : parsePoolOhlcv(m, body, RECENT_BARS);
    r.fetched = parsed.length;
    const windowStart = index ? started - (RECENT_BARS + 1) * m.intervalSeconds - m.intervalSeconds
      : Math.floor(started / m.intervalSeconds) * m.intervalSeconds - (RECENT_BARS - 1) * m.intervalSeconds;
    const inWindow = parsed.filter((b) => b.openTs >= windowStart);
    const { kept, dropped } = splitSettled(m, sortDedupe(inWindow), started);
    r.droppedForming = dropped;
    r.gapsInWindow = countGaps(kept, m.intervalSeconds);

    if (kept.length > 0) {
      const lo = kept[0]!.openTs;
      const hi = kept[kept.length - 1]!.openTs;
      const existingRows = await env.DB.prepare(
        "SELECT open_ts, o, h, l, c, v FROM candles WHERE market_id = ?1 AND open_ts BETWEEN ?2 AND ?3",
      ).bind(m.id, lo, hi).all<{ open_ts: number; o: number; h: number; l: number; c: number; v: number | null }>();
      const seenRevs = await env.DB.prepare(
        "SELECT open_ts, new_o, new_h, new_l, new_c, new_v FROM candle_revisions WHERE market_id = ?1 AND open_ts BETWEEN ?2 AND ?3",
      ).bind(m.id, lo, hi).all<{ open_ts: number; new_o: number; new_h: number; new_l: number; new_c: number; new_v: number | null }>();
      r.d1Statements += 2;
      const known = new Set(seenRevs.results.map((x) => `${x.open_ts}|${x.new_o}|${x.new_h}|${x.new_l}|${x.new_c}|${x.new_v}`));
      const existing = new Map(existingRows.results.map((x) => [x.open_ts, x]));
      const stmts: D1PreparedStatement[] = [];
      for (const b of kept) {
        const old = existing.get(b.openTs);
        if (!old) {
          stmts.push(
            env.DB.prepare(
              "INSERT OR IGNORE INTO candles (market_id, open_ts, close_ts, o, h, l, c, v, is_flat, first_seen_ts) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            ).bind(m.id, b.openTs, b.closeTs, b.o, b.h, b.l, b.c, b.v, isFlat(b) ? 1 : 0, started),
          );
          r.inserted++;
        } else if (old.o === b.o && old.h === b.h && old.l === b.l && old.c === b.c && old.v === b.v) {
          r.unchanged++;
        } else {
          // Closed bars are not silently rewritten: keep the stored row, record the disagreement once. A repeat of an
          // already-recorded identical revision is not appended again (B08); the SQL guard makes that hold under overlap.
          if (known.has(`${b.openTs}|${b.o}|${b.h}|${b.l}|${b.c}|${b.v}`)) { r.unchanged++; continue; }
          stmts.push(
            env.DB.prepare(
              `INSERT INTO candle_revisions (market_id, open_ts, seen_ts, old_o, old_h, old_l, old_c, old_v, new_o, new_h, new_l, new_c, new_v)
               SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13
               WHERE NOT EXISTS (SELECT 1 FROM candle_revisions WHERE market_id = ?1 AND open_ts = ?2 AND new_o = ?9 AND new_h = ?10 AND new_l = ?11 AND new_c = ?12 AND new_v IS ?13)`,
            ).bind(m.id, b.openTs, started, old.o, old.h, old.l, old.c, old.v, b.o, b.h, b.l, b.c, b.v),
          );
          r.revisions++;
        }
      }
      if (stmts.length > MAX_D1_STATEMENTS_PER_MARKET) throw new ProviderShapeError("too many writes for one run");
      if (stmts.length > 0) {
        await env.DB.batch(stmts);
        r.d1Statements += stmts.length;
      }
    }
  } catch (e) {
    r.status = "error";
    if (e instanceof ProviderError) {
      r.httpStatus = e.httpStatus;
      r.attempts = e.attempts;
      r.subrequests = e.attempts;
    }
    r.error = e instanceof ProviderShapeError ? `malformed provider data: ${e.message}` : safeMessage(e, env.COINGECKO_API_KEY);
  }
  await env.DB.prepare(
    `INSERT INTO ingest_runs (market_id, started_ts, finished_ts, status, http_status, attempts, rows_fetched, rows_inserted, rows_unchanged, rows_dropped_forming, revisions, error, scheduled_ts)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13)
     ON CONFLICT(market_id, scheduled_ts) DO UPDATE SET started_ts=excluded.started_ts, finished_ts=excluded.finished_ts, status=excluded.status, http_status=excluded.http_status,
       attempts=excluded.attempts, rows_fetched=excluded.rows_fetched, rows_inserted=excluded.rows_inserted, rows_unchanged=excluded.rows_unchanged,
       rows_dropped_forming=excluded.rows_dropped_forming, revisions=excluded.revisions, error=excluded.error`,
  ).bind(m.id, started, deps.now(), r.status, r.httpStatus, r.attempts, r.fetched, r.inserted, r.unchanged, r.droppedForming, r.revisions, r.error, deps.scheduledTs ?? started).run();
  r.d1Statements++;
  return r;
}

export async function runIngest(env: IngestEnv, deps: IngestDeps): Promise<IngestResult[]> {
  const out: IngestResult[] = [];
  for (const m of MARKETS) out.push(await ingestMarket(env, m, deps));
  return out;
}
