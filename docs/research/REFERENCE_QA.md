# Independent reference QA (T-A6-01)

Author: A6, independent QA (`claude-opus-5-5`). A6 did not write the engine or the evaluation harness.

## Summary

| Check | Result |
|---|---|
| SOL blind reproduction: winner | **B72-2, same as Codex** |
| SOL validation: closed trades / mean / mix | **130 / −41.69 bp / TP 42, SL 71, TO 17, same as Codex** (mean differs by 1.5e-15 in return) |
| SOL validation gate | **FAIL in both** (negative expectancy; below trend-only and matched-random) |
| SOL trade by trade | 8,800 train + 130 validation trades identical (decision time, exit reason, net return to 5e-13 rel) |
| Only numeric difference | Matched-random control −30.07 vs −28.42 bp: two choices the protocol leaves open; reproduced Codex exactly once aligned |
| BTC / ETH (not blind) | Same winners, counts, means and mixes; trade by trade identical; both FAIL |
| Input digests | My SHA-256 of every raw page equals its receipt; `calls.jsonl` digests equal the locks' `receiptsSha256` |
| Engine fixtures | 35/35 cases match (integers exact, floats ≤ 1e-12 rel) |
| Differential vs the real engine | 54,000 random cases, 0 mismatches after 4 disputes (2 spec ambiguities, 1 reference bug, 1 test-generator issue); **no engine bug** |

## Part 1. Blind reproduction of the SOL selection and validation result

**Blindness statement.** The numbers in this part were computed and written down before I opened `research/`, `docs/research/EVALUATION.md`, the T-A3-03 handoff, any file of the quant worktree other than `data/raw/a3/aggregate/`, or the engine source. I worked only from `docs/ADR/0002-data-and-quant.md` §2–§3, `docs/research/QUANT_PROTOCOL.md`, `docs/research/DATA_AUDIT.md` (for the data layout) and `packages/engine/README.md`. This part is committed on `agent/qa` before Part 2 (the comparison) is written. Written 2026-12-10 ~09:35 UTC.

### Command

```sh
python3 -B qa/reference/sol_reproduction.py --out qa/reference/results/sol_reproduction.json \
    --trades qa/reference/results/sol_validation_trades.jsonl     # exit 0, ~1 s
python3 -B qa/reference/sol_sensitivity.py > qa/reference/results/sol_sensitivity.json   # exit 0
```

CPython 3.9.6, standard library only. The raw directory defaults to `../quant/data/raw/a3/aggregate/` relative to the repo root (read only, not copied).

### Sealed-period guard

The sealed final test starts at close stamp 2025-07-01 00:00 UTC (epoch 1751328000).
- Pages whose request window starts at or after that time (`page_064` … `page_081`, 18 files) were **never opened**.
- `page_063` covers 2025-06-04 → 2025-07-04 02:00, so it straddles the cutoff. Its bytes had to be read to hash and parse it. Its 75 rows at or after the cutoff were dropped while parsing, before entering the bar map, and were never used.
- The code asserts that the loaded bar map ends before the cutoff (it ends at 2025-06-30 23:00), and that every split ends at or before the cutoff.

### Inputs and their SHA-256

65 files were read from `/…/.worktrees/quant/data/raw/a3/aggregate/` (CoinGecko `/coins/solana/ohlc/range`, hourly, USD). For every page, my SHA-256 of the file bytes equals the `sha256` recorded in `calls.jsonl`. Parsed: 45,733 unique close stamps from 2020-04-10 05:00 to 2025-06-30 23:00, 189 duplicate rows at page joins (all identical, first wins), 0 conflicts, 0 off-grid stamps, 0 OHLC violations.

| File | SHA-256 |
|---|---|
| `calls.jsonl` | `b2cf2616d6b589d0edb7205f2d8b369609ea6763a00c5ca9dd4097bb91ba2989` |
| `page_000.json` | `3ef172409a54b5bbee5705762d87a8da7d5b34e38ce51fed6f1d68194280a6ab` |
| `page_001.json` | `1911526270c8fefd24a11c508b0369b5484b3c1f9a643f50455ed1c5b747af15` |
| `page_002.json` | `665bd8dc3b09ed6307e16a3d9fc0e146287aac0258aab27919d181739335eee3` |
| `page_003.json` | `06f0f5a9c13251f941b3d108ae206157c4ee8a6a6f9985bf11b4bd5448601159` |
| `page_004.json` | `15374ac8678899481a285a671e6e8e525c8a5a582209f0ce2d9c86d275304186` |
| `page_005.json` | `e18d34b1589d39de335bf2dbc397c29875cb9c09b60f04d63f90ba6c64a4e749` |
| `page_006.json` | `cd74a8baa2251ac1598975e786e712583f10f24dad5e229d14fd1776d6a19875` |
| `page_007.json` | `447940c9b419e70b1da0053d933b239df095fa63645827ec885af2283f393d4d` |
| `page_008.json` | `389ebeed6b6b6fc01eb706f5b29a75b569ad89df2ee0aa3f6487ae3ed2070244` |
| `page_009.json` | `6bd391c05214e65e1604eabd310a0a55bc9a0965db96a89a319f4c10c46a3031` |
| `page_010.json` | `142a73c1873a310cd544ffe9e657b23833f9115fa4a4d2aa8bb777fb3fcf9cdc` |
| `page_011.json` | `924e813bf18d2e1adaeb7e9f1525d3cc6cce02476313c9fc1ad365e1da8648c9` |
| `page_012.json` | `22e149de4f7c7c8e5f4a38e834876099f17b9fb54144c91737038149db3c6b85` |
| `page_013.json` | `a933de745d84ace1f560fcd700303d1603e5a4821d5bef7562e845316b5744ce` |
| `page_014.json` | `104590b56514667de7628bca2ab1e40af17e9a1bf37318ffcde5b9d5aa4955c0` |
| `page_015.json` | `fd08c172026d2622e7988499edcdecbac755f18e016602d2eea407b7180a6fa0` |
| `page_016.json` | `475fc76859e52405f58dba65eea821b4faf62cd6fe441079ff80275674bcde4a` |
| `page_017.json` | `e281ce1a10ccb00aaba92b9a941c9df56b0405bd33ee3a9cc031b7259f55a51e` |
| `page_018.json` | `5913c82b24fceab8e735b43181587191685080efefedad724d91c7660a840297` |
| `page_019.json` | `8bfdf010fc2b298b50ee63a35b6db9fea2083dc0de3941cae18e281bf6f1b9dc` |
| `page_020.json` | `0e2b733e4dd008e58e78b3c5f552d0dd6e2522f8fb17790797b2c266476a8acc` |
| `page_021.json` | `f307902b98015fe7c17458f2a6db5023259f9ba2da07bfb55b987919a4a2251d` |
| `page_022.json` | `9a1baadb9c8b0f76826e4725192e8c79339f1e28ebd4c2e2ffe3857ae7c2e2aa` |
| `page_023.json` | `d1a87116b8cc67ba77074155962a7dd748e9e9bb6b97ce3d3fb245da7f8c14a9` |
| `page_024.json` | `63e0c6553fd4bd20afc419419c58bb6c0e7e90dfe400d707aa7b0942d3d8c72b` |
| `page_025.json` | `f2836dc6c1541cb337986edf89eeb1956d89c2c93a6b9f29190d1677f76ce7ea` |
| `page_026.json` | `bf17f3222dfc92b1239915582f2b1f4c24eaa4f6fd92c35909505e7f225f0a77` |
| `page_027.json` | `c3a0484289fbd85dc3426c32378eea278df6cf4400ac6d74c9f4dbe54d52e560` |
| `page_028.json` | `5d5cba78c877acb42b068d33259305d207306fa156701bcdb080fad92806a585` |
| `page_029.json` | `92e86c4bfdd67ea56b3a2559031a6b4a68310c288329c3d6cb94513543e10c1b` |
| `page_030.json` | `0990445a771aeb884d8ea82496423acf2029d703434863ed94e5d6d8e2db043a` |
| `page_031.json` | `ba2faba575bf8c2bcbc8d2935187d7f851a136c661e6621323ade607942a4a12` |
| `page_032.json` | `f309c293385b6e27d6d91e24ecfe731d6d120bcb39a8319ac0b4ab4fe8f6077a` |
| `page_033.json` | `33c62971c4501e2c16f3aa6682687f03fe16407d62bc61c29a4439a534352052` |
| `page_034.json` | `976fe1038ce673ec66f30e822d4c18622901b1db88a52e1f7e1220cdbaeac9b5` |
| `page_035.json` | `0faae5b17ed6b18ccf6902fcea4dbc68339cbd5bbdc17e17d0e3ff9305bee35d` |
| `page_036.json` | `e75452334de91e01c0bcc46c666d5959b10cd539f945ae439b1e99d1b041a555` |
| `page_037.json` | `85a21c44cdf362e499cd7506f4c765c3feebf0ea31ba16833265917155d4e6da` |
| `page_038.json` | `24bfa5f6a2a9e0b0fcb0e2ae1e1fd09133fe26d3f2102d0174f2141d6eac9aca` |
| `page_039.json` | `19ede05bbca627d1e5128f72f62dc79fc62c8e1b3cd4a4d502837127ed2d37e1` |
| `page_040.json` | `fe85b444f781f925dc3fc1312f1ef6ff439521c7d3eed6eabe90e64b49b41eb5` |
| `page_041.json` | `f0f64bdc96a3bb8669119b6dac60a03dc48c46c4c29f0f80a7db19a53f583168` |
| `page_042.json` | `fa06a123d1771661db21787082bb4a38e5cb479ecb17c9b40440c4bda3b44956` |
| `page_043.json` | `bcdb737dd0b2679e39ceeb812d4da877b4e9417737086437e9f756c6474e8925` |
| `page_044.json` | `38fe937edea056c39821bbe382c8b38a1d8f20285fd59f220335a5fe1219abea` |
| `page_045.json` | `ae156cae0226626e897b5c92da078ba9831e9361078ac89668a0aade440109b2` |
| `page_046.json` | `0325dbec8c7981d7b278d5cb22f97d727f13f488075219567965458dd9ef4e30` |
| `page_047.json` | `ee564c25bb325cf942cfeee6220c8a661c1a8dbd4a5862139fe9dc860091613e` |
| `page_048.json` | `46859269e686013494d07f163fb31f80519a493339e8c899271579a02175f44d` |
| `page_049.json` | `3372a3b2bae51a026f520d6fd58392505eac218413fb6cf08e3a8df0ba615855` |
| `page_050.json` | `b1225ebd3256516b68bfd804d9b8beed9140c8eecea9e0ba23a0b0ce9e33c3d4` |
| `page_051.json` | `d5a7e7ee853333511c048aee55e36b5d8f8f0cf5a605ad9049501b18b621205c` |
| `page_052.json` | `3e79544f4a40e62f820320f1b944ac61805f9be04f46c34e196ae5d6c900a0dd` |
| `page_053.json` | `ed4bb1a37e5fc88a651c0bd07c06fb295bd7816ec894563d15f4839fae1a5b0b` |
| `page_054.json` | `cd23ede6ba7cec484585b6c6f8213ff2e2df2e80ce9c269fb03800e82f620491` |
| `page_055.json` | `4a8ad51025eca86a5397893c3dbaed15a895f2b47132eb44a74e029b8b9f46c6` |
| `page_056.json` | `d939bd8c2b07871faf736ea049d8dd7edb7e6c053259e9fc473916ace2bd5129` |
| `page_057.json` | `08009526294ec6c3cedf17149abef1ff039b9369c9c943a7d6195365a25da962` |
| `page_058.json` | `cf8e3773e350bacdf11c83943a4a53731a592893001d9ec6d5ff82d7627de287` |
| `page_059.json` | `3a6802240d2d7c4372a9d55b03a981ad468e9d96610be71bc44f567f201c01f2` |
| `page_060.json` | `cbe0239ad417ccac1050b73c6cfbea7cef7b693e362ae8f54ef4ac7f82113637` |
| `page_061.json` | `70fc5d04ae8a44c910f6c3f9e8a85dc3038f55c97e34f8388bbe351ea29c6a14` |
| `page_062.json` | `0bf628dde18bc049730aa678be859ea118257b0b219bd031b22d4b3e3c28da99` |
| `page_063.json` | `040d2b34cd06753f2e99c7c1d92a24396e350bd35a2026915253246c4ad32d18` |

### Readings of the protocol used

| Item | Reading used (source) |
|---|---|
| Bar | Row timestamp = close stamp `c`, interval `[c−1h, c)`. Invalid = missing, non-positive, OHLC-inconsistent, or flat `o=h=l=c` (protocol, audit). |
| Splits | Close stamps, start inclusive, end exclusive: E1 2020-04-10 05:00 → 2021-07-01, E2 → 2022-07-01, E3 → 2024-01-01, validation → 2025-07-01. Each split uses only its own bars (warm-up included). |
| Decision window | Index `i` from `a` to `N−26`, `a = W` in E1 and `max(W, 25)` afterwards. Current bar and the W prior bars must be contiguous and valid inside the split. |
| Signals | `B_W`: `C[t] > max(H[t−W..t−1])`. `R_W`: `C[t−W] < M[t]` and `C[t−1] ≤ M[t] < C[t]`, with `M[t]` the mean of `C[t−W..t−1]`. |
| Entry | Open of the bar stamped `c+2h`; buy = open × (1 + s + l). If that bar is missing or flat, the order is cancelled and still reserves `c..c+25h`. |
| Levels | Stop = buy × (1 − sl), target = buy × (1 + tp), from the cost-adjusted fill. |
| Exit, per held bar `c+2h … c+25h` | Open ≤ stop: exit at open. Open ≥ target: exit at target. Else if low ≤ stop and high ≥ target: stop (primary) or target (sensitivity). Else single barrier at its level. No exit: timeout at the close of `c+25h`. |
| Gap | Missing or flat bar while open: exit at the first later valid open, reference = min(open, stop), even past `c+25h`. Recovery beyond the split end: unresolved. |
| Spacing | One trade at a time per rule; next decision admitted at `max(c+26h, time flat)`. |
| Costs | Base: fee 10 bp per side, half-spread 5 bp, slippage 10 bp per side (50 bp round trip). Net = sell × (1 − f) / (buy × (1 + f)) − 1, sell = ref × (1 − s − l). 2× and 3× scale all three. |
| Selection | Rank by the median over E1–E3 of the mean base-cost stop-first net return per closed trade, highest first, each epoch ≥ 25 closed trades; ties by ASCII ID. |
| Closed trade | TP, SL, timeout or gap exit. Cancelled and unresolved are excluded from means. |

**Data-handling check.** My uninterrupted-opportunity counts reproduce the protocol's capacity table exactly for every split and lookback: W=24 gives 331 / 328 / 500 / 503, W=72 gives 300 / 321 / 494 / 502, and W=168 gives 262 / 305 / 482 / 498. Splits: E1 10,723 grid hours with 2 missing and 129 flat; E2 8,760 hours with 39 missing; E3 13,176 hours with 13 missing; validation 13,128 hours with none missing.

### Train (base cost, stop-first)

Closed trades and mean net return per closed trade, in bp.

| Rule | E1 n | E1 mean | E2 n | E2 mean | E3 n | E3 mean | Median of epoch means | Qualifies |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| B24-1 | 157 | -46.72 | 141 | -56.15 | 220 | -47.17 | -47.17 | yes |
| B24-2 | 157 | -58.55 | 141 | -49.92 | 220 | -35.46 | -49.92 | yes |
| B72-1 | 80 | -34.86 | 78 | -58.36 | 108 | -28.89 | -34.86 | yes |
| **B72-2** | 80 | -24.06 | 78 | -15.33 | 108 | -24.04 | -24.04 | yes |
| R72-1 | 73 | -55.40 | 52 | -68.56 | 84 | -54.63 | -55.40 | yes |
| R72-2 | 73 | -64.12 | 52 | -109.69 | 84 | -61.19 | -64.12 | yes |
| R168-1 | 41 | -50.20 | 25 | -54.88 | 41 | -74.49 | -54.88 | yes |
| R168-2 | 41 | -64.99 | 25 | -44.14 | 41 | -49.27 | -49.27 | yes |

Non-closed attempts in train: B24-1/B24-2 E1 one cancelled entry (2020-12-05 20:00, entry bar flat); R168-1/R168-2 E2 one cancelled (2022-05-20 02:00, entry bar missing). R168-1 and R168-2 qualify in E2 with exactly 25 closed trades, the minimum. Gap exits: B24-1 E1 1, B24-2 E1 1, B24-2 E2 1, B72-2 E3 1.

**Selected rule: B72-2** (breakout above the prior 72h high, stop 2.0% / target 3.0%), median of epoch means **−24.04 bp**. Runner-up B72-1 at −34.86 bp. All eight rules have negative net expectancy in every train epoch.

### Validation of B72-2 (2024-01-01 → 2025-07-01)

| Measure | Value |
|---|---:|
| Accepted decisions | 130 |
| **Closed trades** | **130** |
| Cancelled / unresolved / gap | 0 / 0 / 0 |
| **Mean net return per trade** | **−41.686 bp** (−41.68597311548832) |
| Median net return | −234.25 bp (the stop-loss return) |
| Profit factor | 0.688 |
| **Outcome mix** | **TP 42** (5 at the open), **SL 71** (4 at the open), **timeout 17** |
| Bars where both barriers were reachable | 0, so the target-first result is identical |
| 2× cost | −90.24 bp (TP 40 / SL 76 / timeout 14) |
| 3× cost | −155.68 bp (TP 33 / SL 85 / timeout 12) |

Controls on validation (secondary; the task asks only for the rule's trades):
- Trend-only (close above the prior 168h mean, same 2%/3% exits): 303 closed trades, −40.47 bp.
- Random matched entry: −30.07 bp mean of 999 schedule means over 502 uninterrupted slots. This uses my own sampling algorithm with `mulberry32(341201)`; the protocol does not fix the algorithm, so it is not expected to match another implementation bit for bit.
- Buy-and-hold: +73.54% (entry at the open of the 2024-01-08 02:00 bar, exit at the 2025-06-30 23:00 close).

**Validation verdict: fail.** The rule passes ≥80 trades and zero unresolved. It fails on strictly positive net expectancy (−41.69 bp) and on beating trend-only (−40.47 bp) and random matched entry (−30.07 bp). Under the protocol the selection stops here and the sealed test is not needed for this rule. The expected app state for SOL is **"No edge"**.

The per-trade validation list (decision close, outcome, held bars, net bp; no prices) is in `qa/reference/results/sol_validation_trades.jsonl`.

### Blind sensitivity (alternative readings, computed before the comparison)

| Variant | Winner | Winner median (bp) | Validation n | Validation mean (bp) | Mix TP/SL/TO |
|---|---|---:|---:|---:|---|
| Protocol (primary) | B72-2 | -24.04 | 130 | -41.69 | 42/71/17 |
| Target-first in train and validation | B72-2 | -24.04 | 130 | -41.69 | 42/71/17 |
| Entry at open of the c+1h bar (no publication lag) | B72-2 | -16.64 | 130 | -36.01 | 45/71/14 |
| Cancelled entry does not reserve | B72-2 | -24.04 | 130 | -41.69 | 42/71/17 |
| Flat bars treated as valid | B72-2 | -24.04 | 130 | -41.69 | 42/71/17 |
| E1 also embargoed (a = max(W,25)) | B72-2 | -24.04 | 130 | -41.69 | 42/71/17 |
| Full 10 bp spread each side (60 bp round trip) | B72-2 | -28.66 | 130 | -52.33 | 41/73/16 |

The winner and the validation trade count do not depend on any of these readings. The validation mean moves by up to about 11 bp: entering one bar earlier gives −36.01, and charging a full 10 bp spread on each side gives −52.33.

## Part 2. Comparison with Codex's evaluation

Written after Part 1 was committed (commit `8b819b5`, 2026-12-10 09:36 UTC). Only then did I open Codex's `docs/research/EVALUATION.md`, `research/lock/*.lock.json`, the ignored outputs under `.worktrees/quant/data/cache/a3/eval/<asset>/`, and, to explain the one difference, `research/src/inference.ts` and `research/src/simulation.ts`.

### SOL verdict: reproduced

| Question (addendum) | Codex | A6 (blind) | Result |
|---|---|---|---|
| Same winner? | B72-2 (lock `selectedRule`) | B72-2 | **Match** |
| Train ranking, all eight medians and all 24 epoch counts | Table in EVALUATION.md | Part 1 table | **Match** at the 0.01 bp shown, every row |
| Validation closed trades | 130 | 130 | **Match** |
| Validation mean net per trade | −41.69 bp; full precision −0.004168597311548982 | −41.686 bp; −0.004168597311548832 | **Match**. Difference 1.5e-15 in return (1.5e-11 bp), far inside 0.5 bp |
| Outcome mix TP / SL / timeout | 42 / 71 / 17 | 42 / 71 / 17 | **Match** |
| Validation gate | FAIL (`validationPassed: false`) | FAIL | **Match** |
| 2× / 3× / target-first | −90.24 / −155.68 / −41.69 | −90.24 / −155.68 / −41.69 | **Match** |
| Trend-only control | −40.47 bp, n 303 | −40.47 bp, n 303 | **Match** |
| Buy-and-hold | +73.54% | +73.54% | **Match** |
| Matched-random control | −28.42 bp | −30.07 bp | **Explained difference**, see below |

**Trade by trade.** `python3 -B qa/reference/compare_codex.py --asset sol` (exit 0) replays my simulator against Codex's event logs.
- Train: all 96 rule × fold × scenario cells (base, 2×, 3×, target-first) contain the same 8,800 closed non-overlapping trades. Decision times and exit reasons are identical, and the largest relative difference in net return is 6.5e-13.
- Validation: the same 130 candidate trades in all four scenarios and the same 303 trend-only trades, with the largest relative difference 1.7e-12.

The residual comes from Codex rounding prices to integer micro-USD for the engine (SOL prices carry at most 6 decimals, so the rounding is exact) and from a different order of floating-point operations.

**The one difference: the matched-random control.** The protocol leaves two choices open, and the implementations made them differently.
1. *Holding length of a trade that exits at a bar's open.* I counted the exit bar as held (`exit bar − entry bar + 1`), which gives 1,509 h of exposure. Codex uses `(exitTs − entryTs)/1h`, which leaves the exit bar out for open exits, giving 1,500 h. Nine validation trades exited at the open.
2. *Permutation algorithm.* I permuted holding lengths with a backward Fisher–Yates. Codex uses a forward partial Fisher–Yates, on the same `mulberry32(341201)` stream that draws the slots.

With Codex's two choices substituted into my own Python, the control gives −0.002841522103753, equal to Codex's −0.002841522103753005. This also shows my independent `mulberry32` is bit-identical to the engine's. The difference does not change the gate: the candidate (−41.69) is below the random control under either algorithm (−28.42 or −30.07).

Neither choice is a bug. Both are spec ambiguities. I recommend that the protocol pin both choices (holding hours = `(exitTs − entryTs)/1h`, minimum 1; forward partial Fisher–Yates for both draws), so that the control is reproducible from the text alone.

**Inputs and digests.** Every input matches the lock file:
- The lock's `receiptsSha256` for SOL (`b2cf2616…2989`) equals my SHA-256 of `calls.jsonl`. Every page hash I computed equals its receipt.
- The lock's four split digests equal the SHA-256 of Codex's `input-<split>.json` files.
- `trainReportSha256` and `validationReportSha256` equal the SHA-256 of `train.json` and `validation.json`, serialised with sorted keys, compact separators and a trailing LF. The raw file bytes hash differently, because the files are pretty-printed. That is expected, but worth knowing when re-verifying the lock.

I did not reproduce the bootstrap intervals in EVALUATION.md. They are not needed for the addendum's questions, and with a failed gate they decide nothing.

### BTC and ETH (not blind)

I ran these after reading EVALUATION.md, so they are an independent-implementation check, not a blind one. The same code reads `bitcoin/aggregate/` and `ethereum/aggregate/` (91 files each; per-file SHA-256 in `qa/reference/results/{bitcoin,ethereum}_reproduction.json` under `provenance.files_read_sha256`). The `calls.jsonl` SHA-256 values, `529bfffc…dd92` (BTC) and `9044c11e…901e` (ETH), equal the locks' `receiptsSha256`. Bars before 2020-04-10 05:00 are loaded but fall outside every split, and no bar at or after 2025-07-01 00:00 is loaded.

| Asset | Winner | Validation n | Mean (bp) | TP / SL / TO | Trend-only (bp; n) | Random, mine / Codex (bp) | Trade-by-trade |
|---|---|---:|---:|---|---|---|---|
| BTC | B72-1 (match) | 130 (match) | −44.56 (match) | 41 / 77 / 12 (match) | −45.90; 324 (match) | −43.50 / −43.53 | 9,792 train + 130 validation trades identical, max rel diff 4.9e-11 |
| ETH | B72-2 (match) | 134 (match) | −48.51 (match) | 33 / 57 / 44 (match) | −42.03; 317 (match) | −39.17 / −39.61 | 9,712 train + 134 validation trades identical, max rel diff 2.8e-11 |

The train ranking and per-epoch counts match EVALUATION.md for every rule on both assets, as do 2×, 3×, target-first and buy-and-hold. With Codex's two choices, my random control reproduces theirs exactly for BTC and ETH too. The slightly larger relative differences (about 5e-11) are consistent with Codex rounding BTC/ETH prices to micro-USD for the engine. **All three gates FAIL in both implementations**, so no asset is authorized for the sealed final test.

### Files read for this comparison (SHA-256)

| File (under `.worktrees/quant/`) | SHA-256 |
|---|---|
| `docs/research/EVALUATION.md` | `9a34e5e59e766721cba5b728883470d1807ed7f538f9cc3e576753e9e3166940` |
| `research/lock/btc.lock.json` | `0cc882d57c0ded7933dc7e3fefe9b30955f79d760b8d10132f328134acc03ada` |
| `research/lock/eth.lock.json` | `e4e90628b227d20f2e34e9cde42c52202a69bd0845026a8473906b42939e9d38` |
| `research/lock/sol.lock.json` | `c5838b1ceb475f4d8b4fed904d095a0e8fa3de168625f02cb444661881ed98e0` |
| `data/cache/a3/eval/btc/validation.json` | `022ecabd1c723b05f70ce43895c220e2c6b33ce19c9b570ac7704a84b55644c4` |
| `data/cache/a3/eval/eth/validation.json` | `63a88f910d0ae7ac53395c3036760a81a0fcea5bcffc6c86cd87e8d4c78d6b38` |
| `data/cache/a3/eval/sol/validation.json` | `6e7036fe395547b0f51eb025c1bb309e5b16f34fc83f9679554f438b454c4562` |
| `data/cache/a3/eval/btc/validation-events.json` | `7060b84a3f52f6abc8d43ac7414b72f64d5c0c987c1c0a840ec84e2751d8235e` |
| `data/cache/a3/eval/eth/validation-events.json` | `6955f0db733544c274f58a73c79702e4761176b51e5dd470a2c5940034bce03f` |
| `data/cache/a3/eval/sol/validation-events.json` | `a61353f740ab02ffe635c1ec37ad86b74f96958b221ea74e21ff1eddb7e56cd5` |
| `data/cache/a3/eval/btc/train-events.json` | `195ab536394ab8c0cc21eceea9916337791b7a09f0deab63461713b347c61e8d` |
| `data/cache/a3/eval/eth/train-events.json` | `8b93532b8ee95a033a97da8b81f41a4d345bf05807c95f744aef93dcbb2620e4` |
| `data/cache/a3/eval/sol/train-events.json` | `ce540e3b073fd1020d9c8f058beaffdfde0ce4ab28c82460a1cca7a0b7403541` |
| `research/src/inference.ts` | `cb345b658305d5ef61ecf7048aa46488a7c815b2ae293eab6fe278ac544bde18` |
| `research/src/simulation.ts` | `1ea236da2b001d1d7bc98d44dfd4c60fbc9711c478b9b84dde0b70f4198b3a64` |

## Part 3. Engine fixture comparison

`qa/reference/engine_ref.py` is an independent Python 3.9 standard-library reference of the engine, written from `packages/engine/README.md` and ADR 0002. It covers:
- indicators;
- float bar execution: entry delay, open first, stop-first and target-first, gap exits, timeout, manual close, unresolved and no-fill;
- the cost model;
- the integer micro-USD / nano-SOL ledger and paper reducer: rounding, sizing, collateral adjustment and equity;
- reservations and outcome statistics;
- `mulberry32`, moving-block and circular aligned bootstraps, and linear-interpolation quantiles.

I did not open the TypeScript source until the reference and `compare.py` existed and had been run. After that I read `scripts/fixtures.mjs` (to drive the engine), and `types.ts` and `simulator.ts` (to settle the disputes below).

### Fixture comparison

`python3 -B qa/reference/compare.py` (exit 0) runs every input in `fixtures/engine/*.json`. Integers must match exactly (every ledger value must also be an integer in the reference). Floats must match to 1e-12 relative.

| Fixture file | Case | Result | Resolution |
|---|---|---|---|
| execution.json | delayed entry and both-side friction | match | none needed |
| execution.json | short target and both-side friction | match | none needed |
| execution.json | open gaps below the stop | match | none needed |
| execution.json | open gaps above the target | match | none needed |
| execution.json | intrabar tie, default | match | none needed |
| execution.json | intrabar tie, sensitivity | match | none needed |
| execution.json | timeout after two execution intervals | match | none needed |
| execution.json | manual close before intrabar excursions | match | none needed |
| execution.json | scheduled entry missing | match | none needed |
| execution.json | flat entry | match | none needed |
| execution.json | invalid bar forces recovery below stop | match | none needed |
| execution.json | missing bar forces short recovery at stop | match | none needed |
| execution.json | open at snapshot end | match | none needed |
| execution.json | unresolved gap at snapshot end | match | none needed |
| execution.json | snapshot ends before scheduled entry | match | none needed |
| indicators.json | sma, ema, rsi, trueRange, atr, highestHigh, lowestLow, realizedVolatility, percentRankClose, percentRankVolume (10 outputs) | match (all 10) | none needed |
| ledger.json | manual and duplicate | match | none needed |
| ledger.json | gap beyond short collateral | match | none needed |
| ledger.json | cancel and release | match | none needed |
| statistics.json | picked (packReservations) | match | none needed |
| statistics.json | summary (summarizeOutcomes) | match | none needed |
| statistics.json | randomWords (mulberry32, seed 1) | match | none needed |
| statistics.json | quantile | match | none needed |
| statistics.json | circular (block 2) | match | none needed |
| statistics.json | sparse (circular, block 1) | match | none needed |
| statistics.json | moving (moving block) | match | none needed |

**35 cases, 0 mismatching values.** No fixture dispute needed the TypeScript source.

**The comparator is not vacuous.** `python3 -B qa/reference/mutation_check.py` (exit 0) injects seven deliberate defects into the reference: target-first default, no entry delay, sell fill rounding up, nearest-rank quantile, a perturbed mulberry32 word, an exclusive reservation boundary, and a perturbed EMA. Each produces at least one fixture mismatch.

### Randomized differential test against the real engine (beyond the fixtures)

The fixtures have only 35 cases, so I also ran the real engine on generated inputs. `qa/reference/differential.py` copies `packages/engine/src/*.ts` to a temporary directory and rewrites only the relative import extensions (`.js` → `.ts`); the engine is not edited. It then runs the copy unmodified on Node 26 through `qa/reference/engine_driver.mts`. The 9 kinds are: replay, paper reducer, outcome summary, circular bootstrap, moving bootstrap, quantile, reservations, mulberry32 words and indicators. Bars are random with missing, invalid and flat rows, and both directions, both barrier forms, all tie rules, entry delays 0/1/2, manual closes and duplicate bars are covered. Floats compare at 1e-12 relative, with an absolute floor of 1e-15 so that values that should be exactly 0 can differ by summation order (about 1e-19).

| Seed | Cases (9 kinds × 2,000) | Mismatches | Inputs both reject |
|---:|---:|---:|---:|
| 7 | 18,000 | 0 | 110 |
| 11 | 18,000 | 0 | 118 |
| 2026 | 18,000 | 0 | 120 |

Branch coverage for seed 7:
- Replay: every exit reason (TP, SL, timeout, manual, gap including short gaps), every no-fill reason except `SIZE_TOO_SMALL` (replay has no sizing), and unresolved both with and without a pending gap.
- Paper: every status, 658 entry-bar open+close event pairs, and duplicate bars.
- Not reached by random inputs: `SIZE_TOO_SMALL` and a positive collateral adjustment. The `gap beyond short collateral` fixture covers the adjustment.

The tested engine source is byte-identical to `.worktrees/quant/packages/engine/src` (the copy the evaluation ran on, revision `05151cc`).

### Disputes found in the differential run and their resolution

| # | Difference | Which side was "wrong" | Resolution after reading the source |
|---|---|---|---|
| 1 | A fill that no longer brackets its levels: the engine returns reason `BARRIERS_AT_FILL`; zero affordable size is `SIZE_TOO_SMALL`. I had invented `INVALID_LEVELS`. | Neither. | **Spec ambiguity**: the README says such orders "cannot open the order" but does not name the codes (`types.ts` does). Reference now uses the engine's codes. |
| 2 | Absolute levels that do not bracket the decision close: the engine **throws**; my reference returned a no-fill. A replay `manualCloseTs` at or before the scheduled entry open: the engine throws; my reference accepted it. | Neither. | **Spec ambiguity** (README: levels "must bracket the decision close", which does not say throw or no-fill; manual-close validation unstated). Reference now raises in both cases. |
| 3 | Paper manual close requested at a timestamp before the last processed close: the engine throws. | Reference API gap (my first version took no timestamp). | **Reference bug**, fixed. This matches the README ("first request at/after its last processed close"). |
| 4 | The engine rejects non-integer bar prices in replay and indicators, and a mark of 0 in `equityMicroUsd`. | Test generator. | **Not a bug.** The README states integer micro-USD prices, and the mark is caller-supplied. **Integration note:** a caller that marks with an invalid bar's placeholder close (0) will throw, so the app should mark at the last usable close. |

**Engine bugs found: none.**

### Limitations

- Floating-point agreement is at the 1e-12 relative level, not bit identity, as the README recommends. The SOL trade comparison agrees to about 5e-13.
- The reference validates inputs less strictly than the engine (types, safe integers, cost ranges). The disputes above show only the validations I had to align.
- The paired-difference bootstrap helper (README: "only difference replicates with two finite estimates at the same draw index") and `profitFactorBasis: 'NET_PNL'` / `allocationFraction` are not exercised by the fixtures or by my differential run.
- I did not run `npm test` or `node scripts/fixtures.mjs --check`: there is no `node_modules` or `dist` in this worktree, and installing is outside my packet. The differential run executes the same source directly.

### Engine and fixture files compared (SHA-256)

| File | SHA-256 |
|---|---|
| `packages/engine/README.md` | `672b8e7c0dbe3afddfe2cb888e24caf4c5195caa792680059cf4a465d86574d5` |
| `packages/engine/src/execution.ts` | `d624f3b4ab2757d242208631eb5533be4ee7265d4653c8490f6c765ef0bbd9d7` |
| `packages/engine/src/index.ts` | `ab231ca9ec6c90b5d61ed02033cc23991a07a7cce817349e483d20e0c9c6d988` |
| `packages/engine/src/indicators.ts` | `c2bc1bd3998ad96b5fb222d63e33cc0cdd2a9943a485570139801b0035b8ac89` |
| `packages/engine/src/ledger.ts` | `66eade804bc62093d42263af9cca0ec086cd2856aef370c72d1f66eca066960c` |
| `packages/engine/src/orders.ts` | `da5ee0115a2c7483e50e4b519105c62063d243127fd40afd3dfb2b38d7fd1be4` |
| `packages/engine/src/simulator.ts` | `122fb9e75765d772483bf84ad82ab7fed581e2a76489cff07cbaf44f0a223444` |
| `packages/engine/src/statistics.ts` | `a11874ede55bd75d1c1aa1b6ff1c8569f3e80b567093d5df66cdc6a554414a7b` |
| `packages/engine/src/types.ts` | `5b166124a317e1ef768eb7aff16b1db940eb0f2ff4dc6a2e72a83f8ae81af524` |
| `packages/engine/src/validation.ts` | `79f677983a5b464b6d211c5641ee0c2d8b2d67b82d75feb16969258aa4386607` |
| `fixtures/engine/execution.json` | `b5f4c67724cd02938482f93fed36c879cdd10d82df6be788718fee10b0d9472c` |
| `fixtures/engine/indicators.json` | `43865173ce5c22bd65c0cccedca4fdf77efb0af3b1f8236edeef4945eb0d363a` |
| `fixtures/engine/ledger.json` | `b9774bc04040a6a5491a5aec7d3124e7586f9cadafb1c7e290381b4a594bf8fa` |
| `fixtures/engine/statistics.json` | `2b511c8dc57d995099a85f101a18d8129ac401c94cb044303eefc913af3a32cd` |
