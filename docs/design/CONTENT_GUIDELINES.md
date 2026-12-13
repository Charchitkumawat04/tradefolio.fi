# CONTENT_GUIDELINES.md: how tradefolio.fi writes

Direction: **Checked**. Owner: DL. Task T-DT-03, Part B, 2026-12-13.

These rules cover every word a user reads, in the app and on the website. Looks are in `DESIGN.md`. Brand character is in `BRAND.md`. Product facts, and the notices that must appear, are in `PRODUCT.md`, `AGENTS.md` rule 11 and ADR 0003.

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

## 2. Two voices

The product has two speakers (`DESIGN.md` section 1). They are written differently as well as drawn differently.

| | The rule (serif) | The check (pencil blue) |
|---|---|---|
| Who | A trading rule, a market event, or the user's answer | tradefolio.fi |
| Says | What happened, or what is claimed | What the history shows about it |
| Tense | Past for the event, present for the claim | Past |
| Form | A full sentence, with a full stop | A verdict, then one or two full sentences |
| Example | "Price broke above its 24h high." "The rule says go long." "You said: up." | "No edge after costs" "Checked on 2,781 past cases, 2020–2025. This time the stop was hit first." |

- **The rule never sounds certain on our behalf.** It is always reported: "The rule says…", never "Go long".
- **The check never predicts.** It reports the record and what happened this time. It does not say what will happen or what to do.
- Everything else (buttons, labels, settings, errors) is the neutral system voice: short, literal, no opinion.

## 3. Wording that is fixed

These strings are set by `PRODUCT.md`, `AGENTS.md` or an ADR. Do not reword, shorten or translate them without A0's approval.

### 3.1 The name

`tradefolio.fi`, lower case, with `.fi`, everywhere, including the start of a sentence.

### 3.2 The four verdicts

From ADR 0003 §2 and `mobile/src/features/signals/signal-types.ts:22-58`.

| Grade | First line (kind) | Verdict | Read out as | Mark |
|---|---|---|---|---|
| `EVIDENCE_QUALIFIED` | Signal | Evidence-qualified | "Signal · Evidence-qualified" | Tick |
| `PENDING` | Rule triggered | Evaluation pending | "Rule triggered · Evaluation pending" | Clock |
| `INSUFFICIENT_EVIDENCE` | Rule triggered | Not enough history to judge | "Rule triggered · Not enough history to judge" | Dash |
| `NO_EDGE` | Rule triggered | No edge after costs | "Rule triggered · No edge after costs" | Cross |

- **Only an evidence-qualified rule carries the label "Signal".** The other three are labelled "Rule triggered". This is the product's central honesty rule: a rule that failed the test is never presented as a plain signal.
- In running text the feed as a whole may be called "signals", as ADR 0003 and the landing page do, but only when the same sentence says they are checked: "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs." Never "signals" alone as a promise.
- The first line and the verdict are one phrase with the " · " separator for a screen reader, even where they are set on two lines.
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
| buy, sell, enter now, as an instruction from us | We never advise | "The rule says go long." |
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
- Line length on the website: about 70 characters at most.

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

- **One message:** "Question every trading edge." One action: "Download for Android".
- **Lead with what the user gets**, not how it is built. "Each signal is checked against five years of hourly prices" comes before any mention of the API, the Worker or the engine.
- **State the main finding as plainly as the app does:** "0 of 24 rule–coin pairs passed the test." It is the most credible thing on the page.
- **The page must not claim more than the app shows.** Check every sentence about verdicts, samples and percentages against the current build (reviewer notes M1 and M2).
- **Nothing is for sale**, so there is no pricing section. One FAQ answer: "Is it free?" "Yes. Nothing is for sale."
- **An FAQ answer's first sentence is the answer.** Detail follows.
- **Screenshot alt text** says what the screen shows and its key sentence: "Discover screen: ETH / USD, rule triggered, no edge after costs, checked on 2,781 past cases." Never "screenshot".
- Keep, once each: the landing notice, the research limits, both SHA-256 values with how to check them, the paper-only statement.

## 12. Proposed wording changes that need A0's approval

None of these changes a number or a claim. Items 1 to 6 are in the approved Checked mock; items 7 to 10 are new here.

| # | Today | Proposed | Why |
|---|---|---|---|
| 1 | "0 of 24 listed rule–coin pairs are evidence-qualified" | "0 of 24 rule–coin pairs passed the test." | Plain words; the website already says "passed the locked test" |
| 2 | "1h" | "hourly" | Plain |
| 3 | "Long" with an arrow | "The rule says go long." | A reported claim, not an instruction |
| 4 | "Stop hit first · −1.35R after costs" on the card | "This time the stop was hit first." The R figure moves to the evidence screen. | Progressive disclosure |
| 5 | Filters "SOL / USD", "BTC / USD", "ETH / USD" | "SOL", "BTC", "ETH" | Every pair is against USD |
| 6 | "Rule triggered · No edge after costs" on one line | The same words on two lines, one phrase for a screen reader | **Still open from Part A: A0 to confirm this satisfies ADR 0003** |
| 7 | "Evidence-qualified" | Keep for now. Later, consider "Passed the test". | "Evidence-qualified" is the ADR's term but not a plain one. Changing a grade name is A0's decision. |
| 8 | "Timeout" | "Neither within 24 hours" | Plain |
| 9 | "627 (331 non-overlapping) … train and validation, descriptive only" | "627 past cases, 2020–2025", with the method one tap away | Audit A-10 |
| 10 | "Sign in with Solana" (title and button) | "Sign in with wallet"; Solana named in secondary text | The brief; already in T-DT-05 |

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
