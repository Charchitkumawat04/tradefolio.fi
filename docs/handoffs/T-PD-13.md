# Handoff T-PD-13 (backend): 5 USDC restart fee on the kill switch

Owner: EL2. Branch `agent/pay`, worktree `.worktrees/pay`. All times UTC, 2026-12-15.

## Contract note for A0 (committed before the code; A0 owns `contracts/openapi.yaml`)

All changes are additive. No field is removed or renamed.

1. **`POST /v1/paper/capital/challenge`** adds `restart_fee`:
   - Journey 2 or later, with the fee on:
     `{ "amount": "5.00", "currency": "USDC", "base_units": "5000000", "mint": "<native USDC>", "decimals": 6, "recipient": "<PAYMENT_RECIPIENT>", "recipient_token_account": "<its USDC ATA>" }`
   - Journey 1, or the fee switched off: `restart_fee: null`.
   - The recipient comes from the `PAYMENT_RECIPIENT` secret, never from source. The mint is native USDC (`EPjF…Dt1v`), fixed in code, not configurable.
   - The fee terms are **stored with the nonce** when the challenge is issued. A config change before the commit does not change what that nonce requires.
   - With the fee on, a restart challenge answers `503 RESTART_FEE_MISCONFIGURED` when `PAYMENT_RECIPIENT` or `RESTART_FEE_USDC_BASE_UNITS` is missing or malformed. It fails closed: no restart can be offered without the fee.
2. **`POST /v1/paper/capital/commit`**, journey 2 or later, when the nonce carries a fee:
   - **Shape.** After dropping ComputeBudget and Lighthouse instructions, the top level must be exactly, in order:
     1. Associated Token `createIdempotent` for the recipient's USDC account;
     2. classic Token `transferChecked` of exactly the fee, native USDC, 6 decimals, into that account, with the session wallet as signer and authority;
     3. the one memo.
     - Inner instructions are allowed only under the ATA create, or from Lighthouse.
   - **Effects, from the transaction meta.**
     - The recipient account rose by exactly the fee, and the wallet's source account fell by exactly the fee.
     - No other token balance changed.
     - Lamports moved only for the network fee (fee payer) and, when this transaction created the recipient account, that account's rent: at most 2,039,280 lamports, paid by the fee payer.
   - **Refusals.** Wrong amount, mint, decimals, recipient, authority, a missing or second transfer, or a missing ATA create: `422 RESTART_FEE_INVALID`. Another program, or any other movement: `422 TX_EXTRA_INSTRUCTION`. Either way nothing is written and the nonce stays usable.
   - A restart in the test-only `message` form cannot pay, so with a fee it is `422 RESTART_FEE_INVALID`.
   - Journey 1, and every journey with the fee off: the T-PD-12 rule is unchanged (nothing may move).
   - A transaction signature pays one restart only (`409 TX_ALREADY_USED`, the existing unique rule).
3. **`GET /v1/paper/journeys`**: each journey adds `restart_fee`, `"5.00"` (what that journey's start paid) or `null`.
4. **`GET /v1/paper/capital`** is unchanged.

Config: `RESTART_FEE_USDC_BASE_UNITS` in `wrangler.toml`, `"5000000"`. `"0"` switches the fee off and restores the T-PD-12 rule for every journey. Migration `0012` is additive.

## Result

Code commit `c0a388b` (the contract note `12e7e36` came first). Branch `agent/pay`, after a fast-forward merge of `main` at `4bf2f43`. All new tests were written before the code; nine of the eleven were red. The two exceptions: the `TX_EXTRA_INSTRUCTION` refusal test was already green, because the T-PD-12 rule refused those transactions for the same reason; and the misconfiguration test was rewritten before its first full run.

- **Challenge.** `backend/src/paper/capital.ts:33` `restartFeeConfig`: `"0"` means off; anything missing or malformed, or a bad `PAYMENT_RECIPIENT`, is `503 RESTART_FEE_MISCONFIGURED`. `:126–131`: the fee terms are stored on the nonce and returned as `restart_fee` (null for journey 1 or fee off). `:42` `usdcText` formats `5000000` as `"5.00"` without rounding.
- **Commit.** `:194` `checkRestartFeeTx`, used for a nonce that carries a fee (`:297`); otherwise the T-PD-12 `checkMemoTx` applies unchanged.
  - Shape: ComputeBudget and Lighthouse are dropped first. The rest must be exactly ATA `createIdempotent` (recipient account, recipient, USDC, classic Token), then `transferChecked` (exact fee, USDC, 6 decimals, the wallet as authority, no multisig, into the recipient account), then the memo.
  - Inner instructions: only those invoked by the ATA create, or Lighthouse. This needed `parent` on parsed inner instructions (`backend/src/lib/solana.ts`); a missing or out-of-range parent index is incomplete evidence.
  - Token effects: exactly +fee for the recipient account and −fee for the wallet's USDC source, owners and mint checked; no other token balance changes.
  - Lamport effects: only the fee payer moves, by the network fee plus, when this transaction created the recipient account, that account's rent, which must be at most 2,039,280 lamports.
  - The fee is recorded in `capital_commitments.restart_fee_base_units`.
- **Journeys.** `GET /v1/paper/journeys` adds `restart_fee` to each ended journey, read from that journey's commitment.
- **Config.** `backend/wrangler.toml`: `RESTART_FEE_USDC_BASE_UNITS = "5000000"`. Migration `backend/migrations/0012_restart_fee.sql` is additive.
- **Tests.** `backend/test/capital.test.ts:892`, describe "T-PD-13: 5 USDC restart fee":
  - "journey 1 is free: no restart_fee, and a fee transfer in a first commitment is refused as before"
  - "journey 2 with the exact fee is accepted, recorded, and shown per journey" (the exact `restart_fee` body; journey 3 pays again; history `[[2,"5.00"],[1,null]]`)
  - "creating the recipient's account in the same transaction: its rent is allowed, and only for that account" (rent plus 1 refused; rent to another account refused; exact rent accepted)
  - "refuses a wrong fee as RESTART_FEE_INVALID and writes nothing" (4.999999 and 5.000001 USDC, wrong mint, wrong decimals, wrong recipient, missing transfer, plain `transfer`, another authority, missing ATA create, two transfers, memo before the transfer, balances disagreeing with the instruction; nonce unused each time)
  - "refuses anything else that moves as TX_EXTRA_INSTRUCTION" (a System transfer, another token balance, extra lamports)
  - "accepts ComputeBudget and Lighthouse beside the fee"
  - "a signature pays one restart only" (`409 TX_ALREADY_USED`)
  - "RESTART_FEE_USDC_BASE_UNITS "0" switches the fee off and restores the T-PD-12 rule for every journey"
  - "the fee is fixed when the challenge is issued: a config change before the commit does not drop it"
  - "fails closed when the fee is on but misconfigured; a first journey is unaffected"
  - "a restart in the test-only message form cannot pay the fee"
- **Test changes.** The test `BASE` env now sets `RESTART_FEE_USDC_BASE_UNITS: "0"`, so the older kill-switch tests keep their meaning. Two exact journey-row expectations gained `restart_fee: null`. Nothing was deleted or skipped.
- **Mutation checks.** Removing the amount checks fails the wrong-fee test. Removing the lamport guard fails the rent and "anything else" tests.

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 339 tests passed, 0 skipped. The backend has no lint script.

Notes for A0:
- The rent ceiling (2,039,280 lamports, a 165-byte token account) is fixed in code. If Solana lowers rent, it still passes; if rent rose, first restarts to a fresh recipient would be refused (`TX_EXTRA_INSTRUCTION`, nonce kept).
- The fee does not depend on `PAYMENTS_ENABLED`. It needs only `PAYMENT_RECIPIENT`.
- Deploying needs migration `0012` (after `0009`–`0011`).

## Truth fix: the note line when a fee is charged (A0, 15-minute box)

Contract note (EL3 must match it byte for byte). The fifth line of the commitment message (`message` and `memo` of the challenge, which are equal) is now:

- Journey 2 or later, with the fee on (`restart_fee` not null):
  `This commits virtual capital. Restart fee: 5.00 USDC to tradefolio.fi. It cannot be changed.`
  The amount is `restart_fee.amount`, so a different fee changes only `5.00`.
- Journey 1, and every journey with the fee off (`restart_fee: null`): unchanged,
  `This commits virtual capital. It moves no funds. It cannot be changed.`

Every other line is unchanged. The app must sign the `memo` string it receives; it must never build the text itself.

Old notes still verify. A commit compares the memo with the message stored on its nonce, so an unused nonce issued with the old line still commits with that line. Committed rows are never re-verified.

- Code: `backend/src/paper/capital.ts`. `commitmentMessage` takes the nonce's fee, and `issueCapitalChallenge` reads the fee config before it builds the message.
- Tests: `backend/test/capital.test.ts`, describe "T-PD-13: 5 USDC restart fee". Both were red before the code.
  - "the note names the restart fee when one is charged; journey 1 and fee-off keep the old line". It checks the exact line for journey 1, for journey 2 with the fee (and that it commits with 201), and for fee-off; and that a fee note stays at most 440 bytes.
  - "a fee nonce issued with the old line before this fix still verifies with that line". It answers 201, and the old text is recorded.
- Size: at most 420 bytes in the worst case (1,000,000.00 USD maximum, journey 99), 22 bytes more than before. The journey-1 note still has the 400-byte test.

Commands in `backend/`: `npx tsc --noEmit` exits 0. `npx vitest run` exits 0: 19 files, 341 tests passed. The backend has no lint script.
