# Handoff T-PD-03: fixed paper capital (with journeys and the kill switch) and the 12 USDC subscription

Owner: EL2 (backend). Branch `agent/pay`, worktree `.worktrees/pay`. Written 2026-12-15 ~01:30 UTC. Nothing deployed, no migration run against production.

## Summary

- **Part A (commit `324c283`).** Paper capital is committed once per **numbered journey**. The backend issues a short, human-readable message (wallet, journey, amount, nonce, issue and expiry time). Production requires an **on-chain memo transaction**: finalized, successful, signed by the session wallet, exactly one Memo instruction whose text **equals the issued message**, and nothing but ComputeBudget instructions besides (no inner instructions). Committed capital never changes. `POST /v1/paper/reset` now answers `409 CAPITAL_FIXED` for any committed wallet. The **kill switch** is the only way to restart: a challenge with `restart: true` issues a message for journey N+1 that says "Kill switch: this ends journey N and starts journey N+1." Once its memo transaction is verified, journey N is closed by the existing reset rules (pending and open orders cancelled as `USER_CANCELLED`, new epoch, new ledger at the new capital). Its final figures are kept in `journey_summaries`, which a database trigger makes read-only and undeletable. Every account read returns `journey`. Existing accounts are backfilled as **legacy** journey-1 commitments at their starting cash (10,000), with no signature.
- **Part B (commit `2447abd`).** A 30-day entitlement for each verified payment of **12.00 USDC** (`12000000` base units, 6 decimals, mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`) into the recipient's **associated USDC token account**, which is derived from the configured owner address. There is no automatic renewal: a payment made while active extends the period, and one made after expiry starts again from now. Payments default to **on** in `wrangler.toml`, per the founder; `PAYMENTS_ENABLED` is the off switch. The recipient address, RPC URL and allow-list are Worker secrets and appear in no committed file.
- No change to fills, fees, slippage or any ledger arithmetic (`packages/engine` untouched).

## Founder decisions applied (A0 messages during the task)

1. The memo transaction is the required form, and the memo equals the issued message. `CAPITAL_COMMITMENT_FORM="memo_tx"` in `wrangler.toml`. Any value other than the exact word `message` falls back to `memo_tx` (fail closed). `message` is used by tests only.
2. The user picks the amount once per journey, within `CAPITAL_MIN_MICRO_USD`..`CAPITAL_MAX_MICRO_USD` (100 to 1,000,000 USD, whole cents). Setting min = max fixes one amount for everyone.
3. 12 USDC, 30 days, no auto-renewal, verified against the recipient's ATA. Native SOL and Token-2022 are **not** supported (USDC on the classic token program only).
4. Payments on by default, with the off switch kept.
5. Kill switch, numbered journeys and read-only history (criterion 3 as revised, and T-PD-04 criterion 2a).

## Changed files

| File | What |
|---|---|
| `backend/migrations/0007_capital.sql` | `capital_nonces`, `capital_commitments` (PK address+journey, immutable trigger, unique nonce and tx signature), `journey_summaries` (no update, no delete), `paper_accounts.journey`, legacy backfill |
| `backend/migrations/0008_subscription.sql` | `payment_references`, `subscription_payments` (signature PK; columns: signature, address, amount, paid_ts, expires_ts) |
| `backend/src/lib/solana.ts` | new: signature format check, ed25519 on-curve test, PDA/ATA derivation, JSON-RPC reader (fails closed), `jsonParsed` shape check, token balance deltas |
| `backend/src/paper/capital.ts` | new: policy, message, challenge, commit (memo verifier), journey history |
| `backend/src/paper/paper.ts` | account carries `journey`. Accounts are created from the latest commitment, and a wallet with none gets a legacy commitment unless `CAPITAL_REQUIRED="true"`. Lazy journey rollover in `transact`; reset refusal; `journey` in the portfolio |
| `backend/src/pay/subscription.ts` | new: config, entitlement, instructions, verify |
| `backend/src/app.ts` | 7 routes, throttles, `private, no-store` on `/v1/subscription*` |
| `backend/src/lib/limits.ts` | `capital*` and `pay*` limits; housekeeping deletes expired commitment nonces and payment references older than 7 days |
| `backend/env.d.ts`, `backend/wrangler.toml` | new configuration (no secret, no wallet address) |
| `backend/test/capital.test.ts`, `subscription.test.ts`, `solana-fixtures.ts` | new tests and fixtures (fake RPC, label-derived addresses) |
| `backend/test/helpers.ts` | `resetDb` also clears the new tables (except `journey_summaries`, which cannot be deleted) |
| `backend/test/research-paper.test.ts`, `recheck2.test.ts`, `recheck3.test.ts` | the 4 tests that reset (see below) |

## Commands run (in `backend/` unless noted)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | 0 vulnerabilities |
| `npx tsc --noEmit` (baseline) | 0 | |
| `npx vitest run` (baseline) | 0 | 17 files, 217 tests |
| `node ata-vector.mjs` (scratchpad, imports `@solana/addresses` read-only from the eng worktree) | 0 | 3 ATA vectors, used as fixtures |
| `npx vitest run test/capital.test.ts` | 0 | 31 passed |
| `npx vitest run --exclude test/subscription.test.ts` | 1, then 0 | 4 reset tests failed as expected, adapted, 248 passed |
| `npx tsc --noEmit` (final) | 0 | |
| `npx vitest run` (final) | 0 | **19 files, 269 tests passed** (217 existing + 31 capital + 21 subscription); none skipped or deleted |
| `git grep -nE "CG-[A-Za-z0-9]{16,}"` (repo root) | 1 | no match |

### The four existing tests that reset (criterion 4 allows these)

- `research-paper`, "cancels a pending order…": the reset now asserts `409 CAPITAL_FIXED` (contract-valid), with no `RESET` event and history kept.
- `research-paper`, "emits BARRIERS_AT_FILL…": the reset was only clean-up between scenarios. It now asserts `CAPITAL_FIXED`, and the second scenario runs unchanged without it.
- `recheck2`, "a reset of an untouched account writes nothing": the fresh-wallet part is unchanged. After trading, the reset is refused and writes nothing.
- `recheck3`, "a committed reset is returned as a success…" (T3-04): the reset path still exists for a wallet without a commitment, so this regression removes the order's legacy commitment first and runs unchanged.

## Endpoint contracts (for T-PD-04 and for A0 to add to `contracts/openapi.yaml`, which I do not own)

Every endpoint needs `Authorization: Bearer <session>` (`401 UNAUTHORIZED` otherwise) and answers `cache-control: private, no-store`. Errors use the existing `{ code, message }`. Writes are throttled per wallet (`429 RATE_LIMITED` with `Retry-After`).

**Portfolio change:** `GET /v1/paper/portfolio` has a new `journey` field (integer, or `null` before any commitment). The `/v1/paper/reset` 409 now also covers `CAPITAL_FIXED`.

### `GET /v1/paper/capital`
```json
{ "address": "…", "journey": 2, "committed": true, "amount_micro_usd": 2500000000, "committed_ts": 1800000615,
  "legacy": false, "signature_verified": false, "tx_signature": "5x…",
  "policy": { "form": "memo_tx", "required": false, "min_micro_usd": 100000000, "max_micro_usd": 1000000000000 } }
```
Before any commitment, `journey`, `amount_micro_usd`, `committed_ts` and `tx_signature` are `null` and `committed` is `false`.

### `POST /v1/paper/capital/challenge`  body `{ "amount_micro_usd": 2500000000, "restart": true }` (`restart` optional; true = kill switch)
`200`:
```json
{ "nonce": "32 hex", "journey": 2, "ends_journey": 1, "amount_micro_usd": 2500000000, "message": "…", "memo": "…same text…",
  "message_sha256": "hex", "expires_ts": 1800001515, "form": "memo_tx" }
```
Message (≤ 400 bytes; the app puts `memo` verbatim into one Memo instruction):
```
tradefolio.fi paper capital commitment
Wallet: <address>
Journey: 2
Capital: 2,500.00 USD (virtual)
This commits virtual capital. It moves no funds. It cannot be changed.
Kill switch: this ends journey 1 and starts journey 2.        <- only for journey > 1
Chain ID: mainnet
Nonce: <32 hex>
Issued At: <ISO>
Expires At: <ISO, issued + 15 min>
```
Errors: `422 CAPITAL_OUT_OF_RANGE`, `409 CAPITAL_ALREADY_COMMITTED` (committed and `restart` not true), `400 BAD_REQUEST`.

### `POST /v1/paper/capital/commit`  body `{ "nonce": "…", "tx_signature": "<base58>" }` (plus `signed_message`, `signature` in base64 for the test-only message form; verified if sent)
`201`: the `GET /v1/paper/capital` object. For a kill switch, the old journey is closed in the same request (or lazily by the next account read if that write loses a race).
Errors: `400 INVALID_TX_SIGNATURE`, `422 CAPITAL_NONCE_UNKNOWN`, `409 CAPITAL_NONCE_USED`, `409 CAPITAL_NONCE_EXPIRED`, `409 CAPITAL_ALREADY_COMMITTED` (this journey already has capital, e.g. a stale second kill switch), `422 TX_REQUIRED`, `422 TX_NOT_ACCEPTED` (message form only), `422 SIGNATURE_REQUIRED` (message form only), `422 MESSAGE_MISMATCH`, `422 SIGNATURE_INVALID`, `409 TX_ALREADY_USED`, `404 TX_NOT_FOUND` (retry), `409 TX_NOT_FINALIZED` (retry), `422 TX_FAILED`, `422 TX_EXTRA_INSTRUCTION`, `422 TX_WRONG_SIGNER`, `422 MEMO_MISMATCH`, `422 TX_TOO_OLD`, `503 RPC_UNAVAILABLE` (retry; the nonce is not spent), `503 RPC_NOT_CONFIGURED`.

### `GET /v1/paper/journeys`
```json
{ "address": "…", "current_journey": 2, "journeys": [ { "journey": 1, "capital_micro_usd": 2500000000, "started_ts": 0, "ended_ts": 0,
  "final_cash_micro_usd": 0, "final_equity_micro_usd": 0, "realized_pnl_micro_usd": 0, "fees_paid_micro_usd": 0, "orders_total": 1, "orders_open_at_end": 1 } ] }
```
Newest first, at most 200. The equity of an open position is marked at the last stored close.

### `POST /v1/paper/orders`
New error: `409 CAPITAL_NOT_COMMITTED`, only when `CAPITAL_REQUIRED="true"`.

### `GET /v1/subscription`
```json
{ "address": "…", "active": true, "until_ts": 1802592640, "source": "PAYMENT", "payments_open": true }
```
`source` is `PAYMENT`, `ALLOWLIST` (with `until_ts: null`) or `null`. When inactive, `until_ts` is the last expiry or `null`. A paid entitlement stays active if payments are later switched off.

### `GET /v1/subscription/payment-instructions`
```json
{ "recipient": "<owner, from secret>", "recipient_token_account": "<its USDC ATA>", "mint": "EPjF…Dt1v", "token_symbol": "USDC", "decimals": 6,
  "amount": "12000000", "amount_display": "12.00", "period_days": 30, "auto_renew": false,
  "reference": "<base58, 32 bytes>", "memo": "tradefolio.fi subscription <reference>", "reference_expires_ts": 1800086400,
  "solana_pay_url": "solana:<recipient>?amount=12&spl-token=…&reference=…&label=tradefolio.fi&message=…&memo=…" }
```
T-PD-04 builds: an idempotent ATA create for `recipient`, one `transferChecked` of `amount` of `mint` into `recipient_token_account`, and a Memo carrying `memo`. The reference is also accepted as a read-only account key (Solana Pay). An unspent reference is reused for half of the acceptance window.
Errors: `403 PAYMENTS_NOT_OPEN` ("Payments are not open yet."), `503 PAYMENTS_MISCONFIGURED` (recipient, mint, amount, decimals or RPC URL missing or invalid).

### `POST /v1/subscription/verify`  body `{ "signature": "<base58>" }`
`200`: the entitlement object plus `"signature"`. A payment while active adds 30 days to the current expiry.
Errors: `403 PAYMENTS_NOT_OPEN`, `503 PAYMENTS_MISCONFIGURED`, `400 INVALID_SIGNATURE`, `409 SIGNATURE_ALREADY_REDEEMED`, `422 REFERENCE_MISSING` (none issued, another wallet's, already spent, or absent from the transaction), `404 TX_NOT_FOUND` (retry), `409 TX_NOT_FINALIZED` (retry), `422 TX_FAILED`, `422 TX_TOO_OLD` (older than `PAYMENT_MAX_AGE_S`, default 24 h, or older than its reference), `422 WRONG_PAYER`, `422 AMOUNT_TOO_LOW`, `422 WRONG_TOKEN`, `422 WRONG_RECIPIENT`, `503 RPC_UNAVAILABLE` (retry; nothing granted, reference not spent).

## Configuration and deploy notes for A0

- Migrations `0007_capital.sql` and `0008_subscription.sql` must be applied before the Worker that uses them. `0007` backfills every existing account as legacy journey 1.
- Secrets to set at deploy (`wrangler secret put …`): **`PAYMENT_RECIPIENT`** (the founder's wallet, the owner address, not the token account) and **`SOLANA_RPC_URL`** (https; mainnet; it must support `getSignatureStatuses` with `searchTransactionHistory` and `getTransaction` with `jsonParsed` at `finalized`). Optional: `SUBSCRIPTION_ALLOWLIST`. Without the first two, instructions and verify answer `503 PAYMENTS_MISCONFIGURED`, and memo commitments answer `503 RPC_NOT_CONFIGURED`.
- Non-secret defaults in `wrangler.toml`: `CAPITAL_COMMITMENT_FORM="memo_tx"`, `CAPITAL_REQUIRED="false"`, capital range 100 to 1,000,000 USD, `PAYMENTS_ENABLED="true"`, USDC mint, `PAYMENT_AMOUNT="12000000"`, `PAYMENT_DECIMALS="6"`, `PAYMENT_MAX_AGE_S="86400"` (accepted range 600 to 259200).
- `CAPITAL_REQUIRED` stays `"false"` until the T-PD-04 app ships, so the v0.1 app keeps trading: its first order creates a legacy 10,000 journey-1 commitment. Set it to `"true"` once every client has the commit flow.

## Threat note

| Endpoint | What an attacker could try | What stops it |
|---|---|---|
| all new | Act for another wallet | The wallet is always the session address. Nonces, references, commitments and payments are looked up by (id, session address); another wallet's nonce or reference is "unknown" or "missing" |
| all new | Flood writes or RPC calls | Per-wallet and global limiters (capital 30 and pay 20 per 10 min per wallet; 600 global each), checked before any RPC call. Cheap refusals (format, replay, no reference) run before RPC. Instructions reuse an unspent reference, so repeated GETs do not grow the table |
| capital/challenge | Pick a capital out of range, or change it later | Range and whole cents are checked server-side. A second challenge for a committed journey is refused. A commitment row cannot be updated (trigger), and (address, journey) is the primary key |
| capital/commit | Replay someone else's memo transaction or their signed message | The memo must equal *this* wallet's issued message (wallet, nonce, journey inside), the session wallet must be a signer, and the message signature must verify against the session address. `tx_signature` and `nonce` are unique |
| capital/commit | Smuggle a transfer or other program into the commitment transaction | Exactly one memo plus ComputeBudget only; any other top-level or inner instruction gives `TX_EXTRA_INSTRUCTION` |
| capital/commit | Unfinalized, failed or forked transaction | Finalized status from `getSignatureStatuses`, then `getTransaction` at `finalized`; `meta.err` must be null |
| capital/commit | Double kill switch, or a race between restart and orders | Journey N+1 is inserted under the (address, journey) primary key in the same transaction that spends the nonce. The rollover runs inside the version-guarded paper write, and the summary uses INSERT OR IGNORE, so it is written once |
| capital/commit (kill switch) | Hide a bad journey by restarting | Summaries can be neither updated nor deleted (triggers), journeys are numbered, and every account read returns the number. The restart needs a new on-chain transaction |
| paper/reset | Quietly reset committed capital | `409 CAPITAL_FIXED` for any committed wallet, legacy included |
| subscription/verify | Replay one payment (same or another wallet, or concurrently) | The signature is the primary key; a pre-check answers before the RPC; the reference update and payment insert run in one transaction (`changes() = 1`). The concurrency test grants once |
| subscription/verify | Redeem someone else's payment | Fee payer or token source owner must be the session wallet (`WRONG_PAYER`), and an unspent reference issued to the session wallet must be in the transaction |
| subscription/verify | Pay less, in another token, to another account, or to a non-ATA account of the recipient | Net increase of the configured mint in the recipient's derived ATA only (pre/post token balances, so CPI and `transfer` vs `transferChecked` do not matter): `AMOUNT_TOO_LOW`, `WRONG_TOKEN` or `WRONG_RECIPIENT` |
| subscription/verify | Reuse an old payment or reference | Block time within `PAYMENT_MAX_AGE_S` and not before its reference was issued (2 min skew); a reference is spent on use |
| subscription/verify | A malicious or broken RPC answer | Shape-checked, and `signatures[0]` must equal the requested signature; anything unexpected gives `503 RPC_UNAVAILABLE` and grants nothing. The RPC URL is never echoed (tested) |
| instructions | Swap the recipient through the client | The recipient comes only from the Worker secret; T-PD-04 also pins the mint and a maximum price in the app |
| all | Steal funds or keys | The backend has no private key, never signs, never sends a transaction, and stores only: wallet, signature, amount, time and expiry (payments); references are kept 7 days |

## Limitations

- **`contracts/openapi.yaml` is not updated** (A0 owns it). The new endpoints are documented above. The existing portfolio and reset assertions still validate, because extra fields are allowed.
- The entitlement is **not enforced** on any endpoint yet. `entitlement()` in `src/pay/subscription.ts` is ready for the T-PD-01 plan and diary routes.
- A user who pays but does not verify within `PAYMENT_MAX_AGE_S` (24 h) gets `TX_TOO_OLD` and must be helped by hand. T-PD-04 verifies right after finality and offers "Check again". The window can be raised to 3 days.
- A journey that ended without trading, or whose account was pruned after 180 idle days, is summarized from its commitment (capital, no orders).
- The reset path is kept for a wallet with no commitment. Once `0007` is applied, every account has one.
- Verification is tested only against the fake RPC (no network calls from tests, as required). The `jsonParsed` field shapes follow the Solana RPC; the first real check is QAS or the founder on mainnet.
- The founder decided payments ship even if the security review has not passed (brief, 2026-12-15). My packet says QAS review is required before any deploy. That conflict is A0's to resolve with the founder.

## Blockers

None.

## Next dependency

QAS security review of `324c283` and `2447abd`. A0 adds the contract, sets the two secrets, applies `0007` and `0008`, then deploys after founder approval. T-PD-04 (app capital, kill switch and payment flows) can start from the contracts above.

## Addendum, 2026-12-15 ~01:45 UTC: two fixes found while starting T-PD-04 (QAS, please review this commit too)

1. **Wrong program ids (severity: blocking; every real commitment and payment would have been refused).** `src/lib/solana.ts` had an invented Memo v2 id and an invented Associated Token Account program id. My test vectors were derived with the same wrong id, so they agreed with each other and caught nothing. Corrected to `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` (from `@solana-program/memo`'s `LEGACY_MEMO_PROGRAM_ADDRESS_V3`) and `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` (the id the swap uses). Two new tests anchor them: the program ids are pinned, and the ATA of the swap's recorded mainnet Jupiter taker (`H8sMJ…3WjS` → `7dQm…1PBx`, public data already in `mobile/src/features/swap/verify.ts`) must derive exactly. The three fixture vectors were recomputed. The `Memo4c2p…` program that `@solana-program/memo` 0.15 now uses by default is **not** accepted. The app uses the v2 program explicitly.
2. **A commitment reported late (severity: medium).** The 15-minute message expiry was checked against the time of the `commit` request. A memo that landed in time but was reported after an outage could then never be recorded, even though the capital was publicly committed on chain. Now a memo transaction may be reported up to 24 h after expiry (`CAPITAL_LATE_REPORT_S`), but only if its block time is at or before the expiry. A memo that landed after expiry is refused as `CAPITAL_NONCE_EXPIRED`. Housekeeping keeps nonces for that extra day. The signed-message form (tests only) is unchanged. Two new tests.

Commands: `npx tsc --noEmit` exit 0; `npx vitest run` exit 0, **19 files, 273 tests** (271 earlier + 2 expiry tests; the earlier 271 include the 2 id tests).
