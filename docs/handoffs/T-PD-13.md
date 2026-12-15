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
