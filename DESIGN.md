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

**The signature is the margin mark.** A 36 dp column on the left holds one of three marks next to every note we write:

| Mark | Icon (Lucide) | Meaning | Used for |
|---|---|---|---|
| Cross | `x` | The claim did not hold up | "No edge after costs"; a wrong challenge answer |
| Dash | `minus` | We cannot judge | "Not enough history to judge"; a challenge that timed out |
| Tick | `check` | The claim held up | A rule that passed the test; a right challenge answer |

The mark is always pencil blue. A cross is not red and a tick is not green: the mark records a finding, it does not celebrate or scold. Each mark is always next to words that say the same thing, so colour and shape are never the only signal.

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

*Sections 6 to 14 follow in the next commits of this task.*
