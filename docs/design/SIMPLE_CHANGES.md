# The app in green, simplified: the change list for the build

Task T-DT-12, Part B. Written 2026-12-13 UTC by the Design Lead, for the Engineering Lead. This replaces the blue version of this file (commit `c632329`).

**What the founder decided on 2026-12-13, in order**

1. The Checked look was too cluttered: simplify the wording and the screens.
2. Keep that wording and those screens, but bring back the earlier green look.
3. **The website keeps its existing design, as it is on `main`. Nothing in this file is about the website.** (Section 5.)
4. The green app mocks are "decent enough". The founder will send comments on the app later.

So this file is about the app only: **the simple screens, in the green look**.

- Pictures: `docs/design/evidence/simple-green/` (`discover-390.png`, `discover-390-full.png`, `evidence-390.png`, `evidence-390-full.png`, `challenge-390.png`, `reveal-390.png`, `paper-signed-out-390.png`, `paper-signed-in-390.png`, `profile-390.png`). The three `landing-*.png` files there are not to be built.
- The HTML behind them: `docs/design/mocks/simple-*.html` opened with `?theme=green`, which adds `docs/design/mocks/simple-green.css`.
- Why the screens are as they are: `docs/design/SIMPLIFY.md`.

**How to read it**

- Changes are grouped by task: T-DT-07, T-DT-08, T-DT-09.
- "Built" means what is on `agent/mobile` at `9e932a1` (T-DT-07 steps 1 and 2). **What is built stays as built unless a row here names it.** Role names, the spacing scale and the 20 dp gutter do not change.
- "main" means `main` at `42d383b`: `mobile/src/theme/tokens.ts` and `web/src/main.css`, where the green look lives.
- Where a mock and this list differ, this list wins. The mocks use a 16 px gutter; the app keeps 20.
- **Copy the strings from the mock HTML.** They are the copy deck. Strings that are new are in `SIMPLIFY.md` section 10 and wait for QAS.
- Nothing here changes a number, a notice's wording, sign-in, sessions, contracts, the engine or the swap flag. Navigation stays three tabs.

Order of work if time is short: section 1, then 2, 3 and 4 in that order. Rows marked "later" can miss the freeze without harm.

---

## 1. Tokens and primitives (T-DT-07, rework of steps 1 and 2)

### 1.1 Colour: exact values and where each comes from

Every value is a key of `color` in `mobile/src/theme/tokens.ts`. Contrast is WCAG 2, computed from the values.

| Token | Built | Now | Comes from (main) | Contrast on `paper` |
|---|---|---|---|---|
| `paper` | `#FFFFFF` | `#FFFFFF` | `color.white` | |
| `paperSunk` | `#F4F6F8` | **`#EDF0EF`** | `color.grey50`, `--grey-50` | |
| `ink` | `#15181C` | **`#0B2A22`** | `color.ink`, `--ink` | 15.4 : 1 |
| `ink2` | `#2D333A` | **`#0B2A22`** | The green look has one ink. Kept as a name so call sites do not change. | 15.4 : 1 |
| `inkSoft` (new) | | **`rgba(11,42,34,0.70)`** | `color.inkSoft`, `--ink-soft` | 5.8 : 1; 5.0 on `paperSunk` and on `brandTint` |
| `muted` | `#57606A` | **`#5F706A`** | `color.inkMuted`, `--ink-muted` | 5.2 : 1; 4.6 on `paperSunk` and on the wash |
| `line` | `#E1E5EA` | **`rgba(11,42,34,0.08)`** | `color.hairline` | 1.2 : 1, decoration only |
| `lineStrong` | `#858F9B` | **`#7F8E88`** | Not on main. See 7, item 4. | 3.4 : 1 |
| `brand` (was `pencil`) | `#1D3FD0` | **`#0E5C48`** | `color.brand`, `--brand` | 8.0 : 1 |
| `brandPressed` (was `pencilPressed`) | `#1733AD` | **`#0D4F3E`** | `color.brand700`, `--brand-700` | 9.5 : 1 |
| `brandTint` (was `pencilTint`) | `#EDF0FD` | **`#E2F1EA`** | `color.mint100`, `--mint-100` | `brand` on it 6.8 : 1 |
| `onBrand` (was `onPencil`) | `#FFFFFF` | `#FFFFFF` | `color.white` | 8.0 : 1 on `brand` |
| `up` | `#0B7A58` | **`#17735A`** | `color.brand600`. Text and icons only. See 7, item 3. | 5.8 : 1 |
| `down` | `#B93A22` | **`#A8321F`** | `color.coralInk`. Text, icons, errors. | 6.7 : 1 |
| `flat` | `#6B7480` | **`#5F706A`** | `color.inkMuted`. main's `flat` is 3.0 : 1. | 5.2 : 1 |
| `chartUp` (new) | | **`#1B8F6D`** | `color.up`. Candles and chart lines only, never text. | 4.0 : 1 |
| `chartDown` (new) | | **`#E0604C`** | `color.down`. Candles and chart lines only, never text. | 3.5 : 1 |
| `warn` | `#8A4B00` | `#8A4B00` | `color.amberInk` (the same value) | 6.8 : 1 |
| `warnTint` | `#FFF3E4` | `#FFF3E4` | `color.amberTint` (the same value) | |
| `dangerTint` | `#FDECE8` | **`#FFEDEA`** | `color.coralTint` | `down` on it 5.9 : 1 |

Notes:

- **Renaming `pencil*` to `brand*`** is a search and replace over `mobile/src`. Do it with the values. If it cannot be done before the freeze, the old names with the new values are acceptable; say so in the handoff.
- **`chartUp` and `chartDown`** are used in `features/charts/candle-chart.tsx:128` and for the candle colours in `features/charts/tv/chart-html.ts:13-14`. The stop line and its label (`chart-html.ts:20` and `:27`) keep `down`, because the label is text.
- **`inkSoft`** is for small secondary text that sits on `brandTint` or on `paperSunk` (the second sentence of the panel after a challenge answer; the unselected labels of a segmented control). `muted` is 4.49 : 1 on `brandTint`, a hair under the limit.
- Coin logos keep their own colours.

**How the colour is used** (the rules of the simple revision, in green):

- `brand` means "you can tap this": the one Primary button, text links, the active tab, a switch that is on, the focus ring. Its one other use is the title of the panel after a challenge answer, on `brandTint`.
- A grade is `ink`, never `brand`, `up` or `down`.
- `up` and `down` always come with a sign, a word or an arrow. `brand` and `up` are both green (1.4 : 1 apart), so they are never the only difference between two things. A button is never `up` or `down`.

### 1.2 The wash: the one gradient

The faint mint wash at the top of every screen comes back. It is the only gradient in the app.

| | Value | Comes from |
|---|---|---|
| Colours | `#EAF3EE` at 0, `#F5FAF7` at 0.45, `#FFFFFF` at 1, top to bottom | `gradient.page` on main |
| Where | At the top of `Screen`, under the status bar, full width, **200 dp** tall, behind the content. main drew it 360 dp tall (`primitives.tsx:415` there); 200 is what the mocks show and keeps it clear of the charts. | |
| How | Bring back `mobile/src/ui/gradient.tsx` from main, cut down to this one gradient (it is built on `react-native-svg`, already a dependency). Or use React Native's own linear gradient background if the build supports it. One token, `gradient.wash`. | |

Not coming back: the button gradient, the tile gradient, the welcome gradient, the dark call-to-action gradient, and every shadow. Buttons are flat `brand`. (This is a choice, not a hard limit: A0's instruction was to keep the anti-clutter rules.)

### 1.3 Fonts: Instrument Sans and Inter

| Token in `font` | Built | Now | Package and file |
|---|---|---|---|
| `display` (new) | | `InstrumentSans-SemiBold` | `@expo-google-fonts/instrument-sans` 0.4.2, `600SemiBold/InstrumentSans_600SemiBold.ttf` |
| `sans` | `LibreFranklin-Regular` | `Inter-Regular` | `@expo-google-fonts/inter` 0.4.2 (the version main pins), `400Regular/Inter_400Regular.ttf` |
| `sansMedium` | `LibreFranklin-Medium` | `Inter-Medium` | `500Medium/Inter_500Medium.ttf` |
| `sansSemibold` | `LibreFranklin-SemiBold` | `Inter-SemiBold` | `600SemiBold/Inter_600SemiBold.ttf` |
| `sansBold` | `LibreFranklin-Bold` | Removed. No role uses 700. Point any call site at `sansSemibold`. | |
| `serif`, `serifItalic` | Literata | Removed | |
| `mono` | `monospace` | `monospace` | The system's. No monospace font is bundled. |

- Remove `@expo-google-fonts/literata` and `@expo-google-fonts/libre-franklin`. Four font files are loaded where six are now.
- Both families are SIL OFL 1.1 (npm lists both packages as "MIT AND OFL-1.1": MIT for the wrapper, OFL for the fonts). Update `features/profile/licences.ts`, `fonts.test.ts` and `licences.test.ts` to these two families.
- I read the Instrument Sans package's name, version and licence from the npm registry. I did not install it, so the file path above follows the layout of the other `@expo-google-fonts` packages and should be checked.
- **Inter is the body face of the green app on main** (same package). **Instrument Sans stands in for General Sans**, the display face of the green app on main. Section 7, item 1 says why.
- No italic anywhere.

### 1.4 Type roles: same names, new values

Sizes and line heights are the simple revision's. Only the family and the tracking change from the blue version of this file.

| Role | Built | Now | Tracking | Used for |
|---|---|---|---|---|
| `screenTitle` | Franklin 700, 22 / 28 | `display`, **28 / 34** | −0.98 (−0.035 em) | The title of a tab's root screen |
| `claimLarge` | Literata 500, 25 / 31 | `display`, **22 / 28** | −0.66 (−0.03 em) | What the rule saw, on the evidence screen; the challenge question |
| `claim` | Literata 500, 21 / 27 | `display`, **17 / 24** | −0.34 (−0.02 em) | What the rule saw, in a Discover row |
| `lead` | Franklin 700, 21 / 27 | `display`, **22 / 28** | −0.66 | The one line that opens a screen |
| `verdict` | Franklin 700, 17 / 24 | `display`, 17 / 24 | −0.34 | The title of the panel after a challenge answer |
| `figure` | Franklin 600, 34 / 40 | `display`, 34 / 40 | −0.68 | A price on a chart screen; the paper balance |
| `figureSmall` | Franklin 600, 21 / 27 | `display`, 21 / 27 | −0.42 | A figure in a row |
| `noteStrong` | Franklin 500, 15 / 21 | `sansSemibold`, **15 / 20** | 0 | **The grade line** |
| `bodyStrong` | Franklin 600, 16 / 24 | `sansSemibold`, 16 / 24 | 0 | Row titles |
| `button` | Franklin 600, 16 / 20 | `sansSemibold`, 16 / 20 | 0 | Button labels |
| `body`, `note`, `meta`, `notice` | Franklin 400 | `sans`, sizes as built | 0 | |
| `label` | Franklin 500, 12 / 16 | `sansMedium`, 12 / 16 | 0 | Tab labels; chart axis labels |
| `says` | Literata 400 italic | Retired. Until its call sites are gone it renders as `body`. | | Nothing |

**Narrow phones.** Below 380 dp of width, `claim` is 16 / 22 and the grade line is 14 / 20. Measured in the green mock with the app's 20 dp gutter: at 390 every Discover row is one line each for its four parts; at 360 the longest grade wraps without the narrow sizes and holds with them; at 320 it wraps even with them. Where it wraps, let it wrap. Do not shrink further and do not cut it.

### 1.5 Shape

| Token or part | Built | Now | Comes from (main `radius`) |
|---|---|---|---|
| `radius.sm` | 8 | **12**: inputs, the box around a hash or an address | `tile` |
| `radius.md` | 10 | **16**: banners | `cardSmall` |
| `radius.lg` | 16 | **26**: the panel after a challenge answer; a dialog | `card` |
| `radius.sheet` (new) | | **32**: the top corners of a bottom sheet | `sheet` |
| `radius.full` | 9999 | 9999: **buttons, chips and the segmented control are pills**, as on main | `pill` |
| Margin column, 36 dp (`space.margin`) | On every note | **Retired.** Nothing is indented to a mark. | |

Rows, sections and screens still have no radius and no box. Signals are rows, not cards (the founder kept the simple screens).

### 1.6 Primitives

| Primitive | Change |
|---|---|
| **Screen** | Draws the wash (1.2). The status bar area stays `paper` with dark icons. |
| **Button** | Pill-shaped (`radius.full`), heights as built. **Primary**: `brand` fill, `onBrand` label; pressed `brandPressed`. **Secondary**: `paperSunk` fill, `ink` label, no outline. New variant **choice**: `paper` fill, 2 dp `lineStrong` outline, `ink` label; only for "Up" and "Down", which must look equal. **Text**: `brand` label, weight 600, no underline. Destructive as built, with the new `down`. No gradient and no shadow. |
| **Note** | Not used on a Discover row or on the evidence screen. It keeps one use, the panel after a challenge answer: `brandTint` fill, `radius.lg`, 20 dp padding, no mark, no margin column. Title in `verdict`, coloured `brand`. One sentence in `body`, `ink`. One more in `note`, `inkSoft`. Then the Primary button. The same look whether the read matched or not. |
| **GradeLine** (new) | One line: an 18 dp icon, 6 dp, then the grade in `noteStrong`. Icon and words are `ink`. The icon is the one the grade badge uses today for that grade. No fill, no outline, no pill. The words are the existing grade strings, unchanged, as one accessible string. |
| **SignalRow** (new; replaces the signal card) | Section 2.1. |
| Chip | Pill, 36 dp tall in a 48 dp target. Unselected: `paperSunk` fill, no outline, `ink` label 500. Selected: `ink` fill, `paper` label. |
| Segmented | Pill. Track: `paperSunk`, 4 dp padding, 48 dp tall. Selected segment: `paper` fill, pill, `ink` label 600. Others: `inkSoft` label 500. No outline, no shadow. (later) |
| Bottom navigation | Active item: icon and label in `brand`, label 600. Inactive: `muted`. The rest as built. |
| AppBar | Title in the new `screenTitle`. One optional slot at the right, for Discover's freshness line. No line above the title, as built. |
| Freshness | Plain `meta` text at the right of the bar, "Hourly close 06:00 UTC". Not a pill, no dot. Its warning state is unchanged. |
| Section heading | `meta`, weight 600, `muted`; 24 dp above, 4 dp below. Used for "Markets", "More", "About", "Assets on Discover", "This device". |
| Row | As built. Add: an optional end text in `note`, `muted`, before the chevron; an optional second line in `meta` under the title. The chevron is `lineStrong`. |
| Switch | The system switch, on-colour `brand`. |
| Focus ring | 2 dp `brand`. |
| **Wordmark** | Section 4. |

---

## 2. Discover and the evidence screen (T-DT-07, step 3)

Pictures: `discover-390.png`, `discover-390-full.png`, `evidence-390.png`, `evidence-390-full.png`.

### 2.1 Discover

Top to bottom:

1. AppBar: "Discover"; at the right, the freshness line.
2. Filter chips: "All", "SOL", "BTC", "ETH". The labels lose "/ USD".
3. The signals, newest first, each a **SignalRow**:

   | Line | Content | Style |
   |---|---|---|
   | 1 | Coin logo 20 dp; the ticker in `meta` 600 `ink`; then the date and time, "13 Dec, 06:00 UTC", in `meta` | 8 dp between parts |
   | 2 | What the rule saw, the existing sentence ("Price broke above its 24h high") | `claim`, 4 dp above |
   | 3 | GradeLine | 4 dp above |
   | 4 | "Historical research, not financial advice." | `notice`, 6 dp above |

   16 dp above and below; a hairline (`line`) under each row; the whole row is one press target that opens the signal. No chevron, no card, no pill, no bar.

   **Not on the row any more:** "/ USD · 1h"; "Long"; the result ("Target hit first · +1.15R after costs"); the outcome bar and its three percentages; "Plan 1 · 2,461 past cases · 2020–2025 · not a probability"; "2 tested plans · see details". Each is on the evidence screen (2.2).

4. Section heading "Markets", then three Rows (`MOBILE_IA.md` 7.2, D-1): coin logo 32 dp, the coin's name in `bodyStrong` with the ticker in `meta` under it, the price and the 24-hour change at the right in tabular figures, a chevron. Each opens the coin chart.
5. The full three-sentence notice, once, in `notice`.
6. In `meta`: "Prices are a CoinGecko index, not a price you can trade at." and the text link "How we test".

**Two lines of the build that the mock does not show (added 2026-12-13; my Part A list of removed text missed both).** The build has the summary that leads the feed, "0 of 24 listed rule–coin pairs are evidence-qualified. Triggers are shown for transparency." (`features/discover/feed-view.ts:25`, from audit A-14), and "Triggers appear 5–10 min after the hourly close and are scored later from real candles." (`features/signals/signal-feed.tsx:110`). The founder saw the mock without them, but nobody decided to remove them. **Keep both, unchanged, at the end of the feed: the summary in `note`, `muted`, directly above the full notice, and the timing line in `meta` under it.** There they do not count against the first view. Whether either goes is A0's decision.

Loading, empty, offline and stale states: `DESIGN.md` section 9, unchanged, with SignalRow-shaped skeletons in `paperSunk`.

### 2.2 Evidence screen

Native header as built. Then, top to bottom:

1. Coin logo 20 dp, ticker, date and time: the same line 1 as a SignalRow, with the year.
2. The rule's sentence in `claimLarge`.
3. GradeLine, 12 dp above.
4. In `note`, `muted`: "Checked on 2,781 past cases, 2020–2025." It is the existing count and period of the selected plan.
5. "Historical research, not financial advice." in `notice`.
6. Segmented "Plan 1 | Plan 2", when there are two.
7. The chart, with no heading and no instructions above it. Its colours follow 1.1 (`chartUp`, `chartDown`).
8. Under the chart, in `meta`: the existing band sentence, ending "Not a forecast."
9. Key and value rows, label in `body` `muted`, value in `bodyStrong` with tabular figures: "Target +1.5%" and its price; "Entry, 16:00 UTC open" and its price; "Stop −1.0%" and its price; "Time limit" and "24 hours"; and, once the signal is over, "What happened" and the existing outcome words.
10. In `meta`, whole and always visible: "Levels are relative to the reference entry, the next hourly open. Your own fill will differ, and acting before that open is not what was tested."
11. Section heading "More", then four Rows that open as Disclosures: "How this plan did before" (end text: the count, "2,781 cases"), "Market context", "Live record", "Chart key".
12. The full notice in `notice`; then the chart attribution in `meta`.

**Inside "How this plan did before":** everything the row and the plan card show today about history, kept together: the outcome bar, "Target first", "Stop first" and "Timeout" with their percentages, the count, the period and "not a probability"; "Long only · 1×"; "Fees and slippage modelled". The three bars are all `ink`: length carries the number, the label carries the meaning. **Inside "Live record":** the result in R after costs. **Inside "Chart key":** the existing key, and the sentence "Drag to pan, pinch to zoom, touch and hold to read a candle. Times are UTC."

**Removed from the screen:** the codes "B24" and "B24-1"; the second headline "Rule triggered · long on Ethereum"; "(8:30 PM your time)"; "Tested, but no reliable edge after costs. Shown for transparency."; the heading "On the chart"; the three plan chips.

**One main button.** While a signal is open: one Primary button, "Paper trade this plan", fixed above the tab bar, as the existing bar. When it is over: no button (`MOBILE_IA.md` 7.5, PO-5, keeps the sentence "This signal is over"; the button under it is dropped, because the back arrow does the same).

**Budget:** first view at most 60 words, outside the chart. The mock has 60.

---

## 3. Play, the paper portfolio and first run (T-DT-08)

Pictures: `challenge-390.png`, `reveal-390.png`, `paper-signed-out-390.png`, `paper-signed-in-390.png`.

`MOBILE_IA.md` 7.3 to 7.5 still hold, with these changes.

### 3.1 A challenge

1. AppBar "Play". Segmented "Challenges | Paper portfolio".
2. One line: coin logo 20 dp, the ticker, then "Real history, date hidden" in `meta`. (Replaces the meta line and the "Real history" tag; changes C-5.)
3. The question, from the API, in `claimLarge`.
4. The chart.
5. Two **choice** buttons side by side, 12 dp apart, 56 dp tall: "Up" and "Down", with the existing arrows. Neither is Primary. **This is not the green "Up" and dark "Down" pair of version 0.1.4:** the two must look equal, so that the layout does not suggest an answer.
6. The text button "Skip this one", centred.
7. In `meta`, centred: "No stakes, no points." and the text link "How it is scored".

"How it is scored" opens a bottom sheet (or a Disclosure in place) holding, unchanged: the rule sentence ("Up means the close 24 h after the cut-off is higher than the cut-off close; down means lower. A flat result isn't scored."), the context line ("Market: SOL/USD hourly (aggregated index)") and the method sentence ("Challenges use completed CoinGecko hourly history. The part after the cut-off is withheld by the server until you answer. No points, streaks or rankings."). **This changes C-6, C-7 and C-11, which kept them on the screen.** It waits for A0's word (`SIMPLIFY.md` section 9).

**Budget:** 40 words. The mock has 36.

### 3.2 After the answer

1. The line from 3.1 step 2 now reads "Cut-off 23 Nov 2026, 20:00 UTC". The question is not repeated.
2. The chart with the hidden part shown.
3. The Note panel (1.6): title, the existing verdict ("Your read matched what happened"); the existing result sentence in `body`; then in `note`, `inkSoft`: "One past case says little about the next one."; then the Primary button "Next challenge" inside the panel.
4. The text button "More about this case", which opens: the explanation lines from the API, "The same picture has led both ways before.", and the CoinGecko attribution.

The panel is the same mint tint and has the same green title for a matched read, a missed one and a flat result. Version 0.1.4's mint panel for a match and coral panel for a miss do not come back: no colour, icon, sound or haptic tells the results apart.

**Changes C-8:** "You said: up." as its own line is gone (the result sentence already ends "You chose down."), the cut-off date moves to the top line, and the explanation list moves behind the text button. C-9 and C-10 hold.

**Budget:** 50 words. The mock has 46.

### 3.3 Paper portfolio

**Signed out** (changes PP-1 to PP-3):

1. `lead`: "Practise with virtual money"
2. `body`, `muted`: "Paper trades are virtual. No deposits, payouts or prizes."
3. Primary button "Sign in with wallet".
4. In `meta`, centred, under the button: "Saves your paper trades to your wallet address. Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." The second sentence is the existing one, whole.
5. Section heading "Before you start", then two Rows: "How a paper trade fills" (the three existing steps, Pending, Open, Closed) and "Fees and slippage" (the existing sentences about the next hourly open, modelled slippage and fees on both sides).

**Signed in** (PP-4 to PP-11 hold, with these changes):

- Above the equity: "Virtual equity" in `meta`. The equity in `figure`. Under it, in `meta`: "Virtual money. No deposits, payouts or prizes."
- Cash, Realised and Fees paid are key and value rows (as 2.2 step 9), not three columns.
- Empty: "No paper trades yet." in `bodyStrong`; "Open any signal and choose a plan to place one." in `body`, `muted`; then one Primary button, "Browse signals", to Discover.
- "Reset portfolio" is a Row under the heading "About paper trades", beside "How a paper trade fills". It still confirms with the system alert.
- Where an order with a result is on the screen, the sentence about fills and fees stays visible under it (PP-8). Unchanged.

**Budget:** 60 words signed out (the mock has 59, of which 17 are the sign-in sentence); 50 for a new portfolio (49).

### 3.4 The paper order sheet

`MOBILE_IA.md` 7.5, PO-1 to PO-6, unchanged. Its paragraph about fills, fees and levels stays whole and visible before the button. Top corners `radius.sheet`. Budget: 70 words, of which that paragraph is 44.

### 3.5 First run

`MOBILE_IA.md` 7.3, F-1 to F-9, unchanged, with the Wordmark of section 4 at the top, the challenge of 3.1 and the panel of 3.2. After the answer the panel's button is "Go to Discover". The full-screen green welcome of version 0.1.4 does not come back: the first screen is a real challenge. Budget: 45 words before the answer.

---

## 4. Profile, sign-in, the wordmark and the icon (T-DT-09)

Picture: `profile-390.png`. `MOBILE_IA.md` 7.6 holds, with these changes.

1. AppBar "Profile".
2. Guest: a **Secondary** button "Sign in with wallet" (grey, not green: people open Profile for settings), and under it in `meta`, centred: "Only saves your paper trades. Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." The line "Guest. Data stays on this device." is dropped. The connected and signed-in states are as 7.6.
3. "Assets on Discover": three Rows, coin logo 32 dp, the coin's **name** ("Solana", "Bitcoin", "Ethereum"), a switch. The sentence "Hourly CoinGecko markets; keep at least one." is dropped; the last switch left on is disabled, as 7.6 says.
4. "About": Rows "How we test", "Roadmap" (end text "Not in this build"), "Data provided by CoinGecko" (opens the site, with the external-link icon), "Licences". No second line under any of them.
5. "This device": a Row "Clear data", which confirms with the system alert.
6. The version line.

**Sign-in block, wherever it appears:** one button, and directly under it the sentence about funds and the seed phrase, whole. No heading, no icon tile, no gradient block, no second paragraph.

**Wordmark** (first run, and anywhere the app shows its name): the earlier logo, flat.

- A 28 dp tile, radius 9, `brand` fill, with the Lucide `trending-up` icon in white, 16 dp, stroke 2.5. It replaces the "↗" character on a gradient tile (`gradient.tile` on main).
- Then "tradefolio" in `ink` and ".fi" in `brand`, in `display`, 19 sp (22 sp on first run), tracking −0.03 em. One accessible string: "tradefolio.fi".

**The app icon.** Ready in `docs/design/brand-assets/`: six PNG files, remade in green from the live site's own mark (`web/public/favicon.svg` on main: a white rising line on green). Its `README.md` names each file and gives the measurements. Copy the six into `mobile/assets/images/` under the same names. **`mobile/app.json` needs no change:** it already has the green backgrounds (`#0D4F3E` for the adaptive icon, `#0B4134` for the splash). Optional: `imageWidth` 76 to 120, so that the line on the splash is not small. The founder has not seen these files; A0 decides whether they go in with T-DT-09. Nobody has seen them on a device.

**Budget:** 55 words in the first view. The mock has 51.

---

## 5. The website: no change

The founder's decision of 2026-12-13: the website keeps its existing design, as it is on `main`. Every landing-page design item of T-DT-12 is dropped. The earlier section 5 of this file (a simpler landing page) is withdrawn, and so are the landing mocks and their pictures in `docs/design/evidence/simple/` and `docs/design/evidence/simple-green/`, as designs. The website's words are a separate task, T-DT-13, which puts the short messaging of `docs/design/mocks/simple-landing.html` into the old design. No landing task is to be cut from this file.

---

## 6. What a reviewer can measure

| Check | Limit |
|---|---|
| Lines in a Discover row at 390 dp wide | 3 and the notice line |
| Words in the first view (text outside charts; the status bar left out) | Discover 90 (see `SIMPLIFY.md` section 1 for why it is not 60), evidence 60, challenge 40, after the answer 50, paper 60 and 50, Profile 55, order sheet 70, first run 45 |
| Filled green (`brand`) buttons on screen at once | 1 at most |
| Typefaces loaded | 2 families, 4 files |
| Gradients | 1, the wash. Shadows: 0. |
| Italic text, cards around signals, pills that are not controls, marks in a margin | 0 |
| Text contrast | 4.5 : 1 or more for every text; the mocks' lowest is 4.7 (`muted` on the wash) |
| On every signal: the grade and "Historical research, not financial advice." | Always |
| Under every sign-in button: the sentence about funds and the seed phrase | Always |

---

## 7. What could not come back from the old look, and what stands in

Only hard reasons are listed here: a licence, a request to someone else's server, or contrast under the limit.

| # | From the old look | Why it cannot come back | What stands in |
|---|---|---|---|
| 1 | **General Sans**, the app's display typeface on main (titles, card headings, figures) | Its licence. General Sans is under the ITF Free Font License, which is not an open licence: it forbids putting the font files in a repository or on a public server, and forbids converting or subsetting them (`mobile/scripts/fetch-general-sans.sh` on main quotes the clauses). The T-DT-12 packet requires fonts to be "openly licensed and self-hosted". The old build also had to download the files from `api.fontshare.com` at install time, a request to a third party that every build depended on. | **Instrument Sans**, weight 600. It is the face the live website names directly after General Sans, as its fallback (`--f-display` at `web/src/main.css:638` on main), SIL OFL 1.1, and can be bundled from `@expo-google-fonts/instrument-sans`. It is a little narrower than General Sans. (The website itself still shows General Sans, served by Fontshare, which the licence allows for a website but not for files inside an app's repository.) **Inter** stays as the body face, as on main. |
| 2 | `muted` (`#5F706A`) for small text on the mint tint (`#E2F1EA`) | 4.49 : 1, under 4.5 | `inkSoft` (`rgba(11,42,34,0.70)`, main's own token) on `brandTint` and on `paperSunk`: 5.0 : 1 |
| 3 | main's `up` (`#1B8F6D`) and `down` (`#E0604C`) as text colours | 4.0 : 1 and 3.5 : 1 on white | They stay for candles and chart lines (`chartUp`, `chartDown`). Text uses `#17735A` (main's `brand600`) and `#A8321F` (main's `coralInk`). main's `flat` (`#8A9893`, 3.0 : 1) is replaced by `muted` for text. |
| 4 | main's `hairlineStrong` (`rgba(11,42,34,0.14)`) as the outline of a control | 1.3 : 1; an outline that is the only edge of a button needs 3 : 1 | `lineStrong` `#7F8E88`, 3.4 : 1. This value is mine; it is main's `flat` made a little darker. |

Not on this list, because nothing forces them: the button gradient and the shadows, the cards around signals, the grade pill, the "Good morning" line, the pulsing freshness pill, the green "Up" and dark "Down" pair, the mint and coral result panels, the green welcome screen, Geist Mono. They are left out by the simple revision the founder kept ("the wording and UX intact"), and any of them can be argued back on its merits.
