# STATUS — single writer: A0

**Checkpoint:** 2026-12-10 09:35 UTC · **Gate:** 1 APPROVED (ADR 0001 07:43, ADR 0002 08:25, BTC/ETH 08:35); product direction live signals (ADR 0003) ~08:40, in-app swap (ADR 0004) ~08:45
**Deadline:** 2026-12-15 23:59 UTC (2026-12-16 05:29 IST) · **Freeze:** 2026-12-15 11:59 UTC · **72h target:** 2026-12-13 06:48 UTC

## Critical path
| Milestone | Planned by (UTC) | Actual / forecast | State |
|---|---|---|---|
| API evidence (Gate 0) | 10 Dec 12:48 | 10 Dec 07:21 | DONE |
| Landing page | 10 Dec 12:48 | v1 07:21; independent review + repair merged 07:55 (`258694c`) | DONE v2 |
| Android template builds | 10 Dec 12:48 | release APK 07:47 | DONE |
| Wallet connect + sign proof | 10 Dec 16:48 | 07:50, emulator + Fake Wallet, scripted | DONE |
| Codex data audit + protocol | 10 Dec 16:48 | 07:50, merged `b195b93` | DONE |
| Gate 1 founder approval | 10 Dec 16:48 | architecture 07:43; quant ~08:10 | DONE |
| Backend foundation (T-A4-01) | 11 Dec 06:48 | 08:20, merged `564d63e`, running at localhost:8787 | DONE |
| Engine core (T-A3-02) | 11 Dec 06:48 | 08:21, merged `400eea7` | DONE |
| Mobile visual system + 3-tab shell + signal UI (T-A7-03) | 11 Dec 06:48 | 09:30, merged `b8074af`, on the Samsung | DONE |
| Locked evaluation (T-A3-03), SOL/BTC/ETH | 11 Dec 22:48 | 09:30, merged `ddd94c7`: **all three validation gates FAILED; evaluation stops, sealed test unopened** | DONE; independently reproduced (T-A6-01) |
| Live signal job + feed (T-A4-03, ADR 0003) | 12 Dec 06:48 | engine + evidence grades on main | READY |
| Integration, wallet auth, notification, deploy | 12 Dec 12:48 | — | not started |
| P0 release: APK, QA, demo | 13 Dec 06:48 | — | not started |
| Freeze / submission | 15 Dec 11:59 / 23:59 | — | margin intact |

## Test results
| When (UTC) | What | Result |
|---|---|---|
| 06:53 | CoinGecko `/ping`, `/key` | 200, 200; 500 req/min, 500,000 credits |
| 06:57–07:21 | A1 probes, 681 calls | zero 429s; 4 expected 4xx (Enterprise-only endpoints) |
| 07:25 | A0 independent spot-check, 5 calls | consistent with A1 |
| 07:28–07:34 | Codex independent audit, 597 calls | all 200; matches A1 on every shared-cutoff count; 507/507 identical rows on repeat reads (AGG and POOL-1H) |
| 07:56 | `sample_capacity.py` rerun by A0 | exit 0; no signals or returns computed |
| 07:19–07:20 | Gradle `assembleRelease` attempts 1, 2 | FAILED exit 1 (network: GitHub asset IP unreachable) |
| 07:47 | Gradle `assembleRelease` attempt 3 | BUILD SUCCESSFUL in 26m 48s |
| 07:48–07:50 | APK on emulator + Fake Wallet: connect, sign message | both succeed, by script; decline path NOT yet tested |
| 07:55 | Landing v2 `npm ci` / `npm run build` (A0 rerun, design branch and main) | exit 0 / exit 0 |
| 07:55 | Landing v2 static checks (A0) | 1 `h1`, 0 forms, 24 "Illustrative", SOL-only, hosts: CoinGecko + Fontshare |
| 07:53 | Landing v2 overflow, console, contrast (reviewer-measured in Brave) | 0 px at 5 widths; 0 console errors; hero CTA 6.9–7.4:1 |
| 08:00 | Codex on ChatGPT login with base-URL override | OK in 8 s |
| 09:33 | T-A3-03 A0 rerun: harness tests, `verify.mjs`, lock guard | 14/14; exit 0; validation rerun refused (locked) |
| every commit | Secret scan `git grep -nE "CG-[A-Za-z0-9]{16,}"` | empty |

## Not verified / open
- Matched-random control has two protocol choices not pinned in text (A6 rec. 1); does not change any verdict. App integration: pass the last usable close as equity price (A6 rec. 3) → T-A5-02.
- Wallet: decline/rejection path, SIWS against the backend, physical device: not tested. Fake Wallet flags the template's default dApp identity; app identity must become tradefolio.fi.
- APK is 143 MB (four ABIs, debug keystore). Release build settings still to do.
- Subscription quota for both providers: UNKNOWN. D1 free-tier limits not yet read.
- Landing: tested in Brave/Chromium only.

## Sessions (cap: 3 active model sessions including A0)
| Window | Purpose | Now |
|---|---|---|
| `tradefolio:orchestrator` | Reserved for A0 (A0 runs in the Cursor extension, fable-5-2) | idle shell |
| `tradefolio:design` pane 0 | A7 builder, opus-5-5 | finished, idle, untouched |
| `tradefolio:design` pane 1 | reviewer | exited after T-A7-02 |
| `tradefolio:engineering` | A4 backend, sonnet-5-5 medium | T-A4-01 RUNNING |
| `tradefolio:quant-qa` pane 0 | a Codex TUI opened outside A0 (not started by A0) | idle, left alone |
| `tradefolio:quant-qa` pane 1 | A3 engine, Codex gpt-6.2-sol high, interactive | T-A3-02 RUNNING |
| `tradefolio:monitor` | dashboard, supervisor, landing preview :4320 | running, no model |

Active: A0 + A4 + A3 = 3 of 3.

## Orchestration (kept deliberately small)
- `scripts/supervise.sh`: every 20 s appends new pane output to `logs/<window>.log` (UTC-stamped, secrets redacted), classifies each worker (BUSY, WAITING-BG, IDLE, NEEDS-APPROVAL, LIMIT, STALLED, EXITED), and writes `logs/events.log`.
- `ALERT` lines in `logs/events.log` wake A0, who reviews the handoff and dispatches the next unblocked task from the queue below. Dispatch is not blind: A0 verifies before anything builds on a result. If the A0 session is closed, logging and the dashboard continue but dispatch stops.
- Full model transcripts also persist in each CLI's own session store (`claude --resume`, `codex resume`).
- Git: A0 commits at every state change; workers commit on their own branches; Codex writes files and A0 commits them.

## Dispatch queue (next unblocked task per slot; packets written)
- Codex (`quant-qa`): T-A3-04 BTC/ETH audit (running) → T-A3-03 locked evaluation train+validation, then A0 runs `final` → T-A6-02 backend security review → T-A6-03 swap security review.
- Claude slot 1 (`design`): T-A7-03 (running) → T-A7-04 landing copy.
- Claude slot 2, when one frees: T-A6-01 Python reference (Opus, `agent/qa`, worktree ready) and T-A4-03 live signal job (Sonnet) → T-A5-03 swap logic (Sonnet high, after T-A7-03).
- A0 merges, runs integration tests, does device checks on the Samsung (foreground check first).

## Resume commands
```sh
tmux attach -t tradefolio            # Ctrl-b w to pick a window, Ctrl-b d to detach
tmux select-window -t tradefolio:monitor
tail -f logs/events.log              # supervisor events
tail -f logs/quant-qa.log            # any worker's timestamped log
```
