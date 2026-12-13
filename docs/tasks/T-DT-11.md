# T-DT-11: Landing page correction round 2

| Field | Value |
|---|---|
| Task ID | T-DT-11 |
| Owner | EL |
| Objective | Clear the QAS FAIL and the remaining UXR findings on the Checked landing page so it can pass the release gate |
| Dependencies | T-DT-06 (`aa31e43`); reviews `docs/reviews/qa/T-DT-06.md` (FAIL) and `docs/reviews/ux/T-DT-06.md` (91/100, no P0 or P1, 4 partly fixed, 5 new) |
| Acceptance criteria | **From QAS (all four block release).** 1. The full three-sentence notice sits with each signal-bearing figure (Discover and ETH detail), in the caption or programmatically associated, at every width including the stacked phone layout. The challenge figure is not a signal and does not need it. 2. Disclosures restored: spread named with fees and slippage wherever costs are described; paper fills described as a virtual fill with modelled slippage and fees on both sides, distinct from the reference open; one explicit statement that there are no deposits, payouts or prizes; the timeout outcome named alongside target and stop. 3. Claims bounded: no "every earlier time" or "every past trigger"; say eligible cases in the study window (2020 to 2025), and do not imply a final test was run (three validation gates failed, the final test was not opened, see `README.md`). The same-hour sentence says the stop counts first when the order inside the hourly bar is unknown, matching `packages/engine/src/execution.ts:61-77`. 4. Download rule, decided by A0: a versioned GitHub release asset URL with the hash of that exact version is accepted and replaces the old `releases/latest` rule. Keep version, asset URL, size, release-notes link and both hashes as one block of constants at the top of the markup or script so A0 can change them together at release. Do not change the version yourself. **From UXR.** 5. D06: after Copy, the result ("Copied" or the select-and-copy instruction) appears beside the button that was pressed, visible without scrolling at 390 x 844. 6. D10: the Discover and ETH captions state the figures a reader cannot read in the image (sample size and period), or the image opens larger. Use only numbers QAS verified in its report. 7. D14: the FAQ focus ring uses the +2 px offset and does not paint over the text; at 390 x 844 the hero with its full notice fits one screen, recovering space elsewhere, never by shortening the notice. 8. N01: `#discover` and `#play` land on the matching gallery figures. 9. N02: keyboard focus moves do not smooth-scroll (anchor clicks may). 10. N03: say before the download that checking the hash needs a computer, or give a phone-only way that you have verified works. 11. N04: the sign-in answer says the paper portfolio needs a wallet sign-in while browsing signals and challenges does not. 12. N05: preload the Literata roman Latin file. 13. `npm ci` and `npm run build` exit 0 in `web/`; zero third-party requests; no new claim, number or promise that is not already on main or in a QAS-verified line; both hashes unchanged. |
| Status | IN PROGRESS |
| Relevant files | `web/`, `docs/design/evidence/T-DT-11/`, `docs/handoffs/T-DT-11.md` |
| Evidence of completion | Handoff mapping each criterion to a line number and a screenshot at 390 and 1440; commands and exit codes; commit hash on `agent/eng`; preview running on port 4330 |
| Independent reviewer | QAS (criteria 1 to 4 and 13), UXR (5 to 12, rescore) |
| Review outcome | pending |

## Steps

1. Work in `.worktrees/eng` on `agent/eng`. A0 has merged main into it, so both review files and the UXR screenshots are there.
2. Read both reviews in full before editing. The QAS "Removed disclosure ledger" marks each loss in bold as **Lost**; restore only those QAS asks for in its four findings, not every removed sentence.
3. Keep the page short: it is 9.17 phone screens now and should stay under 10.
4. This task comes before T-DT-07. When the handoff is written, return to T-DT-07.

## Out of scope

- `mobile/`, the version number, deployment.
