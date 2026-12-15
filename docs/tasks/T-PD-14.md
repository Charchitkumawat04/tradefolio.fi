# T-PD-14: fixes from the Codex wallet review (T-PD-04 at 88d42e0)

Source: `docs/reviews/qa/T-PD-04.md` (FAIL, no P0, three P1). Owner: EL3, `agent/pay-mobile`, after T-PD-13's app part. Time box: 60 minutes. P1 rows first, in order; P2 only if time remains.

## P1.1 Later lookups must not erase earlier positive evidence

- Persist a durable `finalized` / `verify-pending` state (signature, reference, verify body) before any further I/O once the chain reports the transaction finalized.
- From that state, only retry the identical verify body. A later missing history, invalid blockhash or backend `404 TX_NOT_FOUND` never downgrades it to `expired` and never shows "Nothing was sent and nothing was charged."
- Conflicting answers: hold as "Status not confirmed", no button that leads to signing.
- A saved refusal stays until the user dismisses it on purpose; "Check again" must not delete it.
- Tests: both traces from the review, each after a restart over the same store; assert one signature and one send.

## P1.2 Every retry goes back through review

- "Try again" routes to the review form (mainnet, balance and deposit checks), never straight to `pay(i)`.
- Bind an immutable snapshot at review: wallet, cluster, reference, amount, mint, recipient, expiry. Before signing, check the intent is still pending and equal to the snapshot; otherwise refuse and return to review.
- After success, invalidate the instructions query as well as subscription.

## P1.3 Recipient and price are pinned in the build

- Price: exactly 12,000,000 base units for the subscription and exactly 5,000,000 for the restart fee. Any other amount from the server is refused before the wallet opens.
- Recipient: the build carries `EXPO_PUBLIC_PAYEE_SHA256`, the hex SHA-256 of the recipient's base58 address. The app refuses a recipient whose digest differs. The address itself is never in source or in the env. `check-release-env.js` requires the variable when the paywall is on. A0 sets the value at build time.
- Reject a recipient that is a known program id, the mint, or the payer.

## P2 (if time remains, in this order)

1. Success requires the returned wallet, signature and reference to match and the subscription to be active; otherwise keep pending.
2. Unreadable capital storage: a distinct safe path instead of the `unknown → Start again → unknown` loop.
3. Unknown-status copy with no blank details ("If it shows  to ," must not render).

## Done means

tsc 0, lint 0, vitest 0 with counts; handoff in `docs/handoffs/T-PD-14.md`; one line back to A0 with the head commit and which rows are done.
