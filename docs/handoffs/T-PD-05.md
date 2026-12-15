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

## Result

All seven P1 findings are fixed, in A0's order (2, 1, 7, 4, 6, 5, 3), each one test-first. Two of the three P2 items are done. The third (legacy start time) needs a contract change in A0's `contracts/`, so it is left as described below. No change under `packages/engine`, and no fill, fee or slippage formula touched. No test deleted or skipped. Nothing deployed. No address or secret in any committed file.

Commands, run in `backend/` at 01:59 UTC on the handoff commit (code as of `5965d71` plus the budget tests):

| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | 0 | clean |
| `npx vitest run` | 0 | 19 files, 305 tests passed, 0 skipped |
| `git diff --stat main -- packages/engine` | 0 | empty |

Every new guard below was also mutation-checked: with the guard removed, its named test fails; with it restored, the suite passes.

## Findings → commits, code, tests

| # | Fix | Commits | Code (at `5965d71`) | Tests |
|---|---|---|---|---|
| 2 Payment attribution | The payment is the single top-level classic SPL `transfer`/`transferChecked` into the recipient's ATA. Authority = the session wallet, a signer, not a multisig. Mint, decimals and program checked. Unique balance records whose owner and mint agree. Credit equals the amount; the payer's debit is at least it. An ATA created in the same tx is accepted only with a matching create instruction. CPI → `TRANSFER_NOT_TOP_LEVEL`, two transfers → `AMBIGUOUS_PAYMENT`, Token-2022 → `WRONG_TOKEN`. | `28a1d62` | `src/pay/subscription.ts:168` `attributePayment` | `test/subscription.test.ts:500` "payment attribution (T-PD-05 finding 2)" |
| 1 Complete evidence | The status must carry `err` and an integer `slot`. The tx must match them (same slot, failed exactly when the status says so). `meta.err`, the inner, pre and post lists, consistent lamport arrays and a positive integer block time are all required, and the block time must not be more than 120 s in the future. Anything missing → `503 RPC_UNAVAILABLE`, nothing written, nonce or intent still usable. | `61d7856` | `src/lib/solana.ts:180` `parseTx`, `:253` `lookupOne` | `test/subscription.test.ts:556`; `test/capital.test.ts:499` |
| 7 One intent per purchase | Each instructions call is a new intent with stored terms and expiry (migration `0009`). `?reference=` retries the same intent; at most 10 open. Verify looks up the wallet's intents directly (`IN`), checks against the intent's stored terms, and requires a block time ≤ expiry. A second payment for a paid intent → `409 REFERENCE_ALREADY_PAID` plus a `payment_reconciliation` row. New `GET /v1/subscription/payment-intents/{reference}`. | `e88cbcb` | `src/pay/subscription.ts:80,113,133,253–300`; `migrations/0009_payment_intents.sql` | `test/subscription.test.ts:605` "one intent per purchase (T-PD-05 finding 7)" |
| 4 No unsigned capital | `ensureAccount` never creates capital: no commitment → `409 CAPITAL_NOT_COMMITTED`, whatever `CAPITAL_REQUIRED` says (missing or unknown setting fails closed). `policy.required` is always true; an unknown form → `memo_tx`. Legacy capital exists only as migration `0007` rows. Production config sets `memo_tx` and `"true"`. | `be74432` | `src/paper/paper.ts:83–85`; `src/paper/capital.ts:28–31`; `backend/wrangler.toml:29–34` | `test/capital.test.ts:253`, `:271`, `:283` |
| 6 Restart is one transition | (a) Every account write is fenced on the version **and** the latest committed journey (`?10 IS COALESCE(MAX(journey)…)`), so an order racing a commit loses and retries into the new journey. (b) Advancement and marks of the old journey stop at the next commitment's time (the cutoff). (c) The open count comes from the advanced state. (d) Commit, portfolio and journeys each complete a pending transition before answering, or answer a retryable `409 CONFLICT`. (e) A retry of the same commit (same nonce and tx) is idempotent → 201. | `bebb5ab` (note), `761696f` | `src/paper/paper.ts:129–132` fence, `:183–235` cutoff/roll, `:247` `completeTransition`; `src/paper/capital.ts:141,212,218` | `test/capital.test.ts:652` order racing a restart, `:684` interrupted rollover, `:696` bar after the cutoff, `:717` counts after advancement |
| 5 Cleanup never resets a journey | Idle cleanup never deletes an account that holds a commitment, so the ledger (cash, realized result, fees, epoch) stays. The epoch's order count lives on the account (`epoch_orders`, migration `0010`, backfilled from the stored rows), so pruning order rows cannot change any total. | `22066f6` | `src/lib/limits.ts:147–150`; `src/paper/paper.ts:129,209,421`; `migrations/0010_epoch_orders.sql` | `test/capital.test.ts:733` (a stop-loss, so nonzero losses and fees; 200 idle days, cleanup, then the kill switch summary) |
| 3 RPC trust | https only. The genesis hash is pinned to mainnet-beta `5eykt4Us…w2N9d` and checked once per isolate and endpoint; only a match is cached. A mismatch → the existing `503 RPC_UNAVAILABLE`, with the cause logged without the URL. The optional `SOLANA_RPC_URL_2` must be https and different from the first, else payments are `503 PAYMENTS_MISCONFIGURED` and capital is `503 RPC_NOT_CONFIGURED`. Both endpoints must agree on status kind, slot and every parsed effect (keys, instructions, inner, lamports, token balances, block time, failure). A disagreement → `503 RPC_DISAGREEMENT`, nothing granted, a row in `rpc_disagreements` (no URL stored), and the intent or nonce stays usable. | `b135c39`, `5965d71` | `src/lib/solana.ts:78` `rpcFrom`, `:85–100` genesis, `:103` `RpcDisagreement`, `:219` agreement, `:237` recording; `migrations/0011_rpc_disagreements.sql` | `test/subscription.test.ts:74` "RPC trust (T-PD-05 finding 3)" (wrong cluster, cache, bad second URL, agreement, disagreement on status, slot and effects); `test/capital.test.ts:763` |
| P2 Budgets | Verification has its own admission (30 per wallet and 600 global per 600 s), separate from issuing instructions. Capital, journeys and entitlement reads have a read budget (120 / 6000). | `e88cbcb` | `src/lib/limits.ts:69–75`; `src/app.ts:322,385` | `test/subscription.test.ts:150` "separate verify and read budgets" |

## Remaining risk (finding 3, as the packet asks)

- **With one endpoint, that provider is trusted.** The genesis pin stops a wrong cluster, not a lying or compromised mainnet provider. A provider that fabricates a finalized transaction can grant an entitlement or a commitment. Configure `SOLANA_RPC_URL_2` with a **different provider** before taking real payments; then both would have to lie identically.
- **Two endpoints that lag each other** answer `503 RPC_DISAGREEMENT` until they converge. The app retries, and each case is counted in `rpc_disagreements.seen`. No one is charged twice; an intent stays payable until its expiry, and a late report is accepted while the block time is within the intent.
- **The genesis check is cached per isolate**, so an endpoint whose provider later changes cluster is caught only by a new isolate. Agreement with a second provider covers that window.
- Neither endpoint's URL is stored or logged anywhere. It may carry a provider key.

## Not done, or for A0

1. **Legacy start time (P2) not marked unknown.** `started_ts` is a required number in `contracts/openapi.yaml`, which A0 owns. Marking it unknown needs `started_ts: null` (or a flag) in the contract first. Until then, a migration-0007 journey shows the account's last update as its start. Your decision.
2. **Payments default (P2).** The review asks for opt-in per environment. The founder approved default-on in T-PD-03 (`PAYMENTS_ENABLED` is the off switch). Left as the founder decided; your call if it should flip.
3. **Migration `0010` backfill** counts the order rows that still exist. Rows pruned before this migration (90 days) cannot be recovered. No production accounts are affected if none is older than 90 days.
4. **`CAPITAL_COMMITMENT_FORM="message"`** (sign-in-wallet message, no tx) is still selectable by explicit config, for tests. Production uses `memo_tx`, and an unknown value falls back to `memo_tx`.
5. **To deploy (not done by me):** apply migrations `0009`, `0010` and `0011`, and optionally `wrangler secret put SOLANA_RPC_URL_2`.
6. **App (T-PD-04, third engineer):** follow contract notes 2, 4 and 5 above (keep the reference of the purchase in progress, send it on verify, and retry the same commit body on `409 CONFLICT`). The WIP is in `.worktrees/paymobile` at `2d1666e`, with notes in `WIP.md`.

## Addendum (A0 live probe, 2026-12-15)

### Contract change (committed before the code)

- `POST /v1/paper/capital/commit` and `POST /v1/subscription/verify` add a final **`422 TX_VERSION_UNSUPPORTED`**: the transaction is a version the backend does not read (RPC error -32015 at `maxSupportedTransactionVersion: 0`). It is not retryable with the same signature. Commit writes nothing and the nonce stays usable for a new (version 0 or legacy) transaction. Verify grants nothing and records the signature in `payment_reconciliation` (reason `TX_VERSION_UNSUPPORTED`), since the payment may be real.
- No other change. A rate-limited RPC (HTTP 429 or -32005) is retried at most twice inside the request, then answers the existing `503 RPC_UNAVAILABLE`.

### (a) Bounded retry on rate limits, (b) version 1 transactions

Commit `ff607a2` (the contract note `7e80d45` came first). Both tests were red before the code.

- **(a)** `call()` in `backend/src/lib/solana.ts` treats HTTP 429 and JSON-RPC -32005 as rate limits. It retries at most twice, after 150 ms and then 300 ms (450 ms in all), then answers `503 RPC_UNAVAILABLE`. Any other failure is not retried. Tests (`backend/test/subscription.test.ts`, describe "T-PD-05 addendum: rate-limited RPC and unsupported transaction versions"):
  - "retries a rate limit (HTTP 429) at most twice inside the request, then answers 503 RPC_UNAVAILABLE"
  - "retries a rate limit (error -32005) at most twice inside the request, then answers 503 RPC_UNAVAILABLE"
  - Each checks that two refusals then an answer grant the payment within the same request, that three refusals give exactly three lookups and a 503, that each request finishes under 2 s, and that the intent is still usable afterwards.
- **(b)** JSON-RPC -32015 is the new `TxVersionUnsupported`, a final `422 TX_VERSION_UNSUPPORTED`. Version 1 is never parsed. Commit writes nothing and keeps the nonce. Verify grants nothing and records the signature once in `payment_reconciliation` (reason `TX_VERSION_UNSUPPORTED`; amount and reference are `unknown` unless the reference was sent). Tests:
  - "a version 1 payment is a final 422 TX_VERSION_UNSUPPORTED: nothing granted, recorded for reconciliation, no retry loop" (`backend/test/subscription.test.ts`)
  - "T-PD-05 addendum: a version 1 memo transaction is a final 422 TX_VERSION_UNSUPPORTED; nothing written, the nonce stays usable" (`backend/test/capital.test.ts`; the same nonce then commits with a version 0 transaction)
- Mutation check: allowing a third retry, or removing the -32015 branch, fails all four tests.

### (c) CPU cost against the Workers free plan (~10 ms per request)

`backend/bench/cpu.ts` runs each path 200 times after 20 warm-up runs, with every RPC answer stubbed. It measures wall-clock time with no I/O wait, so the figures are an upper bound on CPU. D1 and the session check are not included. Run on Node 26.5 on the founder's Mac:

| Path | Median | Worst |
|---|---|---|
| ATA derivation (recipient, USDC) | 0.196 ms | 0.300 ms |
| On-curve test (one candidate) | 0.220 ms | 0.471 ms |
| Commit verification (status, tx, parse, memo check) | 0.024 ms | 0.249 ms |
| Subscription verify (recipient ATA, status, tx, parse, references, attribution) | 0.246 ms | 0.855 ms |

Every median is more than 20 times below the 5 ms threshold, so nothing was cached or cut and no verification rule changed; the before and after figures are the same. Worker CPUs may be slower than this machine, and that margin covers it. If the recipient's ATA ever needs caching, it is constant per isolate (`payConfig`, `backend/src/pay/subscription.ts:48`).

Commands at the addendum commit, in `backend/`: `npx tsc --noEmit` exits 0 (now including `bench/`). `npx vitest run` exits 0: 19 files, 309 tests passed, 0 skipped.

## T-PD-10 F2 (P1), backend half

### Contract change (committed before the code)

`POST /v1/subscription/verify`: no new code and no new field.
- **Late reports are accepted.** A payment that names one of the wallet's intents and landed inside it (block time from the intent's issue, less 120 s of clock skew, up to its `reference_expires_ts`) is granted however late it is reported, for as long as the intent is retained (7 days from issue). `422 TX_TOO_OLD` now means only that the payment landed **before** its intent was issued. It no longer depends on the time of the report (`PAYMENT_MAX_AGE_S` sets the intent's lifetime and nothing else).
- **Refusals that may be real are recorded.** Every final refusal (4xx) given after the transaction was read and showed a credit into the recipient's USDC account writes the signature to `payment_reconciliation`, with the refusal code as `reason`, the credited amount and the block time. This covers `REFERENCE_EXPIRED`, `TX_TOO_OLD`, `REFERENCE_MISSING`, `AMBIGUOUS_PAYMENT`, `WRONG_PAYER`, `TRANSFER_NOT_TOP_LEVEL`, `AMOUNT_TOO_LOW` and `REFERENCE_ALREADY_PAID`; `TX_VERSION_UNSUPPORTED` was already recorded. Each signature is recorded once. The status code and code the app sees are unchanged. Retryable answers (404, 409 `TX_NOT_FINALIZED`, 503) record nothing here.

### Result

Code commit `03dc778` (the contract note `36f3aa8` came first). Both behaviours were red before the code.

- `backend/src/pay/subscription.ts:277–295`: the report-age check (`TX_TOO_OLD` when the block time was more than `PAYMENT_MAX_AGE_S` before the verify) is gone. All verification after the transaction is read moved, unchanged, into `grant()` (`:297`). A final 4xx from `grant()` (except `SIGNATURE_ALREADY_REDEEMED`) records the signature with `INSERT OR IGNORE` in `payment_reconciliation`, but only for a transaction that did not fail and credited the configured mint into the recipient's account (`:286`). The row holds the refusal code, the credited amount, the block time and the reference (the one sent, else the first one the transaction names, else `unknown`).
- Unchanged rules: an intent of this wallet named in the transaction, its stored terms, attribution, `TX_TOO_OLD` for a block time before the intent was issued (`:314`), `REFERENCE_EXPIRED` after its expiry, a single grant per intent, and the signature as primary key. Once the intent is deleted (7 days after issue, by housekeeping), verify answers `REFERENCE_MISSING` without calling the RPC, as before.
- Tests, `backend/test/subscription.test.ts:192`, describe "T-PD-10 F2: a real payment is never refused for good without a record":
  - "a payment that landed inside its intent is accepted however late it is reported, while the intent is retained" (reported 6 days 23 hours later, after housekeeping: 200, 30 days from the report)
  - "after the 7-day retention the intent is gone: refused before any RPC call, as before"
  - "every final refusal after a credit into the recipient's account was seen is recorded once, with its code" (`REFERENCE_EXPIRED`, `TX_TOO_OLD`, `AMOUNT_TOO_LOW`, `WRONG_PAYER`, `REFERENCE_MISSING`; each asked twice, one row each)
  - "records nothing when no credit into the recipient's account was seen, or the answer is retryable" (`TX_FAILED`, `WRONG_RECIPIENT`, `TX_NOT_FINALIZED`, `TX_NOT_FOUND`)
- The existing case "refuses unfinalized, unknown, failed, too old and pre-reference transactions" still passes unchanged: its "too old" payment landed before its intent was issued.
- Mutation check: putting the report-age check back fails the late-report test; removing the recording fails the reconciliation test.
- Remaining risk: the reconciliation row records the wallet that asked, which may not be the payer (anyone may submit a public signature). Each signature is recorded once, and the first asker's address is kept. The founder settles from the transaction itself, so the row is a pointer, not proof. Verify admission bounds how many rows can be written (30 per wallet, 600 overall, per 600 s).

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 313 tests passed, 0 skipped.

## QAS recheck at `69b00d9` (main:docs/reviews/qa/T-PD-05-recheck.md)

### Contract change (committed before the code)

No new code, no new field.
- **A block time ahead of the backend clock is never accepted** (`POST /v1/subscription/verify` and `POST /v1/paper/capital/commit`). A finalized transaction whose block time is after backend time answers `409 TX_NOT_FINALIZED` ("try again in a few seconds"). Nothing is consumed (no intent spent, no nonce used, no reconciliation row), and the same request succeeds once backend time reaches the block time. A block time more than 120 s ahead stays `503 RPC_UNAVAILABLE` (implausible evidence), which is also retryable.
- **The lower bound is one stated skew of 120 s on both flows.** A payment is accepted from its intent's issue time minus 120 s; a commitment memo from its message's issue time minus 120 s (it was 60 s). One second earlier gives `422 TX_TOO_OLD`. The reason: Solana's block time is a stake-weighted estimate that can trail the backend's clock. The skew grants nothing by itself, because the reference and the nonce are random and unknown before they are issued. Upper bounds are exact: `reference_expires_ts` and the message's `expires_ts`.
- `422 TX_VERSION_UNSUPPORTED` keeps its code; its message now says to keep the signature and contact support, never to send again.

### Result

Code commit `c0ee3fd` (the contract note `00ab75d` came first). Every new P1 test was red before the code, and mutation-checked after it: with the fix removed, its tests fail.

- **P1.1, refusals reconcile against the intent's own terms.** `backend/src/pay/subscription.ts:284–300`. On a final refusal, the credit is measured against the current configuration **and** the stored mint and recipient account of every intent of this wallet that the request (`reference`) or the transaction (memo or account key) names. The best positive credit is recorded once per signature (`INSERT OR IGNORE`, signature primary key), with the matched intent's reference. Nothing is granted.
  - Tests, `backend/test/subscription.test.ts:265`, describe "QAS recheck P1.1: a refusal reconciles against the intent's own terms across a change of recipient", for both lookup forms (memo and `reference`):
    - "found by memo: a late payment to the old recipient is recorded once and grants nothing" (and the same for reference): asked twice, one row, 0 grants
    - "found by memo: an in-window payment to the old recipient still grants after the change" (and the same for reference)
- **P1.2, no future block, exact windows.** `backend/src/lib/solana.ts:314`: a block time after backend time is `not_finalized`, so `409 TX_NOT_FINALIZED` with nothing consumed. More than 120 s ahead stays `503`. One stated lower skew, `CHAIN_CLOCK_SKEW_S = 120` (`backend/src/lib/solana.ts:258`), used by both flows (`backend/src/paper/capital.ts:115`; `backend/src/pay/subscription.ts:323`). Upper bounds are exact.
  - Tests, both boundaries on both flows:
    - `backend/test/subscription.test.ts:296`, describe "QAS recheck P1.2: the payment window, both boundaries": future block retryable then granted at equality; issue −120 s accepted, −121 s `TX_TOO_OLD`; expiry accepted, expiry +1 s `REFERENCE_EXPIRED`
    - `backend/test/capital.test.ts:800`, describe "QAS recheck P1.2: the commitment window, both boundaries": future block retryable with the nonce unused, then 201; issue −120 s accepted, −121 s `TX_TOO_OLD`; expiry accepted, +1 s `CAPITAL_NONCE_EXPIRED`
  - The `memoFlow` test helper now reports its transaction 10 s after the block lands. It used to report 5 s **before** the block time, which P1.2 now refuses.
- **P2, RPC origins and redirects.** `backend/src/lib/solana.ts:75` `httpsOrigin`: the second endpoint is compared by parsed origin, so a trailing slash, a path, a query or letter case is the same endpoint, and credentials in the URL are refused. `:154`: `redirect: "manual"`, so a 3xx is `503 RPC_UNAVAILABLE`. Tests: "a second endpoint must be https and differ from the first, or payments fail closed" (extended with those cases), and "no RPC call follows a redirect (QAS recheck P2), and a redirect answer is a retryable 503".
- **P2, no real wallet in tests.** The real mainnet taker address and its ATA are gone from the branch (`git grep` finds neither). They are replaced by "matches synthetic vectors for the classic token and Token-2022 programs (QAS recheck P2: no real wallet in this file)" (`backend/test/subscription.test.ts:378`). Its vectors were computed independently with `@solana/kit` `getProgramDerivedAddress` for `fixtureAddress("synthetic-taker")`. This loses the anchor to real chain data, but the program ids remain pinned against the app's swap code by the program-id test.
- **P3, message only.** `TX_VERSION_UNSUPPORTED` now says not to send again, and to keep the signature and contact support.

### Left open (one sentence each)

- **Independent RPC providers:** single-provider mode still trusts that provider's finality and effects. Two operationally independent providers in `SOLANA_RPC_URL`/`SOLANA_RPC_URL_2` are a deployment check for paid production that code cannot prove.
- **Cutover and retention:** a reference issued before migration `0009` has no stored terms and cannot redeem automatically, and housekeeping drops intents 7 days after issue. Drain or inventory open references before migrating, and keep a support late-claim path (reconciliation rows are never deleted).
- **Payments default-on and paused verification:** `PAYMENTS_ENABLED` is on by default (founder decision), and switching it off also pauses verification of payments already made. Both are A0's call.
- **Scheduled-job error text** (`backend/src/lib/limits.ts:166–171`) is stored truncated but not allow-listed. It holds no URL today, but an allow-list of codes would be safer.
- **Reconciliation is a lead, not proof:** the row keeps the first wallet that reported the signature, which may not be the payer. Settle from the transaction itself and check earlier grants before paying anything back.
- **Legacy start time:** journeys from migration `0007` still show the account's last update as their start. Marking it unknown needs `started_ts` to be nullable in `contracts/openapi.yaml` (A0).

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 324 tests passed, 0 skipped.

## T-PD-12: wallets that add instructions (Phantom)

### Contract change (committed before the code)

`POST /v1/paper/capital/commit` (memo transaction): no new code and no new field.
- **Accepted now:** besides the one exact Memo, a transaction may hold ComputeBudget instructions and Lighthouse assertion instructions (program `L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95`).
  - The id was verified from the Lighthouse README, github.com/jac0xb/lighthouse, "Addresses": the same id for devnet and mainnet-beta.
  - Phantom's page, docs.phantom.com/developer-powertools/lighthouse, says Phantom "may" add "Lighthouse assertion instructions" but does not print the id.
  - The only inner instructions accepted are Lighthouse's own.
- **Stricter, for every memo transaction:**
  - every account's lamport balance is unchanged, except the fee payer's, which falls by exactly the fee;
  - no token balance changes.
  - Anything else is still `422 TX_EXTRA_INSTRUCTION`, as is any other program (System, Token or other) at top level or inner.
- `POST /v1/subscription/verify`: unchanged. ComputeBudget and Lighthouse instructions beside the transfer, the idempotent ATA create and the memo were already ignored; attribution keeps its rules.

### Result

Code commit `5a39216` (the contract note `1a6e681` came first). The acceptance test was red before the code.

- **Program id.** I verified `L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95` myself, not taken from the brief. The Lighthouse README (github.com/jac0xb/lighthouse, "Addresses") gives it for devnet and mainnet-beta. Phantom's page (docs.phantom.com/developer-powertools/lighthouse) confirms that Phantom may add "Lighthouse assertion instructions" but prints no id. The README does not state that assertions never move funds, so the backend checks the effects itself (below) instead of trusting the program.
- **Code.**
  - `backend/src/lib/solana.ts:15` `LIGHTHOUSE_PROGRAM`.
  - `backend/src/lib/solana.ts:186`: `fee` is now a required part of parsed evidence; a missing `meta.fee` is incomplete evidence, `503`.
  - `backend/src/paper/capital.ts:106–136` `checkMemoTx` requires all of the following, otherwise `422 TX_EXTRA_INSTRUCTION`:
    - one memo equal to the message;
    - other top-level instructions only ComputeBudget or Lighthouse;
    - inner instructions only Lighthouse;
    - every lamport balance unchanged except the fee payer's, which falls by exactly `meta.fee`;
    - token balances identical before and after (a balance that appears, disappears or is duplicated counts as a change).
- **Tests.**
  - `backend/test/capital.test.ts:455`, describe "T-PD-12: a wallet that adds ComputeBudget and Lighthouse instructions (Phantom)":
    - "accepts the one exact memo beside ComputeBudget and Lighthouse instructions, with only the fee paid": two ComputeBudget, a Lighthouse assertion at the end, a Lighthouse inner instruction, and an asserted token account whose balance does not change.
    - "still refuses anything else as TX_EXTRA_INSTRUCTION: other programs, inner moves, lamport or token changes": a System transfer beside Lighthouse; a Token transfer beside ComputeBudget; a program one character off the Lighthouse id; a System transfer inside Lighthouse; the wallet paying 1 lamport more than the fee; another account gaining a lamport; a token balance changing; a token balance appearing. No commitment and no nonce used.
  - `backend/test/subscription.test.ts:350`, same describe, confirming verify **without a code change**:
    - "accepts the single top-level transfer beside the idempotent ATA create, the memo, ComputeBudget and Lighthouse": 12 USDC granted.
    - "attributes by the same rules: a short amount, a CPI transfer and two transfers are still refused": `AMOUNT_TOO_LOW`, `TRANSFER_NOT_TOP_LEVEL` and `AMBIGUOUS_PAYMENT`, each with Phantom's additions.
- Mutation check: removing the inner, lamport and token guards fails the refusal test. All earlier memo tests pass unchanged.
- Not covered: if Phantom's Lighthouse ever writes to a memory account it creates (rent paid by the wallet), the lamport rule refuses that commitment as `TX_EXTRA_INSTRUCTION`. The nonce stays usable; the fix would be an explicit, tested allowance for that exact shape.

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 328 tests passed, 0 skipped.
