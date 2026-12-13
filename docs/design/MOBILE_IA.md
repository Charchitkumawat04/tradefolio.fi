# tradefolio.fi: mobile information architecture, first run and retention

- Task: T-DT-10. Owner: DL (Design Lead).
- Written 2026-12-13 UTC, for the Android app as it is on `agent/mobile` at `cd88fdb` (v0.1.4 plus `main`).
- Companion to `DESIGN.md`. `DESIGN.md` says how each component looks. This document says where things live, what shows first, and how a new user gets to something useful.

## Contents

1. What this document is, and how it was made
2. The journeys the app serves
3. Navigation today
4. Navigation proposed
5. Screen by screen: what shows first
6. First run
7. **Before the freeze** (the Engineering Lead's list for T-DT-08 and T-DT-09)
8. Proposals needing founder approval (retention)
9. Open questions for A0

---

## 1. What this document is, and how it was made

**Sources.** `PRODUCT.md` for who the app is for. The app's code on `agent/mobile` (routes in `mobile/src/app/`, screens in `mobile/src/features/`), read with `git show`, not edited. The phone screenshots of v0.1.4 in `docs/design/evidence/app-after-phone/` and of v0.1.3 in `docs/design/evidence/app-before/` and `app-before-phone/`. The audit (`docs/design/UX_AUDIT.md`) and the three independent reviews in `docs/reviews/ux/`.

**What is verified and what is not.** "Today" statements come from the code and the screenshots named beside them. Everything under "proposed" is a specification. No screen in this document has been built or seen running in the Checked design. The design review of each build batch (`docs/design/reviews/`) is where that gets checked.

**Words used here.**

| Word | Meaning |
|---|---|
| Tab root | The first screen of a tab: Discover, Play, Profile |
| Nested screen | A screen opened from a tab root, with a back arrow |
| Disclosure | A row that opens in place to show more (`DESIGN.md` 7.7) |
| Always visible | On the screen without opening, tapping or switching anything. It may need scrolling. |

---

## 2. The journeys the app serves

Written in section order after section 7. See the commit that follows this one.

## 3. Navigation today

Written after section 7.

## 4. Navigation proposed

Written after section 7. The decisions it reaches are already stated in section 7.

## 5. Screen by screen: what shows first

Written after section 7.

## 6. First run

Written after section 7. The build rules are in 7.3.

---

## 7. Before the freeze

**For the Engineering Lead, before starting T-DT-08.** The freeze is 2026-12-15 11:59 UTC.

### 7.1 What kind of change is in this section

Only these:

- putting existing content in a different order or a different group;
- moving existing detail behind a Disclosure, or bringing it out of one;
- removing a repeated or decorative element;
- giving a control, a row or a screen the name it already has somewhere else in the app;
- replacing a component with the one `DESIGN.md` specifies.

Not in this section, and not to be built now: a new screen, a new route, a new tab, a new stored field, a new API call, a new dependency, a new number on screen, or any change to the sign-in protocol, the session, the engine or a backend contract. Those are in 7.9 and in section 8.

Each item has an ID so that a review can point at it. Each cites the `DESIGN.md` section it applies. **Where an item here and `DESIGN.md` disagree, `DESIGN.md` wins and A0 should be told** (T-DT-08 criterion 6). I have checked each item against `DESIGN.md`; two places where `DESIGN.md` itself was unclear are corrected in it and listed in 7.2.

### 7.2 Clarifications for T-DT-07 (Discover and the evidence screen, in progress)

These are not new work for T-DT-08. They settle three things `DESIGN.md` left open in the screens T-DT-07 is rebuilding. A0 decides whether they go to the Engineering Lead as a correction.

| ID | What | Why | `DESIGN.md` |
|---|---|---|---|
| D-1 | **The three market cards become three list rows, in a group headed "Markets", below the signal feed.** Each row: coin logo 24, the pair in `bodyStrong`, the price in `figureSmall` at the right, and under the price the 24-hour change in `meta` with its sign and the `up` or `down` colour. The row opens the coin's chart screen, as the card does today. The sparkline is optional: `ink`, 1.5 dp, no fill, between the pair and the price, and dropped when the system font scale is above 1.3. | `DESIGN.md` 7.2 said the signal row replaces `market-card.tsx`. A signal row has no price, so that would have removed the only way to see prices and the only entry to the coin chart from Discover. Corrected in `DESIGN.md` 7.2 and 13.3. | 7.6, 8 |
| D-2 | **The full notice stays once at the end of the feed**, in `notice`: "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps." (`SIGNAL_NOTICE`, `signal-types.ts:13`). Each row keeps its short notice. The two lines above it today also stay, as text: "Triggers appear 5–10 min after the hourly close and are scored later from real candles." and the link "How we test" (48 dp target; it is 32 today). | This is A0's placement decision for the app (T-A5-20, TXT03), which QAS checked in T-DT-05. `DESIGN.md` 7.2 named the row's short notice and did not mention the full one. Added to 7.2. | 7.2 |
| D-3 | **Nested screen titles** in the native header: the evidence screen is titled "Evidence"; the coin chart screen is titled with the coin's name ("Bitcoin", from `assetName()`). The pair and "hourly" sit in the first line of the content, in `meta`. | Both screens show "BTC / USD" at the top today, so two different screens would have had the same title. | 7.8 |
| D-4 | Below Markets, the existing sentence stays visible in `notice`: "Prices are CoinGecko aggregated indices across venues, not prices you could trade at. Hourly bars are shown only once complete." Then the attribution (7.17). The part "Paper trading by default. Optional spot swap from your own wallet is coming soon." is removed from this footer: swap is listed once, in Roadmap. | A price that cannot be traded at is material. A swap promise on the main screen is not (audit A-20 removed the same promise from the welcome screen). | 7.17 |

### 7.3 First run (T-DT-08)

Route `/onboarding`, component `features/onboarding/onboarding-screen.tsx`. `DESIGN.md` 7.18.

Today it has two steps: a green welcome screen, then one challenge. After this batch it has one.

| ID | Change | Detail |
|---|---|---|
| F-1 | Remove the welcome step | The `welcome` branch, `LivePrices`, `QuoteLine`, the `Wordmark` glyph tile, `WELCOME_FOOTNOTE` and `onboardingStatusBar` go. The screen opens on the challenge. The status bar is dark on `paper`. |
| F-2 | Top bar | Left: the wordmark as text, "tradefolio.fi", Libre Franklin 700, 22 sp, ink (`BRAND.md` section 4). No glyph, no tile. Right: a Text button "Skip", 48 dp target (it is 44 today), which calls the existing `finish()`. |
| F-3 | One line under the bar | The existing `CHALLENGE_INTRO.body`, in `body`: "A real moment from SOL's history. The next 24 hours stay hidden until you answer." The heading "A real history challenge" is removed: the challenge's question is the screen's one heading. |
| F-4 | The challenge | `DESIGN.md` 7.14, with `allowSkip={false}` as today, so the only skip is the one in the bar (audit A-18). |
| F-5 | After the reveal | One Primary button, "Go to Discover", which calls `finish()`. No "Next challenge" on this screen: more challenges are in Play. |
| F-6 | No sign-in here | Nothing on this screen mentions a wallet. Sign-in saves paper trades and nothing else, so it is offered where a paper trade is (7.5), not here. |
| F-7 | When the challenge cannot load | An Error banner (`DESIGN.md` 7.12, section 9): "Could not load a challenge. You may be offline or the server is not running." (the existing sentence), with the Text button "Try again". Under it a Secondary button "Go to Discover", which calls `finish()`. A new user who opens the app offline must not be left on a screen whose only exit is called "Skip". |
| F-8 | Bottom space | The content is top-aligned. Do not stretch the challenge or add a filler to hide the empty space below it on a tall screen (UXR T-DT-05, P3). The 200 dp chart from Play may be used here in place of the 190 dp one. |
| F-9 | No progress dots, no permission request, no notification prompt | As today. |

**Optional, if it is a one-line change:** mark first run as done when the reveal arrives, not only when the button is pressed (`setLocal({ onboarded: true })` inside `onRevealed`). Today a user who answers and then closes the app sees first run again at the next launch. This is read from the code and was not reproduced.

**Check on the emulator:** fresh install opens on a challenge with no screen before it; Skip goes to Discover; answering then pressing the button goes to Discover; with the network off, F-7 shows and its button leaves.

### 7.4 Play and the challenge (T-DT-08)

Route `/play`, components `features/play/play-screen.tsx` and `challenge-card.tsx`. `DESIGN.md` 7.14, 7.5, 7.8, section 9.

| ID | Change | Detail |
|---|---|---|
| C-1 | Top app bar | Title "Play". The kicker "Practise without money" is removed with every other kicker (`DESIGN.md` 7.8 has a title only). |
| C-2 | The two views stay | A Segmented control (48 dp), "Challenges" and "Paper portfolio", directly under the bar. Challenges is the default. This is the one in-screen switch the app has, and it stays because both views are practice without money and a fourth tab is not allowed (section 4). |
| C-3 | The switch follows the link | Play is opened with `view=portfolio` from the order result. Today the view is read once, when the screen is first created (`useState` in `play-screen.tsx`), so if Play is already open on Challenges the link may land on Challenges. Make the view follow the parameter when it changes. Read from the code; not reproduced, because an order cannot be placed on the emulator. |
| C-4 | Challenge order | As `DESIGN.md` 7.14: meta line, question, chart, answer buttons, skip. No card around it. |
| C-5 | "Real history" | Part of the meta line as text ("SOL / USD, hourly, date hidden, real history"), not a tag. |
| C-6 | Context labels | The API's context items ("Market: SOL/USD hourly (aggregated index)") are plain `meta` lines under the chart, not pills. An item that only repeats the meta line may be left out. |
| C-7 | The rule of the question stays visible | The existing sentence, in `notice`, above the buttons: "Up means the close 24 h after the cut-off is higher than the cut-off close; down means lower. A flat result isn't scored. No stakes, no points." It defines what is being asked, so it is not behind a Disclosure. |
| C-8 | Reveal order | "You said: up." in `says`. Then the Note on `pencilTint` (mark, verdict, the result sentence). Then the cut-off date in `meta`. Then the explanation lines from the API as a plain list in `note`. Then, always visible and last in the list, the existing sentence: "One past case says little about the next one. The same picture has led both ways before." Then the attribution. Then one Primary button, "Next challenge". |
| C-9 | The reveal is on screen | When the result arrives, scroll so that "You said" and the Note are in view if they are not. The button "Next challenge" has at least 24 dp plus the bottom inset under it (audit A-19). |
| C-10 | States | Loading: skeleton blocks in the shape of the meta line, the question and the chart. Could not load: Error banner with "Try again" (today the button says "Retry"). Reveal failed: Error banner under the buttons, "Your answer was not recorded. Try again.", and the buttons stay enabled. Every challenge seen: plain text, "You have seen every challenge in the current set.", and one Secondary button "Start over" (today's action, kept). |
| C-11 | The method line | Stays under the challenge, in `notice`: "Challenges use completed CoinGecko hourly history. The part after the cut-off is withheld by the server until you answer. No points, streaks or rankings." |

Not changed: the question text, the explanation lines and the result all come from the API and are shown as they arrive.

### 7.5 Paper portfolio and the paper order (T-DT-08)

Components `features/paper/paper-screen.tsx`, `paper-order-card.tsx`, `order-result.tsx`. `DESIGN.md` 7.6, 7.10, 7.11, 7.15, section 9.

**Signed out.** Today: a green block, the sign-in card, then "How a paper trade moves" with three icon tiles.

| ID | Change | Detail |
|---|---|---|
| PP-1 | Say what it is first | In `body`, the existing sentences: "Practise with virtual money. Virtual orders fill at the next completed hourly bar, with fees and slippage modelled. No real money is ever involved." No green block, no label above it. |
| PP-2 | Then the sign-in block | `DESIGN.md` 7.15. Its sentence is the existing one: "Paper trades are saved to your wallet address, so your virtual portfolio is there next time." T-DT-08 places the block; T-DT-09 rebuilds it. |
| PP-3 | "How a paper trade works" | A Disclosure, closed, below the sign-in block. Inside: the three existing steps (Pending, Open, Closed) as plain rows with no icon tiles. The sentence about resetting moves to the signed-in view, where the reset button is. |

**Signed in.** Today: a green block with the balance, then one card per order, then a card with the reset button.

| ID | Change | Detail |
|---|---|---|
| PP-4 | Balance | "Virtual money" in `meta`. The equity in `figure` (the screen's one figure). Under it, in `note`: "+$0.00 since the $10,000 start" (the existing line). Then three values in a row, each a `meta` label over a `bodyStrong` value with tabular figures: Cash, Realised, Fees paid. On `paper`: no block, no gradient. |
| PP-5 | Freshness | The existing sentence "Equity is marked at the last usable hourly close. As of 13 Dec 07:00 UTC." in `meta` with the `clock` icon (`DESIGN.md` 7.16). |
| PP-6 | A waiting order | `PendingOrderNotice` stays directly under the balance, as a Warning banner if it needs the user to act, otherwise plain text. |
| PP-7 | Orders are rows | One row per order (`DESIGN.md` 7.6), newest first as today. First line: coin logo 24, "Long BTC" in `bodyStrong`, and at the right the status in words ("Pending", "Open", "Closed"). Second line, `note`: where it came from ("From: …") and, once filled, the result with its sign and the `up` or `down` colour, followed by "after fees". The action button ("Cancel order" or "Close at next open") is a Secondary button under the row, visible without opening anything. |
| PP-8 | Order details | Size, Stop, Target, Time limit, Filled at, Exit and Fees go behind a Disclosure "Order details" on each row. The sentence about fills and fees ("Fills at the next hourly open plus modelled slippage. Fees are charged on both sides.") stays visible under the row, outside the Disclosure. |
| PP-9 | Empty | Plain text: "No paper trades yet." and one Secondary button "Find a signal to practise on", which goes to Discover (`DESIGN.md` section 9). Then the Disclosure from PP-3. |
| PP-10 | Reset | A Destructive button "Reset portfolio" at the foot, with the existing wait label. It confirms with the system alert, and the confirming action is named "Reset portfolio". Under it, in `notice`, the existing sentence: "Paper trading is virtual: orders fill at the next hourly open plus modelled slippage, and fees are charged on both sides. Historical research, not financial advice." |
| PP-11 | States | Loading: skeleton in the shape of the balance and two rows. Error: Error banner with the plain error text and "Try again" (with the wait count, as today). |

**The paper order.** Today it is a panel far down the evidence screen, and a sticky bar scrolls to it.

| ID | Change | Detail |
|---|---|---|
| PO-1 | The order opens as a bottom sheet | The sticky bar's button opens a native bottom sheet (`DESIGN.md` 7.11) with the order panel's content. The panel is no longer in the page. The scroll-to-panel logic and the rule that hides the bar while the panel is on screen (`bar-visibility.ts`) are no longer needed; the bar's states from `paperCta` stay. |
| PO-2 | In the sheet, visible without scrolling on a 360 × 640 dp screen | Title "Paper order". Which plan ("Plan 1 of 2"). The size choices as a Segmented control or chips (the existing amounts). In `note`: the entry reference, target, stop and time limit of this plan. In `notice`: "Fills at the next hourly open plus modelled slippage. Fees are charged on both sides. Virtual money." One Primary button, "Place paper order". |
| PO-3 | Signed out | The sheet shows the sign-in block (`DESIGN.md` 7.15) in place of the size choice and the button. After signing in, the same sheet shows the order. The existing `afterSignIn` behaviour is the model. |
| PO-4 | The result is in the page | After placing, the sheet closes and the result shows in the evidence page where the bar was: a `check` in ink and the existing words ("Paper order placed. It is pending until the next hourly open. You can cancel it in Play before then."), with a Text button to the paper portfolio. Not a dialog, not a toast. A refusal or an error shows in the sheet, as an Error or Warning banner above the button, and the sheet stays open. |
| PO-5 | When the signal is over | No bar and no sheet (as today, T-A5-19). The page says "This signal is over" with the existing explanation and one Secondary button to Discover. Its label becomes "Go to Discover". Today it is "See current signals", and the reviewer found that Discover's list also holds signals that are over (UXR T-DT-05, P2). |
| PO-6 | One open position | The existing guard and its words stay ("You already have a paper order open. Close or cancel it in Play first. One paper position at a time."), as a Warning banner in the sheet. |

If a native sheet cannot be made to work with the keyboard and the tab bar in the time there is, keep the panel in the page, restyled as a section with no card, and tell A0. A working in-page panel is better than a broken sheet.

### 7.6 Profile, sign-in and settings (T-DT-09)

Route `/profile`, component `features/profile/profile-screen.tsx`. `DESIGN.md` 7.6, 7.8, 7.15.

Today, top to bottom: a kicker and title; the wallet block; a session card; "Your settings" with asset chips; a Roadmap card; "About the data" with four rows, the last of which deletes data; the version line.

After this batch: a top app bar titled "Profile", then four groups as lists on the page, with no cards.

| ID | Group | Content |
|---|---|---|
| P-1 | **Account** | One block for the three states below. It replaces the gradient "Connect a Solana wallet" block, the session card and the separate sign-in card (audit A-06). |
| P-2 | **Assets on Discover** | Three rows, SOL, BTC and ETH, each with the coin logo, the pair and a system switch. Under the group, in `note`: "Hourly CoinGecko markets; keep at least one." (the existing sentence). When only one is on, its switch is disabled. Today a press on the last one is ignored with no feedback. The chips with a "✓" character are retired: they look like Discover's filter chips and behave differently. |
| P-3 | **About** | Four rows. "How we test" (today the row says "Methodology & limitations" and opens a screen titled "How we test"; the row takes the screen's name, audit A-25). "Data attribution", second line "Market data provided by CoinGecko", `external-link` at the right. "Licences". "Roadmap", second line "Signal alerts, futures view, connect apps, in-app swap", and "Not in this build" as plain muted text at the right, not a tag. |
| P-4 | **This device** | One sentence in `note`: "Preferences, challenge history, onboarding" becomes the description of one Destructive button, "Clear local data". It is no longer the fourth row of "About", where a destructive action sat among links. The system alert keeps its text; its confirming action is named "Clear data" (today "Clear"). |
| P-5 | Footer | The version line, in `meta`, left-aligned. |
| P-6 | Development builds only | "Wallet actions" and "Network" sit in a last group headed "Development", so a debug screenshot cannot be mistaken for the release (UXR T-DT-05 noted "Network settings" in the debug captures). |

**The Account block, by state.**

| State | Shows |
|---|---|
| Guest (no wallet, no session) | In `note`, muted: "Guest. Data stays on this device." (today's kicker, as a sentence). Then the sign-in block of `DESIGN.md` 7.15. |
| Wallet connected, not signed in | The short address in system monospace on a `paperSunk` box. Then the sign-in block's heading, sentence and button. Then a Destructive button "Disconnect". |
| Signed in | The short address box. "Signed in" in `note`. A Secondary button "Sign out" and a Destructive button "Disconnect", stacked, each 48 dp, never side by side. A row "Wallet activity" with a chevron. |

- **One button label in both signed-out states: "Sign in with wallet".** Today the first step is labelled "Connect wallet" and the second "Sign in with wallet". What each press does is unchanged: it connects when no wallet is connected, and asks for the signature when one is. After the first step the address box appears, which shows that something happened. Do not chain the two steps in this batch (7.9).
- `SignOutNotices` stays directly under the Account block as a banner, in every state, as today.
- The row "Activity · Recent signatures for this address" becomes "Wallet activity", second line "Recent transactions for this address, read-only" (audit A-26). The screen's header title changes to match.

**The screens under Profile.** Each gets the native header with its title and no custom back button.

| Screen | Title | First | Behind a Disclosure |
|---|---|---|---|
| How we test | "How we test" | The existing lead sentence, then the six existing sections (from "Testing" to "Limits") as headings in `bodyStrong` with their paragraphs in `body`. No cards and no icon tiles. No new text and no new number. | Nothing. The sections are short, and "Limits" holds the full notice, which is never collapsed. |
| Licences | "Licences" | The list as rows, each a named link with `external-link` | Nothing |
| Roadmap | "Roadmap" | One sentence at the top, "Not in this build.", then the four items as rows with their existing titles and details | Nothing. No tag on each row. |
| Wallet activity | "Wallet activity" | The list as rows (`DESIGN.md` 7.6), built with the app's primitives in place of the starter template's | Nothing. Empty, loading and error states as section 9. |

### 7.7 What must stay visible

Nothing in this table may be put behind a Disclosure, a sheet, a second tap or a tooltip. A design review will check each against the screenshots.

| What | Where it shows |
|---|---|
| The verdict, as a mark and words | On every signal row; at the top of the evidence screen |
| How many past cases, and which years | In the Note's sentence on every signal row; at the head of the evidence block |
| "Historical research, not financial advice." | On every signal row |
| The full notice (`SIGNAL_NOTICE`) | Once at the end of the Discover feed; once on the evidence screen |
| "Not a probability." | Beside the outcome percentages, in the same block |
| "Not a forecast." | In the label of the past-trigger band on a chart |
| What happened this time, kept apart from what history says | In the Note's sentence ("This time the stop was hit first.") |
| That prices are indices and cannot be traded at | Discover, under Markets; the coin chart screen |
| Stale or missing data | The freshness line in the top bar turns to a warning; a Warning banner when offline |
| The rule of a challenge, and "No stakes, no points." | Above the answer buttons |
| "One past case says little about the next one." | In every reveal |
| That paper money is virtual, and that fees and slippage are modelled | Paper portfolio, signed out and signed in; the order sheet |
| "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." | In the sign-in block, every time it appears |
| That swap is off | Roadmap only. No button, link or promise anywhere else. |

What may sit behind a Disclosure: a plan's levels on the evidence screen, the market context values, the live record, rule codes, the method's detail, the chart key, how a paper trade works, and an order's details.

### 7.8 Names of links between screens

A link is named for where it goes, and the same destination has the same name everywhere.

| Goes to | Label | Where it appears | Today |
|---|---|---|---|
| Discover | "Go to Discover" | First run after the reveal; first run when loading fails; the evidence screen of a signal that is over | "Go to Discover"; "See current signals" |
| Discover, from an empty paper portfolio | "Find a signal to practise on" | Paper portfolio, empty | "Browse signals" |
| Play, Challenges | "Practise on history" | Discover's empty feed; the evidence screen | The same, kept |
| Play, Paper portfolio | "See your paper portfolio" | The order result | "See it in Play" |
| The coin chart | "BTC chart" (the ticker, then "chart") | The evidence screen | The same, kept |
| How we test | "How we test" | Profile; the link at the end of the Discover feed | Profile says "Methodology & limitations"; the feed's link already says "How we test" |

"Go to Discover" on a signal that is over, and "See your paper portfolio", are changes of wording. They change no claim and no number. They are listed for A0 in section 9.

### 7.9 Not before the freeze

Each of these needs a new feature, a backend change, or a decision that is not mine or the Engineering Lead's.

| What | Why not now |
|---|---|
| A paper portfolio that works without signing in (audit A-04) | Portfolios are stored by wallet address on the server. A guest portfolio needs a new store or a new contract. Proposal O-1 in section 8. |
| Connecting and signing in with one press | It changes the order of calls around the sign-in protocol. It needs QAS, and T-DT-09 must show the auth files unchanged. |
| Rewording the challenge explanations ("72 bars before the cutoff", audit A-19) | The text comes from the backend. |
| Renaming the Play tab | See section 9. The website and the submission material use the name. |
| A fourth tab, or the paper portfolio as its own tab | A0's decision is exactly three tabs (`(tabs)/_layout.tsx`, V4 section 9, decision 7). T-DT-07 rules out new destinations. |
| Notifications, reminders, streaks, progress of any kind | Section 8. Nothing there is to be built. |
| Haptics | `expo-haptics` is not installed (`DESIGN.md` section 10). |
| Dark theme | Not designed (`DESIGN.md` section 11). |

### 7.10 What the design review will look for

For each batch I review the screenshots in `docs/design/evidence/app-checked/` against `DESIGN.md` and this section. To make that possible, the set should include, where the emulator can reach them:

- first run: first frame after a fresh install; the challenge answered; the load failure (network off);
- Play: a challenge before the answer; each of the four results if they can be reached, at least one right and one wrong; every challenge seen; load failure;
- Paper portfolio, signed out; the "How a paper trade works" Disclosure open;
- the order sheet, signed out, and the evidence screen of a signal that is over;
- Profile as a guest, top and bottom; each screen under Profile;
- one screen at the largest system font size, and one at 360 dp width if an emulator profile allows.

The signed-in and wallet-connected states cannot be reached on the emulator. A0 captures them on the physical phone with the founder (T-DT-09, out of scope).

---

## 8. Proposals needing founder approval (retention)

Written after the brand assets. **Nothing in section 8 is to be built.**

## 9. Open questions for A0

Written last.
