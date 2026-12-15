# T-PD-13: 5 USDC restart fee on the kill switch

Founder decision, 2026-12-15 12:27 IST: "for every paper trade amount users selects add 5 USDC refill or rest fees", then "you can do the 5 USDC thing". A0 reading: every kill-switch restart (a new journey with a new capital amount) costs 5 USDC. The first capital commitment (journey 1) stays free. Legacy wallets already on journey 1 pay on their first restart.

Time box: 60 minutes each side. Freeze is 17:29 IST today. If a part cannot be finished safely in the box, stop and say so; the fallback is to ship without the fee.

## Design (one transaction, one wallet approval)

For journey 2 and later, the commitment transaction carries, in this order after our own ComputeBudget instructions:

1. Associated Token create-idempotent for the recipient's USDC account (same as the subscription payment).
2. Classic Token transferChecked: exactly 5,000,000 base units of native USDC, 6 decimals, from the wallet's USDC account to the recipient's.
3. The SPL Memo commitment note, unchanged in format.

The fee and the commitment are atomic: either both land or neither does. There is no separate payment intent and no credit balance.

## Backend (EL2, `agent/pay`, branch from current main)

- `POST /v1/paper/capital/challenge`: when the next journey number is 2 or more, add `restart_fee: { amount: "5.00", currency: "USDC", base_units: "5000000", mint, decimals: 6, recipient, recipient_token_account }`. For journey 1, `restart_fee: null`. Recipient comes from the `PAYMENT_RECIPIENT` secret, never from source.
- Price is a `wrangler.toml` var `RESTART_FEE_USDC_BASE_UNITS = "5000000"`. `"0"` switches the fee off and restores today's T-PD-12 rule for all journeys.
- `POST /v1/paper/capital/commit`, journey 2 or later with the fee on: require exactly the three instructions above beside the allowed ComputeBudget and Lighthouse ones. Check from the transaction meta, as subscription verify does: the recipient's USDC token balance rose by exactly 5,000,000; the payer's fell by exactly that; no other token balance changed; lamports moved only for the network fee and, when the recipient account was created by this transaction, that account's rent. Wrong amount, wrong mint, wrong recipient, missing transfer: refuse with `422 RESTART_FEE_INVALID` and write nothing. Journey 1: the T-PD-12 rule stays (nothing may move).
- Record on the journey row: `restart_fee_base_units`, and the signature already stored. New migration `0012`, additive only.
- A signature can pay one restart only (existing unique signature rule covers it; add a test).
- `GET /v1/paper/journeys` returns `restart_fee` per journey (`"5.00"` or null).
- Tests for: journey 1 free; journey 2 with correct fee accepted; each refusal above; fee var `"0"`; Lighthouse and ComputeBudget present with the fee; account-creation rent allowed only for the recipient's USDC account.
- Contract note for A0 (A0 owns `contracts/openapi.yaml`).

## App (EL3, `agent/pay-mobile`)

- Build the journey 2+ transaction from the challenge's `restart_fee`. Reuse the subscription builder's ATA and transferChecked code. The structural check (T-PD-12) expects these three instructions, in order, unchanged.
- Before signing, the app itself checks: amount is exactly 5,000,000 base units, mint is native USDC, decimals 6, the recipient token account equals the independently derived ATA of the recipient, the recipient passes the same checks as the subscription payee. If the server asks for any other amount, refuse and do not open the wallet.
- Balance check before the wallet opens: at least 5 USDC plus SOL for the fee (and the deposit line when the recipient account does not exist). Plain message when short.
- Kill switch screen and capital screen, journey 2+, show before the commit button:
  - "Restart fee: 5 USDC" as its own line, with the recipient address truncated and the network fee line as on the pay screen.
  - Under it: "One payment per restart. Your first journey was free."
  - Commit button label: "Pay 5 USDC and start journey N".
- The checkbox consent text names the fee: "I end journey N-1. It stays in my history. I pay 5 USDC to start journey N."
- Recovery states reuse the commitment flow. A sent-but-unconfirmed restart must never lead to a second signing for the same nonce.
- No refund sentence anywhere. No profit language.
- Tests for the builder bytes, the refusals, and the copy.

## Wording elsewhere (EL, after merge)

- Paywall line and Profile: "Free: signals, evidence, history challenges and paper trading. A restart after the kill switch costs 5 USDC."
- Website FAQ "Is it free?" gets the same second sentence (web worktree).

## Done means

tsc 0, lint 0, vitest 0 on each side, counts stated; handoff appended to `docs/handoffs/T-PD-13.md` in your worktree; one line back to A0 with the head commit.
