# T-PD-23 · Discover as cards, profile button top right, expanding navigation pill

Owner: DL (`agent/design`). App only. Founder request, 2026-12-15. The founder attached a screenshot of another app as a reference for the pattern. Copy the pattern only: no assets, icons, names or text from that app.

Start: in `.worktrees/design`, merge `agent/mobile` (head `a066227`).

## 1. Navigation bar

1. Three tabs only: Discover, Play, Trading diary. Remove Profile from the bar.
2. Rename the tab label "Diary" to "Trading diary" everywhere it is shown as the tab or page title. Accessibility labels follow.
3. Keep the floating white pill. Inactive tabs show the icon only. The active tab expands into a filled green pill with icon and label side by side.
4. Animate the change: width and label opacity, about 220 ms, ease out. With reduce-motion on, switch without animation.
5. Each tab keeps a touch target of at least 48 dp and an accessibility label with its full name, also when the label is hidden.
6. Tab re-press still pops to the tab root (behaviour from `569bbd1`).
7. Bottom content padding still clears the bar; pinned commit buttons stay above it (`21e859c`).

## 2. Profile button

1. A green circle button, 44 dp visible and 48 dp target, at the top right of the root screen of each tab, on the same row as the page title. Person icon. Accessibility label "Profile".
2. It opens the existing Profile screens (all of them stay reachable, including About and "The 8 paradoxes"). Back returns to the tab it was opened from.
3. Deep links and any code that navigated to the Profile tab keep working.

## 3. Discover screen

Restyle to the reference pattern. Keep every fact, number, notice and action now on Discover. Do not add data or claims.

1. Light neutral page background. Large bold page title at the top left, profile button at the top right.
2. Sections: a short heading, one line of description under it, then cards.
3. Cards: white, radius about 24 dp, soft shadow, no border. Two-column grid for short figures; full width where the content needs it (charts, signals, long notices).
4. Card content order: small label at the top, large bold value lower in the card, one small muted line under the value.
5. Coins (SOL, BTC, ETH) as cards with price as the large value and the change as the small line. Signals as cards. Keep the per-signal notice "Historical research, not financial advice." exactly.
6. Use existing design tokens and the existing green. Text contrast at least 4.5:1.
7. Loading, empty, stale-data and error states keep working, in the same card style.

## 4. Onboarding

1. Confirm `/welcome` still opens on first launch (flag `onboarding.v1.done` unset) and that it is reachable from Profile → About → "The 8 paradoxes" through the new profile button.
2. The welcome flow shows no tab bar and no profile button.

## Done when

`npx tsc --noEmit`, lint and vitest pass in `mobile/`. Update tests that assert the tab count, the "Diary" label or Profile-tab navigation; delete none without a replacement. Commit on `agent/design`. Write `docs/handoffs/T-PD-23.md` listing changed files and anything not done.
