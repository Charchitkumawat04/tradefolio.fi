# STATUS — single writer: A0

**Checkpoint:** 2026-12-10 11:20 UTC · **Gate:** 1 APPROVED. Product decisions: ADR 0002 (SOL/BTC/ETH, Bonferroni), ADR 0003 + §2a (live signals, event-driven only), ADR 0004 (in-app swap; **amended: hackathon build ships with swap OFF, "Coming soon"**), ADR 0005 (Lightweight Charts on CoinGecko data)
**Deadline:** 2026-12-15 23:59 UTC (2026-12-16 05:29 IST) · **Freeze:** 2026-12-15 11:59 UTC · **72h target:** 2026-12-13 06:48 UTC

## Critical path
| Milestone | Planned by (UTC) | Actual / forecast | State |
|---|---|---|---|
| API evidence (Gate 0) | 10 Dec 12:48 | 10 Dec 07:21 | DONE |
| Landing page | 10 Dec 12:48 | v2 07:55; accurate-copy rewrite (T-A7-04) merged `87869f3` | DONE v3 |
| Android template builds | 10 Dec 12:48 | release APK 07:47 | DONE |
| Wallet connect + sign proof | 10 Dec 16:48 | 07:50, emulator + Fake Wallet | DONE |
| Codex data audit + protocol | 10 Dec 16:48 | 07:50, `b195b93` | DONE |
| Gate 1 founder approval | 10 Dec 16:48 | 07:43 / ~08:10 | DONE |
| Backend foundation (T-A4-01) | 11 Dec 06:48 | 08:20, `564d63e` | DONE |
| Engine core (T-A3-02) | 11 Dec 06:48 | 08:21, `400eea7` | DONE |
| Mobile visual system + shell (T-A7-03) | 11 Dec 06:48 | 09:30, `b8074af` | DONE |
| Locked evaluation (T-A3-03) | 11 Dec 22:48 | `ddd94c7`: **all three validation gates FAILED** (SOL −41.69, BTC −44.56, ETH −48.51 bp/trade); sealed test unopened; reproduced blind by A6 (`97931df`) | DONE |
| Live signal job (T-A4-03) | 12 Dec 06:48 | `2f29dc8`, event-driven, no repeats | DONE |
| Setups/evidence/experiments/paper API (T-A4-02, A4-05..07) | 12 Dec 06:48 | `d753d7e`, `9218d93`, `108a831`; 179/179 tests; contract v0.5.1 `65bf344` | DONE |
| Backend security review | 12 Dec 12:48 | re-check 3 (T-A6-02d) FAIL for public deploy; fixes T-A4-08 RUNNING | IN PROGRESS |
| Swap (T-A5-03/05) | — | merged `7173455`, `84783bc`; kill switch OFF; on the Samsung shows "Coming soon" | PARKED (founder decision) |
| App wiring to backend (T-A5-02) | 12 Dec 12:48 | A5 RUNNING since ~11:08 | IN PROGRESS |
| Deploy (T-A0-05) | 12 Dec 12:48 | needs founder `wrangler login` + D1 creation; public repo needs founder approval | BLOCKED on backend PASS + founder |
| P0 release: APK, QA, demo | 13 Dec 06:48 | — | not started |
| Freeze / submission | 15 Dec 11:59 / 23:59 | — | margin intact |

## Test results (latest; full history in git log and handoffs)
| When (UTC) | What | Result |
|---|---|---|
| 06:53–07:34 | CoinGecko probes (A1 681, A0 5, Codex 597 calls) | zero 429s; independent audits agree |
| 09:33 | T-A3-03 A0 rerun | 14/14; verify exit 0; locked rerun refused |
| ~10:00 | A6 Python reference | 35/35 fixtures; 54,000 random cases, 0 mismatches |
| 11:15 | Backend tests (A0 rerun on main) | 179/179 |
| ~10:50 | Mobile tests / tsc / lint (A0 rerun, T-A5-05) | 228/228, 0, 0 |
| ~10:55 | Samsung: swap balance gate; quotes fail closed; kill switch | correct message; fail closed (cause unverified on device); "Coming soon" shown — `docs/evidence/device/` |
| every commit | Secret scan `git grep -nE "CG-[A-Za-z0-9]{16,}"` | empty |

## Not verified / open
- Backend: B01, R01, N01/T3-02, N02/T3-01, T3-03, T3-04 open (T-A4-08). Deploy checklist: production CORS, HSTS/ingress, empty production D1 + migrations 0001–0005, CoinGecko budget, real D1 id in `wrangler.toml`.
- Swap Reject path never reached on device; ALT fix unverified on device (swap is off, so not needed for release).
- SIWS sign-in against the backend on device: needs founder approval/rejection in Phantom.
- APK size and release signing settings still to do.

## Sessions (cap: 3 active model sessions including A0)
| Pane | Agent | Now |
|---|---|---|
| orchestrator %142 | A0 (Cursor extension) | active |
| design %149 | A4 backend, sonnet-5-5 medium | T-A4-08 RUNNING |
| engineering %155 | A5 mobile, sonnet-5-5 high | T-A5-02 RUNNING |
| quant-qa %152 | Codex gpt-6.2-sol high | idle (next: T-A6-02e re-check) |
| monitor | dashboard, supervisor, previews | running, no model |

Active: A0 + A4 + A5 = 3 of 3.

## Orchestration (kept deliberately small)
- `scripts/supervise.sh`: every 20 s appends new pane output to `logs/<window>.log` (UTC-stamped, secrets redacted), classifies each worker (BUSY, WAITING-BG, IDLE, NEEDS-APPROVAL, LIMIT, STALLED, EXITED), and writes `logs/events.log`.
- `ALERT` lines in `logs/events.log` wake A0, who reviews the handoff and dispatches the next unblocked task. A0 verifies before anything builds on a result.
- Full model transcripts persist in each CLI's own session store (`claude --resume`, `codex resume`).
- Git: A0 commits at every state change; workers commit on their own branches; Codex writes files and A0 commits them.

## Dispatch queue
- After T-A4-08: Codex T-A6-02e backend re-check (target PASS / PASS WITH FIXES, deploy config separate) → founder deploy steps (T-A0-05).
- After T-A5-02: A0 verify + merge, release APK, Samsung check (foreground check first; founder handles Phantom).
- Then release: APK + checksum, README, screenshots, 3-min demo plan.

## Resume commands
```sh
tmux attach -t tradefolio            # Ctrl-b w to pick a window, Ctrl-b d to detach
tmux select-window -t tradefolio:monitor
tail -f logs/events.log              # supervisor events
tail -f logs/quant-qa.log            # any worker's timestamped log
```
