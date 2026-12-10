// Market registry. Which market drives research is a Gate 1 decision; both are supported.
// Erasable TypeScript only: this module is also imported by Node scripts (scripts/data).

export type StampConvention = "close" | "open";
export type PriceKind = "aggregated_index" | "dex_pool";

export interface MarketConfig {
  id: string;
  base: string;
  quote: string;
  intervalSeconds: number;
  priceKind: PriceKind;
  venue: string | null;
  poolAddress: string | null;
  /** CoinGecko coin id of the base asset (used for the aggregated index range and for /simple/price quotes). */
  coinId: string;
  /** What the provider's timestamp means: candle close (index) or candle open (pool). */
  stamp: StampConvention;
  /** A bar is stored only once close_ts <= now - settleMarginSeconds. */
  settleMarginSeconds: number;
  hasVolume: boolean;
  dataset: string;
  attribution: string;
  attributionUrl: string;
}

export const ATTRIBUTION_URL = "https://www.coingecko.com/en/api";

export const MARKETS: readonly MarketConfig[] = [
  {
    id: "SOL-USD-1H",
    base: "SOL",
    quote: "USD",
    intervalSeconds: 3600,
    priceKind: "aggregated_index",
    venue: null,
    poolAddress: null,
    coinId: "solana",
    stamp: "close",
    settleMarginSeconds: 0, // index stamp is the close; accept when stamp <= now
    hasVolume: false,
    dataset: "coins/solana/ohlc/range hourly",
    attribution: "Data provided by CoinGecko",
    attributionUrl: ATTRIBUTION_URL,
  },
  {
    id: "SOL-USDC-ORCA-1H",
    base: "SOL",
    quote: "USDC",
    intervalSeconds: 3600,
    priceKind: "dex_pool",
    venue: "orca",
    poolAddress: "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
    coinId: "solana",
    stamp: "open",
    settleMarginSeconds: 120, // a pool bar was observed still changing after its interval closed
    hasVolume: true,
    dataset: "onchain/networks/solana/pools/Czfq3x.../ohlcv/hour",
    attribution: "Powered by CoinGecko API",
    attributionUrl: ATTRIBUTION_URL,
  },
  {
    id: "BTC-USD-1H",
    base: "BTC",
    quote: "USD",
    intervalSeconds: 3600,
    priceKind: "aggregated_index",
    venue: null,
    poolAddress: null,
    coinId: "bitcoin",
    stamp: "close",
    settleMarginSeconds: 0,
    hasVolume: false,
    dataset: "coins/bitcoin/ohlc/range hourly",
    attribution: "Data provided by CoinGecko",
    attributionUrl: ATTRIBUTION_URL,
  },
  {
    id: "ETH-USD-1H",
    base: "ETH",
    quote: "USD",
    intervalSeconds: 3600,
    priceKind: "aggregated_index",
    venue: null,
    poolAddress: null,
    coinId: "ethereum",
    stamp: "close",
    settleMarginSeconds: 0,
    hasVolume: false,
    dataset: "coins/ethereum/ohlc/range hourly",
    attribution: "Data provided by CoinGecko",
    attributionUrl: ATTRIBUTION_URL,
  },
];

/** Coin ids fetched together by the quote endpoint (one /simple/price call). */
export const QUOTE_COIN_IDS = ["solana", "bitcoin", "ethereum"] as const;

export function getMarket(id: string): MarketConfig | undefined {
  return MARKETS.find((m) => m.id === id);
}

export function sourceFor(m: MarketConfig) {
  return {
    provider: "coingecko" as const,
    dataset: m.dataset,
    attribution: m.attribution,
    attribution_url: m.attributionUrl,
  };
}

/** Stored-row freshness. `stale` when the newest completed bar is more than 2 intervals old. */
export function freshness(lastCloseTs: number | null, now: number, intervalSeconds: number) {
  if (lastCloseTs === null) return { last_bar_close_ts: 0, age_seconds: now, stale: true };
  const age = Math.max(0, now - lastCloseTs);
  return { last_bar_close_ts: lastCloseTs, age_seconds: age, stale: age > 2 * intervalSeconds };
}
