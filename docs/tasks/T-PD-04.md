# T-PD-04: In the app: the on-chain capital commitment and the 12 USDC subscription payment

| Field | Value |
|---|---|
| Task ID | T-PD-04 |
| Owner | EL2, after T-PD-03; the Engineering Lead wires the screens in |
| Objective | The two wallet actions the discipline system needs: (A) the user commits their paper capital in an on-chain memo transaction; (B) the user pays 12 USDC for 30 days of the plan and diary. Both are approved by the user in their own wallet; the app never holds a key or funds |
| Dependencies | T-PD-03 endpoints; `docs/product/DISCIPLINE_BRIEF.md`; `docs/design/PLAN_DIARY.md` parts (e) and (f); the existing wallet and transaction code under `mobile/src/features/swap/`, `cluster/`, `wallet/` (read it; reuse its client, signing and confirmation helpers; the swap itself stays off) |
| Acceptance criteria | **A. Capital commitment.** 1. A pure function builds a transaction with one instruction only: the Memo program, carrying the commitment message the backend issued. Fee payer is the user's wallet. No transfer, no other program. A test decodes the built transaction and asserts exactly that. 2. Flow: enter amount, see one screen saying what is signed, that no money is sent to anyone, that Solana charges its network fee, and that the amount can never be changed; approve in the wallet; the app waits for confirmation, posts the signature to the backend, and shows the locked capital. Cancel, rejection, timeout and network failure each leave the account uncommitted with a plain message and a retry. 2a. Kill switch: one entry in Profile, labelled "Kill switch". It explains in plain words that it ends this journey, keeps its diary as history, and needs a new capital commitment with a new on-chain transaction; it asks for an explicit confirmation; then it runs the same commitment flow for the next journey. The journey number is shown on the paper portfolio and in the diary. **B. Subscription.** 3. A pure function builds the payment from the backend's instructions only: an idempotent create of the recipient's USDC token account, one `transferChecked` of exactly the instructed amount of the instructed mint (6 decimals) from the user's token account to the recipient's, and a memo carrying the one-time reference. Nothing else. Tests decode the transaction and assert program ids, accounts, amount, decimals and memo, and that a tampered instruction set from the server (wrong mint, amount above the displayed price, missing reference) is refused before signing. 4. Before signing the screen shows: the price, the token, the shortened recipient, "30 days", "no automatic renewal", and the user's USDC balance; with too little USDC or SOL for the fee the button is disabled with the reason. 5. After approval the app waits for finality, posts the signature, and unlocks only when the backend says the entitlement is active. If verification fails after a sent payment, the screen shows the transaction signature, says nothing was unlocked, and offers "Check again"; it never asks the user to pay twice. 6. Entitlement is read from the backend at start and on resume; the plan and diary follow it when `EXPO_PUBLIC_DIARY_PAYWALL` is on. **Always.** 7. The recipient address, the mint and the amount come from the backend at run time; none is written in `mobile/`. The app pins the USDC mint it will accept and a maximum price, so a wrong server answer cannot make it build anything else. 8. The swap feature flag and code path are untouched and off. Sign-in is untouched. 9. Tests first. In `mobile/`: `CI=1 npx tsc --noEmit`, `npx vitest run` (nothing deleted or skipped) and `npx expo lint` exit 0. 10. Nothing is sent to mainnet by you. The founder does every wallet approval on their own phone. |
| Status | TODO (starts when T-PD-03 is handed off) |
| Relevant files | New folders `mobile/src/features/capital/` and `mobile/src/features/subscription/`, their tests, and the smallest possible edits elsewhere in `mobile/`; `docs/handoffs/T-PD-04.md` |
| Evidence of completion | Handoff with the decoded test transactions, commands, exit codes, commit hashes, and a threat note for each flow |
| Independent reviewer | QAS (security), UXR (the two screens) |
| Review outcome | pending |

## Steps

1. A0 creates the worktree for this task from `agent/mobile` when T-PD-03 is handed off. Keep to new files so the merge with the Engineering Lead's work is clean.
2. Part A first, commit; then part B.

## Out of scope

- Automatic renewal, refunds, any token other than USDC, any transfer other than the one payment.
