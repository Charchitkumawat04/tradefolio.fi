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

## After Gate 1 (not started; scope frozen only on founder approval)
T-A2 dataset and causal features · T-A3 locked evaluation · T-A4 backend, simulator, ledger, wallet nonce auth · T-A5 three-tab app, challenge, paper flow, notification · T-A7-02 mobile visual system from landing tokens · T-A6 cross-provider QA and security · T-A0 release (APK, deploy, README, demo).

## Founder actions and open questions
| # | Item | Blocking? |
|---|---|---|
| F1 | ~~Which Codex path?~~ **Decided by founder, 2026-12-10 07:41 UTC: Codex via the Codex CLI on the ChatGPT login, not via Ollama.** Interactive launch needs a per-launch override of the Ollama base URL; A0 tests it when a slot frees and does not edit `~/.codex/config.toml` without asking. | Resolved |
| F2 | Claude login reports expiry 2026-12-12 17:01 UTC. Sign in again before then if prompted. | Later |
| F3 | Gate 1 approval, once presented. | Yes, for strategy and architecture |
| F4 | Is a physical Seeker or Android phone available for testing? Otherwise emulator + Fake Wallet only. | No |
| F7 | Read CoinGecko API terms in a browser (https://www.coingecko.com/en/api_terms); scripts get a 403 challenge. Needed before the repo goes public. A0 can do it through a browser session if asked. | Before publication |
| F5 | Backend hosting target (must be free tier or already paid) and public GitHub repo creation. | By hour 40 |
| F6 | ~~Approve accepting the Android SDK licence terms.~~ **Approved by founder in chat, 2026-12-10 ~07:01 UTC.** Scope: platform-tools, build-tools, platforms, NDK, CMake, emulator, one system image. | Resolved |
