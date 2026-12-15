# T-PD-03: Backend for the fixed paper capital and the 12-dollar subscription

| Field | Value |
|---|---|
| Task ID | T-PD-03 |
| Owner | EL2 (second engineering session, backend) |
| Objective | Two server features for v0.2.0: (A) a paper account whose starting capital is committed once by the wallet and then cannot change; (B) a subscription entitlement granted when the backend has verified a payment on Solana to the founder's wallet |
| Dependencies | `docs/product/DISCIPLINE_BRIEF.md`; existing `backend/src/paper/paper.ts`, the sign-in and session code, D1 migrations. Founder answers pending on: on-chain form of the commitment, payment token, receiving address, who sets the capital amount. Build so each is configuration |
| Acceptance criteria | **A. Fixed capital.** 1. A wallet's paper account starts from a capital commitment: amount in micro US dollars within a configured range, a server nonce, a timestamp, and the wallet's ed25519 signature over a human-readable message that says it commits virtual capital, moves no funds and cannot be changed. Verified server-side with the same primitives as sign-in. 2. The record can also hold a Solana transaction signature (a memo transaction carrying the same message hash) and a verifier that confirms it against an RPC endpoint: finalized, signed by the session wallet, memo matches. Which form is required is one configuration value. 3. Once committed, the capital never changes and the old reset endpoint is refused with a clear error. The only way to start over is the kill switch: the backend issues a new commitment message that names the next journey number and says it ends the previous journey; when the new memo transaction is verified, the backend closes the old journey (open and pending orders are closed by the existing reset rules, and its final figures are kept as a read-only summary), starts journey N+1 with the new capital, and returns the journey number with every account read. Journey summaries are never deleted. Existing accounts keep working: they are treated as committed at 10,000 with no signature, flagged as legacy. 4. No change to fills, fees, slippage or any ledger arithmetic. Existing paper tests pass unchanged except where they reset. **B. Subscription.** 5. `GET` entitlement for the session wallet: active or not, and until when. 6. `GET` payment instructions: recipient, token mint (or native SOL), exact amount, and a one-time reference bound to the wallet, all from Worker configuration. The recipient address appears in no committed file; tests use a fixture address. 7. `POST` a transaction signature to verify: the backend reads the transaction from the configured RPC and grants 30 days only if all hold: finalized; a transfer of at least the amount of the configured token to the configured recipient; the reference present; the fee payer or source owner is the session wallet; the transaction is recent; the signature has not been redeemed before (unique constraint). Anything else is refused with a specific error and grants nothing. 8. The backend holds no private key, never signs, never moves funds, and stores no more than: wallet, signature, amount, time, expiry. 9. With payments switched off in configuration (the default), instructions and verify return a clear "not open yet" error and entitlement can be granted only by an allow-list in configuration, for testing. **Always.** 10. Tests first, including: replayed signature, wrong recipient, wrong token, short amount, another wallet's payment, unfinalized transaction, missing reference, expired entitlement, RPC failure. 11. `npx tsc --noEmit` and `npx vitest run` exit 0 in `backend/`; no test deleted or skipped. 12. No secret in any file; `git grep -nE "CG-[A-Za-z0-9]{16,}"` is empty. A threat note in the handoff: what an attacker could try against each endpoint and what stops it. |
| Status | IN PROGRESS |
| Relevant files | `backend/`, `packages/` (shared contract types only), `docs/handoffs/T-PD-03.md` |
| Evidence of completion | Handoff with endpoint contracts, commands and exit codes, test counts, the threat note, commit hashes on `agent/pay` |
| Independent reviewer | QAS (security review is required before any deploy) |
| Review outcome | pending |

## Steps

1. Work in `.worktrees/pay` on branch `agent/pay` (from main). Run `npm ci` where needed. Do not copy or read `.env` or `backend/.dev.vars`; tests must not need them.
2. Part A first, commit; then part B.
3. Do not deploy and do not run migrations against production. A0 deploys after QAS passes and the founder approves.
4. Hand off by 07:30 UTC.

## Out of scope

- `mobile/` and `web/`. Sending any transaction. Mainnet calls from tests.
