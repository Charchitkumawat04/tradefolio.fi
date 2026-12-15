# App v0.2.0 evidence: T-PD-08 Group B, after the merge of agent/pay-mobile

## How these were taken

- **Device:** Android emulator only, 1344 × 2992 px.
  - Default density 480 dpi, which is 448 dp wide.
  - The 360 dp set uses `wm density 597`, which is 360 dp wide.
  - Density and font scale were reset to 480 dpi and 1.0 afterwards.
- **Build:** a development build from `agent/mobile` at the merge `72246da`, plus the dev-helper fix committed with this index. Metro ran with `CI=1`.
  - Shots 01–37 and 40 have `EXPO_PUBLIC_DIARY_PAYWALL=0`.
  - Shot 38 has `EXPO_PUBLIC_DIARY_PAYWALL=1`.
- **Session:** signed out (guest scope of the per-wallet store, T-PD-08 A1).
  - No wallet was connected, nothing was signed and no order was sent.
  - The physical phone was not used.
- **Data:** the plan was typed in on the emulator.
  - Its last saved values: capital $1,000.50, margin $1,000, loss limit $10 (pending until tomorrow; $1.50 today), 5 trades a day (pending; 3 today), stop 1%, target 2%, two rules.
  - The 21 diary trades are the dev check preview's **sample fixtures**, not orders. Their results are made up.
- **Gear button:** the grey gear is the Expo development menu button. It is not part of the app. In some shots it covers the top-right corner, e.g. "Journey 1" in 16.

## Screens

| # | File | Shows | Row |
|---|---|---|---|
| 01 | `01-diary-no-plan.png` | Diary before a plan: "Set limits to check and record paper trades." / "Following a plan can still mean a loss." | B4, B10 |
| 02 | `02-plan-empty-top.png` | Empty plan: "Trading capital (USD)", "Available to trade (optional)" with "Empty means all of your capital.", "Monthly target · optional, not checked" | B5, B10 |
| 03 | `03-plan-save-names-blocker.png` | Save with blanks: footer "To save: Trading capital. Enter a number." and the field error | B5 |
| 04 | `04-plan-normalised-amount.png` | Typed "1,000.50" accepted; "100" shows "Saves as $100.00" | B1 |
| 05 | `05-plan-decimal-comma-refused.png` | "1,50" in the loss limit is refused, with "Use a point for cents, like 1.50." (not read as $150). "Hard limits · orders blocked". Mode line replaced by "Paper orders: 1× long only, regardless of mode, leverage or market." | B1, B10 |
| 06 | `06-plan-limits-and-day-line.png` | "Loss limit at the stop, before fees", "0.1% of capital", day line "3 × $1.50 = $4.50 (0.4% of capital) at the stop, before fees." | B3, B10 |
| 07 | `07-plan-exit-pair.png` | "Exit (% from entry)": stop and target side by side, both optional; reward to risk; loss at the stop before fees | B5, B7, B10 |
| 08 | `08-plan-hours.png` | "When I trade" with "Hours · phone time (GMT…)"; coin rows as switches | B6, B10 |
| 09 | `09-plan-rules-actions-below.png` | "Yes/no rules"; each rule at full width with its 48 dp up, down and delete actions below | B6, B7, B10 |
| 10 | `10-plan-saved-banner.png` | "Saved · v2 · 15 Dec 2026." | B10 |
| 11 | `11-diary-plan-no-trades.png` | Diary with a plan and no trades: "Choose a current signal in Discover to place a paper trade." | B10 (UXR P3.1) |
| 12 | `12-check-follows-reason-missing.png` | Check preview: rows with the loss row "Loss limit at the stop, before fees"; "Tick rules followed" | B3, B10 |
| 13 | `13-check-count-untrusted-and-dev-links.png` | "Why this trade? (required)", "Review plan break" (outlined), "Add a reason to continue."; above them EL3's "Could not check today's trades" (A4), since nothing is signed in | B5, B6 |
| 14 | `14-check-hard-limit.png` | $2,500: "above your $100.00 position size", "$25.00 at this signal's stop, above your $1.50 limit." | B3 |
| 15 | `15-paywall-off-pay-link-redirects.png` | With the flag off, the dev link to `/play/pay` lands on Play | T-PD-10 |
| 16 | `16-diary-with-trades-grid.png` | 70% (14 of 20); grid "After costs" over "Profit" / "Loss or flat"; one unopened block offered as "Open trades 1 to 20"; "Summary, trades 1 to 20 · Not opened" | B8, B11 |
| 17 | `17-diary-summary-rows-and-list.png` | "Next summary: 20 more closes"; the trade list | B10 |
| 18 | `18-summary-block-1-20.png` | "Journey 1, trades 1 to 20", exact date range, grid | B8, B11 |
| 19 | `19-summary-checks-broken.png` | "Checks broken · multiple per trade", each rule by its stable id; "+$26.55 after costs"; "Twenty trades are too few to show whether a setup works." kept | B10, B11 |
| 20 | `20-diary-summary-seen.png` | After opening it, the block is no longer "Not opened" | B8 |
| 21 | `21-entry-broke-profit.png` | Entry: Process "Broke the plan" and Result "+$9.25 after costs", separately; "Rule 1 missed."; no verdict sentence | B4 |
| 22 | `22-entry-checks-override-line.png` | "Override confirmed · plan v4"; checks at entry; the full signal notice | B10 |
| 23 | `23-profile-top-wallet.png` | Profile signed out: "Connect wallet", "Network settings". No "Plan and diary" row while the flag is off. | T-PD-10 |
| 24 | `24-profile-delete-local-data-row.png` | Row "Delete local data", detail "Plan, diary, preferences, challenges, onboarding" | B9 |
| 25 | `25-profile-delete-local-data-alert.png` | Alert leads with "Deletes this phone's plan and diary permanently." and keeps the T-PD-07 facts. Buttons Cancel / "Delete local data". **Cancelled, not confirmed.** | B9 |
| 26 | `26-wallet-network-settings.png` | Wallet network settings (reachable without a wallet) | wallet screens |
| 28 | `28-play-paper-portfolio-signed-out.png` | Paper portfolio signed out: sign-in with wallet, costs and how a paper trade moves | wallet screens |
| 38 | `38-paywall-on-signed-out.png` | Flag on, signed out: the shortened paywall lines; the no-profit caution, the ungraded-without-a-plan line and the Solana fee are kept | B10 |

## 360 dp set (B7, UXR P2.2)

| # | File | Font scale | Shows |
|---|---|---|---|
| 30 | `30-360dp-fs10-exit-keyboard.png` | 1.0 | Keyboard open on Stop loss. The pair still fits side by side (each ≥ 150 dp). Pending-limit note visible. |
| 31 | `31-360dp-fs10-rules-keyboard.png` | 1.0 | Keyboard open on Rule 1. Full width, actions below, nothing clipped. |
| 32 | `32-360dp-fs10-hours-pair.png` | 1.0 | From / To side by side (each ≥ 130 dp) |
| 33 | `33-360dp-fs13-diary.png` | 1.3 | Diary |
| 34 | `34-360dp-fs13-exit-keyboard.png` | 1.3 | Keyboard open on Stop loss. The pair stacks, one per row. |
| 35 | `35-360dp-fs13-rules-keyboard.png` | 1.3 | Keyboard open on Rule 1. The text wraps inside the field. |
| 36 | `36-360dp-fs13-hours-pair.png` | 1.3 | From / To stacked |
| 37 | `37-360dp-fs13-check-heading.png` | 1.3 | "Check against my plan" and "My plan" on one row; chips wrap; row text wraps |
| 40 | `40-360dp-fs13-discover-title-breaks.png` | 1.3 | **Observation outside Group B:** the Discover heading breaks mid-word ("Discove / r") at 360 dp and 1.3. Not changed here. |

## Not captured, and why

- **Hard-limit banner and the break alert.** Not signed in, EL3's untrusted-count block (A4) shows instead of the outcome banner. Their wording is covered by `check.test.ts`.
- **Saved banner with a loosened limit.** The banner had gone before the capture. Its wording is covered by `plan.test.ts` "savedBanner…". The pending note itself is visible in 30 and 34.
- **"How fills work" on the real order card.** No signal was current ("This signal is over"), and the card needs a signed-in wallet.
- **Earlier journeys.** One journey exists on this emulator, so the row is hidden by design. The logic is covered by `diary.test.ts` "B8…".
- **Wallet connection, sign-in and payment screens.** These need a connected wallet. Not attempted, by rule.
