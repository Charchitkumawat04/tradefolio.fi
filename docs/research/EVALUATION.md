# ADR 0002 evaluation — train and validation only

**SOL, BTC and ETH all stopped at validation. No rule is authorized for the sealed final test.** The selected rule on each asset met the trade-count and data-completeness gates, but mean net return was negative after base costs and below the matched-random control. BTC beat trend-only on the point estimate; SOL and ETH did not. This is a failed validation gate, not a result on the sealed final period. No second candidate was selected and no parameters were changed.

## Train ranking

All assets used the same eight predeclared rules. The score is the median of three epoch mean net returns per resolved, non-overlapping trade, in basis points (bp), base costs, stop first. At least 25 resolved trades in each epoch were required; all 24 rule/asset combinations met the minimum. Equal scores use ASCII rule ID. The three counts alongside each score are Train 1 / Train 2 / Train 3; the rows are in rank order **within** each asset.

| Rank | SOL: rule, score (bp), counts | BTC: rule, score (bp), counts | ETH: rule, score (bp), counts |
|---:|---|---|---|
| 1 | **B72-2, −24.04, 80/78/108** | **B72-1, −47.95, 115/77/111** | **B72-2, −27.91, 119/83/107** |
| 2 | B72-1, −34.86, 80/78/108 | B72-2, −48.97, 115/77/111 | B72-1, −45.30, 119/83/107 |
| 3 | B24-1, −47.17, 157/141/220 | R72-1, −50.55, 75/51/114 | R72-1, −45.88, 73/58/97 |
| 4 | R168-2, −49.27, 41/25/41 | R168-1, −51.06, 43/29/61 | B24-1, −47.36, 185/146/218 |
| 5 | B24-2, −49.92, 157/141/220 | R72-2, −52.58, 75/51/114 | R168-2, −48.93, 47/26/55 |
| 6 | R168-1, −54.88, 41/25/41 | B24-1, −54.89, 195/134/219 | B24-2, −50.64, 185/146/218 |
| 7 | R72-1, −55.40, 73/52/84 | B24-2, −58.51, 195/134/219 | R168-1, −55.72, 47/26/55 |
| 8 | R72-2, −64.12, 73/52/84 | R168-2, −73.90, 43/29/61 | R72-2, −56.00, 73/58/97 |

## Validation: train winner only

| Asset | Rule | Closed | TP / SL / timeout | Exposure (h) | Candidate (bp/trade) | Trend-only (bp/trade; n) | Matched-random (bp/trade) | Excess vs trend / random (bp) | Gate |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| SOL | B72-2 | 130 | 42 / 71 / 17 | 1,500 | −41.69 | −40.47; 303 | −28.42 | −1.22 / −13.27 | **FAIL** |
| BTC | B72-1 | 130 | 41 / 77 / 12 | 1,097 | −44.56 | −45.90; 324 | −43.53 | +1.34 / −1.03 | **FAIL** |
| ETH | B72-2 | 134 | 33 / 57 / 44 | 2,067 | −48.51 | −42.03; 317 | −39.61 | −6.48 / −8.90 | **FAIL** |

All three had zero unresolved trades and completed 999 random schedules, each matched on the candidate’s resolved trade count and modeled exposure. Validation required ≥80 resolved trades, no unresolved trades, an available matched-random and trend-only control, and strictly positive mean net return and excess versus both controls. A failed validation stops the evaluation even when the input audit was FIT. Buy-and-hold below is a portfolio-return diagnostic, not an active gate or a trade-expectancy comparison.

| Asset | 2× cost (bp/trade) | 3× cost (bp/trade) | Target-first base (bp/trade) | Candidate cumulative / max drawdown | Buy-and-hold cumulative / max drawdown |
|---|---:|---:|---:|---:|---:|
| SOL | −90.24 | −155.68 | −41.69 | −43.86% / 47.60% | +73.54% / 66.54% |
| BTC | −94.58 | −141.58 | −44.56 | −44.54% / 47.47% | +143.96% / 31.85% |
| ETH | −94.01 | −139.83 | −48.51 | −49.36% / 52.77% | +12.74% / 65.26% |

| Asset | 168 h block: 95% interval (bp/trade) | 72 h sensitivity | 336 h sensitivity | 168 h lower bounds at `0.05/9`: candidate / excess trend / excess random (bp) |
|---|---:|---:|---:|---:|
| SOL | [−82.30, −2.61] | [−80.95, −2.10] | [−80.87, −1.27] | −93.97 / −54.81 / −65.29 |
| BTC | [−62.62, −26.61] | [−63.98, −24.85] | [−61.51, −27.37] | −67.87 / −22.95 / −25.01 |
| ETH | [−84.06, −14.07] | [−84.49, −12.48] | [−86.53, −13.16] | −94.45 / −49.83 / −52.38 |

These intervals used 10,000 usable draws per primary or sensitivity candidate estimate. They describe validation; the adjusted lower bounds shown for transparency are not final claims and were not used to choose another rule.

## Inputs, execution and interpretation

- Data by CoinGecko: audited aggregate hourly USD OHLC ([SOL](DATA_AUDIT.md), [BTC/ETH](DATA_AUDIT_BTC_ETH.md)), not venue quotes. Train boundaries are 2020-04-10 05:00, 2021-07-01 00:00, 2022-07-01 00:00 and 2024-01-01 00:00 UTC; validation ends **exclusively at 2025-07-01 00:00 UTC**. All assets use these boundaries; earlier BTC/ETH data is not used. No pool data or final-period OHLC was opened for this task. Full-history hashes in the manifest are prior audit metadata, not recomputed here.
- A freeze process used saved receipt hashes for wholly eligible pages and stopped at the last allowed row in the mixed page without reading the following row. It kept original provider precision for the canonical split digest. The simulator receives OHLC rounded to nearest micro-USD as required by the shared engine, with float64 modeled fill estimates and returns. Identical overlaps collapse, conflicting/invalid input fails, audited flat bars and missing hours break warm-up and are never filled. No volume, interpolated data, real fees, market impact or financing is claimed.
- Breakouts use a strictly higher close than the prior 24/72 highs; reclaims require the oldest of the prior 72/168 closes below their mean and previous close ≤ that mean < current close. Brackets are 1%/1.5% or 2%/3% around the friction-adjusted entry. From decision close `c`, the one-hour delay enters at the open at `c+1h` (bar stamped `c+2h`); timeout is `c+25h`. Cut the last 25 decision hours of each fold, embargo the first 25 after the first boundary, and warm up using only that fold. A 26 h reservation applies even after a cancellation or early exit; an unresolved or later recovery blocks longer. Missing/flat entry cancels. An open position encountering a gap exits at the worse of the next valid open and its stop, or stays unresolved at the fold boundary. Open precedes intrabar barriers; a tie uses stop first except in the named sensitivity.
- Base cost uses 10 bp per-side fee, 5 bp half-spread and 10 bp per-side slippage; apply 2× and 3× to each component. Portfolio returns are compounded at 1× using resolved trades. Drawdown uses hourly liquidation marks (a stale last mark during gaps), not just trade exits. The random control samples the rule’s uninterrupted, earliest-first 26 h grid without replacement, independently permutes matched integer holding hours, and returns unavailable when count or duration cannot be matched. Buy-and-hold uses the first eligible delayed entry after a clean 168 h warm-up, and last valid close.
- Validation seeds one `mulberry32(341201)` stream per asset, first for matched schedules then for the 168/72/336 h circular bootstrap. Place return and count at the decision hour, take ratios of paired block sums on a common UTC grid, and discard null replicates. The random series uses sums over schedules rather than averages (the common factor 999 cancels). Quantiles interpolate at `(n−1) × p`. No inference claims are made for overlapping raw chart triggers.

## Chart overlays and indicator tables

`research/evidence/{sol,btc,eth}.json` are **pre-final descriptive artifacts**, not contract `Evidence` from a locked test. Each contains all eight rules, their train/validation outcome mix, past-trigger markers and bands. The selected-but-failed rule is `NO_EDGE` with basis `VALIDATION_GATE_FAILED`; nonselected rules have `NO_EDGE` or `INSUFFICIENT_EVIDENCE` with a nonselection/descriptive basis, never `EVIDENCE_QUALIFIED`. `NO_EDGE` here is not a test-set claim. The nested locked `Evidence` payload is null. A failed gate still permits the descriptive overlays.

| Rule family (both stop/target pairs) | SOL markers / band n per rule | BTC markers / band n per rule | ETH markers / band n per rule |
|---|---:|---:|---:|
| B24 | 2,850 / 2,818 | 2,469 / 2,455 | 2,790 / 2,768 |
| B72 | 1,548 / 1,542 | 1,464 / 1,457 | 1,634 / 1,626 |
| R72 | 561 / 558 | 603 / 597 | 630 / 626 |
| R168 | 322 / 317 | 359 / 357 | 373 / 372 |

Markers include every causal trigger in continuous development history, without selection-only reservations or embargo. Each resolves independently with the primary stop-first fill model; no observations past the development cutoff are used. Bands use full uninterrupted 24 h price paths independent of the simulated exit, with the **raw reference entry open** as offset 0 and hourly closes thereafter. No-fill, unavailable/gappy path and boundary-truncated paths are not band observations. The band is p10/p50/p90 of `price / reference entry − 1`, count `n` and half-open period. Display: **“How price moved after past triggers of this rule. Not a forecast.”**

Each `research/evidence/<asset>.indicators.json` holds six causal 101-point quantile tables with per-series sample counts, units and period. RSI(14) and ATR(14) use shared-engine smoothing; ATR and distance from the prior 24/72/168 closes are in percentage points. The 24 h realized-volatility context is the sample standard deviation of 24 hourly log returns (25 closes), in fractional units, not annualized. Indicators reset at gaps, run from completed bars, and do not contribute to rule selection.

## Locks and reproducibility

The three `research/lock/<asset>.lock.json` files record the selected rule and `validationPassed: false`, plus canonical config/manifest digests, snapshot receipt and audited canonical SHA-256, split digests, engine Git revision and source digest, harness digest, development artifact and train/validation result digests. A passing lock would additionally require the exact committed lock/inputs, and the final path would claim a durable exclusive attempt marker before opening raw files. A rejected validation does **not** authorize a final attempt; there is no final output or attempt marker for any asset.

| Command, from the worktree root | Exit |
|---|---:|
| `node research/freeze.mjs` | 0 (development snapshots only) |
| `node research/run.mjs --asset SOL --stage train --config research/config/sol.json` | 0 |
| `node research/run.mjs --asset BTC --stage train --config research/config/btc.json` | 0 |
| `node research/run.mjs --asset ETH --stage train --config research/config/eth.json` | 0 |
| `node research/run.mjs --asset SOL --stage validation --config research/config/sol.json` | 0, gate FAIL |
| `node research/run.mjs --asset BTC --stage validation --config research/config/btc.json` | 0, gate FAIL |
| `node research/run.mjs --asset ETH --stage validation --config research/config/eth.json` | 0, gate FAIL |
| `node research/verify.mjs` | 0 |

Per asset, `data/cache/a3/eval/<asset>/train.json` contains all 96 train configurations (eight rules × three folds × four cost/tie scenarios). `validation.json` contains the frozen winner’s four scenarios, control failures or results, and all intervals. `train-events.json`, `validation-events.json` and `activity.jsonl` record attempts, reservations, split/config digests and run activity. These data-bearing files are ignored. The six artifacts under `research/evidence/` contain derived indicator quantiles, price-relative bands and historical trigger labels and outcome categories; no raw candle prices. See the [handoff](../handoffs/T-A3-03.md) for test counts and A0’s next steps.
