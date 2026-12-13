# T-WF-01 · Stage 3 · Independent UX review

**PASS — 4/4 criteria at both widths.** No new P0–P3 defects observed in the verification block. No UX blocker for Stage 4 (QAS).

UXR · 2026-12-13 05:28 UTC · `agent/qa` · Preview: `http://localhost:4330/` · EL worktree HEAD: `agent/eng` at `f73ff0acff6b24ae7237b93752ec22b2082b6910`.

## Acceptance criteria

| DL criterion | Verdict | Rendered evidence for both APK and signing certificate |
| --- | --- | --- |
| 1. Target at least 88 × 44 px | PASS | Both buttons measured 88 × 44 CSS px at 390 × 844 and 1440 × 900. |
| 2. Stable widths and line breaks on press | PASS | All four clicks showed `Copied`. Button and adjacent hash box width changes were 0 px (tolerance 0.5 px). At 390 px both hashes broke after characters 26 and 52 before and after either click. |
| 3. Wrapping and horizontal scroll | PASS | Each hash occupied three lines (26 / 26 / 12) at 390 px and one line (64) at 1440 px. Root `scrollWidth` equaled `innerWidth` in all six captures. |
| 4. Exact labels and values | PASS | `APK SHA-256 (v0.1.3)`, `Signing certificate SHA-256`, both 64-character values and both idle `Copy` labels matched DL’s before screenshot at each width. Both buttons returned to `Copy`. |

## Screenshot evidence

| Viewport | Hash box width, idle → feedback | Idle | APK clicked | Certificate clicked |
| --- | --- | --- | --- | --- |
| 390 × 844 | 208 → 208 px | [Copy](evidence/T-WF-01/verify-390-idle.png) | [Copied](evidence/T-WF-01/verify-390-apk.png) | [Copied](evidence/T-WF-01/verify-390-certificate.png) |
| 1440 × 900 | 494 → 494 px | [Copy](evidence/T-WF-01/verify-1440-idle.png) | [Copied](evidence/T-WF-01/verify-1440-apk.png) | [Copied](evidence/T-WF-01/verify-1440-certificate.png) |

## Method and limits

Playwright at DPR 1: waited for fonts, centered `dl.verify`, measured both rows with `getBoundingClientRect()` and grouped individual characters by their rendered `Range` top coordinates. Clicked each real button separately and captured both rows during feedback. Compared rendered `innerText` by strict equality against the [390 px baseline](../../design/evidence/T-WF-01/verify-390-before.png) transcribed without visual wraps, cross-checked against the [1440 px baseline](../../design/evidence/T-WF-01/verify-1440-before.png). All 12 comparisons matched. No source-based judgment or injected styles or labels.

Playwright navigation, measurements, clicks, captures and comparisons succeeded. `mkdir -p docs/reviews/ux/evidence/T-WF-01` and `file docs/reviews/ux/evidence/T-WF-01/*.png` exited 0. This was a viewport review, not a physical phone test. The `Selected` fallback did not occur; clipboard contents and binary authenticity were not tested.
