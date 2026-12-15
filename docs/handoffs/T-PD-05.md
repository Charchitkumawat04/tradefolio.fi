# Handoff T-PD-05: fixes for the T-PD-03 security review

Owner: EL2. Branch `agent/pay`, worktree `.worktrees/pay`. All times UTC, 2026-12-15.

## Contract changes (written first, before the code; criterion 9)

Every change is additive or makes a refusal stricter. No field is removed or renamed, and every success body keeps its shape. For the app (T-PD-04):

1. **`GET /v1/paper/capital`, `POST /v1/paper/orders`: capital is always required.** No account gets unsigned capital at run time any more (finding 4). A wallet with no commitment gets `409 CAPITAL_NOT_COMMITTED` on its first order whatever `CAPITAL_REQUIRED` says, and `policy.required` is always `true`. Accounts backfilled by migration `0007` are unchanged. `POST /v1/paper/reset` for a wallet with no commitment still answers 200 and writes nothing.
2. **`GET /v1/subscription/payment-instructions`: one intent per purchase (finding 7).** The body is unchanged. Each call **without** a query issues a **new** reference (an intent), stored with its terms (recipient token account, mint, amount, decimals) and its expiry, `reference_expires_ts`. There is no reuse across purchases any more. To retry **the same** purchase, call with `?reference=<that reference>`: the same body comes back while it is pending, or `404 PAYMENT_INTENT_UNKNOWN`. New refusal: `429 TOO_MANY_OPEN_PAYMENTS` when the wallet already has 10 unexpired, unpaid intents. **App rule:** keep the reference of the purchase in progress, build the payment from that intent's body, and do not ask for a new one until that intent is paid or expired.
3. **New `GET /v1/subscription/payment-intents/{reference}`** (session wallet's own intents only; otherwise `404 PAYMENT_INTENT_UNKNOWN`):
   `{ "reference": "…", "status": "pending" | "paid" | "expired", "expires_ts": 1800086400, "signature": null | "…", "paid_ts": null | 1800000000 }`
4. **`POST /v1/subscription/verify`.** The body may now carry `"reference": "<the intent>"` (optional, recommended). Without it the intent is read from the transaction's memo. New or stricter refusals (none of them grants anything, and a retryable one leaves the intent usable):
   - `422 WRONG_PAYER` now means that the transfer's authority, or the owner of its source account, is not the session wallet. A sponsored fee payer is fine.
   - `422 AMBIGUOUS_PAYMENT`: more than one transfer into the payment account, or more than one of the wallet's intents in the transaction.
   - `422 TRANSFER_NOT_TOP_LEVEL`: the payment was made by a program call (CPI), not a top-level token instruction. Declined explicitly.
   - `422 WRONG_TOKEN` also covers Token-2022 and wrong decimals.
   - `422 REFERENCE_EXPIRED`: the payment landed after the intent's `reference_expires_ts`.
   - `409 REFERENCE_ALREADY_PAID`: another signature already paid this intent. The second payment is **recorded for reconciliation** (by hand, by the founder) and grants nothing automatically.
   - `503 RPC_UNAVAILABLE` now also covers incomplete or contradictory chain evidence (retry later; nothing was written).
   - `503 RPC_DISAGREEMENT` (also on `POST /v1/paper/capital/commit`): two configured providers disagree. Nothing is granted and the case is recorded. Retry later.
5. **`POST /v1/paper/capital/commit`:** the same `503 RPC_UNAVAILABLE` / `503 RPC_DISAGREEMENT` additions. A memo reported late still counts if it landed before the message expired (commit `d97e41f`, already in the T-PD-03 addendum). For a kill switch, the 201 now comes only after the old journey is closed. If that keeps losing races, the answer is `409 CONFLICT`. **Retry the same body** (same nonce, same `tx_signature`): the retry is idempotent and answers 201. (Added during finding 6, before its commit.)
6. **`GET /v1/paper/portfolio`, `GET /v1/paper/journeys`:** a pending journey transition is completed before either answers. If it cannot be completed, the answer is `409 CONFLICT` (retry). The success bodies are unchanged.
