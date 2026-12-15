# T-PD-01: My plan, the pre-trade check and the diary (emulator screenshots)

Emulator `emulator-5554` (1344×2992, 480 dpi, so 448×997 dp), development build of 0.2.0 on Metro, live API
(`tradefolio-api.tradefolio-backend.workers.dev`), 15 Dec 2026 between 07:00 and 07:20 phone time (GMT+5:30), that is
01:30 to 01:50 UTC. Every picture was looked at. The round grey gear is the Expo development menu button: it exists only
in a development build (in 06, 14 and 14b it covers part of "Journey 1").

**Two honest limits on these pictures.**

1. **No signal was current** during capture (the newest was 14 Dec, already over), and the emulator is not signed in, so
   the real order card shows "This signal is over" and no real paper order could be placed. The check (07 to 13, 23,
   24) is therefore shown on the **development-only check preview** (`diary/check-preview`, wrapped in `DevOnly`, so a
   release build redirects it away): the same `usePlanCheck` hook and components the order card uses, on a sample SOL
   signal with a 1.0% stop and 2.0% target. Its button sends nothing.
2. Files marked **`sample-data`** show **21 made-up sample trades** added by the preview's development-only button
   (`sample-diary.ts`). Their rows, rules and labels come from the real check logic on the saved plan; the sizes and
   results are a fixed made-up pattern. They have no server order. They were deleted afterwards with Clear local data (21).

| File | Screen and state | What to look at |
|---|---|---|
| `01-diary-no-plan.png` | Diary tab, no plan (b).7 | Fourth tab "Diary" with `notebook-pen`; "Write your plan first", body, "Write my plan", the line "A good trade here means one that followed your plan. It can still lose." No journey tag (no plan yet). |
| `02-plan-empty-top.png` | My plan, empty | Intro line; Capital group (Trading capital, Available to trade, Monthly target optional); Position (Spot / Isolated / Cross; leverage fixed at 1 for Spot); sticky "Save plan" disabled with the hint line. |
| `03-plan-empty-coins-rules.png` | My plan, empty, lower half | Per-coin switch, Spot / Perp, Any time / Set hours; "My rules" empty with "Add a rule"; the one 1× line ("Paper trades stay 1×, long only…"); "Saved on this phone only. Nothing here is sent to our server." |
| `04-plan-figures-and-limits.png` | My plan, filled | Arithmetic as facts, no advice: position size $500.00 (margin × leverage), reward to risk 2.0 to 1, loss at the stop $5.00 before fees, 1.0% of capital, the day's worst case $30.00, 3.0%. |
| `05-plan-saved-banner.png` | My plan, saved | Banner "Plan saved. Version 3, 15 Dec 2026. The looser limit starts tomorrow; today's stays at 3 trades." (trades raised from 3 to 5 the same day: the looser limit waits for tomorrow). |
| `05b-plan-reopened-saved-values.png` | My plan reopened | The saved values come back from the phone; reserve fact "Kept in reserve: $400.00, 40.0% of capital." Save disabled (nothing changed). |
| `06-diary-plan-no-trades.png` | Diary tab, plan, no trades | "My plan · Version 3"; "Today 0 of 3 trades" (today's limit, not the looser one); "Journey 1" in the AppBar (j).4; "No trades in your diary yet." and "Browse signals". |
| `07-check-follows.png` | Check, $500, no reason yet | "Check against my plan" with "My plan"; four rows with `circle-check` (Size, Loss at the stop, Trades today, My hours); "Why this trade?"; the button stays off until one line is written; "Follows my plan." |
| `08-check-follows-ready.png` | Check, reason written | "Place paper order · $500" enabled, primary. |
| `09-check-breaks.png` | Check, $1,000 | Size `triangle-alert` "above your $500.00 position size"; button becomes secondary "This breaks my plan"; line "Does not match: size." |
| `10-check-breaks-alert.png` | The confirmation | "Place a trade that breaks your plan?" with Go back / Place it anyway. |
| `11-check-hard-limit.png` | Check, $2,500 | Loss at the stop `octagon-x` "$25.00 … above your $10.00 limit"; error banner "Past your loss limit … Sizes up to $1,000.00 stay within it."; the button is off and has no override. |
| `12-plan-rules.png` | My plan, two rules | Numbered rules with move up / move down / remove (44×48 dp each), "Add a rule". |
| `13-check-with-rules.png` | Check with rules | "My rules / Tick each rule this trade follows."; rule 1 ticked, rule 2 not; the outcome becomes "This breaks my plan", "Does not match: 1 rule." |
| `14-diary-with-trades-sample-data.png` | Diary tab, 21 trades (sample) | Process score "60%" / "12 of 20 closed trades followed the plan."; the four cells (Profit / Loss columns; mint top row, grey bottom row, same look for both columns); the rows sentence; the "20 trades closed" Note with "Open summary". |
| `14b-diary-summary-seen-sample-data.png` | Diary tab after opening the summary | The Note becomes a Row "Last 20 trades · Trades 1 to 20"; "Summary after 40 closed trades. 20 to go." |
| `15-diary-trades-list-sample-data.png` | Trades list (sample) | Newest first; "ETH · 14 Dec, 07:13" in local time; process icon and label; the result on its own line ("Open", "Result: +$4.30 after costs"). Process and result are never joined. |
| `16-entry-broke-profit-sample-data.png` | One entry, broke the plan, profit (sample) | "Journey 1 · Placed 11 Dec 2026, 07:13 · $500.00"; the Note "A broken plan that paid"; Process and Result as two rows; the reason in quotes; "You confirmed "This breaks my plan" before placing it."; checks at entry with the unticked rule; "Checked against version 4 of my plan." |
| `17-entry-checks-signal-sample-data.png` | Same entry, foot | "The signal" row and the full notice. No grade line here because the sample signal id is not a real signal; a real entry shows the signal's GradeLine above the notice. No "The trade" rows because a sample has no server order. |
| `18-summary-sample-data.png` | 20-trade summary (sample) | "Journey 1, trades 1 to 20", dates; "12 of 20 followed the plan."; the four cells for these 20; "Checks you broke" most often first (Size 4, Rule 1 3, Rule 2 3); "Result of the 20" last and small, `ink`; "Twenty trades are too few…"; "Counted from your diary. Nothing here is an estimate." |
| `20-entry-open-sample-data.png` | One entry, still open (sample) | No panel; the line "Followed the plan. The result is not in yet, and it will not change this."; Result "Open". |
| `21-profile-clear-data-alert.png` | Profile, Clear local data | The alert now ends "This also deletes your plan and your diary from this phone." (b).8. Footer "tradefolio.fi v0.2.0". Confirmed after this picture. |
| `22-diary-after-clear.png` | Diary tab after Clear | Plan and diary gone: back to "Write your plan first". |
| `23-check-plan-offer-no-plan.png` | Check preview, no plan | (c).7 offer, once: "Hold your trades to a plan", "Write my plan", "Not now"; no check rows and the button works as before. |
| `24-check-offer-dismissed.png` | After "Not now" | The offer is gone for good; the card is the plain card. |
| `25-paywall-on-signed-out.png` | `EXPO_PUBLIC_DIARY_PAYWALL=1`, signed out | (e).1: "A plan you are held to", the three lines, then sign-in ("Access goes with the wallet that pays, so sign in first."). No price is typed in the app. With the flag off (all other pictures) the plan and diary are open. |

Not pictured: the real order card with the check on a current signal while signed in (no current signal, no session on
the emulator; never signing anything here), the "Waiting for the order's answer" state, and an entry's "The trade" rows
from a real closed paper order. The logic behind them is covered by `check.test.ts` and `diary.test.ts`.
