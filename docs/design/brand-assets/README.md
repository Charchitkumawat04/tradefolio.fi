# tradefolio.fi app icon files

**T-PD-31 (2026-12-15 UTC): the launcher icon is redrawn and the launcher name is "Trade Folio".** The icon is now our own drawing: a white rising zig-zag arrow, head at the top right, on the brand green `#0E5C48`. It is made by `make/build_icon.py`, which writes the SVG masters in `source/` and the PNG files here and in `mobile/assets/images/` with plain Python (no browser, no image library). `icon`, the three `android-icon-*` files and `favicon` are new; `splash-icon.png`, `source/splash.svg` and `proof.png` are the earlier mark and were not remade. The sizes in `mobile/assets/images/` are the ones that folder already had (1024, 512, 512, 432, 48). The rest of this file describes the earlier mark and how its files were checked.

- Tasks: T-DT-10, then T-DT-12. Remade in green on 2026-12-13 UTC by DL (Design Lead). For T-DT-09, which puts them in the app.
- The mark is **the live website's own: a white rising line on green.** Its two paths and its stroke are copied from `web/public/favicon.svg` on `main`. The green is `#0D4F3E`, the adaptive icon background `mobile/app.json` already has.
- The earlier files here (a blue tick and a "t", for the Checked direction) are in git history at commit `f01358b`. They are withdrawn: the founder asked for the earlier green design back.

**Why these files are needed at all.** The app's icon files are still the Expo starter template's (`mobile/assets/images/icon.png` and the four beside it, unchanged since the scaffold commit `268b3c6`). Only the background colour in `app.json` was ever changed. So today the installed app shows a template chevron on tradefolio.fi's green. These files put the website's mark there.

**Status.** The founder asked for the old logo's feel back and has not seen these files. They follow the existing mark and add nothing new, so I think they can be wired in T-DT-09; A0 decides.

**Not seen on a device.** Every check below was made on the files or in a browser. Nobody has seen this icon in a launcher, as a themed icon, or on a splash screen. That check belongs to the build (T-DT-09) and to A0 on the physical phone.

## The files Expo needs

Copy these six into `mobile/assets/images/`, replacing the files of the same name. The names match what `mobile/app.json` already points at.

| File | Size | Background | `app.json` key | Use |
|---|---|---|---|---|
| `icon.png` | 1024 × 1024 | Green, no transparency | `expo.icon` | The square icon: launchers before Android 8, and anywhere a plain square is asked for |
| `android-icon-foreground.png` | 1024 × 1024 | Transparent | `expo.android.adaptiveIcon.foregroundImage` | The white line, as the top layer of the adaptive icon. Drawn inside the safe zone. |
| `android-icon-background.png` | 1024 × 1024 | Green, no transparency | `expo.android.adaptiveIcon.backgroundImage` | The bottom layer: plain `#0D4F3E` |
| `android-icon-monochrome.png` | 1024 × 1024 | Transparent | `expo.android.adaptiveIcon.monochromeImage` | The same line in one colour. Android 13 and later use its shape for themed icons. |
| `splash-icon.png` | 1024 × 1024 | Transparent | `plugins` → `expo-splash-screen` → `android.image` | The white line alone, for the splash screen |
| `favicon.png` | 48 × 48 | Green | `expo.web.favicon` | Only used if the app is ever exported for the web. Replaces the template's file. |

## Values in `mobile/app.json`

**Nothing has to change.** The adaptive icon's `backgroundColor` is already `#0D4F3E` and the splash `backgroundColor` is already `#0B4134`.

One optional change: `expo-splash-screen` → `android.imageWidth` is `76`. At 76 the line on the splash is about 53 dp wide, which is small. `120` makes it about 83 dp wide and still keeps it well inside the circle Android keeps.

## Measured

From the pixels of the PNG files, in Chromium.

| File | Ink, left to right | Ink, top to bottom | Furthest ink from the centre | Limit |
|---|---|---|---|---|
| `android-icon-foreground.png` and `-monochrome.png` | 294 to 729 px | 383 to 640 px | 243 px | 313 px: Android's safe zone, a circle 66 of 108 units across |
| `icon.png` | 257 to 766 px | 361 to 661 px | 284 px | 512 px: the circle Expo cuts for the round legacy icon |
| `splash-icon.png` | 156 to 867 px | 302 to 721 px | 396 px, which is 29 dp at an image width of 76 dp (46 dp at 120) | 96 dp: Android 12 and later keep a circle 192 dp across |

- The line is centred in every file (the middle of the ink is at 511.5 px of 1024, both ways).
- The background files are `#0D4F3E` (read from a pixel: 13, 79, 62).
- `proof.png` shows the files placed as Android places them: five launcher masks, small sizes on a dark wallpaper colour, the themed icon in a light and a dark tint, and the splash at 76 dp. I looked at it once. The line stays whole in every mask and is readable at 24 px.

## How they were made

1. **The vector masters** in `source/` are written by `make/build_mark.py`. It needs only Python.

   ```
   python3 -I docs/design/brand-assets/make/build_mark.py docs/design/brand-assets/source
   ```

   Exit status 0.

2. **The PNG files** are rendered from the masters in Chromium by `make/render.js`, a Playwright function, with the repository root served locally:

   ```
   python3 -I -m http.server 4391 --bind 127.0.0.1      (run in the repository root)
   ```

   then `make/render.js` run through Playwright. It reported six files written.

3. **The proof** is `make/proof.html`, captured to `proof.png` at 720 px wide.

The folder is called `make` because the repository's `.gitignore` ignores any folder named `build`.

## The masters in `source/`

| File | What |
|---|---|
| `icon.svg` | The line on green, whole square visible |
| `adaptive-foreground.svg`, `adaptive-background.svg`, `adaptive-monochrome.svg` | The three adaptive layers, on a 108-unit canvas |
| `splash.svg` | The line alone on a transparent square |

## Where the shapes and colours come from

- The line: `web/public/favicon.svg` on `main`, this project's own file. It has the shape of the Lucide "trending-up" icon (ISC licence), which the in-app wordmark uses (`docs/design/SIMPLE_CHANGES.md` section 4).
- The website's favicon has a gradient on its tile (`#2A8F72` to `#0D4A3A`). These files use one flat green instead, because an adaptive icon's background colour is a single value in `app.json` and the two must match.
- No font is used.

## What is not here

- A notification icon. The app sends no notifications.
- A social image and store listing graphics.
- Anything for the website. It keeps its existing design and its existing favicon.
- Dark-theme variants. The app is light only.

## One thing to weigh

A rising line as the logo of a product whose main finding is "0 of 24 rule–coin pairs passed the test" can read as a promise that prices go up. It is the existing mark and the founder asked for it back, so it is used. `docs/design/BRAND.md` section 5 keeps it out of every other place in the app: it is never a "price up" or "long" symbol.
