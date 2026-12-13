# Simple: the change list for the build

Task T-DT-12, Part B. Written 2026-12-13 UTC by the Design Lead, for the Engineering Lead.

This lists every change from the Checked system in `DESIGN.md` to the simpler revision the founder asked for. `docs/design/SIMPLIFY.md` gives the reasons and the word counts. The pictures are in `docs/design/evidence/simple/`; the HTML behind them is in `docs/design/mocks/simple-*.html`.

**How to read it**

- Changes are grouped by the task they belong to: T-DT-07, T-DT-08, T-DT-09 and a landing task that A0 has still to cut.
- **What is already built in T-DT-07 steps 1 and 2 stays as built unless a row here names it.** The list is written to keep rework small: role names, colour tokens, the spacing scale and the 20 dp gutter do not change.
- Where a mock and this list differ, this list wins. The mocks use a 16 px gutter; the app keeps 20.
- **Copy the strings from the mock HTML.** They are the copy deck. Strings that are new are listed in `SIMPLIFY.md` section 10 and wait for QAS.
- Nothing here changes a number, a notice's wording, sign-in, sessions, contracts, the engine or the swap flag. Navigation stays three tabs.

Order of work if time is short: section 1, then 2.1 and 2.2, then 3, 4 and 5 in that order. Rows marked "later" can miss the freeze without harm.

---

## 1. Tokens and primitives (T-DT-07, rework of steps 1 and 2)

### 1.1 Fonts: one family

| Change | Where | Detail |
|---|---|---|
| Remove Literata | `mobile/src/theme/fonts.ts`, the `font` block in `tokens.ts`, `features/profile/licences.ts`, `package.json` | Delete `font.serif` and `font.serifItalic`, the two Literata faces and `@expo-google-fonts/literata`. `fonts.test.ts` and `licences.test.ts` should then pass with Libre Franklin alone. |
| Keep the four Libre Franklin faces | | 400, 500, 600, 700, as loaded now. |

### 1.2 Type roles: same names, new values

Only the rows below change. Every other role in `DESIGN.md` 3.2 stays as built.

| Role | Was | Now | Used for |
|---|---|---|---|
| `screenTitle` | Franklin 700, 22 / 28 | Franklin 600, **28 / 34**, tracking −0.56 | The title of a tab's root screen. Native stack headers keep the system's size. |
| `claimLarge` | Literata 500, 25 / 31 | Franklin 600, **22 / 28**, tracking −0.33 | The rule's sentence on the evidence screen; the challenge question |
| `claim` | Literata 500, 21 / 27 | Franklin 600, **17 / 24** | The rule's sentence in a Discover row |
| `lead` | Franklin 700, 21 / 27 | Franklin 600, **22 / 28** | Unchanged in use |
| `verdict` | Franklin 700, 17 / 24 | Franklin **600**, 17 / 24 | The title of the panel after a challenge answer |
| `noteStrong` | Franklin 500, 15 / 21 | Franklin **600, 15 / 20** | **The grade line** ("Rule triggered · No edge after costs") |
| `says` | Literata 400 italic, 16 / 23 | Retired. Until its call sites are gone it renders as `body`. | Nothing. "The rule says go long." is no longer shown on a row. |

Rules that change: no italic anywhere. Pencil blue is not a text colour for a verdict any more (1.3).

**Narrow phones.** Below 380 dp of width, `claim` is 16 / 22 and the grade line is 14 / 20, so that a Discover row holds at three lines. If the longest grade ("Rule triggered · Not enough history to judge") still wraps, let it wrap. Do not shrink further and do not cut it.

### 1.3 Colour: no new token, one new rule

No token in `tokens.ts` changes value.

**Pencil blue now means "you can tap this", and nothing else.** It is used for: the fill of the one Primary button; text links; the active tab; a switch that is on; the focus ring; the title of the panel after a challenge answer, on `pencilTint`. It is not used for a verdict, a mark, a grade or any other statement.

### 1.4 Shape

| Token or part | Was | Now |
|---|---|---|
| `radius.md` | 10 | **16**. Buttons and banners follow. |
| Chips | `radius.sm` | Fully round (`radius.full`), 36 dp tall in a 48 dp target |
| Margin column, 36 dp | On every note | **Retired.** Nothing is indented to a mark. |

### 1.5 Primitives

| Primitive | Change |
|---|---|
| **Note** | No longer used on a Discover row, on the evidence screen or on the website's example. It keeps one use, the panel after a challenge answer: `pencilTint` fill, `radius.lg`, 20 dp padding, no mark and no margin column. Title in `verdict`, coloured `pencil`. The same look whether the read matched or not. |
| **GradeLine** (new) | One line: a 18 dp icon, 6 dp, then the grade in `noteStrong`, `ink`. The icon is the one the grade pill uses today for that grade (a circle with a minus for "No edge after costs", the existing one for "Not enough history to judge", a check in a circle for a rule that passed). The icon and the words are `ink`; no fill, no outline, no pill. The words are the existing grade strings, unchanged. |
| **SignalRow** (new; replaces the signal card) | Section 2.1. |
| Button | Radius from 1.4. **Secondary** becomes a `paperSunk` fill with an `ink` label and no outline. New variant **choice**: `paper` fill, 2 dp `lineStrong` outline, `ink` label; used only for "Up" and "Down", which must be equal. Primary, text and destructive as built. |
| Chip | Unselected: `paperSunk` fill, no outline, `ink` label 500. Selected: `ink` fill, `paper` label, as built. |
| Segmented | Track: `paperSunk`, radius 16, 4 dp padding, 48 dp tall. Selected segment: `paper` fill, radius 12, `ink` label 600. Others: `muted` label 500. No outline. (later) |
| Bottom navigation | Active item: icon and label in `pencil`, label 600. The rest as built. |
| AppBar | Title in the new `screenTitle`. One optional slot at the right, for Discover's freshness line. No line above the title, as built. |
| Freshness | Plain `meta` text at the right of the bar, "Hourly close 06:00 UTC". Its warning state is unchanged. |
| Section heading | `meta`, weight 600, `muted`; 24 dp above, 4 dp below. Used for "Markets", "More", "About", "Assets on Discover", "This device". |
| Row | As built. Add: an optional end text in `note`, `muted`, before the chevron; an optional second line in `meta` under the title. |
| Switch | The system switch, on-colour `pencil`. |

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

Loading, empty, offline and stale states: `DESIGN.md` section 9, unchanged, with SignalRow-shaped skeletons.

### 2.2 Evidence screen

Native header as built. Then, top to bottom:

1. Coin logo 20 dp, ticker, date and time: the same line 1 as a SignalRow, with the year.
2. The rule's sentence in `claimLarge`.
3. GradeLine, 12 dp above.
4. In `note`, `muted`: "Checked on 2,781 past cases, 2020–2025." It is the existing count and period of the selected plan.
5. "Historical research, not financial advice." in `notice`.
6. Segmented "Plan 1 | Plan 2", when there are two.
7. The chart (`DESIGN.md` section 8, unchanged), with no heading and no instructions above it.
8. Under the chart, in `meta`: the existing band sentence, ending "Not a forecast."
9. Key and value rows, label in `body` `muted`, value in `bodyStrong` with tabular figures: "Target +1.5%" and its price; "Entry, 16:00 UTC open" and its price; "Stop −1.0%" and its price; "Time limit" and "24 hours"; and, once the signal is over, "What happened" and the existing outcome words.
10. In `meta`, whole and always visible: "Levels are relative to the reference entry, the next hourly open. Your own fill will differ, and acting before that open is not what was tested."
11. Section heading "More", then four Rows that open as Disclosures: "How this plan did before" (end text: the count, "2,781 cases"), "Market context", "Live record", "Chart key".
12. The full notice in `notice`; then the chart attribution in `meta`.

**Inside "How this plan did before":** everything the row and the plan card show today about history, kept together: the outcome bar, "Target first", "Stop first" and "Timeout" with their percentages, the count, the period and "not a probability"; "Long only · 1×"; "Fees and slippage modelled". **Inside "Live record":** the result in R after costs. **Inside "Chart key":** the existing key, and the sentence "Drag to pan, pinch to zoom, touch and hold to read a candle. Times are UTC."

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
5. Two **choice** buttons side by side, 12 dp apart, 56 dp tall: "Up" and "Down", with the existing arrows. Neither is Primary.
6. The text button "Skip this one", centred.
7. In `meta`, centred: "No stakes, no points." and the text link "How it is scored".

"How it is scored" opens a bottom sheet (or a Disclosure in place) holding, unchanged: the rule sentence ("Up means the close 24 h after the cut-off is higher than the cut-off close; down means lower. A flat result isn't scored."), the context line ("Market: SOL/USD hourly (aggregated index)") and the method sentence ("Challenges use completed CoinGecko hourly history. The part after the cut-off is withheld by the server until you answer. No points, streaks or rankings."). **This changes C-6, C-7 and C-11, which kept them on the screen.** It waits for A0's word (`SIMPLIFY.md` section 9).

**Budget:** 40 words. The mock has 36.

### 3.2 After the answer

1. The line from 3.1 step 2 now reads "Cut-off 23 Nov 2026, 20:00 UTC". The question is not repeated.
2. The chart with the hidden part shown.
3. The Note panel (1.5): title, the existing verdict ("Your read matched what happened"); the existing result sentence in `body`; then in `note`, `muted`: "One past case says little about the next one."; then the Primary button "Next challenge" inside the panel.
4. The text button "More about this case", which opens: the explanation lines from the API, "The same picture has led both ways before.", and the CoinGecko attribution.

The panel is the same tint and has the same title colour for a matched read, a missed one and a flat result. No colour, icon, sound or haptic tells them apart (`DESIGN.md` section 10 is unchanged).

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

- Above the equity: "Virtual equity" in `meta`. Under it, in `meta`: "Virtual money. No deposits, payouts or prizes."
- Cash, Realised and Fees paid are key and value rows (as 2.2 step 9), not three columns.
- Empty: "No paper trades yet." in `bodyStrong`; "Open any signal and choose a plan to place one." in `body`, `muted`; then one Primary button, "Browse signals", to Discover.
- "Reset portfolio" is a Row under the heading "About paper trades", beside "How a paper trade fills". It still confirms with the system alert.
- Where an order with a result is on the screen, the sentence about fills and fees stays visible under it (PP-8). Unchanged.

**Budget:** 60 words signed out (the mock has 59, of which 17 are the sign-in sentence); 50 for a new portfolio (49).

### 3.4 The paper order sheet

`MOBILE_IA.md` 7.5, PO-1 to PO-6, unchanged. Its paragraph about fills, fees and levels stays whole and visible before the button. Budget: 70 words, of which that paragraph is 44.

### 3.5 First run

`MOBILE_IA.md` 7.3, F-1 to F-9, unchanged, with the challenge of 3.1 and the panel of 3.2. After the answer the panel's button is "Go to Discover". Budget: 45 words before the answer.

---

## 4. Profile, sign-in and the icon (T-DT-09)

Picture: `profile-390.png`. `MOBILE_IA.md` 7.6 holds, with these changes.

1. AppBar "Profile".
2. Guest: a **Secondary** button "Sign in with wallet" (grey, not blue: people open Profile for settings), and under it in `meta`, centred: "Only saves your paper trades. Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." The line "Guest. Data stays on this device." is dropped. The connected and signed-in states are as 7.6.
3. "Assets on Discover": three Rows, coin logo 32 dp, the coin's **name** ("Solana", "Bitcoin", "Ethereum"), a switch. The sentence "Hourly CoinGecko markets; keep at least one." is dropped; the last switch left on is disabled, as 7.6 says.
4. "About": Rows "How we test", "Roadmap" (end text "Not in this build"), "Data provided by CoinGecko" (opens the site, with the external-link icon), "Licences". No second line under any of them.
5. "This device": a Row "Clear data", which confirms with the system alert. (7.6 made it a Destructive button with a sentence; a row is quieter and the alert already says what is cleared.)
6. The version line.

**Sign-in block, wherever it appears:** one button, and directly under it the sentence about funds and the seed phrase, whole. No heading, no icon tile, no second paragraph.

**The app icon.** The serif is gone from the product, so the "t" in the icon is redrawn from Libre Franklin. The files in `docs/design/brand-assets/` are replaced under the same names. **Wait for the founder's word on the mark** before wiring them (`SIMPLIFY.md` section 11, item 3).

**Budget:** 55 words in the first view. The mock has 51.

---

## 5. The landing page (a new task, for A0 to cut)

Pictures: `landing-390.png`, `landing-1440.png`. Source of every string: `docs/design/mocks/simple-landing.html`.

| Part | Build |
|---|---|
| Fonts | Remove `@fontsource-variable/literata` and its two imports. Libre Franklin stays. One font file is requested where three were. |
| Top bar | The tick and "tradefolio.fi" at the left. From 900 px: "How it works", "Research", "Questions" in the middle. At the right the text link "Download", to `#get`. No button in the bar. |
| First screen | `h1` "Question every trading edge." The existing lead sentence. One Primary button, "Download for Android". One small line under it. Then the example: a `figure` on `paperSunk`, radius 20 (28 from 900 px), with its caption, the SignalRow's four lines, one sentence ("Checked on 2,781 past cases, 2020–2025. This time the stop was hit first.") and the full notice under a hairline. From 900 px the text is at the left and the figure at the right, 480 px wide. |
| How it works | `h2`, then an ordered list of three: a number in a 40 px `pencilTint` circle, a title, one sentence. Three columns from 900 px. |
| What the research found | `h2`. "0 of 24" as the largest text on the page after the headline (72 px on a phone, 128 px on desktop, weight 700, tabular figures); under it "rule–coin pairs passed the test."; then the existing sentence about the eight rules. |
| The three screenshots | Removed, with their captions and the lightbox code if any. |
| Get the app | `h2`, one sentence with the version and size (the existing placeholders), one Primary button, and one `details` directly under it, "Check the file before you install", holding the three existing steps, the two hash values with their copy buttons, and the Android sentence. |
| Questions | Seven `details`. Five existing answers unchanged. Two new titles holding existing text, unchanged: "How was each rule tested?" (the four paragraphs of "How the test works") and "What are the limits?" (the three points). One more, "How does a paper trade fill?", holds the sentence that was in step 3. "How do I check the APK is genuine?" is removed: the file check says it. |
| Footer | Wordmark; "Past results don't guarantee future results."; links: source on GitHub, release notes, "Data provided by CoinGecko"; the year and the update date. |
| Anchors | Keep `#how-it-works`, `#research`, `#limits`, `#faq`, `#pricing`, `#get` and `#status` working. `#limits` opens the "What are the limits?" answer. `#app`, `#discover` and `#play` point to the first screen. |
| Unchanged | The download address rule, the release placeholders, the copy buttons' behaviour, the worker and its headers, and zero third-party requests. |

**Measured on the mock, to hold in the build:** at most 5 phone screens at 390 x 844 with every disclosure closed (the mock is 3.3); at most 250 visible words outside the notices and the hash values (238 at 390, 243 at 1440); the two filled buttons never on screen together.

**For QAS before it ships:** `SIMPLIFY.md` section 10. Two of its points go against an earlier QAS note unless accepted: the outcome "neither within 24 hours" and how a paper order fills are one tap away, not in the visible steps.

---

## 6. What a reviewer can measure

| Check | Limit |
|---|---|
| Lines in a Discover row at 390 dp wide | 3 and the notice line |
| Words in the first view (text outside charts; the status bar left out) | Discover 90 (see `SIMPLIFY.md` section 1 for why it is not 60), evidence 60, challenge 40, after the answer 50, paper 60 and 50, Profile 55, order sheet 70, first run 45 |
| Filled blue buttons on screen at once | 1 at most |
| Typefaces loaded | 1 family |
| Italic text, pencil-blue statements, marks in a margin, cards, pills that are not controls | 0 |
| On every signal: the grade and "Historical research, not financial advice." | Always |
| Under every sign-in button: the sentence about funds and the seed phrase | Always |
