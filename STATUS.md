# STATUS — single writer: A0

**Checkpoint:** 2026-12-10 07:13 UTC · **Elapsed:** 0h 25m · **Gate:** 0 in progress
**Deadline:** 2026-12-15 23:59 UTC (2026-12-16 05:29 IST) · **Freeze:** 2026-12-15 11:59 UTC · **72h target:** 2026-12-13 06:48 UTC

## Verified so far
- Hackathon requirements recorded in `docs/HACKATHON.md` (deadline confirmed by two sources).
- CoinGecko key authenticates: `/ping` 200; `/key` → 500 req/min, 500,000 monthly credits, 0 used.
- Claude aliases resolve: sonnet → `claude-sonnet-5-5`, opus → `claude-opus-5-5`, haiku → `claude-haiku-5-5`; Max subscription login.
- Codex 0.175.0 answers on ChatGPT login (`gpt-6.2-sol`) and on the founder's Ollama-proxied config (`gpt-5.6-luna`).
- Brave 156 installed; the design worker's Brave MCP is making calls against the reference (seen in its pane at 06:57).
- Official template scaffolded: `solana-mobile@0.6.0`, template `expo-kit-wallet` (Expo 58, React Native 0.88, HeroUI Native, Solana Kit, MWA sign-in / sign-message / sign-transaction, SKR domain and Seeker Genesis Token hooks). Unbuilt.

## Not verified / blocked
- Android build: JDK 17.0.21.1 and command-line tools installed; SDK licences accepted with founder approval (F6); SDK packages still installing. Scaffold passes `tsc --noEmit` and `expo lint` (exit 0). No build attempted yet.
- Wallet connect + sign on a device or emulator: not attempted.
- Subscription quota for both providers: UNKNOWN (not readable non-interactively).
- No API coverage evidence yet; no strategy or architecture chosen.
- No landing page exists yet.

## Sessions (cap: 3 model sessions including A0)
Window layout set at founder request, 2026-12-10 07:12 UTC. Windows are places; only those running `claude` or `codex` count toward the cap.

| Window | Purpose | Now |
|---|---|---|
| `tradefolio:orchestrator` | Reserved for A0. A0 currently runs in the Cursor extension (fable-5-2), so this is an idle shell. | idle |
| `tradefolio:design` | Claude design lead and all visual work | A7, opus-5-5 high, pid 50905, T-A7-01 RUNNING since 06:55 |
| `tradefolio:engineering` | Claude engineering and research (was `api`) | A1, sonnet-5-5 medium, pid 50907, T-A1-01 RUNNING since 06:55 |
| `tradefolio:quant-qa` | Codex quant, simulator maths, independent QA and security | idle shell; T-A3-01 not dispatched |
| `tradefolio:monitor` | `scripts/monitor.sh`: read-only dashboard (clock, windows, ledger, worktrees, live tail of each worker). No model. | running |

Active model sessions: 3 (A0 + design + engineering). `quant-qa` can start only when one of them finishes.

## Next
1. A0: finish JDK install and `npm install`; run `tsc --noEmit` and lint on the scaffold; install SDK once F6 is approved; build; Fake Wallet connect + sign proof.
2. On A1 handoff: A0 re-runs a sample of the evidence, then dispatches Codex T-A3-01 in the freed slot.
3. On A7 handoff: A0 objective checks, separate Claude visual review, merge.
4. Gate 1 recommendation to the founder.

## Resume commands
```sh
tmux attach -t tradefolio            # Ctrl-b w to pick a window, Ctrl-b d to detach
tmux select-window -t tradefolio:monitor   # dashboard
tmux list-windows -t tradefolio
git -C ~/Desktop/Projects/gecko-hack/tradefolio.fi worktree list
```
