# T-PD-30 · Fix the P1 findings of `docs/reviews/qa/T-PD-FINAL.md`

Hard stop 01:25 IST. Read the report first; finding numbers below are its numbers. Each owner commits, runs tsc / lint / vitest, and reports one line starting with FIXED and the sha.

## Shared contract (so app and backend agree)

**Sizing (finding 3).** One rule everywhere: `margin_usd` is what leaves the paper balance. Entry fee is paid out of margin. `notional = (margin − entry_fee) × leverage`, with `entry_fee = notional × fee_rate`, so `notional = margin × leverage / (1 + fee_rate × leverage)`. Ticket, fill, fees, loss at stop and liquidation all use this notional. Total loss including all fees never exceeds margin.

**Loss at stop (finding 2).** `loss_at_stop = notional × stop_distance (side-aware, with the configured slippage and spread the engine applies) + entry_fee + exit_fee`. The plan check uses this number on both app and server. The server stores it on the order as `max_loss_micro_usd` and cancels the order before opening (reason `PLAN_LOSS_EXCEEDED`) if the loss at the stop computed from the real fill exceeds the plan's limit sent with the order.

**Liquidation (finding 4).** Only a 1× long has none. A short at 1× liquidates at 2× entry. `LIQUIDATED` settles at exactly the rounded liquidation price with no further price adjustment. Stop first inside a bar stays. Margin cap stays.

**Journey figures (finding 5).** `GET /v1/paper` (the existing portfolio snapshot) gains `journey_stats`: `realized_pnl_micro_usd`, `wins_micro_usd`, `losses_micro_usd`, `wins`, `losses`, `largest_loss_micro_usd`, `fees_micro_usd`, computed over every order of the wallet's current journey, in the same snapshot.

## EL2 (`agent/pay`): backend and engine
Findings 2 (server), 3 (engine, server), 4 (engine), 5 (server), and 1 (server): issue and return a payable restart quote only in a statement conditioned on no open hold and the current journey, including the re-return of an outstanding quote; otherwise answer the held receipt. Tests for each, including Codex's cases: $100 margin 10× 1% stop against a $10 limit is refused; 125× sizing; 1× short liquidation; 125× short exit price; $200 loss then 100 $1 wins gives −$100.

## EL (`agent/mobile`): app
Findings 2 (same loss formula in `discipline/check.ts` and the ticket; shared helper), 3 (ticket and cards; leverage 1 to 125 shown everywhere, default 1 only when missing), 4 (ticket and notification wording), 5 (ring and stat cards read `journey_stats`; fall back to "—" if absent, never to a partial sum). Also merge `agent/design` (T-PD-29 `8d87808`).

## EL3 (`agent/pay-mobile`): app
Finding 1 (app): immediately before opening the wallet for a paid restart, fetch a fresh challenge; if it answers `RESTART_FEE_UNMATCHED`, or its nonce or terms differ from what the user reviewed, do not open the wallet: show the held receipt or the review again. Never sign a cached note.
Finding 7: coach consent is stored per signed-in wallet and disclosure version; the chat is cleared when the wallet changes; the sheet text becomes exactly: "Your messages in this chat and your last 30 paper trades are sent to OpenAI to write the reply. Continue?" The first assistant message becomes exactly: "I read your paper trades. Before any feedback I ask a few exact questions. Which trade do you want to look at?"

## Not in this packet
Finding 6 (coach output enforcement). The coach stays switched off: no key is set. A0 tells the founder.
