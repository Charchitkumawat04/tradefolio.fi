# T-DT-13: Landing page: the old green design, with the new short product messaging

| Field | Value |
|---|---|
| Task ID | T-DT-13 |
| Owner | EL |
| Objective | The founder's decision of 2026-12-13: "bring back the old design, but keep the product messaging of the new design." The website keeps the visual design that is live today (main's `web/`), and its words are replaced by the short messaging of the simple mock |
| Dependencies | Old design: `web/` on main (this worktree). New messaging: `.worktrees/design/docs/design/mocks/simple-landing.html` (238 words) and `.worktrees/design/docs/design/SIMPLIFY.md` §10. Wording that QAS has already verified: `.worktrees/eng/web/index.html` at `cdc4dd1` and `docs/reviews/qa/T-DT-11.md`, `T-DT-11-recheck.md` |
| Acceptance criteria | 1. **Look unchanged.** No change to colours, typefaces, the header, the hero with its phone, section backgrounds, cards, buttons, phone frames, spacing scale or footer style in `web/src/main.css`, beyond what removing or shortening content requires. A visitor who knew the old page recognises it at once. 2. **Words replaced.** Every heading, paragraph, list item, caption, FAQ answer and meta description comes from the simple mock's messaging, adapted to the old sections by the map below. No sentence from the old page survives unless the map says so. 3. **Section map.** Hero: new headline, sub-line, one download button, the line under it; the phone and the example signal stay, as a dated example ("An example the app published on 12 Dec 2026"), not a live feed. Proof row: keep, labels only. How it works: the three new steps replace the four old ones. Discover split and Play panel: keep each with its phone screenshot, a heading of at most six words and one sentence, taken from steps 2 and 3. Research and limits: merge into one section built on "0 of 24 rule–coin pairs passed the test." and its one paragraph. FAQ: the seven new questions and answers. Get the app: new copy, the download button, and the hash check as it is today (both SHA-256 values and the Copy buttons unchanged). Footer: new short footer text, the existing links. **Removed:** the "Three tabs" phone fan and the proposed-pricing section, because the new messaging has no words for them; say so in the handoff so the founder can ask for either back. 4. **Notices.** The full three-sentence notice ("Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps.") is in the hero beside the example signal and in the caption of every screenshot that shows a signal. 5. **Truth.** Costs are named as fees, spread and slippage. Paper trades: virtual, no deposits, payouts or prizes. No "every past trigger"; no claim that outcomes are only target, stop or timeout; no implied final test. Use the QAS-verified sentences from `cdc4dd1` where the simple mock's wording is looser. No new number or claim. 6. Old anchors still land somewhere sensible: `#how-it-works`, `#discover`, `#play`, `#research`, `#limits`, `#pricing` (to the "Is it free?" answer), `#faq`, `#get`. 7. Visible words with the FAQ closed, outside notices and hash values: at most 320 (the simple mock has 238; the old page about 1,100). Report the count and the page height at 390 x 844. 8. `npm ci` and `npm run build` exit 0 in `web/`; both hashes unchanged; version stays 0.1.3 until A0 changes it at release. 9. Preview on port 4340; screenshots at 390 and 1440 (full page, scrolled so lazy images load) in `docs/design/evidence/T-DT-13/`, each one looked at. |
| Status | IN PROGRESS |
| Relevant files | `web/`, `docs/design/evidence/T-DT-13/`, `docs/handoffs/T-DT-13.md` |
| Evidence of completion | Handoff with the word count, heights, commands and exit codes, screenshot paths, commit hash on `agent/web` |
| Independent reviewer | QAS (criteria 4, 5, 8), UXR (1, 2, 3, 6, 7, rescore) |
| Review outcome | pending |

## Steps

1. Work in `.worktrees/web` on branch `agent/web` (created from main, so it is the old design). Do not use `agent/eng`: the Checked landing page there is shelved.
2. Keep the third-party font request exactly as the old page has it; the founder asked for the old design completely. Note it in the handoff as a known QAS finding, unfixed on purpose.
3. One commit. Then write the handoff and wait for A0.

## Out of scope

- `mobile/`, deployment, the version number, any new section or component.
