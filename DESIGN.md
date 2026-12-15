# DESIGN.md: the tradefolio.fi design system

Direction: **Checked**. Chosen by the founder on 2026-12-13 from `docs/design/DIRECTIONS.md`.
Owner: DL. Task T-DT-03, Part B.

This file is the single source for how tradefolio.fi looks and behaves, on the website and in the Android app. Brand rules are in `docs/design/BRAND.md`. Wording rules are in `docs/design/CONTENT_GUIDELINES.md`. Product facts and required notices are in `PRODUCT.md`.

**How to read the status words.** "Verified" means it was rendered in a browser and measured, and the evidence path is given. "Specified" means it is a design decision that has not yet been built or rendered. Nothing in this file has been rendered in the Android app.

## Contents

1. The idea, and the five rules that follow from it
2. Colour
3. Type
4. Spacing, shape and elevation
5. The landing hero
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

Every signal is a claim. tradefolio.fi is the note written under it.

There are **two voices**, and you can always tell which one is speaking:

| Voice | Who is speaking | How it looks |
|---|---|---|
| **The rule** | A trading rule, a market event, or the user's own answer in a challenge. A claim that has not been judged yet. | Black serif (Literata) |
| **The check** | tradefolio.fi. What the history says about that claim. | One ink, pencil blue, in a plain sans (Libre Franklin), with a mark in the margin |

Everything else on screen (navigation, labels, numbers, buttons) is neutral: black and grey sans on white.

Five rules follow. They decide most questions before they are asked.

1. **Serif means "this is a claim".** Use Literata only for the rule's statement, the user's answer, and the brand's own headline. Never for buttons, labels, numbers or our verdict.
2. **Blue means "tradefolio.fi says".** Pencil blue is for our verdict, our note, the margin mark, and the one primary action on a screen. It is never decoration. It is never used for "price up", for selection, or for plain links.
3. **Green and red belong to the chart.** They mean price up and price down, nothing else. A verdict is never green or red. A button is never green or red.
4. **A signal is a row, not a card.** Content sits on the page and is separated by space or one hairline. There are no shadows, no gradients and no nested containers.
5. **The verdict comes first and is said once.** One mark, one line of verdict, one sentence of reason. Detail lives one tap away.

**The signature is the margin mark.** A 36 dp column on the left holds one of four marks next to every note we write:

| Mark | Icon (Lucide) | Meaning | Used for |
|---|---|---|---|
| Cross | `x` | The claim did not hold up | "No edge after costs"; a wrong challenge answer |
| Dash | `minus` | We cannot judge | "Not enough history to judge"; a challenge that timed out |
| Tick | `check` | The claim held up | "Evidence-qualified"; a right challenge answer |
| Clock | `clock` | We have not finished checking | "Evaluation pending" |

The four verdicts are the four evidence grades of ADR 0003 §2. The mark is always pencil blue. A cross is not red and a tick is not green: the mark records a finding, it does not celebrate or scold. Each mark is always next to words that say the same thing, so colour and shape are never the only signal.

Proof of the direction (verified, static HTML at 390 px): `docs/design/evidence/directions/checked-discover-390.png`, `checked-discover-390-full.png`, `checked-hero-390.png`.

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
| Pencil | `--tf-pencil` | `pencil` | `#1D3FD0` | Our voice: verdict, note, margin mark. The primary button. The focus ring. | 7.9 : 1 |
| Pencil, pressed | `--tf-pencil-pressed` | `pencilPressed` | `#1733AD` | Primary button when hovered or pressed | 9.9 : 1 |
| Pencil, tint | `--tf-pencil-tint` | `pencilTint` | `#EDF0FD` | Background of a note that needs to stand apart (the challenge reveal). Rare. | pencil on it 6.9 : 1 |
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

- **One pencil button per screen at most.** If a screen needs two actions, the second is a secondary button (ink text, strong-line outline).
- **Selection is ink, not blue.** The selected filter chip is filled ink with white text. The active navigation item is ink and bold. Blue stays free to mean "our voice".
- **Links are ink and underlined.** Blue text without a mark is reserved for our notes, so a blue link would look like a verdict. A row that opens something shows a chevron.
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
| The rule's voice | **Literata** | 500 roman, 400 italic | SIL OFL 1.1 | `@fontsource-variable/literata` 5.3.1 (`wght.css`, `wght-italic.css`) | `@expo-google-fonts/literata` 0.4.3 (`Literata_500Medium`, `Literata_400Regular_Italic`) |
| Interface and our voice | **Libre Franklin** | 400, 500, 600, 700 | SIL OFL 1.1 | `@fontsource-variable/libre-franklin` 5.3.1 (`wght.css`) | `@expo-google-fonts/libre-franklin` 0.4.2 (`400Regular`, `500Medium`, `600SemiBold`, `700Bold`) |

Package names, versions and licences were read from the npm registry on 2026-12-13. Both are self-hosted by the build; the page makes no request to a font service. This is the same mechanism the website (`@fontsource/*`) and the app (`@expo-google-fonts/*`) already use.

- **Use the weight axis only.** Literata also has an optical-size axis. The approved mock does not use it, so do not import `opsz.css` or `full.css`. Check: at 72 px, "Question every" must measure about 501 px wide.
- **Fallbacks.** Serif: `Georgia, 'Times New Roman', serif`. Sans: `'Helvetica Neue', Arial, sans-serif`.
- **No monospace font is bundled.** A string that a person compares character by character (a SHA-256 value, a wallet address) uses the system monospace stack: `ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace` on the web, `monospace` in the app. Nothing else is set in monospace.
- **Numbers** use the sans with tabular figures (`font-variant-numeric: tabular-nums`; `fontVariant: ['tabular-nums']`), so columns and changing prices do not shift.
- Retired: General Sans, Inter, Instrument Sans, Instrument Serif, Geist Mono. General Sans is the only one with a restrictive licence, so dropping it also removes the install-time download in `mobile/scripts/fetch-general-sans.sh`.

### 3.2 Scale: app

Sizes are in sp (they follow the user's font size setting). Line height is in sp too. The mock used a few half sizes; the scale below rounds them to whole numbers, never by more than 0.5.

| Role | Family, weight | Size / line | Tracking | Use |
|---|---|---|---|---|
| `screenTitle` | Franklin 700 | 22 / 28 | −0.33 (−0.015 em) | Title in the top app bar |
| `claimLarge` | Literata 500 | 25 / 31 | −0.375 | The rule's statement on a detail screen; the challenge question |
| `claim` | Literata 500 | 21 / 27 | −0.21 | The rule's statement in a list row |
| `says` | Literata 400 italic | 16 / 23 | 0 | "The rule says go long." "You said: up." |
| `lead` | Franklin 700 | 21 / 27 | −0.315 | The one summary line that opens a screen ("0 of 24 …") |
| `verdict` | Franklin 700 | 17 / 24 | −0.085 | Our verdict |
| `note` | Franklin 400 | 15 / 21 | 0 | Our sentence under the verdict |
| `noteStrong` | Franklin 500 | 15 / 21 | 0 | "Rule triggered" above the verdict |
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

In CSS pixels. "Phone" is below 600 px, "tablet" 600 to 1023, "desktop" 1024 and up.

| Role | Family, weight | Phone | Tablet | Desktop | Tracking |
|---|---|---|---|---|---|
| Headline (`h1`) | Literata 500 | 45 / 49 (41 / 45 below 380 px) | 56 / 60 | `clamp(56px, 5.63vw, 72px)`, line height 1.056 | −0.025 em |
| Section heading (`h2`) | Literata 500 | 30 / 36 | 36 / 42 | 44 / 50 | −0.02 em |
| Sub-heading (`h3`) | Franklin 700 | 19 / 26 | 19 / 26 | 21 / 28 | −0.01 em |
| Lead | Franklin 400 | 17.5 / 27 | 19 / 29 | 17.5 / 27 | 0 |
| Body | Franklin 400 | 16 / 25 | 16 / 25 | 17 / 27 | 0 |
| Claim (in an example signal) | Literata 500 | 25 / 31 | 25 / 31 | 25 / 31 | −0.015 em |
| Says | Literata 400 italic | 17 / 25 | 17 / 25 | 17 / 25 | 0 |
| Verdict | Franklin 700 | 20 / 27 | 20 / 27 | 20 / 27 | −0.01 em |
| Note, and "Rule triggered" (500) | Franklin 400 | 15.5 / 23 | 15.5 / 23 | 15.5 / 23 | 0 |
| Caption | Franklin 600 | 15 / 22 | 15 / 22 | 15 / 22 | 0 |
| Button | Franklin 600 | 16.5 | 16.5 | 16.5 | 0 |
| Small | Franklin 400 | 14 / 21 | 14 / 21 | 14 / 21 | 0 |
| Notice | Franklin 400 | 13.5 / 20 | 13.5 / 20 | 13.5 / 20 | 0 |
| Meta | Franklin 400 (pair 600) | 13 / 18 | 13 / 18 | 13 / 18 | 0 |
| Wordmark | Franklin 700 | 19 | 19 | 19 | −0.02 em |

The headline, lead, claim, verdict, note, caption, button, small, notice, meta and wordmark rows are verified in the hero mock. The `h2`, `h3` and body rows are specified, for the sections below the hero.

Running text is at most 34 em wide (about 70 characters). Headings use `text-wrap: balance`; paragraphs use `text-wrap: pretty`.

---

## 4. Spacing, shape and elevation

### 4.1 Spacing

One scale, on a 4-point grid, for both platforms. Named by size.

| Token | Value | Typical use |
|---|---|---|
| `space.1` | 4 | Icon to its label in a navigation item |
| `space.2` | 8 | Between chips; between a coin logo and its pair |
| `space.3` | 12 | Between a claim and our note |
| `space.4` | 16 | Row padding, bottom |
| `space.5` | 20 | **Screen gutter** on a phone; row padding, top |
| `space.6` | 24 | Between unrelated blocks inside a section |
| `space.8` | 32 | Website gutter from 600 px up; between sections in the app |
| `space.10` | 40 | Bottom of the hero on a phone |
| `space.12` | 48 | **Minimum touch target** in the app |
| `space.16` | 64 | Website section padding, tablet |
| `space.24` | 96 | Website section padding, desktop |

- **The margin column is 36 dp wide** in the app (40 px in the website's larger example). A mark sits in it; our note, and anything that belongs to our note (the notice under it), starts at its right edge. Nothing else uses this indent. That is what makes a note recognisable before it is read.
- Related things sit closer than unrelated things: 2 to 4 between a line and its own second line, 10 to 14 between parts of one signal, 18 to 20 between signals.
- Values that are not on the scale are allowed only as optical corrections of 1 or 2, with a comment that says why.
- The app replaces `space.gutter 20`, `cardPad 18` and `section 28` in `tokens.ts` with this scale. The gutter stays 20.

### 4.2 Website layout

| | Phone, under 600 px | Tablet, 600 to 1023 px | Desktop, 1024 px and up |
|---|---|---|---|
| Container | full width | full width | 1152 px maximum, centred |
| Gutter | 20 px | 32 px | 32 px |
| Columns | 1 | 1, left-aligned, blocks capped at 560 to 640 px | 2 in the hero (1.1 fr and 0.9 fr, 72 px gap); otherwise 1 or 2 |

Content is left-aligned at every width. Centred text is not used: the margin column only works when there is a left edge.

### 4.3 Shape

| Token | Value | Use |
|---|---|---|
| `radius.sm` | 8 | Chips, inputs, small buttons, the box around a hash |
| `radius.md` | 10 | Buttons 48 and taller; banners |
| `radius.lg` | 16 | The top corners of a bottom sheet; a dialog |
| `radius.full` | 9999 | Round things only: coin logos, an avatar, a radio dot |

- Rows, sections and screens have **no radius**: they are not boxes.
- Nothing is pill-shaped except a truly round element. Buttons and chips are rounded rectangles.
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

## 5. The landing hero

**Reference build (verified):** `docs/design/mocks/checked-hero.html` with `docs/design/mocks/shared.css`. It is static HTML with the token names and values of this document, and it is the thing to match. Where this section and the mock disagree, the mock wins and this section has a bug.

**Renders (verified, Chromium):** `docs/design/evidence/directions/checked-hero-360.png`, `-390.png`, `-768.png`, `-1024.png`, `-1280.png`, `-1440.png`.

### 5.1 What it has to do

One message, one action, one piece of proof. A visitor should be able to say what the product does after reading the headline and looking at the example, without scrolling on a desktop and with one short scroll on a phone.

### 5.2 Content, in order

| # | Element | Text | Voice |
|---|---|---|---|
| 1 | Wordmark, left | `tradefolio.fi` | Neutral |
| 2 | One text link, right | "How it works" (to the section below) | Neutral: ink, underlined |
| 3 | Headline, `h1` | "Question every trading edge." | Serif. The brand may use the rule's voice for its own claim. |
| 4 | Lead | "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs." | Neutral, `ink-2` |
| 5 | Primary button | Download icon, "Download for Android" | Pencil. The only button in the hero. |
| 6 | Small print | "Free APK for Android and the Solana Seeker. Paper trading only: no deposits, no custody." | Neutral, muted |
| 7 | Caption | "The latest live signal, with our check" | Neutral, weight 600 |
| 8 | Meta line | ETH logo, "ETH / USD", "hourly", and at the right "12 Dec, 15:00 UTC" | Neutral, muted; the pair in ink 600 |
| 9 | Claim | "Price broke above its 24h high." | Serif |
| 10 | Says | "The rule says go long." | Serif italic, muted |
| 11 | Our note | Cross mark. "Rule triggered" / **"No edge after costs"** / "Checked on 2,781 past cases, 2020–2025. This time the stop was hit first." | Pencil |
| 12 | Notice | "Past results don't guarantee future results." | Neutral, muted, aligned with the note |

- Items 8 to 11 are real figures from the published app screenshots (`docs/submission/screenshots/06-discover-signal-card.png`). If the live strip already on the page can supply the latest signal, the example may show that one; the layout and wording pattern stay the same. Never show a signal that did not happen.
- "Rule triggered · No edge after costs" must remain one text run for assistive technology (ADR 0003). In the mock the separator is in the markup and hidden visually; "Rule triggered" is set on its own line above the verdict.
- The hero has no navigation bar with several links, no second button, no badge row, no phone frame, no floating cards, no statistics, no small label above the headline, and no background image, gradient or pattern.
- The required landing notice is item 12. The download verification block (both SHA-256 values) stays where it is lower on the page; the hero does not repeat it.

### 5.3 Layout

**Phone (under 600 px).** One column, 20 px gutter.

| Element | Measure |
|---|---|
| Top bar | 64 px high. Wordmark and link each 44 px high. |
| Hero padding | 24 px top, 40 px bottom |
| Headline to lead | 18 px |
| Lead to button | 26 px |
| Button | Full width, 56 px high, radius 10, icon 20 px, 10 px between icon and label |
| Button to small print | 14 px |
| Small print to example | 34 px, then a 1 px `line` hairline, then 22 px |
| Caption to meta | 14 px. Coin logo 20 px; 8 px gaps; the time is pushed to the right edge. |
| Meta to claim | 12 px |
| Claim to says | 2 px |
| Says to note | 14 px |
| Note | Grid: a 40 px margin column with a 28 px mark (stroke 2.6), then the text |
| Verdict to its sentence | 3 px |
| Note to notice | 16 px; the notice is indented 40 px, in line with the note's text |

At 390 × 844 the whole hero, including the notice, fits on one screen (verified: page height 844).

**Tablet (600 to 1023 px).** Still one column, left-aligned, 32 px gutter. Hero padding 48 px top, 64 px bottom. The headline is capped at 11 em wide so it stays on two lines. The button is as wide as its content (28 px side padding), not full width. The example is at most 560 px wide and sits 44 px below the small print.

**Desktop (1024 px and up).** Two columns in a 1152 px container with a 32 px gutter: 1.1 fr and 0.9 fr, 72 px apart, top-aligned. Hero padding 72 px top, 96 px bottom. The message (items 3 to 6) is in the left column. The example (items 7 to 12) is in the right column, starting 12 px below the top of the headline, with no hairline above it. The lead returns to 17.5 / 27.

Measured in the reference build:

| Width | Horizontal scroll | Headline size | Headline lines | Smallest target |
|---|---|---|---|---|
| 360 | none | 41 px | 2 | 44 px |
| 390 | none | 45 px | 2 | 44 px |
| 768 | none | 56 px | 2 | 44 px |
| 1024 | none | 57.7 px | 2 | 44 px |
| 1280 | none | 72 px | 2 | 44 px |
| 1440 | none | 72 px | 2 | 44 px |

### 5.4 States

| Element | Rest | Hover | Pressed | Keyboard focus |
|---|---|---|---|---|
| Primary button | `pencil` background, `on-pencil` text | `pencil-pressed` background | `pencil-pressed` background | 3 px solid `pencil` outline, 2 px offset |
| "How it works" | Ink, 1 px underline, 4 px offset | 2 px underline | 2 px underline | Same outline |
| Wordmark | Ink, no underline | No change | No change | Same outline |

- The only transition is the button's background colour: 120 ms, ease-out. Nothing moves, fades in or slides on load or on scroll.
- Under `prefers-reduced-motion: reduce` that transition is removed too.
- The focus outline is shown with `:focus-visible`. It was verified on the button: `3px solid rgb(29, 63, 208)`, offset 2 px.
- The example signal is not a link in the hero. It is a picture of what the app shows, made of real text.

### 5.5 The join with the sections below

Until the rest of the page is rebuilt (section 12), the hero is white and the next section is still green.

- End the hero with its own bottom padding on white. Start the next section at its own top edge. **One straight horizontal boundary, full width.** No gradient, no curve, no overlap, no shadow, no element that crosses the line.
- Do not add a hairline at the boundary when the next section has a coloured background: the colour change is the boundary. If the next section is white, use one `line` hairline.
- The old hero's gradient, phone frame, floating cards and dark navigation capsule are removed with the old hero. They are not carried into the new one.
- The header (items 1 and 2) belongs to the hero and scrolls away with it. It is not sticky in this step.

### 5.6 Fonts and loading

- Import `@fontsource-variable/literata/wght.css`, `@fontsource-variable/literata/wght-italic.css` and `@fontsource-variable/libre-franklin/wght.css`. Do not remove the old font imports until no section uses them.
- Keep the packages' default `font-display: swap`. Preload the Literata roman latin file, because the headline is the largest element in the first view.
- Icons: Lucide `download` and `x`, inline SVG, `stroke="currentColor"`, round caps and joins. Stroke 2 for the button icon, 2.6 for the mark. Both are decorative here (`aria-hidden="true"`): the words next to them carry the meaning.
- The ETH logo is the `cryptocurrency-icons` 0.18.1 file (CC0-1.0), unmodified, as vendored at `mobile/src/assets/icons/coins/eth.svg`.

### 5.7 Checklist for the build

- [ ] Same content, in the same order, as 5.2.
- [ ] Headline in Literata 500; verdict and note in pencil; exactly one button.
- [ ] No horizontal scroll at 360, 390, 768, 1280 and 1440 px.
- [ ] Every link and button is at least 44 px high.
- [ ] Focus is visible on all three focusable elements.
- [ ] "Past results don't guarantee future results." is present in the hero.
- [ ] "Rule triggered · No edge after costs" is read as one phrase by a screen reader.
- [ ] No request to a third-party host.

---

## 6. Icons and coin logos

### 6.1 Icons

**One family: Lucide** (ISC licence), vendored as path data in `mobile/src/ui/icons.generated.ts` (59 icons, lucide-static 1.80.0) and as inline SVG on the website. No second family, no emoji, no unicode arrows, no hand-drawn glyphs.

| Size | Stroke | Use |
|---|---|---|
| 16 | 2 | Inline with `meta` text (the clock next to "Hourly close") |
| 20 | 2 | Inside buttons and list rows; the chevron on a row |
| 24 | 2 (2.5 when it is the active navigation item) | Bottom navigation, top app bar actions |
| 24 in the app, 28 on the website | 2.6 | The margin mark |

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

### 7.1 Note (our voice)

The block that carries a verdict. New primitive `Note` in `mobile/src/ui/`.

| Part | Style |
|---|---|
| Margin column, 36 dp | The mark: 24 dp, stroke 2.6, pencil, top-aligned with the first line |
| Kind (optional) | `noteStrong`, pencil. "Rule triggered" |
| Verdict | `verdict`, pencil. "No edge after costs" |
| Sentence | `note`, pencil. "Checked on 2,781 past cases, 2020–2025. This time the stop was hit first." |
| Notice (optional, below) | `notice`, muted, same left edge as the sentence |

- Kind and verdict are one accessible string, "Rule triggered · No edge after costs", exactly as in `gradeBadgeText()` (`mobile/src/features/signals/signal-types.ts:111`).
- On `paper` by default. On `pencilTint` with 16 dp padding and `radius.md` only for the challenge reveal, where it must stand apart from the chart.
- A note never contains a button. Actions sit below it.
- Replaces: `GradeBadge` (`signal-card.tsx:30`), `Tag` used for grades, and `Notice` where it states a finding. Verified in HTML: `docs/design/mocks/checked-discover.html`.

### 7.2 Signal row

The main object of the app. Replaces the cards in `features/signals/signal-card.tsx` and `features/discover/market-card.tsx`, and one feed replaces `signal-feed.tsx` and `setup-feed.tsx`.

Order, top to bottom:

1. **Meta line.** Coin logo 20, pair in ink 600, time frame, and the trigger time at the right edge. `meta`.
2. **Claim.** What happened, as a sentence with a full stop. `claim`. A 20 dp chevron at the right, vertically centred on the claim and says lines.
3. **Says.** "The rule says go long." `says`, muted.
4. **Note** (7.1).
5. **Notice.** "Historical research, not financial advice." `notice`.

- Padding 20 top, 16 bottom, 20 at the sides. One `line` hairline under each row, full width.
- The whole row is one button and opens the signal's evidence. Pressed state: `paperSunk` background, plus the Android ripple.
- Not on the row: R figures, the three outcome percentages, plan counts, rule codes such as "R72". They are on the evidence screen.
- Evidence-qualified signals sort first, then pending, then not enough history, then no edge (the order already in `signal-types.ts`).
- Measured in the HTML mock at 390 px: 246 px tall with a one-line claim, 273 px with two lines. The first row starts at 269 px, so one whole row and most of a second fit on an 844 px screen. Showing two whole rows is a goal for the build: the lead's second sentence can collapse once the user has scrolled.
- Verified in HTML: `docs/design/mocks/checked-discover.html`, renders `docs/design/evidence/directions/checked-discover-390.png` and `-390-full.png`. Lowest text contrast 6.4 : 1, smallest text 12 px (navigation labels), smallest target 48 px.

### 7.3 Buttons

Replaces `Button` (`mobile/src/ui/primitives.tsx:162`, 53 uses) and `.btn` on the website.

| Variant | Rest | Pressed | Disabled | Replaces |
|---|---|---|---|---|
| **Primary** | `pencil` fill, `onPencil` label | `pencilPressed` fill | `paperSunk` fill, `muted` label | `primary` (6 uses), `dark` (1) |
| **Secondary** | `paper` fill, 1 dp `lineStrong` outline, `ink` label | `paperSunk` fill | `line` outline, `muted` label | `light` (26 uses) |
| **Text** | No fill, `ink` label, underlined | `paperSunk` fill | `muted` label, no underline | `ghost` (4 uses) |
| **Destructive** | Secondary, with a `down` label and outline | `dangerTint` fill | as Secondary | new (Disconnect, Clear local data) |

- Sizes: 48 dp tall by default, 56 on the website hero and for the one main action of a screen. Radius `md`. Side padding 20; 28 on the 56 size. Label `button`. Optional leading icon, 20, 10 from the label.
- A button's label says what happens: "Download for Android", "Place paper order", "Next challenge". Never "Submit" or "OK".
- Loading: the label stays, a 20 dp spinner replaces the leading icon, and the button is disabled and announced as busy. The width does not change.
- No gradient, no shadow, no inset highlight. The website's `--g-btn`, `--sh-btn` and the app's `gradient.button` and `shadow.button` are retired.
- The two challenge answers are **two equal Secondary buttons** side by side: "Up" with `arrow-up`, "Down" with `arrow-down`. Neither is green, red or primary, so the layout does not suggest an answer.

### 7.4 Filter chip

Replaces `Chip` (`primitives.tsx:229`) as a control.

- 36 dp tall inside a 48 dp touch target, radius `sm`, 14 dp side padding, 8 dp apart. Label 14 / 20, weight 500.
- Unselected: `paper` fill, 1 dp `lineStrong` outline, `ink` label. Selected: `ink` fill, `paper` label, weight 600. Role "button" with a selected state, as today.
- **A chip is always a control.** A label that cannot be pressed is plain `meta` text. This ends the five look-alike pills (`Chip` without `onPress`, `Tag`, `Eyebrow`, `GradeBadge`, HeroUI `Chip`), which are all retired.
- Filter labels are the ticker alone ("SOL", "BTC", "ETH"), because every pair is against USD.

### 7.5 Segmented control

Replaces `Segmented` (`primitives.tsx:332`), which is 40 dp today.

- 48 dp tall. A 1 dp `lineStrong` outline, radius `sm`. Selected segment: `ink` fill, `paper` label 600. Others: `ink` label 500. Used for a chart's range and for switching two or three views of the same thing. There are no other in-screen tabs.

### 7.6 List and rows

Replaces `Row` (`primitives.tsx:500`), `Divider`, and the `Card` around every settings group.

- A list is rows on the page under an optional group heading (`noteStrong`, muted, 8 dp above the first row). No box around the group.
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

- **Tab roots** (Discover, Play, Profile): 56 dp. Title in `screenTitle`, left-aligned at the gutter. Optional status at the right in `meta` (for example a clock icon and "Hourly close 05:00 UTC"). `paper` background, no hairline until content scrolls under it.
- **Nested screens:** the native stack header from Expo Router: system back arrow, title in `bodyStrong`, `paper` background, no shadow. Do not draw a custom back button or a custom title in the content.
- The status bar has dark icons on `paper` on every screen. No screen has a coloured or gradient top.

### 7.9 Bottom navigation

Floating glass bar (T-PD-11, founder's direction). Code: `mobile/src/ui/tab-bar.tsx`, `mobile/src/app/(tabs)/_layout.tsx`.

- Four destinations, in order: Discover, Play, Diary, Profile.
- **Shape and placement:**
  - A rounded bar inset 16 dp from the sides, 8 dp above the gesture area or nav buttons.
  - Radius 30. The screens run to the bottom edge and scroll under it.
- **Glass:**
  - `expo-blur` blur (36) with a white veil (`glass.veil`, 72%) so labels stay readable over charts.
  - A hairline `glass.edge`, a lit top rim `glass.rim`, and a soft two-layer `glass.shadow`.
  - **Solid `paper` instead of glass** under reduce transparency, under high-contrast text, and on Android below 12.
- **Icons:** the tab set in `src/assets/icons/tabs` (drawn for tradefolio.fi), 24 dp.
  - Unselected: outline, 1.75 stroke, `muted`.
  - Selected: the filled form in `brand`.
- **Labels:** Instrument Sans 11.5/15.
  - Unselected: 500, `muted`.
  - Selected: 600, `ink`.
- **Selected state:** the filled icon, a `brandTint` pill (56 × 32) behind it, and the heavier label, so the state never relies on colour alone.
  - The pill settles with `motion.tabSpring`; under reduced motion it appears at once.
- **Targets and accessibility:**
  - Each target is at least 48 × 52 dp.
  - The bar has role `tablist`; each tab has role `tab` with its label and selected state.
- **Room for the bar:** `Screen` adds the bar's height (`TabBarSpace`) below the content and lifts a pinned footer above the bar.
- **Keyboard:** the bar hides while the keyboard is open.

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

### 7.13 Evidence block

Replaces the stacked three-colour bar on today's signal card and detail screen.

- Opens with the sample, in words: "What happened after 2,781 past triggers, 2020–2025".
- Three rows, one per outcome, each with a label, a figure and a bar:

  | Label | Figure | Bar |
  |---|---|---|
  | Target hit first | 34% | `pencil`, 8 dp tall, radius 4, length = share |
  | Stop hit first | 62% | same |
  | Neither within 24 hours | 4% | same |

- All three bars are the same colour. Length carries the number; the label carries the meaning. No green or red.
- Below: "Not a probability." in `notice`, then the net result after costs with its range, and a Disclosure for the plan levels.
- A percentage is never shown without its count and period in the same block (reviewer note M2 in `docs/reviews/ux/T-DT-01.md`).

### 7.14 Challenge

Replaces `features/play/challenge-card.tsx`.

1. **Meta line:** the pair, "hourly", and "date hidden" until the reveal. The "Real history" tag becomes part of this line as text.
2. **Question** in `claimLarge`. The text comes from the API (`c.question`) and is not rewritten here.
3. **Chart** of the history up to the cut-off (section 8). No card around it.
4. **Two equal Secondary buttons**, "Up" and "Down" (7.3), and a Text button "Skip this one".
5. After answering, the answer becomes a claim, in `says`: "You said: up."
6. **Reveal:** the rest of the chart is drawn, and a Note on `pencilTint` appears under the claim:

   | Result | Mark | Verdict (today's wording, kept) |
   |---|---|---|
   | `CORRECT` | Tick | "Your read matched what happened" |
   | `INCORRECT` | Cross | "The market went the other way" |
   | `FLAT_NO_SCORE` | Dash | "Flat: not scored" |
   | `SKIPPED` | none | "Skipped. Here is what happened", as plain text: no claim was made, so there is nothing to mark |

   The sentence under the verdict is the one the app builds today from the real result: the pair, "closed higher" or "closed lower", the change, and the number of hours. Then the explanation lines from the API.
7. One Primary button: "Next challenge".

- The tick and the cross are both pencil. Today's mint and coral reveal panels are retired. No confetti, no streak, no points, no sound. A wrong answer is shown exactly as calmly as a right one.
- The reveal is the one place where the mark is animated (section 10).

### 7.15 Sign-in

Replaces `SignInPanel` (`features/auth/sign-in-panel.tsx`), the gradient "Connect a Solana wallet" block (`profile-screen.tsx:94-115`) and `WalletUiConnectButton`: three entry points become one.

- Shown only where signing in adds something (saving paper trades across devices). Discover, signal evidence and challenges never ask.
- Order: a heading in `bodyStrong` that states the benefit ("Keep your paper trades"); one sentence in `body`; a Primary button with the `wallet` icon, **"Sign in with wallet"**; then in `notice`: "Works with Solana wallets." and the app's existing sentence, "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." (`sign-in-panel.tsx:102`).
- No gradient, no network logo. The protocol (SIWS) and the session behaviour do not change.
- When connected: the wallet's short address in system monospace on a `paperSunk` box, and a Destructive button "Disconnect" at 48 dp.

### 7.16 Freshness

Replaces `LiveDot` (`primitives.tsx:291`).

- `clock` 16 and "Hourly close 05:00 UTC" in `meta`, muted. When the data is older than expected: the same line in `warn` with `triangle-alert`, and the words say so ("Last update 03:00 UTC"). No pulsing dot.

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
| Button | 7.3, 56 px in the hero and the download section, same label in both | `.btn-primary`, `.btn-light`, `.btn-glass` |
| Text link | Ink, underlined, 44 px tall hit area | `.plan-status` and other pill-shaped links |
| Section | An `h2` in the serif, body text, and content. Left-aligned. No small label above the heading. | `.eyebrow` (10), `.section-head` |
| Example signal | The hero's items 7 to 12 (section 5) | `.float-card` (4), `.live-strip` |
| Steps | A numbered list, because the steps are a real sequence. Number in `ink`, heading `h3`, one sentence. No cards, no rotation. | `.m-card` (4, rotated) |
| Screenshot | A real app screenshot at its own aspect ratio, with a 1 px `lineStrong` frame and radius 16. No device frame, no tilt, no shadow. One per idea. | `.phone`, `.phone-fan` (7 frames) |
| Finding | A Note (7.1) used for a research result: cross, "0 of 24 rule–coin pairs passed the test." | `.insight` (4), `.trust-chip` (4) |
| FAQ | `details` elements as rows with `chevron-down`, hairlines between | `.faq` |
| Verify block | Each SHA-256 value in system monospace on a `paperSunk` box, radius `sm`. Two Secondary buttons with distinct names: "Copy APK hash", "Copy certificate hash" (reviewer note M4). | `.verify`, `.copy-btn` |
| Footer | Wordmark "tradefolio.fi" at 19 px, links as text links, notices in `small` | `.site-footer`, `.footer-word` |

Nothing on the website looks pressable unless it is (reviewer note M5: the "Up / Down / Skip" spans in today's hero).

---

## 8. Charts

Charts are TradingView Lightweight Charts in a web view (ADR 0005), plus SVG sparklines. The theme below replaces the hand-written colours in `features/charts/rule-lines.ts`, `sparkline.tsx`, `candle-chart.tsx` and `tv/chart-html.ts`. All specified.

**The same two voices apply on a chart.** Price is neutral. The rule's plan is ink. Anything tradefolio.fi adds from history is pencil.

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
- The band always carries its label, as a Note without a verdict line, in the wording the app already builds (`features/charts/tv/overlays.ts:151`): how many past triggers, their dates, and "Not a forecast." The words "prediction" and "forecast" (other than in "Not a forecast") are never used.
- Every overlay has a text label on the chart. Colour and dash are never the only key.
- The text summary outside the canvas (`features/charts/summary.ts`) stays, for screen readers.
- Chart height: 280 dp on a detail screen, 200 dp in a challenge. The range control is a Segmented control (7.5) below the chart.
- The font inside the web view is Libre Franklin if it can be bundled into the chart page, otherwise the system sans. This needs a build to confirm.

---

## 9. Loading, error and empty states

Every screen that loads data has four states: loading, content, empty, error. All specified.

**Loading**
- First load: skeleton blocks in `paperSunk`, radius 4, in the shape of the rows they stand for (a meta line, two claim lines, three note lines). They do not shimmer. The screen title and the navigation are real from the first frame.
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
| `motion.mark` | 240 ms, ease-out | The margin mark being drawn at a challenge reveal |
| System default | | Screen transitions and sheets: leave them to the platform |

- **The one signature motion:** at a challenge reveal the mark is drawn stroke by stroke, once, like a pen. Everywhere else marks are static.
- Not used: entrance animations, staggered lists, scroll-triggered reveals, parallax, counting numbers, looping or pulsing indicators, tilted or floating elements.
- A price that updates simply changes. It does not flash, slide or count.
- With reduced motion on (the system setting; `prefers-reduced-motion` on the web), every duration above is 0 and the mark appears complete.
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
| Colour is never the only signal | Verdicts have a mark and words. Price change has a sign. Chart overlays have labels and dash patterns. Candles differ by fill. Selection changes weight as well as colour. |
| Text size | Minimum 12 sp. Notices 13 sp. Font scaling stays on; layouts wrap. At the largest setting the margin column stays 36 dp and only the text reflows. |
| Screen reader, signal row | One element with the role "button". It reads in this order: pair, time frame, trigger time; the claim; "the rule says go long"; "tradefolio.fi's check: Rule triggered · No edge after costs"; the sentence; the notice. Hint: "Opens the evidence". The mark is hidden from the reader because the words say it. |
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

The hero ships first (T-DT-04). This is the target for the sections below it, for the task that follows. Specified.

One page, in this order. Every section is white, left-aligned, in the 1152 px container, separated by its own padding and one `line` hairline.

| # | Section | Content | Notes |
|---|---|---|---|
| 1 | Hero | Section 5 | |
| 2 | How it works | Three numbered steps: a rule triggers; we check it against history; you practise without money | Replaces the rotated cards |
| 3 | What you see | Three real screenshots with one sentence each: a checked signal, the evidence, a challenge | Replaces the phone fan and the float cards |
| 4 | What the research found | A Note: cross, "0 of 24 rule–coin pairs passed the test." Then the method in three short paragraphs and the limits as a plain list | Merges today's `#research` and `#limits` |
| 5 | Questions | The essential FAQ, including "Is it free?" | Absorbs `#pricing`: "Free. Nothing is for sale." |
| 6 | Download | The same button and label as the hero, the version, and the verify block | Today's `#get` |
| 7 | Footer | Wordmark, links, notices | |

- **One primary action on the page,** shown twice with the same words: "Download for Android".
- Header: wordmark and up to three text links. Not sticky, not translucent, not blurred.
- Say each thing once. Each required notice appears once in the place where it applies, and once in the footer.
- Claims must match the app. The site must not say every card reads "no edge" while the app also shows "not enough history" (reviewer note M1).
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
| `font.*` (6) | `serif`, `serifItalic`, `sans`, `sansMedium`, `sansSemibold`, `sansBold` | 3.1 |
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
| `Tag`, `Eyebrow`, `GradeBadge` | Retire. Grades become a Note; other labels become `meta` text. | 7.1, 7.4 |
| `LiveDot` | Replace with the freshness line | 7.16 |
| `Segmented` | Keep; 48 dp | 7.5 |
| `Screen` | Keep the shell; remove the gradient wash and the translucent scrim | 7.8 |
| `PageHeader`, `SectionHead`, `BackButton` | Replace with the top app bar and native stack headers | 7.8 |
| `Row`, `Divider` | Keep; no icon tile; hairline from the text edge | 7.6 |
| `Attribution` | Keep | 7.17 |
| `Notice` | Split: Banner for status, Note for findings, plain text for empty states | 7.12, 7.1, 9 |
| `Skeleton` | Keep; `paperSunk` | 9 |
| `AssetMark` | Retire | 6.2 |
| `CoinMark` | Keep; the only coin component | 6.2 |
| `Wordmark` (text arrow on a gradient tile) | Replace with the wordmark in `BRAND.md` | |
| `LivePrices` (glass card) | Retire | |
| `SignInPanel` and two other entries | One sign-in block | 7.15 |
| `ChallengeCard` | Rebuild as the challenge | 7.14 |
| `signal-card.tsx`, `market-card.tsx`, two feeds | One signal row, one feed | 7.2 |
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
| `--f-display`, `--f-serif`, `--f-body`, `--f-mono` | `--tf-serif`, `--tf-sans`; system monospace for hashes |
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

The freeze is 2026-12-15 11:59 UTC.

**Before the freeze**

| What | Task | Scope |
|---|---|---|
| The landing hero in Checked | T-DT-04 | Section 5 only. The sections below stay as they are, with one clean boundary (5.5). |
| Direction-neutral app fixes | T-DT-05 | No colour or type change in the app. Three of its fixes already point the way this system goes: vendored coin logos (6.2), "Sign in with wallet" (7.15), and "0 of 24" at the top of Discover. |

Nothing else from this document should be started in the app before the freeze. A half-blue, half-green app is worse than either one finished.

**After the freeze, in this order.** Each step leaves the app coherent.

| Step | What | Done when |
|---|---|---|
| 1 | Tokens and fonts: `tokens.ts` and `fonts.ts` switched in one commit; `text.tsx` roles | Every screen renders in the new palette and type with no layout change yet |
| 2 | Primitives: Note, Button, Chip, Segmented, Row, Banner, top app bar, bottom navigation; retire `Card`, `Tag`, `Eyebrow`, `Gradient` | The primitives file has no gradient, shadow or pill |
| 3 | Discover and the signal evidence screen | The feed matches `checked-discover.html` on the emulator |
| 4 | Play: the challenge and its reveal | |
| 5 | Paper portfolio and the order sheet | |
| 6 | Profile, sign-in, settings; remove HeroUI and Ionicons from shipped screens | One component system, one icon family |
| 7 | The rest of the website (section 12) | No green token left in `main.css` |
| 8 | App icon, splash screen, social image, store listing (`BRAND.md`) | Icon, website and app match |

Steps 1 and 2 cannot ship without step 3: they change every screen's colours at once. Steps 3 to 6 can ship one at a time after that. Step 8 ships with step 3 or later, never before, so that the icon does not promise a look the app does not have yet.
