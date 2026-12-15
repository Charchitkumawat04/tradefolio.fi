# DESIGN.md: the tradefolio.fi design system

Direction: **the simple screens, in the green look. App only.** Section 1 says how the founder's decisions of 2026-12-13 led here.
Owner: DL. Tasks T-DT-03 Part B and T-DT-12 Part B.

**What changed in this revision:** the colours, typefaces and corner shapes of the app (sections 1 to 4, 7, 8 and 13); and every website section (3.3, 4.2, 5, 7.19, 12, 13.4), which now only says that the website keeps its existing design. `docs/design/SIMPLE_CHANGES.md` lists every change for the build; `docs/design/SIMPLIFY.md` gives the reasons for the screens.

This file is the single source for how the tradefolio.fi Android app looks and behaves. The website keeps its existing design and is not specified here (section 5). Brand rules are in `docs/design/BRAND.md`. Wording rules are in `docs/design/CONTENT_GUIDELINES.md`. Product facts and required notices are in `PRODUCT.md`.

**How to read the status words.** "Verified" means it was rendered in a browser and measured, and the evidence path is given. "Specified" means it is a design decision that has not yet been built or rendered. Nothing in this file has been rendered in the Android app.

## Contents

1. The idea, and the six rules that follow from it
2. Colour
3. Type
4. Spacing, shape and elevation
5. The website (keeps its existing design)
6. Icons and coin logos
7. Components
8. Charts
9. Loading, error and empty states
10. Motion and haptics
11. Accessibility
12. The rest of the website (not specified here)
13. Map from the existing code to this system
14. What ships when

---

## 1. The idea

Every signal is a claim. tradefolio.fi shows it with its grade, in as few words as the truth allows, in the green look the product started with.

**How this document got here.** The founder chose the Checked direction on 2026-12-13, found it cluttered and asked for it to be made simpler (task T-DT-12), then asked for the earlier green design back "while keeping the wording and UX intact", and then decided that the website keeps its existing design. So this document now specifies **the app: the simple screens in the green look.** The reasons for the screens are in `docs/design/SIMPLIFY.md`. The list of changes for the build is in `docs/design/SIMPLE_CHANGES.md`. Earlier versions of this file: Checked at commit `e0e516a`, the blue simple revision at `1062d55`.

Six rules decide most questions before they are asked.

1. **Two typefaces, both from the green look.** Instrument Sans for titles, what a rule saw, and figures. Inter for everything else. No serif and no italic.
2. **Brand green means "you can tap this".** It is for the one main button, text links, the active tab, a switch that is on and the focus ring. Its one other use is the title of the panel after a challenge answer. It is never used for a grade.
3. **Up and down are never told by colour alone.** A price change always has a sign, a word or an arrow. A grade is never green or red. A button is never the "up" or the "down" colour.
4. **A signal is four lines, not a card.** Coin and time; what the rule saw; the grade; the notice. Content sits on the page and is separated by space or one hairline. There are no shadows and no nested containers. There is one gradient, the faint mint wash at the top of a screen.
5. **One main action on a screen.** At most one filled green button is in view. Detail is one tap away. Nothing material is hidden to save words; `docs/design/MOBILE_IA.md` 7.7 lists what must stay in view.
6. **Every screen has a word budget** (`docs/design/SIMPLE_CHANGES.md` section 6). A new line of text has to take the place of one that is there.

**The grade line** is the product's one fixed phrase. It is a small icon and the grade in bold ink (7.1):

| Grade (ADR 0003 §2) | Icon (Lucide) |
|---|---|
| "No edge after costs" | `circle-minus` |
| "Not enough history to judge" | the icon the app uses for this grade today |
| "Evidence-qualified" | `circle-check` |
| "Evaluation pending" | `clock` |

The icon is ink, like the words. It is never the only signal: the words always say the same thing.

**What comes back from the green look:** its colours, its two typefaces (with one substitution, 3.1), pill-shaped buttons and chips, the mint wash, and the logo with the rising line and the green ".fi".

**What does not come back,** because the founder kept the simple screens: cards around signals, the grade pill, the outcome bar on a row, the button gradient and every shadow, the "Good morning" line, the pulsing freshness pill, the green "Up" and dark "Down" pair, the mint and coral result panels, the full-screen green welcome.

**What could not come back for a hard reason** (a licence, or contrast under the limit) is listed in `docs/design/SIMPLE_CHANGES.md` section 7.

Proof (verified, static HTML at 390 px): `docs/design/evidence/simple-green/`, from `docs/design/mocks/simple-*.html` opened with `?theme=green`. Nothing in this file has been rendered in the Android app.

---

## 2. Colour

Light theme only. A dark theme is not designed; see section 11.

### 2.1 Tokens

Keys of `color` in `mobile/src/theme/tokens.ts`. Every value but one comes from the green look as it is on `main` (`mobile/src/theme/tokens.ts` and `web/src/main.css` there); the column says which token.

| Token | Value | From main | Use | Contrast on paper |
|---|---|---|---|---|
| `paper` | `#FFFFFF` | `white` | Screen background | |
| `paperSunk` | `#EDF0EF` | `grey50` | Unselected chip, the track of a segmented control, a Secondary button, a pressed row, a skeleton block, the box around a hash | |
| `ink` | `#0B2A22` | `ink` | Main text. Selected chip. | 15.4 : 1 |
| `ink2` | `#0B2A22` | | The same as `ink`. The name is kept so that call sites do not change. | 15.4 : 1 |
| `inkSoft` | `rgba(11,42,34,0.70)` | `inkSoft` | Small secondary text on `brandTint` or `paperSunk` | 5.8 : 1 (5.0 on those fills) |
| `muted` | `#5F706A` | `inkMuted` | Secondary text on `paper`: meta lines, notices, inactive navigation | 5.2 : 1 (4.6 on `paperSunk` and on the wash) |
| `line` | `rgba(11,42,34,0.08)` | `hairline` | The hairline between rows. Decoration only: nothing may depend on seeing it. | 1.2 : 1 |
| `lineStrong` | `#7F8E88` | not on main | The outline of a choice button or an input; a row's chevron; chart axis | 3.4 : 1 |
| `brand` | `#0E5C48` | `brand` | Controls: the main button, text links, the active tab, a switch that is on, the focus ring. Not a statement (2.2). | 8.0 : 1 |
| `brandPressed` | `#0D4F3E` | `brand700` | Primary button when pressed | 9.5 : 1 |
| `brandTint` | `#E2F1EA` | `mint100` | Background of the panel after a challenge answer. Rare. | `brand` on it 6.8 : 1 |
| `onBrand` | `#FFFFFF` | `white` | Text and icon on a `brand` button | 8.0 : 1 |
| `up` | `#17735A` | `brand600` | Price rose, as text or an icon: a change figure | 5.8 : 1 |
| `down` | `#A8321F` | `coralInk` | Price fell, as text or an icon. Also errors. | 6.7 : 1 |
| `flat` | `#5F706A` | `inkMuted` | No change | 5.2 : 1 |
| `chartUp` | `#1B8F6D` | `up` | A candle or chart line that rose. Never text. | 4.0 : 1 |
| `chartDown` | `#E0604C` | `down` | A candle or chart line that fell. Never text. | 3.5 : 1 |
| `warn` | `#8A4B00` | `amberInk` | Text and icon of a warning (stale data, offline) | 6.8 : 1 |
| `warnTint` | `#FFF3E4` | `amberTint` | Background of a warning banner | `warn` on it 6.2 : 1 |
| `dangerTint` | `#FFEDEA` | `coralTint` | Background of an error banner. Text on it uses `down`. | `down` on it 5.9 : 1 |

Contrast ratios were computed from the values with the WCAG 2 formula. Every text pair is 4.5 : 1 or more when the rules of 2.2 are followed. `line` is the only token below 3 : 1 and it carries no meaning.

The tokens `brand`, `brandPressed`, `brandTint` and `onBrand` were called `pencil`, `pencilPressed`, `pencilTint` and `onPencil` in the Checked version.

**The wash** is the one gradient: `#EAF3EE` at 0, `#F5FAF7` at 0.45, `#FFFFFF` at 1, top to bottom, 200 dp tall, at the top of every screen under the status bar. It is `gradient.page` on main, which drew it 360 dp tall. Token: `gradient.wash`.

Coin logos keep their own brand colours (section 6). They are the only other colour on screen.

### 2.2 Rules of use

- **One `brand` button in view at most.** If a screen needs a second action, it is a Secondary button (`paperSunk` fill, ink label) or a text link.
- **`brand` means "you can tap this".** The main button, text links, the active navigation item, a switch that is on, the focus ring. It is not used for a grade, a verdict or any other statement. Its one use that is not a control is the title of the panel after a challenge answer, on `brandTint`.
- **A selected filter chip is filled ink with white text.** The selected segment of a segmented control is a `paper` segment on a `paperSunk` track.
- **Text links are `brand`, weight 600.** A row that opens something shows a chevron.
- **Up and down always come with a sign, a word or an arrow.** "+1.2%", "Target hit first". Colour alone never carries it.
- **`brand` and `up` are both green** (1.4 : 1 apart), so they must never be the only difference between two things. `up` is used only for a figure with a sign. A button is never `up` or `down`.
- **`chartUp` and `chartDown` are for marks on a chart.** They are under 4.5 : 1 and are never a text colour.
- **Small secondary text on `brandTint` or `paperSunk` is `inkSoft`, not `muted`.** `muted` on `brandTint` is 4.49 : 1.
- **One gradient, the wash. No shadows.** Buttons, tiles and panels are flat.
- **No tinted tiles behind icons,** except the logo's tile (`docs/design/BRAND.md`).

### 2.3 What is retired

- **The Checked palette:** the neutral ink `#15181C`, the grey `#57606A`, and pencil blue `#1D3FD0` with its tint. T-DT-07 steps 1 and 2 built them into `tokens.ts`; `docs/design/SIMPLE_CHANGES.md` 1.1 lists each value to change.
- **From the green look, not brought back:** seven of the eight gradients, the three shadows, `brand300`, `brand400`, `live`, `liveRing`, `night`, `onDark`, `onDarkSoft`, `amber`, `coral`, `tint`, `page`, `grey100`. No screen of the simple revision needs them.

---

## 3. Type

### 3.1 Families

| Role | Family | Weights used | Licence | App package |
|---|---|---|---|---|
| Titles, what a rule saw, figures | **Instrument Sans** | 600 | SIL OFL 1.1 | `@expo-google-fonts/instrument-sans` 0.4.2 (`InstrumentSans_600SemiBold`) |
| Everything else | **Inter** | 400, 500, 600 | SIL OFL 1.1 | `@expo-google-fonts/inter` 0.4.2 (`Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold`) |

Package names, versions and licences were read from the npm registry on 2026-12-13 (both are listed as "MIT AND OFL-1.1": MIT for the wrapper, OFL for the fonts). Both are bundled by the build; nothing is downloaded at install or run time. The Instrument Sans package was not installed by me, so its file path should be checked in the build.

- **Inter is the body face of the green app on main.** It comes back as it was.
- **Instrument Sans stands in for General Sans,** the display face of the green app on main. General Sans is under the ITF Free Font License, which is not an open licence: it forbids putting the font files in a repository or on a public server (`mobile/scripts/fetch-general-sans.sh` on main quotes the clauses), so the old build downloaded them from `api.fontshare.com` at install time. The T-DT-12 packet requires fonts to be openly licensed and self-hosted. Instrument Sans is the face the live website names directly after General Sans, as its fallback (`--f-display` at `web/src/main.css:638` on main; line 38 names it alone). It is under the SIL OFL and can be bundled. It is a little narrower than General Sans. The website itself still shows General Sans, served by Fontshare, which that licence allows for a website; so the app's titles and the website's titles are close but not the same face.
- **No italic.**
- **Fallback.** `'Helvetica Neue', Arial, sans-serif`.
- **No monospace font is bundled.** A string that a person compares character by character (a SHA-256 value, a wallet address) uses the system monospace.
- **Numbers** use tabular figures (`fontVariant: ['tabular-nums']`), so columns and changing prices do not shift.
- Retired: Libre Franklin and Literata (the Checked faces), General Sans, Instrument Serif, Geist Mono. Dropping General Sans also removes the install-time download in `mobile/scripts/fetch-general-sans.sh`.

### 3.2 Scale: app

Sizes are in sp (they follow the user's font size setting). Line height is in sp too. The role names are the ones already in `mobile/src/ui/text.tsx`, so that this revision changes values and not call sites.

"Display" is Instrument Sans 600. "Inter" is followed by its weight.

| Role | Family, weight | Size / line | Tracking | Use |
|---|---|---|---|---|
| `screenTitle` | Display | 28 / 34 | −0.98 (−0.035 em) | The title of a tab's root screen |
| `claimLarge` | Display | 22 / 28 | −0.66 (−0.03 em) | What the rule saw, on the evidence screen; the challenge question |
| `claim` | Display | 17 / 24 (16 / 22 below 380 dp of width) | −0.34 (−0.02 em) | What the rule saw, in a signal row |
| `says` | retired | | | Renders as `body` until its call sites are gone |
| `lead` | Display | 22 / 28 | −0.66 | The one line that opens a screen ("Practise with virtual money") |
| `verdict` | Display | 17 / 24 | −0.34 | The title of the panel after a challenge answer |
| `figure` | Display | 34 / 40 | −0.68 | The current price on a chart screen; a paper balance |
| `figureSmall` | Display | 21 / 27 | −0.42 | A figure in a row |
| `note` | Inter 400 | 15 / 21 | 0 | A supporting sentence, usually `muted` |
| `noteStrong` | Inter 600 | 15 / 20 (14 / 20 below 380 dp of width) | 0 | The grade line |
| `body` | Inter 400 | 16 / 24 | 0 | Explanations, settings descriptions |
| `bodyStrong` | Inter 600 | 16 / 24 | 0 | List row titles, emphasised body |
| `button` | Inter 600 | 16 / 20 | 0 | Button labels |
| `meta` | Inter 400 | 13 / 18 | 0 | Ticker, timestamp. The ticker itself is weight 600 in ink. |
| `notice` | Inter 400 | 13 / 18 | 0 | Required notices. Never smaller than this. |
| `label` | Inter 500 | 12 / 16 | 0 | Bottom navigation labels; chart axis labels. The smallest size in the app. |

Rules:

- Sentence case everywhere. No all-capitals labels. No small label above a heading.
- At most one `lead` or `figure` per screen.
- Font scaling stays on. Text must wrap, not shrink or cut. Cap scaling only on `figure` (at 1.4), because a clipped price is worse than a smaller one.
- No text below 12 sp.
- Measured in the green HTML mock with a 20 px gutter: at 390 px every Discover row has one line for each of its four parts. At 360 px the longest grade wraps unless the narrow sizes are applied; with them it holds. At 320 px it wraps even with them, and is left to wrap.

### 3.3 Scale: website

Not specified here. The website keeps its existing design (section 5).

---

## 4. Spacing, shape and elevation

### 4.1 Spacing

One scale, on a 4-point grid. Named by size.

| Token | Value | Typical use |
|---|---|---|
| `space.1` | 4 | Icon to its label in a navigation item |
| `space.2` | 8 | Between chips; between a coin logo and its pair |
| `space.3` | 12 | Between a button and the line under it |
| `space.4` | 16 | Row padding, bottom |
| `space.5` | 20 | **Screen gutter** on a phone; row padding, top |
| `space.6` | 24 | Between unrelated blocks inside a section |
| `space.8` | 32 | Between sections |
| `space.10` | 40 | |
| `space.12` | 48 | **Minimum touch target** |
| `space.16` | 64 | |
| `space.24` | 96 | |

- **There is no margin column.** The 36 dp column that held a mark beside every note is retired with the mark. Every line of a signal starts at the gutter.
- Related things sit closer than unrelated things: 2 to 4 between a line and its own second line, 10 to 14 between parts of one signal, 18 to 20 between signals.
- Values that are not on the scale are allowed only as optical corrections of 1 or 2, with a comment that says why.
- The app replaces `space.gutter 20`, `cardPad 18` and `section 28` in `tokens.ts` with this scale. The gutter stays 20.

### 4.2 Website layout

Not specified here. The website keeps its existing design (section 5).

### 4.3 Shape

| Token | Value | From main (`radius`) | Use |
|---|---|---|---|
| `radius.sm` | 12 | `tile` | Inputs, the box around a hash or an address |
| `radius.md` | 16 | `cardSmall` | Banners |
| `radius.lg` | 26 | `card` | The panel after a challenge answer; a dialog |
| `radius.card` | 28 | — | Every card (T-PD-25) |
| `radius.sheet` | 32 | `sheet` | The top corners of a bottom sheet |
| `radius.full` | 9999 | `pill` | Buttons, filter chips, the segmented control and its selected segment; coin logos, an avatar, a radio dot |

- **Buttons, chips and the segmented control are pills,** as in the green look.
- Rows, sections and screens have **no radius**: they are not boxes. A signal is a row, not a card.
- The logo's tile has a radius of 9 at 28 dp (`docs/design/BRAND.md`).

### 4.4 Elevation

**T-PD-25:** cards carry the one soft shadow `shadow.card`, and the active tab `shadow.raised`; see section 7. The table below is the earlier rule and holds only for what is not a card.

There is no shadow anywhere in the app.

| Level | What | How it separates |
|---|---|---|
| 0 | Screen, rows, sections | Space, or one `line` hairline |
| 1 | Bottom navigation, a fixed action bar | One `line` hairline on the inner edge; `paper` background |
| 2 | Bottom sheet, dialog, menu | A scrim behind it (`ink` at 40% opacity) and its radius; no shadow |

The app's `shadow.card`, `shadow.float` and `shadow.button` stay retired. The wash (2.1) is a background, not a layer: nothing sits "on" it differently from the rest of the screen.

---

## 5. The website

**The website keeps its existing design, as it is on `main`.** The founder decided this on 2026-12-13, after seeing the simpler landing mocks in blue and in green. This document does not specify the website, and the landing-page design of T-DT-12 is not to be built. The founder then asked for the website's words to be replaced by the short messaging of the simple landing mock, in the old design: that is task T-DT-13, owned by the Engineering Lead.

- The website's tokens and components are the ones in `web/src/main.css` on `main`.
- Two earlier specifications of a new landing page are withdrawn: the Checked hero (this file at commit `e0e516a`, built in T-DT-04 and T-DT-06 on `agent/eng` and never merged) and the simpler page (this file at `1062d55`). Their mocks and pictures stay in `docs/design/mocks/` and `docs/design/evidence/`. As designs they are a record only; the words of `simple-landing.html` are the source for T-DT-13.
- What the website must say does not depend on its design: `AGENTS.md` rule 11, `PRODUCT.md` and `docs/design/CONTENT_GUIDELINES.md` still apply to any change of its text.
- The live page asks `api.fontshare.com` for General Sans (`web/index.html` lines 25 to 27 on `main`), a request to a third party on every visit. The T-DT-13 packet keeps it on purpose, because the founder asked for the old design completely.

---

## 6. Icons and coin logos

### 6.1 Icons

**One family: Lucide** (ISC licence), vendored as path data in `mobile/src/ui/icons.generated.ts` (59 icons, lucide-static 1.80.0). No second family, no emoji, no unicode arrows, no hand-drawn glyphs.

| Size | Stroke | Use |
|---|---|---|
| 16 | 2 | Inline with `meta` text (the clock next to "Hourly close") |
| 20 | 2 | Inside buttons and list rows; the chevron on a row |
| 24 | 2 (2.5 when it is the active navigation item) | Bottom navigation, top app bar actions |
| 18 | 2 | The icon of a grade line (7.1) |

Four sizes replace the twelve in use today (11 to 28). Stroke caps and joins are round. Icons take the colour of the text they sit beside.

Rules:

- **An icon never stands alone as the only label**, except the back arrow, the close cross on a sheet, and the bottom navigation icons, which all have a visible or accessible name.
- **No tile, circle or tint behind an icon.** `IconTile` and the mint tile in `Row` are retired.
- **One icon, one meaning.** The table is the whole vocabulary for meaning-bearing icons; anything not in it needs a reason.

| Icon | Means | Not to be used for |
|---|---|---|
| `circle-minus`, `circle-check`, `clock` and the "not enough history" icon, in ink | A grade (section 1) | Remove, done, time |
| `trending-up`, white on the `brand` tile | The logo (`docs/design/BRAND.md`) | Price up, "long", or any figure. It appears only in the logo. |
| `compass`, `circle-play`, `user` | Discover, Play, Profile | |
| `wallet` | Sign in with wallet; the connected wallet | Balance, payments |
| `arrow-up`, `arrow-down` | The two answers in a challenge | Price change (use the sign and the word) |
| `chevron-right` | This row opens another screen | |
| `chevron-down` | This row expands in place | |
| `clock` at stroke 2, muted | When the data is from | |
| `triangle-alert` | Warning banner | |
| `circle-alert` | Error banner | |
| `wifi-off` | Offline | |
| `refresh-cw` | Retry | |
| `external-link` | Leaves the app | |

- To add to the vendored set if they are missing: `x`, `arrow-up`, `arrow-down`, `chevron-down`, `trending-up`, `circle-minus`, `circle-check`.
- `arrow-up-right` stops being the brand mark, the "price up" symbol and the "long" symbol at once (audit A-21). The logo's rising line is back, as `trending-up` in the logo's tile and nowhere else; direction is written as a word.
- Ionicons (`@expo/vector-icons`, in 10 starter-template files) is removed from every screen that ships.

### 6.2 Coin logos

- **Source:** `cryptocurrency-icons` 0.18.1 by spothq, licence CC0-1.0, vendored at `mobile/src/assets/icons/coins/` (BTC, ETH, SOL, USDC) with its `LICENSE.md` and listed on the Licences screen. The website uses the same files.
- **Use them unmodified.** No recolouring, no monochrome version, no ring, no shadow, no crop. They are always round.
- **Sizes:** 20 in a meta line, 28 as the lead of a list row, 40 at the top of an asset screen.
- **Always next to the ticker in text.** The logo never replaces "BTC / USD".
- **Never draw one.** The hand-drawn `AssetMark` in `mobile/src/ui/coin.tsx` is retired; `CoinMark` is the only coin component. If an asset has no vendored file, show its ticker in ink on a `paperSunk` circle, and add the file before release.
- No third-party exchange or wallet logos anywhere (AGENTS.md rule 11). A wallet is shown by the Lucide `wallet` icon and its name in text.

---

## 7. Components

Each component lists what it is for, how it is built, its states, and what it replaces in today's code (`docs/design/COMPONENT_INVENTORY.md` §2.5 and §3.4). All of section 7 is specified, not built, except where a mock is named.

**One design language on every screen (T-PD-25, founder's direction, 2026-12-15).** This replaces "there is no card, except on Discover" and every later statement in this file that a screen is flat rows on `paper`. T-PD-23 began the cards on Discover; T-PD-25 makes them the language of the whole app, with glass. The founder's reference images set the pattern only: no colour, asset, icon or word is taken from them, and the app stays light with its own green. Code: `mobile/src/ui/kit.ts` (one import), `card.tsx`, `glass.tsx`, `motion.ts`, `gradient.tsx`, `scroll-state.ts`, `primitives.tsx`.

- **Page:** a soft vertical gradient on every screen (`gradient.page`: `#E8F3EE` at the top, `#EEF2F0` at 42%, `#F3F4F2` at the bottom), fixed behind the content. Never flat grey, never white. `muted`, `ink2`, `brand`, `down` and `warn` all keep 4.5 : 1 on every stop (tested).
- **Card:** `paper`, radius `radius.card` (28), the one soft shadow `shadow.card`, no border, 16 dp padding, 12 dp between cards. A card inside a card draws no second surface (`InCard`); rows inside a card drop their own side padding.
- **`Section` is a card** when it stands on the page, and a hairline group inside a card. Every screen built from `Section` is therefore built from cards.
- **Few lines to a card,** generous space between cards (12 dp inside a section, 24 dp between sections).
- **Hero:** a main screen opens with one large centred figure (44 dp, `figure`) and a small label above it (`Hero`). Trading diary: "My plan" over "Version n", with "Journey n" under it; with no plan, "Not written". Play's paper view: the header only, for the paper balance (the ring belongs to the paper screen's owner).
- **Quick actions:** under the hero, a row of round 56 dp buttons, white with a lit rim, a `brand` icon, and a short `label` under each (`QuickActions`). Each is one named button.
- **Glass (`GlassSurface`):** the nav pill, the floating top row, pinned footers and sheets. `expo-blur` where the device can blur, a translucent white fill (`glass.fill`, 86%) otherwise, solid `paper` with "reduce transparency". Text on glass is `ink`; `muted` is not used on glass. A blur view never sits inside the view it blurs: `Screen` is the target and its header and footer stand outside it.
- **Pinned footer:** on glass with a hairline at its top; the content scrolls under it.
- **Motion:** a pressed card or button shrinks to 0.98; screens change over 220 ms, ease out. Reduce motion turns both off.
- **Section:** a heading in `verdict` (17 / 24, weight 600), one line under it in `meta`, then the cards.
- **Figure card:** a small label at the top, the value in `figureSmall` lower in the card, one `meta` line under it. At least 124 dp tall.
- **Grid:** short figures go two to a row, and an odd last card takes the full width. One column when the system font scale is above 1.3. Signals, state messages and the long notice are full-width cards.
- **States:** loading shows skeleton cards of the same shape. Warnings and errors are banners with the cards' radius. Empty and stale messages are full-width cards.
- **Chips on this page:** the unselected fill is `paper`, because `paperSunk` would not show.

### 7.1 Grade line and Panel

**Grade line.** New primitive `GradeLine` in `mobile/src/ui/`. It carries a grade wherever a signal is shown.

- An 18 dp icon (section 1), 6 dp, then the grade in `noteStrong` (15 / 20, weight 600). Icon and words are `ink`. No fill, no outline, no pill.
- The words are one accessible string, "Rule triggered · No edge after costs", exactly as in `gradeBadgeText()` (`mobile/src/features/signals/signal-types.ts:111`).
- Below 380 dp of width it is 14 / 20. If the longest grade still wraps, it wraps; it is never cut.
- Replaces: `GradeBadge` (`signal-card.tsx:30`), `Tag` used for grades, and the Note block of the earlier version of this document.

**Panel.** The primitive `Note`, kept for one use: the result after a challenge answer (7.14).

- `brandTint` fill, `radius.lg`, 20 dp padding. No mark and no margin column.
- Title in `verdict`, coloured `brand`. One sentence in `body`. One more in `note`, `inkSoft`. Then the screen's main button, inside the panel.
- The same fill and the same title colour for every result.

Verified in HTML: `docs/design/mocks/simple-discover.html?theme=green` (grade line), `simple-reveal.html?theme=green` (panel).

### 7.2 Signal row

The main object of the app. New primitive `SignalRow`. Replaces the cards in `features/signals/signal-card.tsx`, and one feed replaces `signal-feed.tsx` and `setup-feed.tsx`.

The three market cards (`features/discover/market-card.tsx`) are not signal rows: they show a price and open the coin's chart. They become list rows (7.6) in a group headed "Markets" below the feed: coin logo 32, the coin's name with its ticker under it, and at the right the price and the 24-hour change in tabular figures (`docs/design/MOBILE_IA.md` 7.2, D-1).

Four lines, top to bottom:

| Line | Content | Style |
|---|---|---|
| 1 | Coin logo 20; the ticker, weight 600, `ink`; the date and time ("13 Dec, 06:00 UTC") | `meta`, 8 dp between parts |
| 2 | What the rule saw, as the app words it today ("Price broke above its 24h high") | `claim` (17 / 24, weight 600), 4 dp above |
| 3 | The grade line (7.1) | 4 dp above |
| 4 | "Historical research, not financial advice." | `notice`, 6 dp above |

The full three-sentence notice (`SIGNAL_NOTICE`, `signal-types.ts:13`) is shown once at the end of the feed and once on the evidence screen, in `notice` (A0's placement decision, T-A5-20 TXT03). The row's short notice does not replace it.

- Padding 16 above and below, the gutter at the sides. One `line` hairline under each row.
- The whole row is one button and opens the signal's evidence. No chevron. Pressed state: `paperSunk` background, plus the Android ripple.
- **Not on the row:** the pair and time frame ("/ USD · 1h"), "Long", the count of past cases, what happened this time, R figures, the outcome bar and its three percentages, plan counts, rule codes. All are on the evidence screen (7.13).
- Evidence-qualified signals sort first, then pending, then not enough history, then no edge (the order already in `signal-types.ts`).
- Below 380 dp of width `claim` is 16 / 22, so the row holds at three lines and the notice.
- Measured in the green HTML mock at 390 px: each row is three text lines and the notice line; three whole rows and the start of "Markets" fit on an 844 px screen. At 360 px, before the narrow sizes are applied, the longest grade takes two lines.
- Verified in HTML: `docs/design/mocks/simple-discover.html?theme=green`, renders `docs/design/evidence/simple-green/discover-390.png` and `discover-390-full.png`.

### 7.3 Buttons

Replaces `Button` (`mobile/src/ui/primitives.tsx:162`, 53 uses).

| Variant | Rest | Pressed | Disabled | Replaces |
|---|---|---|---|---|
| **Primary** | `brand` fill, `onBrand` label | `brandPressed` fill | `paperSunk` fill, `muted` label | `primary` (6 uses), `dark` (1) |
| **Secondary** | `paperSunk` fill, no outline, `ink` label | `line` fill | `paperSunk` fill, `muted` label | `light` (26 uses) |
| **Choice** | `paper` fill, 2 dp `lineStrong` outline, `ink` label | `paperSunk` fill | `line` outline, `muted` label | new. Only for "Up" and "Down" in a challenge |
| **Text** | No fill, `brand` label, weight 600, no underline | `paperSunk` fill | `muted` label | `ghost` (4 uses) |
| **Destructive** | Secondary, with a `down` label and outline | `dangerTint` fill | as Secondary | new (Disconnect, Clear local data) |

- Sizes: 48 dp tall by default, 56 for the one main action of a screen. **Pill-shaped** (`radius.full`), as in the green look. Side padding 20; 28 on the 56 size. Label `button`. Optional leading icon, 20, 10 from the label.
- A button's label says what happens: "Place paper order", "Next challenge", "Sign in with wallet". Never "Submit" or "OK".
- Loading: the label stays, a 20 dp spinner replaces the leading icon, and the button is disabled and announced as busy. The width does not change.
- No gradient, no shadow, no inset highlight. The app's `gradient.button` and `shadow.button` stay retired: the Primary button is flat `brand`.
- The two challenge answers are **two equal Choice buttons** side by side, 56 dp tall: "Up" and "Down" with their arrows. Neither is green, dark or filled, so the layout does not suggest an answer. This replaces the green "Up" and dark "Down" pair of version 0.1.4. They are the one case of two buttons of equal weight.
- **One Primary button in view at most.** Destructive actions that sit in a settings list are rows, confirmed by the system alert (7.11).

### 7.4 Filter chip

Replaces `Chip` (`primitives.tsx:229`) as a control.

- 36 dp tall inside a 48 dp touch target, a pill, 16 dp side padding, 8 dp apart. Label 15 / 20, Inter 500.
- Unselected: `paperSunk` fill, no outline, `ink` label. Selected: `ink` fill, `paper` label. Role "button" with a selected state, as today.
- **A chip is always a control.** A label that cannot be pressed is plain `meta` text. This ends the five look-alike pills (`Chip` without `onPress`, `Tag`, `Eyebrow`, `GradeBadge`, HeroUI `Chip`), which are all retired.
- Filter labels are the ticker alone ("SOL", "BTC", "ETH"), because every pair is against USD.

### 7.5 Segmented control

Replaces `Segmented` (`primitives.tsx:332`), which is 40 dp today.

- 48 dp tall, a pill. Track: `paperSunk`, 4 dp padding, no outline. Selected segment: `paper` fill, a pill, `ink` label 600, no shadow. Others: `inkSoft` label 500. Selected and unselected differ in fill and in weight.
- Used for a chart's range, for a signal's plans, and for the two views of Play. There are no other in-screen tabs.

### 7.6 List and rows

Replaces `Row` (`primitives.tsx:500`), `Divider`, and the `Card` around every settings group.

- A list is rows on the page under an optional group heading (`meta`, weight 600, `muted`; 24 dp above it, 4 dp below). No box around the group.
- Row: at least 56 dp tall, 20 dp side padding. Optional 24 dp icon in `ink` with no tile, 16 dp from the text. Title in `bodyStrong`. Optional second line in `note`, muted. At the right: a value in `body` muted, or `chevron-right`, or a system switch.
- One `line` hairline between rows, starting at the text's left edge. None after the last row.
- Pressed: `paperSunk`.
- Fixed, short lists (settings) may use `@expo/ui` `List` and `ListItem`. Feeds use `FlatList`.

### 7.7 Disclosure

Replaces `Disclosure` (`primitives.tsx:93`).

- A list row with `chevron-down` at the right, which turns 180 degrees when open. The content opens in place below it, on the page, indented to the title. Closed by default (`mobile/src/ui/disclosure.ts`). Announced as expanded or collapsed.
- This is how detail is hidden without being withheld: plan levels, the method, rule codes.

### 7.8 Top app bar

Replaces `PageHeader` (`primitives.tsx:471`), `SectionHead` and `BackButton` (`features/discover/market-screen.tsx:40`). The mint wash at the top of `Screen` stays (2.1).

- **Tab roots** (Discover, Play, Trading diary): the title in `screenTitle` (28 / 34), left-aligned at the gutter, at the same height on all three. No line of text above it.
  - **Floating (T-PD-25):** the row floats over the content (`Screen`'s `floating`). At the top of the page it has no surface. Once content is under it, it stands on a glass strip with a hairline at its bottom, and the content blurs as it passes behind.
  - **Circle buttons** on the row have a 1 dp lighter edge. The back arrow is a glass circle (`tone="glass"`).
  - The status line (freshness on Discover) is `muted`, so it is the first line of the page under the row, not on the glass.
  - **Profile button (T-PD-23):** on the title's row at the right, a `brand` circle of 44 dp in a 48 dp target with the filled person icon in `onBrand`, labelled "Profile". It opens Profile.
  - **Status line:** optional, one `meta` line under the title ("Hourly close 05:00 UTC", 7.16; "Journey 2" on Trading diary). It was at the right of the title before the profile button took that place.
- **Profile's root:** the same bar with a back arrow (48 dp target, `arrow-left`, labelled "Back") before the title and no profile button. Back returns to the tab Profile was opened from.
- **Nested screens:** the native stack header from Expo Router: system back arrow, title in `bodyStrong`, `paper` background, no shadow. Do not draw a custom back button or a custom title in the content.
- The status bar has dark icons on `paper` on every screen. Under it, every screen starts with the wash (2.1). No screen has a dark or strongly coloured top.

### 7.9 Bottom navigation

Floating glass bar (T-PD-11), reshaped into an expanding pill (T-PD-23); both are the founder's direction. Code: `mobile/src/ui/tab-bar.tsx`, `mobile/src/ui/tabs.ts`, `mobile/src/app/(tabs)/_layout.tsx`.

- Three destinations, in order: Discover, Play, Trading diary. Profile is not on the bar (7.8); it stays a route of the tab navigator, so `/profile` links work and its screens keep the bar, with no tab selected.
- **Shape and placement:**
  - A fully rounded pill, as wide as its tabs, centred, at least 16 dp from the sides and 8 dp above the gesture area or nav buttons.
  - 6 dp of padding around the tabs and 4 dp between them. The screens run to the bottom edge and scroll under it.
- **Glass:**
  - `expo-blur` blur (36) with a white veil (`glass.veil`, 72%) so labels stay readable over charts.
  - A hairline `glass.edge`, a lit top rim `glass.rim`, and a soft two-layer `glass.shadow`.
  - **Solid `paper` instead of glass** under reduce transparency, under high-contrast text, and on Android below 12.
- **Icons:** the tab set in `src/assets/icons/tabs` (drawn for tradefolio.fi), 24 dp.
  - Inactive: outline, 1.75 stroke, `muted`.
  - Active: the filled form in `onBrand`.
- **Inactive tab:** the icon alone, 52 × 48 dp.
- **Active tab:** a filled `brand` pill, 48 dp tall, with the icon and the tab's name side by side.
  - The name is Inter 600, 15 / 20, `onBrand`; it follows the system font size up to 1.2.
  - The pill is as wide as its name needs, and never wider than the room the two other tabs leave.
  - The state never relies on colour alone: the active tab is wider, filled and named.
- **Raised (T-PD-25):** the active pill sits raised inside the glass bar: a short shadow under it and a lit top edge (`shadow.raised`).
- **Collapse on scroll (T-PD-25):** when the screen in front is scrolled down, the active tab's name fades and the pill narrows to its icon; it stays green and filled. Scrolling up, reaching the top, changing tab or opening another screen brings the name back. A move under 6 dp changes nothing. The tab keeps its full accessible name while collapsed.
- **Motion:** the pill's width and the label's opacity change over `motion.tabMs` (220 ms), ease out. Under reduced motion the tab switches at once.
- **Targets and accessibility:**
  - Each target is at least 52 × 48 dp.
  - The bar has role `tablist`; each tab has role `tab`, its full name as the label (also while the name is hidden) and its selected state.
- **Back:** the navigator keeps the history of tabs, so back returns to the tab the user came from.
- **Room for the bar:** `Screen` adds the bar's height (`TabBarSpace`) below the content and lifts a pinned footer above the bar.
- **Keyboard:** the bar hides while the keyboard is open.

### 7.10 Text field

New. The app has no text field primitive today.

- Label above the field in `noteStrong`, always visible. The placeholder is never the label.
- Field: 56 dp tall, radius `sm`, `paper` fill, 1 dp `lineStrong` outline, text in `body`. Focused: 2 dp `brand` outline. Error: 2 dp `down` outline, and below it `circle-alert` 16 with a `note` in `down` that says how to fix it. Helper text below in `note`, muted.
- Amounts use tabular figures, a numeric keyboard, and the unit as fixed text inside the field at the right.

### 7.11 Bottom sheet and dialog

New in tradefolio styling.

- **Bottom sheet**, for a short task that keeps the screen behind it in view (a paper order, a filter). `paper`, top corners `radius.sheet`, a 32 × 4 `lineStrong` handle, 20 dp padding, a scrim of `ink` at 40%. Title in `screenTitle`. One Primary button at the bottom, above the keyboard. Closes by drag, by the scrim, and by the system back gesture. Use the native sheet (`@expo/ui` `BottomSheet` or an Expo Router form sheet), not a hand-built overlay.
- **Dialog**, only to confirm something that cannot be undone (Clear local data, Disconnect). Use the system alert, as the four `Alert.alert` calls do today. The confirming action is named ("Clear data"), never "OK".
- A result that the user needs to keep reading (an order that was placed) is shown in the page, not in a dialog.

### 7.12 Banner

Replaces `Notice` (`primitives.tsx:571`, 40 uses) for system status.

| Kind | Background | Text and icon | Icon | Use |
|---|---|---|---|---|
| Warning | `warnTint` | `warn` | `triangle-alert` | Stale data, offline, a feature that is off |
| Error | `dangerTint` | `down` | `circle-alert` | Something failed |

- Full width inside the gutter, radius `md`, 16 dp padding, icon 20 at the top left, text in `note` at 15 / 21 with the first sentence in weight 600. Optional one Text button below.
- A banner is never `brand`: green means a control. Plain information that is neither a warning nor an error is ordinary text, not a banner.

### 7.13 Evidence screen and evidence block

**The screen**, top to bottom (`docs/design/SIMPLE_CHANGES.md` 2.2 has the build detail):

1. Line 1 of a signal row, with the year.
2. What the rule saw, in `claimLarge`.
3. The grade line.
4. In `note`, `muted`: the sample in words, "Checked on 2,781 past cases, 2020–2025."
5. "Historical research, not financial advice." in `notice`.
6. A Segmented control for the plans, when there are two.
7. The chart (section 8), with its band sentence under it, ending "Not a forecast."
8. Key and value rows: target, entry, stop, time limit and, once the signal is over, what happened.
9. Always visible, in `meta`: "Levels are relative to the reference entry, the next hourly open. Your own fill will differ, and acting before that open is not what was tested."
10. A group "More" with four Disclosure rows: "How this plan did before", "Market context", "Live record", "Chart key".
11. The full notice; the chart attribution.

One main button while the signal is open, fixed above the tab bar: "Paper trade this plan". None when it is over.

**The evidence block** is what "How this plan did before" opens. It replaces the stacked three-colour bar on today's signal card and detail screen.

- Opens with the sample, in words: "What happened after 2,781 past triggers, 2020–2025".
- Three rows, one per outcome, each with a label, a figure and a bar:

  | Label | Figure | Bar |
  |---|---|---|
  | Target hit first | 34% | `ink`, 8 dp tall, radius 4, length = share |
  | Stop hit first | 62% | same |
  | Neither within 24 hours | 4% | same |

- All three bars are `ink`. Length carries the number; the label carries the meaning. No `up` or `down` colour, and not `brand`, which means a control.
- Below: "Not a probability." in `notice`, then the net result after costs with its range, then "Long only · 1×" and "Fees and slippage modelled" as plain lines.
- A percentage is never shown without its count and period in the same block (reviewer note M2 in `docs/reviews/ux/T-DT-01.md`).

Verified in HTML: `docs/design/mocks/simple-evidence.html?theme=green`, renders `docs/design/evidence/simple-green/evidence-390.png` and `evidence-390-full.png`. The block inside the Disclosure is specified, not drawn.

### 7.14 Challenge

Replaces `features/play/challenge-card.tsx`.

**Before the answer**

1. One line: coin logo 20, the ticker, then "Real history, date hidden". `meta`.
2. **Question** in `claimLarge`. The text comes from the API (`c.question`) and is not rewritten here.
3. **Chart** of the history up to the cut-off (section 8). No card around it.
4. **Two equal choice buttons**, "Up" and "Down" (7.3), side by side, 56 dp tall. Neither is filled.
5. The Text button "Skip this one".
6. In `meta`: "No stakes, no points." and the text link "How it is scored", which opens the rule of the question, the market line and the method sentence, each in its existing words.

**After the answer**

1. The top line now gives the cut-off: "Cut-off 23 Nov 2026, 20:00 UTC". The question is not repeated.
2. The chart with the hidden part drawn.
3. A Panel (7.1):

   | Result | Title (today's wording, kept) |
   |---|---|
   | `CORRECT` | "Your read matched what happened" |
   | `INCORRECT` | "The market went the other way" |
   | `FLAT_NO_SCORE` | "Flat: not scored" |
   | `SKIPPED` | "Skipped. Here is what happened" |

   Under the title, the sentence the app builds today from the real result: the pair, "closed higher" or "closed lower", the change, the number of hours, and what the user chose. Then, in `note`, `muted`: "One past case says little about the next one." Then the Primary button "Next challenge".
4. The Text button "More about this case", which opens the explanation lines from the API, "The same picture has led both ways before." and the CoinGecko attribution.

- The panel looks the same for every result: the same mint tint, the same green title, no icon. The separate mint and coral reveal panels of version 0.1.4 do not come back. No confetti, no streak, no points, no sound. A missed read is shown exactly as calmly as a matched one.
- Nothing is animated at the reveal except the chart drawing its hidden part (section 10).
- Verified in HTML: `docs/design/mocks/simple-challenge.html?theme=green` and `simple-reveal.html?theme=green`, renders `challenge-390.png` and `reveal-390.png` in `docs/design/evidence/simple-green/`.

### 7.15 Sign-in

Replaces `SignInPanel` (`features/auth/sign-in-panel.tsx`), the gradient "Connect a Solana wallet" block (`profile-screen.tsx:94-115`) and `WalletUiConnectButton`: three entry points become one.

- Shown only where signing in adds something (saving paper trades across devices). Discover, signal evidence and challenges never ask.
- **One button and one line.** The button, with the `wallet` icon: **"Sign in with wallet"**. Directly under it, in `meta`: one short sentence saying what it is for ("Saves your paper trades to your wallet address."), then the app's existing sentence, whole: "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." No heading, no icon tile, no second paragraph.
- **The sentence about funds and the seed phrase is under the button every time the button appears.** It is never shortened and never behind a tap.
- The button is Primary on the paper portfolio, where signing in is the way forward, and Secondary on Profile, where people come for settings.
- No gradient, no network logo. The protocol (SIWS) and the session behaviour do not change.
- When connected: the wallet's short address in system monospace on a `paperSunk` box, and a Destructive button "Disconnect" at 48 dp.
- Verified in HTML: `docs/design/mocks/simple-paper.html?theme=green`, `simple-profile.html?theme=green`.

### 7.16 Freshness

Replaces `LiveDot` (`primitives.tsx:291`).

- "Hourly close 05:00 UTC" in `meta`, `muted`, at the right of a tab root's bar. No icon. When the data is older than expected: the same line in `warn` with `triangle-alert`, and the words say so ("Last update 03:00 UTC"). No pulsing dot.

### 7.17 Attribution

Keeps `Attribution` (`primitives.tsx:553`) and its wording: "Data provided by CoinGecko" as a Text button with `external-link`, 48 dp target, at the foot of every screen that shows prices.

### 7.18 First run

Replaces the welcome step in `features/onboarding/onboarding-screen.tsx` (a full-screen gradient with a glass price card).

- **No welcome slide.** The first screen is a real challenge (7.14) under the wordmark and one line in `body`: what this is and that it uses real history. The existing flow already goes welcome, then one challenge, then Discover; this removes the first of the three.
- One "Skip" only, as a Text button in the top bar, which goes to Discover (audit A-18).
- After the reveal, one Primary button leads to Discover. Sign-in is not offered here. It is offered later, in the paper portfolio, where it has a use (7.15).
- No progress dots, no permission requests, no notification prompt.

### 7.19 Website components

Not specified here. The website keeps its existing design and its existing components (section 5).

---

## 8. Charts

Charts are TradingView Lightweight Charts in a web view (ADR 0005), plus SVG sparklines. The theme below replaces the hand-written colours in `features/charts/rule-lines.ts`, `sparkline.tsx`, `candle-chart.tsx` and `tv/chart-html.ts`. All specified.

**On a chart,** candles are `chartUp` and `chartDown`, the rule's plan is ink, and what tradefolio.fi adds from history keeps the colour the app draws it in today (the band in the evidence mock is amber, from a real screenshot). `brand` is not used on a chart. The mocks show charts as crops of real version 0.1.3 screenshots; this revision does not redesign them.

| Element | Style |
|---|---|
| Background | `paper` |
| Grid | Horizontal lines only, `line` |
| Axis labels | `label` (12 sp), `muted`, tabular figures. Never 10. |
| Candle, price rose | `chartUp` |
| Candle, price fell | `chartDown` |
| Line chart and sparkline | `ink`, 1.5 dp, no area fill. The change figure beside it carries the sign and the up or down colour. |
| Crosshair | `lineStrong`, dashed. Read-out label: `ink` fill, `paper` text. |
| Plan: reference entry | `ink`, solid, 1.5 dp, labelled "Entry" |
| Plan: target and stop | `ink`, dashed, 1 dp, labelled in words with the level relative to the entry: "Target", "Stop" |
| Plan: 24-hour limit | A `paperSunk` box behind the candles, ending in a `lineStrong` edge, labelled "24 h limit" |
| Rule levels (24h high, 72h high, 72h mean, 168h mean) | `muted`, 1 dp, a different dash for each, each labelled at the right edge |
| Past-trigger band | As the app draws it today. It must let the candles show through. |
| Past-trigger markers | As the app draws them today. A circle for target first, a square for stop first, a small dash for neither. Explained in a legend with counts. |

- `chartUp` and `chartDown` are close in brightness (1.1 : 1), so a candle's direction is also readable from its shape and from the figures beside the chart. Hollow candles for "rose" would make this safer; that is a later change, not part of this revision.
- The band is the only place where a colour is used at partial opacity. It must let the candles show through.
- The band always carries its label, as a `meta` line under the chart, in the wording the app already builds (`features/charts/tv/overlays.ts:151`): how many past triggers, their dates, and "Not a forecast." The words "prediction" and "forecast" (other than in "Not a forecast") are never used.
- Every overlay has a text label on the chart. Colour and dash are never the only key.
- The text summary outside the canvas (`features/charts/summary.ts`) stays, for screen readers.
- Chart height: 280 dp on a detail screen, 200 dp in a challenge. The range control is a Segmented control (7.5) below the chart.
- The font inside the web view is Inter if it can be bundled into the chart page, otherwise the system sans. This needs a build to confirm.

---

## 9. Loading, error and empty states

Every screen that loads data has four states: loading, content, empty, error. All specified.

**Loading**
- First load: skeleton blocks in `paperSunk`, radius 4, in the shape of the rows they stand for (a meta line, a claim line, a grade line, a notice line). They do not shimmer. The screen title and the navigation are real from the first frame.
- Never show the empty state while the first load is still running.
- Refresh: keep the content on screen; the freshness line reads "Updating…".
- A button that is working shows its spinner (7.3). No full-screen spinner anywhere.
- Replaces `Skeleton` (`primitives.tsx:617`) in colour only; its "Loading" label stays.

**Empty**
- Plain text at the top of the content area, left-aligned: one sentence in `body` that says why it is empty, and at most one Secondary button that leads somewhere useful. No illustration, no icon tile, no centred block.
- Discover: "No setups right now. We only show one when a tested condition appears." (`EMPTY_FEED_TEXT`, ADR 0003 §2a) with "Practise on history".
- Paper portfolio: "No paper trades yet." with "Find a signal to practise on".
- Play, when every challenge has been seen: "You have seen every challenge in the current set."

**Error**
- An Error banner (7.12) where the content would be: what failed, in plain words; what the user can do; one Text button "Try again". Example: "Could not load signals. Check your connection and try again."
- Offline: a Warning banner above content that is still on screen: "You're offline. Showing the last update, 05:00 UTC."
- One part failing does not blank the screen. If the chart fails, the verdict and the text still show.
- A field error sits under its field (7.10). An error never appears only as a colour.
- Errors do not apologise and do not blame. They never show a status code or a host name.

**Success**
- Shown in the page where the action happened, as ordinary text with a `check` in ink: "Paper order placed. It fills at the next hourly open." It is not a control, so it is not `brand`.

---

## 10. Motion and haptics

**Principle: nothing moves unless the user caused it or the data changed.**

| Token | Value | Use |
|---|---|---|
| `motion.press` | 120 ms, ease-out | Colour change on press, hover and selection |
| `motion.expand` | 200 ms, `cubic-bezier(0.2, 0, 0, 1)` | A Disclosure opening; a chevron turning |
| `motion.mark` | retired | There is no mark to draw |
| System default | | Screen transitions and sheets: leave them to the platform |

- **At a challenge reveal** the chart draws its hidden part and the panel appears. Nothing else moves, and nothing differs between a matched read and a missed one.
- Not used: entrance animations, staggered lists, scroll-triggered reveals, parallax, counting numbers, looping or pulsing indicators, tilted or floating elements.
- A price that updates simply changes. It does not flash, slide or count.
- With reduced motion on (the system setting; `prefers-reduced-motion` on the web), every duration above is 0.
- Retired: `motion.revealMs 420` and `staggerMs 60` in `tokens.ts`.

**Haptics.** The app has no haptics library today (`expo-haptics` is not in `mobile/package.json`). Standard Android controls give their own feedback and that is enough for now. If `expo-haptics` is added later (a new native dependency, so it needs A0's approval and a rebuild), use it in three places only:

| Moment | Feedback |
|---|---|
| A challenge answer is locked in | One light tap |
| The reveal | The same light tap, whether the answer was right or wrong. It marks the moment; it is not a reward. |
| A paper order fails | The system's error pattern |

Never on scrolling, on navigation, on a price change or on a successful order. Always through the call that follows the user's system setting.

---

## 11. Accessibility

Target: the WCAG 2.2 level AA criteria, applied to the app.

| Requirement | Rule |
|---|---|
| Touch target | At least 48 × 48 dp. A smaller visual (a 36 dp chip) sits inside a full-size target. Targets do not overlap. |
| Text contrast | At least 4.5 : 1. Every text token in section 2 passes on `paper`. `muted` is the lightest text colour allowed, and on `brandTint` or `paperSunk` small text uses `inkSoft` (2.2). Measured on the green mocks with `docs/design/mocks/simple-contrast.js`: the lowest text in an app mock is 4.7 : 1 (`muted` on the wash). |
| Non-text contrast | Control outlines use `lineStrong` (3.4 : 1). `line` is decoration only. |
| Colour is never the only signal | Grades have an icon and words. Price change has a sign. Chart overlays have labels and dash patterns. Selection changes weight as well as colour. |
| Text size | Minimum 12 sp. Notices 13 sp. Font scaling stays on; layouts wrap. At the largest setting a signal row grows taller; nothing is cut. |
| Screen reader, signal row | One element with the role "button". It reads in this order: the coin, the trigger time; what the rule saw; the grade, "Rule triggered · No edge after costs"; the notice. Hint: "Opens the evidence". The grade's icon is hidden from the reader because the words say it. |
| Screen reader, chart | The canvas is hidden; the text summary beside it is read. |
| Focus | The platform's focus highlight, or a 2 dp `brand` ring; no control removes it. |
| Motion | Section 10. Nothing flashes. |
| Language | Plain words, sentence case, no unexplained abbreviations. See `CONTENT_GUIDELINES.md`. |
| Time | Times are shown in UTC and say so. |
| Headings | One `h1` per web page; headings in order. In the app each screen has one title. |

**Dark theme.** Not designed. The app stays light-only (`userInterfaceStyle: light` in `mobile/app.json`). A dark palette is a separate task: the starting values `#111418` (paper), `#E8EAED` (ink, 15.3 : 1), `#A3ACB7` (muted, 8.0 : 1) and `#9DB1FF` (pencil, 8.9 : 1) pass by calculation, but they have not been rendered and must not ship as they are.

**Not tested.** No screen reader, no device at large font size, no colour-blind simulation, and no keyboard pass on the app have been run for this system. Each is a check for the build tasks.

---

## 12. The rest of the website

Not specified here. The website keeps its existing design (section 5).

---

## 13. Map from the existing code to this system

### 13.1 App colour tokens (`mobile/src/theme/tokens.ts`)

"On main" is the green app before T-DT-07. `docs/design/SIMPLE_CHANGES.md` 1.1 gives the same map from what T-DT-07 steps 1 and 2 built.

| On main | Becomes | Note |
|---|---|---|
| `ink #0B2A22` | `ink`, the same value | |
| `inkMuted #5F706A` | `muted`, the same value | |
| `inkSoft` | `inkSoft`, the same value | For small text on a tinted fill |
| `white`, `page #F5FAF7` | `paper #FFFFFF` | Also replaces the 30 hand-written `'#fff'` |
| `grey50` | `paperSunk`, the same value | |
| `mint100` | `brandTint`, the same value | The panel after a challenge answer only, not a card background |
| `grey100`, `tint` | removed | |
| `hairline` | `line`, the same value | |
| `hairlineStrong` | `lineStrong #7F8E88` | The old value is 1.3 : 1 and cannot outline a control |
| `brand`, `brand700` | `brand`, `brandPressed`, the same values | As the action colour |
| `brand` as a selected chip | `ink` | A selected chip is ink (2.2). The active tab is `brand`. |
| `brand600` | `up`, the same value | For change figures |
| `brand300`, `brand400`, `live`, `liveRing`, `night`, `onDark`, `onDarkSoft` | removed | No dark surfaces, no live dot |
| `amberInk`, `amberTint` | `warn`, `warnTint`, the same values | `amber` is removed |
| `coralInk`, `coralTint` | `down`, `dangerTint`, the same values | `coral` is removed |
| `up #1B8F6D`, `down #E0604C` | `chartUp`, `chartDown`, the same values | For candles and chart lines only: they fail 4.5 : 1 as text |
| `flat #8A9893` | `flat #5F706A` | The old value is 3.0 : 1 |
| `gradient.page` | `gradient.wash`, the same colours, 200 dp tall | The other seven gradients are removed |
| `shadow.*` (3) | removed | |
| `radius.*` (7) | `radius.sm 12`, `md 16`, `lg 26`, `sheet 32`, `full` | 4.3 |
| `space.*` (3) | the scale in 4.1 | |
| `motion.*` (2) | the tokens in section 10 | |
| `font.*` (6) | `display`, `sans`, `sansMedium`, `sansSemibold`, `mono` | 3.1. General Sans becomes Instrument Sans; Geist Mono is dropped. |
| `features/shell/data-access/use-theme.ts` | removed | The starter's second palette; it also sets the status-bar icon colour (A-03) |

### 13.2 App type roles (`mobile/src/ui/text.tsx`)

| Today | Becomes |
|---|---|
| `display` 34, `title` 26 | `screenTitle` 28; `claimLarge` 22 where it states what a rule saw |
| `cardTitle` 19 (19 uses) | `claim` 17 when it is what the rule saw; `bodyStrong` 16 otherwise |
| `price` 36, `priceSmall` 22 | `figure` 34, `figureSmall` 21 |
| `lead` 16, `body` 15 | `body` 16 |
| `bodyStrong` 15 | `bodyStrong` 16 |
| `button` 15 | `button` 16 |
| `small` 13 (96 uses) | `meta` 13 for meta lines and `notice` 13 for notices; everything else moves up to `note` 15 or `body` 16 |
| `micro` 11.5 (48 uses), `eyebrow` 11.5 | removed. `label` 12 for navigation and axes only; other uses become `meta` 13 |
| `mono` 12.5 | system monospace at 13, for hashes and addresses only |
| 31 `fontSize` overrides, 9.5 to 48 | removed; each takes a role |

### 13.3 App components

| Today (`COMPONENT_INVENTORY.md` §2.5) | Action | Section |
|---|---|---|
| `T` | Keep; new roles | 3.2 |
| `Icon` | Keep; four sizes, stroke 2 | 6.1 |
| `Card`, `PressableCard` | Retire. Each use becomes a row, a section or a banner. | 7 |
| `Disclosure` | Keep as a row, drop the card | 7.7 |
| `IconTile` | Retire | 6.1 |
| `Gradient` | Keep for one use, the wash at the top of `Screen` | 2.1 |
| `Button` | Keep; five variants, pill-shaped, no gradient | 7.3 |
| `Chip` | Keep as a control only | 7.4 |
| `Tag`, `Eyebrow`, `GradeBadge` | Retire. Grades become a grade line; other labels become `meta` text. | 7.1, 7.4 |
| `LiveDot` | Replace with the freshness line | 7.16 |
| `Segmented` | Keep; 48 dp | 7.5 |
| `Screen` | Keep the shell and the wash (200 dp); remove the translucent scrim | 7.8, 2.1 |
| `PageHeader`, `SectionHead`, `BackButton` | Replace with the top app bar and native stack headers | 7.8 |
| `Row`, `Divider` | Keep; no icon tile; hairline from the text edge | 7.6 |
| `Attribution` | Keep | 7.17 |
| `Notice` | Split: Banner for status, plain text for findings and for empty states | 7.12, 9 |
| `Skeleton` | Keep; `paperSunk` | 9 |
| `AssetMark` | Retire | 6.2 |
| `CoinMark` | Keep; the only coin component | 6.2 |
| `Wordmark` (text arrow on a gradient tile) | Keep its shape: a flat `brand` tile with the Lucide `trending-up` icon, then the name with a green ".fi" (`BRAND.md` section 4) | |
| `LivePrices` (glass card) | Retire | |
| `SignInPanel` and two other entries | One sign-in block | 7.15 |
| `ChallengeCard` | Rebuild as the challenge | 7.14 |
| `signal-card.tsx`, two feeds | One signal row, one feed | 7.2 |
| `market-card.tsx` | A list row with the price, in a "Markets" group below the feed | 7.6, 7.2 |
| HeroUI Native and `className` files (16 files) | Remove from every screen that ships; rebuild the wallet block and Activity with the primitives | 7.6, 7.15 |
| Ionicons | Replace with Lucide | 6.1 |
| Missing: text field, bottom sheet, destructive button, empty and error components | Add | 7.10, 7.11, 7.3, 9 |

### 13.4 Website (`web/src/main.css`)

No change. The website keeps its existing design (section 5).

### 13.5 Coinbase Design System

The brief asks whether Coinbase Design System components can be reused. **Decision: borrow its patterns, do not add it as a dependency.**

- **It does not fit the app's versions.** `@coinbase/cds-mobile` 9.30.1 declares peer dependencies of `react ~19.1.2`, `react-native ~0.81.5` and `react-native-reanimated 4.1.1`, and also needs `@shopify/react-native-skia` and `lottie-react-native` (npm registry, read 2026-12-13). The app is on `react 19.3.0`, `react-native 0.88.0` and `react-native-reanimated 4.7.1`, with neither Skia nor Lottie. I did not install it; the mismatch is in its declared ranges.
- **It would be a third component system.** The inventory's first finding is that the app already has two. The work ahead is to remove one, not to add one.
- **Its look is Coinbase's.** Nearly every token would be overridden.
- What is worth borrowing, as ideas: a list row built from fixed slots (media, title and description, detail, accessory), which is 7.6; spacing only from tokens; and one content column per screen.

---

## 14. What ships when

The freeze is 2026-12-15 11:59 UTC.

| Order | What | Task | State on 2026-12-13 | Build detail |
|---|---|---|---|---|
| 1 | Tokens, fonts, type roles and primitives | T-DT-07, steps 1 and 2 | Built to the Checked version of this document (`agent/mobile`, commit `94b8aef`); to be reworked to green | `docs/design/SIMPLE_CHANGES.md` section 1 |
| 2 | Discover and the signal evidence screen | T-DT-07, step 3 | Held for this revision | Section 2 there |
| 3 | First run, Play, the paper portfolio and the order sheet | T-DT-08 | Not started | Section 3 there |
| 4 | Profile, sign-in, settings, the wordmark; remove HeroUI and Ionicons from shipped screens; the icon and splash | T-DT-09 | Not started | Section 4 there |

- **The website is not in this list.** It keeps its existing design (section 5).
- Steps 1 and 2 ship together: they change every screen's look at once.
- The icon ships with step 2 or later. Its files are being remade in green (`docs/design/BRAND.md` section 5) and are not ready.
- After each of T-DT-07, T-DT-08 and T-DT-09, the Design Lead reviews the screenshots against this document (`docs/design/reviews/`).
- The founder has said app comments will follow; they may change this document.
- Not before the freeze: anything in `docs/design/MOBILE_IA.md` section 8. Those are proposals and need the founder's approval.
