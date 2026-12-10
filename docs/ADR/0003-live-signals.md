# ADR 0003 — Live signals that users act on elsewhere

**Status: DIRECTION SET by the founder, 2026-12-10 ~08:40 UTC. Amended ~08:45 UTC by [ADR 0004](0004-in-app-swap.md): users may now swap spot in-app from their own wallet; the "never executes a trade" lines below are superseded for spot swaps.** Founder's words, in substance: users get real-time signals based on historical data and past indicators, see them on screen and place trades in other applications; Settings shows connections to other trading apps as "coming soon". The strategy below is A0's implementation of that direction. Points marked **A0 default** are A0's choices; the founder may override them.

## 1. What changes and what does not

| | Before | Now |
|---|---|---|
| Product framing | Paper-trading research app | Live signal app with research, history challenges and paper trading |
| Signals | Recorded in an audit log; shown only once evidence-qualified | Live rule triggers shown on Discover as they happen, each with its tested evidence |
| User's trading | Paper only, inside the app | Paper inside the app; real trades are placed by the user **in other apps**, at their own discretion |
| Execution, custody, brokerage, deposits | None | **Still none.** tradefolio.fi never places, routes or signs a trade. The wallet is used only for sign-in. |
| Methodology | ADR 0002: 8 fixed rules, locked test, SOL/BTC/ETH | **Unchanged.** Signals are live triggers of exactly those rules. |

## 2. What a signal is

A signal is one of the eight ADR 0002 rules firing on a just-completed hourly candle for SOL, BTC or ETH. The backend checks all 24 rule-asset pairs after each hourly ingest (cron at :05), using the same TypeScript engine as the evaluation.

Each signal shows:
- **Asset, rule name, direction (long only)**, trigger time (hourly close, UTC and local).
- **The tested trade plan:** reference entry = next hourly open, stop and target as percentages of entry, 24-hour time limit. Prices are shown as levels relative to the reference entry, because the user's own fill elsewhere will differ.
- **Its evidence grade from the locked test**, always visible on the card:
  - **Evidence-qualified**: the rule passed the ADR 0002 publication bar for this asset.
  - **No edge after costs**: tested, did not pass.
  - **Insufficient evidence**: too few trades or incomplete data.
  - **Evaluation pending**: only until the locked run finishes.
- **The historical outcome mix**: target first / stop first / timeout, trade count, net result after modelled costs, uncertainty range, test period. Never a single "win probability", never the word "prediction".
- **Indicator context** (descriptive, see §4).
- **Its live forward record**: every signal is stored append-only with a hash at publication and resolved later as target, stop or timeout from real subsequent candles, losses included. This forward track record is shown per rule and cannot be edited.

**A0 default: rules that failed the test are still shown live, but never as plain "signals".** They read "Rule triggered · No edge after costs", in neutral styling, sorted below evidence-qualified ones, and are off by default in notifications. Rationale: the founder wants signals visible; V4 forbids presenting unvalidated signals as validated. Hiding failed rules entirely is the stricter alternative; it may leave the feed empty most of the time.

## 2a. Signals only when the historical condition occurs (founder direction, 2026-12-10 ~09:45 UTC)

The app does not give a trade every minute or every hour. A signal exists **only** when a rule's exact historical condition reappears on a completed hourly candle. The hourly check is just when we look; most hours produce no signal.

- **Event-driven only:** no time-based, scheduled or "trade of the hour" signals, and no filler when nothing triggers. An empty feed shows "No setups right now. We only show one when a tested condition appears."
- **No repeats:** while a signal for the same rule and coin is still open (up to 24 h to resolve, 26 h reservation as in the ADR 0002 test), new triggers of that rule on that coin are not new signals.
- **One card per condition:** a rule's two stop/target variants (-1 and -2) fire on the same condition and are shown as one signal with two plan options, not two signals. The backend still records both setups.
- **Every signal shows its history:** how many times this condition occurred in 2020-04 to 2025-07 (n) and what happened after (outcome mix, the "Not a forecast" band, the evidence grade).

Measured from `research/evidence/*.json` (development history, 1,905 days, no-repeat rule applied): any rule on one coin about **0.5 signals per day** (SOL 0.48, BTC 0.49, ETH 0.51), so roughly 1.5 per day across the three coins. Per rule and coin, about 0.6–2.9 per week (R168 rarest, B24 most frequent). These are past frequencies, not a promise about future ones.

## 3. "Real time", stated honestly

- Signals come from **hourly** candles. A signal appears about 5–10 minutes after the hourly close (ingest at :05, then the check). This is not tick-level trading.
- The live price on charts updates every 60 seconds from CoinGecko and is labelled with its age; it is never used for signal decisions.
- The tested plan enters one hour after the close (ADR 0002 publication-lag rule). A user who trades immediately elsewhere is not doing what was tested; the card says so.
- If data is stale or a bar is missing or flat, no signal is produced and the feed shows the stale state.

## 4. "Aggregating all past indicators"

- **P0: indicator context panel, descriptive only.** For each signal: RSI(14), ATR(14) as % of price, price versus 24h/72h/168h mean, 24h realized volatility, and each value's percentile against the asset's own history. All causal, computed from completed bars only. They explain the market state; they do not change the signal and are not combined into a score.
- **Not in P0: a combined indicator score or model.** Combining indicators into one score is a new strategy. It would need its own predeclared rules, its own sealed test and founder approval (a future ADR), or it would be untested curve-fitting presented as a signal. It fits V4's planned Pro tier ("advanced indicator combinations") and is listed as P1.

## 5. Notifications (the Seeker-specific feature)

Opt-in local notifications: the user picks assets and whether to include only evidence-qualified rules (default) or all triggers. A notification deep-links to the signal card. No urgency language, no countdowns, no sound by default.

## 6. "Connect trading apps — coming soon" in Settings

- One section in Profile → Settings: "Connect your trading apps", with the status **Coming soon** and one sentence on what it will do (read-only import of positions to compare with signals). Disabled, not tappable as if it works.
- **A0 default: no third-party exchange or wallet names or logos** in this section, because showing them implies a partnership tradefolio.fi does not have. Generic categories only ("Exchanges", "Wallets", "Brokers").
- No waitlist email capture (V4 §9A: only with a real consent and storage path). No payment UI.

## 7. Wording and risk notices (apply everywhere: app, landing page, README, demo)

- Every signal card and the signal detail show: "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps."
- Banned words in product copy: prediction, guaranteed, sure, win rate without its sample and interval, profit promises.
- The existing "paper trading only" notices change to: "No trading happens in tradefolio.fi. Paper trades are virtual."

## 8. Risks the founder should know

- **Regulation (not legal advice; A0 is not a lawyer).** Publishing trading signals to the public can count as investment advice or require a licence in some countries. The hackathon demo is low risk; before a public launch the founder should get advice for the target markets. The design above keeps signals general (same for every user), never personalised, and never executes.
- **Most likely outcome of the locked test is "No edge" for most rules** (ADR 0002 §4). A signal feed of mostly "No edge after costs" is honest and still useful (live charts, context, track record), but it is not a feed of winning trades. No result will be invented to fill it.
- **Hackathon fit:** the track requires CoinGecko at the core and a real Seeker app with wallet connect and sign; both stay. Judges may ask about advice and execution; the answer is in §1 and §7.

## 9. Work this creates

| Task | Owner | Notes |
|---|---|---|
| Contract v0.3: signals gain rule id, evidence grade, outcome summary, indicator context; feed filters | A0 | additive |
| T-A4-03: live signal job on the hourly cron, append-only records, forward resolution, signals API | A4 Sonnet, Codex review | needs T-A3-02 engine |
| T-A3-05: causal indicator context values and their historical percentiles | A3 Codex | engine extension |
| T-A7-03 addendum: signal card, signal detail, grades, notification settings, "coming soon" connections | A7 Opus (running) | design only |
| T-A5-02: wiring, notifications, plain-language wallet errors | A5 Sonnet | |
| T-A7-04: landing page copy for live signals and the new notices | A7 Opus | after T-A7-03 |
