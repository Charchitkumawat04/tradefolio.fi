PASS — T-DT-13 criterion 4 blocker cleared (`agent/web`, `e2f47a3..163256c`).

- **PASS — Notices.** `web/index.html:113–120` wraps `detail.png` in its own figure with the full three-sentence notice in its `figcaption`. The separate example card, including its notice at :128, is unchanged. Verified both in built HTML and EL’s updated 390 px and 1440 px screenshots.
- **PASS — Meaning.** No other product copy, claims or figures changed. The remaining diff adjusts placement and updates the two screenshots and handoff.
- **PASS — Hashes.** The APK and signing certificate SHA-256 values at `web/index.html:259,263` and in `dist/index.html` match `e2f47a3` byte-for-byte.
- **PASS — Clean build.** From `../web`, extracted `git archive 163256c web` into an empty temporary directory. In its `web/`, `npm ci` and `npm run build` both exited 0.
