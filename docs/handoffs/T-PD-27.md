# Handoff T-PD-27 (backend): leveraged paper long and short; diary coach endpoint

Owner: EL2. Branch `agent/pay`, after merging `main` at `d8a3750`. 2026-12-15, finished 19:35 IST.

| Commit | Content |
|---|---|
| `002b135` | Part A |
| `c798017` | Part B |

Nothing deployed, no secrets set. Founder change received mid-task: leverage is any whole number from 1 to **125** (not 1 to 10). It is built and tested at 125×.

## Contract for A0 (A0 owns `contracts/openapi.yaml`)

### A. `POST /v1/paper/orders` and every Order view (orders, portfolio, by-key lookup)

The packet's names map onto the existing contract like this:
- The packet's `size_usd` is the existing `notional_micro_usd`, which stays **the margin taken from paper cash**.
- The packet's `side` already existed as the required `direction`.

**Request additions** (all optional; a client that sends neither keeps today's behaviour exactly):
- **`leverage`**: whole number 1 to 125, default 1. Anything else: `422 INVALID_LEVERAGE`.
  - This replaces `UNSUPPORTED_LEVERAGE`, which is no longer returned.
- **`side`**: `"long"` or `"short"`.
  - It may be sent instead of `direction`.
  - If both are sent they must agree.
  - Any other value, or a disagreement: `422 INVALID_SIDE`.

**New refusals:**
- **`422 STOP_REQUIRED`**: leverage above 1 with no `sl_price`. At 1× a missing stop still answers `INVALID_SL_TP`, as today.
- **`422 STOP_BEYOND_LIQUIDATION`**: the stop is at or beyond the liquidation price, judged against the latest close at placement.
  - The fill is checked again. If the fill price moves the liquidation past the stop, the order is cancelled `BARRIERS_AT_FILL` (existing reason) and the margin released.

**Order view additions:**

| Field | Meaning |
|---|---|
| `side` | `"long"` or `"short"` |
| `leverage` | integer |
| `position_notional_micro_usd` | margin × leverage until filled; then quantity × entry price |
| `liquidation_price` | micro-USD; `null` at 1× and until filled |
| `loss_at_stop_micro_usd` | notional × stop distance / entry + entry fee + exit fee at the stop; `null` until filled. This is the "real loss at the stop" for the plan's hard limits (rule 7). |

**Close reason:** `exit_reason` gains **`LIQUIDATED`**. The contract enum (TP, SL, TIMEOUT, MANUAL, GAP) needs it added.

**Rules as built** (shared engine, `packages/engine`):
- **Notional and fees (A2).**
  - The margin pays the collateral (notional ÷ leverage) plus the entry fee on the whole notional (10 bps).
  - So the filled notional is margin × L ÷ (1 + L × 0.001): 99.5% of margin × L at 5×, 88.9% at 125×. This keeps 1× exactly as today and caps every loss at the margin.
  - The app's read-out should show this, or `position_notional_micro_usd` after the fill. The engine exports `sizePosition(margin, price, feeBps, leverage)` for that.
  - Result = quantity × (exit − entry), negated for a short, less both fees on notional. No funding cost.
- **Short (A3).** The stop is above the entry and the target below (the existing bracket rule).
- **Liquidation (A4).**
  - The price is entry × (1 − 1/L) for a long and entry × (1 + 1/L) for a short, rounded toward the entry. At 125× that is entry × 124/125 and × 126/125.
  - An exit whose price reaches it closes at that price with `LIQUIDATED`, and the loss is capped at the margin.
- **Same bar (A6).** The existing order of checks is kept. A stop is always nearer than liquidation (A5), so a bar that reaches both closes at the stop. Only an open or a gap beyond liquidation liquidates.
- **Loss at the stop (A7).** The engine exports `lossAtStopMicroUsd(margin, leverage, entry, stop, feeBps)`.
- **Storage (A9).** Migration `0014_paper_leverage.sql` is additive:
  - `orders.leverage INTEGER NOT NULL DEFAULT 1`
  - `orders.liquidation_price INTEGER`
  - No `side` column: `direction` already stores it, and a copy could drift.
  - Rows, stored ledgers and receipt copies from before are read as 1×.

**One deliberate difference from the packet:** at 1× **neither** side has a liquidation price. Rule 4's formula would give a 1× short a liquidation at twice its entry. That would change today's answer for a 1× short that gaps past double (`GAP` would become `LIQUIDATED` at a different exit price; the P&L is the same, capped). It would also refuse 1× short stops at double the price or more. The packet says clients that send neither field keep today's behaviour exactly, so 1× is unchanged.

### B. `POST /v1/diary/coach` (new)

- **Request:** `{ "messages": [{ "role": "user" | "assistant", "content": string }], "consent": true, "context"?: { "plan"?: string, "diary"?: string[] } }`
- **Response:** `200 { "reply": string }`

**Context: a decision for A0.**
- The plan and the diary are stored on the phone, not on the server (no backend table exists), so the server cannot read them.
- The app sends them in the optional `context`: a plan of up to 4,000 characters and up to 30 diary entries of up to 2,000 characters each.
- The server adds the wallet's last 30 paper trades, read from its own database, never from the client.
- The records go to OpenAI as one separate system message marked as data, not instructions, after the rules (rule 6).
- T-PD-28's consent sheet already says the plan, diary and trades are sent, but its packet has no `context` field, so EL3 must send it.

**Statuses, checked in this order:**

| Status | Code | When |
|---|---|---|
| `401` | (existing) | No session |
| `403` | `PLAN_ACCESS_REQUIRED` | Plan access not active (the same entitlement as `GET /v1/subscription`) |
| `400` | `COACH_CONSENT_REQUIRED` | `consent` is not exactly `true` |
| `400` | `BAD_REQUEST` | Messages: 0 or more than 20, a content of 0 or more than 2,000 characters, or a role other than user/assistant. Records: a plan over 4,000 characters, or more than 30 diary entries. |
| `503` | `COACH_NOT_CONFIGURED` | The `OPENAI_API_KEY` secret or the `COACH_MODEL` var is missing. Nothing is sent. |
| `429` | `COACH_LIMIT` | 30 requests per wallet per UTC day (windows start 00:00 UTC). A global ceiling of 3,000 per day protects the bill. Counted when admitted, before the call. |
| `504` | `COACH_TIMEOUT` | No answer within 25 s |
| `502` | `COACH_UPSTREAM_ERROR` | **Not in the packet.** An OpenAI error status, a network error, or an empty or unreadable reply. The upstream body is never passed on. |

**Other details:**
- **Body cap:** 512 KB on this route only, because valid bodies reach about 104,000 characters. Every other route keeps 16 KB.
- **Provider call:** `https://api.openai.com/v1/chat/completions` with `model` = `COACH_MODEL`, `max_completion_tokens` 800, and redirects not followed.
- **Logging:** the key, messages and records are never logged (tested).
- **System prompt:** `backend/src/coach/prompt.ts`, `COACH_SYSTEM_PROMPT`, marked PLACEHOLDER. It carries rules 5.1 to 5.6 and rule 6.
- **`wrangler.toml`:** a comment only. No model was chosen and no key was set. The coach answers 503 until A0 and the founder set both.

## Tests

- **`packages/engine/test/leverage.test.ts`** (new):
  - A2 sizing, result and short sign, and fees on notional
  - A3 short brackets
  - A4 the formula, rounding, and liquidation on an open or a gap with the loss capped
  - A5 placement and fill checks
  - A6 stop first
  - A7 loss at stop
  - 125× end to end
  - legacy 1×
- **`packages/engine/test/ledger.test.ts`:** the old "leverage 2 is refused" line now refuses 0, 126 and 1.5.
- **`backend/test/leverage.test.ts`** (new, through the API):
  - A1 `INVALID_SIDE` and `INVALID_LEVERAGE`, and an unchanged default response
  - `side` alone, and 125× accepted
  - A5 `STOP_REQUIRED` and `STOP_BEYOND_LIQUIDATION`, including at 125×
  - A2/A3/A8 a 5× long with every view field and P&L = quantity × move − fees
  - A4 a 10× short gapping to `LIQUIDATED`, loss at most the margin
  - A6 stop before liquidation
  - a 125× long liquidated by a 1% gap
  - A9 the stored columns and defaults
- **`backend/test/research-paper.test.ts`:** `{ leverage: 3 }` → `UNSUPPORTED_LEVERAGE` became `{ leverage: 126 }` → `INVALID_LEVERAGE`.
- **`backend/test/coach.test.ts`** (new, OpenAI mocked):
  - 200: request shape, rules first, records as data, only this wallet's trades
  - 403 and 401
  - consent
  - each 400
  - 503 (key missing, key empty, model missing)
  - 429 at 30, reopening at 00:00 UTC
  - 504
  - 502 (five upstream failures)
  - no logging of key or text
  - the prompt carries every rule

Mutation checks. Each removal fails its own tests:
- Part A:
  - the liquidation exit
  - the placement check
  - the fill check
  - leverage in sizing
  - the cap at 125
- Part B:
  - the plan gate
  - strict consent
  - the configuration check
  - the timeout mapping
  - the limit of 30

## Commands

- **`backend/`:**
  - `npx tsc --noEmit` exits 0.
  - `npx vitest run` exits 0: 21 files, 374 tests.
  - There is no lint script.
- **`packages/engine/`** (no `node_modules` of its own, so the backend's binaries were used):
  - `../../backend/node_modules/.bin/vitest run --root .` exits 0: 5 files, 66 tests.
  - `tsc -p tsconfig.build.json --noEmit` (source) exits 0.
  - The plain `tsc --noEmit` fails only because `vitest` is not installed in `packages/engine`. That was already so before this task.
- **No lint script** exists in `backend/` or `packages/engine/`.

## For A0

1. **Contract.** Add `LIQUIDATED`, the new codes and fields, the coach path, and `context`.
2. **Deploy.** Apply migration `0014` before deploying. It is additive; `0013` (T-PD-21) comes first.
3. **Coach configuration.** Set `COACH_MODEL` and the `OPENAI_API_KEY` secret when the founder decides. Until then the coach answers 503.
4. **App (T-PD-28).**
   - Send `context`.
   - Treat `502 COACH_UPSTREAM_ERROR` like 504 ("No reply. Try again.").
   - Use the exact notional at high leverage (see A2).
