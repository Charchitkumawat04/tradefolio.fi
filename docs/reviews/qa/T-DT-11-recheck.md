PASS — T-DT-11 criterion 13 blocker cleared (`7a0d571..cdc4dd1`, `agent/eng`).

- **PASS — Outcomes.** `web/index.html:95` and `:148` now report shares of eligible cases, distinguish 24-hour timeouts and explicitly acknowledge data gaps or no fill. Neither passage claims the three outcomes cover every case.
- **PASS — No other change in meaning.** The study window, costs, case count, verdict and unknown-order stop-first rule are preserved. The only other diff is an appended handoff note.
- **PASS — Both SHA-256 values unchanged.** APK and certificate constants at `web/release.config.js:14–15` and their HTML bindings at `web/index.html:218,222` match both revisions. `git diff --exit-code 7a0d571..cdc4dd1 -- web/release.config.js` exited 0.

Diff-only recheck; no rebuild or runtime retest.
