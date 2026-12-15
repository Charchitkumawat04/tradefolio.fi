# tradefolio.fi: mobile information architecture, first run and retention

- Task: T-DT-10. Owner: DL (Design Lead).
- Written 2026-12-13 UTC, for the Android app as it is on `agent/mobile` at `cd88fdb` (v0.1.4 plus `main`).
- Companion to `DESIGN.md`. `DESIGN.md` says how each component looks. This document says where things live, what shows first, and how a new user gets to something useful.

## State after T-DT-12: read this first

This document was written for the Checked design. On 2026-12-13 the founder asked for simpler screens (T-DT-12) and then for the earlier green look "while keeping the wording and UX intact". What that means here:

- **Unchanged:** the journeys (section 2), the navigation (sections 3 and 4), first run opening on a challenge (section 6), the names of links (7.8), what waits until after the freeze (7.9), and the retention proposals (section 8), which still need the founder's approval.
- **Brought to the simple revision in this file:** sections 5.1, 5.2, 5.4 and 7.7.
- **Changed in section 7; the table below says how.** The rows of 7.2 to 7.6 keep their first wording as a record. **Where a row and `docs/design/SIMPLE_CHANGES.md` differ, `SIMPLE_CHANGES.md` is right.**
- **Looks** (colours, typefaces, shapes) are in `DESIGN.md`, in green. Where a row below names a style of the Checked design (`says`, the Note's mark, the margin), read the simple equivalent in `DESIGN.md` section 7.

| Item | What the simple revision does | `SIMPLE_CHANGES.md` |
|---|---|---|
| D-1 | Holds. The market row has the coin logo at 32 dp, the coin's name with the ticker under it, and a chevron. No sparkline. | 2.1 |
| D-2 | Holds: the full notice, the line about when triggers appear and the link "How we test" all stay at the end of the feed. | 2.1 |
| D-3 | Holds. | 2.2 |
| D-4 | Holds, with a shorter sentence: "Prices are a CoinGecko index, not a price you can trade at." | 2.1 |
| F-1 to F-9 | Hold. The wordmark in F-2 is the green logo (changed below). | 3.5 |
| C-5 | The top line is the coin logo, the ticker and "Real history, date hidden". | 3.1 |
| C-6, C-7, C-11 | The context line, the rule of the question and the method sentence move behind "How it is scored". "No stakes, no points." stays on the screen. **Waits for A0's word (7.7).** | 3.1 |
| C-8 | Changed below: one panel, no "You said" line, the explanation one tap away. | 3.2 |
| PP-1 to PP-3 | A lead line, one sentence, the sign-in button with its sentence, then two rows that open: "How a paper trade fills" and "Fees and slippage". **The fees sentence leaving the first view waits for A0's word (7.7).** | 3.3 |
| PP-4 to PP-11 | Hold, with "Virtual equity" above the figure, the three values as rows, and "Reset portfolio" as a row. | 3.3 |
| PO-1 to PO-6 | Hold. The button under "This signal is over" is dropped. | 2.2, 3.4 |
| P-1 | Holds. For a guest the button is Secondary (grey), and "Guest. Data stays on this device." is dropped. | 4 |
| P-2 | The rows show the coin's name. The sentence "Hourly CoinGecko markets; keep at least one." is dropped; the last switch left on is still disabled. | 4 |
| P-3 | Four rows with no second line: "How we test", "Roadmap" ("Not in this build" at the right), "Data provided by CoinGecko", "Licences". | 4 |
| P-4 | One row, "Clear data", which confirms with the system alert. | 4 |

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

**What is verified and what is not.** "Today" statements come from the code and the screenshots named beside them. Everything under "proposed" is a specification. No screen in this document has been built or seen running in the new design. The design review of each build batch (`docs/design/reviews/`) is where that gets checked.

**Words used here.**

| Word | Meaning |
|---|---|
| Tab root | The first screen of a tab: Discover, Play, Profile |
| Nested screen | A screen opened from a tab root, with a back arrow |
| Disclosure | A row that opens in place to show more (`DESIGN.md` 7.7) |
| Always visible | On the screen without opening, tapping or switching anything. It may need scrolling. |

---

## 2. The journeys the app serves

`PRODUCT.md` names one kind of user: a curious retail crypto user on Android, in short sessions, who sees trading "signals" everywhere and wants to check on real price history whether a rule has any edge after costs, without risking money. Success is that they "leave better calibrated about signals, not trading more".

From that, and from what the app can do today, there are seven journeys. Taps are counted from the code, from the moment the app is open on its first screen. Nothing was timed.

| # | Journey | The user's question | Where it runs | Taps today | Taps proposed |
|---|---|---|---|---|---|
| J0 | First run | "What is this, and is it worth a minute?" | First run, then Discover | 2 to a result: "Try a real history challenge", then an answer. Two screens. | 1: an answer. One screen. |
| J1 | Check a signal | "A rule just triggered. Does it have an edge after costs?" | Discover, then the evidence screen | 0 for the verdict (it is on the card); 1 for the evidence | The same. The verdict moves to the top of the row and is said once. |
| J2 | Test my own read | "Could I have called it?" | Play, Challenges | 2: the Play tab, then an answer | The same |
| J3 | Practise a plan without money | "What would have happened if I had followed this?" | Evidence screen, then the paper order, then Play, Paper portfolio | At least 3 when signed in: the row, the bar, "Place"; plus 2 presses and 2 visits to the wallet app the first time | The same count. The order opens in a sheet over the evidence, so the chart stays in view. |
| J4 | Look at a coin | "What is the price doing, and where are the rule's levels?" | Discover, Markets, then the coin chart | 1, after scrolling past the feed | The same. Three rows in place of three cards, so less scrolling. |
| J5 | Trust the method | "Who says so, and how was it tested?" | "How we test", from the end of the feed or from Profile | 1 from the feed's end; 2 from anywhere else | The same. The Profile row takes the screen's name. |
| J6 | Keep my paper trades and manage the app | "Is this saved? How do I sign out or start again?" | Profile; the sign-in block where a paper trade needs it | 1 to Profile, where the account is spread over up to three blocks | 1. One account block. |

What the journeys say about the structure:

- **J1 is the product.** It needs no navigation at all: the answer is on the first screen a returning user sees. That is why Discover is the first tab and why the verdict is the first thing in a row.
- **J2 and J3 are practice.** They share one tab because both answer "what if", neither involves money, and neither should be the first thing a returning user sees.
- **J3 is the only journey that needs an account.** So sign-in belongs to J3 and to Profile, and to nothing else.
- **J4 and J5 are support.** They must be reachable in one tap from where the question arises, and they do not need a tab.

---

## 3. Navigation today

From `mobile/src/app/`. "Release" means a release build; development-only routes redirect to Profile in release (`features/profile/dev-only.tsx`).

```
/                      redirects to /onboarding (first run) or /discover
/onboarding            welcome  ->  one challenge  ->  /discover

(tabs)                 bottom navigation: Discover, Play, Profile
  Discover   /discover                 signal feed, then three market cards
               /discover/signal/[id]   signal detail (evidence, chart, paper order panel)
               /discover/market/[id]   coin chart
               /discover/swap          swap; switched off, and not linked while it is off
  Play       /play                     switch: Challenges | Paper portfolio   (?view=portfolio)
  Profile    /profile                  wallet, session, asset chips, Roadmap, About rows
               /profile/methodology    "How we test"
               /profile/licences
               /profile/roadmap
               /profile/activity       wallet activity, read-only (needs a connected wallet)
               /profile/futures        behind a flag that is off; redirects to Roadmap
               /profile/wallet-actions development only
               /profile/cluster        development only
```

What works in this structure, and is kept:

- Three tabs, one per kind of activity: look, practise, manage.
- Every screen is at most two levels deep.
- Nothing asks for an account until a paper trade does.
- Features that do not work are not linked; one Roadmap screen lists them.

What does not work, with its source:

| Problem | Source |
|---|---|
| First run opens on a welcome screen before anything real | Audit A-20; the brief asks for no unnecessary welcome slides |
| Nested screens have no top bar. A floating back button and a title inside the scrolling content, so a long screen loses its name. | Audit A-23 |
| The evidence screen's heading is the rule's whole sentence, which is also the claim; the screen has no short name | `signal-screen.tsx:203` |
| A kicker above each tab title carries unrelated things: a greeting, a slogan, the account state | Audit A-32; `PageHeader` |
| Profile mixes account, settings, links and a destructive action in look-alike cards | Audit A-25 |
| The row "Methodology & limitations" opens a screen called "How we test" | Audit A-25 |
| Three entry points to signing in, with two labels for neighbouring steps | Audit A-04, A-06, A-28 |
| The paper order is a panel far down a long screen; a sticky bar scrolls to it | `signal-screen.tsx:141-175` |
| Links to the same place have different names: "Browse signals", "See current signals", "Go to Discover" | Section 7.8 |
| The coin chart screen is not named in T-DT-07, T-DT-08 or T-DT-09 | Section 9 |

---

## 4. Navigation proposed

The structure stays. The frame around it changes.

```
/                      redirects to /onboarding (first run) or /discover
/onboarding            one challenge  ->  /discover                    (no welcome)

(tabs)                 bottom navigation: Discover, Play, Profile       (unchanged)
  Discover   /discover                 top bar "Discover" + freshness
                                       lead note, coin filter, signal rows, full notice,
                                       then Markets: three rows
               /discover/signal/[id]   header "Evidence"; the paper order opens as a sheet
               /discover/market/[id]   header: the coin's name
  Play       /play                     top bar "Play"; switch: Challenges | Paper portfolio
  Profile    /profile                  top bar "Profile"; Account, Assets on Discover, About, This device
               /profile/methodology    header "How we test"
               /profile/licences       header "Licences"
               /profile/roadmap        header "Roadmap"
               /profile/activity       header "Wallet activity"
```

| Decision | Change or keep | Reason |
|---|---|---|
| Three tabs: Discover, Play, Profile | **Keep** | They match the three kinds of journey (section 2). It is A0's decision (V4 section 9, decision 7), and T-DT-07 rules out new destinations. A fourth tab for the paper portfolio would give an account-only feature the same weight as the product's main screen. |
| Discover is the first tab and the start screen | **Keep** | J1 needs zero taps this way. |
| The name "Play" | **Keep for now** | See section 9. "Practise" would be more exact, but the website and the submission material use "Play". |
| Challenges and Paper portfolio share a tab, with a switch | **Keep** | Both are practice without money. The switch is the app's only in-screen tab set (`DESIGN.md` 7.5). |
| First run | **Change:** the welcome screen is removed | Section 6 |
| Tab roots get a top app bar with a title and nothing else above it | **Change** | `DESIGN.md` 7.8. The greeting goes (A-32). Discover's freshness moves into the bar. |
| Nested screens get the native header with a title and the system back arrow | **Change** | `DESIGN.md` 7.8, audit A-23. The title stays while the content scrolls. |
| The evidence screen is titled "Evidence"; the coin chart keeps the coin's name | **Change** and **keep** | 7.2, D-3 |
| The paper order opens as a bottom sheet from the evidence screen | **Change** | `DESIGN.md` 7.11. The user decides with the chart and the verdict still in view, and the page loses its longest section. |
| The three market cards become three rows under "Markets" | **Change** | 7.2, D-1. Same content, same place, a third of the height. |
| Profile is grouped: Account, Assets on Discover, About, This device | **Change** | Section 7.6. One account block; the destructive action is on its own. |
| One sign-in block, in the paper portfolio, in the order sheet and in Profile | **Change** | `DESIGN.md` 7.15. Nowhere else. |
| Swap, futures, alerts and app connections stay unlinked, listed once in Roadmap | **Keep** | ADR 0004; `features/profile/roadmap.ts` |
| The tab bar stays visible on nested screens | **Keep** | A user two levels deep can still change activity in one tap. The paper bar sits above it. |
| Back | **Keep the behaviour, change the control** | The system back gesture and the header arrow. When a screen was opened from outside the app and there is nothing to go back to, back leads to the tab's root, as `BackButton` does today (`market-screen.tsx:46`). This needs checking on the emulator after the change. |
| Links between screens are named for where they go | **Change** | Section 7.8 |

Not proposed: a home screen, a search, a drawer, a floating action button, a fourth tab, badges on tabs. None of the seven journeys needs one.

---

## 5. Screen by screen: what shows first

"First view" means a 360 × 640 dp screen before any scrolling. The build rules for Play, the paper portfolio, Profile and first run are in section 7; this section adds the screens T-DT-07 covers and gives one summary for all.

### 5.1 Discover

Brought to the simple revision (T-DT-12). Build detail: `docs/design/SIMPLE_CHANGES.md` 2.1.

| | |
|---|---|
| First view | The bar: "Discover" and the freshness line. The coin filter: "All", "SOL", "BTC", "ETH". Then the signal rows, each four lines: coin and time, what the rule saw, the grade, the short notice. At 390 dp wide three whole rows fit. |
| By scrolling | More rows. Then "Markets": three rows. Then the summary sentence and the line about when triggers appear (see below). Then the full notice, once. Then the sentence about index prices and the link "How we test". |
| Behind a tap | The evidence (the row is the button). |
| Not on this screen | The count of past cases and the years, what happened this time, "Long", R figures, the three outcome percentages, plan counts, rule codes, a greeting. All but the greeting are on the evidence screen. |
| Empty | "No setups right now. We only show one when a tested condition appears." and "Practise on history". Markets still shows. |

- Word budget for the first view: 90. The mock has 87.
- The summary sentence that leads the feed in the build ("0 of 24 listed rule–coin pairs are evidence-qualified. Triggers are shown for transparency.") and the line about when triggers appear are not in the simple mock, and nobody decided to remove them. They move to the end of the feed, above the full notice, unchanged. Whether either goes is A0's decision (`docs/design/SIMPLE_CHANGES.md` 2.1).

### 5.2 Evidence (a signal's detail)

Brought to the simple revision (T-DT-12). Build detail: `docs/design/SIMPLE_CHANGES.md` 2.2. One main action: the paper order. Everything else is reading.

| Order | Content | Shown |
|---|---|---|
| Header | "Evidence", back arrow | Always |
| 1 | Coin logo, ticker, and when it triggered, in UTC | First view |
| 2 | What the rule saw, in `claimLarge` | First view |
| 3 | The grade line. Under it: "Checked on 2,781 past cases, 2020–2025." (the count and period of the selected plan). Then the short notice. | First view |
| 4 | The plan switch, when there are two plans | First view |
| 5 | The chart, and under it the band sentence ending "Not a forecast." | First view or just below |
| 6 | Rows: target, entry, stop, time limit, each with its value; and "What happened" once the signal is over | By scrolling |
| 7 | Whole and always visible: "Levels are relative to the reference entry, the next hourly open. Your own fill will differ, and acting before that open is not what was tested." | By scrolling |
| 8 | "More": four rows that open in place: "How this plan did before", "Market context", "Live record", "Chart key" | One tap each |
| 9 | The full notice; the chart attribution | By scrolling, never collapsed |
| Bar | One Primary button for the paper order, above the tab bar. It opens the sheet (7.5). No bar when the signal is over. | Always, while the signal is live |

- The grade is said once, at the top (audit A-09). The disclosures do not repeat it.
- One name for the rule: the plain sentence. Rule codes are not shown.
- "How this plan did before" holds the three outcome shares with their count, their period and "Not a probability.", and "Long only · 1×" and "Fees and slippage modelled" as plain text. **The outcome shares are behind one tap in this revision.** No percentage is shown outside that block, so none is shown without its sample.
- Word budget for the first view: 60, outside the chart. The mock has 60.

### 5.3 Coin chart

Not assigned to a build batch (section 9). The order it should have when it is rebuilt:

| Order | Content | Shown |
|---|---|---|
| Header | The coin's name, back arrow | Always |
| 1 | Coin logo, pair, "hourly". The price in `figure`. The 24-hour change with its sign. The freshness line; a Warning banner when the data is stale (today a "Stale" tag). | First view |
| 2 | The chart, 280 dp, and the range switch | First view |
| 3 | The rule-level filter chips ("None" and one per rule level): these are controls, so they stay chips | By scrolling |
| 4 | The figures for the range shown (open, close, high, low, change, range) | Behind a Disclosure, "Figures for this range" |
| 5 | "Data and freshness": last completed bar, stored history, missing bars | Behind a Disclosure with today's heading |
| 6 | That the price is an aggregated index and cannot be traded at (today the last fact in "Data and freshness": "Price kind: Aggregated index, not executable"); the attribution | By scrolling, never collapsed |

### 5.4 The other screens, in one table

Brought to the simple revision (T-DT-12). Build detail: `docs/design/SIMPLE_CHANGES.md` sections 3 and 4.

| Screen | First view | One tap away | Budget, words | Rules |
|---|---|---|---|---|
| First run | Wordmark, Skip, one line, the question, the chart, two equal answers, "No stakes, no points." | "How it is scored" | 45 | 7.3 |
| Play, Challenges | The switch, coin and "Real history, date hidden", the question, the chart, two equal answers, "Skip this one", "No stakes, no points." | "How it is scored": the rule of the question, the context line, the method sentence | 40 | 7.4 |
| Reveal | The cut-off date, the whole chart, one mint panel: the result, the result sentence, "One past case says little about the next one.", "Next challenge" | "More about this case": the explanation lines, the attribution | 50 | 7.4 |
| Paper portfolio, signed out | "Practise with virtual money", one sentence, the sign-in button with its sentence about funds and the seed phrase | "How a paper trade fills", "Fees and slippage" | 60 | 7.5 |
| Paper portfolio, signed in | "Virtual equity", the figure, "Virtual money. No deposits, payouts or prizes.", three values, the first order or the empty text | "Order details" on each order; "How a paper trade fills"; "Reset portfolio" | 50 | 7.5 |
| Paper order sheet | The plan, the size, the levels, the fill and fees paragraph, the button | Nothing | 70 | 7.5 |
| Profile | The sign-in button with its sentence, Assets on Discover, About, This device | Nothing | 55 | 7.6 |
| How we test, Licences, Roadmap, Wallet activity | The title and the start of the content | Nothing | none set | 7.6 |

Section 7.7 lists what must stay visible on each of them.

---

## 6. First run

**The brief asks for** the shortest time to meaningful value: a user opens the app, experiences a real historical challenge, receives useful feedback, and is then offered optional wallet sign-in to save progress, with no unnecessary welcome slides.

**Today:** a green welcome screen with a headline, live prices and a button; then one challenge; then Discover. Two taps and two screens to a result.

**Proposed:** the app opens on the challenge.

| Step | What the user sees | What the user does |
|---|---|---|
| 1 | "tradefolio.fi" and "Skip" at the top. One line: "A real moment from SOL's history. The next 24 hours stay hidden until you answer." The question from the server, the chart up to the cut-off with the hidden part marked, the rule of the question, and two equal buttons, "Up" and "Down". | Reads a chart and answers. One tap. |
| 2 | The rest of the chart is drawn. One mint panel, the same for every result, with the result as its title: "Your read matched what happened", "The market went the other way", or "Flat: not scored"; then what the price did, with the number and the hours; then "One past case says little about the next one." The server's explanation lines are one tap away, behind "More about this case". | Reads. |
| 3 | One button: "Go to Discover". | One tap. First run is over and does not come back. |

**Why this is the meaningful value.** In one tap the user has done the thing the product is about: made a claim about a market and had it checked against what really happened. The reveal is the product's own voice (a result and a plain sentence), so the first screen also teaches how to read every screen after it. The last line of the reveal says the most important thing the app has to say: one case proves little. Discover then shows what many cases say.

**Why sign-in is not offered here.** The brief suggests offering it after the feedback, "to save progress". In this app there is no progress to save at that point: challenge history is kept on the device, and signing in saves paper trades and nothing else. An offer here would ask for a wallet signature in exchange for nothing, on the first screen, from a user who has known the app for thirty seconds. The brief's own rules settle it: explain the value before asking, and do not require sign-in before a feature that can work without it. So sign-in is offered the first time it has a use: when the user opens the paper portfolio or presses the paper-order bar (7.5). If proposal R-2 or R-3 in section 8 were approved, there would be progress worth saving, and the offer after a challenge would then make sense, after the third or fourth challenge and not the first.

**What is deliberately absent:** a welcome slide, a carousel, progress dots, a choice of coins (all three are on; the choice is in Profile), a permission request, a notification prompt, an account, a tutorial overlay, a celebration.

**Skip** goes straight to Discover and ends first run. A user who skips loses nothing: challenges are in Play.

**If the first challenge cannot load** (a new user offline), the screen says so and offers "Try again" and "Go to Discover" (7.3, F-7).

**Limits of this section.** It is a specification. The count of taps is from the code. How long the first screen takes to read and answer was not measured, and no user has been watched doing it. The first challenge's question and explanation come from the server and are not reworded here; the audit found some of that wording technical (A-19).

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
| D-3 | **Nested screen titles** in the native header: the evidence screen is titled "Evidence"; the coin chart screen keeps the coin's name ("Bitcoin", from `assetName()`), which is its heading today. The pair and "hourly" sit in the first line of the content, in `meta`. | The evidence screen's heading today is the rule's plain name. That sentence becomes the claim in the content (`DESIGN.md` 7.2), so the header needs a short title of its own, and "BTC / USD" would not tell it apart from the coin chart. | 7.8 |
| D-4 | Below Markets, the existing sentence stays visible in `notice`: "Prices are CoinGecko aggregated indices across venues, not prices you could trade at. Hourly bars are shown only once complete." Then the attribution (7.17). The part "Paper trading by default. Optional spot swap from your own wallet is coming soon." is removed from this footer: swap is listed once, in Roadmap. | A price that cannot be traded at is material. A swap promise on the main screen is not (audit A-20 removed the same promise from the welcome screen). | 7.17 |

### 7.3 First run (T-DT-08)

Route `/onboarding`, component `features/onboarding/onboarding-screen.tsx`. `DESIGN.md` 7.18.

Today it has two steps: a green welcome screen, then one challenge. After this batch it has one.

| ID | Change | Detail |
|---|---|---|
| F-1 | Remove the welcome step | The `welcome` branch, `LivePrices`, `QuoteLine`, the "↗" character and the gradient of the `Wordmark` tile, `WELCOME_FOOTNOTE` and `onboardingStatusBar` go. The screen opens on the challenge. The status bar is dark on `paper`. |
| F-2 | Top bar | Left: the wordmark (`BRAND.md` section 4): the flat green tile with the white rising line, then "tradefolio" in ink and ".fi" in green, Instrument Sans 600, 22 sp. Right: a Text button "Skip", 48 dp target (it is 44 today), which calls the existing `finish()`. |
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
| C-8 | Reveal order | The top line becomes the cut-off date ("Cut-off 23 Nov 2026, 20:00 UTC"). The chart with the hidden part shown. Then one panel on `brandTint`, the same for every result: the result as its title, the result sentence, then, always visible, "One past case says little about the next one.", then the Primary button "Next challenge" inside the panel. Then the text button "More about this case", which opens the explanation lines from the API, "The same picture has led both ways before." and the attribution. There is no separate "You said" line: the result sentence already says what the user chose. |
| C-9 | The reveal is on screen | When the result arrives, scroll so that the panel is in view if it is not. The button "Next challenge" has at least 24 dp plus the bottom inset under it (audit A-19). |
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
| PO-2 | In the sheet, visible without scrolling on a 360 × 640 dp screen | Title: the panel's existing heading, "Paper trade this plan". Which plan, when there are two ("Plan 1"). The size choices as chips, with the existing amounts (they are controls, so they stay chips). In `note`: this plan's target, stop and time limit, as the evidence screen already shows them. In `notice`, the panel's existing paragraph, unchanged: "Virtual money only. The order stays pending until the next hourly bar opens, then fills at that open plus modelled slippage, with fees on both sides. Stop and target are this plan's percentages applied to the latest close at the moment you tap. 1×, long." One Primary button with the existing label, "Place paper order · $1,000" (the chosen size), and its existing waiting labels. |
| PO-3 | Signed out | The sheet shows the sign-in block (`DESIGN.md` 7.15) in place of the size choice and the button, with the panel's existing sentence: "To place a paper trade from this plan, sign in so it is saved to your wallet address." After signing in, the same sheet shows the order. The existing `afterSignIn` behaviour is the model. |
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

Nothing in the first table may be put behind a Disclosure, a sheet, a second tap or a tooltip. A design review will check each against the screenshots.

| What | Where it shows |
|---|---|
| The grade, as an icon and words | On every signal row; at the top of the evidence screen |
| "Historical research, not financial advice." | On every signal row |
| The full notice (`SIGNAL_NOTICE`) | Once at the end of the Discover feed; once on the evidence screen |
| How many past cases, and which years | Under the grade on the evidence screen. **Moved off the row; see below.** |
| "Not a probability." | Beside the outcome percentages, in the same block, wherever they are shown |
| "Not a forecast." | In the sentence about the past-trigger band, under the chart |
| That levels are relative to the reference entry and a real fill will differ | On the evidence screen, whole |
| That prices are indices and cannot be traded at | Discover, under Markets; the coin chart screen |
| Stale or missing data | The freshness line in the top bar turns to a warning; a Warning banner when offline |
| "No stakes, no points." | Under the answer buttons of every challenge |
| "One past case says little about the next one." | In every reveal, inside the panel |
| That paper money is virtual | Paper portfolio, signed out and signed in; the order sheet |
| That fees and slippage are modelled | The order sheet, before the button; beside any order that shows a result |
| "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." | Under the sign-in button, every time it appears |
| That swap is off | Roadmap only. No button, link or promise anywhere else. |

**Four things the first version of this section kept always visible are one tap away in the simple revision.** The founder has seen the mocks that show this. A0 and QAS have not yet accepted or refused each one; if one is refused it goes back, and the word count of its screen rises by the amount shown.

| Was always visible | Now | Words if it returns | Why it moved |
|---|---|---|---|
| The number of past cases and the years, on every Discover row | On the evidence screen, directly under the grade | 5 a row | The grade is the conclusion drawn from that count. No percentage is on the row, so no figure is left without its sample. |
| What happened this time, on every Discover row | On the evidence screen, as the row "What happened" | 6 a row | One case's result beside the grade invites reading the result as the grade. |
| The rule of a challenge ("Up means the close 24 h after the cut-off is higher …"), above the answer buttons | Behind "How it is scored", beside "No stakes, no points." | 27 | The question already says "24 hours after this point". The rule settles edge cases, such as a flat result. |
| "Fees and slippage are modelled", on the paper portfolio when signed out or empty | Behind the rows "How a paper trade fills" and "Fees and slippage" | 14 | With no order on the screen there is no result for a cost to change. |

What may sit behind a Disclosure: the outcome shares of a plan (with their sample and "Not a probability."), the market context values, the live record, the method's detail, the chart key, how a paper trade works, an order's details, and the explanation lines of a challenge.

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

For each batch I review the build's screenshots (the folder the build task names; `docs/design/evidence/app-checked/` was the name for the Checked design) against `DESIGN.md`, `docs/design/SIMPLE_CHANGES.md` and this section. To make that possible, the set should include, where the emulator can reach them:

- first run: first frame after a fresh install; the challenge answered; the load failure (network off);
- Play: a challenge before the answer; each of the four results if they can be reached, at least one right and one wrong; every challenge seen; load failure;
- Paper portfolio, signed out; the "How a paper trade works" Disclosure open;
- the order sheet, signed out, and the evidence screen of a signal that is over;
- Profile as a guest, top and bottom; each screen under Profile;
- one screen at the largest system font size, and one at 360 dp width if an emulator profile allows.

The signed-in and wallet-connected states cannot be reached on the emulator. A0 captures them on the physical phone with the founder (T-DT-09, out of scope).

---

## 8. Proposals needing founder approval (retention)

**Nothing in section 8 is to be built.** Each proposal needs the founder's approval and then its own task packet. The brief says: do not expand the product's scope with major retention features without documenting why they are needed and getting approval. This section is that documentation.

### 8.1 What "coming back" should mean here

`PRODUCT.md` defines success as users who "leave better calibrated about signals, not trading more". So the goal is not more sessions. It is that a user who does come back understands more than last time. A feature that raises daily use and leaves understanding where it was is a failure by the product's own measure.

**What the app has today:** challenges with a reveal; a paper portfolio saved to a wallet address; the IDs of the last 200 challenges seen, kept on the device so they are not repeated (`local-store.ts`); no points, streaks or rankings, and the app says so on the Play screen; no notifications.

**What is borrowed from Duolingo, as the brief asks, and what is not.**

| Borrowed | How it appears here |
|---|---|
| Progression: a short path with a visible end | A finite list of ideas, each done once (R-4) |
| Meaningful feedback, at once, on the user's own answer | The reveal, which already exists; extended to many answers (R-2) and to paper trades (R-5) |
| A recognisable personality | The checker's voice: a grade and a plain sentence. No mascot. |

Not borrowed: streaks, daily goals, points, levels, leagues, lives, reminders, celebration.

### 8.2 The tests every proposal must pass

The brief forbids rewarding trading frequency, leverage, losses, impulsive predictions or excessive engagement. These eight tests make that checkable.

| # | Test | A proposal fails if |
|---|---|---|
| G-1 | Nothing counts how often | it counts days, sessions, challenges per day or trades as an achievement, or takes anything away for staying away |
| G-2 | Nothing rewards size or leverage | a larger paper order, or more of them, looks better anywhere. Paper stays at 1×. |
| G-3 | Right and wrong look the same | a win gets a colour, a sound, an animation or a badge that a loss does not; virtual profit is celebrated |
| G-4 | Nothing rewards speed | there is a timer, a countdown, or any gain from answering faster. Skipping is always neutral. |
| G-5 | Everything ends | a set has no visible end, or the app prompts the user to return. No notification is on by default. |
| G-6 | Numbers are honest | a percentage appears without its count and period, or is called a "win rate", or a small sample is not called small |
| G-7 | Nobody is ranked | users are compared with each other, or anything about a user leaves the device without sign-in and a stated reason |
| G-8 | It sounds like the product | feedback is not a Note in the checker's voice |

### 8.3 The proposals

| ID | Proposal | Brief's theme | Size | Needs the backend |
|---|---|---|---|---|
| R-1 | What this order can lose, in money, before it is placed | Risk management education | Small | No |
| R-2 | A record of your reads | Decision-making feedback | Medium | No, in its device-only form |
| R-3 | Look again: the cases you missed | Personalised review | Medium to large | Probably |
| R-4 | Six ideas behind the test | Market concept mastery; knowledge progression | Large in writing, small in code | No, in its first form |
| R-5 | A reveal when a paper trade closes | Decision-making feedback | Small to medium | Not checked |
| R-6 | A finite weekly set of challenges | Historical learning challenges | Large | Yes |
| O-1 | A paper trade without signing in | Onboarding, not retention (audit A-04) | Large | Yes |

"Size" is a designer's estimate of effort, not a schedule. The Engineering Lead has not reviewed it.

#### R-1. What this order can lose, in money

- **What.** In the paper order sheet, under the size choice, one sentence that turns the plan's stop from a percentage into money at the chosen size: for example, at a size of $1,000 with a stop 1.5% away, "If the stop is hit first, this order loses about $15 of virtual money, before fees and slippage." The figures in this example are for illustration of the arithmetic only; the app would compute them from the plan and the size.
- **Why it is needed.** Turning a stop into an amount at a given size is the first skill of risk management, and it is the one thing a paper order can teach that a challenge cannot. Today the user picks a size with nothing to say what it means.
- **Cost.** One sentence in one sheet. No new screen, storage or API. It is a new number on screen, made from two the app already has, so QAS must check the arithmetic and the rounding against the engine's own fill, and the wording must stay "about" and "before fees and slippage" because the engine's result will differ slightly.
- **How it stays safe.** It shows a loss before an action, which slows an impulsive one (G-4). It shows no gain beside it, so it cannot become a reason to size up (G-2). It rewards nothing.

#### R-2. A record of your reads

- **What.** In Play, once a user has answered at least 20 challenges, a Note: "You have answered 24 challenges. Your read matched what happened in 13. Guessing would match about half." (Again, illustrative figures.) It updates in steps of 10. Flat and skipped challenges are not counted, and it says so. A Disclosure shows the same split for "you said up" and "you said down".
- **Why it is needed.** The app tells the user after every challenge that one case says little. This is the many-cases view of the user's own judgement: the product applying its method to the person holding it. It is the most direct route to "better calibrated".
- **Cost.** One block in Play. It needs the answer and the result of each challenge to be kept, which the app does not do today (it keeps IDs only): a new stored field on the device. A version saved to a wallet address would need a backend change. QAS checks the counts.
- **How it stays safe.** Always a count, never a bare percentage, never the words "win rate" (G-6). Nothing before 20 answers, because a small sample misleads, and nothing between steps, so there is no number to refresh after each answer (G-1, G-5). No colour, no arrow, no best score, no chart over time (G-3). The comparison is with guessing, which works against overconfidence.
- **Its risk.** Any count can become a score to chase. If testing shows users answering quickly to move it, it should be removed, not tuned.
- **A consequence for sign-in.** If this record were saved to a wallet address, there would be progress worth saving after challenges, and the brief's "optional sign-in after feedback" would have a real offer to make (section 6).

#### R-3. Look again: the cases you missed

- **What.** A list in Play of the last challenges where the user's read did not match, or that were skipped. Opening one shows its revealed chart and explanation again. It is for reading; a case cannot be answered a second time for a different result.
- **Why it is needed.** A reveal disappears at "Next challenge". Going back over the misses is where a mistaken habit gets noticed.
- **Cost.** One list and the existing reveal. The API has two challenge endpoints, the next one and the reveal (`contracts/openapi.yaml`), and none that returns an old challenge. So either the app keeps the revealed data on the device (storage for the candles of, say, 20 cases), or the contract gains a read endpoint, which is A0's to decide.
- **How it stays safe.** Capped at 20 and it says so (G-5). No badge on the tab, no "clear your list" (G-1). A miss is shown as calmly as a match (G-3).

#### R-4. Six ideas behind the test

- **What.** Six short pages, each on one idea the app already depends on, each linked from the place the idea appears and gathered in one list under Profile, About:
  1. What a rule trigger is, and what it is not.
  2. A plan: target, stop and time limit.
  3. What "after costs" takes away.
  4. Sample size: why some verdicts say "Not enough history to judge".
  5. One case and many cases.
  6. An index price and a price you could trade at.

  Each page: the idea in a few plain sentences, then one real example taken from the user's own feed at that moment. The list shows which pages have been opened, with a tick. When all six are ticked the list says it is finished. There is nothing to unlock.
- **Why it is needed.** The audit's largest group of findings is vocabulary (A-10, A-28): the evidence is written in terms the user has not been taught. "How we test" explains them on one page that is two taps from where the question arises.
- **Cost.** The writing is the cost: six pages that must be correct and must be approved by A0 and whoever owns the research. In code: six static screens, six links, six flags on the device. A later step, a short self-check on real history for each idea, would need challenges tagged by idea, which the backend does not offer.
- **How it stays safe.** Six, then done (G-5). Nothing in the app is locked behind them. No level, no title, no score (G-1, G-3).

#### R-5. A reveal when a paper trade closes

- **What.** When a paper order closes, its row opens onto a Note in the form of a challenge reveal: what the plan was, what happened (target, stop, time limit, or closed by the user), and what the history said about this rule. If the user closed it by hand, it says so plainly, with no judgement.
- **Why it is needed.** The paper portfolio shows a result in dollars and nothing else, which invites the reading "I won" or "I lost". The product's point is the other reading: this was one case, and here is what many cases say.
- **Cost.** One block on a closed order's row. The order already records where it came from and how it ended. Whether it records the signal's verdict at the time it was placed, I did not check; if it does not, the backend would need to supply it.
- **How it stays safe.** The dollar result is shown as it is today and never dressed up (G-3). No total of wins, no best trade (G-1, G-2).

#### R-6. A finite weekly set

- **What.** Each week, a set of five challenges chosen to differ from each other. After the fifth: "That is this week's set."
- **Why it might be needed.** It gives practice a size and an end. Today Play offers the next challenge until the server runs out.
- **Cost.** Large: sets have to be chosen and served, which is backend and research work.
- **How it stays safe, and where it does not.** It ends (G-5) and counts nothing across weeks (G-1). But a weekly rhythm is still a prompt to return, the mildest kind there is. **I rank this last and would not build it** unless R-2 and R-4 have shown that users want more structure.

#### O-1. A paper trade without signing in

- **What.** Let a guest place a paper order and see it in the portfolio; offer sign-in afterwards to keep it.
- **Why it is needed.** The audit's A-04: the main practice feature cannot be tried without a wallet. This is the one place where the app breaks the brief's rule not to require sign-in before a feature that could work without it.
- **Cost.** Large. Paper portfolios live on the server under a wallet address. A guest version needs either a new kind of session or the engine's arithmetic repeated on the device, which would put financial calculations in two places. It is a contract change and needs A0, QAS and the backend owner.
- **Recommendation.** After the hackathon.

### 8.4 Considered and not proposed

| Idea | Why not |
|---|---|
| Streaks, daily goals | G-1. They reward showing up, and they punish a day away. |
| Points, levels, badges, titles | G-1, G-3. They turn a read into a score. |
| Leaderboards, sharing a result | G-7. Comparing predictions is what the product exists to question. |
| Reminders and push notifications | G-5. The app does not send any, and should not start with a nudge to return. A user-chosen alert when a rule triggers is a different thing, already listed in Roadmap. |
| Confetti, sounds, a haptic for a right answer | G-3. `DESIGN.md` section 10 already rules them out. |
| Timed challenges | G-4. |
| A bigger virtual balance as a prize | G-2. |
| Counting paper trades as a milestone | G-1. It is the brief's "trading frequency" exactly. |

### 8.5 If the founder approves some

My order: **R-1** (small, and the only one about risk in money), **R-5**, **R-2**, **R-4** (the writing can start first), **R-3**, and **R-6** last or never. O-1 is a separate decision.

How to tell whether one works, without counting sessions: ask five people from the audience in `PRODUCT.md` to use the app for ten minutes, then ask them what "No edge after costs" means, why a verdict might say "Not enough history", and what their last answer proved. The proposal works if more of them can answer. This test has not been run, for any proposal or for the app as it is.

---

## 9. Open questions for A0

| # | Question | My recommendation |
|---|---|---|
| 1 | **Is the brand mark approved?** `BRAND.md` section 5 calls it a proposal. T-DT-09 is told to use the files in `docs/design/brand-assets/`. I found no record of the founder's decision. | Ask the founder before T-DT-09 reaches the icon. The files are ready either way. |
| 2 | **Who rebuilds the coin chart screen?** `/discover/market/[id]` is not named in T-DT-07, T-DT-08 or T-DT-09. It will be in the new colours but in the old layout: a floating back button, cards, a "Stale" tag. | Add it to T-DT-08, which already rebuilds a chart for the challenge. Section 5.3 gives its order. |
| 3 | **Do D-1 to D-4 (7.2) go to the Engineering Lead as a correction to T-DT-07?** D-1 matters most: `DESIGN.md` wrongly said the signal row replaces the market cards. It is corrected, but T-DT-07 began before the correction. | Yes, now. If Markets has already been removed from Discover, it should come back as three rows. |
| 4 | **Wording.** Five labels change in section 7: "Go to Discover" on a signal that is over (was "See current signals"); "See your paper portfolio" (was "See it in Play"); "Sign in with wallet" on the connect step too (was "Connect wallet"); "Clear data" in the alert (was "Clear"); "Try again" (was "Retry"). None changes a claim or a number. | Approve, or say which to keep as they are. |
| 5 | **The swap promise.** 7.2, D-4 removes "Optional spot swap from your own wallet is coming soon" from Discover's footer. The same sentence is in the "Limits" paragraph of "How we test" (`methodology-screen.tsx`). | Remove it there too; Roadmap is the one place that lists what is not in the build. It is a wording change in a methodology text, so it is A0's call. |
| 6 | **The name "Play".** For a product that must not reward impulsive predictions, "Practise" says more exactly what the tab is, and the app's own kicker there was "Practise without money". The website has a section called "Play", and the submission material uses the name. | Keep "Play" until after the hackathon. Decide then. |
| 7 | **If the bottom sheet for the paper order cannot be made solid in time** (7.5), the fallback is the panel in the page, restyled. | Accept the fallback without a new round of design. |
| 8 | **The design reviews** (acceptance criterion 3) need each batch's handoff and its screenshots in `docs/design/evidence/app-checked/`. | Send me each handoff as it lands. |

