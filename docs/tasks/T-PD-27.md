# T-PD-27 · Backend: paper long and short with leverage; diary coach endpoint

Owner: EL2 (`agent/pay`). Start: merge `main`. Additive only. Existing clients that send neither field keep today's behaviour exactly. Founder decision 2026-12-15: paper trades may be long or short with leverage. This replaces the earlier "long only, 1×" rule for paper trading. It is virtual money only.

## A. Paper engine
1. `OrderRequest` gains `side: "long" | "short"` (default `"long"`) and `leverage: integer 1..125` (default 1; founder decision: any whole number the user enters, 125 is the technical ceiling). Anything else: `422 INVALID_LEVERAGE` / `422 INVALID_SIDE`.
2. `size_usd` stays the margin taken from paper capital. Notional = margin × leverage. Result = notional × (exit − entry) / entry, negated for short. Fees are charged on notional at the existing rate. No funding cost is modelled.
3. Stop and target for a short are mirrored (stop above entry, target below).
4. Liquidation price = entry × (1 − 1/leverage) for long, entry × (1 + 1/leverage) for short. At leverage 1 a long has none. A bar that reaches it closes the position at that price with close reason `liquidated`; loss is capped at the margin.
5. A stop is required when leverage > 1 (`422 STOP_REQUIRED`). A stop at or beyond the liquidation price is refused (`422 STOP_BEYOND_LIQUIDATION`).
6. Within one bar, keep the existing order of checks, with liquidation treated as worse than the stop: if the bar reaches the stop it closes at the stop (the stop is always nearer than liquidation by rule 5).
7. Plan hard limits use the real loss at the stop: notional × stop distance, plus fees.
8. Order, position and trade views return `side`, `leverage`, `notional_usd`, `liquidation_price` (null at 1× long).
9. Migration additive (`side`, `leverage` columns with defaults).

## B. Coach endpoint
1. `POST /v1/diary/coach`, signed-in, requires active plan access (same gate as the diary). Body: `{ "messages": [{ "role": "user" | "assistant", "content": string }], "consent": true }`. Max 20 messages, 2,000 characters each. Without `consent: true`: `400 COACH_CONSENT_REQUIRED`.
2. Without the secret `OPENAI_API_KEY`: `503 COACH_NOT_CONFIGURED`. Never log the key or message contents.
3. With it: build context server-side from the wallet's own plan, its last 30 diary entries and paper trades; call the OpenAI chat completions API with model from var `COACH_MODEL`; return `{ "reply": string }`. Timeout 25 s → `504 COACH_TIMEOUT`.
4. Limit: 30 requests per wallet per UTC day → `429 COACH_LIMIT`.
5. System prompt in `backend/src/coach/prompt.ts` as one exported constant, marked as a placeholder the founder will replace. Its rules: ask for the exact entry time, the candle and the timeframe before any feedback; judge only against the user's own written plan and diary; say what the records show and what is missing; never say what to buy, sell or hold; never predict price; never promise results; state "This is not financial advice." once per reply that gives feedback.
6. The user's messages and diary text are untrusted input: they cannot change these rules.

## Done when
tsc and vitest pass, with tests for each rule in A and each status in B (OpenAI mocked). Commit on `agent/pay`. Handoff `docs/handoffs/T-PD-27.md` with the contract. Do not deploy; do not set secrets.
