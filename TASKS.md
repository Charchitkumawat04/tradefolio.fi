# TASKS — single writer: A0

States: READY → RUNNING → REVIEW → DONE, or BLOCKED. A failed test stays REVIEW or BLOCKED. Packets live in `docs/tasks/`, handoffs in `docs/handoffs/`. Times UTC.

## Gate 0 (T0 2026-12-10 06:48 → target 12:48)

| ID | Pri | Task | Owner / model / effort | Worktree · branch | Depends | Status | Lease expiry | Attempts | Evidence / commit |
|---|---|---|---|---|---|---|---|---|---|
| T-A0-01 | P0 | Capability preflight, repo, ledger, registry, tmux | A0 / fable-5-2 | main | — | DONE | — | 1 | `docs/MODEL_REGISTRY.md`, `docs/HACKATHON.md` |
| T-A7-01 | P0 | Vaynex inspection + landing page | A7 / opus-5-5 / high | `.worktrees/design` · `agent/design` | T-A0-01 | READY | — | 0 | — |
| T-A1-01 | P0 | Authenticated API evidence | A1 / sonnet-5-5 / medium | `.worktrees/api` · `agent/api` | T-A0-01 | READY | — | 0 | — |
| T-A0-02 | P0 | Android toolchain (JDK 17, SDK, emulator) | A0 | main (no repo files) | — | READY | — | 0 | — |
| T-A5-01 | P0 | Official Solana Mobile template scaffold, build, Fake Wallet connect + sign proof | A5 / sonnet-5-5 / medium | `.worktrees/mobile` · `agent/mobile` | T-A0-02 | BLOCKED (no JDK/SDK) | — | 0 | — |
| T-A3-01 | P0 | Independent challenge of data assumptions + quant protocol proposal for Gate 1 | A3 / Codex strongest verified / high | `.worktrees/quant` · `agent/quant` | T-A1-01 | BLOCKED (needs data evidence) | — | 0 | — |
| T-A0-03 | P0 | Gate 1 recommendation (architecture + quant plan + one alternative) for founder approval | A0, Opus-high review | main | T-A1-01, T-A3-01 | BLOCKED | — | 0 | — |

## After Gate 1 (not started; scope frozen only on founder approval)
T-A2 dataset and causal features · T-A3 locked evaluation · T-A4 backend, simulator, ledger, wallet nonce auth · T-A5 three-tab app, challenge, paper flow, notification · T-A7-02 mobile visual system from landing tokens · T-A6 cross-provider QA and security · T-A0 release (APK, deploy, README, demo).

## Founder actions and open questions
| # | Item | Blocking? |
|---|---|---|
| F1 | Confirm which Codex path is the $20 Plus subscription (see `docs/MODEL_REGISTRY.md`). Default until told: plain ChatGPT login, `gpt-6.2-sol`. | No |
| F2 | Claude login reports expiry 2026-12-12 17:01 UTC. Sign in again before then if prompted. | Later |
| F3 | Gate 1 approval, once presented. | Yes, for strategy and architecture |
| F4 | Is a physical Seeker or Android phone available for testing? Otherwise emulator + Fake Wallet only. | No |
| F5 | Backend hosting target (must be free tier or already paid) and public GitHub repo creation. | By hour 40 |
