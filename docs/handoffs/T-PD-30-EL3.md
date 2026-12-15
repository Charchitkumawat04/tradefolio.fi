# Handoff T-PD-30 (EL3, app): findings 1 and 7 of `docs/reviews/qa/T-PD-FINAL.md`

Branch `agent/pay-mobile`, after merging `agent/mobile` and `main`. Not deployed, and not run on a device.

## Finding 1 (app half): `fcb150b`

- **New `capital/restart-recheck.ts`:** `recheckRestart(reviewed, fetchFresh)` and `sameQuote`.
- **Where it runs.** In `use-capital.ts` `prepare`, for a restart, the note is asked for again after the blockhash and before simulation and the wallet. It is the same checked path as the screen (`fetchNote`). The expiry margin is checked again after it.
- **The three outcomes:**
  - The server answers `409 RESTART_FEE_UNMATCHED`. The error becomes the flow's `prepareError`. The screen reads it with `heldRestart`, so it shows the T-PD-22 held receipt: no pay button and no "Not committed" banner. Check again refetches and clears the error.
  - The nonce, note, amount, journeys, expiry, fee or payee differ. The flow raises `ShowAgain`, and the screen shows "Read the note again".
  - Any other failure becomes a prepare error, and nothing is signed.
- **First journey:** a first journey (no fee) is not asked again.
- **Server half (EL2):** this is not the atomic server reservation. The app only refuses to sign a note the server no longer returns as the same quote. The race between this fetch and the wallet approval needs EL2's quote condition and reservation.

## Finding 7: `478b721`

- **Consent.** It is stored in `LocalState.coachConsents` as `wallet:v2` ids (`coach/coach.ts`: `CONSENT_VERSION`, `consentId`, `hasConsent`, `giveConsent`, `dropConsent`).
  - Wallet A's consent never covers wallet B.
  - Older consents, including the old device-wide `coachConsent` flag, are not read.
  - A server `COACH_CONSENT_REQUIRED` drops only that wallet's consent.
- **Chat.** `CoachChat` is keyed by the session wallet, so the chat is cleared when the wallet changes.
- **Copy, exactly as the packet gives it:**
  - The sheet: "Your messages in this chat and your last 30 paper trades are sent to OpenAI to write the reply. Continue?"
  - The first message: "I read your paper trades. Before any feedback I ask a few exact questions. Which trade do you want to look at?"

## Tests

- New `capital/restart-recheck.test.ts`: the same quote; a hold rethrown; nine differences each giving ShowAgain; a failed fetch; a first journey.
- `capital/wallet-flow.test.ts`: a hold on re-ask means no signing and no send.
- `coach/coach.test.ts`:
  - The copy assertions were updated (not deleted) to the new wording.
  - New consent tests: per wallet, version, dropping one wallet's consent, giving it twice, and no plan or diary claim.

## Checks

Commands in `mobile/`:
- `npx tsc --noEmit` exits 0.
- `npx expo lint` exits 0.
- `npx vitest run` exits 0: 99 files, 1567 tests.

## Addition: T-PD-32 §2 item 2 (app side)

- **Signature kept.** `coach/coach-api.ts` `postCoach` now returns `{ reply, replySig }`. It keeps the server's `reply_sig` when it is a non-empty string of at most 512 characters.
- **Signature sent back.** `addReply` stores it on the assistant message as `replySig`. `requestBody` sends it back as `reply_sig` on that assistant turn.
  - Assistant turns are sent exactly as written and are not cut at 2,000 characters, because cutting would break the signature. User turns are still cut.
- **First message.** The fixed first message (`local`) is never sent, as before; this is now tested here too.
- **Refused history.** `400 COACH_BAD_HISTORY` maps to `kind: 'reset'`. The screen clears the chat, drops any late reply and shows exactly "Chat reset. Start again."
- **Checks after the addition:** tsc 0, lint 0, vitest 99 files / 1571 tests.
