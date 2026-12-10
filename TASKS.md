# TASKS — single writer: A0

States: READY → RUNNING → REVIEW → DONE, or BLOCKED. A failed test stays REVIEW or BLOCKED. Packets live in `docs/tasks/`, handoffs in `docs/handoffs/`. Times UTC.

## Gate 0 (T0 2026-12-10 06:48 → target 12:48)

| ID | Pri | Task | Owner / model / effort | Worktree · branch | Depends | Status | Lease expiry | Attempts | Evidence / commit |
|---|---|---|---|---|---|---|---|---|---|
| T-A0-01 | P0 | Capability preflight, repo, ledger, registry, tmux | A0 / fable-5-2 | main | — | DONE | — | 1 | `docs/MODEL_REGISTRY.md`, `docs/HACKATHON.md` |
| T-A7-01 | P0 | Vaynex inspection + landing page v1 | A7 / opus-5-5 / high | `.worktrees/design` · `agent/design` | T-A0-01 | DONE 07:21 (26 min); A0 rebuild exit 0; merged `11493fd`. Visual review → T-A7-02 | — | 1 | `docs/handoffs/T-A7-01.md` |
| T-A1-01 | P0 | Authenticated API evidence | A1 / sonnet-5-5 / medium | `.worktrees/api` · `agent/api` | T-A0-01 | DONE 07:21 (26 min, 681 calls); A0 spot-check consistent; merged `a20eb54` | — | 1 | `docs/handoffs/T-A1-01.md`, `docs/research/API_MATRIX.md` |
| T-A0-02 | P0 | Android toolchain (JDK 17, SDK, emulator) | A0 | machine setup | — | DONE 07:19: doctor reports build ready; emulator `tradefolio-seeker` (Android 15) boots | — | 1 | `scripts/android-env.sh` on `agent/mobile` |
| T-A5-01 | P0 | Official template scaffold, build, Fake Wallet connect + sign proof | A0 acting as A5 | `.worktrees/mobile` · `agent/mobile` | T-A0-02 | RUNNING: scaffold, install, tsc, lint, prebuild all exit 0; Gradle attempts 1–2 failed on a network fault (fixed by seeding verified Gradle zip); attempt 3 running; wallet proof pending | — | 3 | `agent/mobile` `7130388` |
| T-A3-01 | P0 | **Independent Codex audit of API evidence** + quant protocol proposal. Hard prerequisite for Gate 1: no strategy is finalized before this lands. | A3 / Codex gpt-6.2-sol / high | `.worktrees/quant` · `agent/quant` | T-A1-01 | RUNNING since 07:27 (attempt 1 exit 2, flag conflict) | 09:30 | 2 | base `f00b6dd`; tmux `tradefolio:quant-qa`; `logs/quant-qa.log` |
| T-A7-02 | P0 | Independent visual review + repair of landing v1 (SOL-only mockups, typeface licence, tablet layout) | separate Claude reviewer / opus-5-5 / high | `.worktrees/design` · `agent/design` | T-A7-01 | RUNNING since 07:28 | 08:45 | 1 | tmux `tradefolio:design` pane 1 |
| T-A0-03 | P0 | Gate 1 recommendation (architecture + quant plan + one alternative) for founder approval; beep founder | A0 (fable-5-2) | main | T-A1-01 ✓, T-A3-01 | RUNNING: architecture draft; quant part BLOCKED on T-A3-01 | — | 1 | — |
| T-A7-03 | P0 | Mobile visual system: landing tokens → HeroUI Native theme, Discover / Play / Profile shell screens | A7 / Claude only | `.worktrees/design` | T-A7-02, T-A5-01 build | READY when a Claude slot frees | — | 0 | — |

## Implementation (architecture approved 07:43 UTC)

| ID | Pri | Task | Owner / model / effort | Worktree · branch | Depends | Status |
|---|---|---|---|---|---|---|
| T-A0-04 | P0 | Contract v0.1 (`contracts/openapi.yaml`): health, markets, candles, auth, paper, challenges, signals FROZEN; setups, evidence, experiments PROVISIONAL | A0 | main | ADR 0001 | DONE 07:46 |
| T-A4-01 | P0 | Backend foundation: Worker, D1, ingest, markets, candles, wallet auth, challenges, audit log | A4 / sonnet-5-5 / medium | `.worktrees/api` · `agent/api` | T-A0-04 | READY: dispatch when a session slot frees |
| T-A3-02 | P0 | Engine core: indicators, simulator, integer ledger, statistics (no strategy rules) | A3 / Codex gpt-6.2-sol / high, interactive | `.worktrees/quant` · `agent/quant` | T-A3-01 done, T-A0-04 | READY after T-A3-01 |
| T-A7-03 | P0 | Mobile visual system and three-tab shell screens | A7 / Claude opus-5-5 | `.worktrees/design` then `agent/mobile` | T-A7-02, APK build proof | READY after T-A7-02 |
| T-A4-02 | P0 | Paper ledger endpoints on the engine; setups/evidence/experiments endpoints serving research artifacts | A4 / sonnet-5-5 | `agent/api` | T-A4-01, T-A3-02, quant approval | BLOCKED |
| T-A3-03 | P0 | Locked evaluation per approved protocol; evidence artifacts | A3 / Codex | `agent/quant` | quant approval, T-A3-02 | BLOCKED on founder approval of ADR 0002 |
| T-A6-01 | P0 | Independent Python reference of simulator + statistics; compare on fixtures | A6 / Claude opus-5-5 high | `agent/qa` | T-A3-02 | BLOCKED |
| T-A6-02 | P0 | Codex security review of wallet auth and ingest | A6 / Codex | `agent/quant` | T-A4-01 | BLOCKED |
| T-A5-02 | P0 | App: tabs, challenge-first onboarding, discover, evidence, paper flow, wallet sign-in, notification | A5 nonvisual sonnet + A7 visual opus | `agent/mobile` | T-A4-01, T-A7-03 | BLOCKED |
| T-A0-05 | P0 | Release: deploy, APK, README, screenshots, demo plan | A0 | main | all above | BLOCKED |

## Founder actions and open questions
| # | Item | Blocking? |
|---|---|---|
| F1 | ~~Which Codex path?~~ **Decided by founder, 2026-12-10 07:41 UTC: Codex via the Codex CLI on the ChatGPT login, not via Ollama.** Interactive launch needs a per-launch override of the Ollama base URL; A0 tests it when a slot frees and does not edit `~/.codex/config.toml` without asking. | Resolved |
| F2 | Claude login reports expiry 2026-12-12 17:01 UTC. Sign in again before then if prompted. | Later |
| F3 | **Gate 1, architecture: APPROVED 2026-12-10 07:43 UTC** (ADR 0001). **Gate 1, quant methodology: NOT YET PRESENTED**, so not approved; A0 presents ADR 0002 after T-A3-01 and beeps. | Quant part blocks setup rules and evaluation only |
| F4 | Is a physical Seeker or Android phone available for testing? Otherwise emulator + Fake Wallet only. | No |
| F7 | ~~Read CoinGecko API terms.~~ **Founder read them, 2026-12-10 ~07:50 UTC; no restriction reported to A0.** A0 has not seen the text, so it keeps conservative defaults: no bulk raw data in the repo, only scripts and small sanitized samples; server-side cache for the app only; "Data by CoinGecko" attribution on every data surface. | Resolved unless founder flags a clause |
| F5 | Free Cloudflare account for backend deploy: **founder acknowledged ("ok"), 2026-12-10 ~07:50 UTC**. A0 will ask for `wrangler login` when the backend passes local tests. Public GitHub repo creation still to come. | By hour 40 |
| F6 | ~~Approve accepting the Android SDK licence terms.~~ **Approved by founder in chat, 2026-12-10 ~07:01 UTC.** Scope: platform-tools, build-tools, platforms, NDK, CMake, emulator, one system image. | Resolved |
