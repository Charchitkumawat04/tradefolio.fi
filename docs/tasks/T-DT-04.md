# T-DT-04: Website fix batch and the "Checked" landing hero

| Field | Value |
|---|---|
| Task ID | T-DT-04 |
| Owner | EL |
| Objective | Ship the direction-neutral website fixes from `docs/design/UX_AUDIT.md` §8 batch 1, and rebuild the landing page's first section in the chosen direction, "Checked" |
| Dependencies | T-DT-01, T-DT-03 Part A (founder chose Checked on 2026-12-13) |
| Acceptance criteria | 1. Batch 1 ranks 1 and 3 to 9 are done (rank 2, the copy-button deploy, is already live): W-01, W-14, W-04, W-05, W-06, W-09, W-10, W-08, W-02 (part). Read each finding and the reviewer's notes in `docs/reviews/ux/T-DT-01.md` before changing anything. 2. The hero matches DL's mock `docs/design/mocks/` (Checked landing hero; proof in `docs/design/evidence/directions/checked-hero-390.png` and `checked-hero-1280.png`): same content order, type roles, blue ink for our verdict, one primary button. 3. The signal shown in the hero uses real figures already published in the app screenshots; nothing invented. 4. No horizontal scroll at 360, 390, 768, 1280 and 1440 px; all touch targets at least 44 px; visible keyboard focus; reduced motion respected. 5. Every required notice and both SHA-256 values remain, each at least once. The FAQ and the verify block still work. 6. `npm run build` exits 0. Preview left running on port 4330. 7. Before and after screenshots at 390 and 1440 px under `docs/design/evidence/T-DT-04/`. |
| Status | RUNNING |
| Relevant files | `web/` (all of it), `docs/design/evidence/T-DT-04/`, `docs/handoffs/T-DT-04.md` |
| Evidence of completion | Handoff with commands and exit codes, screenshot paths, commit hash |
| Independent reviewer | UXR (rendered, rubric in `docs/RELEASE_CHECKLIST.md`) and QAS |
| Review outcome | pending |

## Notes

- The hero changes colour world (white page, serif claim, blue ink) while the sections below are still green. Make the join deliberate: one clean boundary, no gradient blend. If the page cannot be made coherent without restyling more sections, stop and say so in the handoff; do not restyle the rest on your own.
- Fonts must be self-hosted or already shipped; say which files and licences. No new third-party requests from the page.
- Run the `web-design-guidelines` skill on your changed files before handoff and fix what it finds.
- Do not deploy. Commit on `agent/eng`.
