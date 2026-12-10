# API_MATRIX — Gate 0 data evidence (T-A1-01)

Measured 2026-12-10 06:57–07:21 UTC with the authenticated key (header `x-cg-pro-api-key`, base `https://pro-api.coingecko.com/api/v3`). Python 3.9 stdlib scripts in `scripts/probe/`. Every VERIFIED row has an entry in `EVIDENCE_INDEX.md`. Per-series numbers: `coverage.json`, `quality_detail.json`.

Status legend: VERIFIED (my authenticated call or RPC call), DOCS ONLY (read, not exercised), BLOCKED (could not obtain), REJECTED.

## 1. Plan, limits, cost

| Item | Status | Evidence |
|---|---|---|
| `/ping` | VERIFIED | 200, median 589 ms |
| `/key` | VERIFIED | plan `Other`, 500 req/min, 500,000 monthly credits |
| Calls used | VERIFIED | `/key` read 675 used at 07:20:41; my request log holds 679 CoinGecko calls at that moment (681 after the final `/key`). The 4-call gap is unexplained; 4 of my calls were 4xx (2×401, 2×400). A0 made 2 earlier calls. Assume 1 credit per call. Budget 2,000: I used 681. |
| Rate-limit headers | VERIFIED absent | Responses carried only `cache-control: max-age=0, private, must-revalidate` and `cf-cache-status: BYPASS`. No `x-ratelimit-*` or `retry-after`. |
| 429 behaviour | not observed | I paced at ≥0.8 s/call (≤75/min). Zero 429s. One transient network failure (status 0, 30.8 s timeout) on `/ohlc/range`; the retry succeeded. Docs: 4xx/5xx also count toward the per-minute limit. |
| Latency (median / p95, ms) | VERIFIED | aggregated `/ohlc/range` 640/1665 (n=92); `/market_chart/range` 810/1800 (n=34); pool OHLCV 764/1740 (n=513); pool info 1080; pool trades 1539; search 2540; `tokens/{addr}/pools` 2566 |

## 2. Aggregated SOL (coin id `solana`, USD)

| Endpoint | Status | Params tested | What it returns (measured) |
|---|---|---|---|
| `/coins/solana/market_chart` | VERIFIED | `days=1,7,30,90,365,max`; `interval=hourly` | Three parallel arrays `prices`, `market_caps`, `total_volumes`, each `[ts_ms, value]`. NOT OHLC and not per-candle volume. Step by range: days=1 → 5 min (289 pts), 7–90 → 1 h, 365 → 1 d, max → 1 d (2,437 pts, from 2020-04-10). |
| `total_volumes` semantics | VERIFIED (inference) | Hour-to-hour median relative change 2.0% over 58k points and values like $3.5B at hourly step: it is a rolling 24 h volume, not volume of that hour. Not usable as bar volume. |
| `market_chart?interval=5m` / `1m` | BLOCKED | 401, error 10005: Enterprise only (both tested). |
| `/coins/solana/market_chart/range` | VERIFIED | hourly for ≤90 d windows (85 d used); full 2020-04-10→now pulled in 29 calls: 58,441 points, 28 duplicate stamps (window overlap), all on the hour |
| `/coins/solana/ohlc` | VERIFIED | `days=1` → 30 min bars (48); 7 → 4 h (42); 30 → 4 h (180); 90 → 4 d (23); max → 4 d (609). With `interval=hourly` days=30 → 720 hourly bars; `interval=daily` → 30 daily bars. No volume column (`[ts, o, h, l, c]`). |
| `/coins/solana/ohlc/range` | VERIFIED (exists on this plan) | `interval=hourly` max 31 days/request (90 d → 400 "limit is up to 180 days (daily) or 31 days (hourly)"); daily max 180 d. Hourly history reaches 2020-04 (first bar 2020-04-10T05:00Z; a 2020-04-01 window returned 500 bars starting 2020-04-10). Full pull: 82 calls → 58,469 rows. |
| OHLC timestamp semantics | VERIFIED + docs | Timestamp = candle CLOSE time (docs say so; measured: `market_chart` price at t matches OHLC close at t, median |Δ| 0.09% vs 0.49% against open). UTC hour-aligned (0 of 58,388 misaligned). |
| Aggregated hourly OHLC quality | VERIFIED | 58,388 unique bars 2020-04-10T05:00Z→2026-12-10T06:00Z. Sorted ascending. 81 duplicate stamps = my 30-day window boundary overlap, identical rows dropped. Missing: 54 bars in 9 gap events, longest 28 bars after 2022-05-23T00:00Z, then 11 after 2022-10-07T19:00Z, 5 after 2022-04-24T19:00Z. OHLC violations: 0. Flat bars (o=h=l=c): 129. One bar with a >25% move. Largest open-vs-prev-close gap 12.8%. Volume: none. |
| Revision risk | DOCS ONLY | `market_chart/range` docs: "values may be revised for up to 2 days". Not measured. |
| Is the last bar forming? | not determined | The pull ended at 06:59 with last stamp 06:00 (a close-stamped, completed bar). I did not test a request spanning the current hour. |

## 3. On-chain Solana pools

Mints: wSOL `So11111111111111111111111111111111111111112`, USDC `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`. In all four pools below base = wSOL, quote = USDC, prices in USD.

| Pool (all `SOL / USDC`) | Address | DEX | Reserve USD | 24h vol USD | txns 24h | `pool_created_at` |
|---|---|---|---|---|---|---|
| 1 | `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE` | orca | 14.64 M | 91.05 M | 78.1 k | 2026-05-01T00:00:06Z |
| 2 | `3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv` | raydium-clmm | 5.14 M | 16.69 M | 54.8 k | 2026-05-01T00:00:00Z |
| 3 | `5rCf1DM8LjKTw4YqhnoLcngyZYeNnQqztScTogYHAS6` | meteora | 2.49 M | 21.32 M | 17.7 k | 2026-05-01T00:00:06Z |
| (4) | `58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2` | raydium (v4) | 9.63 M | 2.47 M | 42.0 k | 2026-05-01T00:00:00Z |

Top 3 by 24h volume are 1, 3, 2; by reserve they are 1, 4, 2. Pool 1 is top on both. Values at 07:04 UTC; they change.

| Endpoint | Status | Notes |
|---|---|---|
| `/onchain/networks/solana/tokens/{wSOL}/pools` | VERIFIED | Paged (page=1,2 tested). Default order is not by SOL/USDC relevance: page 1 was dominated by MONERO/SOL etc. **`reserve_in_usd` is unreliable for some pools** (e.g. MONERO/SOL reported $1.7–1.9 B); filter by quote token and sanity-check against RPC/volume before ranking. |
| `/onchain/search/pools?query=SOL USDC&network=solana` | VERIFIED | Returned the 6 real SOL/USDC pools incl. pools 1–4. Best discovery route. Median 2.5 s. |
| `/onchain/networks/solana/pools/{addr}?include=base_token,quote_token,dex` | VERIFIED | Fields: prices (strings), reserve, volume by window, transactions (buys/sells/unique traders), `pool_created_at`, relationships. |
| `pool_created_at` | VERIFIED but suspect | All four pools show 2026-05-01T00:00, which equals the first OHLCV bar. This is CoinGecko's tracking start, not the pool's on-chain creation. Do not present it as listing age. |
| `/onchain/simple/networks/solana/token_price/{a,b}` | VERIFIED | Multi-address; prices are decimal strings: SOL 60.8049…, USDC 0.99989… |
| `/onchain/networks/solana/pools/{addr}/trades` | VERIFIED | 300 trades per call; fields block_number, block_timestamp, tx_hash, kind, from/to token & amount, volume. Newest trade was 07:03:59Z in a call at ~07:04:00Z. |
| `/onchain/networks/solana/trending_pools`, `new_pools`, `pools` (top) | VERIFIED | new_pools contained pools created the same minute (07:03:28Z). Mostly memecoin/SOL pairs, liquidity values from $0.02 to $1.9 B. Candidate discovery feed, but quality-filter needed. |
| `/onchain/networks/solana/tokens/{wSOL}` | VERIFIED | decimals 9, `coingecko_coin_id` = `wrapped-solana` (differs from aggregated `solana`). |

## 4. Pool OHLCV (`/onchain/networks/solana/pools/{addr}/ohlcv/{minute|hour|day}`)

Format: `data.attributes.ohlcv_list` of `[ts_s, o, h, l, c, volume]`, newest first. Timestamp = candle OPEN time, UTC aligned (0 misaligned). Volume = traded USD (or quote/base per `currency`) in that candle: a true per-bar volume. Meta block names base/quote tokens.

| Param | Status | Measured |
|---|---|---|
| `limit` | VERIFIED | max 1000 (5000 → 400 "must be ≤ 1000"). |
| `aggregate` | VERIFIED | `minute`: 1, 5, 15; `hour`: 1, 4, 12; `day`: 1. `second` timeframe also returns data (aggregate=1, bars from the current second); its depth was not measured. |
| `before_timestamp` | VERIFIED | Inclusive of the candle containing that stamp, so passing the oldest ts repeats one bar per page (my "duplicates" = 1 per page; not source defects). Docs recommend oldest−1. |
| Per-call range cap | VERIFIED | Day: first call returned 183 bars of a limit of 1000, matching the docs' "max 6-month range per call". |
| `currency=token` | VERIFIED | returns quote-token-denominated OHLC (differs from USD bars). |
| `token=` | not tested | |
| `include_empty_intervals=true` | partly | accepted (200); the sample window was active so the fill behaviour was not demonstrated. Default skips no-swap intervals. |

### Orca SOL/USDC (`Czfq3x…`), full pagination to the earliest bar (stop = repeated cursor/empty)

| Interval | Calls (incl. final) | Unique bars | First bar | Last bar (forming?) | Missing | Zero-vol | OHLC violations | Flat bars |
|---|---|---|---|---|---|---|---|---|
| 1d | 3 | 224 | 2026-05-01T00:00Z | 2026-12-10T00:00Z (forming) | 0 | 0 | 0 | 0 |
| 4h | 3 | 1,340 | 2026-05-01T00:00Z | 2026-12-10T04:00Z | 0 | 0 | 0 | 0 |
| 1h | 7 | 5,360 | 2026-05-01T00:00Z | 2026-12-10T07:00Z | 0 | 0 | 0 | 0 |
| 15m | 23 | 21,437 | 2026-05-01T00:00Z | 2026-12-10T07:00Z | 0 | 0 | 0 | 0 |
| 5m | 66 | 64,307 | 2026-05-01T00:00Z | 2026-12-10T07:05Z | 3 | 0 | 0 | 7 |
| 1m | 319 | 316,756 | 2026-04-30T23:59Z | 2026-12-10T07:09Z | 4,795 (1.5%) | 0 | 0 | 3,256 |

- **True earliest bar for every timeframe is 2026-05-01 (≈223 days).** Existence probes (limit=1) at 12 earlier dates, 2021-06 → 2026-01, returned empty for all six timeframes. The docs' "September 2021 to present (depending on pool tracking start)" does not apply to these pools.
- Missing 1m/5m bars are minutes with no swap (default skip), longest gap 9 min (1m), 1 bar (5m). Do not forward-fill them for execution.
- The newest bar is still forming (1h bar at 07:00 held $97k volume at 07:04 vs ~$1.5M for a full hour). Drop it before computing at close.
- Full 1h history costs 7 calls; 1m costs 319.
- Same-bar sample: price jumps >5% close-to-close in 1h: 3 (2026-06-25T13:00Z −6.2%, 2026-11-23T13:00Z +6.5%, 2026-12-04T22:00Z −7.3%).
- Daily USD volume (sum of 1h bars, Dec 3–9): 220 M, 232 M, 170 M, 63 M, 94 M, 67 M, 92 M.

### Other pools, 1h (7 calls each): Raydium CLMM 5,361 bars from 2026-04-30T23:00Z; Meteora 5,360 bars from 2026-05-01. 0 missing, 0 violations. Same tracking start, so switching pools does not extend history.
- Orca vs Raydium CLMM hourly close: median |Δ| 0.0001%, p99 0.50%, max 0.81%. Orca vs Meteora: median 0.13%, p99 0.48%, max 0.94%.

### Pool vs aggregated SOL, 1h, 5,358 overlapping bars
- Timestamps differ by one hour in meaning: pool stamp = open, aggregated stamp = close. Aligning pool_open(t) with aggregated(t+1h): median |close Δ| 0.12%, p95 0.33%, p99 0.45%, max 0.98%. Unshifted: median 0.29%, p99 2.4%, max 7.4%. Always shift.
- Median |Δ| of (high−low)/close between the two: 0.41 percentage points.

### Token-level OHLCV (`/onchain/networks/solana/tokens/{wSOL}/ohlcv/hour`) — VERIFIED, but shallow
Returned only 9 bars with limit=1000 and nothing before 2026-05-01. Docs: serves the token's most liquid pool. Do not use as a longer history source. Why only 9 bars is unexplained.

## 5. Same-bar TP/SL resolution (item 6)
Pool 1m exists for the full pool window (2026-04-30T23:59Z→now, 316,756 bars, 1.5% no-trade minutes), 5m the same. Aggregated SOL has no sub-hourly OHLC on this plan (5m/1m are Enterprise-only, 401). So intrabar ordering can be resolved only for the pool window (~223 days), and only where a 1m bar exists. Within a single 1m bar the order is still unknown.

## 6. Solana RPC identity (item 9) — VERIFIED
Public RPC `api.mainnet-beta.solana.com`, `getAccountInfo`, finalized, run 2026-12-10T07:06:31Z (`scripts/probe/p09_rpc.py`): wSOL mint exists (owner Token program `TokenkegQ…`), USDC mint exists (same owner), Orca pool `Czfq3x…` exists, owner `whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc` (the Orca Whirlpools program ID as I know it; I did not verify that ID against Orca docs). I did not decode pool data to check its mints; the CoinGecko pool info states base wSOL / quote USDC.

## 7. WebSocket (item 8) — DOCS ONLY
No connection test run (no websocket client in stdlib Python 3.9; not attempted). Docs (docs.coingecko.com/websocket): paid plans; beta, excluded from the SLA; Analyst+ gets 10 concurrent connections, 100 subscriptions per channel per socket, 0.1 credit per response. Channels: CGSimplePrice, OnchainSimpleTokenPrice, OnchainTrade, OnchainOHLCV, OnchainPoolStats, OnchainNewToken. Whether this key's plan "Other" includes it is unverified.

## 8. Licensing and attribution (item 10)
| Item | Status |
|---|---|
| Attribution guide (brand.coingecko.com/resources/attribution-guide) | VERIFIED read. Coin price/market data: "Data provided by Coingecko", "Price data by Coingecko", "Source: Coingecko" or "Powered by Coingecko API", optionally with the official logo linking to https://www.coingecko.com or https://www.coingecko.com/en/api (logos from their Brand Kit, not modified; "Data powered by" text beside it). On-chain data: "On-chain data provided by GeckoTerminal", "Powered by GeckoTerminal", "Source: GeckoTerminal" or "Powered by Coingecko API", logo linking to https://www.geckoterminal.com or the API page. Place attribution visibly near the data. Optional `?utm_source=[projectname]&utm_medium=referral`. Do not obscure it, misattribute it, or imply endorsement. |
| API Terms of Service (coingecko.com/en/api_terms, /api/terms, /api/licensing) | **BLOCKED**. HTTP 403 Cloudflare "Verifying you are human" challenge to curl; I did not try to bypass it. |
| Caching / redistribution limits, commercial-use changes | **BLOCKED / unknown.** Not read. Nothing in this matrix is a licensing conclusion. A founder or A0 must read the terms in a browser. |
| What we may commit publicly | **Unconfirmed.** The assumption (scripts and small sanitized samples yes, bulk raw no) is followed in this branch: `data/raw/` is git-ignored; committed evidence is ≤6 KB snippets of a few rows. The assumption itself is not confirmed. |

## 9. Optional sources (item 11)
| Source | Status | Notes |
|---|---|---|
| Hyperliquid `candleSnapshot` | DOCS ONLY | GitBook info-endpoint page states "Only the most recent 5000 candles are available" per interval. Funding history not read. Venue is perp, not the DEX pool. |
| GeckoTerminal public API (`api.geckoterminal.com/api/v2`) | DOCS ONLY + one keyless call | One keyless pool-OHLCV call returned the same schema and bars as the CoinGecko pool endpoint. Its rate limit and terms were not read. Same underlying data, so no independent history. |

## 10. Data options (evidence only; the choice is Gate 1's)
Bars below are unique bars after de-duplication. "60/20/20" = illustrative chronological train/validation/test split of the bar count, before warmup, horizon purge and embargo.

| Option | Instrument | Interval | History | Bars | Rules in | Rules out / risk |
|---|---|---|---|---|---|---|
| A | Aggregated SOL (`solana`, USD) | 1h OHLC | 2020-04-10 → now (6.7 y) | 58,388 (+54 missing) | Several regimes (2021 bull, 2022 bear, 2023–26). 60/20/20 ≈ 35.0k/11.7k/11.7k bars. Hourly gaps are rare and listable. | No volume at all (market_chart volume is rolling 24 h). Not venue-executable; an index price. Timestamp = close. No sub-hour data on this plan, so same-bar TP/SL ambiguity cannot be resolved (stop-first assumption). |
| B | Orca SOL/USDC pool, USD | 1h OHLCV | 2026-05-01 → now (≈223 d) | 5,360 | Per-bar volume, executable-venue prices, 1m/5m available for tie-breaks. 60/20/20 ≈ 3.2k/1.1k/1.1k bars. | One ~7-month window, likely one or two regimes; far fewer independent samples after warmup, hold horizon and purge. Strong claims are not supportable; fits "research/replay, evidence insufficient" labelling. |
| C | Orca pool | 4h | same | 1,340 | Cheap (3 calls). | ≈800/270/270 split; thin for any rule with a long horizon. |
| D | Orca pool | 15m | same | 21,437 | More bars per regime (but heavily autocorrelated; not more independent evidence). | Same single window. |
| E | Orca pool | 1m / 5m | same | 316,756 / 64,307 | Can resolve most same-bar TP/SL ordering inside pool window; 319 calls to refresh 1m in full. | 1.5% of minutes absent (no swaps), not fill-able for execution; only for the pool window. |
| F | Aggregated SOL | 1d / 4d | 2020-04 → now | ~2,440 daily (market_chart) ; 609 4-day OHLC | Longest regime coverage. | Too coarse for TP/SL intraday logic. |
| Hybrid | A for signal history, B/E for execution-level checks | — | overlap = last ≈223 d | — | Uses pool 1m to test whether aggregated-1h stop-first assumptions hold. | Pool vs aggregated differ (median 0.12% close, p99 0.45%), plus the 1 h timestamp-semantics offset. |

Other measured facts that bear on Gate 1: only 7 calls refresh 1h pool history and ~82 calls refresh the full aggregated hourly history; none of the data is real-time-tick (bars close at the hour); no data older than 2026-05-01 exists for the pools tested; data for new/trending pools exists but the many tokens listed there have unreliable reserves.

## 11. Not measured / open
- Whether the aggregated last bar is forming when requested mid-hour.
- Depth of `second` OHLCV and the `token=` parameter.
- Whether `include_empty_intervals` changes anything in a quiet window.
- Why token-level OHLCV returned 9 bars.
- API terms (blocked), WebSocket connectivity, plan WebSocket entitlement.
- The 4-call difference between `/key` and my request log.
