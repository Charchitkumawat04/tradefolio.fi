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

---

## T-PD-13: 5 USDC restart fee, app (EL3, branch agent/pay-mobile)

Packet: `docs/tasks/T-PD-13.md`, App section.
- Built against the backend shape in the packet: `restart_fee` on `POST /v1/paper/capital/challenge`.
- EL2's code was not merged here and has not been run against this app.
- Nothing was pushed, deployed or sent to any network, and the physical phone was not used.

## Commits

| Row | Commit | What |
|---|---|---|
| 1 | `35cf379` | `capital/restart-fee.ts` `checkRestartFee`, checked before the wallet opens (details below). The subscription's payee rule is now shared as `isAcceptableRecipient` in `subscription/instructions.ts`. |
| 2 | `c6dc780` | `buildCommitmentTransaction({ fee })`, in this order: our compute budget (limit 200,000), the idempotent create of the recipient's USDC account, transferChecked of exactly 5,000,000, then the note. `assertCommitmentShape` checks that exact shape and refuses any other amount. The USDC create and transfer code moved to `capital/token-transfer.ts`, used by both the payment and the restart. The payment's bytes are unchanged and its tests pass as before. |
| 3 | `3b3a33e` | Wiring and screens (details below). |

**Row 1, what `checkRestartFee` checks:**
- `base_units` is `"5000000"`, `amount` is `"5.00"`, `currency` is USDC, the mint is native USDC, and `decimals` is 6.
- The recipient passes the subscription payee rule: an address, not the wallet, and not a program id or the mint.
- `recipient_token_account` equals the recipient's ATA, derived on the phone.
- Journey 1 must have no fee. A fee of null or absent on journey 2+ is a free restart (the server's `"0"` switch).
- Anything else throws `RestartFeeRefused`.

**Row 3, what is wired:**
- **The note:** `fetchNote` checks the challenge's `restart_fee`, and `prepare` builds with that checked fee only.
- **The balance check** (`useRestartBalances`): at least 5 USDC, and SOL for the fee plus the deposit when the recipient's USDC account does not exist. It uses the same plain messages as the pay screen and disables the button while short or unreadable. `useUsdcBalances` is now shared with the payment.
- **The commitment screen, journey 2+ with a fee:**
  - "Money sent: 5 USDC, the restart fee, to tradefolio.fi. Nothing else."
  - "Restart fee: 5 USDC, to tradefolio.fi · AbCd…WxYz"
  - "Network fee", and the one-time deposit line when the account does not exist.
  - "One payment per restart. Your first journey was free."
  - The button reads "Pay 5 USDC and start journey N".
  - The intro sentence no longer says "sends no money".
- **A refused fee:** the banner "Restart fee not accepted" reads: "tradefolio.fi asked for a restart fee other than 5 USDC, so your wallet was not opened. Nothing was paid. Journey N continues."
- **The kill switch screen:**
  - What happens, line 1 now names the 5 USDC fee.
  - "Restart fee: 5 USDC, to tradefolio.fi", the network fee line, and the one-per-restart line appear before the checkbox.
  - The checkbox reads "I end journey N-1. It stays in my history. I pay 5 USDC to start journey N."
- **Recovery:** the capital flow now has `backendVerdict` (404 `TX_NOT_FOUND` / 422 `TX_FAILED`; the commit endpoint answers both). A sent restart is cleared only when the backend agrees, as for the payment (T-PD-10 F1), so a lost answer never leads to a second signing. The pending record, single send and wallet-changed check are unchanged.

## Tests

| File | Tests |
|---|---|
| `capital/restart-fee.test.ts` | Accepted: the exact fee; journey 1 free; fee switched off. Refused (14 cases): amount, larger amount, shown amount, currency, mint, decimals, wallet, mint or program as recipient, non-address, wrong token account, number type, non-object, a fee on journey 1. |
| `capital/restart-tx.test.ts` | The builder's bytes (program order, accounts, 5,000,000 at 6 decimals, the note). 6 tampered shapes are refused by both the exact-shape check and the T-PD-12 wallet-return check. Fee and no-fee mismatches are refused, and so is a fee of any other amount at build time. |
| `capital/commit-copy.test.ts` | The fee line, button, consent, refusal text, and no refund or profit words. |
| `capital/wallet-flow.test.ts` | 2 tests: a restart record survives a wrong RPC answer (one send); cleared on `TX_NOT_FOUND`. |

**Checks:** tsc exit 0, lint exit 0, vitest exit 0 (73 files, 1179 tests; 71 files, 1146 tests before).

**Diff scan:** no secret, no wallet or recipient address, no phone serial. The only address-like strings are public program ids.

## For A0

1. **The kill switch screen states the fee before any challenge is read.** If the server's `"0"` switch turns the fee off, that screen still says 5 USDC, while the commitment screen shows no fee and the old button. If the switch is ever used, the kill switch copy should follow, or read a flag.
2. **Deploy order:** EL2's backend must accept the five-instruction restart before this app build ships. Otherwise every restart is refused (`TX_EXTRA_INSTRUCTION`), and nothing is written.
3. **A refused restart:** if the backend refuses after the 5 USDC landed, the screen shows "Not recorded" with the signature, kept until "Start again". No refund sentence is shown, as the packet requires.
4. **A late check after the late-report window:** the backend answers `CAPITAL_NONCE_EXPIRED`, and the record stays "Written, not recorded yet". That is safe (no second payment) but needs support.
5. **Not done:**
   - No device run.
   - The screens were type-checked and linted, not rendered.
   - The wording elsewhere (paywall, Profile, web FAQ) is EL's row.

## Truth fix: the note's fee line, commit `0a9206a`

Follows EL2's contract note (`agent/pay:docs/handoffs/T-PD-13.md`, "Truth fix").
- **The rule** (`capital/memo-tx.ts` `checkCommitmentMessage`, `restartFee` option): when the challenge carries `restart_fee`, the fifth line must be exactly "This commits virtual capital. Restart fee: 5.00 USDC to tradefolio.fi. It cannot be changed."
  - Without a fee (journey 1, or the fee switched off), it must be "This commits virtual capital. It moves no funds. It cannot be changed."
  - "It moves no funds." together with a fee is refused, and so is any other amount, recipient or wording.
- **Where it is decided:** `checkChallenge` (`capital/capital-api.ts`) sets `restartFee` from whether `restart_fee` is present. The fee itself is still checked by `checkRestartFee`.
- **What is shown:** the screen shows the note word for word, as the backend issued it. The app never writes the text.
- **Size:** 440 bytes is within the app's 512-byte limit. The 300,000/400,000 unit limits (T-PD-15) cover it, at about 157,000 units.
- **Older notes:** a fee nonce issued with the old line before EL2's fix is now refused by the app. The user gets a new note; nothing is signed.

**Tests:** `memo-tx.test.ts`, 6 new:
- the fee line is accepted with a fee;
- the old line is refused with a fee;
- the fee line is refused without a fee, and the old line accepted;
- other wordings and amounts are refused;
- 440 bytes is within the limit;
- `checkChallenge` decides the line by the challenge's fee.

**Checks:** tsc 0, lint 0, vitest 0 (74 files, 1224 tests).
