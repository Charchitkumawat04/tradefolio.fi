# T-PD-16: paper trade without a live signal

Found on the founder's phone, 2026-12-15 14:05 IST. After paying 12 USDC and saving a plan, the user cannot place a paper trade: every signal on Discover is resolved ("This signal is over"), and the only entry to a paper trade is a current signal. Signals are event-driven and can be days apart. A paying user has nothing to check and nothing for the diary.

Owner: EL3, `agent/pay-mobile` (merge `agent/mobile` first to get the current app). Time box: 60 minutes. App only. The backend already accepts it: `OrderRequest.setup_id` is nullable (`contracts/openapi.yaml`).

## What to build

A "New paper trade" screen, route `/play/new-trade`.

- Entry points: a primary button "New paper trade" on the Paper portfolio screen; the Diary's next-step line when there is a plan and no trades; the "This signal is over" panel (secondary action beside the current-signals link).
- Fields:
  - Market: SOL, BTC, ETH (segmented). Default: the first market the plan allows; without a plan, SOL.
  - Direction: Long only, shown as fixed text "Long, 1×" (the paper engine is long, 1×).
  - Size in virtual USD. Default from the plan's size when a plan exists.
  - Stop %, Target %. Default stop from the plan when it has one.
  - Time limit in hours, 1 to 720, default 24.
- Summary before the button, same sentences the signal order card uses: fills at the next hourly open plus modelled slippage; fees on both sides; virtual money.
- A notice directly above the button, always visible: "Your own idea, not a tradefolio.fi signal. No rule was tested for it. Paper trading uses virtual money."
- Button: "Place paper trade". It goes through exactly the same path as a signal order: capital committed check, the plan check when the subscription is active and a plan is saved (same blocking and same wording), idempotency key, same error handling. `setup_id: null`.
- Prices: compute `sl_price` and `tp_price` from the last usable hourly close for that market, the same reference the signal card shows, and say so: "Levels are set from the last hourly close, $X. Your fill will differ."
- After placing: go to the Paper portfolio with the pending order visible.
- Diary: a trade with no signal shows "Own idea" where a signal trade shows the rule name. Plan-followed grading works the same.

## Not in scope

Shorts, leverage, limit orders, editing an order, any suggestion of what to trade. No profit language. No refund sentence.

## Done means

tsc 0, lint 0, vitest 0 with counts; tests for the price maths, the plan check path with `setup_id: null`, and the copy; handoff in `docs/handoffs/T-PD-16.md`; one line back to A0 with the head commit.
