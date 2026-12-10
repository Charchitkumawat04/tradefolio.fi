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
