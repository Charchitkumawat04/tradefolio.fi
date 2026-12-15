# Floating glass tab bar (T-PD-11): evidence

## How these were taken

- **Device:** Android emulator (arm64, Android 12 or later), 1344 × 2992 px.
  - 448 dp is the default 480 dpi.
  - 360 dp is `wm density 597`.
  - Font scale was 1.0 except in 13 and 14 (1.3).
  - Density and font scale were reset afterwards.
- **Build:** a development build with `expo-blur` ~58.0.6 compiled in, from `agent/mobile` at the T-PD-11 commit.
  - `EXPO_PUBLIC_DIARY_PAYWALL=0`.
  - The emulator has reduced motion on, so the pill appears without its spring here.
- **Session:** signed out. No wallet, no signing, no order. The physical phone was not used.
- **Diary data:** the dev check preview's sample trades from T-PD-08.
- **Gear button:** the grey gear at the top right is the Expo development menu, not part of the app.

## Shots

| # | File | Width | Shows |
|---|---|---|---|
| 01 | `01-448-discover-list.png` | 448 dp | Discover; the signal list scrolls under the bar. The row divider and text are blurred behind the glass. |
| 02 | `02-448-discover-chart.png` | 448 dp | SOL chart screen. At 448 dp the chart cannot reach the bar, so the overlay chips and legend pass under it. |
| 03 | `03-448-play.png` | 448 dp | Play: challenge chart and actions above the bar |
| 04 | `04-448-diary-list.png` | 448 dp | Diary: the trade list under the bar |
| 05 | `05-448-profile.png` | 448 dp | Profile |
| 06 | `06-360-discover-list.png` | 360 dp | Discover list |
| 07 | `07-360-discover-chart.png` | 360 dp | The SOL chart's lower edge and date axis under the bar; labels stay readable |
| 08 | `08-360-play.png` | 360 dp | Play |
| 09 | `09-360-diary-list.png` | 360 dp | Diary list |
| 10 | `10-360-diary-end-padding.png` | 360 dp | End of the Diary: the last row and the footnote clear the bar |
| 11 | `11-360-profile.png` | 360 dp | Profile |
| 12 | `12-360-profile-end-padding.png` | 360 dp | End of Profile: the version line clears the bar |
| 13 | `13-360-fs13-diary.png` | 360 dp, 1.3 | Labels at font scale 1.3 still fit on one line |
| 14 | `14-360-fs13-plan-footer-above-bar.png` | 360 dp, 1.3 | My plan: the pinned "Save plan" footer sits above the bar, not under it |

## What to look for

- **Selected state:**
  - the filled icon against the outline icons;
  - the green-tint pill;
  - the label in Instrument Sans 600 against 500.
- **Readability:** the bar stays readable over white rows, a candle chart and coloured coin marks.
- **Size:** each of the four targets is about a quarter of the bar, at least 76 dp wide at 360 dp, and 52 dp or more tall.

## Not shown

- **The solid fallback** (reduce transparency on iOS, high-contrast text on Android, Android below 12). The emulator has none of these on.
- **The spring.** Reduced motion is on in this emulator. Both paths are pinned in `src/ui/tab-bar.test.ts`.
- **Blur over the TradingView chart.** The chart is a WebView, and expo-blur's Android blur may not sample WebView pixels. In 07 the bar shows its veil over the chart's lower edge; the labels stay readable either way.
