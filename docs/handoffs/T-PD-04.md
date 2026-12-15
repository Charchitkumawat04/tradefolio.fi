# T-PD-04 handoff: wallet actions in the app (capital commitment, kill switch, 12 USDC payment)

EL3 · branch `agent/pay-mobile` (from `agent/mobile`) · worktree `.worktrees/paymobile` · 15 Dec 2026, about 02:05 UTC.

## Summary

- **Part A, capital commitment and kill switch** (`d00c5a8`, on top of EL2's WIP `2d1666e`, which I adopted after EL2 stopped):
  - A pure builder makes a v0 transaction with one Memo instruction carrying the backend's message, word for word. The wallet is the fee payer and only signer. There is no transfer.
  - The commitment screen covers (f).2, (f).3 and (j).3. The commitment replaces the portfolio until it is done (`CapitalGate`).
  - The kill switch is in Profile ("Paper journey" → "Kill switch", (j).2). It has an explanation, a checkbox and "End journey {n}". It then runs the commitment for the next journey.
  - The journey number shows on the paper portfolio ("Journey {n} · virtual equity", plus a start line). The diary shows it through the `useJourney` seam.
  - A 409 `CAPITAL_NOT_COMMITTED` on an order shows "Set my paper capital", which opens the commitment.
- **Part B, subscription** (`d8d23fe`):
  - The payment is built only from the backend's instructions, after they are checked against the pins (USDC mint, 6 decimals, at most 12 USDC, 30 days, no renewal, a 32-byte reference, the exact memo, the recipient's canonical USDC account, not expired, recipient ≠ payer).
  - It has three instructions: an idempotent ATA create, one `transferChecked`, and a memo with the reference.
  - The pay screen covers every state of (e).2 to (e).4.
  - Entitlement is read from the backend at start and when the app comes back to the front. A paid user who is offline keeps access until the remembered end date.
  - The seam `useEntitlement` in `discipline/seams.ts` is wired.
  - There is a "Plan and diary" row in Profile and a `plan-access` screen ((e).5).
- **T-PD-05 contract** (agent/pay `668b48e`, A0 note 2): all three rules are implemented and tested (see below).
- **QAS v0.2.0 wording** (A0 note 1, `T-PD-06`, DL rows A5 to A10): applied in my files (see "Wording").
- I sent nothing to any network and used no device. No real address or secret is in any file. The only addresses in the code are public program ids and the public USDC mint.

## Commands (in `mobile/`, after `d8d23fe`)

| Command | Exit | Result |
|---|---|---|
| `CI=1 npx tsc --noEmit` | 0 | no errors |
| `npx vitest run` | 0 | 62 files, 1009 tests passed. Nothing skipped or deleted. Before T-PD-04 there were 58 files and 950 tests at Part A |
| `npx expo lint` | 0 | 0 errors, 0 warnings |

New test files:
- `capital/memo-tx.test.ts`
- `capital/wallet-flow.test.ts`
- `capital/capital-api.test.ts`
- `capital/commit-copy.test.ts`
- `subscription/payment-tx.test.ts` (26)
- `subscription/subscription-api.test.ts`
- `subscription/pay-copy.test.ts`
- `subscription/intent.test.ts`

One existing assertion was updated, not deleted: `profile/profile-routes.test.ts`. Its list of release routes now includes `kill-switch` and `plan-access`; both are content routes that sign nothing.

## Decoded test transactions

These are built by the app's own builders and decoded by `capital/tx-shape.ts`. Addresses are synthetic test keys (`labelAddress`, sha256 of a label, so nobody holds the key). Here they are shown as names.

**Commitment, kill switch variant** (v0, fee payer = `WALLET`, signers = [`WALLET`], one instruction):
```
program MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr   accounts []
data (utf8):
  tradefolio.fi paper capital commitment
  Wallet: WALLET
  Journey: 2
  Capital: $10,000.00
  Kill switch: this ends journey 1 and starts journey 2.
  Chain ID: mainnet
  Nonce: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
```
There is no System or Token instruction. Before signing, the message is checked against the backend's challenge (same text, same nonce, journey, amount, kill switch line only when ending a journey, one `Chain ID: mainnet` line, not expired).

**Payment, 12 USDC** (v0, fee payer = `WALLET`, signers = [`WALLET`], three instructions):
```
1 ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL  data [1] (CreateIdempotent)
  accounts: WALLET (signer, writable), RECIPIENT_USDC_ATA (writable), RECIPIENT, EPjFWdd5…Dt1v (USDC),
            11111111111111111111111111111111, TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA
2 TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA  data [12, 0,27,183,0,0,0,0,0, 6]
  = transferChecked, amount 12,000,000 (u64 LE) = 12.000000 USDC, decimals 6
  accounts: WALLET_USDC_ATA (writable), EPjFWdd5…Dt1v, RECIPIENT_USDC_ATA (writable), WALLET (signer)
3 MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr  accounts []  data "tradefolio.fi subscription <REFERENCE>"
```
`assertPaymentShape` re-checks the built bytes against this shape: program ids, every account and its role, amount, decimals and the memo. It refuses:
- a fourth instruction;
- another memo, or a missing memo;
- a plain `transfer`;
- another amount or other decimals;
- another destination;
- another fee payer.

## Threat note per flow

**Commitment and kill switch**
- *A hostile or wrong backend message.* The app signs only a message that:
  - matches its own target (amount, journey, ending journey) and the backend's challenge;
  - has the fixed header and wallet line, one mainnet line, and the nonce.
  A memo cannot move funds. The transaction has no transfer and no other program, which is checked after the build.
- *A wallet that returns a different transaction.* The signed message bytes must be identical to the bytes built. There must be one signature slot, for the session wallet, and its Ed25519 signature must verify. Otherwise the transaction is not sent ("not-sent / discarded").
- *Wallet switched mid-flow.* The session wallet is checked again before sending; if it changed, nothing is sent.
- *Double tap or double commit.* A busy guard prevents it. The pending record (signature, nonce) is saved **before** sending. "Check again" re-posts the same body and never re-sends or signs again. Replay codes (`CAPITAL_NONCE_USED`, `TX_ALREADY_USED`, `CAPITAL_ALREADY_COMMITTED`) are resolved by reading the capital and comparing `txSignature`.
- *Lost answer, RPC flakiness.* `CONFLICT`, `RPC_UNAVAILABLE`, `RPC_DISAGREEMENT`, `TX_NOT_FOUND`/`TX_NOT_FINALIZED`, 401, 429, 5xx and network errors are retried with the same body. Only other 4xx are final.
- *Expired blockhash.* "Expired" is shown only after `isBlockhashValid` is false, so the transaction can never land.

**Payment**
- *Hostile instructions.* These are refused before anything is built ("Payment stopped"):
  - a wrong mint, token or decimals;
  - an amount above the pinned 12 USDC ceiling, zero, or not an integer;
  - a displayed price that differs from the amount;
  - a missing or malformed reference, or a memo that is not exact;
  - renewal on, or another period;
  - an expired reference;
  - a recipient token account that is not the recipient's canonical USDC ATA;
  - a recipient that is the payer.
  The price shown is computed from the checked amount, not from server text.
- *Paying twice.* Covered three ways:
  - One intent per purchase (T-PD-05 rule (a)): the reference is kept per wallet and reused with `?reference=`. A paid intent never produces new instructions (`AlreadyPaid`).
  - Once a payment may have been sent, the pay screen never shows the pay button again. It offers only "Check again" (same signature) until the backend settles it.
  - An "unknown" outcome asks the user to check the wallet first.
- *Wrong signature or replay.* `SIGNATURE_ALREADY_REDEEMED` / `REFERENCE_ALREADY_PAID` count as success only if the intent is `paid` **with our signature**; otherwise they are a final refusal shown with its reason.
- *Too little USDC or SOL.* The button is disabled with the reason. The SOL needed is the fee (5,000 lamports) plus the token account rent (2,039,280 lamports) when the recipient's ATA does not exist yet.
- *Unlock.* Access opens only when the backend answers `active` after verify. The app never infers access from Solana itself.

## T-PD-05 rules, each with a test

| Rule | Where | Test |
|---|---|---|
| (a) keep the reference, reuse it with `?reference=`, send it in verify, ask for a new one only when paid or expired; use `payment-intents/{reference}` | `subscription/intent.ts`, `use-subscription.ts` | `subscription/intent.test.ts` (6 cases: new, reuse pending, paid → no second payment, expired / about to expire / unknown → new, unreadable or 429 → keep, verify body) |
| (b) commit `409 CONFLICT` and `503 RPC_UNAVAILABLE` / `RPC_DISAGREEMENT`: retry the same body | `capital/capital-api.ts` `capitalIsPermanent`, `wallet-flow.ts` `checkAgain` | `capital/wallet-flow.test.ts` "T-PD-05 rule (b)" (four posts, one send, identical `{nonce, txSignature}`); `capital-api.test.ts` |
| (c) capital always required: `409 CAPITAL_NOT_COMMITTED` → commitment screen; backfilled wallets unchanged (the backend reports them committed, `legacy`) | `capital/capital-api.ts`, `paper/order-result.tsx`, `capital/capital-gate.tsx` | `capital/capital-api.test.ts` "recognises 409 CAPITAL_NOT_COMMITTED" |
| New 422 / 409 verify codes in plain words | `subscription/pay-copy.ts` `refusalReason` | `pay-copy.test.ts` "T-PD-05: every 422 and 409 refusal…" (11 codes, each distinct, no codes shown, "Do not pay again.") |

## Wording (QAS T-PD-06, DL rows A5 to A10; fewer words)

- **A5** (`paper/paper-screen.tsx`): "Virtual orders fill at the next completed hourly bar, with fees and slippage modelled. Paper trades are virtual: no deposits, payouts or prizes."
- **A6**, sign-in on Paper: "Sign in to save virtual trades. Signing in moves no funds. Setting up a new paper portfolio costs a Solana network fee."
- **"How a paper trade moves"**: QAS's paragraph, word for word ("Existing paper portfolios keep their starting capital. For a new portfolio or a kill-switch restart, approve a real Solana transaction. It records your wallet address, journey number and virtual capital publicly. It sends no money to anyone and costs a network fee in SOL. Capital is fixed for that journey.").
- **A7** (`capital/capital-gate.tsx`): "To start over, use the kill switch in Profile. Once verified, it cancels pending and open paper orders, keeps this journey's results and starts the next numbered journey."
- **A8 and A9**: the reset alert, the button and "Could not reset" are removed (Part A).
- **A10** (`data/error-text.ts`): "Not enough virtual cash for this order. Try a smaller amount."
- **Commitment screen and kill switch lines**: rewritten to the same facts: a real public transaction, no money sent, a fee in SOL, capital fixed, and once verified orders are cancelled, results kept and the next journey starts.
- **Pay, closed**: "Payments are unavailable right now." (paywall block and pay screen).
- **Pay, open**: `payLine(amount_display)` = "Pay {amount_display} USDC for 30 days. Approve the USDC transfer in your Solana wallet. No automatic renewal." `amount_display` comes from the backend and must equal its `amount` (checked). The button reads "Pay {price}", with the price computed from that amount.
- There is no refund sentence anywhere.
- **For DL, NEW copy not in PLAN_DIARY.md:**
  - Commitment failures: rejected, discarded, wallet-changed, storage, "Not recorded", failed-on-chain, "Check your wallet first", and "Not on mainnet".
  - Pay failures: the same set of not-sent reasons; expired; failed-on-chain ("Solana did not carry out the payment, so no USDC was sent. Solana kept its network fee."); the per-code refusal reasons.
  - "Open my paper portfolio" after a kill switch.
  - "Already paid".

## For the Engineering Lead (T-PD-07 part 3)

- **Pay route:** `/play/pay` (`app/(tabs)/play/pay.tsx`), exported as `PAY_ROUTE` from `features/subscription/paywall-offer.tsx`. Point the paywall's button there, or move the file to `diary/pay` and change `PAY_ROUTE`. It is not under Profile, because the profile route policy forbids release routes that sign.
- **For `DiaryLocked` (I did not edit `discipline/paywall.tsx`):**
  - `PaywallOffer`: the price line, the Pay button, the closed and error states.
  - `EndedLine`.
  - `EndingSoonLine`.
  - `usePriceText()`.
  - `usePaymentOutstanding()` (true while a payment may be on Solana: open the pay screen instead of the paywall).
- **Seams:** `discipline/seams.ts` now calls the real `useEntitlement`, `useCommittedCapitalUsd` and `useJourney`. Keep these bodies when merging.
- **`paper-order-card.tsx`:** `useNeedsCapital()` and `SetCapitalButton` (`capital/set-capital.tsx`) are there for the card's signed-in, not-committed state ("Set my paper capital"). I did not touch the card.
- **Merge conflicts:**
  - `profile-screen.tsx`: keep both sides; mine adds `PaperJourneySection` and `PlanAccessRow` under About.
  - `icons.generated.ts`: re-run `node scripts/gen-icons.js` after merging the SVGs. I added `power.svg` and copied `square`, `square-check-big` and `notebook-pen` from your worktree.
- **Licences:** no new libraries. `@solana/kit`, `@solana-program/memo`, `@wallet-ui/react-native-kit`, react-query and MMKV were already dependencies.
- **Paywall flag:** `EXPO_PUBLIC_DIARY_PAYWALL` is read by your `use-access.ts`. Entitlement is fetched whenever a session exists, whatever the flag.

## Limitations

- **Not run against a live backend or a wallet.** No transaction was sent (packet rule 10, device rule 12). The flows are tested with a real Ed25519 test key, a fake RPC and fake endpoints. Live verification needs A0 or the founder.
- **No clipboard module** in the app. Signatures are shown in full as selectable text, not with a Copy button.
- **Byte-identical signing:** a wallet that adds instructions (for example a priority fee) or changes the transaction is refused before sending ("Your wallet returned something other than this…"). This is deliberate, but some wallets may do it.
- **The kill switch screen leaves out "Followed the plan"**, which comes from the diary (T-PD-01). The EL can add it.
- **Remembered entitlement is per wallet**, on its own MMKV id (`tradefolio-subscription`). Offline, it grants access only until its own `until`, and never for the allow-list (no end date).
- **"Plan and diary" shows the last payment signature only if it was paid from this phone.**
- **Expo route typing:** `play/pay` and `play/journey-commit` were added. `profile/plan-access` and `profile/kill-switch` are classified in `profile-routes.ts`.

## Blockers

None in the code. The only open item is live verification of both flows on mainnet, which is A0 or founder only.

## Next dependency

A0 review. Then the EL merges `agent/pay-mobile` into `agent/mobile` (T-PD-07 part 3).

## Commits

- `2d1666e`: EL2 WIP (memo builder, message decoder), adopted.
- `d00c5a8`: Part A.
- `d8d23fe`: Part B, T-PD-05 rules, QAS wording.
- This handoff: the next commit.
