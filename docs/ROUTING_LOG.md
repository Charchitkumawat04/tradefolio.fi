# Routing log

Actual model, effort, duration and result per dispatch. Quota is recorded only when observed.

| UTC | Task | Provider / model / effort | Duration | Attempts | Quota observed | Result |
|---|---|---|---|---|---|---|
| 2026-12-10 06:48 | T-A0-01 preflight | Claude / fable-5-2 / host default | 7m | 1 | UNKNOWN | DONE |
| 2026-12-10 06:51 | alias smoke tests | Claude / sonnet-5-5, opus-5-5, haiku-5-5 | <1m each | 1 | UNKNOWN | all OK |
| 2026-12-10 06:50 | Codex smoke tests | Codex / gpt-6.2-sol (none), gpt-5.6-luna (xhigh) | <1m each | 1 | UNKNOWN | both OK |
| 2026-12-10 06:55 | T-A7-01 | Claude / opus-5-5 / high | 26m | 1 | UNKNOWN; no limit message seen | DONE, merged `11493fd` |
| 2026-12-10 06:55 | T-A1-01 | Claude / sonnet-5-5 / medium | 26m | 1 | UNKNOWN; no limit message seen | DONE, merged `a20eb54` |
| 2026-12-10 07:26 | T-A3-01 | Codex / gpt-6.2-sol / high, headless exec | <1s | 1 | UNKNOWN | FAILED exit 2 (`--sandbox` conflicts with `--approve-for-me`) |
| 2026-12-10 07:27 | T-A3-01 | Codex / gpt-6.2-sol / high, headless exec, sandbox workspace-write + network | running | 2 | UNKNOWN | RUNNING |
| 2026-12-10 07:28 | T-A7-02 | Claude / opus-5-5 / high (separate reviewer session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 07:27 | T-A3-01 (result) | Codex / gpt-6.2-sol / high, headless exec | 25m | 2 | UNKNOWN; no limit message seen | DONE exit 0; committed by A0 `ca495a9` |
| 2026-12-10 07:28 | T-A7-02 (result) | Claude / opus-5-5 / high | 25m | 1 | UNKNOWN; no limit message seen | DONE; merged `258694c` |
| 2026-12-10 07:58 | T-A4-01 | Claude / sonnet-5-5 / medium | running | 1 | UNKNOWN | RUNNING; one permission prompt (read `.env` via symlink) cancelled by A0, `.dev.vars` provided instead |
| 2026-12-10 08:00 | Codex smoke test, base-URL override | Codex / gpt-6.2-sol / low, `-c openai_base_url="https://chatgpt.com/backend-api/codex"` | 8s | 2 | UNKNOWN | OK (attempt 1 hung waiting on stdin; rerun with stdin closed) |
| 2026-12-10 08:04 | T-A3-02 | Codex / gpt-6.2-sol / high, interactive TUI, ChatGPT login | running | 1 | UNKNOWN | RUNNING in `quant-qa` pane 1 |
| 2026-12-10 07:58 | T-A4-01 (result) | Claude / sonnet-5-5 / medium | 1h45 | 1 | UNKNOWN; no limit message seen | DONE; merged `564d63e` |
| 2026-12-10 08:04 | T-A3-02 (result) | Codex / gpt-6.2-sol / high, interactive | ~20m | 1 | UNKNOWN; no limit message seen | DONE; merged `400eea7` |
| 2026-12-10 08:24 | T-A7-03 | Claude / opus-5-5 / high | ~1h05 | 1 | UNKNOWN; no limit message seen | DONE; merged `b8074af` |
| 2026-12-10 08:50 | T-A3-04 | Codex / gpt-6.2-sol / high, interactive | 22m | 1 | UNKNOWN; no limit message seen | DONE; BTC FIT, ETH FIT |
| 2026-12-10 09:13 | T-A3-03 | Codex / gpt-6.2-sol / high, interactive | 17m | 1 | UNKNOWN; no limit message seen | DONE; all validation gates FAILED; merged `ddd94c7` |
| 2026-12-10 ~09:35 | T-A6-01 | Claude / opus-5-5 / high, blind to T-A3-03 | ~15m | 1 | UNKNOWN; no limit message seen | DONE; reproduction matches; merged |
| 2026-12-10 09:40 | T-A6-02 | Codex / gpt-6.2-sol / high, interactive (fresh /new) | running | 1 | Codex warns <50% of 5h limit left | RUNNING |
| 2026-12-10 09:50 | T-A4-04 → T-A4-03 | Claude / sonnet-5-5 / medium | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 09:55 | T-A5-03 | Claude / sonnet-5-5 / high | running | 1 | UNKNOWN | RUNNING (engineering pane 2) |
| 2026-12-10 09:58 | T-A6-02b re-check | Codex / gpt-6.2-sol / high, interactive (/new) | running | 1 | Codex <50% of 5h left (earlier warning) | RUNNING |
| 2026-12-10 09:52 | cap breach | — | ~3m | — | — | 4 sessions open (A6 idle after T-A6-01 + A4 + A5 + Codex); A0 closed A6 at 09:52 |
| 2026-12-10 09:54 | cap correction | — | — | — | — | Earlier row was wrong: the breach was A0 + A4 + A5 + Codex busy (A6 was idle and did not count). A0 interrupted the T-A6-02b re-check at 09:54 (no files written); re-dispatch when A4 or A5 finishes |
| 2026-12-10 09:47 | T-A4-04 + T-A4-03 (result) | Claude / sonnet-5-5 / medium | ~10m | 1 | UNKNOWN; no limit message seen | DONE; merged `2f29dc8` |
| 2026-12-10 09:59 | T-A6-02b re-check (restart) | Codex / gpt-6.2-sol / high | running | 2 | **Codex <25% of 5h left**: reserve for T-A6-03 swap review; fallback reviewer Claude opus-5-5 (separate session, no shared context) | RUNNING |
| 2026-12-10 09:59 | T-A6-02b (result) | Codex / gpt-6.2-sol / high | 6m | 2 | **Codex <5% of 5h left** after this run | DONE; FAIL for public deploy; merged `43e7bd8` |
| 2026-12-10 10:07 | T-A4-05 | Claude / sonnet-5-5 / medium (same A4 session, context kept) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 10:10 | Codex quota | — | — | — | Founder reset Codex limit; /status: 5h 100% left, weekly 100% left | Codex back as the T-A6-03 swap reviewer |
| 2026-12-10 09:50 | T-A5-03 (result) | Claude / sonnet-5-5 / high | 20m | 1 | UNKNOWN; no limit message seen | DONE; merged `7173455` |
| 2026-12-10 10:16 | T-A6-03 | Codex / gpt-6.2-sol / high (/new) | running | 1 | 5h 100% after founder reset | RUNNING |
| 2026-12-10 10:07 | T-A4-05 (result) | Claude / sonnet-5-5 / medium | ~6m | 1 | UNKNOWN; no limit message seen | DONE; merged `9218d93` |
| 2026-12-10 10:20 | T-A4-02 | Claude / sonnet-5-5 / medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 10:14 | T-A6-03 (result) | Codex / gpt-6.2-sol / high | 7m | 1 | 5h limit fresh | DONE; FAIL for release; merged `26f219c` |
| 2026-12-10 10:25 | T-A5-05 | Claude / opus-5-5 / high (security-critical; Sonnet A5 session closed) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 10:32 | T-A4-06 | Claude / sonnet-5-5 / medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 10:31 | T-A6-02c | Codex / gpt-6.2-sol / high (/new) | running | 1 | fresh after reset | RUNNING |
| 2026-12-10 10:41 | T-A7-04 | Claude / opus-5-5 / high, Brave MCP | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 10:41 | T-A7-04 (result) | Claude / opus-5-5 / high | 7m + 2m fix | 1 | UNKNOWN | DONE; merged `87869f3` |
| 2026-12-10 10:25 | T-A5-05 (result) | Claude / opus-5-5 / high | ~28m | 1 | UNKNOWN; context near auto-compact at end | DONE; merged |
| 2026-12-10 10:57 | T-A6-03b | Codex / gpt-6.2-sol / high (/new) | running | 1 | — | RUNNING |
| 2026-12-10 10:57 | T-A4-07 | Claude / sonnet-5-5 / medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 10:57 | T-A4-07 (result) | Claude / sonnet-5-5 / medium | ~2m | 1 | UNKNOWN | DONE; merged |
| 2026-12-10 11:08 | T-A5-02 | Claude / sonnet-5-5 / high | running | 1 | UNKNOWN | RUNNING (engineering pane) |
| 2026-12-10 11:10 | T-A6-02d | Codex / gpt-6.2-sol / high (/new) | running | 1 | — | RUNNING |
| 2026-12-10 11:18 | T-A4-08 | Claude / sonnet-5-5 / medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 11:20 | T-A6-04 | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 21:20 | T-A6-02e | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 21:20 | T-A5-06 | Claude / sonnet-5-5 high (same A5 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 21:28 | T-A4-09 | Claude / sonnet-5-5 / medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 21:34 | T-A6-02f | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 22:01 | T-A6-04b | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 22:01 | T-A5-07 | Claude / sonnet-5-5 high (same A5 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 22:12 | T-A5-08 | Claude / sonnet-5-5 high (same A5 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 22:12 | T-A4-10 | Claude / sonnet-5-5 medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 22:30 | T-A6-04c | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 23:00 | T-A5-09 | Claude / sonnet-5-5 high (same A5 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 23:01 | T-A4-11 | Claude / sonnet-5-5 medium (same A4 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 23:09 | T-A5-10 | Claude / sonnet-5-5 high (same A5 session) | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 23:40 | T-A6-04d | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-10 23:46 | T-A5-11 | Claude / sonnet-5-5 high (same A5 session) | done | 1 | UNKNOWN | DONE |
| 2026-12-10 23:56 | T-A6-04e | Codex / gpt-6.2-sol high | running | 1 | UNKNOWN | RUNNING |
| 2026-12-11 00:03 | T-A6-04f | Codex / gpt-6.2-sol high | done | 1 | UNKNOWN | DONE |
