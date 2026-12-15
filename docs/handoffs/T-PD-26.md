# Handoff T-PD-26 (app): paper result ring, trade cards, in-app notifications

Owner: EL3. Branch `agent/pay-mobile`, after merging `agent/mobile`, `main` (`d8a3750`) and `agent/design` (`11a3f5e`, "T-PD-25 primitives"). Not deployed, and not run on a device.

The founder's reference images were used for the pattern only: a ring with the figure in its centre, and cards grouped by day with a day total and a position bar. Nothing was copied.

## 1. Paper portfolio summary (`features/paper/`)

- **`trade-summary.ts`** (pure, tested) computes the ring and the four figures.
  - `ringSums`: sums winning and losing closed trades separately. It also gives won and lost counts and the largest loss. Open, pending and cancelled trades are left out, and so are closed trades without a result.
  - `ringFractions` gives the ring's two segments; `ringText` gives its words, including the accessibility label.
  - `summaryCards` builds "Paper balance", "Closed trades" ({won} won · {lost} lost), "Largest loss" and "Fees paid". Every result carries + or − (the minus is U+2212, as elsewhere).
- **`pnl-ring.tsx`** draws the ring with react-native-svg.
  - Green is the sum of winning closed trades and red is the sum of losing ones, starting at the top.
  - With no closed trades it is an empty grey ring that says "No closed paper trades yet."
  - The centre shows "Net paper result", the signed figure and "Journey {n}" (from `useJourney`). A legend under the ring gives "Won +$x" and "Lost −$y".
  - **Choice:** the centre figure is the net of closed trades (wins − losses), so the centre always matches the ring. The unrealised mark of open trades is in "Paper balance" ("+$x since the $10,000 start").
- **Layout (`paper-screen.tsx`, `PortfolioView`):** the ring, then four `StatCard`s in a `CardGrid`, then the trade cards. The old equity panel and its Cash/Realised/Fees row are replaced.

## 2. Trade cards

- **`trade-card.tsx`:** one `Card` per paper trade. It shows:
  - the market mark and "Long 1×";
  - entry → exit ("Open", "Pending", "Cancelled before it filled");
  - the UTC time range ("14:00 → 18:00 UTC", "Placed 14:00 UTC");
  - the large result with its sign, and the result as a % of margin;
  - how it closed: Target hit, Stop hit, Time limit, Liquidated, Closed by hand, Cancelled, Closed after a gap in the data;
  - a stop-to-target bar. A filled dot marks the exit; a hollow dot marks the fill while the trade is open.
- **Grouping:** newest first by placement time, grouped by UTC day ("Today", "Yesterday", "Tue, 15 Dec"). Each group has a `SectionHeader` with the day's closed total ("+$6.00 paper").
- **Side and leverage:** `side` and `leverage` are read when the API sends them (T-PD-27). Otherwise `direction` decides the side, then long; leverage defaults to 1. `exit_reason` matching `/^liquidat/i` reads as Liquidated.
  - The % uses `margin_micro_usd` if the API adds it, otherwise `notional_micro_usd`. At 1× the two are the same. **For EL2/A0:** if T-PD-27 changes what `notional_micro_usd` means for leveraged orders, this needs one line changed.
- **Tap:** opens `/play/trade/[id]` (new route, title "Paper trade"). It shows the existing order detail (`OrderRow`, with Cancel or Close), now exported as `PaperTradeDetail`.

## 3. In-app notifications (`features/notifications/`)

- **`events.ts`** (pure, tested) derives events from fetched state:
  - **Paper order events:** filled, stop hit, target hit, time limit closed, liquidated, order cancelled.
  - **Daily trade limit reached:** today's paper trades (`tradesToday`, local day) are at least the plan's `maxTradesPerDay`. At most one per day.
  - **Loss limit reached:** a closed paper trade lost at least the plan's `maxLossPerTradeUsd`. This is the only loss limit in the plan.
  - **Plan access ends in 3 days or less, and plan access ended:** keyed by `until`.
  - **Restart receipt held:** a refused restart on this phone that may have moved 5 USDC, keyed by its signature.
  - Each id is stable (`kind:orderId`, `trade-limit:dayStart`, and so on), so de-duplication is by id.
  - `mergeNotices` keeps the first entry and its read state, sorts newest first and keeps 100.
  - A manual close produces no notification, because it is not in the listed events.
- **`store-core.ts` / `store.ts`:** one list per wallet in its own MMKV instance (`tradefolio-notices`). Unreadable entries are dropped one by one.
  - **Choice:** the first sync for a wallet stores the existing history as read, so the first launch does not flag every past trade as new.
- **`notice-sync.tsx`** is mounted once in the tab layout.
  - It reads only the react-query cache (portfolio, subscription), the plan on this phone and the capital record. It never starts a fetch, so events appear when the app fetches.
  - It syncs only once the portfolio has been fetched.
  - There is no push, no permission prompt and no background work.
- **Bell:** `NotificationsButton` (`ui/primitives.tsx`) is a `CircleButton` with `bell` and a red dot when anything is unread. Its label is "Notifications, {n} unread".
  - `AppBar` puts it in the `PageHeader` right slot, before Profile, so it appears on every tab root.
  - The `bell` icon was added from lucide-static 1.80.0, and `icons.generated.ts` was regenerated (one line added).
- **`/notifications`** (root stack, native header "Notifications", sunk page):
  - cards, newest first: icon, unread dot, title, one line, "15 Dec 14:05 UTC";
  - a tap marks the card read and opens its screen (the trade, `/diary/plan`, `/profile/plan-access` or `/play/journey-commit`);
  - "Mark all read" is shown when anything is unread, and the empty state is "Nothing yet."

## Files outside my folders

Each is flagged for DL.
- `ui/primitives.tsx`: `NotificationsButton`, and the AppBar right slot. Merged with DL's T-PD-25 `PageHeader` and `CircleButton`; the conflict was resolved there.
- `ui/icons.generated.ts`, `assets/icons/lucide/bell.svg`.
- `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/(tabs)/play/_layout.tsx`.
- **Play's `Screen` surface.** It is still `paper` (white). The kit says cards stand on `sunk`, and DL owns the Play screen.

## Tests

- New `paper/trade-summary.test.ts` (12 tests): ring sums, the empty ring, signs, the four figures, side and leverage, card lines, the bar for long and short, and UTC day grouping with totals.
- New `notifications/events.test.ts` (14 tests): each event kind, stable ids, de-duplication with read state kept, the cap of 100, label and time, parsing, and the store (first sync read, relaunch, per wallet, mark all read).
- `ui/tab-bar.test.ts`: the AppBar assertion was updated, not deleted. It now checks the right slot holds the bell and then the profile button.
- Nothing was skipped.

## Checks

Commands in `mobile/`:
- `npx tsc --noEmit` exits 0.
- `npx expo lint` exits 0.
- `npx vitest run` exits 0: 95 files, 1479 tests.

## Left open

- No device or emulator run; layout not seen on a screen.
- The challenge-path restart hold (T-PD-22) is not persisted, so it raises no notification. The refused commit record does.
