# T-PD-05: Fix the security review findings on the capital and subscription backend

| Field | Value |
|---|---|
| Task ID | T-PD-05 |
| Owner | EL2 |
| Objective | Clear the seven P1 findings in `docs/reviews/qa/T-PD-03.md` so that real payments and the journey cutover can be switched on |
| Dependencies | T-PD-03 (`agent/pay` at `7fcb20b`); the review `docs/reviews/qa/T-PD-03.md` |
| Acceptance criteria | Numbering follows the review. 1. **Complete evidence only.** A transaction is accepted only with: an explicit finalized status with no error; `meta` present with `err` explicitly null; the returned signature and slot agreeing with the status; inner instructions and token balances present where the check depends on them; a block time that exists, is not in the future, and lies inside the window the nonce or payment intent allows. Anything missing or contradictory is refused before any write, and the nonce or intent stays usable. Tests for each missing field and each contradiction. 2. **Payment attribution.** The grant requires one classic SPL Token `transferChecked` (or `transfer`) instruction, top level, for the configured mint with 6 decimals, into the recipient's derived associated token account, of at least the amount, whose source token account is owned by the session wallet and whose authority is the session wallet as a signer; the balance records must agree with it (unique entries, right owner, right program, right decimals). An absent pre-balance counts as zero only when the same transaction creates that account. Inner-instruction transfers are declined explicitly. Fixtures: sponsored fee payer, unrelated balance changes, two transfers, CPI transfer, Token-2022, ambiguous reference. 3. **RPC trust, as far as today allows.** The backend checks the provider's genesis hash against the pinned mainnet value before trusting it (cached), refuses a configured URL that is not https, and, when a second provider URL is configured (`SOLANA_RPC_URL_2`), requires both to agree on status, slot and effects before granting; a disagreement grants nothing and is recorded for reconciliation. State the remaining risk plainly in the handoff. 4. **No unsigned capital for new accounts.** Production configuration requires `memo_tx` and `CAPITAL_REQUIRED="true"`, and a missing or unknown setting fails closed. Unsigned legacy commitments are created only by migration `0007`, never at run time. A rejected order can never create or fix capital. 5. **Cleanup never resets a journey.** The idle cleanup must not remove the ledger of an account that has a commitment, or it must first write a lossless checkpoint (cash, realized result, fees, epoch, lifetime order counts) from which the account is rebuilt. Order pruning must not change lifetime totals. Test with nonzero losses and fees. 6. **Restart is one transition.** Order writes are fenced on the account version and the expected journey. The commitment, the closing of the old journey and its summary are written atomically, or a pending transition is persisted that blocks orders and is completed idempotently before any success or history read. Advancement and marks stop at the committed cutoff. Tests: an order racing a restart, an interrupted rollover, a bar arriving after the cutoff. 7. **One intent per purchase.** Each purchase gets its own durable intent with its terms and expiry, looked up directly; retries of the same purchase are idempotent; expiry is enforced at verification; two genuine payments never compete for one reference. A read shows pending or paid. The unique-signature constraint stays. **Also.** 8. The two smaller findings if time allows: bounded reads with verification capacity reserved; legacy start time marked as unknown. 9. Keep the endpoint contracts in the T-PD-03 handoff stable. If one must change, write the change at the top of `docs/handoffs/T-PD-05.md` and commit that file at once, before the code, because the app is being built against them now. 10. `npx tsc --noEmit` and `npx vitest run` exit 0 in `backend/`, nothing deleted or skipped; no change under `packages/engine` or to any fill, fee or slippage formula. |
| Status | IN PROGRESS |
| Relevant files | `backend/`, `docs/handoffs/T-PD-05.md` |
| Evidence of completion | Handoff mapping each finding to commits, tests and line numbers; commands and exit codes |
| Independent reviewer | QAS recheck |
| Review outcome | pending |

## Steps

1. Same worktree and branch as T-PD-03 (`.worktrees/pay`, `agent/pay`). One commit per finding where practical.
2. Order by risk to real money: 2, 1, 7, 4, 6, 5, 3.
3. Hand off by 04:30 UTC. If something cannot be done properly in that time, say so in the handoff and leave it failing closed; do not paper over it.

## Out of scope

- `mobile/`. Deployment.
