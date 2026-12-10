# ADR 0002 — Research data and quantitative methodology

**Status: APPROVED by the founder, 2026-12-10 ~08:10 UTC** ("yes, approve ADR 0002"). Presented ~08:15 UTC. Scope: SOL/USD as written below. The founder asked in the same message for BTC and ETH charts and "trade predictions"; how that extends this ADR is a separate decision recorded in TASKS.md (F9).

**Sources.** Codex independent audit [`docs/research/DATA_AUDIT.md`](../research/DATA_AUDIT.md) and proposal [`docs/research/QUANT_PROTOCOL.md`](../research/QUANT_PROTOCOL.md) (T-A3-01, `gpt-6.2-sol` high, 597 CoinGecko calls, all HTTP 200), A1 evidence [`docs/research/API_MATRIX.md`](../research/API_MATRIX.md), A0 spot check. No strategy outcome has been computed by anyone. The final test period is unopened.

## 1. What the data allows (measured)

| Series | Depth | Facts that shape the method |
|---|---|---|
| AGG-1H: CoinGecko aggregated SOL/USD | 2020-04-10 → now, 58,389 bars (6.67 years) | Close-stamped. No volume. 54 missing hours in 9 gaps; 129 flat bars (2020-04 to 2021-01). Historical reads repeat exactly (507/507). |
| POOL-1H: Orca wSOL/USDC | 2026-05-01 → now, 5,359 closed bars (223 days) | Open-stamped. Per-bar volume. Newest bar still forming; a minute bar changed after its close. 1m data covers only 6.5% of index hours. |

Two consequences, both from the audit: (a) a pool-only test fits at most **58–63** non-overlapping opportunities per rule, below any credible minimum; (b) pool and index prices differ by P95 **32.7 bp** even when correctly aligned, so pool candles cannot stand in for the index.

## 2. Decision recommended

**Approve the Hybrid design as proposed by Codex, with three A0 amendments (§3).**

- **Primary research series: AGG-1H.** All rules, splits and claims use it. The product says plainly: *simulated on CoinGecko's aggregated SOL/USD price, which cannot be traded directly; fills, fees and slippage are modelled.*
- **Pool series: diagnostic only, P1.** After the result is locked, the Orca 1m/5m data measures how often the "stop first" assumption was wrong inside an hour, and the index/pool price gap. It adds no trades. It is the first thing dropped if the schedule slips.
- **Eight rules, fixed in advance, long only, SOL only, 1×.** Breakout above the prior 24h or 72h high; reclaim of the 72h or 168h mean. Each with two stop/target pairs: 1.0% / 1.5% and 2.0% / 3.0%. No other rules, parameters or retuning.
- **Execution model.** Decision at a completed hourly close; entry one hour later at the next open (allows for publication lag); stop or target per bar, open first, stop first when both are hit inside one bar (target first reported as a sensitivity); 24-hour time limit; gaps force an exit at the next valid open, never bridged. One trade at a time, 26-hour spacing so trades never overlap.
- **Costs.** Base 50 bp round trip (fee 10 bp per side, spread 10 bp, slippage 10 bp per side). Stress at 2× and 3×.
- **Chronological splits.** Train in three epochs 2020-04 → 2024-01; validation 2024-01 → 2025-07; **sealed final test 2025-07-01 → 2026-12-10**, opened once. Capacity before any signal: about 1,050–1,160 train, about 500 validation and 480–485 test opportunities per rule.
- **Selection.** Rank the eight rules on train by the median of three epoch expectancies (≥25 trades per epoch); test only the winner on validation (≥80 trades, positive net expectancy, beats both controls); stop if it fails.
- **Controls.** Buy-and-hold; trend-only (price above the 168h mean, same exits); 999 random entry schedules matched on trade count and holding time.
- **Uncertainty.** Circular block bootstrap, 168-hour blocks, 10,000 replicates (72h and 336h as sensitivity). Three final claims (positive expectancy, better than trend-only, better than random entry) with Bonferroni-adjusted one-sided bounds.
- **Publication rule.** A rule is shown as an evidence-qualified setup only with ≥120 final-test trades, ≥30 in each third of the test, a 95% interval for net expectancy above zero, all three adjusted bounds above zero, positive in every third, and positive at 2× costs. Otherwise the app shows **"No edge"** (the test ran, no reliable edge after costs) or **"Insufficient evidence"** (too few trades or incomplete data). Historical replay stays available either way.

## 3. A0 amendments

1. **One engine.** The locked evaluation runs on the shared TypeScript engine (`packages/engine`, ADR 0001) so the app shows exactly what was tested. The independent Python reference (T-A6-01) must reproduce every trade and statistic from the same frozen inputs. Codex proposed a Python-only evaluator; that would leave the app's engine unverified.
2. **Portable random numbers.** The PRNG is `mulberry32` with seed `341201` in both implementations, not Python's `random.Random`, so the random-entry control and the bootstrap are bit-reproducible across languages.
3. **Integer ledger.** Paper-trading balances stay integer micro-USD / nano-SOL (ADR 0001); research returns are float64. Codex's Decimal wording is replaced.

The sealed-test procedure stands as proposed: the evaluator verifies the config and data digests before reading the test split and refuses a second final run under the same version; A0 holds the run.

## 4. What the founder should expect

The likely outcome is **"No edge"** or **"Insufficient evidence"**. A 50 bp round trip is large against 1–3% targets, and the publication bar is deliberately strict. That would still be a valid result. The app is built around it (the contract's `NO_RELIABLE_SETUP` and `INSUFFICIENT_EVIDENCE` states): users still get the history challenges, the per-rule replay with its full outcome mix, paper trading and the honest evidence card. Nothing is promised about the result until the locked run.

## 5. Alternative considered

**AGG-only (Codex's option A).** Same rules, splits and statistics, no pool diagnostic. It is simpler and loses only the measured intrabar-ordering error and the index-vs-venue gap. Because the pool diagnostic is already P1 in the recommendation, this is the automatic fallback if time runs short. No new approval is needed to fall back.

**Rejected: pool-only.** 58–63 opportunities per rule in the final test, below the 120 minimum, and only 223 days of one market regime.

## 6. Open items that do not block approval

- CoinGecko terms (founder read them): A0 keeps conservative defaults: no bulk raw data in the public repo, digests and scripts only, "Data by CoinGecko" attribution, GeckoTerminal attribution wherever pool evidence is shown.
- Fee history and possible migration of the Orca pool inside the 223-day window are unverified; this affects only the P1 diagnostic.

## 7. Extension to BTC and ETH (founder decision, 2026-12-10 ~08:14 UTC)

The founder chose "same test, all 3" over "charts only for BTC/ETH". Changes to §2, nothing else:
- **Assets:** SOL-USD-1H, BTC-USD-1H, ETH-USD-1H, all CoinGecko aggregated hourly OHLC. The Orca pool diagnostic stays SOL-only and P1.
- **Identical protocol per asset:** same eight rules, costs, entry delay, exits, controls, bootstrap and publication rule. Same split dates for all three, with train starting 2020-04-10 05:00 UTC even where older data exists, so no asset gets an extra choice. Selection and validation happen separately per asset; each asset's final test is sealed and run once.
- **Multiple testing:** three assets × three final claims = nine. Bonferroni one-sided bounds at 0.05/9 instead of 0.05/3. The 95% interval on net expectancy stays as stated.
- **Data first:** BTC and ETH do not enter evaluation until Codex audits them like SOL (gaps, flat bars, repeat reads, clock) in T-A3-04. If an asset's data fails the audit, it shows charts and replay only, labelled "Insufficient evidence".
- **Wording:** the app shows historical outcome counts and intervals per asset. It never calls them predictions, forecasts or accuracy.

## 8. Use of these rules for live signals (ADR 0003, 2026-12-10 ~08:40 UTC)

The founder set the product direction that users see live triggers of these rules and may trade elsewhere. Nothing in §2–§7 changes: same eight rules, same locked test, same publication bar. The test's outcome now sets each live signal's evidence grade (`EVIDENCE_QUALIFIED`, `NO_EDGE`, `INSUFFICIENT_EVIDENCE`, `PENDING`). Live triggers are also recorded append-only and resolved forward, giving a track record separate from the historical test. See [ADR 0003](0003-live-signals.md).
