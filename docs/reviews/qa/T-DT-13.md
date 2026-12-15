FAIL — T-DT-13 · QAS · `agent/web` at `e2f47a3`

**One blocker (criterion 4):** `web/index.html:113–117` shows `detail.png` without a caption. The phone shows the **11 Dec 01:00 UTC ETH 72h-average** trigger. The full notice at :125 belongs to a separate figure, the **12 Dec 15:00 UTC ETH 24h-high** example. Give the phone its own `figcaption` with the full three sentences, as Discover does at :165. Keep the example notice. The Play image is a challenge, not a signal.

| Check | Result | Evidence |
|---|---|---|
| 4 · Dated hero example and Discover | PASS | Both full notices survive in the build (`dist/index.html:126,166`). The hero phone fails separately as above. |
| 5 · Costs and paper trading | PASS | `web/index.html:148–149,179,195,223,228` names fees, spread and slippage; virtual fills include modelled slippage and two-sided fees. No deposits, payouts or prizes. |
| 5 · Claims and numbers | PASS | :227–237 limits replay to eligible 2020–2025 cases, acknowledges gaps and no fills, restricts stop-first to unknown order and states the final test was never opened. No new figures or performance claims vs `main` and `cdc4dd1`; screenshot assets unchanged from main. |
| 8 · Clean build and hashes | PASS | From `../web`, `git archive e2f47a3 web` extracted into an empty temporary directory. In its `web/`: `npm ci` **0**, `npm run build` **0**. Version 0.1.3 retained. Both SHA-256 strings (APK and certificate) occur once in built HTML and match `main` (`4e79b51`) byte-for-byte. |

**Known exception, not a blocker:** :25–27 retains main's Fontshare preconnects to `api.fontshare.com` and `cdn.fontshare.com` and the third-party General Sans stylesheet request by founder decision.
