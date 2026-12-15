FAIL

# T-PD-04 interim security review: the app's wallet actions

Interim reviewer (Claude Fable 5.2, fresh session, wrote none of this code), for T-PD-09 Part 1. 2026-12-15, 02:15 to 02:30 UTC.
**This does not replace the Codex gate.** QAS confirms on the final code before any public release.

Reviewed: `agent/pay-mobile` at `6cb1566` (clean export of `mobile`, `packages`, `contracts`, `fixtures`). `features/capital` and `features/subscription` are byte-identical in the merge `ecaf1cd`; the paywall gate (`discipline/use-access.ts`, `paywall.tsx`) was read at `ecaf1cd`. Backend behaviour was read from `agent/pay` at `712d720`.

No P0 found: with an honest backend and an honest RPC endpoint, the wallet is asked to sign exactly the two transactions decoded below, and nothing is sent unless the wallet returns those exact bytes.

Two P1 block release: a payment can be charged twice after one wrong RPC answer (F1), and a real payment can be refused for good with no access and no record kept (F2).

## Commands (clean export, `mobile/`, Node 26.5)

| Command | Exit | Result |
|---|---|---|
| `npm ci` | 0 | installed |
| `CI=1 npx tsc --noEmit` | 0 | no errors |
| `npx expo lint` | 0 | no errors, no warnings |
| `npx vitest run` | 0 | 62 files, 1009 tests passed, none skipped |

My probes ran separately (outside the export's `src`, so the counts above are the engineer's suite alone): 20 probe tests, all passing, which means each behaviour named below was reproduced.

## Item 1: the two transactions, decoded with my own code

Built by `buildCommitmentTransaction` and `buildPaymentTransaction`, signed with a test key, serialized to wire bytes, then parsed by my own parser (own base58, own compact-u16; not `tx-shape.ts`, not the `@solana/kit` decoder). The commitment text was written in the exact format of `backend/src/paper/capital.ts:45` and passed through the app's `checkChallenge`.

**Commitment (kill switch form).** Version 0. One signature. Header `[1, 0, 1]`. Keys: wallet (fee payer, only signer, writable), Memo program `MemoSq4g…`. One instruction: Memo, no accounts, data = the backend's ten-line message byte for byte. No lookup table, no trailing bytes. No System or Token program anywhere.

**Payment (12 USDC).** Version 0. One signature. Header `[1, 0, 6]`. Fee payer and only signer: the wallet. No lookup table, no trailing bytes. Three instructions:

| # | Program | Accounts (role) | Data |
|---|---|---|---|
| 1 | Associated Token | wallet (signer, writable), recipient USDC account (writable), recipient, USDC mint, System, Token | `[1]` = CreateIdempotent |
| 2 | Token (classic) | wallet USDC account (writable), USDC mint, recipient USDC account (writable), wallet (signer) | `[12, 00 1B B7 00 00 00 00 00, 6]` = transferChecked, 12,000,000 base units, 6 decimals |
| 3 | Memo `MemoSq4g…` | none | `tradefolio.fi subscription <reference>` |

Writable accounts in the whole message: the wallet, its USDC account, the recipient's USDC account. Nothing else. This matches the handoff. (The handoff's sample commitment text, `Capital: $10,000.00`, is stale; the code and the backend agree on `Capital: 10,000.00 USD (virtual)`.)

## Findings

### F1 (P1): one wrong RPC answer makes the app forget a payment that landed and offer "Try again"

- Where: `mobile/src/features/capital/wallet-flow.ts:113-121` (verdicts), `:170-173` (record cleared on `expired` and `failed`), `:273-277` (record cleared on a JSON-RPC error to send); `solana-rpc.ts:93` (`isBlockhashValid` at `processed`); `subscription/pay-copy.ts:92-99` (the screen then says "Nothing was sent and nothing was charged" with "Try again").
- What: the pending record is the only thing that stops a second payment. It is deleted on the word of a single public endpoint in three cases: (a) status `null` plus blockhash "not valid", read once and re-read at once from the same endpoint; (b) an error status, which in the re-read branch is accepted at `processed`; (c) any JSON-RPC error answer to `sendTransaction`. The endpoint is a load-balanced public pool, so a lagging node for the status call and a current node for the blockhash call is enough for (a). Nothing asks the backend, and the same intent is still pending there, so the next tap builds a second transfer for the same reference.
- Shown by probe (my test, fake RPC in front of a chain that really lands what is sent): a payment lands; the verify answer is lost, so the state is `unconfirmed` with the record kept; on "Check again" the RPC answers `null` and "blockhash not valid" once; state becomes `expired`, `store.load('payment', wallet)` is `null`, the view is "Payment not sent … Nothing was sent and nothing was charged" with "Try again"; the user taps it; a second, different signature is sent for the same reference. Two 12 USDC transfers for one purchase. The backend then answers `409 REFERENCE_ALREADY_PAID` for one of them and grants nothing more. Cases (b) and (c) reproduced the same way. I did not show this on the live network (I sent nothing); it needs a wrong answer from the endpoint.
- Fix: for `kind: 'payment'`, never clear the record on the RPC's word alone. Before `expired` or `failed-on-chain`, post the signature to `/v1/subscription/verify` and clear only when the backend, on its own endpoints, also answers `TX_NOT_FOUND` (for expired, and only after the expiry is seen at `confirmed` or `finalized`, never `processed`) or `TX_FAILED`. Treat a JSON-RPC error to send as "may have been sent" (keep the record, let finality decide), except a preflight failure that names the simulation error. Accept an error status only at `confirmed` or `finalized` in both branches. Until then the copy for these states must not say "nothing was charged".

### F2 (P1): a real payment can be refused for good, with no access and no record

- Where (backend, read at `712d720`): `backend/src/pay/subscription.ts:279` (`TX_TOO_OLD` when the block time is more than `PAYMENT_MAX_AGE_S`, 24 hours, before the verify), `:293` (`REFERENCE_EXPIRED`), `:269` and `:296` (only `TX_VERSION_UNSUPPORTED` and `INTENT_ALREADY_PAID` are written to `payment_reconciliation`). App: `mobile/src/features/subscription/subscription-api.ts:91-95` (both codes are permanent), `pay-screen.tsx:38` (the record, with the signature, is forgotten when the refusal screen closes).
- What: the pending record survives a kill between send and verify, but the backend stops accepting that signature 24 hours after it landed. A user who paid, lost the app or the network, and comes back the next day taps "Check again" and gets "Payment not accepted: it is too old to be checked. Nothing is unlocked." 12 USDC moved, nothing is granted, the backend stores nothing about it, and the app deletes the signature when the user leaves the screen. The same holds for a backend or RPC outage, or `RPC_DISAGREEMENT`, lasting a day. The age rule adds no protection now that every payment is tied to a one-time intent bound to the wallet and the signature is a primary key.
- Shown by: reading the backend code; the app half by probe (a `422 TX_TOO_OLD` to verify gives `refused`; `forget()` deletes the record; the same intent is then payable again and a second transfer is sent). The backend half is probed in the Part 2 report (`T-PD-05-interim.md`, finding B1).
- Fix: backend, drop `TX_TOO_OLD` for a payment that names one of the wallet's intents and landed inside it (or raise it to the 7-day retention of the intent), and write every refused-but-real payment (`REFERENCE_EXPIRED`, `TX_TOO_OLD`) to `payment_reconciliation`. App, keep a refused payment's signature until the user dismisses it on purpose, and show it on "Plan and diary".

### F3 (P2): the payment can land after its intent expires (60 seconds of margin, on the phone's clock)

- Where: `subscription/intent.ts:27,35`; `use-subscription.ts:206-207`.
- What: an intent is used while `expires_ts > device now + 60`. The blockhash is fetched before the wallet opens and stays valid for roughly 60 to 90 seconds, so a slow approval can land a few seconds after the expiry; a phone clock that runs slow widens the window by its error. The backend then answers `422 REFERENCE_EXPIRED` for a real transfer (F2). With the production setting of 24 hours the window is small; `PAYMENT_MAX_AGE_S` may be set as low as 600.
- Shown by: reading only.
- Fix: a margin above the blockhash lifetime (300 seconds), and check it again after the wallet returns and before sending (discard the signed bytes if too close).

### F4 (P2): the screen does not say that the payer may also fund the recipient's token account

- Where: `subscription/payment-tx.ts:50-62` (the create instruction is always present, payer = the wallet); `pay-screen.tsx:192` ("Network fee: Set by Solana, paid in SOL"); `use-subscription.ts:165`.
- What: when the recipient's USDC account does not exist, the first payer pays about 0.00204 SOL of rent into that account on top of the 12 USDC and the fee. The app counts it for the "too little SOL" check but the screen calls everything a network fee. The wallet's own sheet will show the larger SOL debit. It is a small amount, and it happens only once, but it is money to the recipient's account that the screen does not state.
- Shown by: my decode (instruction 1, wallet as funding signer) and reading.
- Fix: the founder's USDC account should exist before payments open (then this never happens), and the app should either refuse to pay while `accountExists` is false or add a line naming the one-time account deposit and its amount.

### F5 (P2): the recipient is whatever the backend says; a hostile or mistaken backend can take up to 12 USDC per approval

- Where: `subscription/instructions.ts:88-92`.
- What the pins do stop (probe, 15 hostile bodies, all refused before anything is built): another mint, other decimals, an amount above 12 USDC, zero, a non-string or non-integer amount, a display that differs from the amount, renewal on, another period, another symbol, a memo that is not exactly prefix plus reference, an expired reference, a token account that is not the recipient's canonical USDC account, recipient = payer.
- What still gets signed: a transfer of up to 12 USDC to **any** recipient, once per wallet approval (probe: an arbitrary address is accepted; so are the System program, the Token program and the USDC mint as "recipient", which would strand the money). A lower amount is accepted and shown as computed. This is the packet's own rule 7 (the recipient is never written in `mobile/`), so it is an accepted limit rather than a defect, but it should be stated: the only checks on the recipient are the user reading "To, in full" and the wallet sheet.
- Also: when the on-screen instructions are within 60 seconds of expiry, `use-subscription.ts:206-207` fetches new ones inside `prepare` and builds from them without showing them; the "Approve in your wallet" text (`pay-screen.tsx:50-51`) still shows the earlier price and recipient. With an honest backend the two are the same.
- Fix (optional, founder's call): a public build-time pin of the recipient (`EXPO_PUBLIC_…`, not a secret), or at least refuse program ids and the mint as recipient; and when `prepare` had to fetch new instructions, stop and show them instead of signing.

### F6 (P2): a refusal with the signature disappears by itself

- Where: `pay-screen.tsx:38`.
- What: the effect's dependency `forget` is a new function on every render (`use-subscription.ts:249`), so its cleanup runs on any re-render, not only on leaving. The cleanup of a render that saw `refused` calls `forget()`, which deletes the record and returns the screen to the pay form. The comment says the backend refuses that intent afterwards; it does not, the intent stays pending. So "Do not pay again. Keep the transaction signature below." can be replaced by an enabled "Pay 12 USDC" button for the same intent.
- Shown by: reading; the store half by probe (`refused`, `forget()`, second send).
- Fix: remove the effect; clear a refused record only on an explicit user action, and keep the signature reachable afterwards.

### F7 (P2): refusal codes shown raw

- Where: `subscription/pay-copy.ts:48-49` at `6cb1566` (an unknown code, including `TX_VERSION_UNSUPPORTED`, is printed as "the server refused it (CODE)"); `capital/commit-copy.ts:88` (every commit refusal prints its code).
- Item 5 asks for `422 TX_VERSION_UNSUPPORTED` as a plain final sentence. For the payment this is already fixed on `agent/mobile` (`8aacae8`: its own sentence, and no code for unknown ones). For the commitment it is not: `commit-copy.ts` is unchanged there.
- Fix: the same treatment in `commit-copy.ts`.

### F8 (P3): the commitment note is not bounded line by line

- Where: `capital/memo-tx.ts:64-86`; `use-capital.ts:176`.
- What: the check requires the heading, one wallet, journey, capital, chain and kill-switch line, and (in `capital-api.ts:107`) the nonce line; it allows any other lines up to 512 bytes. Probe: a note with an added sentence passes. A memo moves no funds, so the damage is text published under the user's wallet. Also, a note within 60 seconds of expiry is replaced inside `prepare` and signed without being shown.
- Fix: accept only the known line prefixes, in order; if `prepare` fetched a new note, show it before signing.

### F9 (P3): offline access trusts the phone's clock and storage

- Where: `subscription/subscription-api.ts:66-75`; `use-subscription.ts:50-63`.
- See item 7 below.

## The other items

**Item 3, the wallet returns something different.** Nothing is sent and nothing is saved. Probe, five cases: one byte of the message changed and validly signed; right message with a wrong signature; a second signature slot; no signature; signed by another key. All end `not-sent / discarded`, zero sends, no record. A wallet that adds a priority-fee instruction is refused the same way (stated in the handoff; expect it with some wallets).

**Item 4, double tap, kills, lost answers.** Double tap: three concurrent `start()` calls give one wallet request and one send (probe). Killed between sign and send: the record exists, a new process shows `unconfirmed`, signs nothing, and reaches `expired` only when the blockhash is gone (probe). Killed between send and verify: the new process posts the same signature with the same reference and never signs again (probe). Lost answer: `SIGNATURE_ALREADY_REDEEMED` and `REFERENCE_ALREADY_PAID` count as success only when the intent is paid by our own signature (read). Not recoverable: F1 and F2.

**Item 5, the T-PD-05 app rules.** One intent per purchase reused with `?reference=`: yes (probe: second call asks with the stored reference; a failed intent lookup never issues a new intent). Reference sent on verify: yes (`intent.ts:53-56`; probe above). Same-body retry on `409 CONFLICT` and `503`: yes for both flows (`capital-api.ts:150-168`, `subscription-api.ts:77-95`; read, plus the engineer's tests). `TX_VERSION_UNSUPPORTED`: F7.

**Item 6, the RPC endpoint.** The app uses one pinned public endpoint, `api.mainnet-beta.solana.com` (`swap/chain.ts:11`, used by `solana-rpc.ts:46`), whatever the development cluster setting says; https, no redirects, 12 s deadline, 256 KiB cap. It trusts it for: the blockhash; the send result; the status and blockhash validity that decide `final`, `expired` and `failed`; balances and the recipient account's existence (these only enable the button). A lying endpoint cannot change what is signed (only the blockhash enters the transaction, and a false one makes it unlandable; a durable-nonce value does nothing without an advance instruction) and cannot unlock anything (the backend verifies on its own endpoints). It can: cause a second payment (F1); block payment (false balances, or a false "final" that leaves the user on "Check again"); nothing else found. An HTTP 429 or a timeout is treated as "may have been sent" and the record is kept, which is right.

**Item 7, entitlement without a backend `active`.**
- Flag off: with `EXPO_PUBLIC_DIARY_PAYWALL` unset (the default, `discipline/use-access.ts:8` at `ecaf1cd`) the plan and diary are open to everyone. `scripts/check-release-env.js` does not check this flag, so a release built without it ships with no paywall while Profile still leads to the pay screen.
- Offline: yes by design. With the backend unreachable, a remembered `active` with a future end date opens the plan and diary (`subscription-api.ts:73`).
- Clock changed: offline, setting the clock back keeps a lapsed subscription open for as long as the phone stays offline. Online, the backend's `active` decides.
- Stored value edited: on a rooted phone, writing `entitlement-v1:<wallet>` in the `tradefolio-subscription` store and staying offline opens them without ever paying.
- Allow-list: only from a live backend answer; offline it is never remembered as access (`until` is null). Correct.
- The plan and diary are local data, so this is a client-side gate by nature (P3). Cheap hardening: remember the server time of the last answer, refuse when the clock is before it, and cap the offline grace (for example 72 hours).

**Item 8, kill switch.** By accident: no. It takes the Profile row, a checkbox, "End journey n", an amount, the commit button and a wallet approval of a note that names both journeys; a session token alone cannot do it. Half-done states and what the user sees:
- Cancel, no answer, changed bytes, expired, failed on chain: "Not committed … Journey n continues."
- Note on Solana, backend not reached or `409 CONFLICT` or `503`: "Written, not recorded yet … Do not commit again. Journey n stays open until it is recorded", with "Check again", which re-posts the same nonce and signature. The record survives a restart. (After a `409 CONFLICT` the commitment is in fact already recorded and the old journey is fenced; the sentence is slightly behind but harmless.)
- Note landed after its 15 minutes, or reported more than 24 hours late: `CAPITAL_NONCE_EXPIRED`, shown as "could not accept this note (CODE) … Journey n continues. You can start again". Cost: one network fee. The same 60-second margin as F3 applies (`use-capital.ts:176`).
- F1 applies to the note as well, but a second note costs only a fee and the backend takes one commitment per journey.

**Item 9, release build.** Read, not built: `wallet-actions`, `cluster` and `diary/check-preview` render through `DevOnly`, which redirects when `__DEV__` is false; the sample diary is imported only by `check-preview`; `capital/test-keys.ts` is imported only by tests; outside links are allow-listed to the swap link, everything else goes to Discover (`core/data-access/deep-link.ts`), so `/play/pay` and `/play/journey-commit` cannot be opened by a link. I did not build or inspect a release bundle.

**Item 10, wording.** No sentence promises a refund (searched `mobile/src`). `unconfirmed`, `refused` and `unknown` say "do not pay again". Three states say "Try again" and "nothing was charged" when a payment may exist: `expired`, `failed-on-chain` and `not-sent / rejected`, all on the RPC's word alone (F1).

## Not checked

- Nothing was sent to any network. No wallet, no device, no deploy, no live backend. Wallet behaviour (what a real wallet shows, whether it alters the transaction, Mobile Wallet Adapter session handling) is untested.
- No release build was made; item 9 is from reading.
- React screens were read, not rendered; F6 is from reading the hook's dependencies.
- The sign-in session code, the swap feature and everything outside `features/capital`, `features/subscription` and the gate were not reviewed.
- `agent/mobile` after `ecaf1cd` was looked at only for the three files it changed under these folders.
- Compute units and transaction size on mainnet were not measured (no priority fee is set; under congestion the payment may simply expire, which is safe).
