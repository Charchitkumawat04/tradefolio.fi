# T-PD-02 handoff: design of the plan, the pre-trade check, the diary and the paywall

From DL to A0. Written 2026-12-15T01:17Z. Branch `agent/design`, not merged, not pushed.

## Summary

`docs/design/PLAN_DIARY.md` is complete for parts (a) to (f), with the paradox table, the three "later" lines and eight open questions. Every string in it is final copy. Layouts are text and ASCII; there are no HTML mocks and nothing was rendered.

Acceptance criteria 1 to 4 are met. Criterion 5 (a design check of the emulator screenshots in `docs/design/reviews/T-PD-01.md`) waits for the Engineering Lead's handoff.

## What the document decides

| Part | Decision |
|---|---|
| (a) | A fourth tab, "Diary", between Play and Profile. My plan is its first row. The check sits inside the paper order card. The paper portfolio stays in Play. |
| (b) | My plan: six groups (Capital, Position, Exit, Hard limits, When I trade, My rules), ten fields, computed lines, field errors, five fact lines, empty state. A new `Field` primitive. Reserve is computed, not typed. |
| (b).6 | A looser hard limit starts at the next midnight; a tighter one starts at once. This is new logic for T-PD-01, marked [M]. |
| (c) | Four computed rows (Size; Loss at the stop, hard; Trades today, hard; My hours), the rule ticks, a needed one-line reason. "This breaks my plan" is a Secondary button that opens a system alert whose default is "Go back". Hard limits have no override. |
| (d) | Diary tab, one entry, the four cells, the process score (a count below 5 closed trades, a per cent with its count from 5), the 20-trade summary. Profit and loss look the same everywhere. |
| (e) | Paywall, pay screen, three disabled reasons, eight states after the tap, the subscriber's view. Founder's facts used: 12 USDC, 30 days, no automatic renewal, to tradefolio.fi. The price is never typed into the app: the copy uses the backend's amount. |
| (f) | One screen on Play, Paper portfolio: amount, what is approved, the note word for word, ten states. "Reset portfolio" goes once capital is committed. |

Items marked **[M]** must be in today's build; items marked **[L]** can be left out if time is short.

## Changed files

- `docs/design/PLAN_DIARY.md` (new)
- `docs/handoffs/T-PD-02.md` (new)

Nothing under `mobile/`, `web/`, `backend/` or an A0-owned path was touched.

## Commits

| Commit | What | Committed (UTC) |
|---|---|---|
| `3dc0739` | (a) and (b) | about 01:11, 3 minutes after the start at 01:08 |
| `afe8dea` | (c) and (d) | 01:14 |
| `dbbed6b` | merge of `main` (updated brief, T-PD-04) | 01:15 |
| `56bceac` | (e), (f), paradox table, later lines, open questions | 01:16 |

The handoff itself is in the commit after these.

## Commands

| Command | Exit |
|---|---|
| `git log -1 --format='%h %s %cI'` | 0 |
| `git merge main -q -m "Merge branch 'main' into agent/design"` | 0, no conflict |
| `grep -n -i "win rate\|predict\|guarantee\|success\|failure\|failed\|unlock\|premium" docs/design/PLAN_DIARY.md` | 0; see below |
| `git add` and `git commit` three times | 0 each |

## Measured evidence

- The document is 968 lines.
- The word search found no "win rate", "prediction" or "guaranteed" in any string. "guarantee" appears once, inside the existing required notice quoted in a layout. "Success" appears only as the name of paradox 3 and in the rule that no title uses it. "failed" appears only in descriptions of states, never in a string the user sees.
- No string calls a result a success or a failure. Checked by reading the four entry titles, the list rows and the summary.

Nothing else was measured: no screen exists yet.

## Limitations

1. Text and ASCII only. No mock, no screenshot, no contrast or word-count measurement. The order card with the check will be far above the 70-word budget of `SIMPLE_CHANGES.md` 3.4; that budget does not fit a card that now holds the check, and I did not set a new one.
2. Written without seeing the Engineering Lead's code for T-PD-01: `agent/mobile` had no plan or diary code when I looked (`9b60735`). Names and field shapes may differ from what is already being built.
3. The capital range in (f) ("$100.00 to $100,000.00") is an example; the real range is the backend's.
4. Two icons are not in the vendored set: `notebook-pen` and `octagon-x`.
5. `DESIGN.md`, `MOBILE_IA.md`, `CONTENT_GUIDELINES.md` and `SIMPLE_CHANGES.md` still describe a three-tab app and an unchanged order card. Not updated: the packet does not ask for it and the build comes first.
6. QAS has not seen any of the new strings, nor the three word changes to existing risk copy on the order card ((c).1).
7. The process label rests on the user's own ticks; the app cannot verify a ticked rule. The paradox table says so.
8. The paywall says what the product does not do ("It does not make a trade profitable."). It does not repeat the research result of 0 of 24, because that figure is live data and must not be typed into copy.

## Open questions for A0 and the founder

In full in `PLAN_DIARY.md` section (i). The two that need the founder:

1. **Refunds.** No policy exists, so no screen mentions refunds, and "Payments are final" is not written anywhere.
2. **Who a payer writes to** when a payment was sent and the backend will not accept it. The app has no support address; the screen names none.

The others: whether the price can be read before sign-in; whether an early payment extends the end date; that a new user needs SOL before they can paper trade at all; the three word changes on the order card; whether the plan's capital and the paper capital should be one number; the fourth tab.

## Addition: the kill switch (2026-12-15, after the first handoff)

Founder's addition, from the brief's "Paper capital" section after merging `main` (`47915bd`). It is section (j) of `PLAN_DIARY.md`, placed after (f).

| Asked for | Where |
|---|---|
| Its entry in Profile | (j).1: a new section "Paper journey" with the row "Journey" and the Row "Kill switch" |
| The explanation and confirmation screen, final copy | (j).2: the journey's figures so far, four numbered consequences, what does not change, a tick box and the button "End journey 2". (j).3: the commitment for the next journey, as differences from (f) |
| Where the journey number appears | (j).4: paper portfolio, Diary tab, each entry, the 20-trade summary, the commitment screen and its note, Profile. (j).5: earlier journeys, read-only |

Decisions in it that the packets do not state:

1. **The journey ends only when the new note is confirmed.** The tick and the button open the commitment screen; cancelling in the wallet leaves the current journey running. This follows T-PD-03, where the backend closes the old journey when the new memo is verified.
2. **Today's trade count carries over a restart [M]**, so the kill switch is not a way round the daily limit.
3. **"Reset portfolio" goes for every account**, accounts from before today included.
4. The number shows from journey 1, not only after a restart.

Three open questions were added (9 to 11 in section (i)):

- **"Clear data" still deletes the diary from the phone**, where the diary lives. That removes a journey's entries, which the kill switch is meant to prevent; the backend keeps only the number and final figures. This one needs the founder.
- Nothing limits how often the kill switch is used, or stops it straight after a loss.
- I have not read how the backend's reset rule closes an open order, so the screen says only that open or waiting orders are closed.

Not measured or rendered, as with the rest. One more icon to add to the vendored set: `power`.

## Blockers

None.

## Next dependency

The Engineering Lead's T-PD-01 handoff with emulator screenshots in `docs/design/evidence/app-diary/`. I then write the design check in `docs/design/reviews/T-PD-01.md`.
