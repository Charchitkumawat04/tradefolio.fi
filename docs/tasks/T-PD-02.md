# T-PD-02: Design of the plan, the pre-trade check, the diary and the paywall

| Field | Value |
|---|---|
| Task ID | T-PD-02 |
| Owner | DL |
| Objective | Give the Engineering Lead the screens and words for the discipline system, in the green simple style the founder accepted, fast enough to build today |
| Dependencies | `docs/product/DISCIPLINE_BRIEF.md`, `docs/tasks/T-PD-01.md`, `docs/design/SIMPLE_CHANGES.md`, the green simple mocks |
| Acceptance criteria | 1. `docs/design/PLAN_DIARY.md`, written in this order and committed after each part so the build never waits: (a) navigation: where the plan and the diary live in the three-tab app, or the case for a fourth tab, decided in one paragraph; (b) "My plan": field order, grouping, labels, helper lines, units, the computed lines, empty state; (c) the pre-trade check on the paper order sheet: the rows, the two hard limits, the "This breaks my plan" confirmation; (d) the diary entry, the four-cell process and result summary, the process score, the 20-trade summary; (e) the paywall: what a non-subscriber sees, the one sentence that says what 12 dollars a month buys, and the state while payment is not yet open; (f) the signed capital commitment: the one screen that asks for it and what it says about fees and funds. 2. Every string is in the document as final copy. Plain words; no promise of profit; "good trade" means "followed the plan"; a result is never called a success or a failure. 3. A table mapping each of the eight paradoxes to the screen element that serves it, and saying honestly where today's build does not serve it. 4. Parts (a) and (b) committed within 30 minutes of starting; (c) and (d) within 60. Text and simple ASCII layouts are enough; HTML mocks only if time is left. 5. After the Engineering Lead's handoff: a design check of the emulator screenshots in `docs/design/reviews/T-PD-01.md`. |
| Status | IN PROGRESS |
| Relevant files | `docs/design/`, `docs/handoffs/T-PD-02.md` |
| Evidence of completion | The document, commit hashes |
| Independent reviewer | UXR, on the built screens |
| Review outcome | pending |

## Out of scope

- Code. Website changes. The 15-minute timeframe, the model coach and exchange import, except as one "later" line each.
