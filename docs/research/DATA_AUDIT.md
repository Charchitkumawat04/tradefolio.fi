# Independent SOL candle audit

A3 fetched the CoinGecko Pro series independently on 2026-12-10 UTC. The full-history requests shared a fixed upper bound of **2026-12-10 07:27:25 UTC**. A3 completed the independent measurements before opening A1's API matrix, then used the frozen responses to investigate the discrepancies. This audit covers data integrity, publication timing and price-source agreement. No strategy features, signals or outcomes were computed.

## Measurement rules

- AGG-1H is aggregated SOL/USD for coin ID `solana`. The range sweep starts on April 1, 2020, uses 30-day steps and extends each interior window by two hours to test the joins. The endpoint includes both edges on these joins.
- POOL-1H, POOL-1M and the supporting POOL-5M come from Orca Whirlpool `Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE`, with `currency=usd`, `token=base`, default sparse intervals and a limit of 1,000. Each reverse page deliberately re-requests the oldest timestamp. After a singleton repeats the terminal cursor, the next request uses that timestamp minus one second. No rows were synthesized.
- Each row must have the expected column count and integer timestamps in the stated units. For AGG the millisecond field is normalized to integer seconds. Off-grid means an epoch second outside the expected UTC grid. A duplicate is any additional row at an already observed timestamp, counted before deduplication. Snapshots retain the first page version for a duplicate, flag exact numerical disagreements, and separately flag disagreements above `math.isclose(rel_tol=1e-12, abs_tol=1e-12)`. Prices must be finite and positive, with low ≤ open and close ≤ high and low ≤ high. Flat means all four prices are equal.
- Missing means a grid timestamp absent strictly between the first and last observed timestamps. Runs group consecutive missing timestamps. Zero volume refers to explicitly returned rows. The pooled bars have per-bar volume and AGG does not carry a volume column. Comparison with A1 uses both the new snapshot and a trim to each series' original last timestamp.

## Reproduction

Run from the worktree root with CPython 3.9.6 and its standard library. The Pro credentials are read from the local ignored `.env`; only the configured Pro origin is contacted and redirects are disabled. The following reads use the existing raw evidence when present. A fresh run into an empty ignored evidence directory may return revised values.

```sh
python3 -B scripts/quant/audit_fetch.py live
python3 -B scripts/quant/audit_fetch.py agg --cutoff 2026-12-10T07:27:25Z
python3 -B scripts/quant/audit_fetch.py hour --cutoff 2026-12-10T07:27:25Z
python3 -B scripts/quant/audit_fetch.py minute --cutoff 2026-12-10T07:27:25Z
python3 -B scripts/quant/audit_fetch.py 5m --cutoff 2026-12-10T07:27:25Z
python3 -B scripts/quant/audit_checks.py fixed
python3 -B scripts/quant/audit_checks.py quote
python3 -B scripts/quant/audit_checks.py gaps
python3 -B scripts/quant/audit_checks.py boundary
python3 -B scripts/quant/audit_checks.py rpc
python3 -B scripts/quant/audit_report.py
python3 -B scripts/quant/sample_capacity.py
```

[Fetch and request logging](../../scripts/quant/audit_fetch.py) · [Focused checks](../../scripts/quant/audit_checks.py) · [Comparison and coverage](../../scripts/quant/audit_report.py) · [Sample capacity](../../scripts/quant/sample_capacity.py)

Raw responses, paths, parameters, UTC request times, status, latency and per-response SHA-256 are under ignored `data/raw/a3/`. The machine-readable audit and capacity summaries are under ignored `data/cache/a3/`. Canonical row digests use normalized integer epoch seconds followed by numeric values, sorted by timestamp, encoded as compact ASCII JSON arrays, one LF-terminated row per line on Python 3.9.6. A clean re-fetch compares canonical hashes as well as structural metrics.

## Comparison with A1

All dates and times are UTC. A3's values in parentheses are trimmed to A1's reported last timestamp. A1's duplicate tally is specific to A1's requests. The source and cutoff comparisons use [A1’s API matrix](API_MATRIX.md), [coverage](coverage.json) and [quality details](quality_detail.json).

| Series | Metric | A1 | A3 | Match or mismatch |
|---|---|---|---|---|
| AGG-1H | First close | 2020-04-10 05:00 | 2020-04-10 05:00 | Match |
| AGG-1H | Last close; unique bars | 2026-12-10 06:00; 58,388 | 07:00; 58,389 (06:00; 58,388) | Later cutoff gave one additional closed bar |
| AGG-1H | Missing, runs, longest | 54, 9, 28h after 2022-05-23 00:00 | 54, 9, 28h after 2022-05-23 00:00 | Match, including A1's five published gap locations |
| AGG-1H | Duplicate rows | 81 | 243 | Request-method difference. Three repeated labels per each of 81 extended joins instead of one. All exact OHLC matches |
| AGG-1H | Zero volume; OHLC violations; UTC off-grid; flat bars | No volume column; 0; 0; 129 | No volume column; 0; 0; 129 | Match. A1 published only the flat count |
| AGG-1H | Timestamp and last bar | Close; otherwise inconclusive mid-hour | Close; both mid-hour reads returned the same completed 07:00 row | Close matches. Newly measured latest-bar behavior |
| POOL-1H | First open; last open; unique bars | 2026-05-01 00:00; 2026-12-10 07:00; 5,360 | Same; same; 5,360, with 5,359 completed | Match |
| POOL-1H | Missing, runs, zero-volume, OHLC violations, UTC off-grid, flats | 0 for all | 0 for all | Match |
| POOL-1H | Duplicate rows; pagination stop | 5; repeated cursor, 7 calls | 6; empty after the terminal repeat, 8 calls | Request-method difference. A1 excludes the last repeated singleton. A3 counted it and confirmed an earlier cursor was empty |
| POOL-1H | Timestamp and last bar | Open; forming | Open; forming, with volume changing in the same hour | Match, including A0's spot check |
| POOL-1M | First open | 2026-04-30 23:59, although A1's summary says May 1 for every interval | 2026-04-30 23:59, confirmed with a direct cutoff | Match with the table. Mismatch with the “every timeframe” summary |
| POOL-1M | Last open; unique bars | 2026-12-10 07:09; 316,756 | 07:27; 316,774 (07:09; 316,756) | Later cutoff gave 18 additional rows |
| POOL-1M | Missing, runs, longest | 4,795 (1.5%), 4,127, 9m | 4,795 (1.4911%), 4,127, 9m | Match, including both 9m locations and all other locations A1 published |
| POOL-1M | Duplicate rows; pagination stop | 317; empty, 319 calls | 316; empty, 319 calls | Mismatch in duplicate tally. A3 had 318 nonempty pages. At page 317 an inclusive cursor of 2026-05-01 01:52 returned newest 01:50, so that seam had no repeat |
| POOL-1M | Zero-volume, OHLC violations, UTC off-grid | 0 for all | 0 for all | Match |
| POOL-1M | Flat bars | 3,256 | 3,267 (3,267) first-wins; 3,256 last-wins | A1's last-wins deduplication reproduces its total on A3's rows. Eleven disputed A3 timestamps change flat classification. A1's full row set was unavailable for row-by-row comparison |
| POOL-1M | Timestamp and last bar | Open; specific minute maturity unstated | Open; 07:27 candle was in progress at the requested cutoff, and continued revising in the 07:28 live reads | Open matches. Newly measured late revision |
| POOL-5M (supporting) | First; last; unique bars | 2026-05-01 00:00; 2026-12-10 07:05; 64,307 | Same first; 07:25; 64,311 (07:05; 64,307) | Match at shared cutoff. The 07:25 interval was still open at audit cutoff |
| POOL-5M (supporting) | Missing, longest, zero-volume, OHLC violations, UTC off-grid, flats | 3, 1, 0, 0, 0, 7 | 3, 1, 0, 0, 0, 7 | Match |
| POOL-5M (supporting) | Duplicate rows; pagination stop | 64; repeated cursor, 66 calls | 65; empty after terminal repeat, 67 calls | Request-method difference. A3 counted the terminal repeated singleton and requested one earlier page |

The minute duplicate counts describe sweeps from different head timestamps. The 01:51 minute between A3's one non-repeating seam reappeared as a zero-volume flat in the centered empty-interval probe. A3's first-wins and last-wins totals count only the price changes attached to duplicated timestamps, independent of the raw request counts. The exact 11 timestamps are in `asof_a1.pool_1m.flat_classification_changed` in the generated report.

## Timestamp and publication checks

- For three 169-row AGG windows ending May 8, August 8 and November 8 at 12:00, compare each close with the hourly market-chart point at its label and at labels shifted ±1h. On 167 common points per window the mean absolute errors at −1h / same stamp / +1h were **28.59 / 3.22 / 29.57 bp**, **26.32 / 0.96 / 26.97 bp**, and **37.36 / 1.71 / 38.12 bp**. With the documented timestamp meaning, this supports close stamping. The two mid-hour reads at 07:28 returned the same latest 07:00 close, without a close timestamp in the future. This observation does not establish the normal publication delay. [CoinGecko OHLC range documentation](https://docs.coingecko.com/reference/coins-id-ohlc-range)
- Across the same three pool anchor dates, `before_timestamp=11:59:59` returned latest open 11:00 and `before_timestamp=12:59:59` returned latest open 12:00. For all 3,843 hours with 60 rows, aggregating minute OHLC over the 60 minutes starting at each hour label exactly reconstructs that POOL-1H OHLC, and the summed volume matches within floating-point noise. On 3,825 hours with enough adjacent rows to test all three closes, shifting the minute close by −1m / 0 / +1m gave mean absolute errors of **9.36 / 0.00 / 12.63 bp**. The same-grid 5m roll-ups also agree on OHLC for all 5,356 complete hours. [CoinGecko pool OHLCV documentation](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)
- At 07:28:10 and 07:28:23, the live 07:00 pool hour's volume rose from **594,656.14 to 595,419.83 USD**, with no older row changing in the six-row live replies. The newest minute was 07:27 in both reads. Its reported volume rose from **16,078.21 to 16,841.90 USD** between 07:28:10 and 07:28:24, even after its 07:28 close. Exclude a still-open interval and record observation time. Observe feed stabilization prospectively before claiming prompt finality.

## Gaps, sparse bars and revisions

| Absent AGG close labels (inclusive) | Hours |
|---|---:|
| 2021-01-10 10:00–11:00 | 2 |
| 2022-02-11 05:00 | 1 |
| 2022-04-24 20:00 through 2022-04-25 00:00 | 5 |
| 2022-05-20 04:00 | 1 |
| 2022-05-20 06:00–09:00 | 4 |
| 2022-05-23 01:00 through 2022-05-24 04:00 | 28 |
| 2022-10-04 19:00 | 1 |
| 2022-10-07 20:00 through 2022-10-08 06:00 | 11 |
| 2023-03-02 06:00 | 1 |

Each AGG gap remained absent in its own separately centered request and had a valid timestamp on either side. The API cause is unknown. AGG's 129 flat labels span 116 contiguous runs. By month the counts are April 2020 **1**, July **12**, August **7**, September **3**, October **37**, November **27**, December **41**, and January 2021 **1**. The first flat close is 2020-04-21 05:00. The last is 2021-01-10 09:00, immediately before the two-hour gap. Exact UTC flat ranges are in `sweeps.agg.flats` in the generated audit report. A1 published the aggregate count, so the individual flat timestamps have no A1 baseline to compare. Treat an AGG flat or missing bar as invalid for signals, entry and barriers. Reset feature warm-up, mark active data stale, and liquidate unresolved open positions at the documented adverse recovery price when data returns.

The sparse/empty control tested **26 POOL-1M gaps containing 54 minutes**, including 14 page-seam gaps, samples across eight consecutive 30-day buckets, and the longest runs. All 26 centered sparse reads reproduced the absences and both surrounding candles. All 54 missing timestamps came back with flat prices and zero reported volume when requesting `include_empty_intervals=true`. This demonstrates provider-classified no-swap intervals in the tested sample and rules out the original cursor as the cause there. Complete on-chain confirmation of all 4,795 minutes would require independent historical swaps. Do not execute against synthetic empty bars. [CoinGecko empty-interval behavior](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

AGG and POOL-1H each had **507/507 identical rows** on paired independent reads at the three historical anchors, with zero added or removed timestamps. AGG response bodies matched byte-for-byte. The only pool response-envelope change was the request ID. Across the full sweeps, overlapping AGG and POOL-1H rows had zero OHLC(V) conflicts. This is a sampled repeatability check. The minute and 5m sweeps showed exact disagreements at **136** and **4** repeated timestamps respectively. **134** and **4** exceeded the `1e-12` numeric tolerance, with maximum observed price discrepancies of **53.90 bp** and **25.43 bp**. Offset requests returned the second observed exact variant at all **12** checked minute and **4** checked 5m boundary disagreements. This establishes request-boundary sensitivity. Its upstream cause is unverified. Quarantine the disputed stamps for ordering analysis, preserve both originals, and version any repaired copy.

## Currency and close alignment

Use `10,000 × (pool_close / aggregate_close − 1)` for price-level differences in bp. For return differences subtract AGG log close-to-close return from the pool log close-to-close return and multiply by 10,000. Compare both joins on the same closed hours. Aligned pairs match AGG close label `t` with pool open label `t−1h`. Unaligned pairs match the numeric labels directly.

| Comparison | Pairs | Median signed bp | Median absolute bp | P95 absolute bp | P99 absolute bp | Max absolute bp |
|---|---:|---:|---:|---:|---:|---:|
| Aligned close levels | 5,358 | −0.26 | 12.24 | 32.68 | 45.31 | 98.22 |
| Unaligned close levels | 5,358 | +0.02 | 29.01 | 138.62 | 239.19 | 738.86 |
| Aligned close-to-close log returns | 5,357 | +0.08 | 15.24 | 44.40 | 61.20 | 91.59 |
| Unaligned close-to-close log returns | 5,357 | −1.22 | 44.42 | 190.48 | 341.09 | 972.67 |

The same-label comparison uses 2026-05-01 01:00 through 2026-12-10 06:00 AGG timestamps so that both joins can use a completed pool hour. The 07:00 AGG close also has an aligned completed pool hour, but its unaligned counterpart was still forming. A1's median, percentiles and extrema agree at its precision (aligned 0.12%, 0.33% P95, 0.45% P99, 0.98% max. Unaligned 0.29%, 2.4% P99, 7.4% max). The median absolute difference between each series' `(high−low)/close` was **0.4131 percentage points**, matching A1's **0.41** at its precision. Alignment reduces clock error. The measured remaining basis makes substituting venue candles into the index outcome unsafe.

Across the three fixed pool windows, `currency=usd` versus `currency=token` held mints and interval constant. Each window had 169 matched hours. P95 absolute USD/USDC close differences were **25.34**, **25.51**, and **32.69 bp**. The largest absolute high difference was **342.07 bp**. Comparing the implied conversion ratio to hourly CoinGecko USDC/USD at pool open / close / one hour after close, the three windows had mean absolute errors in bp of **11.88 / 11.91 / 11.94**, **14.28 / 14.24 / 14.28**, and **14.34 / 14.29 / 14.48**, with 168 comparisons per window. These comparisons establish non-interchangeability and give no consistent evidence of a one-hour shift. The conversion method and trade-time conversion lag remain unverified. [CoinGecko USD and quote-token options](https://docs.coingecko.com/reference/pool-ohlcv-contract-address)

## Fine coverage and venue identity

| Rule | Closed pool hours | Share of 5,359 closed pool hours | Share of 58,389 AGG rows |
|---|---:|---:|---:|
| At least one 1m or 5m row | 5,359 | 100.0000% | 9.1781% |
| All 60 observed 1m rows | 3,843 | 71.7111% | 6.5817% |
| All 60 1m rows, excluding disputed rows | 3,773 | 70.4049% | 6.4618% |
| All 12 observed 5m rows | 5,356 | 99.9440% | 9.1730% |
| All 12 5m rows, excluding disputed rows | 5,352 | 99.8694% | 9.1661% |

The strict rows above exclude exact duplicate disagreements. Applying the numeric tolerance yields the same hour counts. Those counts are coverage ceilings for within-pool ordering. Some ambiguous hours may have both barriers in a single fine bar. A1 established availability across the calendar window, while the all-constituent-hours test measures where an uninterrupted ordering check is possible. None of the pool bars provides finer prices for the index itself.

All hourly pages returned the same pair mints, wSOL and native USDC, and the address remained fixed. The finalized Solana account read at 07:29:33 (slot **479715904**) independently decoded the same mints, Orca Whirlpool owner, tick spacing **4**, fee-tier index **4**, and a static fee field of **4.00 bp**. CoinGecko's current `pool_fee_percentage` was null. The public RPC's 1,000 most recent address signatures span only **07:28:21–07:29:35**. The account layout includes the fee-tier index in the address derivation and the program permits an authority to update the fee rate. This supplies identity and a point-in-time fee, while migration/flow risk and fee-rate changes inside the 223-day historical window are unresolved. Also, the reproducible 2026-04-30 23:59 minute ends six seconds before CoinGecko's `pool_created_at` of 2026-05-01 00:00:06. Treat the exposed earliest boundaries as provider coverage, with the lone pre-May minute outside the aligned hour sample. The on-chain creation date was not established. [Solana account RPC](https://solana.com/developers/docs/rpc/http/getaccountinfo) · [Orca account layout](https://raw.githubusercontent.com/orca-so/whirlpools/main/programs/whirlpool/src/state/whirlpool.rs) · [Orca fee update](https://github.com/orca-so/whirlpools/blob/main/programs/whirlpool/src/lib.rs)

## Request budget and evidence limits

| Request group | Calls | HTTP 200 | Median / P95 ms |
|---|---:|---:|---:|
| AGG-1H sweep | 82 | 82 | 479 / 522 |
| POOL-1H sweep | 8 | 8 | 719 / 1,228 |
| POOL-1M sweep | 319 | 319 | 633 / 1,763 |
| POOL-5M sweep | 67 | 67 | 574 / 708 |
| Live snapshots | 6 | 6 | 489 / 518 |
| Repeats, pool metadata, trades and currency | 26 | 26 | 515 / 1,684 |
| USDC conversion comparison | 3 | 3 | 1,007 / 1,543 |
| Gap controls | 61 | 61 | 667 / 1,350 |
| Boundary and launch controls | 25 | 25 | 499 / 943 |
| **CoinGecko total** | **597/1,500** | **597** | |
| Separate public Solana RPC | 2 | 2 | 2,702 and 1,848 |

CoinGecko requests ran from 07:28:09 through 07:33:57 UTC. All 597 saved response hashes reverified. CoinGecko's published terms were reachable in this audit, and sections 4 and 6 address attribution, storage and refresh, and restrictions involving derived and hashed data. Account-specific permissions for snapshot retention or disclosure remain unverified. The unit-level evidence and dataset hashes are in ignored worktree directories. A later refresh is a different data vintage. [CoinGecko API Terms](https://www.coingecko.com/en/api_terms)
