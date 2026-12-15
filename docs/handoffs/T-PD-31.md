# Handoff T-PD-31: "AI Coach" name, first-run tour, launcher name and icon

Owner: DL. Branch `agent/design`, after merging `agent/mobile` and then `main` (`b769ece`). Written 2026-12-15 19:23 UTC. Not merged to `main`, not pushed, not deployed.

**Nothing here has been seen running.** No emulator was attached (`adb devices`: 0 emulators at 19:21 UTC), and I do not use the physical phone. tsc, lint and the tests pass and the Android bundle builds. The tour's placement on a real screen, and the icon in a launcher, are unverified. What to check first is under "Not run on a device".

## Summary

1. **"AI Coach".** The diary row, the screen title, the chat bubbles' accessibility label, the input's accessibility label and the "not switched on" line all say "AI Coach". The route is still `/diary/coach`. Notifications had no coach wording.
2. **First-run tour.** Five callouts, one at a time, with the packet's words. Each is a small white card with an arrow, pointing at the real control, which shows through a rounded hole in a dimmed backdrop. "Next" and "Skip tour", and a "1 of 5" counter.
3. **Launcher.** `app.json` `name` is "Trade Folio". The icon is our own drawing: a white rising zig-zag arrow, head at the top right, on the brand green.

## How the tour works

- **Start:** after either button of the last `/welcome` screen, on a first run, if the tour has not been finished or skipped on this device. Skip on the introduction starts no tour. A replay of the introduction from Profile starts no tour.
- **Replay:** Profile, About, "App tour".
- **Targets:** the Discover, Play and Trading diary tabs, the Learn / Paper portfolio switch on Play, and the bell and profile buttons together. Each control registers itself; the overlay measures it on screen.
- **Tab changes:** the first callout brings Discover to the front, the third brings Play. The others point at controls that every tab root shows.
- **End:** finishing, "Skip tour" and Android back all set the flag and land on Discover.
- **Flag:** `tourV1Done` in the device store (the packet's `tour.v1.done`). "Clear data" resets it with everything else.
- **If a control cannot be found** within about 2 seconds, the callout shows centred with no arrow, so the tour never gets stuck.
- **Reduce motion:** the callout appears with no fade.
- **Screen readers:** focus moves to each callout, which reads its title, its text and "n of 5". The app under the tour is hidden from the screen reader while a callout shows.
- **Touches:** the backdrop takes every touch, so nothing under the tour can be pressed.

## Decisions A0 should know

1. **"Start with Learn" now lands on Discover on a first run,** because the tour follows it and the packet says the tour ends on Discover. It still opens Play's Learn view whenever the tour does not run. If the founder wants Learn after the tour, it is a one-line change.
2. **The last callout's button says "Done",** not "Next", because there is no next callout.
3. **One line changed in `features/discipline/diary-screen.tsx`** (the row label "Coach" to "AI Coach"), although the packet says not to touch that folder. The packet also names the diary row, and the label lives only there. Nothing else in `features/discipline`, `features/paper` or `features/capital` was edited.
4. **In `features/coach`:** `COACH_TITLE`, the "not switched on" sentence and two accessibility labels. No logic. `coach.test.ts` had the old sentence pinned; that one string was updated.
5. **Icon green is `#0E5C48`** (`color.brand`); the earlier icon used `#0D4F3E`. `app.json` `adaptiveIcon.backgroundColor` was changed to match.
6. **Profile's foot line** read the name from `app.json`, so it would have become "Trade Folio v0.2.0". It now says "tradefolio.fi" directly, as the packet asks for in-app wording.
7. **Splash image not remade.** The packet lists the icon layers only. The splash still shows the earlier rising line.

## What A0 must do in the git-ignored `android/` folder

Easiest: run `npx expo prebuild --platform android` in `mobile/` (add `--clean` only if you accept it rebuilding the folder), which regenerates everything below from `app.json` and `mobile/assets/images/`. To do it by hand instead, under `mobile/android/app/src/main/res/`:

| File | Change |
|---|---|
| `values/strings.xml` | `app_name` to `Trade Folio` |
| `values/colors.xml` | `iconBackground` to `#0E5C48` |
| `mipmap-mdpi`, `-hdpi`, `-xhdpi`, `-xxhdpi`, `-xxxhdpi` / `ic_launcher_foreground.webp` | From `mobile/assets/images/android-icon-foreground.png` |
| same five folders / `ic_launcher_background.webp` | From `android-icon-background.png` |
| same five folders / `ic_launcher_monochrome.webp` | From `android-icon-monochrome.png` |
| same five folders / `ic_launcher.webp`, `ic_launcher_round.webp` | The legacy icons: foreground over background, square and round |
| `mipmap-anydpi-v26/ic_launcher.xml`, `ic_launcher_round.xml` | No change |

The package id (`fi.tradefolio.app`), the scheme (`tradefolio`) and the wallet-facing name (`tradefolio.fi`) are unchanged. I read the file list from `.worktrees/mobile` and changed nothing there.

## Changed files

Under `mobile/` unless a full path is given. Files marked new are mine; the others belong to the Engineering Lead or another worker.

| File | Change |
|---|---|
| `src/features/tour/tour.ts` (new) | The five steps, labels, start rule, hole and callout arithmetic |
| `src/features/tour/tour-store.ts` (new) | Which callout shows; sets the flag |
| `src/features/tour/tour-overlay.tsx` (new) | Backdrop, hole, card, arrow, focus, back button |
| `src/features/tour/tour.test.ts` (new) | 14 tests for all three parts of the packet |
| `src/ui/tour-target.ts` (new) | Controls register themselves; measured on screen |
| `src/app/(tabs)/_layout.tsx` | Mounts the overlay; hides the app from screen readers during the tour |
| `src/ui/tab-bar.tsx`, `src/ui/primitives.tsx`, `src/features/play/play-screen.tsx` | The targets |
| `src/features/local/local-store.ts` | `tourV1Done` |
| `src/features/onboarding/paradox-screen.tsx` | Starts the tour |
| `src/features/profile/profile-screen.tsx` | "App tour" row; foot line name |
| `src/features/coach/coach.ts`, `coach-screen.tsx`, `coach.test.ts`, `src/app/(tabs)/diary/_layout.tsx`, `src/features/discipline/diary-screen.tsx` | "AI Coach" |
| `app.json` | `name`, adaptive icon background colour |
| `assets/images/icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `favicon.png` | The new icon, at the sizes already used |
| `docs/design/brand-assets/make/build_icon.py` (new) | Draws the SVG masters and the PNG files; Python only |
| `docs/design/brand-assets/source/*.svg` (not `splash.svg`), `docs/design/brand-assets/*.png` (not `splash-icon.png`, `proof.png`), `README.md` | The new masters and a note |

## Commands and results

Run in `mobile/`, 2026-12-15 19:21 UTC.

| Command | Exit | Result |
|---|---|---|
| `CI=1 npx tsc --noEmit` | 0 | no errors |
| `npx expo lint` | 0 | no errors, no warnings |
| `npx vitest run` | 0 | 99 files, 1,563 tests, all passed |
| `npx expo export --platform android --output-dir <scratch>` | 0 | bundle built |
| `python3 -I docs/design/brand-assets/make/build_icon.py` (repository root) | 0 | 4 SVG and 10 PNG files written |

## Measured evidence

- Icon: the arrow's ink box is 73 × 47 units. On the adaptive layer its furthest corner is 28.3 units from the centre; Android's safe circle allows 33.
- PNG headers, read in the test: 1024, 512, 512 and 432 px square, RGBA.
- I looked at `icon.png` and `android-icon-monochrome.png` as images: the arrow is centred, with round ends and the head at the top right.
- Tour arithmetic (hole, card side, arrow position, backdrop path) is tested on a 360 × 800 window and a 1000 px wide one.

## Not run on a device

Check these first:

1. **The hole lands on the control.** Positions are taken relative to the overlay, which should cancel a status-bar offset, but nobody has seen it.
2. **Step 3 after the tab change:** the switch is found once Play is laid out.
3. **TalkBack:** focus lands on the callout and cannot reach the app under it.
4. **The launcher:** name "Trade Folio" and the icon in round and rounded-square masks, and as a themed icon. This needs the `android/` changes above.

## Blockers

None.

## Next dependency

A0: the `android/` changes above, then a build for the phone.
