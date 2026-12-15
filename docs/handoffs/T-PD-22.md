# Handoff T-PD-22 (app): the T-PD-21 restart hold and `current_journey`

Owner: EL3. Branch `agent/pay-mobile`, after merging `agent/mobile` and then `main` (`e1d4fd3`, T-PD-21). Not deployed.

Sources: `docs/handoffs/T-PD-21.md` (contract note) and `docs/reviews/qa/T-PD-17-recheck.md`, P1.1 and P1.2.

## What changed (`mobile/src/features/`)

- **`data/api.ts`:** `ApiError` gains `details`, the error body's other fields. The server's `message` is still never kept.
- **`capital/capital-api.ts`:** two new checked readers.
  - `heldRestart(e)` reads any 409 `RESTART_FEE_UNMATCHED` as a hold.
    - Its fields are the receipt (top-level `signature`, else `unmatched_fee.signature`, base58 only) and `current_journey`.
    - Unreadable fields give null, and the answer is still a hold.
  - `currentJourneyOf(e)` reads `current_journey` (a positive integer) from any 409.
- **The challenge path (`capital/commit-screen.tsx`).** For a restart answered with that 409, the screen shows the held-receipt state.
  - It has the same title as the held commit: "Restart not recorded. Do not pay again."
  - The body says a restart fee from this wallet was received and not matched yet.
  - It shows the receipt row and offers only Check again, which asks for the challenge again.
  - The pay button and the "Could not prepare the note / Check your connection" banner are not shown, and the amount field is locked.
  - There is no refund promise.
- **The commit path (`capital/wallet-flow.ts`, `pending-tx.ts`, `use-capital.ts`).**
  - New dep `refusedJourney` (`currentJourneyOf`) saves the named journey with the refusal record as `refusedJourney`, so it survives a relaunch.
  - Check again updates it when a newer answer names a newer journey.
  - The record parser accepts it as absent or a positive integer; anything else is unreadable.
  - A refusal also refetches `GET /v1/paper/capital`.
- **Copy (`capital/commit-copy.ts`, `journeyNowLine`).**
  - The journey named by the server wins: "Journey N continues." when it is the one shown, otherwise "Journey N is your current journey."
  - For a race code without `current_journey` (`RESTART_FEE_UNMATCHED`, `CAPITAL_ALREADY_COMMITTED`, `CAPITAL_NONCE_USED`, `TX_ALREADY_USED`), no journey is asserted, and a first note does not say "not set".
  - Other refusals keep their wording.

## Tests

- New file `capital/restart-hold.test.ts`, covering:
  - the challenge 409 through the request layer;
  - that it is never a connection error;
  - unreadable holds;
  - `current_journey` parsing;
  - held copy with no refund wording;
  - commit refusals with journeys 1 and 2;
  - record round trip.
- In `capital/wallet-flow.test.ts`:
  - commit `RESTART_FEE_UNMATCHED` with journey 2 is kept across a relaunch;
  - a lost race saves the named journey;
  - Check again updates the journey with no second signing or send.
- One existing test (`commit-copy.test.ts`, T-PD-17 c) now passes `currentJourney: 1`, because its code is a race code.
- Nothing was deleted or skipped.

## Checks

Commands in `mobile/`:
- `npx tsc --noEmit` exits 0.
- `npx expo lint` exits 0.
- `npx vitest run` exits 0: 87 files, 1386 tests.

## Left open

- Reserving the reviewed nonce before signing (P1.1, last sentence) needs a backend endpoint, so it is not in this packet.
- The tests were written after the code, not red first.
