FAIL

# T-PD-05 interim recheck: the backend security fixes

Interim reviewer (Claude Fable 5.2, fresh session, wrote none of this code), for T-PD-09 Part 2. 2026-12-15, about 02:30 to 02:40 UTC.
**This does not replace the Codex gate.** QAS confirms on the final code before any public release.

Reviewed: `agent/pay` at `712d720`, clean export of `backend`, `packages`, `contracts`.

Six of the seven P1 findings are fixed in my probes and one is partly fixed (finding 3, as the engineer states). The verdict is FAIL because of one new P1 (B1): a real payment can be refused for good and recorded nowhere.

**This report was cut short by a usage limit.** Item 9 (addresses, keys and URLs in committed files) was not done. See "Not checked".

## Commands (clean export, `backend/`, Node 26.5)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | installed, 0 vulnerabilities reported |
| `npx tsc --noEmit` | 0 | clean |
| `npx vitest run` | 0 | 19 files, 309 tests passed, none skipped |

My probes: one file of 80 tests run afterwards in the same runtime (own jsonParsed transaction builder, own RPC stub; only the sign-in helper and label-derived addresses are shared with the engineer's tests), all passing, which means each behaviour below was reproduced. Plus a migration script on in-memory SQLite (14 checks, all ok).

## The seven P1 findings

| # | Finding | Status | How I showed it |
|---|---|---|---|
| 1 | Incomplete evidence treated as success | Fixed | 14 broken answers (no `meta.err`, no `meta`, no inner list, no pre or post token list, null or future block time, short lamport list, record index out of range, other signature first, status slot differs, status failed but transaction ok, status without `err`, status without slot): each `503 RPC_UNAVAILABLE`, no payment row, intent still pending, no reconciliation row, and the same intent then pays with complete evidence. Capital: incomplete evidence and a confirmed-only memo leave the nonce usable; it then commits. |
| 2 | Payment attribution | Fixed | 25 of my transactions. Granted: the T-PD-04 shape, a plain `transfer`, an existing recipient account, a 13 USDC overpayment, a sponsored fee payer with the wallet as authority and signer. Refused with nothing granted: CPI only and top-level plus CPI (`TRANSFER_NOT_TOP_LEVEL`); two transfers (`AMBIGUOUS_PAYMENT`); Token-2022, wrong decimals in instruction or records, another mint (`WRONG_TOKEN`); sponsor as authority, wallet as delegate of someone else's account, multisig authority, wallet named but not a signer (`WRONG_PAYER`); account created without a create instruction, create for another owner, credit below the instruction, payer not debited, duplicate record (`503`); one base unit short (`AMOUNT_TOO_LOW`); failed on chain; record owned by someone else, look-alike transfer from another program (`WRONG_RECIPIENT`); no reference. Another wallet's payment replayed three ways: refused; the payer still gets it. The backend's ATA derivation matches a public known answer. |
| 3 | One RPC is the trust boundary | Partly fixed | Wrong cluster: refused after `getGenesisHash` only, not cached as good, no URL in the answer or the log line. Second endpoint that has not seen it, or reports another amount: `503 RPC_DISAGREEMENT`, a row in `rpc_disagreements` (no URL), intent pending, then granted on agreement. A lying first endpoint with an honest second: nothing granted. Same URL, plain http or a non-URL as second: `PAYMENTS_MISCONFIGURED`. Still open: with one endpoint a fabricated finalized payment is granted (probe; the engineer says so), and see B2. |
| 4 | Unsigned capital | Fixed | 16 combinations of `CAPITAL_REQUIRED` (`false`, unset, `0`, `true`) and `CAPITAL_COMMITMENT_FORM` (`memo_tx`, unset, other, `message`): an order without a commitment is `409 CAPITAL_NOT_COMMITTED`, `policy.required` true, reset 200, no account or commitment row. Memo form refuses a signed message alone (`TX_REQUIRED`). A row as migration `0007` writes it trades from 10,000 and cannot re-commit journey 1. |
| 5 | Cleanup resets a journey | Fixed | Commit 5,000, one order stopped out (loss and fees), 200 idle days, three cleanup runs: the order row is pruned, the account is kept, the portfolio's journey, cash, equity, result and fees are identical; the kill-switch summary then carries the same figures and `orders_total` 1. |
| 6 | Restart is not one transition | Fixed | Kill switch with an order pending: 201, journey 2 at the new capital, old order cancelled, summary `[1 order, 1 open at end]`. The same commit again: 201 with an identical body, no new rows. A second note for the same journey with its own real memo: `409 CAPITAL_ALREADY_COMMITTED`. A used nonce with another transaction: 409. Another wallet presenting my memo: refused. A close racing the restart (commitment inserted between the close's read and its write): `409 ORDER_NOT_ACTIVE`, account in journey 2 at the new capital, journey 1 summary unchanged. Interrupted rollover: the next order lands in journey 2's epoch, never journey 1. |
| 7 | Two payments, one reference | Fixed, with B1 | Second real payment for a paid intent: `409 REFERENCE_ALREADY_PAID`, one reconciliation row with wallet, reference and amount, end date unchanged. Two payments verified at once: exactly one grant, one reconciliation row. A paid intent hands out no instructions; the old signature never redeems a new intent. Another wallet cannot read or use my intent. Eleventh open intent: 429. |

## Findings

### B1 (P1): a real payment can be refused for good and recorded nowhere

- Where: `backend/src/pay/subscription.ts:279` (`TX_TOO_OLD`), `:292-293` (`REFERENCE_EXPIRED`), `:269` and `:296` (the only two writes to `payment_reconciliation`).
- Shown by probe: (a) a correct 12 USDC payment inside its intent, verified 24 hours and 1 second after it landed, by the same wallet signed in again: `422 TX_TOO_OLD`, no payment row, no reconciliation row, entitlement inactive. (b) a correct payment that landed one second after `reference_expires_ts`: `422 REFERENCE_EXPIRED`, nothing recorded. Both are final for the app.
- Why it matters: (a) happens to a user whose phone was off, or when the backend or its RPC was unreachable, for a day after paying. Sessions last 24 hours too, so nothing but the age rule stands in the way. The age rule adds no protection now: the payment must name one of the wallet's own intents, land inside it, and its signature is a primary key. The app side is F2 in `T-PD-04-interim.md`.
- Fix: for a payment that names the wallet's intent and landed before that intent expired, drop `TX_TOO_OLD` (the intent row lives 7 days) or grant it; and write every refused transfer that did reach the payment account (`REFERENCE_EXPIRED`, `TX_TOO_OLD`) to `payment_reconciliation`, as is done for `INTENT_ALREADY_PAID`.

### B2 (P2): the second endpoint only has to be a different string

- Where: `backend/src/lib/solana.ts:81`.
- Shown by probe: `SOLANA_RPC_URL_2` set to the first URL plus a trailing slash is accepted and the payment is granted. The same provider then counts as its own second opinion.
- Fix: compare parsed origins (scheme, host, port) and refuse the same host; say in the deploy note that it must be another provider.

### B3 (P2): references issued before migration `0009` become unpayable

- Where: `migrations/0009_payment_intents.sql`; `subscription.ts:91, 288-289`.
- Shown by: migration script. A reference that was open before `0009` has no terms afterwards; the code answers `REFERENCE_EXPIRED` for a payment made against it, with nothing recorded (B1).
- Fix: before applying `0009` in production, confirm `payment_references` holds no unpaid row, or close payments for one `PAYMENT_MAX_AGE_S` first.

### B4 (P3): anyone can file a reconciliation claim with any version 1 signature

- Where: `subscription.ts:265-273`.
- Shown by probe: a signed-in wallet with one intent posts a stranger's unrelated version 1 signature and gets a `payment_reconciliation` row in its own name, amount `unknown`. Bounded by the verify budget (30 per wallet per 10 minutes).
- Fix: none needed in code if the founder treats these rows as claims to be read on chain before settling; say so in the runbook.

## Migrations `0007` to `0011` on existing data

In-memory SQLite: applied `0001` to `0006`, seeded three accounts (different epochs and ledgers), seven orders across epochs, receipts and an event; applied `0007` and `0008`, added rows that revision could have written; applied `0009` to `0011`. Result: integrity ok, foreign keys ok, row counts, ledgers, epochs, versions and starting cash unchanged; one legacy journey-1 commitment per old account at its starting cash; the signed commitment untouched; `epoch_orders` equals the stored orders of the current epoch (3, 2, 0); the redeemed payment kept; new tables empty; a commitment cannot be updated. A second application of each file fails and changes nothing, so they are safe exactly once and rely on the migration ledger. Deploy order: migrations before the code. Not a production D1 rehearsal.

## Not checked

- **Item 9, not done:** no scan for addresses, keys or provider URLs in committed files, and log lines were checked only for the wrong-cluster case (no URL in it). The reviewer who continues should run this first.
- Item 6 under true concurrency: the races were forced at one point with a database proxy, not run in parallel against real D1.
- Rate limits: two refusals then an answer grants; three give 503 with the intent usable; a limited second endpoint holds the grant (probe). Timing was not measured.
- Version 1: final 422, nothing granted, one row for repeated posts; capital keeps the nonce and then commits with a version 0 memo (probe).
- No live RPC, no mainnet, no deploy, no production data. The engineer's CPU benchmark was not rerun. `packages/engine` was not diffed.
- The contract file was not compared field by field with the answers.
