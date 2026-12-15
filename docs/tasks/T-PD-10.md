# T-PD-10: fixes from the interim security review of the wallet actions

Issued by A0 on 2026-12-15. Review: `docs/reviews/qa/T-PD-04-interim.md` on `main` (FAIL, no P0, two P1). Read it in full; finding numbers below are its own. Test first for F1 and F2. No test deleted or skipped.

## EL3 (app, `agent/pay-mobile`, after T-PD-08 group A)

| Finding | What must be true afterwards |
|---|---|
| F1 (P1) | A payment's pending record is never cleared on the RPC endpoint's word alone. Before "expired" or "failed on chain", the signature is posted to `/v1/subscription/verify`, and the record is cleared only when the backend also answers `TX_NOT_FOUND` (and the expiry was seen at `confirmed` or `finalized`, never `processed`) or `TX_FAILED`. A JSON-RPC error to send means "may have been sent": keep the record. An error status counts only at `confirmed` or `finalized`. No screen says "nothing was charged" or "Try again" while a payment may exist. The reviewer's probe (landed payment, lost verify answer, one wrong RPC answer, second tap) becomes a test that ends with one transfer. |
| F2 (P1), app half | A refused payment's signature is kept until the user dismisses it on purpose, and is shown on "Plan and diary". |
| F3 | An intent is used only with at least 300 seconds left, checked again after the wallet returns and before sending; too close means the signed bytes are discarded. Same margin for the commitment note. |
| F4 | When the recipient's USDC account does not exist, the pay screen names the one-time account deposit and its amount in SOL as its own line, not as a network fee. |
| F5 | A recipient that is a program id or the mint is refused. When `prepare` had to fetch new instructions or a new note, stop and show them; never sign something the screen did not show. |
| F6 | Remove the effect that forgets a refusal on re-render. A refused record is cleared only by an explicit user action. |
| F7 | `capital/commit-copy.ts`: no raw codes; `TX_VERSION_UNSUPPORTED` has its own plain final sentence. |
| F8 | The commitment note is accepted only with the known line prefixes, in order. |
| F9 | Remember the server time of the last entitlement answer, refuse offline access when the clock is before it, cap offline grace at 72 hours. |

Handoff: `docs/handoffs/T-PD-10-app.md`.

## EL2 (backend, `agent/pay`)

| Finding | What must be true afterwards |
|---|---|
| F2 (P1), backend half | A payment that names one of the wallet's intents and landed inside that intent is accepted however late it is reported, for as long as the intent is retained (7 days). Every refused payment that may be real (`REFERENCE_EXPIRED`, `TX_TOO_OLD`, and any other final refusal after a transfer into the recipient's account was seen) is written to `payment_reconciliation`. Contract note first, in the handoff. |

Also read the interim reviewer's Part 2 report when A0 sends it. Handoff: append to `docs/handoffs/T-PD-05.md`.

## EL (app, `agent/mobile`)

- `scripts/check-release-env.js` fails unless `EXPO_PUBLIC_DIARY_PAYWALL` is set explicitly, and a release build with it off shows no route to the pay screen. Add to T-PD-08-B's handoff.

## Rules

Commit per finding. No push, no deploy, no `main`. Edit and Write tools only. No secret, recipient address or phone serial in any file. `tsc`, lint and `vitest` exit 0 with counts.
