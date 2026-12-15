# Handoff T-PD-30 (EL2, backend and engine)

Branch `agent/pay`, after merging `main` at `32475c5`. Nothing deployed.

| Commit | Content |
|---|---|
| `e672215` | Findings 2 to 5: engine and paper |
| `2def247` | Finding 1: the restart quote |

**Checks:**
- Backend: tsc exits 0; vitest 380 passed in 21 files.
- Engine: vitest 71 passed; source tsc exits 0.
- There is no lint script.

## Contract for A0 and the app

**Finding 2, loss at the stop.**
- The engine exports `estimateLossAtStop(direction, margin, leverage, referencePrice, stopPrice, costs)`. Use it before the fill, from the latest close. The app should import this same function.
- After the fill, `lossAtStop(position, stop, frictionBps)` gives exactly what settlement books at a stop exit: the stop filled with 15 bps of spread and slippage, plus both fees.
  - The Codex case ($100, 10×, 1% stop) comes to about $14.79 long and $14.9 short.
- **Request:** optional `max_loss_micro_usd` (the plan's limit; a whole number of at least 0). Anything else: `422 INVALID_MAX_LOSS`.
- If the estimate at placement exceeds the limit: `422 PLAN_LOSS_EXCEEDED`.
- If the loss at the stop from the real fill exceeds it, the order is cancelled before opening with `cancel_reason: PLAN_LOSS_EXCEEDED`, and the margin is released.
- **Order view:**
  - `max_loss_micro_usd` echoes the limit (null if none was sent).
  - `loss_at_stop_micro_usd` is the exact figure after the fill, and null before it.
  - The packet named the stored field `max_loss_micro_usd`; it holds the limit, and the computed loss is `loss_at_stop_micro_usd`.
- **Migration `0015_plan_max_loss.sql`:** `orders.max_loss_micro_usd INTEGER`. It is additive and comes after `0014`.

**Finding 3, sizing.**
- `position_notional_micro_usd` before the fill is `margin × L / (1 + fee × L)`, from `positionNotionalMicroUsd`. At $100 and 125× that is $11,111.11.
- After the fill it is quantity × entry price, which matches the formula to within one nano-unit.

**Finding 4, liquidation.**
- Only a 1× long has none. A 1× short liquidates at twice its entry, and that is enforced at placement and at the fill.
- `LIQUIDATED` settles at exactly the rounded liquidation price (`exit_price` = `liquidation_price`), with no further fill cost.
- Stop-first within a bar and the margin cap are unchanged.

**Finding 5, journey figures.**
- `GET /v1/paper/portfolio` gains `journey_stats` with `realized_pnl_micro_usd`, `fees_micro_usd`, `wins`, `losses`, `wins_micro_usd`, `losses_micro_usd` and `largest_loss_micro_usd`.
- `losses_micro_usd` and `largest_loss_micro_usd` are positive magnitudes.
- Wins and losses cover every closed order of the current journey (the account's epoch), not just the listed page.
- Realized P&L and fees come from the journey's ledger: the same figures as the top-level fields, exact even after old rows are pruned.

**Finding 1, the restart quote.**
- The insert of a payable quote and the read that returns one are each a single statement conditioned on two things: no open restart hold, and the journey still being the one after the current commitment.
- If either condition fails, the answer is `409 RESTART_FEE_UNMATCHED` with the held receipt (or `409 CONFLICT` if the journey moved). An outstanding quote is never re-returned while a hold is open.
- The pre-sign check is the app's job (EL3): fetch a fresh challenge just before opening the wallet.

**Contract enums A0 must add:**
- `cancel_reason`: `PLAN_LOSS_EXCEEDED`
- `exit_reason`: `LIQUIDATED` (from T-PD-27)
- error codes: `INVALID_MAX_LOSS`, `PLAN_LOSS_EXCEEDED`

## Tests

**Engine:**
- loss at the stop equals the booked settlement, in the Codex case too
- the $10 limit is refused, and an order is cancelled at the fill when the real fill exceeds the limit
- 125× sizing at $11,111.11
- a 1× short liquidates at 2× entry
- a 125× short exits at exactly the liquidation price
- the old gapped-short ledger test is updated to `LIQUIDATED` at 200 (the loss is still the whole 101 budget)

**Backend API:**
- the Codex $10 limit is refused, long and short
- the booked loss at the stop equals `loss_at_stop_micro_usd`
- the cancel at the fill
- 1× short liquidation
- `journey_stats` reads −$100 after a $200 loss and 100 wins of $1, excluding an earlier journey's order

**Restart quote** (the database is proxied to record the hold mid-request):
- a hold landing before the quote's insert
- a hold landing between the insert and the read

**Mutation checks:** removing either SQL condition fails its own test.
