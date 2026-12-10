import { ApiError } from "./errors.ts";
import { randomBytes, toHex } from "./encoding.ts";
import { fetchJson, type IngestDeps } from "./ingest.ts";
import { microUsd } from "./candles.ts";
import { QUOTE_COIN_IDS } from "./markets.ts";

export const QUOTE_TTL_S = 60;
export const QUOTE_STALE_S = 300;
export const QUOTE_LEASE_S = 15; // one refresh at a time; the lease outlives the 8 s fetch timeout
export const QUOTE_COOLDOWN_S = 60; // after a failed refresh nobody retries for this long
export const QUOTE_MAX_REFRESH_PER_HOUR = 90;

/**
 * Single-flight guard (B01, R02). One conditional UPDATE decides, atomically in D1, whether this request may call the
 * provider: no refresh in flight, not cooling down after a failure, and under the hourly cap. The winner gets an owner
 * token; the cache write and the release are fenced on it, so a late finisher cannot clobber a successor.
 */
async function acquire(env: QuoteEnv, owner: string, now: number): Promise<boolean> {
  const res = await env.DB.prepare(
    `UPDATE upstream_state SET lease_until = ?2, lease_owner = ?5,
       hour_count = CASE WHEN hour_bucket = ?3 THEN hour_count + 1 ELSE 1 END, hour_bucket = ?3
     WHERE name = 'quote' AND lease_until <= ?1 AND cooldown_until <= ?1 AND (hour_bucket <> ?3 OR hour_count < ?4)`,
  ).bind(now, now + QUOTE_LEASE_S, Math.floor(now / 3600), QUOTE_MAX_REFRESH_PER_HOUR, owner).run();
  return (res.meta.changes ?? 0) === 1;
}

async function release(env: QuoteEnv, owner: string, now: number, ok: boolean): Promise<void> {
  await env.DB.prepare(
    "UPDATE upstream_state SET lease_until = 0, lease_owner = NULL, cooldown_until = ?2, last_failure_ts = CASE WHEN ?3 = 1 THEN last_failure_ts ELSE ?1 END WHERE name = 'quote' AND lease_owner = ?4",
  ).bind(now, ok ? 0 : now + QUOTE_COOLDOWN_S, ok ? 1 : 0, owner).run();
}

async function retryAfter(env: QuoteEnv, now: number): Promise<number> {
  const st = await env.DB.prepare("SELECT lease_until, cooldown_until FROM upstream_state WHERE name = 'quote'").first<{ lease_until: number; cooldown_until: number }>();
  const wait = Math.max((st?.lease_until ?? 0) - now, (st?.cooldown_until ?? 0) - now, 1);
  return Math.min(Math.ceil(wait), QUOTE_COOLDOWN_S);
}

export interface QuoteEnv {
  DB: D1Database;
  COINGECKO_API_KEY: string;
  COINGECKO_BASE_URL: string;
}

interface Row { coin_id: string; price: number; change_24h_bp: number | null; source_updated_ts: number; fetched_ts: number }

async function refresh(env: QuoteEnv, deps: IngestDeps, owner: string): Promise<void> {
  const url = `${env.COINGECKO_BASE_URL.replace(/\/+$/, "")}/simple/price?ids=${QUOTE_COIN_IDS.join(",")}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`;
  const { body } = await fetchJson(env, deps, url, 1);
  const stmts: D1PreparedStatement[] = [];
  for (const id of QUOTE_COIN_IDS) {
    const e = (body as Record<string, { usd?: unknown; usd_24h_change?: unknown; last_updated_at?: unknown }> | null)?.[id];
    if (!e || typeof e.usd !== "number" || !(e.usd > 0) || typeof e.last_updated_at !== "number" || !Number.isInteger(e.last_updated_at)) {
      throw new Error("malformed quote data"); // keep the previous cache untouched
    }
    const bp = typeof e.usd_24h_change === "number" && Number.isFinite(e.usd_24h_change) ? Math.round(e.usd_24h_change * 100) : null;
    // Written only while this request still owns an unexpired lease, and never over newer provider data.
    stmts.push(
      env.DB.prepare(
        `INSERT INTO quote_cache (coin_id, price, change_24h_bp, source_updated_ts, fetched_ts)
         SELECT ?1,?2,?3,?4,?5 WHERE EXISTS (SELECT 1 FROM upstream_state WHERE name = 'quote' AND lease_owner = ?6 AND lease_until > ?5)
         ON CONFLICT(coin_id) DO UPDATE SET price=excluded.price, change_24h_bp=excluded.change_24h_bp, source_updated_ts=excluded.source_updated_ts, fetched_ts=excluded.fetched_ts
         WHERE excluded.source_updated_ts >= quote_cache.source_updated_ts`,
      ).bind(id, microUsd(e.usd), bp, e.last_updated_at, deps.now(), owner),
    );
  }
  await env.DB.batch(stmts);
}

/** Cached for 60 s. Never touches candles. Public requests never fan out: at most one guarded refresh at a time. */
export async function getQuote(env: QuoteEnv, deps: IngestDeps, marketId: string, coinId: string) {
  const read = () => env.DB.prepare("SELECT * FROM quote_cache WHERE coin_id = ?1").bind(coinId).first<Row>();
  const fresh = (r: Row | null) => r !== null && deps.now() - r.fetched_ts < QUOTE_TTL_S;
  let row = await read();
  if (!fresh(row)) {
    const owner = toHex(randomBytes(8));
    if (await acquire(env, owner, deps.now())) {
      let ok = false;
      row = await read(); // re-check freshness after acquiring: a successor may have just refreshed
      if (fresh(row)) {
        ok = true;
      } else {
        try {
          await refresh(env, deps, owner);
          ok = true;
          row = await read();
        } catch {
          // fall through: serve the cached value if there is one
        }
      }
      try {
        await release(env, owner, deps.now(), ok);
      } catch {
        // the lease expires by itself; a failed release must not turn a servable response into a 500
      }
    } else if (!row) {
      row = await read(); // a concurrent refresh may have just filled the cache
    }
  }
  if (!row) {
    const wait = await retryAfter(env, deps.now()).catch(() => 5);
    throw new ApiError(503, "QUOTE_UNAVAILABLE", "Live price is temporarily unavailable.", { "retry-after": String(wait) });
  }
  const now = deps.now();
  return {
    market_id: marketId,
    price: row.price,
    change_24h_bp: row.change_24h_bp,
    source_updated_ts: row.source_updated_ts,
    fetched_ts: row.fetched_ts,
    stale: now - row.source_updated_ts > QUOTE_STALE_S,
  };
}
