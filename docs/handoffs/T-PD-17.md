# T-PD-17: paid restart and evidence fixes, app (EL3, branch agent/pay-mobile)

**Reviews:** `docs/reviews/qa/T-PD-14-recheck.md` (P1.1, P1.2, the app half of P1.3, and the Lighthouse omission from P2) and `docs/reviews/ux/T-PD-08-app.md` (P1.1, P1.2).

**Start:** `git merge main`, clean.

## Commits

| Item | Commit | What |
| --- | --- | --- |
| (a) | `fbd4c99` | Paid restart copy comes from the reviewed terms. |
| (b) | `f763623` | Evidence is never erased. |
| Lighthouse | `24d3196` | Lighthouse added to the recipient exclusions. |
| (c) | `809822f` | After a possibly paid refusal: the receipt is kept, Check again only, and no submitted nonce is reused. |

## (a) Paid restart copy

- **What is saved.** The reviewed fee and payee go into the pending record (`CapitalDetail.restartFee`: `{ units, recipient }`, or `null` for a verified free note). A record written before T-PD-17 has no such field, so its fee is "not known".
- **Flow state.** The flow carries `reviewed` (the prepared detail) from the moment the wallet opens.
- **Where the screen's terms come from.** `feeTerms` decides them in this order:
  1. the saved record, or the reviewed terms;
  2. otherwise, a note that is ready for exactly the amount on screen;
  3. otherwise, "unknown".

  Missing data is never read as free.
- **"Money sent" line:**
  - paid: "5 USDC, the restart fee, to tradefolio.fi. Nothing else."
  - not known: "Checking restart fee…", or "Enter paper capital to check the restart fee."
  - verified free only: "None, to anyone"
- **Line shown while the wallet is open:**
  - paid: "Review 5 USDC to tradefolio.fi in your wallet. SOL charges also apply."
  - verified free: "Approve the note in your wallet. It sends no money."
  - not known: neutral wording.
- **Restart intro.** It no longer says "sends no money" unless the note is a verified free one.

## (b) Evidence never erased

The review's traces are now tests:
- **Final save fails.** The `final` save throws, then 503, a restart, missing history, an invalid blockhash and a 404. The record is kept, with one send.
- **Confirmed before restart.** Confirmed-not-finalized is saved as a new stage `landed`, before any further I/O. After a restart, the same misses lead to `held`, with one send.

Rules now in force:
- When a `final` (or `landed`) save fails, this session still treats the transaction as included, so a later 404 gives `held`. The older record stays on the phone, still blocking a new signature.
- Expiry plus a lookup miss (including backend `TX_NOT_FOUND`) never clears a record, for either flow.
- A record is cleared only when one of these happens:
  - the backend records it (`done` / `alreadyDone`);
  - chain and backend both report that it landed and failed (`TX_FAILED`), and it was never seen included.
- `forget()` (leaving a screen) never deletes an unreadable record. Only the explicit "I have checked: nothing was sent" does (`clearUnreadable`).

## (c) After a possibly paid refusal

- **Restart refusal.** A restart refusal whose fee is paid or not known shows "Restart not recorded. Do not pay again." The body says to keep the transaction as a receipt and to Check again or contact support. The only action is Check again. "Start again" remains only for a verified free note.
- **Unreadable record.** It offers Check again, not Start again.
- **Dismissal blocked.** `dismissRefused` does nothing for a record that may have moved money: a paid restart, one whose fee is not known, or any payment.
  - The payment refusal's "Remove from this phone" is gone, on the pay screen and on Plan and diary. Both now offer Check again.
- **No nonce reused.** A submitted nonce is never signed again. It is stored per wallet (last 50) when the pending record is saved, before the send. A cached note with a used nonce stops with `ShowAgain`, so the screen fetches and shows a new note.

## Lighthouse

`isAcceptableRecipient` refuses `L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95`.

## Tests

| File | Tests | Covers |
| --- | --- | --- |
| `commit-copy.test.ts` | 5 for (a), 4 for (c) | |
| `pending-tx.test.ts` (new) | 2 | |
| `wallet-flow.test.ts` | 1 for (a), 5 for (b), 3 for (c) | |
| `pay-copy.test.ts` | 1 | |
| `recipient.test.ts` (new) | 1 | |

**Changed, not deleted.** These asserted the behaviour the review rejects:
- Two tests now expect the record kept after expiry plus `TX_NOT_FOUND`, where they expected it cleared.
- Two commitment tests now expect `unconfirmed` and the record kept, where they expected `expired` and cleared.
- The payment refusal test now expects Check again only, where it expected "Remove from this phone".
- The refusal-code test now uses a verified free restart for the general sentence, and checks the paid copy for codes too.
- The unreadable-record test now also checks that leaving does not delete it.

**Checks:** tsc 0, lint 0, vitest 0 (83 files, 1316 tests).

## Not done, and decisions for A0

- **A send that truly never landed now stays unresolved on the phone.** The user sees Check again and the support line. No automatic clear exists any more, and none could be made safe from lookups alone. Releasing it needs a backend reconciliation (or support) that can positively say "never included". This is the cost of (b); please confirm it is wanted.
- **Backend half of QA P1.3 (EL2):**
  - landing time checked independently of reporting time;
  - reconciling late or competing receipts;
  - reserving one paid restart per wallet and journey.
- **Not covered here:**
  - the remaining QA P2 items (decoding Lighthouse layouts, simulating the returned message, parity with the backend checks, deposit and expiry canonicality);
  - the remaining UX P2/P3 items.
- No device run.
