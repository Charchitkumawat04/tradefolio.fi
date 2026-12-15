# T-PD-14: Codex wallet review P1 fixes (EL3, branch agent/pay-mobile)

Review: `docs/reviews/qa/T-PD-04.md` (FAIL, no P0, three P1). All three P1 rows are done, plus P2.3. P2.1 and P2.2 are not done.
- Nothing was pushed, deployed or sent to any network, and the physical phone was not used.
- Paths below are under `mobile/src/features/` unless stated.

## Rows

| Row | Commit | What | Tests |
|---|---|---|---|
| **P1.1** | `654689b` | See below. | `capital/wallet-flow.test.ts`, "T-PD-14 P1.1: …": **trace 1** (finalized, verify 503, restart, missing history + invalid blockhash + 404 → `held`, record kept, one send, identical verify bodies, then `done`); **trace 2** (a saved `REFERENCE_EXPIRED` refusal, restart, Check again with missing history + 404 → still refused, one send, removed only by `dismissRefused`). Copy tests for `held` in `pay-copy.test.ts` and `commit-copy.test.ts`. |
| **P1.2** | `a50ad9d` | See below. | `intent.test.ts`, "T-PD-14 P1.2": passes when equal; 10 refusals (paid, expired, reference, expiry, amount, recipient, token account, mint, wallet, cluster). `pay-copy.test.ts`: `payStep` routing. |
| **P1.3** | `fff0803` | See below. | `subscription/payee.test.ts` (new, 9 tests): digest; payee match, mismatch and no pin, for the subscription and the restart fee; the env default; 11 and 12.000001 USDC refused; Jupiter, the mint and the payer refused. `data/release-env.test.ts`: 3 tests. |
| P2.3 | `1aea91a` | The unknown-status copy shows "If it shows {price} to {to}" only when both are known. Otherwise it says "If it shows a payment to tradefolio.fi, do not pay again." | `pay-copy.test.ts` (written with the fix, not before it) |

**P1.1, what changed:**
- A record now has a durable stage `final` (`capital/pending-tx.ts`). It is saved as soon as Solana reports the transaction finalized, before the verify (`capital/wallet-flow.ts` `settle`).
- From `final`, no chain lookup is made again. Only the identical verify is retried.
- When the backend answers `TX_NOT_FOUND` or `TX_FAILED` on a `final` record, the new status `held` applies.
  - Copy: "Status not confirmed", with Check again only. It never says "nothing was charged" and never offers a button that leads to signing.
- "Check again" on a saved refusal (`recheckRefused`) re-posts the identical body only. It never clears the refusal: success clears it to `done`, anything else keeps it refused.

**P1.2, what changed:**
- "Try again" and "Show it" go back to the review form (`payStep` → `review`: fresh instructions, then the form's mainnet, balance and deposit checks). The direct `pay(i)` from a retry is gone (`subscription/pay-screen.tsx`).
- `pay(i)` binds a `PaySnapshot`: the reviewed terms plus the wallet and cluster.
- Before building, `prepare` re-reads the intent and the instructions for that reference. `assertSnapshotLive` (`subscription/intent.ts`) requires the intent to be pending and every term to be equal: reference, expiry, amount, decimals, mint, recipient, token account and memo, on the same wallet and cluster. Otherwise it throws `ShowAgain`, and the screen returns to review.
- On `done`, `pay-instructions` is invalidated as well as the subscription.

**P1.3, what changed:**
- **Exact prices:** the subscription is exactly 12,000,000 base units (`SUBSCRIPTION_PRICE_BASE_UNITS`; the old ceiling is now equal to it). The restart fee stays exactly 5,000,000 (T-PD-13).
- **Payee pin:** `subscription/payee.ts`. `EXPO_PUBLIC_PAYEE_SHA256` is the hex SHA-256 of the payee's base58 address (UTF-8). `checkInstructions` and `checkRestartFee` refuse any other recipient (`payee`).
  - **With no pin in the build, nothing is paid (fails closed).**
  - The address is not in source or env. This branch's tests use synthetic label addresses.
- **Recipient list:** the Jupiter v6 program id is added to the refused recipients. The mint and the payer were already refused.
- **`mobile/scripts/check-release-env.js`** fails when the paywall is on and the digest is missing or not 64 hex characters. With the paywall off and no digest, it prints a note that payments and restart fees will be refused. The digest is never printed.

**Earlier tests changed, none deleted:**
- `wallet-flow.test.ts`: the first flow test's save order now includes `save:final`.
- `intent.test.ts`, `payment-tx.test.ts` and `capital/restart-fee.test.ts`: each sets `EXPO_PUBLIC_PAYEE_SHA256` to its own test recipient's digest in a `beforeEach`, because the app now refuses an unpinned payee.

## Checks (in `mobile/`, at `1aea91a`)

- tsc exit 0, lint exit 0.
- vitest exit 0: 74 files, 1208 tests, none skipped. Before this task (T-PD-13 at `50b82e5`): 73 files, 1179 tests.
- Diff scan `50b82e5..HEAD`: no secret, no address, no digest value, no phone serial.

## For A0

1. **Set `EXPO_PUBLIC_PAYEE_SHA256` for every build that should take payments or restart fees.** Without it, the app refuses both, including in the founder's next phone test.
   - Compute it from the `PAYMENT_RECIPIENT` address: hex SHA-256 of the base58 text, with no newline.
   - The release check enforces it only when the paywall is on. The restart fee is not behind the paywall flag, so a build with the paywall off and no digest will refuse every fee-carrying restart.
2. **P1.2 adds two reads before every payment:** `GET` intent and instructions for the same reference. If the backend's reuse answer ever differs in any term, the user is sent back to review, by design.
3. **Not done:**
   - P2.1: success tied to an active, matching answer.
   - P2.2: the distinct path for an unreadable capital record.
   - The other P2 and P3 points of the review: RPC independence, server-time expiry, kill-switch consent binding, the signed offline lease.
   - No device run.
