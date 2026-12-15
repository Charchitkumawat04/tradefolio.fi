# T-PD-28 handoff: paper futures ticket and diary coach (EL, `agent/mobile`)

## Commits

| Commit | What |
|---|---|
| `f12e447` | Merge `main` (T-PD-27 and T-PD-28 packets) |
| `75f177d` | Part A: paper trade ticket |
| `170fb9b` | Part B: diary coach |
| `461e81a` | Merge `agent/design` 11a3f5e (T-PD-25 primitives) |
| this commit | Ticket and coach on the T-PD-25 kit (`Card`, `SectionHeader`, `surface="sunk"`); this handoff |

Checks at the last commit: `tsc` 0, `lint` 0, `vitest` 95 files, 1494 tests. Key grep and the phone-serial check were clean before each commit.

## Founder change during the task

Leverage is a typed whole number from 1× to 125× (default 1×) with quick buttons 1× 2× 5× 10× 25×. It is not a 1–10 stepper. `LEVERAGE_MAX = 125`; the server is expected to accept 1..125. The T-PD-27 packet still says 1..10: EL2 needs the same change.

## Part A: paper trade ticket

- `features/paper/ticket.ts` (pure):
  - **Side:** long or short.
  - **Leverage:** `parseLeverage` accepts a whole number 1–125, with an optional trailing "x" or "×".
  - **Margin:** whole dollars, with 25 / 50 / 75 / 100% of the paper balance.
  - **Order levels:** exact basis points; a short's stop and target are mirrored.
  - **Liquidation price:** entry × (1 ∓ 1/L). A 1× long has none ("None at 1× long").
  - **Stop at or past liquidation:** refused before sending.
  - **Read-out:** position size = margin × leverage; loss at the stop; fees at 10 bp per side on the position, both sides.
  - **Validation:** `validateTicket`.
  - **Copy:** the button reads "Open paper long" / "Open paper short"; the notice text is exact.
- `features/paper/ticket-form.tsx`: the side switch (words, not colour alone), the leverage field and quick buttons, the margin field and percentage chips, the read-out rows and the notice.
- New paper trade (`/play/new-trade`) is laid out as: market switch, chart (stop, target and last close lines), ticket card, read-out card, check-and-send card.
  - A stop beyond liquidation, a leverage out of range, or a margin over the balance shows its error as soon as it is typed. Other errors show after the first tap.
- Signal path (`paper-order-card.tsx`):
  - Adds the leverage field, read-out and notice. The button is "Open paper long" (a signal stays long). The size chips are now labelled as the margin.
  - The order sends `sizeUsd / leverage` as the margin, plus the leverage.
- Plan pre-trade check: unchanged. It runs at the position size (margin × leverage), so its "loss at stop" is the position's real loss.
- Orders (`order-flow.ts`) send `direction` (LONG/SHORT), `side` ('long'/'short') and `leverage`. `notional_micro_usd` stays the **margin**, per T-PD-27 A.2.
  - Leverage outside 1–125, or a stop at or past liquidation, is refused before anything is saved or sent.
- New 422 codes in plain words (`error-text.ts`): `INVALID_LEVERAGE`, `INVALID_SIDE`, `STOP_REQUIRED`, `STOP_BEYOND_LIQUIDATION`. `UNSUPPORTED_LEVERAGE` (today's server) now reads "The server accepts 1× paper trades only for now."
- Diary:
  - `DiaryEntry` gets optional `side` and `leverage`.
  - `entryPosition()` gives "Long 3×" / "Short 2×". The server's order wins; an older entry reads as long 1×.
  - The diary detail header shows the position.
  - `LIQUIDATED` is a close reason: "Liquidated" in the paper views, "liquidated" in the diary trade rows.

## Part B: coach

- `features/coach/coach.ts`:
  - All copy exactly as the packet gives it.
  - The local first message is never sent.
  - The request has `consent: true` and at most 20 messages of 2,000 characters each; it always starts with a user message.
  - Answer states:
    - 503 `COACH_NOT_CONFIGURED`: "The coach is not switched on yet."
    - 429: "Daily limit reached. Try again tomorrow (UTC)."
    - 504 and network errors: "No reply. Try again.", with a retry button.
    - 402/403 (other than `PAYMENTS_NOT_OPEN`): the existing paywall (`DiaryLocked`).
    - 400 `COACH_CONSENT_REQUIRED`: the consent sheet again.
- `coach-api.ts`: `POST /v1/diary/coach` with the bearer. The app waits 30 s (the server stops at 25 s). The reply must be a non-empty string.
- `coach-screen.tsx`:
  - Shows the paywall states when diary access is not open.
  - The chat lives in memory only. The consent sheet ("Continue" / "Not now") appears before the first send; "Continue" is stored locally as `coachConsent`.
  - "Clear chat": a reply that arrives after clearing is dropped.
  - The fixed line sits under the input.
- Route `/diary/coach` (title "Coach"). The Trading diary has a "Coach" row under "My plan". This is a one-line edit in DL's `diary-screen.tsx`.

## Assumptions to confirm with EL2 (T-PD-27)

1. The server reads `side` and `leverage` and still accepts `direction`. Both are sent and agree.
2. The margin travels as `notional_micro_usd`. T-PD-27 calls it `size_usd`; the current contract field is `notional_micro_usd`.
3. The exit reason is the upper-case `LIQUIDATED`, like the other exit reasons. A lower-case `liquidated` would fail `isContractOrder`.
4. Order views add optional `side`, `leverage`, `notional_usd` and `liquidation_price`. The app reads `side` and `leverage` if present.
5. The leverage range is 1..125 (the founder's change), not 1..10.
6. The coach's locked-access status: any 402/403 except `PAYMENTS_NOT_OPEN` is treated as locked.

## Not done or open

- **Stop at 1×:** the stop stays required at 1× as well. The contract needs `sl_price`, and the plan check needs a stop. The packet only requires it above 1×.
- **Emulator check:** not done. Both new screens need a signed-in wallet, and connecting one is off-limits.
- **Wording outside my screens:** done after the T-PD-25 and T-PD-26 merges (`4c0835d`).
  - The diary list row reads "SOL · Long 3× · date".
  - The 20-trade summary reads "Positions: Long 1× 12 · Short 3× 5".
  - The Paper portfolio's open-position line belongs to EL3 (T-PD-26) and is unchanged.
- **Coach entry:** T-PD-25 replaced the "My plan" row with quick actions, so "Coach" is a card row under them. The icon set has no chat icon.
- **Funding cost:** none is modelled, and the notice says so.
