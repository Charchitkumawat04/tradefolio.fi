# DESIGN.md: the tradefolio.fi design system

Direction: **Checked, simplified**. The founder chose Checked on 2026-12-13 from `docs/design/DIRECTIONS.md`, then asked the same day for it to be made simpler (task T-DT-12).
Owner: DL. Tasks T-DT-03 Part B and T-DT-12 Part B.

**What changed in the simpler revision:** sections 1, 2.2, 3, 4.3, 5, 7.1 to 7.5, 7.8, 7.9, 7.13 to 7.16, 7.19, 10 and 12. `docs/design/SIMPLE_CHANGES.md` lists every change for the build; `docs/design/SIMPLIFY.md` gives the reasons.

This file is the single source for how tradefolio.fi looks and behaves, on the website and in the Android app. Brand rules are in `docs/design/BRAND.md`. Wording rules are in `docs/design/CONTENT_GUIDELINES.md`. Product facts and required notices are in `PRODUCT.md`.

**How to read the status words.** "Verified" means it was rendered in a browser and measured, and the evidence path is given. "Specified" means it is a design decision that has not yet been built or rendered. Nothing in this file has been rendered in the Android app.

## Contents

1. The idea, and the six rules that follow from it
2. Colour
3. Type
4. Spacing, shape and elevation
5. The landing page
6. Icons and coin logos
7. Components
8. Charts
9. Loading, error and empty states
10. Motion and haptics
11. Accessibility
12. The rest of the website
13. Map from the existing code to this system
14. What ships when

---

## 1. The idea

Every signal is a claim. tradefolio.fi shows it with its grade, in as few words as the truth allows.

This is the Checked direction after the founder's instruction of 2026-12-13 to make it simpler (task T-DT-12). The reasons, the sources and the word counts are in `docs/design/SIMPLIFY.md`. The list of changes for the build is in `docs/design/SIMPLE_CHANGES.md`. The version before this one is at commit `e0e516a`.

Six rules decide most questions before they are asked.

1. **One typeface.** Libre Franklin for everything. No serif and no italic. Hierarchy comes from size and weight.
2. **Blue means "you can tap this".** Pencil blue is for the one main button, text links, the active tab, a switch that is on and the focus ring. Its one other use is the title of the panel after a challenge answer. It is never used for a statement, a grade or decoration, and never for "price up".
3. **Green and red belong to the chart.** They mean price up and price down, nothing else. A grade is never green or red. A button is never green or red.
4. **A signal is four lines, not a card.** Coin and time; what the rule saw; the grade; the notice. Content sits on the page and is separated by space or one hairline. There are no shadows, no gradients and no nested containers.
5. **One main action on a screen.** At most one filled button is in view. Detail is one tap away. Nothing material is hidden to save words; `docs/design/MOBILE_IA.md` 7.7 lists what must stay in view.
6. **Every screen has a word budget** (`docs/design/SIMPLE_CHANGES.md` section 6). A new line of text has to take the place of one that is there.

**The grade line** is the product's one fixed phrase. It is a small icon and the grade in bold black text (7.1):

| Grade (ADR 0003 §2) | Icon (Lucide) |
|---|---|
| "No edge after costs" | `circle-minus` |
| "Not enough history to judge" | the icon the app uses for this grade today |
| "Evidence-qualified" | `circle-check` |
| "Evaluation pending" | `clock` |

The icon is black, like the words. It is never the only signal: the words always say the same thing.

**What this revision drops from Checked:** the serif and its "second voice"; blue text for our verdict; the mark in a 36 dp margin; the Note block on rows. `docs/design/SIMPLIFY.md` section 5 gives the reason for each.

Proof of the revision (verified, static HTML at 390 px and 1440 px): `docs/design/evidence/simple/`, from `docs/design/mocks/simple-*.html`.

---

## 2. Colour

Light theme only. A dark theme is not designed; see section 11.

### 2.1 Tokens

Names are the same on both platforms. On the website they are CSS custom properties with the prefix `--tf-`. In the app they are keys of `color` in `mobile/src/theme/tokens.ts`.

| Token | Web | App | Value | Use | Contrast on paper |
|---|---|---|---|---|---|
| Paper | `--tf-paper` | `paper` | `#FFFFFF` | Page and screen background | |
| Paper, sunk | `--tf-paper-sunk` | `paperSunk` | `#F4F6F8` | Pressed row, skeleton block, input fill, the box around a hash | |
| Ink | `--tf-ink` | `ink` | `#15181C` | Main text. The rule's voice. Selected chip. Active navigation item. | 17.8 : 1 |
| Ink, second | `--tf-ink-2` | `ink2` | `#2D333A` | Running text of more than one line (the hero lead, explanations) | 12.8 : 1 |
| Muted | `--tf-muted` | `muted` | `#57606A` | Secondary text: meta lines, notices, inactive navigation | 6.4 : 1 (5.9 on sunk) |
| Line | `--tf-line` | `line` | `#E1E5EA` | The hairline between rows. Decoration only: nothing may depend on seeing it. | 1.3 : 1 |
| Line, strong | `--tf-line-strong` | `lineStrong` | `#858F9B` | Outline of an unselected chip, an input, a secondary button. Chart axis. | 3.3 : 1 |
| Pencil | `--tf-pencil` | `pencil` | `#1D3FD0` | Controls: the main button, text links, the active tab, a switch that is on, the focus ring. Not a statement (2.2). | 7.9 : 1 |
| Pencil, pressed | `--tf-pencil-pressed` | `pencilPressed` | `#1733AD` | Primary button when hovered or pressed | 9.9 : 1 |
| Pencil, tint | `--tf-pencil-tint` | `pencilTint` | `#EDF0FD` | Background of the panel after a challenge answer, and of the step numbers on the website. Rare. | pencil on it 6.9 : 1 |
| On pencil | `--tf-on-pencil` | `onPencil` | `#FFFFFF` | Text and icon on a pencil button | 7.9 : 1 |
| Up | `--tf-up` | `up` | `#0B7A58` | Price rose: chart line or candle, change figure | 5.3 : 1 |
| Down | `--tf-down` | `down` | `#B93A22` | Price fell: chart line or candle, change figure. Also errors. | 5.7 : 1 |
| Flat | `--tf-flat` | `flat` | `#6B7480` | No change; the "timeout" share in an outcome bar | 4.7 : 1 |
| Warn | `--tf-warn` | `warn` | `#8A4B00` | Text and icon of a warning (stale data, offline) | 6.8 : 1 |
| Warn, tint | `--tf-warn-tint` | `warnTint` | `#FFF3E4` | Background of a warning banner | warn on it 6.2 : 1 |
| Danger, tint | `--tf-danger-tint` | `dangerTint` | `#FDECE8` | Background of an error banner. Text on it uses Down. | down on it 5.0 : 1 |

Contrast ratios were computed from the hex values with the WCAG 2 formula. Every text pair is above 4.5 : 1. Line is the only token below 3 : 1 and it carries no meaning.

Coin logos keep their own brand colours (section 6). They are the only other colour on screen.

### 2.2 Rules of use

- **One pencil button in view at most.** If a screen needs a second action, it is a Secondary button (`paperSunk` fill, ink label) or a text link.
- **Pencil means "you can tap this".** The main button, text links, the active navigation item, a switch that is on, the focus ring. It is not used for a grade, a verdict or any other statement. Its one use that is not a control is the title of the panel after a challenge answer, on `pencilTint`.
- **A selected filter chip is filled ink with white text.** The selected segment of a segmented control is a `paper` segment on a `paperSunk` track.
- **Text links are pencil, weight 600.** In running footer text they are `muted` and underlined. A row that opens something shows a chevron.
- **Up and down always come with a sign, a word or an arrow.** "+1.2%", "Target hit first". Colour alone never carries it.
- **Pencil is never placed next to up or down as a third state.** Pencil against Up is 1.5 : 1 and against Down 1.4 : 1; they cannot be told apart by brightness, so they must never be the only difference between two things.
- **No gradients, no shadows, no translucent layers.** Every colour is flat and opaque.
- **No tinted tiles behind icons.**

### 2.3 What is retired

The green system (`--brand #0E5C48` and its family, the seven gradients, the amber and coral accents, the mint and grey tints) is retired by this document. It stays in the code until each screen or section is rebuilt; section 13 maps every old token to a new one. During the change-over the two sets live side by side, which is why the new website tokens carry the `--tf-` prefix: `--ink` still means the old green ink until the last green section is gone.

---

## 3. Type

### 3.1 Families

| Role | Family | Weights used | Licence | Website package | App package |
|---|---|---|---|---|---|
| Everything | **Libre Franklin** | 400, 500, 600, 700 | SIL OFL 1.1 | `@fontsource-variable/libre-franklin` 5.3.1 (`wght.css`) | `@expo-google-fonts/libre-franklin` 0.4.2 (`400Regular`, `500Medium`, `600SemiBold`, `700Bold`) |

The package name, version and licence were read from the npm registry on 2026-12-13. It is self-hosted by the build; the page makes no request to a font service. This is the same mechanism the website (`@fontsource/*`) and the app (`@expo-google-fonts/*`) already use.

- **One family.** Literata, which the earlier version of this document used for "the rule's voice", is removed from the website and the app: its packages, its imports and its licence entry.
- **No italic.**
- **Fallback.** `'Helvetica Neue', Arial, sans-serif`.
- **No monospace font is bundled.** A string that a person compares character by character (a SHA-256 value, a wallet address) uses the system monospace stack: `ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace` on the web, `monospace` in the app. Nothing else is set in monospace.
- **Numbers** use the sans with tabular figures (`font-variant-numeric: tabular-nums`; `fontVariant: ['tabular-nums']`), so columns and changing prices do not shift.
- Retired: Literata, General Sans, Inter, Instrument Sans, Instrument Serif, Geist Mono. General Sans is the only one with a restrictive licence, so dropping it also removes the install-time download in `mobile/scripts/fetch-general-sans.sh`.

### 3.2 Scale: app

Sizes are in sp (they follow the user's font size setting). Line height is in sp too. The role names are the ones already in `mobile/src/ui/text.tsx`, so that the simpler revision changes values and not call sites.

Seven text sizes (28, 22, 17, 16, 15, 13, 12) and one figure size.

| Role | Family, weight | Size / line | Tracking | Use |
|---|---|---|---|---|
| `screenTitle` | Franklin 600 | 28 / 34 | −0.56 (−0.02 em) | The title of a tab's root screen |
| `claimLarge` | Franklin 600 | 22 / 28 | −0.33 | What the rule saw, on the evidence screen; the challenge question |
| `claim` | Franklin 600 | 17 / 24 (16 / 22 below 380 dp of width) | 0 | What the rule saw, in a signal row |
| `says` | retired | | | Renders as `body` until its call sites are gone |
| `lead` | Franklin 600 | 22 / 28 | −0.33 | The one line that opens a screen ("Practise with virtual money") |
| `verdict` | Franklin 600 | 17 / 24 | 0 | The title of the panel after a challenge answer |
| `note` | Franklin 400 | 15 / 21 | 0 | A supporting sentence, usually `muted` |
| `noteStrong` | Franklin 600 | 15 / 20 (14 / 20 below 380 dp of width) | 0 | The grade line |
| `body` | Franklin 400 | 16 / 24 | 0 | Explanations, settings descriptions |
| `bodyStrong` | Franklin 600 | 16 / 24 | 0 | List row titles, emphasised body |
| `figure` | Franklin 600 | 34 / 40 | −0.68 | The current price on a chart screen; a paper balance |
| `figureSmall` | Franklin 600 | 21 / 27 | −0.21 | A figure in a row |
| `button` | Franklin 600 | 16 / 20 | 0 | Button labels |
| `meta` | Franklin 400 | 13 / 18 | 0 | Pair, time frame, timestamp. The pair itself is weight 600 in ink. |
| `notice` | Franklin 400 | 13 / 18 | 0 | Required notices. Never smaller than this. |
| `label` | Franklin 500 | 12 / 16 | 0 | Bottom navigation labels; chart axis labels. The smallest size in the app. |

Rules:

- Sentence case everywhere. No all-capitals labels. No small label above a heading.
- At most one `lead` or `figure` per screen.
- Font scaling stays on. Text must wrap, not shrink or cut. Cap scaling only on `figure` (at 1.4), because a clipped price is worse than a smaller one.
- No text below 12 sp.

### 3.3 Scale: website

In CSS pixels.

Two layouts: under 900 px and from 900 px up. All Libre Franklin.

| Role | Weight | Under 900 px | 900 px and up | Tracking |
|---|---|---|---|---|
| Headline (`h1`) | 650 | 40 / 44 | 68 / 72 | −0.025 em; −0.035 em from 900 px |
| Section heading (`h2`) | 650 | 28 / 34 | 40 / 46 | −0.02 em |
| The finding ("0 of 24") | 700 | 72 / 72 | 128 / 120 | −0.04 em, tabular figures |
| The line under the finding | 600 | 22 / 28 | 28 / 36 | 0 |
| Step heading (`h3`) | 600 | 19 / 26 | 22 / 28 | 0 |
| Lead | 400 | 19 / 28 | 22 / 32 | 0 |
| Body | 400 | 17 / 26 | 17 / 26 (19 / 30 beside the finding) | 0 |
| Claim (in the example) | 600 | 20 / 26 | 24 / 32 | 0 |
| Grade line | 600 | 15 / 20 | 15 / 20 | 0 |
| Question (a disclosure's title) | 600 | 17 / 26 | 17 / 26 | 0 |
| Button | 600 | 17 / 24 | 17 / 24 | 0 |
| Small | 400 | 14 / 20 | 14 / 20 | 0 |
| Notice, meta | 400 | 13 / 18 | 13 / 18 | 0 |
| Wordmark | 700 | 18 | 18 | −0.01 em |

Every row is verified in `docs/design/mocks/simple-landing.html` at 390 px and 1440 px. Widths between them were not rendered.

Running text is at most 34 em wide (about 70 characters). Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

---

## 4. Spacing, shape and elevation

### 4.1 Spacing

One scale, on a 4-point grid, for both platforms. Named by size.

| Token | Value | Typical use |
|---|---|---|
| `space.1` | 4 | Icon to its label in a navigation item |
| `space.2` | 8 | Between chips; between a coin logo and its pair |
| `space.3` | 12 | Between a button and the line under it |
| `space.4` | 16 | Row padding, bottom |
| `space.5` | 20 | **Screen gutter** on a phone; row padding, top |
| `space.6` | 24 | Between unrelated blocks inside a section |
| `space.8` | 32 | Website gutter from 600 px up; between sections in the app |
| `space.10` | 40 | Bottom of the hero on a phone |
| `space.12` | 48 | **Minimum touch target** in the app |
| `space.16` | 64 | Website section padding, tablet |
| `space.24` | 96 | Website section padding, desktop |

- **There is no margin column.** The 36 dp column that held a mark beside every note is retired with the mark. Every line of a signal starts at the gutter.
- Related things sit closer than unrelated things: 2 to 4 between a line and its own second line, 10 to 14 between parts of one signal, 18 to 20 between signals.
- Values that are not on the scale are allowed only as optical corrections of 1 or 2, with a comment that says why.
- The app replaces `space.gutter 20`, `cardPad 18` and `section 28` in `tokens.ts` with this scale. The gutter stays 20.

### 4.2 Website layout

| | Under 900 px | 900 px and up |
|---|---|---|
| Container | full width | 1120 px maximum, centred |
| Gutter | 20 px | 40 px |
| Columns | 1 | 2 in the first screen, in "What the research found" and in "Get the app"; 3 for the steps; 1 for the questions |

Section 5.3 has the layout of each part. Content is left-aligned at every width. The one exception is a single short line under a full-width button, which is centred under it.

### 4.3 Shape

| Token | Value | Use |
|---|---|---|
| `radius.sm` | 8 | Inputs, the box around a hash |
| `radius.md` | 16 (was 10) | Buttons; banners; the track of a segmented control (its selected segment is 12) |
| `radius.lg` | 16 | The top corners of a bottom sheet; a dialog; the panel after a challenge answer |
| `radius.full` | 9999 | Coin logos, an avatar, a radio dot, and filter chips |

- Rows, sections and screens have **no radius**: they are not boxes.
- Filter chips are fully round. Buttons are rounded rectangles, never pills.
- On the website the example's surface has a 20 px radius, 28 px from 900 px.
- The app's current `radius.card 26`, `cardSmall 16`, `nav 22`, `pill 100` and `sheet 32` are retired.

### 4.4 Elevation

There is no shadow anywhere in the system.

| Level | What | How it separates |
|---|---|---|
| 0 | Page, rows, sections | Space, or one `line` hairline |
| 1 | Sticky top bar, bottom navigation | One `line` hairline on the inner edge; `paper` background |
| 2 | Bottom sheet, dialog, menu | A scrim behind it (`ink` at 40% opacity) and `radius.lg`; no shadow |

The app's `shadow.card`, `shadow.float` and `shadow.button`, and every website `--sh-*` token, are retired.

---

## 5. The landing page

**Reference build (verified):** `docs/design/mocks/simple-landing.html` with `docs/design/mocks/simple.css`. Where this section and the mock disagree, the mock wins and this section should be corrected.

**Renders (verified, Chromium):** `docs/design/evidence/simple/landing-390.png`, `landing-390-first-view.png`, `landing-1440.png`.

The Checked hero that T-DT-04 built from the earlier version of this section stays live until the landing task replaces it.

### 5.1 What it has to do

One message, one action, one piece of proof, and then only what a first-time visitor would miss. Measured on the mock: 3.3 phone screens (390 x 844) with every disclosure closed, and 238 visible words outside the notices and the hash values (243 at 1440 px). The limits are 5 screens and 250 words.

### 5.2 Content, in order

Every string is in the mock. Figures are the ones the page already publishes.

| # | Part | Content |
|---|---|---|
| 1 | Top bar | The tick and "tradefolio.fi". From 900 px, three text links: "How it works", "Research", "Questions". At the right, the text link "Download". No button. Not sticky. |
| 2 | Headline | "Question every trading edge." |
| 3 | Lead | "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs." |
| 4 | Main button | "Download for Android" |
| 5 | One line under it | "Free. No trading happens in the app. Paper trades are virtual." |
| 6 | The example | A `figure`: its caption ("An example the app published on 12 Dec 2026"); the four lines of a signal row (7.2); one sentence with the count, the period and what happened; the full three-sentence notice under a hairline |
| 7 | How it works | Three numbered steps, each a title and one sentence. The second names fees, spread and slippage. The third says "no deposits, payouts or prizes". |
| 8 | What the research found | "0 of 24" as the largest text after the headline; "rule–coin pairs passed the test."; one sentence saying what the 24 are |
| 9 | Get the app | One sentence with the version and the size; the same main button; one disclosure directly under it, "Check the file before you install", with the steps and the two SHA-256 values |
| 10 | Questions | Seven disclosures. The method and the limits are two of them, in their existing words. |
| 11 | Footer | Wordmark; "Past results don't guarantee future results."; three text links; the year and the update date |

There are no screenshots on the page. Each picture of a signal would need the full notice beside it. One real screenshot may return after the app is rebuilt, in the first screen at desktop width, with its notice.

### 5.3 Layout

| | Under 900 px | 900 px and up |
|---|---|---|
| Container | Full width, 20 px gutter | 1120 px maximum, centred, 40 px gutter |
| First screen | One column: text, then the example | Two columns, the text at the left and the example at the right, 480 px wide, 80 px apart |
| Steps | One column, the number at the left of each | Three columns |
| Research | One column | The figure at the left, the sentence at the right |
| Get the app | One column | The text and button at the left, the disclosure at the right |
| Questions | One column | One column, 800 px maximum |
| Section padding | 48 px above and below | 96 px |

- Sections are separated by their padding and one `line` hairline.
- The example sits on `paperSunk` with a 20 px radius (28 px from 900 px). It is the page's one tinted surface.
- Text is left-aligned. The one line under a full-width button is centred under it on a phone.
- The two main buttons are never on screen together: they are 1,520 px apart at 390 px and 1,335 px apart at 1440 px.

### 5.4 States

- Button: rest `pencil`; hover and pressed `pencilPressed`; focus a 2 px `pencil` ring, 2 px away.
- Text link: `pencil`, weight 600; underlined on hover and on focus. Footer links are `muted` and always underlined.
- Disclosure: a row at least 60 px tall with `chevron-down` at the right, which turns when open. It works from the keyboard as a `details` element does.
- Copy buttons inside the file check: as built in T-DT-04 and T-DT-06 (the label changes to say what was copied; a refusal says so).
- No entrance animation and no scroll effect (section 10).

### 5.5 Anchors

`#how-it-works`, `#research`, `#limits`, `#faq`, `#pricing`, `#get` and `#status` keep working. `#limits` opens the answer "What are the limits?". `#app`, `#discover` and `#play` point to the first screen.

### 5.6 Fonts and loading

One family, Libre Franklin, self-hosted, weight axis only. The Literata package and its imports are removed. The page makes no request to another origin.

### 5.7 Checklist for the build

1. At 390 x 844 the page is at most 5 screens tall with every disclosure closed.
2. At most 250 visible words outside the notices and the hash values, counted as `docs/design/mocks/simple-render.js` counts them.
3. One `h1`. One filled button in view at a time.
4. The example shows its grade and the full notice at every width.
5. "0 of 24", "no deposits, payouts or prizes" and the file check are on the page; the file check is one press from the download button.
6. Every answer under "Questions" that existed before is unchanged, word for word.
7. No sideways scroll from 320 px up. Focus is visible on every link, button and disclosure.
8. QAS has passed the new strings (`docs/design/SIMPLIFY.md` section 10).

---

## 6. Icons and coin logos

### 6.1 Icons

**One family: Lucide** (ISC licence), vendored as path data in `mobile/src/ui/icons.generated.ts` (59 icons, lucide-static 1.80.0) and as inline SVG on the website. No second family, no emoji, no unicode arrows, no hand-drawn glyphs.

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
| `x`, `minus`, `check`, `clock` at stroke 2.6, pencil | Our verdict (section 1) | Close, remove, done, time. Use them at stroke 2 in ink for those. |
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
| `download` | Download the APK (website) | |

- To add to the vendored set: `x`, `arrow-up`, `arrow-down`, `chevron-down`. To add to the website sprite: `download`, `x`.
- `arrow-up-right` stops being the brand mark, the "price up" symbol and the "long" symbol at once (audit A-21). The brand has no arrow (see `BRAND.md`); direction is written as a word.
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

**There is no card.** `Card` (46 uses in 22 files) is retired as a general container. Content is a row or a section on the page. The only bounded surfaces are: a banner, a bottom sheet, a dialog, the frame of a chart, and the sunk box around a hash or address.

### 7.1 Grade line and Panel

**Grade line.** New primitive `GradeLine` in `mobile/src/ui/`. It carries a grade wherever a signal is shown.

- An 18 dp icon (section 1), 6 dp, then the grade in `noteStrong` (15 / 20, weight 600). Icon and words are `ink`. No fill, no outline, no pill.
- The words are one accessible string, "Rule triggered · No edge after costs", exactly as in `gradeBadgeText()` (`mobile/src/features/signals/signal-types.ts:111`).
- Below 380 dp of width it is 14 / 20. If the longest grade still wraps, it wraps; it is never cut.
- Replaces: `GradeBadge` (`signal-card.tsx:30`), `Tag` used for grades, and the Note block of the earlier version of this document.

**Panel.** The primitive `Note`, kept for one use: the result after a challenge answer (7.14).

- `pencilTint` fill, `radius.lg`, 20 dp padding. No mark and no margin column.
- Title in `verdict`, coloured `pencil`. One sentence in `body`. One more in `note`, `muted`. Then the screen's main button, inside the panel.
- The same fill and the same title colour for every result.

Verified in HTML: `docs/design/mocks/simple-discover.html` (grade line), `simple-reveal.html` (panel).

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
- Measured in the HTML mock at 390 px: each row is three text lines and the notice line; three whole rows and the start of "Markets" fit on an 844 px screen. At 360 px, before the narrow sizes are applied, the row with the longest sentence and the longest grade has five lines.
- Verified in HTML: `docs/design/mocks/simple-discover.html`, renders `docs/design/evidence/simple/discover-390.png` and `discover-390-full.png`.

### 7.3 Buttons

Replaces `Button` (`mobile/src/ui/primitives.tsx:162`, 53 uses) and `.btn` on the website.

| Variant | Rest | Pressed | Disabled | Replaces |
|---|---|---|---|---|
| **Primary** | `pencil` fill, `onPencil` label | `pencilPressed` fill | `paperSunk` fill, `muted` label | `primary` (6 uses), `dark` (1) |
| **Secondary** | `paperSunk` fill, no outline, `ink` label | `line` fill | `paperSunk` fill, `muted` label | `light` (26 uses) |
| **Choice** | `paper` fill, 2 dp `lineStrong` outline, `ink` label | `paperSunk` fill | `line` outline, `muted` label | new. Only for "Up" and "Down" in a challenge |
| **Text** | No fill, `pencil` label, weight 600, no underline | `paperSunk` fill | `muted` label | `ghost` (4 uses) |
| **Destructive** | Secondary, with a `down` label and outline | `dangerTint` fill | as Secondary | new (Disconnect, Clear local data) |

- Sizes: 48 dp tall by default, 56 on the website hero and for the one main action of a screen. Radius `md`. Side padding 20; 28 on the 56 size. Label `button`. Optional leading icon, 20, 10 from the label.
- A button's label says what happens: "Download for Android", "Place paper order", "Next challenge". Never "Submit" or "OK".
- Loading: the label stays, a 20 dp spinner replaces the leading icon, and the button is disabled and announced as busy. The width does not change.
- No gradient, no shadow, no inset highlight. The website's `--g-btn`, `--sh-btn` and the app's `gradient.button` and `shadow.button` are retired.
- The two challenge answers are **two equal Choice buttons** side by side, 56 dp tall: "Up" and "Down" with their arrows. Neither is green, red or filled, so the layout does not suggest an answer. They are the one case of two buttons of equal weight.
- **One Primary button in view at most.** Destructive actions that sit in a settings list are rows, confirmed by the system alert (7.11).

### 7.4 Filter chip

Replaces `Chip` (`primitives.tsx:229`) as a control.

- 36 dp tall inside a 48 dp touch target, fully round, 16 dp side padding, 8 dp apart. Label 15 / 20, weight 500.
- Unselected: `paperSunk` fill, no outline, `ink` label. Selected: `ink` fill, `paper` label. Role "button" with a selected state, as today.
- **A chip is always a control.** A label that cannot be pressed is plain `meta` text. This ends the five look-alike pills (`Chip` without `onPress`, `Tag`, `Eyebrow`, `GradeBadge`, HeroUI `Chip`), which are all retired.
- Filter labels are the ticker alone ("SOL", "BTC", "ETH"), because every pair is against USD.

### 7.5 Segmented control

Replaces `Segmented` (`primitives.tsx:332`), which is 40 dp today.

- 48 dp tall. Track: `paperSunk`, radius 16, 4 dp padding, no outline. Selected segment: `paper` fill, radius 12, `ink` label 600. Others: `muted` label 500. Selected and unselected differ in fill and in weight.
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

Replaces `PageHeader` (`primitives.tsx:471`), `SectionHead`, `BackButton` (`features/discover/market-screen.tsx:40`) and the gradient wash at the top of `Screen`.

- **Tab roots** (Discover, Play, Profile): the title in `screenTitle` (28 / 34), left-aligned at the gutter, at the same height on all three. No line of text above it. Optional status at the right in `meta` ("Hourly close 05:00 UTC", 7.16). `paper` background, no hairline until content scrolls under it.
- **Nested screens:** the native stack header from Expo Router: system back arrow, title in `bodyStrong`, `paper` background, no shadow. Do not draw a custom back button or a custom title in the content.
- The status bar has dark icons on `paper` on every screen. No screen has a coloured or gradient top.

### 7.9 Bottom navigation

Replaces the styling in `mobile/src/app/(tabs)/_layout.tsx`.

- Three destinations: Discover, Play, Profile. At least 64 dp plus the bottom inset. `paper` background, one `line` hairline on top.
- Icon 24, label `label`. Inactive: `muted`, stroke 2. Active: `pencil`, label weight 600, stroke 2.5. No pill, no tint, no badge.
- Active and inactive differ in weight and stroke as well as colour.

### 7.10 Text field

New. The app has no text field primitive today.

- Label above the field in `noteStrong`, always visible. The placeholder is never the label.
- Field: 56 dp tall, radius `sm`, `paper` fill, 1 dp `lineStrong` outline, text in `body`. Focused: 2 dp `pencil` outline. Error: 2 dp `down` outline, and below it `circle-alert` 16 with a `note` in `down` that says how to fix it. Helper text below in `note`, muted.
- Amounts use tabular figures, a numeric keyboard, and the unit as fixed text inside the field at the right.

### 7.11 Bottom sheet and dialog

New in tradefolio styling.

- **Bottom sheet**, for a short task that keeps the screen behind it in view (a paper order, a filter). `paper`, top corners `radius.lg`, a 32 × 4 `lineStrong` handle, 20 dp padding, a scrim of `ink` at 40%. Title in `screenTitle`. One Primary button at the bottom, above the keyboard. Closes by drag, by the scrim, and by the system back gesture. Use the native sheet (`@expo/ui` `BottomSheet` or an Expo Router form sheet), not a hand-built overlay.
- **Dialog**, only to confirm something that cannot be undone (Clear local data, Disconnect). Use the system alert, as the four `Alert.alert` calls do today. The confirming action is named ("Clear data"), never "OK".
- A result that the user needs to keep reading (an order that was placed) is shown in the page, not in a dialog.

### 7.12 Banner

Replaces `Notice` (`primitives.tsx:571`, 40 uses) for system status.

| Kind | Background | Text and icon | Icon | Use |
|---|---|---|---|---|
| Warning | `warnTint` | `warn` | `triangle-alert` | Stale data, offline, a feature that is off |
| Error | `dangerTint` | `down` | `circle-alert` | Something failed |

- Full width inside the gutter, radius `md`, 16 dp padding, icon 20 at the top left, text in `note` at 15 / 21 with the first sentence in weight 600. Optional one Text button below.
- A banner is the system speaking, so it is never pencil. Plain information that is neither a warning nor an error is ordinary text, not a banner.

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

- All three bars are the same colour. Length carries the number; the label carries the meaning. No green or red, and not blue, which now means a control.
- Below: "Not a probability." in `notice`, then the net result after costs with its range, then "Long only · 1×" and "Fees and slippage modelled" as plain lines.
- A percentage is never shown without its count and period in the same block (reviewer note M2 in `docs/reviews/ux/T-DT-01.md`).

Verified in HTML: `docs/design/mocks/simple-evidence.html`, renders `docs/design/evidence/simple/evidence-390.png` and `evidence-390-full.png`. The block inside the Disclosure is specified, not drawn.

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

- The panel looks the same for every result: the same tint, the same title colour, no icon. Today's mint and coral reveal panels are retired. No confetti, no streak, no points, no sound. A missed read is shown exactly as calmly as a matched one.
- Nothing is animated at the reveal except the chart drawing its hidden part (section 10).
- Verified in HTML: `docs/design/mocks/simple-challenge.html` and `simple-reveal.html`, renders `challenge-390.png` and `reveal-390.png` in `docs/design/evidence/simple/`.

### 7.15 Sign-in

Replaces `SignInPanel` (`features/auth/sign-in-panel.tsx`), the gradient "Connect a Solana wallet" block (`profile-screen.tsx:94-115`) and `WalletUiConnectButton`: three entry points become one.

- Shown only where signing in adds something (saving paper trades across devices). Discover, signal evidence and challenges never ask.
- **One button and one line.** The button, with the `wallet` icon: **"Sign in with wallet"**. Directly under it, in `meta`: one short sentence saying what it is for ("Saves your paper trades to your wallet address."), then the app's existing sentence, whole: "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." No heading, no icon tile, no second paragraph.
- **The sentence about funds and the seed phrase is under the button every time the button appears.** It is never shortened and never behind a tap.
- The button is Primary on the paper portfolio, where signing in is the way forward, and Secondary on Profile, where people come for settings.
- No gradient, no network logo. The protocol (SIWS) and the session behaviour do not change.
- When connected: the wallet's short address in system monospace on a `paperSunk` box, and a Destructive button "Disconnect" at 48 dp.
- Verified in HTML: `docs/design/mocks/simple-paper.html`, `simple-profile.html`.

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

| Component | Rule | Replaces |
|---|---|---|
| Button | 7.3, 56 px, radius 16, full width under 900 px, the same label in both places | `.btn-primary`, `.btn-light`, `.btn-glass` |
| Text link | `pencil`, weight 600; footer links `muted` and underlined. 44 px tall hit area | `.plan-status` and other pill-shaped links |
| Section | An `h2`, body text, and content. No small label above the heading. | `.eyebrow` (10), `.section-head` |
| Example signal | A `figure` on `paperSunk`: the four lines of a signal row (7.2), one sentence, the full notice | The Checked hero's example; `.float-card` (4), `.live-strip` |
| Steps | A numbered list, because the steps are a real sequence. The number in a 40 px `pencilTint` circle, a heading, one sentence. | `.m-card` (4, rotated) |
| Finding | "0 of 24" at 72 px (128 px from 900 px), weight 700, tabular figures; one line under it; one sentence | The Note used for a research result |
| Disclosure | `details` elements as rows with `chevron-down`, hairlines between. Used for the questions and the file check. | `.faq` |
| Verify block | Inside the file-check disclosure. Each SHA-256 value in system monospace on a `paperSunk` box. Two buttons with distinct names: "Copy APK hash", "Copy certificate hash" (reviewer note M4). | `.verify`, `.copy-btn` |
| Footer | Wordmark, one notice, links as text links | `.site-footer`, `.footer-word` |

Screenshots are not a component of the page for now (section 5.2).

Nothing on the website looks pressable unless it is (reviewer note M5: the "Up / Down / Skip" spans in the first hero).

---

## 8. Charts

Charts are TradingView Lightweight Charts in a web view (ADR 0005), plus SVG sparklines. The theme below replaces the hand-written colours in `features/charts/rule-lines.ts`, `sparkline.tsx`, `candle-chart.tsx` and `tv/chart-html.ts`. All specified.

**On a chart,** price is neutral, the rule's plan is ink, and what tradefolio.fi adds from history is pencil. This is the one place where pencil marks a statement and not a control. Nothing drawn on a chart is a button, so the two cannot be confused.

| Element | Style |
|---|---|
| Background | `paper` |
| Grid | Horizontal lines only, `line` |
| Axis labels | `label` (12 sp), `muted`, tabular figures. Never 10. |
| Candle, price rose | `up` outline, `paper` body (hollow) |
| Candle, price fell | `down` fill (solid) |
| Line chart and sparkline | `ink`, 1.5 dp, no area fill. The change figure beside it carries the sign and the up or down colour. |
| Crosshair | `lineStrong`, dashed. Read-out label: `ink` fill, `paper` text. |
| Plan: reference entry | `ink`, solid, 1.5 dp, labelled "Entry" |
| Plan: target and stop | `ink`, dashed, 1 dp, labelled in words with the level relative to the entry: "Target", "Stop" |
| Plan: 24-hour limit | A `paperSunk` box behind the candles, ending in a `lineStrong` edge, labelled "24 h limit" |
| Rule levels (24h high, 72h high, 72h mean, 168h mean) | `muted`, 1 dp, a different dash for each, each labelled at the right edge |
| Past-trigger band | Median path: `pencil`, 2 dp. The 10th to 90th percentile area: `pencil` at 12% opacity. |
| Past-trigger markers | `pencil`. A circle for target first, a square for stop first, a small dash for neither. Explained in a legend with counts. |

- Hollow and solid candles differ by fill as well as hue, because `up` and `down` are almost the same brightness (1.07 : 1).
- The band is the only place where a colour is used at partial opacity. It must let the candles show through.
- The band always carries its label, as a `meta` line under the chart, in the wording the app already builds (`features/charts/tv/overlays.ts:151`): how many past triggers, their dates, and "Not a forecast." The words "prediction" and "forecast" (other than in "Not a forecast") are never used.
- Every overlay has a text label on the chart. Colour and dash are never the only key.
- The text summary outside the canvas (`features/charts/summary.ts`) stays, for screen readers.
- Chart height: 280 dp on a detail screen, 200 dp in a challenge. The range control is a Segmented control (7.5) below the chart.
- The font inside the web view is Libre Franklin if it can be bundled into the chart page, otherwise the system sans. This needs a build to confirm.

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
- Shown in the page where the action happened, as ordinary text with a `check` in ink: "Paper order placed. It fills at the next hourly open." It is the system speaking, so it is not pencil.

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
- Retired: `motion.revealMs 420` and `staggerMs 60` in `tokens.ts`; the website's `.reveal` class on 55 elements, its two easings and its 18 `rotate()` uses.

**Haptics.** The app has no haptics library today (`expo-haptics` is not in `mobile/package.json`). Standard Android controls give their own feedback and that is enough for now. If `expo-haptics` is added later (a new native dependency, so it needs A0's approval and a rebuild), use it in three places only:

| Moment | Feedback |
|---|---|
| A challenge answer is locked in | One light tap |
| The reveal | The same light tap, whether the answer was right or wrong. It marks the moment; it is not a reward. |
| A paper order fails | The system's error pattern |

Never on scrolling, on navigation, on a price change or on a successful order. Always through the call that follows the user's system setting.

---

## 11. Accessibility

Target: WCAG 2.2 level AA on the website, and the same criteria applied to the app.

| Requirement | Rule |
|---|---|
| Touch target | At least 48 × 48 dp in the app, 44 × 44 px on the website. A smaller visual (a 36 dp chip) sits inside a full-size target. Targets do not overlap. |
| Text contrast | At least 4.5 : 1. Every text token in section 2 passes on `paper`. `muted` is the lightest text colour allowed. |
| Non-text contrast | Control outlines use `lineStrong` (3.3 : 1). `line` is decoration only. |
| Colour is never the only signal | Grades have an icon and words. Price change has a sign. Chart overlays have labels and dash patterns. Candles differ by fill. Selection changes weight as well as colour. |
| Text size | Minimum 12 sp. Notices 13 sp. Font scaling stays on; layouts wrap. At the largest setting a signal row grows taller; nothing is cut. |
| Screen reader, signal row | One element with the role "button". It reads in this order: the coin, the trigger time; what the rule saw; the grade, "Rule triggered · No edge after costs"; the notice. Hint: "Opens the evidence". The grade's icon is hidden from the reader because the words say it. |
| Screen reader, chart | The canvas is hidden; the text summary beside it is read. |
| Focus | Web: a 3 px `pencil` outline, 2 px offset, on `:focus-visible`, on every interactive element. App: the platform's focus highlight; no control removes it. |
| Motion | Section 10. Nothing flashes. |
| Language | Plain words, sentence case, no unexplained abbreviations. See `CONTENT_GUIDELINES.md`. |
| Time | Times are shown in UTC and say so. |
| Headings | One `h1` per web page; headings in order. In the app each screen has one title. |

**Dark theme.** Not designed. The app stays light-only (`userInterfaceStyle: light` in `mobile/app.json`); the website should declare `color-scheme: light`. A dark palette is a separate task: the starting values `#111418` (paper), `#E8EAED` (ink, 15.3 : 1), `#A3ACB7` (muted, 8.0 : 1) and `#9DB1FF` (pencil, 8.9 : 1) pass by calculation, but they have not been rendered and must not ship as they are.

**Not tested.** No screen reader, no device at large font size, no colour-blind simulation, and no keyboard pass on the app have been run for this system. Each is a check for the build tasks.

---

## 12. The rest of the website

Section 5 now describes the whole page, not only its first screen. These rules apply to all of it.

- **One primary action on the page,** shown twice with the same words: "Download for Android". The two are never on screen together.
- Header: wordmark and up to three text links. Not sticky, not translucent, not blurred.
- Say each thing once. Each required notice appears once in the place where it applies, and once in the footer.
- Claims must match the app. The site must not say every signal reads "no edge" while the app also shows "not enough history" (reviewer note M1).
- Text that a first-time visitor would not miss goes into a disclosure, in its existing words, or goes. Nothing material is cut: `docs/design/SIMPLIFY.md` section 8 lists what was kept and why.
- Removed with the old sections: every gradient (39), every `box-shadow` (52 rules), `backdrop-filter` (4), the eyebrow pills (10), the device frames (7), the float cards (4), the rotated cards, the scroll reveals.
- Sections keep `scroll-margin-top` so that links land on the heading.

---

## 13. Map from the existing code to this system

### 13.1 App colour tokens (`mobile/src/theme/tokens.ts`)

| Today | Becomes | Note |
|---|---|---|
| `ink #0B2A22` | `ink #15181C` | |
| `inkMuted #5F706A`, `inkSoft` | `muted #57606A`; `ink2` for running text | |
| `white`, `page #F5FAF7` | `paper` | Also replaces the 30 hand-written `'#fff'` |
| `grey50`, `grey100`, `tint`, `mint100` | `paperSunk` | As a pressed or skeleton fill only, not as a card background |
| `hairline`, `hairlineStrong` | `line`; `lineStrong` for control outlines | |
| `brand`, `brand600`, `brand700` as an action colour | `pencil`, `pencilPressed` | |
| `brand` as a selected or active colour | `ink` | Selection is ink (2.2) |
| `brand300`, `brand400`, `live`, `liveRing`, `night`, `onDark`, `onDarkSoft` | removed | No dark surfaces, no live dot |
| `amber`, `amberInk`, `amberTint` | `warn`, `warnTint` | |
| `coral`, `coralInk`, `coralTint` | `down`, `dangerTint` | |
| `up #1B8F6D`, `down #E0604C`, `flat #8A9893` | `up #0B7A58`, `down #B93A22`, `flat #6B7480` | The old values fail 4.5 : 1 as text |
| `gradient.*` (8) | removed, with `src/ui/gradient.tsx` | |
| `shadow.*` (3) | removed | |
| `radius.*` (7) | `radius.sm 8`, `md 10`, `lg 16`, `full` | 4.3 |
| `space.*` (3) | the scale in 4.1 | 249 spacing literals move onto it |
| `motion.*` (2) | the three tokens in section 10 | |
| `font.*` (6) | `sans`, `sansMedium`, `sansSemibold`, `sansBold`. `serif` and `serifItalic`, added in T-DT-07 step 1, are removed again. | 3.1 |
| `features/shell/data-access/use-theme.ts` | removed | The starter's second palette; it also sets the status-bar icon colour (A-03) |

### 13.2 App type roles (`mobile/src/ui/text.tsx`)

| Today | Becomes |
|---|---|
| `display` 34, `title` 26 | `screenTitle` 22; `claimLarge` 25 where it states a claim |
| `cardTitle` 19 (19 uses) | `claim` 21 when it is the rule's statement; `bodyStrong` 16 otherwise |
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
| `IconTile`, `Gradient` | Retire | 6.1, 2.2 |
| `Button` | Keep; four variants, no gradient | 7.3 |
| `Chip` | Keep as a control only | 7.4 |
| `Tag`, `Eyebrow`, `GradeBadge` | Retire. Grades become a grade line; other labels become `meta` text. | 7.1, 7.4 |
| `LiveDot` | Replace with the freshness line | 7.16 |
| `Segmented` | Keep; 48 dp | 7.5 |
| `Screen` | Keep the shell; remove the gradient wash and the translucent scrim | 7.8 |
| `PageHeader`, `SectionHead`, `BackButton` | Replace with the top app bar and native stack headers | 7.8 |
| `Row`, `Divider` | Keep; no icon tile; hairline from the text edge | 7.6 |
| `Attribution` | Keep | 7.17 |
| `Notice` | Split: Banner for status, plain text for findings and for empty states | 7.12, 9 |
| `Skeleton` | Keep; `paperSunk` | 9 |
| `AssetMark` | Retire | 6.2 |
| `CoinMark` | Keep; the only coin component | 6.2 |
| `Wordmark` (text arrow on a gradient tile) | Replace with the wordmark in `BRAND.md` | |
| `LivePrices` (glass card) | Retire | |
| `SignInPanel` and two other entries | One sign-in block | 7.15 |
| `ChallengeCard` | Rebuild as the challenge | 7.14 |
| `signal-card.tsx`, two feeds | One signal row, one feed | 7.2 |
| `market-card.tsx` | A list row with the price, in a "Markets" group below the feed | 7.6, 7.2 |
| HeroUI Native and `className` files (16 files) | Remove from every screen that ships; rebuild the wallet block and Activity with the primitives | 7.6, 7.15 |
| Ionicons | Replace with Lucide | 6.1 |
| Missing: text field, bottom sheet, destructive button, empty and error components | Add | 7.10, 7.11, 7.3, 9 |

### 13.4 Website (`web/src/main.css`)

| Today | Becomes |
|---|---|
| `--ink`, `--ink-muted`, `--ink-soft` | `--tf-ink`, `--tf-muted`, `--tf-ink-2` |
| `--brand` and its five shades | `--tf-pencil` for the action; otherwise removed |
| `--mint-100`, `--grey-100`, `--grey-50` | `--tf-paper-sunk` |
| `--amber*`, `--coral*` | `--tf-warn*`, `--tf-down`, `--tf-danger-tint` |
| `--night`, `--on-dark*` | removed |
| `--g-*` (7 gradients), `--sh-*` (6 shadows) | removed |
| `--f-display`, `--f-serif`, `--f-body`, `--f-mono` | `--tf-sans` alone; system monospace for hashes |
| `--ease`, `--ease-hover` | `120ms ease-out` |
| `--container 1152px`, `--gutter 24px` | 1152 px; gutter 20 and 32 (4.2) |
| 27 radius values | 8, 10, 16 |
| 10 breakpoints | 600 and 1024, plus 380 for the headline |
| General Sans from Fontshare's hosted CSS (`index.html:25-27`) | removed: it is a third-party request |

### 13.5 Coinbase Design System

The brief asks whether Coinbase Design System components can be reused. **Decision: borrow its patterns, do not add it as a dependency.**

- **It does not fit the app's versions.** `@coinbase/cds-mobile` 9.30.1 declares peer dependencies of `react ~19.1.2`, `react-native ~0.81.5` and `react-native-reanimated 4.1.1`, and also needs `@shopify/react-native-skia` and `lottie-react-native` (npm registry, read 2026-12-13). The app is on `react 19.3.0`, `react-native 0.88.0` and `react-native-reanimated 4.7.1`, with neither Skia nor Lottie. I did not install it; the mismatch is in its declared ranges.
- **It would be a third component system.** The inventory's first finding is that the app already has two. The work ahead is to remove one, not to add one.
- **Its look is Coinbase's.** Nearly every token would be overridden.
- What is worth borrowing, as ideas: a list row built from fixed slots (media, title and description, detail, accessory), which is 7.6; spacing only from tokens; and one content column per screen.

---

## 14. What ships when

The freeze is 2026-12-15 11:59 UTC. On 2026-12-13 the founder asked for the app to be rebuilt before it, and then for this simpler revision.

| Order | What | Task | State on 2026-12-13 | Build detail |
|---|---|---|---|---|
| 1 | Tokens, fonts, type roles and primitives | T-DT-07, steps 1 and 2 | Built to the earlier version of this document (`agent/mobile`, commit `94b8aef`); to be reworked | `docs/design/SIMPLE_CHANGES.md` section 1 |
| 2 | Discover and the signal evidence screen | T-DT-07, step 3 | Held for this revision | Section 2 there |
| 3 | First run, Play, the paper portfolio and the order sheet | T-DT-08 | Not started | Section 3 there |
| 4 | Profile, sign-in, settings; remove HeroUI and Ionicons from shipped screens; the icon and splash | T-DT-09 | Not started | Section 4 there |
| 5 | The landing page | A task A0 has still to cut | The Checked hero (T-DT-04, T-DT-06) is live until then | Section 5 there, and section 5 here |

- Steps 1 and 2 ship together: they change every screen's look at once.
- The icon ships with step 2 or later, never before, so that it does not promise a look the app does not have yet. It waits for the founder's word on the mark (`docs/design/BRAND.md` section 5).
- After each of T-DT-07, T-DT-08 and T-DT-09, the Design Lead reviews the screenshots against this document (`docs/design/reviews/`).
- Not before the freeze: anything in `docs/design/MOBILE_IA.md` section 8. Those are proposals and need the founder's approval.
