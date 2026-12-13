# tradefolio.fi brand assets

- Task: T-DT-10. Made 2026-12-13 UTC by DL (Design Lead). For T-DT-09, which puts them in the app.
- They follow `docs/design/BRAND.md` section 5: a pencil-blue tick, then a serif "t" in ink, on white.

**Work in progress, 2026-12-13 (T-DT-12). Do not copy these files into the app yet.** The PNG files, the masters in `source/` and `proof.png` were re-made with the "t" from Libre Franklin at weight 700 and a slightly larger tick, for the simpler revision. The rest of this README still describes the serif version (commit `4714875`): the "Measured" table, the command and the licence note are out of date. Measured on the new files: adaptive foreground ink 280 to 743 px across and 312 to 707 px down, furthest ink 295 px from the centre (limit 313); `icon.png` and `splash-icon.png` ink 196 to 827 px across, 240 to 778 px down, furthest 402 px. The work was stopped here because the founder asked for the earlier green design back, so the colour of this mark is open again.

**Status of the mark.** `BRAND.md` calls the mark a proposal that needs the founder's approval. I found no record of that approval in the repository. A0 asked for these files in the T-DT-10 packet, so they are made and ready; whether they ship is A0's and the founder's call. If the mark is refused, see "If the mark is refused" at the end.

**Not seen on a device.** Every check below was made on the files or in a browser. Nobody has seen this icon in a launcher, as a themed icon, or on a splash screen. That check belongs to the build (T-DT-09) and to A0 on the physical phone.

## The files Expo needs

Copy these six into `mobile/assets/images/`, replacing the files of the same name. The names match what `mobile/app.json` already points at.

| File | Size | Background | `app.json` key | Use |
|---|---|---|---|---|
| `icon.png` | 1024 × 1024 | White, no transparency | `expo.icon` | The square icon: launchers before Android 8, and anywhere a plain square is asked for. Expo also cuts a round one from it. |
| `android-icon-foreground.png` | 1024 × 1024 | Transparent | `expo.android.adaptiveIcon.foregroundImage` | The mark, as the top layer of the adaptive icon. Drawn inside the safe zone. |
| `android-icon-background.png` | 1024 × 1024 | White, no transparency | `expo.android.adaptiveIcon.backgroundImage` | The bottom layer: plain white. |
| `android-icon-monochrome.png` | 1024 × 1024 | Transparent | `expo.android.adaptiveIcon.monochromeImage` | The same mark in one colour. Android 13 and later use its shape for themed icons. |
| `splash-icon.png` | 1024 × 1024 | Transparent | `plugins` → `expo-splash-screen` → `android.image` | The mark alone, for the splash screen. |
| `favicon.png` | 48 × 48 | White | `expo.web.favicon` | Only used if the app is ever exported for the web. Replaces the template's file so that none of the starter's images remain. |

## Values to change in `mobile/app.json`

| Key | Today | Set to | Why |
|---|---|---|---|
| `expo.android.adaptiveIcon.backgroundColor` | `#0D4F3E` | `#FFFFFF` | The icon's ground is white (`BRAND.md` section 5) |
| `expo-splash-screen` → `backgroundColor` | `#0B4134` | `#FFFFFF` | The splash is the app's `paper`, so the first screen does not flash from green to white |
| `expo-splash-screen` → `android.imageWidth` | `76` | `144` | The new image has the mark at 58% of its width, so 144 dp gives a mark about 83 dp wide. At 76 it would be about 44 dp. |

Nothing else in `app.json` needs to change. `expo.ios.icon` (`./assets/expo.icon`) is still the starter template's; iOS is not a platform of this product (`PRODUCT.md`), so it is left alone and noted here.

With a white splash, the status bar and navigation bar icons must be dark during the splash. I did not check what the build does there.

## Measured

From the pixels of the PNG files, in Chromium (the script is in "How they were made").

| File | Ink, left to right | Ink, top to bottom | Furthest ink from the centre | Limit |
|---|---|---|---|---|
| `android-icon-foreground.png` and `-monochrome.png` | 295 to 728 px | 327 to 714 px | 272 px | 313 px: Android's safe zone, a circle 66 of 108 units across |
| `icon.png` | 216 to 807 px | 260 to 788 px | 371 px | 512 px: the circle Expo cuts for the round legacy icon |
| `splash-icon.png` | 216 to 807 px | 260 to 788 px | 371 px, which is 52 dp at an image width of 144 dp | 96 dp: Android 12 and later keep a circle 192 dp across |

- The mark is centred left to right in every file (the middle of the ink is at 511.5 px of 1024).
- How Expo sizes these was read from the installed tooling, not from memory: the splash image is drawn at `imageWidth` dp in the middle of a transparent 288 dp canvas (`expo-splash-screen/plugin/build/withAndroidSplashImages.js`), and adaptive layers are scaled to a 108 dp base (`@expo/prebuild-config/build/plugins/icons/withAndroidIcons.js`).
- `proof.png` shows the files placed as Android places them: four launcher masks, small sizes on a dark wallpaper colour, the themed icon in a light and a dark tint, and the splash. I looked at it. The mark stays whole in every mask. At 24 px in a circle the tick is about 6 px wide and only just readable; launchers do not draw app icons that small, but a settings list might.

## How they were made

1. **The vector masters** in `source/` are written by `make/build_mark.py`. It reads the "t" from Literata at weight 500 (`docs/design/mocks/fonts/literata-latin.woff2`), converts it to an outline, places the Lucide "check" path beside it, and centres the pair by its ink.

   ```
   python3 -I docs/design/brand-assets/make/build_mark.py docs/design/mocks/fonts/literata-latin.woff2 docs/design/brand-assets/source
   ```

   It needs the Python packages `fonttools` and `brotli`. I ran it from a throwaway virtual environment outside the repository. Exit status 0.

2. **The PNG files** are rendered from the masters in Chromium by `make/render.js`, a Playwright function, with this folder served locally:

   ```
   python3 -I -m http.server 4391 --bind 127.0.0.1      (run in docs/design/brand-assets)
   ```

   then `make/render.js` run through Playwright. It reported six files written.

3. **The proof** is `make/proof.html`, captured to `proof.png` at 720 px wide.

The folder is called `make` because the repository's `.gitignore` ignores any folder named `build`. The scripts were run from a folder of that name before it was renamed; only the folder's name changed afterwards, and the masters and PNG files were not re-made.

The mark's proportions are constants at the top of `build_mark.py`. They started from `docs/design/mocks/checked-brand.html` and changed in two ways after I looked at the first render: the tick sits a little lower, so that its middle is level with the middle of the "t"'s x-height, and on the adaptive layers the mark is 10% larger, so that it holds up at small sizes.

## The masters in `source/`

| File | What |
|---|---|
| `icon.svg` | The mark on white, whole square visible |
| `adaptive-foreground.svg`, `adaptive-background.svg`, `adaptive-monochrome.svg` | The three adaptive layers, on a 108-unit canvas |
| `splash.svg` | The mark alone on a transparent square |
| `mark-on-ink.svg` | The one-colour mark, white on ink |
| `tick.svg` | The tick alone on white, for sizes under 24 px (`BRAND.md` section 5) |

Use the SVG files for anything new (a social image, a store graphic, the website's tab icon). None of those is made here.

## Licences

- The "t" is an outline of a glyph from **Literata**, SIL Open Font License 1.1. As I understand the licence, it restricts the font software and not artwork made with it, a logo included; the font file itself is not inside these images. I did not re-read the licence's FAQ for this task, so A0 should treat this as my reading and not as a legal check.
- The tick is the **Lucide** "check" icon's path, ISC licence, the same family the app's icons use (`DESIGN.md` 6.1).
- The colours are `DESIGN.md` tokens: pencil `#1D3FD0`, ink `#15181C`, paper `#FFFFFF`.

## What is not here

- A notification icon. The app sends no notifications.
- A social image, store listing graphics, and the website's favicon. `BRAND.md` section 10 lists them; they are separate work.
- Dark-theme variants. The app is light only.

## If the mark is refused

`BRAND.md` section 5 gives the fallback: a sans "t" in ink on white, with no tick. Change two lines in `build_mark.py` (the font file, and leave the tick out), run the two steps above again, and the same six files come out under the same names.
