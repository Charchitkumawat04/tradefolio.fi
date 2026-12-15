# T-PD-26 · Paper profit and loss ring, trade cards, in-app notifications

Owner: EL3 (`agent/pay-mobile`). App only. Start: merge `agent/mobile` (`5457558`), then `main`. When DL's commit "T-PD-25 primitives" appears on `agent/design`, merge it and use `Card`, `StatCard`, `SectionHeader`, `CircleButton`. Until then build with existing primitives.

Paper trading uses virtual money. Never write "profit" without "paper" near it. No claim about skill or future results.

## 1. Paper portfolio summary
1. A ring at the top. Centre: net paper result in USD for the current journey, sign shown, label "Net paper result", small line "Journey {n}". Segments: sum of winning closed trades (green) against sum of losing closed trades (red, absolute). No closed trades: empty grey ring and "No closed paper trades yet."
2. Under it four `StatCard`s in two columns: "Paper balance", "Closed trades" ({wins} won · {losses} lost), "Largest loss", "Fees paid".
3. Colour is never the only signal: every figure carries + or −.

## 2. Trade cards
One card per paper trade, newest first, grouped by UTC day with a day total. Card: market icon, side and leverage ("Long 1×"), entry price → exit price (or "Open", "Pending"), time range UTC; large result (+/− USD and %); small line with how it closed (target, stop, time limit, liquidated, closed by hand, cancelled); a bar showing where the exit sat between stop and target. Tap opens the existing detail.
Read `side` and `leverage` from the API if present; default long and 1.

## 3. In-app notifications
1. `features/notifications`: a local list (persisted, max 100) built from state the app already fetches: paper order filled, stop hit, target hit, time limit closed, liquidated, order cancelled, daily trade limit reached, loss limit reached, plan access expires in 3 days, plan access expired, restart receipt held. One entry per event, de-duplicated by event id.
2. A bell `CircleButton` left of the profile button on each tab root, with an unread dot and accessibility label "Notifications, {n} unread".
3. Screen `/notifications`: cards, newest first, title, one line, UTC time, tap goes to the related screen. "Mark all read". Empty: "Nothing yet."
4. No push, no permission prompt, no background work. Events appear when the app fetches.

## Done when
tsc, lint, vitest pass, with tests for the ring sums, grouping and de-duplication. Commit on `agent/pay-mobile`. Handoff `docs/handoffs/T-PD-26.md`.
