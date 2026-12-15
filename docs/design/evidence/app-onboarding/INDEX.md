# Mascot onboarding, the eight paradoxes (T-PD-19): evidence

## How these were taken

- **Device:** the Android emulator (arm64), 1344 × 2992 px.
  - 360 dp is `wm density 597`.
  - Font scale was 1.0 for `360-*` and 1.3 for `360-fs13-*`.
  - Density and font scale were reset afterwards.
- **Build:** the development build on the emulator, JavaScript from `agent/mobile` at 3faa545 (T-PD-19 steps 1 to 3), with `EXPO_PUBLIC_DIARY_PAYWALL=0`.
- **Driving:** adb only (uiautomator dump, input tap, screencap). The Maestro device server did not respond.
- **Device state:** signed out. No wallet, no signing, no order. The physical phone was not used.
- **Reduced motion:** on, on this emulator. So the bob, the bubble's fade-rise and the press scale are off in these shots, as the packet requires.
- **Gear button:** the grey gear at the top right is the Expo development menu, not part of the app. It sits over "Skip" in a development build only.

## Shots

| # | File | Shows |
|---|---|---|
| 1 | `360-01-welcome.png` | Screen 1: the hero in its radius-32 square, the bubble above it, "Let's go" pinned. Back is hidden on the first screen of the first run. |
| 2 | `360-02-question-chosen.png` | Screen 2 before Check: "Move the stop and hope" chosen; the button reads "Check". |
| 3 | `360-03-question-after-check.png` | Screen 2 after Check: Folio's answer in the bubble. The agreeing choice has a green tick; the chosen one has a neutral outline, not red. The button reads "Continue". |
| 4 | `360-05-process-over-outcome.png` | Screen 5 with no choice yet; Check is off. |
| 5 | `360-10-ready.png` | Screen 10: the small print under the bubble, "Start" pinned. |
| 6–10 | `360-fs13-*.png` | The same five at font scale 1.3. Nothing clips, and the button stays pinned. |
