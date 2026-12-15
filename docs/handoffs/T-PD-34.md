# Handoff T-PD-34: the start (splash) screen matches the new launcher logo

Owner: DL. Branch `agent/design`, after merging `agent/mobile` (`6341d42`). Written 2026-12-15 19:59 UTC. Not merged to `main`, not pushed, not deployed.

**Not seen on a device.** No emulator was attached and I do not use the physical phone. The files and the config are made and tested; the launch itself is unverified until the `android/` folder is regenerated and the app is built.

## Summary

- **Splash image:** the same white rising zig-zag arrow as the launcher icon, alone on a transparent square, drawn by the same generator from the same geometry (`docs/design/brand-assets/make/build_icon.py`).
- **Splash background:** `#0E5C48`, the launcher icon's green (was `#0B4134`).
- **Size on screen:** `imageWidth` 120 dp (was 76), so the arrow is 96 dp wide. Its furthest corner is 57 dp from the centre, inside the 96 dp circle Android 12 and later keep.
- **The rounded square:** on launch the whole screen is the icon's green, so the square has no visible edge; the launch shows the white arrow centred on that green.
- **Start animation:** the app has no in-app launch animation or loading mark. `app/_layout.tsx` holds the native splash until the fonts are ready and then hides it. I added none, because the packet says to change one only if it exists. On Android 12 and later the system's own launch animation grows the launcher icon into this splash, and both now show the same mark on the same green.

## Changed files

| File | Change |
|---|---|
| `mobile/app.json` | `expo-splash-screen`: `backgroundColor` `#0E5C48`, `android.imageWidth` 120 |
| `mobile/assets/images/splash-icon.png` | The new arrow, 1024 × 1024, transparent (was the starter's 228 × 213 file) |
| `docs/design/brand-assets/make/build_icon.py` | Also writes the splash image and `source/splash.svg` |
| `docs/design/brand-assets/splash-icon.png`, `source/splash.svg` | The new masters |
| `mobile/src/features/tour/tour.test.ts` | One test for the splash config and image |

No source file of the app changed.

## What A0 must do in the git-ignored `mobile/android` folder

### Option 1: regenerate (recommended)

```
cd mobile
npx expo prebuild --platform android --no-install
```

This rewrites the files below from `app.json` and `assets/images/`. It also rewrites `strings.xml` and the launcher icons, which T-PD-31 needs anyway. It keeps the rest of `android/`. The folder is git-ignored, so git cannot show or restore what prebuild changes; if local edits in `android/` must survive, copy the folder first:

```
cp -R mobile/android /tmp/android-before-prebuild
```

### Option 2: by hand

Files under `mobile/android/app/src/main/res/`:

| File | What to do |
|---|---|
| `values/colors.xml` | `splashscreen_background` to `#0E5C48` |
| `drawable-mdpi/splashscreen_logo.png` | 288 × 288 px, arrow 120 px wide, centred, transparent |
| `drawable-hdpi/splashscreen_logo.png` | 432 × 432 px, arrow image 180 px wide |
| `drawable-xhdpi/splashscreen_logo.png` | 576 × 576 px, arrow image 240 px wide |
| `drawable-xxhdpi/splashscreen_logo.png` | 864 × 864 px, arrow image 360 px wide |
| `drawable-xxxhdpi/splashscreen_logo.png` | 1152 × 1152 px, arrow image 480 px wide |
| `values/styles.xml` | No change. `Theme.App.SplashScreen` already points at `@color/splashscreen_background` and `@drawable/splashscreen_logo` |
| `drawable/ic_launcher_background.xml` | No change. It refers to the same colour and drawable |
| `values-night/colors.xml` | No change (it is empty) |

Each `splashscreen_logo.png` is a 288 dp canvas with `mobile/assets/images/splash-icon.png` scaled to 120 dp wide in its centre. The colour can be set with:

```
cd mobile/android/app/src/main/res
sed -i '' 's|<color name="splashscreen_background">#[0-9A-Fa-f]*</color>|<color name="splashscreen_background">#0E5C48</color>|' values/colors.xml
```

The five drawables need an image tool that can pad a canvas, which is why Option 1 is recommended. I did not run either option: the folder is not in my worktree and `.worktrees/mobile` is read-only for me. The file list and the pixel sizes were read from `.worktrees/mobile/mobile/android`.

### Then build

```
cd mobile/android
./gradlew assembleRelease
```

## Commands and results

Run in `mobile/` unless noted, 2026-12-15 19:58 UTC.

| Command | Exit | Result |
|---|---|---|
| `python3 -I docs/design/brand-assets/make/build_icon.py` (repository root) | 0 | splash SVG and two PNG files written; the icon files came out byte-identical |
| `CI=1 npx tsc --noEmit` | 0 | no errors |
| `npx expo lint` | 0 | no errors |
| `npx vitest run` | 0 | 101 files, 1,599 tests, all passed |

## Measured evidence

Read from the pixels of `mobile/assets/images/splash-icon.png`: 1024 × 1024, corner alpha 0, every inked pixel white, ink from x 102 to 921 and y 248 to 775 (centred, 0.8 of the width).

## Not run on a device

1. The launch: green screen with the white arrow centred, no flash of the old dark green.
2. The size of the arrow (96 dp wide). If it reads too large or too small, change `imageWidth` in `app.json` and regenerate.
3. The step from the splash to the first screen: the app's first screen is light, so there is a green-to-light change when the splash hides. That was true before too.

## Blockers

None.
