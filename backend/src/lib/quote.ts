import { ApiError } from "./errors.ts";
import { fetchJson, type IngestDeps } from "./ingest.ts";
import { microUsd } from "./candles.ts";
import { QUOTE_COIN_IDS } from "./markets.ts";

/**
 * Quotes are cache-only for the public (B01). `GET /v1/markets/{id}/quote` never calls CoinGecko: it serves the cached row, with
 * `stale` set by age, or 503 when nothing has been cached yet. The cache is filled by the scheduled every-2-minutes run
 * (`refreshQuotes`), which makes exactly one `/simple/price` call per run for all three coins.
 *
 * Provider call budget (one credential, shared with ingest): ingest = 4 calls per hour (one per market at minute 5, up to 3
 * attempts each in the worst case, 12/hour); quotes = 1 call per 2 minutes = 30/hour = 720/day, no retries. Public traffic adds 0.
 */
export const QUOTE_STALE_S = 300;
export const QUOTE_RETRY_AFTER_S = 60;

export interface QuoteEnv {
  DB: D1Database;
  COINGECKO_API_KEY: string;
  COINGECKO_BASE_URL: string;
}

interface Row { coin_id: string; price: number; change_24h_bp: number | null; source_updated_ts: number; fetched_ts: number }

/** One provider call, all coins; a malformed answer leaves the previous cache untouched. Never writes newer-to-older. */
export async function refreshQuotes(env: QuoteEnv, deps: IngestDeps): Promise<void> {
  const url = `${env.COINGECKO_BASE_URL.replace(/\/+$/, "")}/simple/price?ids=${QUOTE_COIN_IDS.join(",")}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`;
  const { body } = await fetchJson(env, deps, url, 1);
  const stmts: D1PreparedStatement[] = [];
  for (const id of QUOTE_COIN_IDS) {
    const e = (body as Record<string, { usd?: unknown; usd_24h_change?: unknown; last_updated_at?: unknown }> | null)?.[id];
    if (!e || typeof e.usd !== "number" || !(e.usd > 0) || typeof e.last_updated_at !== "number" || !Number.isInteger(e.last_updated_at)) {
      throw new Error("malformed quote data");
    }
    const bp = typeof e.usd_24h_change === "number" && Number.isFinite(e.usd_24h_change) ? Math.round(e.usd_24h_change * 100) : null;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO quote_cache (coin_id, price, change_24h_bp, source_updated_ts, fetched_ts) VALUES (?1,?2,?3,?4,?5)
         ON CONFLICT(coin_id) DO UPDATE SET price=excluded.price, change_24h_bp=excluded.change_24h_bp, source_updated_ts=excluded.source_updated_ts, fetched_ts=excluded.fetched_ts
         WHERE excluded.source_updated_ts >= quote_cache.source_updated_ts`,
      ).bind(id, microUsd(e.usd), bp, e.last_updated_at, deps.now()),
    );
  }
  await env.DB.batch(stmts);
}

/** Cache only. Never touches the provider or candles. */
export async function getQuote(env: Pick<QuoteEnv, "DB">, now: () => number, marketId: string, coinId: string) {
  const row = await env.DB.prepare("SELECT * FROM quote_cache WHERE coin_id = ?1").bind(coinId).first<Row>();
  if (!row) throw new ApiError(503, "QUOTE_UNAVAILABLE", "Live price is temporarily unavailable.", { "retry-after": String(QUOTE_RETRY_AFTER_S) });
  return {
    market_id: marketId,
    price: row.price,
    change_24h_bp: row.change_24h_bp,
    source_updated_ts: row.source_updated_ts,
    fetched_ts: row.fetched_ts,
    stale: now() - row.source_updated_ts > QUOTE_STALE_S,
  };
}
