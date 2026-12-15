# T-PD-16: paper trade without a live signal (EL3, branch agent/pay-mobile)

Packet: `docs/tasks/T-PD-16.md`.

**Merges first:**
- `main`: brought in the packet. It conflicted in `docs/handoffs/T-PD-13.md` (add/add). Both texts are kept: EL2's backend handoff first, then the app's under a `##` heading.
- `agent/mobile`: no conflicts.
- `npm ci` installed `expo-blur`, which `agent/mobile` added.
- After both merges: tsc 0, lint 0, vitest 79 files and 1272 tests.

## Commits

| Step | Commit | What |
| --- | --- | --- |
| 1 | `889c6b4` | `paper/own-idea.ts`: defaults, input parsing, validation, the price preview and the copy. `order-flow.ts` gets `placeOwnIdea`, and the shared front (`gate`) and tail (`saveThenPost`) are factored out of the signal path. |
| 2 | `19ebf07` | `discipline/subject.ts`: the plan check (`usePlanCheck`) and the diary entry take a trade subject, either a signal or an own idea. An own-idea diary entry says "Own idea", has no link to a signal page, shows the own-idea notice instead of the signal disclaimer, and skips the "this signal's stop is…" comparison. |
| 3 | `4fdbecf` | The `/play/new-trade` screen (`paper/new-trade-screen.tsx`), the route, `usePlaceOwnIdea`, and the Play screen opening on the portfolio when it gets `view=portfolio`. |
| 4 | `0309ce9` | Entry points: the Paper portfolio (primary button), the Diary with a plan and no trades (next-step sentence and a button), and the "This signal is over" panel (secondary button). |

## How it meets the packet

- **Fields:**
  - Market: segmented SOL / BTC / ETH. Default is the first market the plan allows, SOL without a plan.
  - Direction: fixed text "Long, 1×".
  - Size: the same chips as the signal card, with the same plan-based default (`useOrderSize`).
  - Stop % and Target %: defaults come from the plan's stop and take-profit when set. A value must be a whole number of basis points, from 0.01 to 99.99.
  - Time limit: 1 to 720 hours, default 24.
- **The same path as a signal order:**
  - Capital: the same capital gate.
  - Plan check: the same `usePlanCheck` (same rows, rules, required reason, break confirmation, blocking and wording) and the same send lock. The idempotency key is saved in the diary entry before the POST.
  - Order flow: the same lock, gate (wait, unreadable store, waiting order), fresh close, exact basis-point levels (`orderLevels`), save before the one POST, and lost-answer handling.
  - The order is sent with `setup_id: null`.
- **Prices:**
  - Stop and target are computed from the last hourly close (`api.candles(market, 5)`, the same source the signal path uses at the tap).
  - The screen shows "Levels are set from the last hourly close, $X. Your fill will differ.", plus the stop and target prices.
  - At the tap the close is fetched again. If a new close has come in, the order is refused before anything is saved or sent: "A new hourly close came in since you looked, so the levels changed. No order was placed. Check the new levels." This mirrors the A3 rule for a signal's exits.
- **Copy:**
  - The summary uses the signal card's sentences (virtual, 1× long, next hourly bar open, modelled slippage, fees on both sides).
  - The notice directly above the button is word for word.
  - The button reads "Place paper trade".
  - No profit language and no refund sentence.
- **After placing:** `router.dismissTo('/play?view=portfolio')`, where the pending order shows.

## Tests

- `own-idea.test.ts`, 13 tests: defaults, parsing, validation, the price maths (including the A05 float trap), and the copy.
- `order-flow.test.ts`, 5 tests:
  - `setup_id: null` body, with the record saved before the send;
  - blocked by a waiting order;
  - a moved close is refused;
  - a bad close, level, time limit or market is refused;
  - a lost answer keeps the record.
- `subject.test.ts`, 4 tests: the subjects, the "Own idea" diary entry, and the plan check grading an own idea's stop.
- Changed, not deleted:
  - `unavailable-panel.test.ts`: the new body and `offerOwnIdea`.
  - `plan.test.ts`: the Diary next-step sentence.
- In `own-idea.test.ts`, two summary assertions in my own new test were loosened after their first run ("next hourly bar opens"; "virtual" matched in any case).

**Checks:** tsc 0, lint 0, vitest 0 (81 files, 1294 tests).

## Not done, and choices to review

- No device run. The screen was type-checked and linted, not rendered.
- The portfolio row of an own-idea order shows no origin label. `orderOrigin` deliberately returns nothing for `setup_id: null`, because the app has always sent null for a signal without a setup id, so "Own idea" there would be a guess. The diary entry does say "Own idea".
- The form's defaults are read once, when the screen opens. If the plan is still loading at that moment, they fall back to SOL and empty stop and target.
- Changed text: the "This signal is over" body now reads "Discover has the current signals. You can also place a paper trade from your own idea." The Diary next-step sentence now also names "New paper trade".
