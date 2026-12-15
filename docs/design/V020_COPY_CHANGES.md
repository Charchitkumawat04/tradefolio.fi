# Version 0.2.0: sentences that payments and the on-chain commitment make untrue

Task T-PD-06. For the engineers who apply it and for QAS, who checks the truth of each replacement.

Version 0.2.0 adds three things a wallet can be asked to do beyond signing in:

1. **Pay** 12 USDC for 30 days of the plan and diary. A real transfer, approved in the user's wallet, with no automatic renewal.
2. **Commit paper capital.** A real Solana transaction that carries a note. It sends no money to anyone and costs Solana's network fee.
3. **Use the kill switch.** The same kind of note again, for the next journey.

So any sentence that says the product is free, that nothing is for sale, that no real money is involved, that a wallet "only" saves paper trades, or that "signing" approves no transaction is now untrue or incomplete. Any sentence about resetting the paper portfolio is untrue: the reset is gone.

**Sources read.** Website: `web/index.html` on `main` at `9c9b2b6` (306 lines). App: `mobile/src` on `agent/mobile` at `b69b5f7`, read-only. Line numbers are from those two commits.

**What every replacement keeps.** Signals, their evidence, history challenges and paper trading are free. The plan and diary cost 12 USDC for 30 days with no automatic renewal. Signing in moves no funds. The capital commitment is a real transaction that sends no money to anyone and costs Solana's network fee. tradefolio.fi never holds user funds and never signs for the user. Paper trades are virtual, with no deposits, payouts or prizes. Nothing promises profit: the diary judges whether a trade followed the plan.

---

## 1. Website

File: `web/index.html`.

### 1.1 Sentences to replace

| # | Line | Today | Why it is no longer true | Replacement |
|---|---|---|---|---|
| W1 | 7 | `<meta name="description">` "… after costs. Free Android app. Paper trades are virtual. Historical research, not financial advice." | "Free Android app" covers the whole app; part of it is now paid | "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs. Signals and paper trading are free; a trading plan and diary cost 12 USDC for 30 days. Paper trades are virtual. Historical research, not financial advice." |
| W2 | 15 | `og:description` "… after costs. Free Android app. Paper trades are virtual." | The same | "Live signals for SOL, BTC and ETH, each checked against five years of hourly prices, after costs. Signals and paper trading are free. Paper trades are virtual." |
| W3 | 109 | Hero note: "Free. No trading happens in the app. Paper trades are virtual." | "Free." with no limit is untrue | "Free: signals, challenges and paper trading. Paper trades are virtual." |
| W4 | 152 | Step 3 title: "You practise without money" | Starting a paper portfolio now needs a Solana transaction, which costs a network fee in SOL. Nothing practised with is money, but "without money" no longer holds for the whole step | "You practise with virtual money" |
| W5 | 152 | Step 3 text: "History challenges and paper trades. Virtual only: no deposits, payouts or prizes." | Still true. Shortened only to pay for W4 in the word count; "virtual" is now in the title | "History challenges and paper trades. No deposits, payouts or prizes." |
| W6 | 181 | Heading: "Practise without money." | As W4 | "Practise with virtual money." (the two spans become "Practise" and "with virtual money.") |
| W7 | 182 | "History challenges and paper trades, virtual only: no deposits, payouts or prizes." | Still true. Shortened as W5 | "History challenges and paper trades: no deposits, payouts or prizes." |
| W8 | 209–210 | "Is it free?" / "Yes. Nothing is for sale, and risk and cost information is never behind a paywall." | Something is for sale | Section 1.3 |
| W9 | 217–218 | "Does it hold my money?" / "No. It never holds funds and never signs for you. An in-app swap is planned but switched off in this version until its security review is complete." | Still true, but silent about the one case where the user's money does go to tradefolio.fi: the payment | "No. It never holds your funds and never signs for you. If you buy the plan and diary, 12 USDC goes from your wallet to tradefolio.fi in one payment that you approve in your own wallet. Nothing renews by itself. An in-app swap is planned but switched off in this version until its security review is complete." |
| W10 | 221–222 | "Do I need to sign in?" / "Only for the paper portfolio. … The paper portfolio needs a sign-in with a Solana wallet, which saves your paper trades to your wallet address. Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." | The plan and diary also need a sign-in. "Signing" with no object now reads as every signature, and two of them do approve a transaction | "Only for the paper portfolio and for the plan and diary. Browsing signals and playing history challenges work without signing in. You sign in with a Solana wallet, which saves your paper trades to your wallet address. Signing in moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." |
| W11 | 252 | "Free APK for Android phones and the Solana Seeker. Version 0.1.3, 48.6 MB." | The download is free, but "Free APK" beside a paid feature reads as "free app". The version and size change | "APK for Android phones and the Solana Seeker. Version {VERSION}, {SIZE} MB." |

### 1.2 Checked and still true: no change

| Line | Sentence | Why it stands |
|---|---|---|
| 22 | `twitter:description` | Does not say free |
| 119, 128, 168 | The full notice, ending "You decide and trade at your own risk in other apps." | No real trade happens in the app; the swap is off |
| 213–214 | "Is this financial advice?" / "… It never places, routes or signs a trade for you. …" | True: the payment and the note are not trades, and the user's wallet signs them, not tradefolio.fi |
| 225–226 | "How does a paper trade fill?" / "… Paper trades are virtual: no deposits, payouts or prizes." | True. The commitment is not a deposit: it sends no money |
| 294 | Footer: "Past results don't guarantee future results. Data provided by CoinGecko." | Unchanged |
| 297 | Footer link "Pricing" to `#pricing` | Still opens "Is it free?", which now gives the price |

### 1.3 What changes on the page for v0.2.0

**The new "Is it free?" answer** (the question and the `#pricing` anchor stay):

> Partly. Signals and their evidence, history challenges and paper trading are free. The trading plan, the check before each paper trade and the diary cost 12 USDC for 30 days, paid from your own Solana wallet, with no automatic renewal. The diary records whether each trade followed your plan; it does not make a trade profitable. Risk and cost information is never behind the paywall.

**One new question**, placed after "Do I need to sign in?":

> **What is the capital commitment?**
>
> Before your first paper trade you choose your virtual starting capital once, and your wallet writes it in a public note on Solana. This is a real transaction: it sends no money to anyone and costs Solana's small network fee, paid in SOL. The amount can never be changed or reset. The only way to start over is the kill switch, which ends that journey, keeps its record and starts a new numbered one with a new note.

**Placeholders left for A0** (values exist only when the 0.2.0 file is built):

| Placeholder | Lines | Today |
|---|---|---|
| `{VERSION}` | 252, 258 | "0.1.3", "(v0.1.3)" |
| `{SIZE}` | 252 | "48.6" |
| The download address | 107, 254 | `…/releases/download/v0.1.3-hackathon/tradefolio-fi.apk` |
| `{APK_SHA256}` | 259 | the 0.1.3 hash |
| The signing certificate hash | 263 | Unchanged if the same key signs 0.2.0; A0 confirms |
| `{UPDATED}` | 301 | "13 Dec 2026", in both the text and the `datetime` |

**Word count.** The page stands at 319 words by the Engineering Lead's count in `docs/handoffs/T-DT-13.md` (FAQ closed, summaries counted, notices and hashes left out). Limit 320.

| Change | Words before | Words after | Difference |
|---|---|---|---|
| W3 hero note | 11 | 10 | −1 |
| W4 step title | 4 | 5 | +1 |
| W5 step text | 12 | 10 | −2 |
| W6 heading | 3 | 4 | +1 |
| W7 lead | 12 | 10 | −2 |
| W11 download line | 13 | 12 | −1 |
| New question's summary | 0 | 5 | +5 |
| FAQ answers (closed, not counted) | | | 0 |
| **Total** | | | **+1, to 320** |

This is my arithmetic on the sentences, not a count in the browser. The engineer who applies it must count again by the same method; if it comes out above 320, drop "Paper trades are virtual." from W3 (−4), since both practice sections still say it.

**Three things on the page that are not sentences but will be out of date:**

1. The screenshots (`/screens/discover.png`, `/screens/detail.png`, `/screens/challenge-card.png`) show version 0.1.3, which has three tabs. Version 0.2.0 has four. Their alt texts describe what is in the pictures and stay true of the pictures.
2. The visible page never names the plan and diary outside the FAQ. A visitor learns that part of the app is paid from the hero note's list of what is free and from "Is it free?". That fits the 320-word limit; it is a choice A0 should know about.
3. The price is written on the page as "12 USDC". The app reads its price from the backend. If the price changes, W1, W9 and the "Is it free?" answer must change with it.

---

## 2. App

Folder: `mobile/src` on `agent/mobile`. Paths below are from `mobile/src/`.

### 2.1 Sentences to replace

| # | File and line | Today | Why it is no longer true | Replacement |
|---|---|---|---|---|
| A1 | `features/auth/sign-in-copy.ts:9` (`noFunds`, shown under every sign-in button) | "Signing moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." | "Signing" with no object now covers the payment and the commitment, which are transactions | "Signing in moves no funds and approves no transaction, and tradefolio.fi never asks for a seed phrase." |
| A2 | `features/signals/signal-screen.tsx:339` (accessibility hint) | "Connects your wallet and signs in. Signing moves no funds." | As A1 | "Connects your wallet and signs in. Signing in moves no funds." |
| A3 | `features/profile/profile-screen.tsx:91` | "A wallet only saves your paper trades: no seed phrase, and signing in moves no funds." | "only" is untrue: the wallet now also commits the paper capital and can pay for the plan and diary | "A wallet saves your paper trades, sets your paper capital and pays for the plan and diary if you choose them. No seed phrase, and signing in moves no funds." |
| A4 | `features/profile/profile-screen.tsx:83` | "Sign in to save paper trades to your address. Optional." | Incomplete: the plan and diary need the same sign-in | "Sign in to save paper trades to your address and to use the plan and diary. Optional." |
| A5 | `features/paper/paper-screen.tsx:87–88` | "Virtual orders fill at the next completed hourly bar, with fees and slippage modelled. No real money is ever involved." | The commitment costs Solana's network fee, which is real SOL | "Virtual orders fill at the next completed hourly bar, with fees and slippage modelled. Paper trades are virtual: no deposits, payouts or prizes. Setting your starting capital costs Solana's small network fee and sends no money to anyone." |
| A6 | `features/paper/paper-screen.tsx:34` | "Paper trades are saved to your wallet address, so your virtual portfolio is there next time." | Still true, but signing in is no longer enough to start: the capital must be committed | "Paper trades are saved to your wallet address, so your virtual portfolio is there next time. You choose your starting capital once, in a note your wallet writes on Solana." |
| A7 | `features/paper/paper-screen.tsx:107` | "Resetting the portfolio will always ask you to confirm first." | There is no reset. The backend refuses it | "To start over, use the kill switch in Profile. It ends this journey and keeps it on the record." |
| A8 | `features/paper/paper-screen.tsx:142–146` | Alert "Reset paper portfolio?" / "This sets your virtual cash back to $… and cancels any pending or open paper order. Your past trades stay in the record. Nothing real is affected." / "Reset" | There is no reset | Remove the alert. The kill switch screen replaces it (`PLAN_DIARY.md` (j).2) |
| A9 | `features/paper/paper-screen.tsx:172` and `:195` | "Could not reset" / "Reset portfolio", "Reset portfolio · wait 12s" | There is no reset | Remove both. In their place the line of A7 (`PLAN_DIARY.md` (f).4) |
| A10 | `features/data/error-text.ts:18` | "Not enough virtual cash for this order. Try a smaller amount or reset the portfolio." | There is no reset | "Not enough virtual cash for this order. Try a smaller amount." |
| A11 | `features/profile/profile-screen.tsx:45` ("Clear local data?" alert) | "This removes your preferences, challenge history and onboarding progress from this device and signs you out of tradefolio.fi. Your paper portfolio stays saved to your wallet address. A connected wallet stays connected until you disconnect it. This also deletes your plan and your diary from this phone." | Incomplete: someone who has paid needs to know the payment is not lost, and that the journey record is not erased | The same text, with this added at the end: "Your access to the plan and diary, your journey numbers and their final figures stay with your wallet." |
| A12 | `features/profile/methodology-screen.tsx:34` ("Limits") | "Paper trading by default. Optional spot swap from your own wallet is coming soon. Prices are aggregated indices, …" | Incomplete: it lists what touches a real wallet and leaves out the two things that now do | "Paper trading by default. Two things use your real wallet: setting your paper capital, a note on Solana that sends no money and costs its network fee; and, if you choose it, the payment for 30 days of the plan and diary. Optional spot swap from your own wallet is coming soon. Prices are aggregated indices, …" (the rest unchanged) |

No price is written into any app string: the app shows the backend's amount (`PLAN_DIARY.md` (e)).

### 2.2 One string that is true today and should change with the backend, not before

| File and line | Today | Note |
|---|---|---|
| `features/auth/sign-in.ts:30` (`SIWS_STATEMENT`, the text the wallet shows at sign-in) | "Sign in to tradefolio.fi. This is a paper-trading app: signing does not move funds or approve a transaction." | It is true of the sign-in, which is the only place it is shown. "This is a paper-trading app" is now incomplete. The string is pinned to the backend's own copy, and sign-in breaks if only one side changes. **Leave it for 0.2.0.** When both sides can change in one release: "Sign in to tradefolio.fi. Signing in does not move funds or approve a transaction." |

### 2.3 Checked and still true: no change

| File and line | Sentence | Why it stands |
|---|---|---|
| `features/signals/signal-types.ts:14` | The full notice | No real trade happens in the app |
| `features/signals/signal-screen.tsx:315` | "Sign in with your wallet to save a paper trade. Virtual money only." | True |
| `features/paper/paper-order-card.tsx:72`, `:100` | "… sign in so it is saved to your wallet address." / "Virtual money only. The order stays pending …" | True |
| `features/paper/paper-screen.tsx:84` | "Practise with virtual money." | True |
| `features/paper/paper-screen.tsx:201` | "Paper trading is virtual: orders fill at the next hourly open …" | True |
| `features/play/challenge-card.tsx:158` | "… No stakes, no points." | True: challenges need no wallet |
| `features/onboarding/onboarding-screen.tsx:77` | "… Practise with paper trades; you decide what to do in your own apps." | True |
| `features/profile/about-line.ts` | "tradefolio.fi v0.2.0 · paper trading by default" | True |
| `features/profile/roadmap.ts:40` | "Spot swaps from your own wallet, signed by you. It is in security review and switched off." | True |
| `features/auth/sign-in-copy.ts:7` | "Your Solana wallet signs a one-time message to prove the address is yours." | True of sign-in |
| `features/discipline/plan-screen.tsx:375` | "Saved on this phone only. Nothing here is sent to our server." | True while the plan stays on the phone |
| `features/discipline/paywall.tsx:71`, `:74` | "It does not make a trade profitable. …" / "Free, with or without this: signals and their evidence, history challenges and paper trading." | True |
| `features/profile/licences.ts` | The list of bundled software | No sentence in it is about money. See limitation 3 below |

`mobile/app.json` has a name and a version and no description. No store listing file exists in the repository.

---

## 3. Limitations

1. I read the app at `b69b5f7`. Screens for the payment, the commitment and the kill switch were not in that tree yet; their strings come from `PLAN_DIARY.md` and were not checked here.
2. Line numbers move as the engineers commit. Each row quotes the sentence so that it can be found by its words.
3. The Licences screen lists what ships in the build. If the payment code adds a library, the list needs it; I cannot see that from here.
4. The website word count is arithmetic on the changed sentences, starting from the Engineering Lead's 319. Nobody has counted the changed page in a browser.
5. `PLAN_DIARY.md` quoted the old sign-in sentence in (e).1; it now reads "Signing in moves no funds …", to match A1.
6. Refunds are not mentioned in any replacement: there is still no founder decision.
