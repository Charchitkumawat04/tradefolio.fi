# Handoff T-PD-17 (backend): a paid restart is never lost

Owner: EL2. Branch `agent/pay`, worktree `.worktrees/pay`. All times UTC, 2026-12-15. It fixes QAS `docs/reviews/qa/T-PD-14-recheck.md`: P1.3 (server side) and the P2 item "Backend checks are not identical to the app's".

## Contract note for A0 (committed before the code; A0 owns `contracts/openapi.yaml`)

All changes are additive. Only paid restarts are affected (a nonce whose challenge returned a non-null `restart_fee`). Journey 1 and fee-off restarts are unchanged.

1. **Late reports (`POST /v1/paper/capital/commit`).**
   - A paid restart is judged by when its transaction **landed** (block time), not when it is reported.
   - If it landed by the note's `expires_ts`, it commits when reported up to **7 days** after `expires_ts` (free notes: 1 day, as before).
   - Paid challenge terms are kept for those 7 days.
   - Reported later than that: `409 CAPITAL_NONCE_EXPIRED`, as before.
2. **New `409 RESTART_FEE_UNMATCHED`.** The transaction carries this note's memo and paid USDC to the fee recipient, but it cannot start a journey. This happens when:
   - the journey was already started by another receipt (a second signature for the same note, or a receipt for an older note of the same journey), or
   - it landed after the note expired.

   The body is `{ code, message, signature, unmatched_fee: { signature, amount: "5.00", base_units: "5000000" } }`. The receipt is recorded in `payment_reconciliation`, once per signature:
   - `reference`: `restart:<nonce>`
   - `amount`: base units received by the recipient
   - `reason`: `RESTART_FEE_UNMATCHED` or `RESTART_FEE_LANDED_LATE`

   Nothing is committed, and the journey does not advance twice. **The app must not ask for another payment; show the signature and offer support.**

   A receipt that paid nothing keeps its old answer (`CAPITAL_ALREADY_COMMITTED`, `CAPITAL_NONCE_USED` or `CAPITAL_NONCE_EXPIRED`).
3. **Paid refusals keep the receipt.** Any other refusal of a paid restart transaction keeps its status and code (`422 RESTART_FEE_INVALID`, `TX_EXTRA_INSTRUCTION`, and so on). This applies when the transaction carries the note's memo, did not fail, and the recipient's USDC account rose. In that case:
   - the body adds `unmatched_fee: { signature, amount, base_units }`;
   - the receipt is recorded in `payment_reconciliation` with `reason` = the refusal code.

   The app must treat `unmatched_fee` as "you were charged; do not pay again".
4. **One outstanding paid challenge per wallet and journey (`POST /v1/paper/capital/challenge`, `restart: true`).** While an unused paid challenge for the next journey is unexpired, a new challenge returns **that same challenge**: same nonce, note, `amount_micro_usd`, `expires_ts` and `restart_fee`, even if a different amount was asked. Once it expires a new one is issued. Concurrent requests get the same one.
5. **The same limits as the app** (paid restarts). A restart is refused as `422 RESTART_FEE_INVALID` when:
   - the network fee in the meta is above 105,000 lamports (5,000 base + 100,000 priority, the app's `MAX_PRIORITY_FEE_LAMPORTS`), or
   - the wallet's source or the recipient's balance records, before or after, are not classic Token program with 6 decimals. A missing program or decimals is refused.

## Result

Code commit is the one after the note. The tests were written first, and all 7 were red before the code.

- **(1) Landing time.**
  - Paid restarts get `RESTART_FEE_LATE_REPORT_S` (7 days) to be reported. The existing check refuses a transaction that landed after `expires_ts`.
  - `backend/src/lib/limits.ts` housekeeping keeps paid nonces 7 days after expiry (free nonces 1 day, unchanged).
- **(2) Competing receipts.** Handled in `commitCapital`, before `CAPITAL_ALREADY_COMMITTED`.
  - A paid receipt for a journey that is already started, or for a used note, is looked up on chain. If it paid, it is recorded and answered `409 RESTART_FEE_UNMATCHED`.
  - Not found or not finalized answers 404 or 409, so the app retries instead of dropping it.
  - A receipt that landed late is answered the same way, with reason `RESTART_FEE_LANDED_LATE`.
  - A paid receipt that loses the final write to a concurrent commit is kept too.
  - `feePaid` decides "paid": the transaction did not fail, the wallet signed it, it carries this note's memo, and the recipient's USDC account rose.
- **Paid refusals.** Any other refusal (`RESTART_FEE_INVALID`, `TX_EXTRA_INSTRUCTION` and so on) keeps its code. When the fee was paid, it is recorded and the body carries `unmatched_fee`.
- **(3) One outstanding challenge.** `issueCapitalChallenge` does an atomic insert-if-none, then reads the outstanding challenge.
- **(4) App limits.**
  - The network fee must be at most 105,000 lamports.
  - Every source and recipient balance record must be classic Token with 6 decimals.
- **Plumbing.** `ApiError.details` carries extra body fields (`backend/src/lib/errors.ts`, `backend/src/app.ts`).
- **Tests.** `backend/test/capital.test.ts`, describe "T-PD-17: a paid restart is never lost":
  - (1) late report within 7 days commits; after 7 days, expired
  - (1) housekeeping
  - (1) landed after expiry gives unmatched
  - (2) a second receipt for the same note
  - (2) a receipt for an older note; a non-paying receipt keeps `CAPITAL_ALREADY_COMMITTED`
  - (3) one outstanding challenge, including concurrent requests and fee-off
  - (4) fee cap (105,001 refused, 105,000 accepted), decimals, missing decimals, Token-2022, missing program; each paid refusal recorded
- **Mutation checks.** Each one fails its own test:
  - the 1-day window instead of 7
  - removing the unmatched path
  - removing the single-outstanding guard
  - removing the decimals check
  - removing the fee cap

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 348 tests passed, none skipped. The backend has no lint script.

Left open (not in this box):
- The server does not decode ComputeBudget data or Lighthouse assertions. The network fee in the meta is capped instead.
- The fee payer may be another signer. Lamports may still move only for the network fee and the rent.
- A note whose paid receipt was refused is still the outstanding challenge until it expires. The app must use `unmatched_fee` and not sign it again.
- No new migration: `payment_reconciliation` (0009) is reused with `reference` = `restart:<nonce>`.
