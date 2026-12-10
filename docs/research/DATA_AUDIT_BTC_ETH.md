# Independent BTC and ETH hourly OHLC audit

**Verdict: BTC — FIT; ETH — FIT for the sealed historical evaluation defined by [ADR 0002 §§2 and 7](../ADR/0002-data-and-quant.md).** Both series span every required fold, pass the sampled repeat-read and close-stamp checks, and have room for at least 480 clean, non-overlapping reservations in the final fold at the longest warm-up. Their historical gaps and flat bars are real constraints: exclude those hours and apply the ADR’s gap handling. FIT is a data-quality verdict, not evidence of an edge or permission to publish a setup. No signals, returns, trades, or strategy outcomes were computed.

## Coverage and integrity

Data by CoinGecko. BTC and ETH use `/coins/{id}/ohlc/range` with `vs_currency=usd` and `interval=hourly`. The fixed request cutoff was **2026-12-10 07:27:25 UTC**, the same as SOL; the last included hour closed at 07:00 UTC. The main sweep used 30-day advances with 2-hour overlap in the request bounds. Inclusive endpoints returned three repeated hourly labels per seam. All times below are UTC, and bars are counted by unique close label.

| Measure | BTC-USD | ETH-USD | SOL-USD (prior audit) |
|---|---:|---:|---:|
| First hourly label | 2018-02-01 01:00 | 2018-02-01 01:00 | 2020-04-10 05:00 |
| First non-flat BTC/ETH hourly label | 2018-02-01 11:00 | 2018-02-01 11:00 | Not compared |
| Last label | 2026-12-10 07:00 | 2026-12-10 07:00 | 2026-12-10 07:00 |
| Unique hourly bars (including flats) | 77,566 | 77,539 | 58,389 |
| Missing hourly labels / runs | 57 / 22 | 84 / 25 | 54 / 9 |
| Longest missing run | 11 h, 2022-10-07 20:00–10-08 06:00 | 28 h, 2022-05-23 01:00–05-24 04:00 | 28 h, 2022-05-23 01:00–05-24 04:00 |
| Flat bars (`O = H = L = C`) | 705 | 673 | 129 |
| Overlap duplicates / seams | 324 / 108 | 324 / 108 | 243 / 81 |
| Duplicate OHLC conflicts / within-page duplicates | 0 / 0 | 0 / 0 | 0 / 0 |
| Off-hour labels / OHLC violations | 0 / 0 | 0 / 0 | 0 / 0 |
| Exact OHLC match on rereads | 507 / 507 | 507 / 507 | 507 / 507 |
| Closest `market_chart` shift | 0 h in all 3 | 0 h in all 3 | 0 h in all 3 |
| Clean reservations, 168 h warm-up: train / validation / final | 1,185 / 484 / 480 | 1,181 / 498 / 480 | 1,049 / 498 / 480 |

- The older probe sampled back to **2016-02-19 00:00 UTC**. Each asset returned 713 unique older flat rows, from 2016-02-19 01:00 through 2018-01-31 01:00, predominantly daily despite the hourly request. A dedicated pre-transition request returned 14 flat rows with 24 h spacing; a separate transition request returned 336 hourly rows exactly matching the sweep. The first hourly label above marks the observed cadence transition, not the first non-flat bar or the beginning of all CoinGecko data. Occasional one-hour steps across stitched daily pages did not qualify as hourly cadence. All older daily rows were excluded; no interpolation or padding.
- OHLC checks require finite, positive prices and low ≤ open/close ≤ high. Same-timestamp overlaps with identical OHLC collapse to one row; conflicting observations would be flagged, not counted as valid. Missing labels are measured against the hourly grid between the first and last hourly labels, not from the earlier daily probes.
- No gaps or flat bars were found in the final fold for any of the three assets.

### Flats by month (nonzero months only)

| Year | BTC (month:count) | ETH (month:count) | SOL (month:count) |
|---|---|---|---|
| 2018 | 02:645, 03:1, 04:1, 05:3, 06:1, 09:3, 10:1, 11:3, 12:4 | 02:645, 03:1, 04:1, 06:1, 09:2, 10:3, 11:3, 12:4 | Outside coverage |
| 2019 | 01:6, 03:1, 05:1, 09:2, 10:2 | 01:8, 03:1, 05:1, 09:1 | Outside coverage |
| 2020 | 03:4 | 03:2 | 04:1, 07:12, 08:7, 09:3, 10:37, 11:27, 12:41 |
| 2021 | — | — | 01:1 |
| 2022 | 05:24 | — | — |
| 2023 | 03:1 | — | — |
| 2024 | 01:1 | — | — |
| 2025 | 01:1 | — | — |
| 2026 (through cutoff) | — | — | — |

### Missing runs in the ADR evaluation period

Bounds include both endpoints. A dash means no missing candle in that interval, not necessarily a usable one.

| UTC gap interval | BTC missing hours | ETH missing hours | SOL missing hours |
|---|---:|---:|---:|
| 2021-01-05 14:00 | — | 1 | — |
| 2021-01-10 09:00–11:00 | 3 | 3 | 2 (10:00–11:00) |
| 2022-02-11 05:00 | 1 | 1 | 1 |
| 2022-04-24 20:00–2022-04-25 00:00 | 5 | 5 | 5 |
| 2022-05-20 04:00 | 1 | 1 | 1 |
| 2022-05-20 06:00–09:00 | 4 | 4 | 4 |
| 2022-05-23 01:00–2022-05-24 04:00 | 4 (May 24 01:00–04:00); preceding 24 are flat | 28 | 28 |
| 2022-10-04 19:00 | 1 | 1 | 1 |
| 2022-10-07 20:00–2022-10-08 06:00 | 11 | 11 | 11 |
| 2023-03-02 06:00 | — | 1 | 1 |
| **Total** | **30** | **56** | **54** |

Three centered rereads per asset independently reproduced the full sweep slices and both immediate flanks around the January 2021, May 2022 (28 h), and October 2022 (11 h) episodes. This rules out the main sweep’s request seams for those sampled gaps, not for every historical gap. BTC's May 2022 flat/missing mix and the corresponding ETH and SOL outage are all 28 hours of unusable data. Do not warm up through these bars, use their prices for fills, or interpolate across them; the ADR requires a gap exit at the next valid open.

**Earlier runs (outside the ADR folds):** the following bounds are inclusive, with the run length in parentheses. The shared runs total 25 hours across 12 runs; BTC adds 2 hours across 2 runs and ETH adds 3 hours across 3 runs.

- Both: 2018-02-17 00:00–02:00 (3); 2018-02-21 18:00–2018-02-22 00:00 (7); 2018-04-21 00:00 (1); 2018-09-06 17:00 (1); 2018-09-11 03:00 (1); 2018-11-01 10:00–13:00 (4); 2018-12-13 06:00–07:00 (2).
- Both, continued: 2019-03-09 21:00 (1); 2019-04-11 15:00 (1); 2019-05-06 04:00 (1); 2019-09-13 03:00 (1); 2020-03-04 11:00–12:00 (2).
- BTC only: 2019-09-24 21:00 (1); 2019-10-02 01:00 (1).
- ETH only: 2018-12-05 06:00 (1); 2019-04-20 20:00 (1); 2019-09-24 22:00 (1).

## Clock and repeatability

For each asset and anchor, independently reread the seven-day inclusive OHLC interval twice. Both OHLC responses matched byte-for-byte and matched the sweep rows, 169 bars per interval. Compare candle close to `market_chart/range` spot samples at each label and at ±1h. Each loss calculation below uses the same 167 labels per window available at all three shifts. Report mean absolute **cross-feed price discrepancy** in basis points, `10,000 × abs(close / spot_at_shift − 1)`; no time-series returns were computed.

| UTC anchor | BTC (−1h / 0h / +1h) | ETH (−1h / 0h / +1h) | SOL (prior audit) |
|---|---:|---:|---:|
| 2026-05-08 12:00 | 23.11 / **2.19** / 23.25 | 26.68 / **2.78** / 28.34 | 28.59 / **3.22** / 29.57 |
| 2026-08-08 12:00 | 17.20 / **0.46** / 17.21 | 25.13 / **0.63** / 25.08 | 26.32 / **0.96** / 26.97 |
| 2026-11-08 12:00 | 23.10 / **0.91** / 23.19 | 30.47 / **1.09** / 30.92 | 37.36 / **1.71** / 38.12 |

Zero shift is consistently closest, supporting use of these labels as hourly **close** timestamps. The comparator is from the same provider, not an independent venue. These historical checks do not prove when a bar becomes available live, that bars cannot be revised, or that the aggregate is executable. Aggregate OHLC contains no volume and cannot resolve the path within a candle.

## ADR 0002 capacity, before any outcomes

Use `[start, end)` folds with boundaries at 2020-04-10 05:00, 2021-07-01 00:00, 2022-07-01 00:00, 2024-01-01 00:00, 2025-07-01 00:00 and 2026-12-10 08:00 UTC. Older BTC/ETH data supplies **no** additional train time or warm-up before the allowed first fold. The only inspection of the final fold was timestamps, data quality, and outcome-free scheduling metadata.

| Fold | Grid hours | BTC missing / flat / usable | ETH missing / flat / usable | SOL missing / flat / usable |
|---|---:|---:|---:|---:|
| Train 1 | 10,723 | 3 / 0 / 10,720 | 4 / 0 / 10,719 | 2 / 129 / 10,592 |
| Train 2 | 8,760 | 15 / 24 / 8,721 | 39 / 0 / 8,721 | 39 / 0 / 8,721 |
| Train 3 | 13,176 | 12 / 1 / 13,163 | 13 / 0 / 13,163 | 13 / 0 / 13,163 |
| Validation | 13,128 | 0 / 2 / 13,126 | 0 / 0 / 13,128 | 0 / 0 / 13,128 |
| Final | 12,656 | 0 / 0 / 12,656 | 0 / 0 / 12,656 | 0 / 0 / 12,656 |

For each warm-up `W`, require valid consecutive labels from `t−W` through the decision label `t`. The uninterrupted count also requires clean labels through `t+25h` (one-hour delay and up to 24 hours of holding). Preserve the 25 h purge and embargo across fold boundaries without borrowing history from another fold; the start of later folds uses the maximum of warm-up and embargo. Pack earliest eligible labels at least 26 h apart. Final-fold thirds partition the UTC label grid by duration and count reservations from the same full-fold pack, without repacking or carrying trades across folds. The script also records a causal-quality count that does not look ahead at gaps, and a calendar-only ceiling. Future cleanliness is used here to measure uninterrupted **capacity**, never as a causal evaluation filter or rule input.

| Asset | Warm-up | Train 1 | Train 2 | Train 3 | Train total | Validation | Final | Final thirds |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| BTC | 24 h | 410 | 328 | 500 | 1,238 | 500 | 485 | 162 / 162 / 161 |
| BTC | 72 h | 406 | 321 | 494 | 1,221 | 495 | 484 | 160 / 162 / 162 |
| BTC | 168 h | 398 | 305 | 482 | 1,185 | 484 | 480 | 156 / 163 / 161 |
| ETH | 24 h | 408 | 328 | 500 | 1,236 | 503 | 485 | 162 / 162 / 161 |
| ETH | 72 h | 402 | 321 | 494 | 1,217 | 502 | 484 | 160 / 162 / 162 |
| ETH | 168 h | 394 | 305 | 482 | 1,181 | 498 | 480 | 156 / 163 / 161 |
| SOL | 24 h | 331 | 328 | 500 | 1,159 | 503 | 485 | — |
| SOL | 72 h | 300 | 321 | 494 | 1,115 | 502 | 484 | — |
| SOL | 168 h | 262 | 305 | 482 | 1,049 | 498 | 480 | — |

This is schedule capacity, not a count of signals, trades, independent observations, or evidence of statistical power. Even the longest BTC/ETH schedule has room for the ADR minima; only a future authorized evaluation can establish whether any rule actually meets them.

## Provenance and reproduction

- **296 / 300 CoinGecko calls**, 148 per asset, all HTTP 200: each had 108 forward, 28 early/edge, 9 clock/repeat, and 3 centered gap requests. Fetched on 2026-12-10, not assumed available at the 07:27:25 UTC cutoff. The two exploratory early-boundary controls per asset are accounted for but did not establish the accepted boundary.
- Canonical hourly-row SHA-256 (sorted unique rows, same serialization as SOL): BTC `79a006d11d151d09930ed8ea2c0fc6d1291a3a3871f89f0a92da3c8c552364e3`; ETH `28992a4a8b9af6913aeed9ba8369654808816a2ab1f252c96d2c3f2fb31bf2a1`; SOL `99355b35d3c889c4383b6fbd45edfb5a168ae29a8664f29a90b7f08eb700795a`.
- Raw receipts and bodies are ignored under `data/raw/a3/<coin-id>/{aggregate,early,checks,gaps}/`; the attempt ledger is `data/raw/a3/T-A3-04-attempts.jsonl`. The ignored `data/cache/a3/<coin-id>/audit_report.json` and `sample_capacity.json` contain the full gap ledger, monthly counts, clock checks and fold details. Do not publish bulk raw candles. The [handoff](../handoffs/T-A3-04.md) lists commands, exits and artifact hashes.
