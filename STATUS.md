# STATUS — single writer: A0

**Checkpoint:** 2026-12-11 02:00 UTC · **Gate:** 1 APPROVED. Product decisions: ADR 0002 (SOL/BTC/ETH, Bonferroni), ADR 0003 + §2a (live signals, event-driven only), ADR 0004 (in-app swap; **amended: hackathon build ships with swap OFF, "Coming soon"**), ADR 0005 (Lightweight Charts on CoinGecko data)
**Deadline:** 2026-12-15 23:59 UTC (2026-12-16 05:29 IST) · **Freeze:** 2026-12-15 11:59 UTC · **72h target:** 2026-12-13 06:48 UTC

## v0.2.0 (2026-12-15, IST)
- **Backend live:** Worker version `b0d5b9c7` (main `2ae48d5` backend), migrations 0001–0012, secrets `PAYMENT_RECIPIENT`, `SOLANA_RPC_URL`. Backend vitest 348/348, tsc 0.
- **App:** `agent/mobile` `ed154c6` merged to main; release-candidate APK `dist/tradefolio-fi-ed154c6-signed.apk` (49,007,567 bytes, sha256 `9a992dc0…88c2f9`, founder certificate, 0 key hits, payee pinned by digest). App vitest 1,331/1,331, tsc 0, lint 0. T-PD-19 onboarding in progress; a later build replaces this one.
- **Mainnet, founder's phone, Phantom:** kill switch to journey 2 with the 5 USDC restart fee (`3EPX6G3G…`), 12 USDC subscription (`3J6z2P26…`), both read back finalized from two RPC providers and recorded by the backend. Plan check blocks an over-limit trade; cancel and own-idea paper trade work.
- **Reviews:** QAS T-PD-05-recheck PASS (backend). QAS T-PD-14-recheck FAIL (three P1, paid restart), fixed in T-PD-17, **final recheck pending**. UXR T-PD-17-app 87/100 HOLD (one P1, fixed in T-PD-18, not re-scored).
- **Not public yet:** website still v0.1.3, GitHub latest release v0.1.3-hackathon. Founder's final yes required.
- **Open:** single RPC provider; version 1 transactions unsupported; plan, diary and daily limit per phone; Lighthouse accepted by program id, not decoded (QAS P2).

## Critical path
| Milestone | Planned by (UTC) | Actual / forecast | State |
|---|---|---|---|
| API evidence, landing, template, wallet proof, Gate 1 | 10 Dec 16:48 | 10 Dec 07:21–08:10 | DONE |
| Backend foundation, engine core, mobile shell | 11 Dec 06:48 | 10 Dec 08:20–09:30 | DONE |
| Locked evaluation (T-A3-03) | 11 Dec 22:48 | `ddd94c7`: **all three validation gates FAILED** (SOL −41.69, BTC −44.56, ETH −48.51 bp/trade); sealed test unopened; reproduced blind by A6 | DONE |
| Live signal job, setups/evidence/paper API | 12 Dec 06:48 | event-driven, no repeats; contract 0.5.3 | DONE |
| Backend security review | 12 Dec 12:48 | Codex re-check 5 (T-A6-02f) **PASS** for public hackathon deploy, merged `416561f` | DONE |
| Deploy (T-A0-05) | 12 Dec 12:48 | **LIVE** `https://tradefolio-api.tradefolio-backend.workers.dev` (Workers free plan, D1 APAC, migrations 0001–0006, 1,000 bars/market seeded, key as Worker secret, crons `5 * * * *` and `*/2 * * * *`); version `9cb19dd0` (T-A4-11) | DONE |
| App wiring + review fixes (T-A5-02, 06, 07, 08, 09, 10) | 12 Dec 12:48 | `agent/mobile` `305ee14`; A0 rerun tsc 0, 545/545, lint 0 | DONE, review pending |
| App security review | 12 Dec 12:48 | 04d PASS WITH FIXES → T-A5-11; 04e PASS WITH FIXES → A0 `36c6bdd`; **04f PASS** (`d2db0bf`) | DONE |
| Release APK | 13 Dec 06:48 | build `5a56520` (main `f0a2957`), founder release key, GitHub Release `v0.1.3-hackathon` = latest (`tradefolio-fi.apk`, sha256 `ad80a110…20dc8`), 0 key hits; v0.1.0–v0.1.2 kept | DONE |
| Landing on tradefolio.fi | — | Workers static assets + `worker.js` (read-only `/api/latest-signal`), DNS on Cloudflare; `f28b485` live: download CTA, real screenshots, live trigger line, no illustrative figures | DONE |
| UX pass (T-A5-12 → 17) | 13 Dec 06:48 | all done and A0-verified, merged `9dbb1ea`; signed APK `2e4956c` (sha256 `d110b457…cff2`) installed and device-checked; screenshots re-shot; released as v0.1.1-hackathon | DONE |
| README for judges | — | `README.md` on main (A4 draft, A0 fact-checked) | DONE (draft) |
| Production SIWS on the Samsung | — | 23:34 UTC signed in; restart kept; paper read; sign-out revoked server-side (evidence 18–21) | DONE |
| Swap | — | kill switch OFF, "Coming soon" | PARKED (founder decision) |
| P0 release: merge, APK + checksum, README, screenshots, demo plan | 13 Dec 06:48 | README with screenshots + install; `docs/submission/DEMO_PLAN.md`; 12 release screenshots | DONE (re-shot from `2e4956c`) |
| Public repo | — | github.com/Charchitkumawat04/tradefolio.fi, filtered history (raw API responses, serial, paths removed; scan counts all 0) | DONE |
| Demo video | 15 Dec 11:59 | clips recorded 11–13 Dec (demo1, demo1b, demo2b, demo2c); founder records voice-over and edits | CLIPS DONE |
| Freeze / submission | 15 Dec 11:59 / 23:59 | — | margin intact |

## Test results (latest)
| When (UTC) | What | Result |
|---|---|---|
| 06:53–07:34 | CoinGecko probes (A1 681, A0 5, Codex 597 calls) | zero 429s; independent audits agree |
| ~10:00 | A6 Python reference for the engine | 35/35 fixtures; 54,000 random cases, 0 mismatches |
| 23:0x | Backend tests (A0 rerun, T-A4-11) | 213/213; live: by-key 401 without auth |
| 00:0x | Mobile (A0 rerun at `36c6bdd`; Codex reran at `02afef6`) | tsc 0, 581/581, lint 0 |
| 22:30 | Production quote cron | `job_status` quote_refresh ok; SOL quote 200 |
| 23:34–23:35 | Samsung, production build `305ee14` (APK sha256 `533ab0d5e76c522a…`) | SIWS signed in (D1 session row), restart persisted, paper portfolio 200, sign-out `revoked_ts` set |
| every commit / APK | Secret scan `CG-[A-Za-z0-9]{16,}` | repo empty; APK bundle 0 hits |

## Not verified / open
- Check order: exercised on production 11 Dec 01:16 UTC (evidence 24–27, one order, no duplicate). "No order found yet" and "Stop tracking" are covered by unit tests only.
- T-A4-13: realised vol shows 0% (unit: per-hour fraction, contract note `591808b`) and 626/627 (two populations, both correct); app fixes are items 1–2 of T-A5-12.
- After the one combined Phantom sheet, the MWA protocol fallback still sends `sign_messages`; on the last run it completed in ~2 s without a second sheet. Earlier two-step builds stalled there. Watch on every device run.
- Decline on production: re-run 00:06–00:08 UTC, safe, no session created (evidence 22).
- HSTS / ingress not separately verified (workers.dev default TLS).
- APK release signing / size; public repo; README; demo plan.

## Sessions (cap: 3 active model sessions including A0)
| Pane | Agent | Now |
|---|---|---|
| orchestrator %142 | A0 (Cursor extension) | active |
| design %149 | A4 backend, sonnet-5-5 medium | idle |
| engineering %155 | A5 mobile, sonnet-5-5 high | idle (context ~5% to auto-compact) |
| quant-qa %152 | Codex gpt-6.2-sol high | T-A6-04d RUNNING |
| monitor | dashboard, supervisor, previews | running, no model |

Active: A0 + Codex = 2 of 3.

## Orchestration (kept deliberately small)
- `scripts/supervise.sh`: every 20 s appends new pane output to `logs/<window>.log` (UTC-stamped, secrets redacted), classifies each worker, and writes `logs/events.log`.
- `ALERT` lines in `logs/events.log` wake A0, who reviews the handoff and dispatches the next unblocked task. A0 verifies before anything builds on a result.
- Git: A0 commits at every state change; workers commit on their own branches; Codex writes files and A0 commits them.

## Dispatch queue
1. Release key DONE (founder-held `~/tradefolio-release.keystore`, props in `~/.gradle/gradle.properties`, chmod 600). Signed APK `dist/tradefolio-fi-c2f58f0-signed.apk` sha256 `559524db4173d0a6…` (cert SHA-256 `fbad4bb1…ad60ca`, CN founder), 0 key hits. Install on Samsung pending (USB dropped).
2. Device: Check order / Stop tracking needs a real signal (production: 0 signals since launch; not faked). SIWS decline on the one-sheet build DONE 00:08 (safe, no session; evidence 22).
3. **Public repo LIVE** https://github.com/Charchitkumawat04/tradefolio.fi (main only). Published from a filtered clone: 70 raw CoinGecko responses (`docs/research/evidence/*.json`) stripped from history; serial/home paths scrubbed; keys/email/full wallet 0. To publish updates: `sh dist/publish-filter.sh <empty-dir>` then push main from it (deterministic; fast-forward).
4. Submission screenshots and 3-minute demo plan.

## Resume commands
```sh
tmux attach -t tradefolio            # Ctrl-b w to pick a window, Ctrl-b d to detach
tail -f logs/events.log              # supervisor events
tail -f logs/quant-qa.log            # any worker's timestamped log
```
