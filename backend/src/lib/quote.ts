import { ApiError } from "./errors.ts";
import { fetchJson, type IngestDeps } from "./ingest.ts";
import { microUsd } from "./candles.ts";
import { QUOTE_COIN_IDS } from "./markets.ts";

export const QUOTE_TTL_S = 60;
export const QUOTE_STALE_S = 300;

export interface QuoteEnv {
  DB: D1Database;
  COINGECKO_API_KEY: string;
  COINGECKO_BASE_URL: string;
}

interface Row { coin_id: string; price: number; change_24h_bp: number | null; source_updated_ts: number; fetched_ts: number }

async function refresh(env: QuoteEnv, deps: IngestDeps, now: number): Promise<void> {
  const url = `${env.COINGECKO_BASE_URL.replace(/\/+$/, "")}/simple/price?ids=${QUOTE_COIN_IDS.join(",")}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`;
  const { body } = await fetchJson(env, deps, url, 2);
  const stmts: D1PreparedStatement[] = [];
  for (const id of QUOTE_COIN_IDS) {
    const e = (body as Record<string, { usd?: unknown; usd_24h_change?: unknown; last_updated_at?: unknown }> | null)?.[id];
    if (!e || typeof e.usd !== "number" || !(e.usd > 0) || typeof e.last_updated_at !== "number" || !Number.isInteger(e.last_updated_at)) {
      throw new Error("malformed quote data"); // keep the previous cache untouched
    }
    const bp = typeof e.usd_24h_change === "number" && Number.isFinite(e.usd_24h_change) ? Math.round(e.usd_24h_change * 100) : null;
    stmts.push(
      env.DB.prepare(
        "INSERT INTO quote_cache (coin_id, price, change_24h_bp, source_updated_ts, fetched_ts) VALUES (?1,?2,?3,?4,?5) ON CONFLICT(coin_id) DO UPDATE SET price=?2, change_24h_bp=?3, source_updated_ts=?4, fetched_ts=?5",
      ).bind(id, microUsd(e.usd), bp, e.last_updated_at, now),
    );
  }
  await env.DB.batch(stmts);
}

/** Cached for 60 s. Never touches candles. 503 only when the provider fails and nothing is cached. */
export async function getQuote(env: QuoteEnv, deps: IngestDeps, marketId: string, coinId: string) {
  const now = deps.now();
  const read = () => env.DB.prepare("SELECT * FROM quote_cache WHERE coin_id = ?1").bind(coinId).first<Row>();
  let row = await read();
  if (!row || now - row.fetched_ts >= QUOTE_TTL_S) {
    try {
      await refresh(env, deps, now);
      row = await read();
    } catch {
      // fall through: serve the cached value if there is one
    }
  }
  if (!row) throw new ApiError(503, "QUOTE_UNAVAILABLE", "Live price is temporarily unavailable.");
  return {
    market_id: marketId,
    price: row.price,
    change_24h_bp: row.change_24h_bp,
    source_updated_ts: row.source_updated_ts,
    fetched_ts: row.fetched_ts,
    stale: now - row.source_updated_ts > QUOTE_STALE_S,
  };
}
