# T-PD-11 handoff: floating glass tab bar

**Owner:** EL (Claude Opus 5.5) · **Branch:** `agent/mobile` · **Status:** done, not pushed.

## What changed

**The bar** (`mobile/src/ui/tab-bar.tsx`)
- A floating, rounded glass bar: inset 16 dp from the sides, 8 dp above the gesture area.
- Glass: blur, a white veil for readability, a hairline edge, a lit top rim and a soft two-layer shadow.
- Four tabs: Discover, Play, Diary, Profile. Routes and order are unchanged.
- **Selected state, not by colour alone:** a filled icon against outline icons, a `brandTint` pill behind the icon, and the label in Instrument Sans 600 against 500.
  - The pill settles with a short spring (`motion.tabSpring`). Under reduced motion it appears at once.
- **Solid `paper` instead of glass** under:
  - reduce transparency (iOS);
  - high-contrast text (Android);
  - Android below 12 (no `dimezisBlurViewSdk31Plus`).
- **Accessibility:**
  - role `tablist` on the bar; role `tab`, label and selected state on each tab;
  - targets at least 48 × 52 dp, about 76 dp wide at 360 dp;
  - labels capped at 1.4× font scale; at 1.3 they fit.
- The bar hides while the keyboard is open, as `tabBarHideOnKeyboard` did.

**Wiring** (`mobile/src/app/(tabs)/_layout.tsx`)
- On Android, `expo-blur` blurs a `BlurTargetView` that must not contain the blur view. So:
  - the navigator sits inside the `BlurTargetView`;
  - the navigator's own `tabBar` renders a `Bridge` that only hands out `state`, `emitter` and `navigateToTab`;
  - the bar is drawn outside the target, over the screens.
- Tab presses emit the navigator's own `tabPress` and `tabLongPress` events, so a second tap still scrolls to the top or pops the stack.

**Room for the bar** (`mobile/src/ui/primitives.tsx`, `Screen`)
- The `TabBarSpace` context (bar height + lift + bottom inset; 0 while typing) is added to every screen's bottom padding.
- A pinned footer (for example "Save plan") is lifted above the bar.
- Every vertical scroller in the tabs is a `Screen`. The other ScrollViews are horizontal chip rows or the hour picker.

**Icons** (`mobile/src/assets/icons/tabs/`)
- Eight original SVGs: an outline and a filled form for each tab, 24 × 24, `currentColor`, 1.75 stroke.
- They go through the existing pipeline: `scripts/gen-icons.js` now also writes `TABS` into `icons.generated.ts`, with the same content check.
- Prettier reformatted the top of `gen-icons.js`; there is no logic change there.

**Fonts and tokens**
- Fonts are the landing page's (`web/src/main.css`: `--f-display` Instrument Sans, `--f-body` Inter).
  - Added `InstrumentSans-Medium` (500) from the already installed `@expo-google-fonts/instrument-sans` (SIL OFL 1.1, which allows embedding).
  - New tokens: `font.displayMedium`, `motion.tabSpring`, `glass.*`.

**Docs and tests**
- `DESIGN.md` §7.9 is rewritten for the new bar.
- New test `mobile/src/ui/tab-bar.test.ts` (6 tests): tab order and routes, icon pairs, accessibility props and 48 dp, the selected state by shape, reduced motion and the solid fallback, and screen padding and footer lift.

## Native dependency

- **Added `expo-blur` ~58.0.6**, the Expo package for SDK 58, with `npx expo install`.
- `expo-glass-effect` is only present as an `expo-router` dependency, and it is iOS 26 only, so it was not used.
- **Native rebuild required.** A build without it shows a red-box error for the missing native view.
  - The emulator dev client was rebuilt (arm64).
  - The release APK and the founder's phone need a new build.

## Checks

| Check | Result |
|---|---|
| `CI=1 npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0 |
| `npx vitest run` | exit 0; 73 files, 1151 passed (1145 before, plus 6) |

## Evidence

`docs/design/evidence/app-navbar/`: 14 PNGs plus `INDEX.md`.
- Shots: Discover (list and chart), Play, Diary and Profile at 448 dp and 360 dp; end-of-list padding; font scale 1.3 with the plan footer above the bar.
- Taken on the emulator only, signed out. Nothing was connected or signed, and the physical phone was not used.

## Open points

- The solid fallback was not seen on screen; it is covered by the test only.
- Blur over the TradingView chart (a WebView) may not sample WebView pixels on Android. The veil keeps labels readable regardless.
- The chart under the bar is in shot 07; on the signal screen the chart sits too high to reach the bar.
- Over the 40-minute time box by a few minutes, mostly on a wrong-ABI build (x86_64 first, the emulator is arm64).
