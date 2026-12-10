# STATUS — single writer: A0

**Checkpoint:** 2026-12-10 07:05 UTC · **Elapsed:** 0h 17m · **Gate:** 0 in progress
**Deadline:** 2026-12-15 23:59 UTC (2026-12-16 05:29 IST) · **Freeze:** 2026-12-15 11:59 UTC · **72h target:** 2026-12-13 06:48 UTC

## Verified so far
- Hackathon requirements recorded in `docs/HACKATHON.md` (deadline confirmed by two sources).
- CoinGecko key authenticates: `/ping` 200; `/key` → 500 req/min, 500,000 monthly credits, 0 used.
- Claude aliases resolve: sonnet → `claude-sonnet-5-5`, opus → `claude-opus-5-5`, haiku → `claude-haiku-5-5`; Max subscription login.
- Codex 0.175.0 answers on ChatGPT login (`gpt-6.2-sol`) and on the founder's Ollama-proxied config (`gpt-5.6-luna`).
- Brave 156 installed; Playwright MCP 0.0.86 supports `--executable-path` and `--isolated`.

## Not verified / blocked
- Android: no JDK, no SDK, no adb. Template build and wallet proof cannot start until T-A0-02 completes.
- Subscription quota for both providers: UNKNOWN (not readable non-interactively).
- Brave MCP screenshot smoke test: first step of T-A7-01.
- No API coverage evidence yet; no strategy or architecture chosen.

## Sessions (cap: 3 including A0)
| Window | Agent | Task | State |
|---|---|---|---|
| Cursor extension (not tmux) | A0, fable-5-2 | orchestration | active |
| `tradefolio:design` | A7, opus-5-5 high | T-A7-01 | to launch |
| `tradefolio:api` | A1, sonnet-5-5 medium | T-A1-01 | to launch |

## Next
1. Launch A7 and A1; confirm process evidence.
2. A0: Android toolchain (T-A0-02).
3. On A1 handoff: review evidence, dispatch Codex T-A3-01, prepare Gate 1.

## Resume commands
```sh
tmux attach -t tradefolio
tmux list-windows -t tradefolio
git -C ~/Desktop/Projects/gecko-hack/tradefolio.fi worktree list
```
