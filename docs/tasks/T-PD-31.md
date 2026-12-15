# T-PD-31 · "AI Coach" name, first-run tour, launcher name and icon

Owner: DL (`agent/design`). Hard stop 01:30 IST. Start: merge `agent/mobile`. Do not touch `features/paper`, `features/discipline`, `features/capital`, `features/coach/*.ts` logic (others are editing them); in `features/coach` change visible labels only.

## 1. Rename
Every visible "Coach" label, title and accessibility label becomes "AI Coach" (diary row, screen title, notifications if any). Route names stay.

## 2. First-run tour (after Folio)
After `/welcome` finishes (either button), show five callouts, one at a time, each a small card with an arrow pointing at the real control, a dimmed backdrop, "Next" and "Skip tour", and a "1 of 5" counter. Flag `tour.v1.done`. Replay from Profile → "App tour". Reduce-motion: no animation. Screen readers: each callout is announced and focus moves to it.
1. Discover tab: "Discover" · "Rule triggers on hourly candles for SOL, BTC and ETH. Each one says what the test found."
2. Play tab: "Learn" · "Eight short lessons on real past charts."
3. Paper portfolio switch: "Paper trade" · "Practise long or short with virtual money. Your plan is checked before every order."
4. Trading diary tab: "Trading diary" · "Your plan, every trade and the AI Coach live here."
5. Bell and profile buttons: "Alerts and profile" · "Fills and limits show up under the bell. Settings, roadmap and this tour are under the profile."
If a target is not on screen, navigate to its tab first. Skipping or finishing lands on Discover.

## 3. Launcher name and icon
1. The name under the launcher icon is exactly "Trade Folio" (`app.json` `name`, and note in the handoff that A0 must also set `app_name` in the git-ignored `android/app/src/main/res/values/strings.xml`). Package id, scheme and in-app wording "tradefolio.fi" do not change.
2. Icon: a rounded-square in our brand green with a white rising zig-zag arrow (up and to the right, arrowhead at the top right), as in the founder's reference (image supplied to DL by A0). Draw it as our own SVG; export the adaptive foreground, background, monochrome and legacy icons at the sizes the project already uses (`brand-assets`, `mobile/assets`). List in the handoff which files under the git-ignored `android/` folder A0 must regenerate or copy.

## Done when
tsc, lint, vitest pass. Commit on `agent/design`. Handoff `docs/handoffs/T-PD-31.md`. Report one line starting with FIXED and the sha.
