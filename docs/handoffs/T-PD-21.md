# Handoff T-PD-21 (backend): hold after an unmatched payment, and identical concurrent retries

Owner: EL2. Branch `agent/pay`, worktree `.worktrees/pay`, after merging `main` at `1c5d7ba`. All times UTC, 2026-12-15. Code commit `3610f63`. Not deployed.

Source: `docs/reviews/qa/T-PD-17-recheck.md`, P1.1 and P1.2. Packet: `docs/tasks/T-PD-21.md`.

## Contract note for A0 (A0 owns `contracts/openapi.yaml`)

The changes are additive, apart from the new 409 on the challenge.

1. **`POST /v1/paper/capital/challenge`** for a restart (the next journey is 2 or later), while the wallet has an open hold, answers `409 RESTART_FEE_UNMATCHED` instead of a quote:

   ```json
   { "code": "RESTART_FEE_UNMATCHED", "message": "…do not pay again. Contact support with its signature.",
     "signature": "<held receipt>", "unmatched_fee": { "signature": "<held receipt>", "amount": "5.00", "base_units": "5000000" },
     "current_journey": 1 }
   ```

   - There is no `nonce`, `memo` or `restart_fee`, so nothing is payable.
   - This holds whatever amount is asked, after the earlier note expires, and after that note is deleted.
   - `amount` and `base_units` are what the held receipt paid, as recorded.
   - Journey 1 (a wallet with no commitment) is never held.
2. **`POST /v1/paper/capital/commit`** for a restart, while a hold is open: the same `409 RESTART_FEE_UNMATCHED` (with `current_journey`), for any signature, including the held one.
   - No journey is granted.
   - If another signature paid the fee for this note, it is recorded too, with reason `RESTART_FEE_HELD`.
3. **What a hold is.** Any `payment_reconciliation` row with `reference` `restart:<nonce>` and `resolved_ts` null. These rows are what T-PD-17 already writes for an unmatched or refused paid receipt: `RESTART_FEE_UNMATCHED`, `RESTART_FEE_LANDED_LATE`, or a refusal code such as `TX_EXTRA_INSTRUCTION`. Rows that existed before migration 0013 are open holds.
   - **It covers the wallet's restarts, not only one journey.** Its target journey is either the next journey (refused) or one already granted (competing receipt). In both cases, more paid restarts wait for support.
   - **Release (the reconciliation path).** Once support has reconciled the receipt, it sets the time on that row:

     ```sql
     UPDATE payment_reconciliation SET resolved_ts = unixepoch() WHERE signature = ?
     ```

     Nothing in the API releases a hold.
4. **Identical concurrent commits.** Two overlapping commits of the same nonce and signature both answer `201` with the same journey, as a sequential retry does.
   - One journey is granted and no reconciliation row is written.
   - A different signature that loses a race answers `409 RESTART_FEE_UNMATCHED` if it paid, otherwise `409 CAPITAL_ALREADY_COMMITTED` or `CAPITAL_NONCE_USED`. Each of these answers carries `current_journey`, the journey now in force (2 after a won restart), so the app must not say the earlier journey continues.
5. **Migration `0013_restart_hold.sql` (additive).** It adds `payment_reconciliation.resolved_ts INTEGER` and a partial index on open rows. It is needed because a hold must outlive the nonce (deleted 7 days after expiry) and the audit row must stay after release. A0 applies it before deploying.

## How it is enforced (`backend/src/paper/capital.ts`)

- **The hold is written with the refusal itself.** The refusal writes nothing else, and the reconciliation insert is a single statement (`keepReceipt`, :283).
- **Challenge.** It checks `openHold` (:296) before it quotes a restart (:129).
- **Commit.**
  - It checks the hold after the idempotent-retry branch (:331). A granted signature retried with its own nonce still answers 201.
  - The grant itself is conditioned on no open hold, in the same statement that consumes the nonce (:426). A hold recorded while another receipt is being verified therefore stops that grant. A test arms this race deterministically.
- **A granted signature never gets a reconciliation row.** `keepReceipt` inserts only `WHERE NOT EXISTS` a commitment with that `tx_signature`, in the same statement.
- **On a lost write, the winner is re-read first** (`sameWinner`, :408), before any mismatch is recorded. If it is the same nonce and signature, the transition is finished and the answer is the 201 view.

## Tests (`backend/test/capital.test.ts`, describe "T-PD-21: a hold after an unmatched payment, and identical concurrent retries")

- **P1.1** "an open hold blocks a new challenge, also after the nonce expires; journey 1 is unaffected". This includes after housekeeping deleted the nonce.
- **P1.1** "an open hold blocks a second distinct receipt: no journey is granted, and that receipt is kept too". The held receipt itself is also refused.
- **P1.1** "reconciliation releases the hold". Setting `resolved_ts` allows a new quote and a paid restart.
- **P1.1** "a hold that opens while another receipt is being verified stops that grant". This one runs the race for real, so it accepts either outcome.
- **P1.1** "a hold recorded while a receipt is being verified stops its grant (checked in the write itself)". This one is deterministic.
- **P1.2** "a signature that granted a journey never gets a reconciliation row".
- **P1.2** "two concurrent commits of the same signature both succeed: one grant, no reconciliation row". Three rounds; it was red before the fix (one 409).
- **P1.2** "a different signature that lost the race is told the current journey, and only it is recorded".

Changes to existing tests (nothing deleted or skipped):
- The T-PD-13 `restart()` helper reconciles the wallet's earlier receipts before each case. Those multi-case tests refuse paid receipts on purpose, and each case is about the refusal, not the hold.
- In the T-PD-17 "older note" test, the non-paying receipt is now checked before the paid one opens a hold.

Red first: 4 of the 6 first tests failed before the code. The other two passed: "reconciliation releases" had no hold to release yet, and the race test accepts either outcome. The two guard tests were added after the code, and each fails when its guard is removed.

Mutation checks. Each removal fails its own test:
- the challenge hold check
- the commit hold check
- the hold condition in the grant write
- the granted-signature exclusion
- the winner re-read

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 356 tests passed, none skipped. The backend has no lint script.

## Left open

- **No operator endpoint to release a hold.** The path is the SQL update above.
- **The response names the first open hold** (oldest `recorded_ts`). Other receipts recorded during the hold are in the table.
- **App side (not in this packet).** From the same recheck, the app should:
  - handle the 409 on the challenge (show the receipt and support, never a quote);
  - use `current_journey`;
  - reserve the reviewed nonce before signing.
