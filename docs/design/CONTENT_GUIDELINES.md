# CONTENT_GUIDELINES.md: how tradefolio.fi writes

Direction: **the simple screens, in the green look. App only.** Owner: DL. Tasks T-DT-03 Part B and T-DT-12 Part B, 2026-12-13.

**What changed in this revision:** section 2 (one voice and the word budgets, in place of "Two voices"), the icons in 3.2, section 11 (the website) and section 12. The founder asked for the green look "while keeping the wording and UX intact", so nothing here changes a word of the simple mocks.

These rules cover every word a user reads in the app. The website's words are handled in task T-DT-13 (section 11). Looks are in `DESIGN.md`. Brand character is in `BRAND.md`. Product facts, and the notices that must appear, are in `PRODUCT.md`, `AGENTS.md` rule 11 and ADR 0003.

Where this file quotes a string that already exists in the code, the file and line are given. Where it proposes a new string, it says "proposed".

---

## 1. Who we write for

A curious person with a phone who sees trading "signals" everywhere and wants to know whether one is worth anything. They are not a quant. They may be reading in a second language. They have a minute.

Every sentence has to pass three tests:

| Test | Question to ask |
|---|---|
| **Plain** | Would they understand it without looking anything up? |
| **Exact** | Does it say what was measured, on how many cases, over which years? |
| **Calm** | Does it inform, or does it push? |

When plain and exact pull against each other, keep the exact fact and explain the word.

## 2. One voice, few words

The Checked version of this file had two voices, a printed claim and a note in blue. The simple revision has one. A signal is four short lines (`DESIGN.md` 7.2), and each has one job.

| Line | Says | Form | Example |
|---|---|---|---|
| What the rule saw | What happened in the price | Past tense, the app's own words, no full stop on a row | "Price broke above its 24h high" |
| The grade | What the test found | One of the four fixed phrases of 3.2 | "Rule triggered · No edge after costs" |
| The notice | What this is not | The fixed card notice of 3.3 | "Historical research, not financial advice." |

- **What a rule saw is a report, never an instruction.** The row does not say "Long" or "go long". The evidence screen shows the plan (entry, target, stop, time limit), and "Long only · 1×" is in "How this plan did before". Every rule in the app is long only.
- **The grade never predicts.** It reports what the test found. It does not say what will happen or what to do.
- Everything else (buttons, labels, settings, errors) is short and literal, with no opinion.

**Every screen has a word budget.** It is counted on the first view of the screen, without scrolling. A word is a run of characters between spaces that holds a letter or a digit; text inside a chart is not counted; a closed disclosure counts as its title.

| Screen | Budget | In the mock |
|---|---|---|
| Discover | 90 | 87 |
| Signal evidence | 60 | 60 |
| Play, a challenge | 40 | 36 |
| Play, after the answer | 50 | 46 |
| Paper portfolio, signed out | 60 | 59 |
| Paper portfolio, signed in and new | 50 | 49 |
| Profile | 55 | 51 |
| Paper order sheet | 70 | not mocked |
| First run | 45 | not mocked |

- The founder's first target for Discover was 60. It is 87 because each of three signals carries its grade and its notice (AGENTS.md rule 11); the founder has seen the mock and called it "decent enough".
- **A new line of text has to take the place of one that is there.**
- **Words are moved, not dropped, when they are material.** `docs/design/MOBILE_IA.md` 7.7 lists what must stay in view. Detail that is not on that list goes one tap away, behind a disclosure whose title says what is inside ("How it is scored", "Fees and slippage").

## 3. Wording that is fixed

These strings are set by `PRODUCT.md`, `AGENTS.md` or an ADR. Do not reword, shorten or translate them without A0's approval.

### 3.1 The name

`tradefolio.fi`, lower case, with `.fi`, everywhere, including the start of a sentence.

### 3.2 The four verdicts

From ADR 0003 §2 and `mobile/src/features/signals/signal-types.ts:22-58`.

| Grade | First part (kind) | Verdict | Shown and read out as | Icon |
|---|---|---|---|---|
| `EVIDENCE_QUALIFIED` | Signal | Evidence-qualified | "Signal · Evidence-qualified" | `circle-check` |
| `PENDING` | Rule triggered | Evaluation pending | "Rule triggered · Evaluation pending" | `clock` |
| `INSUFFICIENT_EVIDENCE` | Rule triggered | Not enough history to judge | "Rule triggered · Not enough history to judge" | The icon the app uses for this grade today |
| `NO_EDGE` | Rule triggered | No edge after costs | "Rule triggered · No edge after costs" | `circle-minus` |

- **Only an evidence-qualified rule carries the label "Signal".** The other three are labelled "Rule triggered". This is the product's central honesty rule: a rule that failed the test is never presented as a plain signal.
- In running text the feed as a whole may be called "signals", as ADR 0003 and the landing page do, but only when the same sentence says they are checked: "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs." Never "signals" alone as a promise.
- The kind and the verdict are one phrase on one line, with the " · " separator, in bold ink after the icon (`DESIGN.md` 7.1). The icon and the words are ink: a grade is never green or red.
- "Not enough history" and "No edge" are different findings. One means we could not judge; the other means we judged and it failed. Never merge them, and never write that "every" card says one of them (reviewer note M1, `docs/reviews/ux/T-DT-01.md`).

### 3.3 The notices

| Notice | Exact text | Where | Source |
|---|---|---|---|
| Card notice | "Historical research, not financial advice." | On every signal row | `CARD_NOTICE`, `signal-types.ts:202` |
| Signal notice | "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps." | On every signal's evidence screen | `SIGNAL_NOTICE`, `signal-types.ts:14`; AGENTS.md rule 11 |
| Landing notice | "Past results don't guarantee future results." | On the landing page, in the hero and in the footer | `PRODUCT.md` |
| Band label | "How price moved after *N* past triggers with a full 24 hours of data (*dates*). Not a forecast.", where *N* and the dates come from the data | On the chart, with the band | `overlays.ts:151`; ADR 0005 §3 |
| Outcome mix | "Not a probability." | With every set of outcome percentages | `signal-types.ts:137` |

- A notice appears **once in the place where it applies**. Repeating the same notice three times on one screen makes people stop reading all of them.
- Notices are set in the `notice` style: 13 sp, muted, never smaller, never hidden behind a tap.

### 3.4 Other fixed strings

| What | Text | Source |
|---|---|---|
| Empty feed | "No setups right now. We only show one when a tested condition appears." | `EMPTY_FEED_TEXT`; ADR 0003 §2a |
| Swap | "Coming soon" | ADR 0004 |
| Data credit | "Data provided by CoinGecko" | `primitives.tsx:553` |
| Sign-in button | "Sign in with wallet" | The brief; replaces "Sign in with Solana" (`sign-in-panel.tsx:97,107`) |
| Signing reassurance | "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." | `sign-in-panel.tsx:102` |
| Paper order timing | "fills at the next hourly open" | `paper-format.ts:54` |
| Download button | "Download for Android" | One label everywhere (audit W-14) |

## 4. Words we do not use

| Do not write | Why | Write instead |
|---|---|---|
| prediction, predict, forecast (except in "Not a forecast") | AGENTS.md rule 11. We have no forecast. | "what happened after past triggers" |
| guaranteed, sure, safe, proven | Rule 11. Nothing here is. | State the record |
| win rate, accuracy, success rate | Rule 11: never without the sample and the interval, and "win" frames it as a game | "Target hit first in 34% of 2,781 past cases" |
| "Signal" as the label of a rule that did not qualify | ADR 0003 | "Rule triggered" |
| probability, chance, odds, likely | The figures are observed shares of the past | "share of past cases" |
| buy, sell, enter now, as an instruction from us | We never advise | What the rule saw; the plan's direction as a label on the evidence screen ("Long") |
| alpha, edge (as a promise), smart money, beat the market, profit | Hype | Say what was tested |
| opportunity, don't miss, now, hurry, hot, trending | Urgency | Nothing. Leave it out. |
| winning, losing, streak, score, level up | The product does not reward trading | "matched what happened", "went the other way" |
| users, traders, the community, "thousands of…" | No user counts, no testimonials (`PRODUCT.md`) | Nothing |
| simply, just, easy, obviously | They judge the reader | Nothing |
| R72, B24, R72-1, bp, n_effective, train and validation | Internal codes and quant shorthand (audit A-10) | The rule's plain name; "0.10%"; "past cases" |
| Names or logos of exchanges and wallets for "coming soon" items | Rule 11 | "Exchanges", "Wallets" |

"Edge" is allowed in exactly two places: the headline "Question every trading edge." and the verdict "No edge after costs". Both question it.

## 5. Numbers

A number is only as honest as the words around it.

| Rule | Right | Wrong |
|---|---|---|
| A percentage always has its count and its period in the same block | "34% of 2,781 past cases, 2020–2025" | "34%" |
| Thousands take a comma | 2,781 | 2781 |
| Year ranges take an en dash, no spaces | 2020–2025 | 2020 - 2025 |
| Negative numbers take a real minus sign | −1.35 | -1.35 |
| Percent sign follows with no space | 34% | 34 % |
| Changes always show their sign | +1.2%, −0.8% | 1.2% in green |
| Times are in UTC and say so | 12 Dec, 15:00 UTC | 12/12 3pm |
| Pairs are written with spaced slashes | ETH / USD | ETHUSD, ETH-USD |
| Time frames are words | hourly | 1h |
| Durations are words | 24 hours; "its 24h high" only inside a rule's name | 24H, 1d |
| Shares are whole percentages | 31%, 59%, 9% | 31.4% |
| Do not adjust figures so they add to 100 | 31, 59 and 9 stay as they are | Changing 9 to 10 |
| Money that is not real says so | "$10,000 of virtual money" | "$10,000" |
| Costs are stated when a result depends on them | "after costs" | Nothing |

- **Never invent a number**, not as an example, not as a placeholder in a screenshot, not in marketing. Use a real one from the app or leave the space empty.
- "R" figures (such as −1.35R) are not shown on the signal row. On the evidence screen they are explained on first use: "−1.35 times the amount risked".
- "0 of 24" is always followed by what the 24 are: "0 of 24 rule–coin pairs passed the test."
- If two screens state the same count, they must state the same number. If they differ for a reason (626 complete paths, 627 simulations), say the reason or show only one (reviewer note M2).

## 6. Style

- **Sentence case** for everything: headings, buttons, tabs, labels. No all-capitals. No Title Case.
- **Full stops** end sentences, including one-sentence claims and the headline. Buttons, labels, chips and headings that are not sentences have none.
- **No exclamation marks.** No emoji. No ellipsis, except "Updating…" while something is in progress.
- **British spelling**, as the app already uses: "Licences", "practise" (verb), "colour". The noun is "practice".
- **Contractions are fine**: "don't", "you're".
- **One idea per sentence.** If a sentence has a dash or a semicolon in the middle, try two sentences.
- **No separator-dot strings.** Write "ETH / USD, hourly" or put the parts in separate places. The only " · " in the product is inside the fixed verdict phrases of 3.2.
- **Say it once.** If the heading says it, the first line under it must not repeat it (audit A-18: "Up or down? You decide." above a card that asks the same question).
- **Address the user as "you"**, and tradefolio.fi as "we" only where a person would ("We only show one when a tested condition appears."). Never "I". The app is not a character.
- **Lists** are for things that are parallel. Three things in a sentence do not need bullets.

## 7. Buttons, links and labels

- A button says what happens when it is pressed: a verb, and usually its object.
- An action keeps its name all the way through: the button "Place paper order" leads to "Paper order placed."
- A link's text makes sense read alone. Never "click here", "learn more" or "read more".
- Two buttons on one screen never share a name (reviewer note M4: two "Copy" buttons).

| Use | Not |
|---|---|
| Download for Android | Get the app, Download the APK, Install |
| Sign in with wallet | Sign in with Solana, Connect, Log in |
| Disconnect | (an unlabelled power icon) |
| Place paper order | Submit, Confirm, Trade |
| Next challenge | Continue, OK |
| Skip this one | Skip (when another "Skip" is on screen) |
| Try again | Retry, Reload |
| Copy APK hash; Copy certificate hash | Copy; Copy |
| Open the evidence | Details, More, See more |
| Practise on history | Play, Try it |

Labels name the thing, not its container: "Paper portfolio", not "Portfolio card".

## 8. States

**Loading.** Say nothing if it will take under a second. Otherwise the freshness line reads "Updating…". Never "Please wait", never a joke.

**Empty.** One sentence that says why it is empty, in plain terms, and where to go instead. Not "Nothing here yet!".

| Screen | Text |
|---|---|
| Discover | "No setups right now. We only show one when a tested condition appears." (fixed) |
| Paper portfolio | "No paper trades yet." (proposed) |
| Play, all seen | "You have seen every challenge in the current set." (`challenge-card.tsx:84`) |

**Error.** Three parts, in this order: what failed; why, if we know; what to do. The system speaks, plainly. It does not apologise, blame, or show codes or host names.

| Use | Not |
|---|---|
| "Could not load signals. Check your connection and try again." | "Oops! Something went wrong." |
| "You're offline. Showing the last update, 05:00 UTC." | "Network error (ECONNRESET)" |
| "Your answer was not recorded. Try again." (`challenge-card.tsx:166`) | "Reveal failed" |
| "This signal has ended. Its plan can no longer be paper traded." (proposed) | A button that leads nowhere (audit A-11) |

**Success.** One short sentence where the action happened: "Paper order placed. It fills at the next hourly open." No "Success!", no "Congratulations".

**A wrong answer in a challenge is not an error** and is not written like one: "The market went the other way" (`challenge-card.tsx:180`), then what happened, then why.

## 9. Signing in

The brief sets five requirements. Each is a line of copy.

| Requirement | Copy |
|---|---|
| Say the benefit before asking | Heading: "Keep your paper trades" (proposed). One sentence: what is saved and that it is optional. |
| The button | "Sign in with wallet", with a wallet icon |
| Name the network, in secondary text | "Works with Solana wallets." (proposed) |
| Say that signing moves nothing | "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." (existing) |
| Do not ask early | No sign-in copy on Discover, on a signal, or in a challenge |

- "Connected" and "signed in" are different, and the screen must say which the user is: "Wallet connected. Sign in to keep your paper trades."
- Never show a full wallet address in marketing or a screenshot. In the app, shorten it.

## 10. Explaining terms

Use the plain form. If the exact term is needed, explain it the first time it appears on a screen.

| Term | Plain form |
|---|---|
| Long | "go long": the rule bets the price will rise |
| Rule | A fixed condition on the price, tested on history |
| Trigger | The moment a rule's condition appears on a completed hourly candle |
| Past cases | Every earlier time this rule triggered on this coin |
| After costs | After modelled trading fees and slippage |
| Target, stop | The price levels where the tested plan takes its gain or its loss |
| Timeout | "Neither within 24 hours": the plan ended at its time limit |
| Edge | A result better than chance after costs, on the test |
| Evidence-qualified | The rule passed the test for this coin |
| Paper trade | A practice trade with virtual money |
| Hourly close | The end of the last completed hour of prices |
| Candle | One hour of prices drawn as a bar: open, high, low, close |

Not used with users at all: basis points, "R" without its explanation, "n", "train and validation", "non-overlapping", rule codes.

## 11. The website

**The website keeps its existing design, as on `main`, and takes the short messaging of the simple landing mock.** The founder decided this on 2026-12-13: "bring back the old design, but keep the product messaging of the new design." The work is task T-DT-13, owned by the Engineering Lead. Its source for the words is `docs/design/mocks/simple-landing.html`, with `docs/design/SIMPLIFY.md` sections 8 and 10; the packet maps them to the old page's sections.

Sections 3, 4, 5 and 13 of this file apply to every word of the website: the fixed strings, the words we do not use, the rules for numbers, and the checklist. The page must not claim more than the app shows.

## 12. Proposed wording changes that need A0's approval

None of these changes a number or a claim. All are for the app.

| # | Today | Proposed | Why | State |
|---|---|---|---|---|
| 1 | "0 of 24 listed rule–coin pairs are evidence-qualified" | "0 of 24 rule–coin pairs passed the test." | Plain words | Open |
| 2 | "1h" | "hourly" | Plain | Open |
| 3 | "Long" with an arrow, on the signal card | Not on the row. "Long only · 1×" is on the evidence screen, in "How this plan did before". | A row reports what the rule saw; it does not instruct | In the mock the founder saw |
| 4 | "Stop hit first · −1.35R after costs" on the card | Not on the row. On the evidence screen: "This time the stop was hit first.", with the R figure in "More about this case". | Progressive disclosure | In the mock the founder saw |
| 5 | Filters "SOL / USD", "BTC / USD", "ETH / USD" | "SOL", "BTC", "ETH" | Every pair is against USD | In the mock the founder saw |
| 6 | "Rule triggered · No edge after costs" in a pill | The same words on one line, with an icon, in bold ink | The words do not change, so ADR 0003 is met as before | In the mock the founder saw |
| 7 | "Evidence-qualified" | Keep for now. Later, consider "Passed the test". | The ADR's term is not a plain one. Changing a grade name is A0's decision. | Open |
| 8 | "Timeout" | "Neither within 24 hours" | Plain | Open |
| 9 | "627 (331 non-overlapping) … train and validation, descriptive only" | "627 past cases, 2020–2025", with the method one tap away | Audit A-10 | Open |
| 10 | "Sign in with Solana" (title and button) | "Sign in with wallet"; Solana named in secondary text | The brief; already in T-DT-05 | Open |

**New strings in the simple screens.** These are not in the app today. QAS should check them before they ship.

"Real history, date hidden"; "How it is scored"; "More about this case"; "Before you start"; "How a paper trade fills"; "Fees and slippage"; "Virtual equity"; "Open paper trades"; "Open any signal and choose a plan to place one."; "Only saves your paper trades."; "Saves your paper trades to your wallet address."; "What happened"; "More"; "Markets"; "This device"; "Clear data"; "Browse signals"; "Virtual money. No deposits, payouts or prizes."; "Paper trades are virtual. No deposits, payouts or prizes."; "Checked on 2,781 past cases, 2020–2025." (the count and the years come from the data); and "Prices are a CoinGecko index, not a price you can trade at.", which is a shorter form of the existing sentence "Prices are CoinGecko aggregated indices across venues, not prices you could trade at."

The exact place of each is in the mocks (`docs/design/mocks/simple-*.html`) and in `docs/design/SIMPLIFY.md` section 8.

## 13. Before any text ships

- [ ] Is the name `tradefolio.fi`, exactly?
- [ ] Does every verdict use one of the four fixed phrases?
- [ ] Is a rule that did not qualify called "Rule triggered", not "signal"?
- [ ] Does every percentage have its count and period beside it?
- [ ] Is the right notice present, once?
- [ ] Are "prediction", "guaranteed" and their relatives absent?
- [ ] Is every number real and the same as the app shows?
- [ ] Sentence case, no exclamation marks, no all-capitals?
- [ ] Does each button say what it does, and is no label used twice on the screen?
- [ ] Would a newcomer understand it without the glossary?
