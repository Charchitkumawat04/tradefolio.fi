# Simplify: the website and the app with less on them

Task T-DT-12, Part A. Written 2026-12-13 UTC by the Design Lead, for the founder's approval.

**What the founder decided after reading this (2026-12-13). Read this before the rest.**

1. **The app: the screens and the wording below stay; the look is the earlier green design, not the blue one drawn here.** The founder asked for the green design back "while keeping the wording and UX intact", and called the green mocks "decent enough". The green pictures are in `docs/design/evidence/simple-green/`, and each mock shows them when opened with `?theme=green`. Colours, typefaces and shapes are in `DESIGN.md`; the build list is `docs/design/SIMPLE_CHANGES.md`.
2. **The website keeps its existing design, and takes the short wording below.** The founder: "bring back the old design, but keep the product messaging of the new design." So the landing page's look below (its layout, its mocks as designs, its pictures) is withdrawn, and its words (the mock `simple-landing.html`, the table in section 8 and the strings in section 10) are the source for task T-DT-13, which the Engineering Lead builds in the old design.
3. So where this document says "one typeface", "pencil blue" or "Libre Franklin", read `DESIGN.md` sections 2 and 3 instead. The reasons for each screen, the word counts and the tables of text for the app still hold.
4. Two lines of the built Discover screen are missing from the table in section 8: the summary "0 of 24 listed rule–coin pairs are evidence-qualified. Triggers are shown for transparency." and "Triggers appear 5–10 min after the hourly close and are scored later from real candles." I did not list them, so nobody decided to remove them. `docs/design/SIMPLE_CHANGES.md` 2.1 keeps both at the end of the feed until A0 decides.

The founder saw the Checked landing page and the Discover mock and found them cluttered, and asked for Coinbase's simplicity and Duolingo's warmth, with only the text people respond to. This document says what changes, shows it in mocks, and counts it.

**Look at these first.** All are in `docs/design/evidence/simple/`.

| Surface | Picture | Mock (HTML in `docs/design/mocks/`) |
|---|---|---|
| Landing page, phone | `landing-390.png`, first screen alone in `landing-390-first-view.png` | `simple-landing.html` |
| Landing page, desktop | `landing-1440.png` | `simple-landing.html` |
| Discover | `discover-390.png`, whole scroll in `discover-390-full.png` | `simple-discover.html` |
| Signal evidence | `evidence-390.png`, whole scroll in `evidence-390-full.png` | `simple-evidence.html` |
| Play, a challenge | `challenge-390.png` | `simple-challenge.html` |
| Play, after the answer | `reveal-390.png` | `simple-reveal.html` |
| Paper portfolio, signed out | `paper-signed-out-390.png` | `simple-paper.html` |
| Paper portfolio, signed in and new | `paper-signed-in-390.png` | `simple-paper.html?in=1` |
| Profile | `profile-390.png` | `simple-profile.html` |

## 1. The result in numbers

| Target from the task | Result | Met |
|---|---|---|
| Landing page at most 5 phone screens (390 x 844), questions closed | 2,815 px, which is 3.3 screens | Yes |
| Landing page at most 250 visible words outside the notices and the hash block | 238 at 390 wide, 243 at 1440 wide (the desktop bar shows three more links). Today: 843 | Yes |
| One main action per view | At most one filled blue button is on screen at a time, on every mock. Details in section 6 | Yes |
| A Discover row of at most three text lines plus one notice line | Three lines and the notice line on all three rows at 390 wide. At 360 wide, measured: two rows hold, and the row with the longest sentence and the longest grade ("Not enough history to judge") wraps both, so it has five lines. Part B sets a smaller size below 380 wide so it holds at three | Yes at 390, not yet at 360 |
| No screen's first view above 60 words | Evidence 60, challenge 36, after the answer 46, paper 59 and 49, Profile 51. **Discover 87** | **No, for Discover** |

**Why Discover misses.** Each signal must show its time, what the rule saw, its grade and the notice. That is 22 to 24 words a signal, of which the grade and the notice alone are 11 or 12. Three signals are 68 words before the screen has a title. The only ways under 60 are to show two signals on a screen, or to drop the notice from each signal, which the task and `AGENTS.md` rule 11 forbid. I kept three whole signals in view and the notice on each. Today's Discover shows two and a part of a third in 140 words.

## 2. What I read today

Read on 2026-12-13 with a browser. For each page I read the text the tool returned, which was the first 2,000 to 4,000 characters, not every example on the page.

### Coinbase Design System, `cds.coinbase.com` (version 9.30.1)

| Page | What it says that matters here |
|---|---|
| Home | An open-source system "for crypto products". Components by group: 28 inputs, 22 navigation, 16 charts, 11 cards, 10 data display. |
| Introduction | One component library for web and React Native, with theming and accessibility built in. |
| Theming | Spacing is a scale on 8: 0, 2, 4, 6, 8, 12, 16, 24, 32, 40, 48, 56, 64, 72, 80. Corner radii: 4, 8, 12, 16, 24, up to fully round. **One sans family for every text role.** Sizes: display 64, 48 and 40; title 28 and 20; headline and body 16; label 14; caption and legal 13. Weights are 400 and 600 only. A switch is 52 x 32. |
| Text | "Display styles are to be used very sparingly." Titles label sections. Headline and body carry the content. Label and caption add hierarchy and use tabular numbers. One `h1` a page. |
| ListCell | A row has five places, in order: media, title and description, a middle slot, an end detail or action, an accessory. The title takes up to two lines; a subtitle takes one. |
| Button | "Primary: high emphasis for main actions. **Limit to one per screen.**" Secondary and tertiary are quieter. A "block" button fills the width. A loading button keeps its width. |

### Duolingo, `design.duolingo.com`

The address forwards to `blog.duolingo.com/hub/design/`, a list of design articles. The footer's "Brand guidelines" link points to the same address, so **I could not open a brand guide** and take nothing from one.

| Page | What it says that matters here |
|---|---|
| Design hub | Article list only. |
| "Elevating craft: how we refreshed our core tabs" (4 Feb 2026) | Their tabs had headers of different sizes, type without hierarchy and uneven spacing. The fix: titles in the same position on every tab; "a minimal number of styles" of type; "using the whitespace around the components instead of forcing containers around them". Two rules: "Consistency needs to be balanced with purpose" and "Simplicity needs to be balanced with clarity. Good design means knowing what to remove and what to keep." |
| "How we developed our addictive and delightful widget" (29 Aug 2023) | Describes a "streak-keeping lever" and "perfectly-timed push notifications". Read to know what **not** to take. |

**Not read today, used from general knowledge of the Duolingo app:** one question on a screen with large answer buttons, and a panel straight after the answer with one button to go on. The pages above do not describe it.

## 3. What is taken, and from where

| Pattern | From | Where it is in the mocks |
|---|---|---|
| One typeface for everything | Coinbase, Theming | Libre Franklin only. The serif is gone (section 5). |
| Few type styles | Coinbase, Text; Duolingo, tabs article | In the app: seven text sizes (28, 22, 17, 16, 15, 13 and 12 for navigation labels) and one figure size, in one family with no italic. Checked had eight text sizes in two families with an italic, so the count of sizes barely moves. The gain is elsewhere: a Discover row uses three text styles where it used five, and nobody has to learn what a second typeface means. |
| Spacing on a scale of 8 | Coinbase, Theming | 8, 16, 24, 32, 40, 48, 64. |
| The list row | Coinbase, ListCell | Markets, every row in Profile, the "More" rows on the evidence screen: picture, title, end detail, arrow. |
| One main button a screen, full width on a phone | Coinbase, Button | Section 6. |
| Numbers that line up | Coinbase, Text | Tabular figures on prices, levels and the portfolio. |
| White space instead of boxes | Duolingo, tabs article | No cards. A signal is four lines and a hairline. |
| The title in the same place on every tab | Duolingo, tabs article | "Discover", "Play" and "Profile" are the same size at the same height. The small line above each title is gone. |
| Remove, but keep what makes it clear | Duolingo, tabs article | Section 8 lists what was kept and why. |
| One question, large answers, then a result panel with one button | Duolingo app, general knowledge | `challenge-390.png` and `reveal-390.png`. |
| Short sentences that speak to "you" | Both | "Will SOL be higher or lower 24 hours after this point?", "No paper trades yet." |
| Rounder, larger controls | Duolingo's warmth, as the founder asked | Buttons 56 tall with a 16 radius (was 10); round filter chips; a 52 x 32 switch. |

## 4. What is not taken, and why

| Not taken | Why |
|---|---|
| Either company's logo, wordmark, product name or icon set | They are theirs. |
| Their typefaces | Proprietary. Libre Franklin is under the SIL Open Font License and is already self-hosted in the web build. |
| Coinbase's blue | Ours stays the darker ink blue `#1D3FD0` already in `DESIGN.md`. |
| Duolingo's green, its mascot, its characters and illustrations | Trade dress. The product has no mascot and no illustration. |
| Duolingo's raised button with a darker lower edge | Recognisably theirs. Ours are flat. |
| Streaks, points, levels, leagues, hearts | The brief forbids rewarding frequency and engagement. `MOBILE_IA.md` 8.4 lists them as refused. |
| Reminders and push notifications, and "addictive" as a goal | The same. The widget article is the example of what this product must not do. |
| Green for a right answer, red for a wrong one, sounds, confetti | Right and wrong look the same here. The panel after an answer is the same blue tint for both. |
| Cards (Coinbase has 11 kinds) | A card around every item is what made the first version look busy. |

Nothing in the mocks could be taken for either company's product: the face, the blue, the tick mark and the wording are ours, and a white page with list rows is common to most apps.

## 5. What changes from Checked, and what stays

**Stays:** the white page; one blue; no cards and no shadows; sentence case; the grade wording ("Rule triggered · No edge after costs"); the rule that right and wrong look the same; the tick as the brand's sign.

| Dropped | Why |
|---|---|
| The serif, Literata | Two families asked the reader to learn that serif means "the rule said" and sans means "we checked". It is a system to decode, and at row size it read as noise. One family is also two fewer font files on the website and one fewer in the app. |
| Blue text as "our voice" | Blue now means one thing: you can tap it. The grade is black and bold with a small sign before it. |
| The mark in the margin | It needed a left gutter on every row. The sign sits in the line. |
| The Note block on each row ("says", verdict, note) | A row is now four plain lines. |
| On each Discover row: the outcome bar, the three percentages, "Long", the count of plans, the result in R, "see details" | All still exist, on the evidence screen, where there is room to explain them. |
| The small line above each screen title ("Good morning", "Practise without money", "Guest · data stays on this device") | It was a label on a label. |

**A consequence for the brand mark.** The app icon in `docs/design/brand-assets/` is a letter "t" drawn from Literata with the tick. With the serif gone from the product, the "t" should be redrawn from Libre Franklin so the icon and the screens match. The tick, the colours and the sizes stay. This is one run of the existing script with another font file. I will do it in Part B unless the founder prefers the current icon.

## 6. One main action per view

| Screen | The main action | Everything else |
|---|---|---|
| Landing, first screen | "Download for Android" | "Download" in the top bar is a text link |
| Landing, "Get the app" | "Download for Android". It is 1,520 px below the first one, so the two are never on screen together | The file check is one closed disclosure |
| Discover | None. The rows are the action | Filter chips |
| Signal evidence, open signal | "Paper trade this plan", fixed above the tab bar (not in the mock) | Rows |
| Signal evidence, signal over (the mock) | None. The back arrow is enough | Rows |
| Challenge | **Two equal outlined buttons, "Up" and "Down"**, and a "Skip this one" link. Neither is filled, because the screen must not suggest an answer | "How it is scored" link |
| After the answer | "Next challenge" | "More about this case" link |
| Paper portfolio, signed out | "Sign in with wallet" | Two rows |
| Paper portfolio, new | "Browse signals" | Two rows |
| Profile | None filled. "Sign in with wallet" is a grey button: people open Profile for settings | Rows and switches |

## 7. Word budget

A word is a run of characters between spaces that holds a letter or a digit. Text inside a chart image is not counted, before or after. The phone's status bar is not counted.

- New counts: `docs/design/mocks/simple-render.js`, run in a browser against the mocks. It counts only text that is on screen, so a closed disclosure counts as its title.
- Today's landing page: the same rule applied to `web/index.html` at `agent/eng` commit `cdc4dd1`, questions closed.
- Today's app: the first screen of each version 0.1.3 screenshot, typed into `docs/design/evidence/simple/words-before.txt` and counted with `awk -f docs/design/evidence/simple/words.awk`.

### Landing page

| Section | Today | Proposed | Budget |
|---|---|---|---|
| Top bar | 6 | 2 on a phone, 7 on desktop | 8 |
| First screen: headline, one sentence, button, one example | 114 | 94, of which 22 are the notice | 75 outside the notice |
| How it works | 160 | 53 | 55 |
| What you see in the app (three screenshots with captions) | 164 | 0, removed | 0 |
| What the research found | 233 | 36 | 40 |
| Get the app | 135 | 25, plus the file check behind one tap | 30 |
| Questions, closed | 33 | 34 | 40 |
| Footer | 82 | 22, of which 6 are a notice | 20 outside the notice |
| **Whole page, visible** | **930** | **266** | |
| **Outside the notices and the hash values** | **843** | **238** | **250** |

With every disclosure open the phone page is 4,929 px. Nothing was deleted from the method or the limits: they moved into "Questions".

### App: the first view of each screen

| Screen | Today | Proposed | Budget |
|---|---|---|---|
| Discover | 140 | 87, of which 15 are the notice on three signals | 60. Not met, see section 1 |
| Signal evidence | 101 | 60 | 60 |
| Play, a challenge | 89 | 36 | 40 |
| Play, after the answer | 121 | 46 | 50 |
| Paper portfolio, signed out | 129 | 59 | 60 |
| Paper portfolio, signed in and new | no screenshot of this state | 49 | 50 |
| Profile | 89 | 51 | 55 |

Not counted because no mock was asked for: first run, the coin chart, the paper order sheet, "How we test", Roadmap, Licences. Part B gives each a budget.

## 8. Every piece of text: removed, moved or kept

### Landing page

| Text | Decision | Reason |
|---|---|---|
| "Question every trading edge." | Kept | It is the product in four words. |
| "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs." | Kept, unchanged | The one sentence that says what it does. QAS has passed it. |
| "Download for Android" | Kept | The action. |
| "Free APK for Android and the Solana Seeker. No trading happens in tradefolio.fi. Paper trades are virtual." | Shortened to "Free. No trading happens in the app. Paper trades are virtual." | The device names are in "Get the app". |
| The ETH example with its grade | Kept, as four lines | It shows the product better than a description. It is the only signal on the page. |
| "Plan 1 of 2" in the example | Removed | A visitor does not know what a plan is yet. |
| The full three-sentence notice with the example | Kept, whole | Required with every signal figure. |
| How it works: three steps | Kept, each cut to a title and one sentence | It is a real sequence. |
| "written down before testing", "about once every two days per coin", "how often the target came first, the stop came first or neither" | Moved to "How was each rule tested?" or removed | Detail for a reader who has decided to look closer. "About once every two days" is removed: it is not needed to understand the product. |
| "fees, spread and slippage" | Kept in step 2 | QAS: the costs must be named. |
| "no deposits, payouts or prizes" | Kept in step 3 | Required. |
| How a paper order fills | Moved to a question, "How does a paper trade fill?" | QAS asked for this disclosure. It is one tap away, in the existing words. |
| The three screenshots and their captions | Removed | They were version 0.1.3 screens the rebuild replaces, and each signal picture needs the full notice beside it: 164 words and two more notices. One real screenshot can return after the rebuild, in the first screen at desktop width. |
| "0 of 24 rule–coin pairs passed the test." | Kept, as the largest thing on the page after the headline | Required, and it is the most honest and most unusual fact about the product. |
| "Eight rules, each tested on SOL, BTC and ETH hourly prices from 2020–2025, after costs. Each trigger in the app shows its own verdict." | Kept, unchanged | It says what the 24 are. |
| "How the test works", four paragraphs | Moved, unchanged, to the question "How was each rule tested?" | Needed, not by everyone. |
| "Limits", three points | Moved, unchanged, to the question "What are the limits?" | The same. |
| Six questions | Five kept; "How do I check the APK is genuine?" merged into the file check | It said the same thing twice. |
| Download: version, size, device | Kept in one sentence | A visitor needs to know what they are getting. |
| The three check steps and the two hash values | Moved behind one disclosure, "Check the file before you install", directly under the button | The task allows one disclosure. |
| "Release notes" | Moved to the footer | |
| Footer: "Past results don't guarantee future results." | Kept | Required notice. |
| Footer: the sentence about screenshots, and "Built on … Solana Mobile Wallet Adapter and TradingView Lightweight Charts" | Removed from the website | There are no screenshots and no chart on the page now. The app's Licences screen keeps the credits. |
| "Data provided by CoinGecko" | Kept | Required attribution. |
| "Back to top" | Removed | The page is three screens long. |

### Discover

| Text | Decision | Reason |
|---|---|---|
| Coin, date and time | Kept, one small line | A signal without its time is not a signal. |
| "Price broke above its 24h high" | Kept | What the rule saw. |
| "Rule triggered · No edge after costs" | Kept, bold | Required, and the point of the product. |
| "Historical research, not financial advice." on each signal | Kept | Required. |
| The full notice | Kept, once, at the end of the list | A0's decision in T-A5-20. |
| "Hourly close 06:00 UTC" | Kept, small, beside the title | Freshness. |
| "Good morning", "Live signals" | Removed | The screen needs neither. |
| "/ USD · 1h" on every row and chip | Removed from rows and chips | Every market in the app is against USD and hourly. It is said once, on the coin chart and in "How we test". |
| "Long" | Moved to the evidence screen | Every rule in the app is long only. |
| Outcome bar; "Target first 31% · Stop first 59% · Timeout 9%"; "not a probability" | Moved to the evidence screen, under "How this plan did before" | Three percentages on every row were the densest thing on the screen. They stay together with their count and period, one tap away. |
| "Plan 1 · 2461 past cases · 2020–2025" | Moved to the evidence screen, where it is the line under the grade | The grade already says what the count led to. |
| "Target hit first · +1.15R after costs" | Moved to the evidence screen, as "What happened" | "R" needs an explanation a row cannot hold. |
| "2 tested plans · see details" | Removed | The whole row opens the signal. |
| Markets | Kept as three rows under the signals | The way to the coin chart. The build shows the price and the 24-hour change at the right of each row; the mock has none because I had no real figure to put there. |
| "Prices are a CoinGecko index, not a price you can trade at." and "How we test" | Kept, at the end | Material, and the way to the method. |

### Signal evidence

| Text | Decision | Reason |
|---|---|---|
| Coin, date and time; the rule's sentence; the grade | Kept, at the top | |
| "Checked on 2,781 past cases, 2020–2025." | Kept, under the grade | The sample and the period belong with the grade. |
| "Historical research, not financial advice." | Kept in the first view; the full notice at the end | Required. |
| "24h breakout B24", "Plan 1 B24-1" | Removed | Internal codes. |
| "Rule triggered · long on Ethereum" as a second headline | Removed | It repeated the grade and the title. |
| "(8:30 PM your time)" | Removed from the top | One time, in UTC, as everywhere else. Part B can put local time in the chart's read-out. |
| "Tested, but no reliable edge after costs. Shown for transparency." | Removed | The grade says it. |
| "On the chart" and "Drag to pan, pinch to zoom, touch and hold to read a candle. Times are UTC." | Removed from view; into "Chart key" | Instructions nobody reads before trying. |
| "How price moved after 2768 past triggers … Not a forecast." | Kept, under the chart | Required label for the band. |
| Target, entry, stop | Kept, as three plain rows with the price | The plan. |
| "Time limit 24h", "Long only · 1×", "Fees + slippage modelled" chips | "Time limit" kept as a row; the other two moved into "How this plan did before" | Three chips became one row. |
| "Stop hit first · −1.35R after costs" and "The stop was hit before the target." | Kept as one row: "What happened: Stop hit first" | Said once. The R figure is in "Live record". |
| "Levels are relative to the reference entry … not what was tested." | Kept, whole | Material: it stops a reader treating the levels as a price they can get. |
| "How this plan did before", "Market context", "Live record", "Chart key" | Kept as four rows | Already behind a tap today. |
| "Chart by TradingView Lightweight Charts™ on CoinGecko hourly data." | Kept, at the end | Attribution. |

### Play

| Text | Decision | Reason |
|---|---|---|
| "Will SOL be higher or lower 24 hours after this point?" | Kept | The question. |
| "SOL / USD · 1h · date hidden" and the "Real history" tag | One line: "SOL · Real history, date hidden" | Two labels became one. |
| "Market: SOL/USD hourly (aggregated index)" | Moved into "How it is scored" | Nobody needs it to answer. |
| "Up means the close 24 h after the cut-off is higher … A flat result isn't scored." | Moved behind "How it is scored" | A rule of the game, wanted once. |
| "No stakes, no points." | Kept | It is why the screen is safe to play with. |
| "Challenges use completed CoinGecko hourly history. … No points, streaks or rankings." | Moved into "How it is scored" | |
| "Up", "Down", "Skip this one" | Kept | |
| After the answer: "Your read matched what happened" and "SOL closed lower: −5.57% over the next 24 h. You chose down." | Kept | The feedback. |
| "One past case says little about the next one." | Kept, in the panel | The lesson of the product. The second sentence, "The same picture has led both ways before.", moves behind "More about this case". |
| The three bullet points (72 bars, the range, the repeat of the result) | Moved behind "More about this case" | Detail. |
| "Data provided by CoinGecko" | Moved behind "More about this case", and it stays in Profile | It must stay reachable. A0 to confirm that one tap away meets the attribution rule. |

### Paper portfolio

| Text | Decision | Reason |
|---|---|---|
| "Practise with virtual money" | Kept | |
| "No deposits, payouts or prizes." | Kept, in the first view, signed in or not | Material. |
| "Virtual orders fill at the next completed hourly bar, with fees and slippage modelled." | Moved to the row "How a paper trade fills"; and it stays, whole, on the order sheet before an order is placed | It matters at the moment of placing an order, which is where it stays visible. |
| "Sign in with Solana" heading and "Connect wallet" button | One button: "Sign in with wallet" | One name for one action (`MOBILE_IA.md` 7.6). |
| "Paper trades are saved to your wallet address …" and "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." | Kept under the button, every time the button appears: "Saves your paper trades to your wallet address." and then the second sentence whole, unchanged | The seed-phrase sentence protects against a fake sign-in. It is 17 words and it stays. |
| "How a paper trade moves": Pending, Open, Closed | Moved behind a row | A manual, not a first view. |
| "Resetting the portfolio will always ask you to confirm first." | Removed | The confirmation itself says it. |

### Profile

| Text | Decision | Reason |
|---|---|---|
| The green block, "Connect a Solana wallet when you want to." | Replaced by a grey button and one line | It was the loudest thing in the app, on a settings screen. |
| "Your settings", "About the data" | "Assets on Discover", "About", "This device" | Plain group names. |
| "Hourly CoinGecko markets; keep at least one." | Removed; the last switch left on cannot be turned off, and says so when tried | |
| The three coin chips | Three rows with switches | A switch is the control for on and off. |
| The second line under each row ("How setups are tested, and what we don't claim") | Removed | The row's name says it: "How we test". |
| "Methodology & limitations" | "How we test" | The name the feed already uses. |
| "Roadmap · Not in this build" | Kept | Honest about what is missing. |
| "Data provided by CoinGecko", "Licences" | Kept | Attribution. |

## 9. What stays visible whatever else is cut

1. On every signal, in Discover, on the evidence screen and on the website: its grade, and "Historical research, not financial advice."
2. With the one signal on the website: the full three-sentence notice.
3. On the website: that 0 of 24 passed after costs; that paper trades are virtual with no deposits, payouts or prizes; that nothing trades in the app.
4. Under a chart band: "Not a forecast", with the count and the period.
5. With the plan's levels: that they are relative to a reference entry and your own fill will differ.
6. On the paper portfolio: that the money is virtual.
7. On the paper order sheet: how the order fills and what it costs, before the button (unchanged from today; not in these mocks).
8. The download's hash check: one tap, directly under the download button.

### Where this goes back on what I wrote in `MOBILE_IA.md` 7.7

That section, written earlier today, listed things that must never sit behind a tap. This revision moves four of them. A0 and QAS should accept or refuse each; if one is refused it goes back and the word count rises by the amount shown.

| Was always visible | Now | Words if it returns | Why I moved it |
|---|---|---|---|
| The number of past cases and the years, on every Discover row | On the evidence screen, directly under the grade | 5 a row | The grade is the conclusion drawn from that count. No percentage is on the row, so no figure is left without its sample. |
| What happened this time ("the stop was hit first"), on every Discover row | On the evidence screen, as the row "What happened" | 6 a row | One case's result beside the grade invites reading the result as the grade. It is clearer apart. |
| The rule of a challenge ("Up means the close 24 h after the cut-off is higher …"), above the answer buttons | Behind "How it is scored", beside "No stakes, no points." | 27 | The question already says "24 hours after this point". The rule settles edge cases, such as a flat result. |
| "Fees and slippage are modelled", on the paper portfolio when signed out or empty | Behind the rows "How a paper trade fills" and "Fees and slippage" | 14 | With no order on the screen there is no result for a cost to change. Where a result is shown, and on the order sheet before an order is placed, the sentence stays visible. |

Unchanged from 7.7: every other row of that table, and the sign-in sentence about funds and the seed phrase, which is under the button every time.

No figure in the mocks is new. Each comes from the published page, a version 0.1.3 screenshot named in the mock's first comment, or, for `$10,000.00`, the starting virtual cash in the server's code. The two charts are crops of real screenshots in the old colours.

## 10. Wording that is new and needs checking

These strings are not in the app or on the site today. QAS should check them before they ship.

- Website: "A fixed condition on the hourly price of SOL, BTC or ETH."; "Its past cases from 2020–2025, replayed with fees, spread and slippage." (QAS asked earlier that this not read as "all of history"; the window is named, and "eligible" is in the answer one tap away); "History challenges and paper trades. Virtual only: no deposits, payouts or prizes."; "Free. No trading happens in the app. Paper trades are virtual."; the question titles "How does a paper trade fill?", "How was each rule tested?", "What are the limits?", "Does it hold my money?"; "Check the file before you install".
- The outcome "neither within 24 hours" is no longer in the visible steps. It is in "How was each rule tested?". QAS asked for it to be retained; it is, one tap away.
- App: "Real history, date hidden"; "How it is scored"; "More about this case"; "Before you start"; "How a paper trade fills"; "Fees and slippage"; "Virtual equity"; "Open paper trades"; "Open any signal and choose a plan to place one."; "Only saves your paper trades."; "Saves your paper trades to your wallet address."; "What happened"; "More"; "Markets"; "This device".

## 11. For the founder to decide

| # | Decision | My recommendation |
|---|---|---|
| 1 | Is this the direction? | Yes. It keeps what was honest about Checked and removes the system the reader had to learn. |
| 2 | Discover at 87 words in the first view against a target of 60 | Accept. The other way is two signals a screen. |
| 3 | The app icon's "t" redrawn in the new typeface | Yes, in Part B. |
| 4 | No screenshots on the website until the rebuilt app exists | Yes. Then one, at desktop width, with its notice. |
| 5 | The chart colours (green, red and an orange band, from the old app) | Recolour in the build to ink, grey and one blue band, as `DESIGN.md` 7.13 already says. The mocks show the old colours because the charts are real screenshots. |

## 12. Limits of this document

- Mocks are HTML pictures of one state each. Nothing here has run in the app or on a phone.
- I looked at each PNG once at 390 wide and the landing page at 1440. At 360 wide I measured only the line count of the Discover rows. I did not check large text sizes, dark mode or a screen reader.
- The count of today's app text is typed from screenshots by hand. A word or two may be off.
- The time to read a screen was not measured, and no user saw these.
- What I read of Coinbase's and Duolingo's sites is the part listed in section 2.
