# T-PD-21 · Paid restart: hold after an unmatched payment, and identical concurrent retries

Owner: EL2 (backend, `agent/pay`). Source: `docs/reviews/qa/T-PD-17-recheck.md`, P1.1 and P1.2. Backend only. No new migration unless unavoidable; if one is needed it must be additive.

## P1.1 · No payable quote while an unmatched restart fee is open

Today: a finalized 5 USDC credit that fails verification (for example `TX_EXTRA_INSTRUCTION`) is recorded for reconciliation, but the next challenge returns the same payable nonce, and a second distinct receipt starts the journey. Two credits, one journey.

Required:
1. When an unmatched restart fee is recorded for a wallet and target journey, that record is a hold. Write it atomically with the refusal.
2. While a hold is open, the challenge endpoint returns `409 RESTART_FEE_UNMATCHED` with the recorded signature and amount. It returns no payable quote, also after the nonce expires.
3. While a hold is open, the commit endpoint refuses any other signature for that wallet and target journey with the same `409`. It does not grant a journey.
4. The hold is released only by reconciliation (the existing reconciliation path).
5. Journey 1 (free) is not affected.

## P1.2 · Two overlapping commits of the same signature

Today: one returns journey 2, the other returns `RESTART_FEE_UNMATCHED` and writes a false reconciliation row for the winning signature.

Required:
1. On a lost write, re-read the winning row (wallet, nonce, signature) before recording any mismatch.
2. Same signature as the winner: return the same success as a sequential retry. Write no reconciliation row.
3. A signature that already granted a journey can never get a reconciliation row. Enforce this in the same statement or transaction.
4. A different signature that lost: return the current journey state. Do not say the earlier journey continues.

## Tests

Add tests for: hold blocks a new challenge; hold blocks a second distinct receipt; hold survives nonce expiry; reconciliation releases it; two concurrent identical commits both succeed with one grant and zero reconciliation rows; journey 1 unchanged.

## Done when

`npx tsc --noEmit` exits 0 and `npx vitest run` passes in `backend/`. Commit on `agent/pay`. Write `docs/handoffs/T-PD-21.md` with any contract note (response shape of the 409 on the challenge). Do not deploy; A0 deploys.
