# Routing log

Actual model, effort, duration and result per dispatch. Quota is recorded only when observed.

| UTC | Task | Provider / model / effort | Duration | Attempts | Quota observed | Result |
|---|---|---|---|---|---|---|
| 2026-12-10 06:48 | T-A0-01 preflight | Claude / fable-5-2 / host default | 7m | 1 | UNKNOWN | DONE |
| 2026-12-10 06:51 | alias smoke tests | Claude / sonnet-5-5, opus-5-5, haiku-5-5 | <1m each | 1 | UNKNOWN | all OK |
| 2026-12-10 06:50 | Codex smoke tests | Codex / gpt-6.2-sol (none), gpt-5.6-luna (xhigh) | <1m each | 1 | UNKNOWN | both OK |
| 2026-12-10 06:55 | T-A7-01 dispatch | Claude / opus-5-5 / high | running | 1 | UNKNOWN | RUNNING, tmux `tradefolio:design` pid 50905 |
| 2026-12-10 06:55 | T-A1-01 dispatch | Claude / sonnet-5-5 / medium | running | 1 | UNKNOWN | RUNNING, tmux `tradefolio:engineering` pid 50907 |
