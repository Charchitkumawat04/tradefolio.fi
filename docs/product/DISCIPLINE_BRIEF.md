# Product brief: the discipline system (founder, 2026-12-15)

This records the founder's direction of 2026-12-15 in plain terms. It is the source for tasks T-PD-01 to T-PD-04.

## What the product is for

A trader who scalps SOL, BTC and ETH writes down their own setup, is held to it before each trade, and gets objective feedback on whether each trade followed that setup. The app is their trading diary.

## Paid and free

- **Paid, 12 US dollars a month** (the founder first said 5, then set 12 on 2026-12-15): the trading plan, the pre-trade check and the diary. Paid as 12 USDC on Solana. No automatic renewal: 30 days per payment.
- **Free:** everything else (signals with their evidence, history challenges, paper trading).
- Payment goes to a Solana wallet the founder named. The address lives only in the backend's configuration, never in a committed file.
- Founder decision 2026-12-15: payments ship in the submission even if the security review has not passed by then. The review still runs and its findings go to the founder before release.

## The trading plan holds

Capital to trade; monthly target in per cent; margin mode; what is available to trade and what is kept back; target leverage; size per trade, as margin deployed in US dollars; stop-loss and take-profit configuration; the maximum trades in a day, kept strictly; the most the trader will lose on one trade, in dollars and as a share of capital; the best times to trade each asset and market; and the trader's own written rules.

## Paper capital

The user picks their paper trading capital once and commits it with their wallet in an on-chain memo transaction (no money is sent; Solana charges its network fee). After that it is fixed: no change, no quiet reset.

**Kill switch (founder, 2026-12-15).** The user can end the current journey and restart. It is the only way to start over. It closes the current paper account, keeps that journey's diary and results as read-only history, and requires a new capital commitment in a new on-chain memo transaction. Journeys are numbered, and the number is always shown, so a restart is a recorded decision and never a way to hide a result.

## The eight paradoxes the app should help with

| # | Paradox | What the app should do |
|---|---|---|
| 1 | Being wrong | Make cutting a loss the default; treat a single result as noise and discipline as the system |
| 2 | Effort | Trade less; a daily limit that holds |
| 3 | Success | Profit and loss are noise; consistent testing of a predefined setup is the signal |
| 4 | Process over outcome | Judge the decision with what was known at entry. A good trade can lose. A bad trade that profits is still a bad trade |
| 5 | Learning by experience | Every trade is a data point; constant objective feedback; the edge is continuous verification |
| 6 | Knowledge and complexity | More information only when it improves decisions on unseen data; do not mix many indicators |
| 7 | Historical probability | An edge is a hypothesis that needs verifying in real time |
| 8 | Discipline | Decide before the emotional moment; reduce the need for willpower |

## Objective feedback from a model (later)

The founder will supply an OpenAI API key and has supplied a coach prompt. The coach grades decision quality separately from outcome, uses only what was known at entry, and never invents statistics. The key lives only in the backend's secret store.

## Limits that stay

- The app never promises profit and never calls a historical share a prediction. Today's research result stands: 0 of 24 rule–coin pairs passed the test after costs.
- "Historical research, not financial advice." stays on every signal.
- Arithmetic about the user's own plan is shown as fact, not as advice.

## Not in the 2026-12-15 build

- **A 15-minute timeframe.** Data, rules, research and paper fills are hourly today.
- **The model-written coach.**
- **Importing trades from an exchange.**
- **Leverage in the paper engine.** The plan records leverage; paper trades stay unleveraged.
