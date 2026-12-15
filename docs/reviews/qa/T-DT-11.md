# FAIL — T-DT-11 · QAS, correction round 2

`agent/eng` at `7a0d571` vs `aa31e43`; main `4ae7d2c`. **One blocker: criterion 13.**

`web/index.html:148` adds “Each ended at the target, at the stop, or at the 24-hour limit.” The hero's ETH B24-1 sample disproves this: 950 target + 1,713 stop + 110 timeout = 2,773 of 2,781 eligible cases. Eight fall outside those outcomes. The denominator includes gap exits, unfilled and unresolved cases (`research/src/artifacts.ts:52–57,75–84`; `packages/engine/src/statistics.ts:40–58`). At :95, “neither within 24 hours” also conflates those cases with timeouts.

**Fix both lines:** “The app shows the share of eligible cases that hit the target first, hit the stop first or timed out at 24 hours. Some cases had data gaps or no fill.” Keep the cost and same-hour wording.

| Criterion | Result | Independent evidence |
|---|---|---|
| 1 · Notices | PASS | `web/index.html:79,117,124`: full three sentences on hero and inside each signal caption. 27/27 rendered checks passed for exact text (apostrophe normalized), visibility and containment. |
| 2 · Disclosures | PASS | :95,99,148,156 name fees, spread and slippage; distinguish reference open from virtual fill with modelled slippage and two-sided fees; explicitly exclude deposits, payouts and prizes; include the 24-hour limit alongside target and stop. Exhaustiveness is separate below. |
| 3 · Study and tie rule | PASS | :95,148–149 limit replay to eligible 2020–2025 cases, distinguish three failed validations from the unopened final test and apply stop-first only when intrabar order is unknown. Matches `README.md:44–45`, `docs/research/EVALUATION.md:46–48` and `packages/engine/src/execution.ts:61–77`. |
| 4 · Release block | PASS | `web/release.config.js:9–16` groups all six values. Built HTML has both buttons on the previously verified `v0.1.3-hackathon/tradefolio-fi.apk`, matching release notes, 0.1.3, 48.6 MB and both SHA-256 values unchanged against `main` and `aa31e43`, once each. No placeholders. A0's versioned-asset rule applies. |
| 13 · Build and requests | PASS | From `../eng`: `review=$(mktemp -d /private/tmp/tradefolio-T-DT-11.XXXXXXXX)`; `git archive 7a0d571 web \| tar -x -C "$review"`; `cd "$review/web"`; `npm ci` **0**, `npm run build` **0**. Chromium intercepted 9 local requests per width, **0 external attempts**, 0 page errors, including image decode, fonts, FAQ and copy clicks. Widths: 360, 390, 599, 600, 768, 1023, 1024, 1280, 1440 px. |
| 13 · No unsupported additions | FAIL | Outcome claim above. BTC 353/2,461, ETH 2,781 vs 2,768 band paths, levels and periods match prior QA and published evidence. No new performance promise. |

Reproduce from `../eng` (exit 0; sample, target, stop, timeout, remainder):

```sh
git show 7a0d571:research/evidence/eth.json | node -e 'const {rules}=JSON.parse(require("fs").readFileSync(0));const {n,tp_first,sl_first,timeout}=rules.find(rule=>rule.rule_id==="B24-1").outcomes; console.log(n,tp_first*n,sl_first*n,timeout*n,n-(tp_first+sl_first+timeout)*n)'
```
