# TASKS — single writer: A0

States: READY → RUNNING → REVIEW → DONE, or BLOCKED. A failed test stays REVIEW or BLOCKED. Packets live in `docs/tasks/`, handoffs in `docs/handoffs/`. Times UTC.

## Gate 0 (T0 2026-12-10 06:48 → target 12:48)

| ID | Pri | Task | Owner / model / effort | Worktree · branch | Depends | Status | Lease expiry | Attempts | Evidence / commit |
|---|---|---|---|---|---|---|---|---|---|
| T-A0-01 | P0 | Capability preflight, repo, ledger, registry, tmux | A0 / fable-5-2 | main | — | DONE | — | 1 | `docs/MODEL_REGISTRY.md`, `docs/HACKATHON.md` |
| T-A7-01 | P0 | Vaynex inspection + landing page v1 | A7 / opus-5-5 / high | `.worktrees/design` · `agent/design` | T-A0-01 | DONE 07:21 (26 min); A0 rebuild exit 0; merged `11493fd`. Visual review → T-A7-02 | — | 1 | `docs/handoffs/T-A7-01.md` |
| T-A1-01 | P0 | Authenticated API evidence | A1 / sonnet-5-5 / medium | `.worktrees/api` · `agent/api` | T-A0-01 | DONE 07:21 (26 min, 681 calls); A0 spot-check consistent; merged `a20eb54` | — | 1 | `docs/handoffs/T-A1-01.md`, `docs/research/API_MATRIX.md` |
| T-A0-02 | P0 | Android toolchain (JDK 17, SDK, emulator) | A0 | machine setup | — | DONE 07:19: doctor reports build ready; emulator `tradefolio-seeker` (Android 15) boots | — | 1 | `scripts/android-env.sh` on `agent/mobile` |
| T-A5-01 | P0 | Official template scaffold, build, Fake Wallet connect + sign proof | A0 acting as A5 | `.worktrees/mobile` · `agent/mobile` | T-A0-02 | DONE 07:50: release APK built (attempt 3, 26m48s), installed on emulator; Fake Wallet connect + sign proven by script; merged `1231a28` | — | 3 | `docs/handoffs/T-A5-01.md`, `docs/evidence/mobile-gate0/` |
| T-A3-01 | P0 | **Independent Codex audit of API evidence** + quant protocol proposal. Hard prerequisite for Gate 1: no strategy is finalized before this lands. | A3 / Codex gpt-6.2-sol / high | `.worktrees/quant` · `agent/quant` | T-A1-01 | DONE 07:50 (exit 0, 597 calls all 200); A0 reviewed (scripts send key only in header, no outcomes computed, capacity rerun exit 0); committed `ca495a9`, merged `b195b93` | — | 2 | `docs/research/DATA_AUDIT.md`, `docs/research/QUANT_PROTOCOL.md` |
| T-A7-02 | P0 | Independent visual review + repair of landing v1 (SOL-only mockups, typeface licence, tablet layout) | separate Claude reviewer / opus-5-5 / high | `.worktrees/design` · `agent/design` | T-A7-01 | DONE 07:53; A0 checks: npm ci 0, build 0, 1 h1, 0 forms, 24 Illustrative, SOL-only, no font files committed, secret scan clean; merged `258694c` | — | 1 | `docs/handoffs/T-A7-02.md`, `design/REVIEW-landing-v1.md` |
| T-A0-03 | P0 | Gate 1 recommendation (architecture + quant plan + one alternative) for founder approval; beep founder | A0 (fable-5-2) | main | T-A1-01 ✓, T-A3-01 | Architecture APPROVED 07:43 (ADR 0001). Quant methodology APPROVED ~08:25 (ADR 0002) | — | 1 | `docs/ADR/0002-data-and-quant.md` |
| T-A7-03 | P0 | Mobile visual system: landing tokens → HeroUI Native theme, Discover / Play / Profile shell screens | A7 / Claude only | `.worktrees/design` | T-A7-02, T-A5-01 build | READY when a Claude slot frees | — | 0 | — |

## Implementation (architecture approved 07:43 UTC)

| ID | Pri | Task | Owner / model / effort | Worktree · branch | Depends | Status |
|---|---|---|---|---|---|---|
| T-A0-04 | P0 | Contract v0.1 (`contracts/openapi.yaml`): health, markets, candles, auth, paper, challenges, signals FROZEN; setups, evidence, experiments PROVISIONAL | A0 | main | ADR 0001 | DONE 07:46 |
| T-A4-01 | P0 | Backend foundation: Worker, D1, ingest (SOL, BTC, ETH, Orca pool), markets, candles, quote, wallet auth, challenges | A4 / sonnet-5-5 / medium | `.worktrees/api` · `agent/api` | T-A0-04 | DONE 08:20 (1h45 of 3h); A0 rerun: typecheck 0, 65/65 tests, secret scan clean; merged `564d63e`. Running locally at localhost:8787 (monitor pane) |
| T-A3-02 | P0 | Engine core: indicators, simulator, integer ledger, statistics (no strategy rules) | A3 / Codex gpt-6.2-sol / high, interactive | `.worktrees/quant` · `agent/quant` | T-A3-01 done, T-A0-04 | DONE 08:21 (Codex, ~20 min); A0 rerun: npm ci 0, 56/56 tests, typecheck 0, fixture check 0, zero runtime deps; committed `05151cc`, merged `400eea7`. Contract gaps fixed in v0.3.1 (GAP exit, cancel_reason, half-spread) |
| T-A7-03 | P0 | Mobile visual system and three-tab shell screens | A7 / Claude opus-5-5 | `.worktrees/design` then `agent/mobile` | T-A7-02 ✓, APK build proof ✓ | RUNNING from ~08:40 in `tradefolio:design` pane 1, packet `docs/tasks/T-A7-03.md`; lease 12:40 |
| T-A4-02 | P0 | Paper ledger endpoints on the engine; setups/evidence/experiments endpoints serving research artifacts | A4 / sonnet-5-5 | `agent/api` | T-A4-01, T-A3-02, quant approval | BLOCKED |
| T-A3-03 | P0 | Locked evaluation per approved protocol (SOL, BTC, ETH per ADR 0002 §7); evidence artifacts | A3 / Codex | `agent/quant` | quant approval, T-A3-02 | READY after T-A3-02 and T-A3-04 (ADR 0002 approved ~08:25, §7 ~08:35) |
| T-A3-04 | P0 | Independent Codex audit of BTC and ETH hourly data (ADR 0002 §7) | A3 / Codex gpt-6.2-sol / high | `agent/quant` | T-A3-02 handed off | RUNNING from ~08:55 (Codex, quant-qa) |
| T-A0-06 | P0 | ADR 0003 live signals; contract v0.3 (signal fields, feed filters); AGENTS/V4/ADR 0002/HACKATHON updated | A0 | main | founder direction ~09:00 | DONE ~09:10 |
| T-A4-03 | P0 | Live signal job on the hourly cron: 8 rules × 3 assets on the shared engine, append-only `SignalRecord`, forward resolution (TP/SL/timeout), `/v1/signals` filters per v0.3; CPU measured | A4 / sonnet-5-5 / medium; Codex review | `agent/api` | T-A3-02, T-A4-01 ✓ | BLOCKED on T-A3-02 |
| T-A3-05 | P0 | Indicator context values (RSI14, ATR14 %, distance from 24/72/168h means, 24h realized vol) and percentile vs own history, causal | A3 / Codex | `agent/quant` | T-A3-02 | BLOCKED on T-A3-02 |
| T-A7-04 | P0 | Landing page copy for live signals, new notices, no "paper trading only" claim; `design/REFERENCE.md` wording | A7 / Claude opus | `agent/design` | T-A7-03 | READY after T-A7-03 |
| T-A5-03 | P0 | In-app spot swap SOL↔USDC (ADR 0004): Jupiter Swap V2 order/execute, MWA `signTransactions`, mint allow-list, pre-sign checks, review-screen logic, plain error paths, tests on recorded responses; mainnet cluster | A5 / sonnet-5-5 / high | `agent/mobile` | T-A7-03 shell | READY after T-A7-03 |
| T-A6-03 | P0 | Codex security review of the swap code; release blocked until it passes | A6 / Codex | `agent/quant` (read-only on mobile) | T-A5-03 | BLOCKED |
| T-A5-04 | P1 | Futures view-only: verify a read-only positions source first (Jupiter Portfolio beta, Drift indexers), then build | A5 / sonnet | `agent/mobile` | T-A5-03 | BLOCKED |
| T-A6-01 | P0 | Independent Python reference of simulator + statistics; compare on fixtures | A6 / Claude opus-5-5 high | `agent/qa` | T-A3-02 | BLOCKED |
| T-A6-02 | P0 | Codex security review of wallet auth and ingest | A6 / Codex | `agent/quant` | T-A4-01 | BLOCKED |
| T-A5-02 | P0 | App: tabs, challenge-first onboarding, discover, evidence, paper flow, wallet sign-in, notification. Device findings: set MWA identity to tradefolio.fi (Phantom shows "mobile"); plain-language messages for declined requests (template shows "-3/sign request declined") and for wallet not in Testnet mode. **ADR 0003:** signal feed and detail with evidence grade, indicator context and forward record; opt-in signal notifications (evidence-qualified only by default); Settings "Connect your trading apps — Coming soon" (no brand names) | A5 nonvisual sonnet + A7 visual opus | `agent/mobile` | T-A4-01, T-A7-03 | BLOCKED |
| T-A0-05 | P0 | Release: deploy, APK, README, screenshots, demo plan | A0 | main | all above | BLOCKED |

## Founder actions and open questions
| # | Item | Blocking? |
|---|---|---|
| F1 | ~~Which Codex path?~~ **Decided by founder, 2026-12-10 07:41 UTC: Codex via the Codex CLI on the ChatGPT login, not via Ollama.** Interactive launch needs a per-launch override of the Ollama base URL; A0 tests it when a slot frees and does not edit `~/.codex/config.toml` without asking. | Resolved |
| F2 | Claude login reports expiry 2026-12-12 17:01 UTC. Sign in again before then if prompted. | Later |
| F3 | **Gate 1, architecture: APPROVED 2026-12-10 07:43 UTC** (ADR 0001). **Gate 1, quant methodology: APPROVED ~08:25 UTC (ADR 0002).** | Resolved |
| F4 | ~~Physical device?~~ **Founder's Samsung connected over USB, 2026-12-10 08:17 UTC:** SM-S711B (Galaxy S23 FE), Android 16 / SDK 36, arm64-v8a, adb authorized (serial kept local). Phantom and Solflare installed. A0 installs builds only with founder's go-ahead; wallet approvals on the phone are the founder's. | Resolved |
| F7 | ~~Read CoinGecko API terms.~~ **Founder read them, 2026-12-10 ~07:50 UTC; no restriction reported to A0.** A0 has not seen the text, so it keeps conservative defaults: no bulk raw data in the repo, only scripts and small sanitized samples; server-side cache for the app only; "Data by CoinGecko" attribution on every data surface. | Resolved unless founder flags a clause |
| F5 | Free Cloudflare account for backend deploy: **founder acknowledged ("ok"), 2026-12-10 ~07:50 UTC**. A0 will ask for `wrangler login` when the backend passes local tests. Public GitHub repo creation still to come. | By hour 40 |
| F8 | Landing display face: keep General Sans via Fontshare's API (licence-sanctioned, one third-party request) or use Instrument Sans only. A0 recommends Fontshare. | No |
| F9 | Founder request ~08:25 UTC: live charts for BTC, SOL, ETH and "trade predictions on historical data". Live charts: in progress (contract v0.2, T-A4-01). **Decided ~08:35 UTC: same locked protocol on all three assets (ADR 0002 §7), shown as historical outcomes, never predictions.** | Resolved |
| F10 | **Founder direction ~09:00 UTC: live signals users act on in other apps; trading-app connections "coming soon" (ADR 0003).** A0 defaults to confirm or override: (a) rules that fail the test still appear, labelled "No edge after costs"; (b) no combined indicator score in P0; (c) no exchange names or logos. Founder to get legal advice on signals before a public launch (A0 is not a lawyer). | Defaults applied; override any time |
| F11 | **Founder direction ~09:20 UTC: in-app spot swap from the connected wallet, futures view-only, test on the Samsung (ADR 0004).** A0 defaults: SOL↔USDC first, wrapped BTC/ETH as P1 with disclosure; no platform fee; keyless Jupiter from the device; icons vendored from one MIT/ISC set. Agents never execute a real swap: the founder does any real-money test personally. Legal advice before public launch. | Defaults applied; override any time |
| F6 | ~~Approve accepting the Android SDK licence terms.~~ **Approved by founder in chat, 2026-12-10 ~07:01 UTC.** Scope: platform-tools, build-tools, platforms, NDK, CMake, emulator, one system image. | Resolved |
