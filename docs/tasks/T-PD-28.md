# T-PD-28 · App: futures-style paper trade screen; diary coach chat

Owner: EL (`agent/mobile`). Start: merge `main`. Backend contract: `docs/tasks/T-PD-27.md` (EL2 builds it in parallel; code to the packet). When DL's "T-PD-25 primitives" commit lands on `agent/design`, use those primitives. Follow the common exchange layout as a pattern only; copy no exchange's assets, colours, names or text.

## A. Paper trade screen (`/play/new-trade`, and the signal trade path)
1. Order: market switch; chart; ticket.
2. Ticket: Long / Short switch (labels with words, not colour alone); leverage as a number field the user can type any whole number into, 1× to 125× (default 1×), with quick buttons 1×, 2×, 5×, 10×, 25×; margin amount with 25 / 50 / 75 / 100% of available paper balance; stop (required above 1×); target; time limit.
3. Live read-out as the user types: "Position size" (margin × leverage), "Liquidation price" ("None at 1× long"), "Loss at stop", "Fees". A stop beyond liquidation shows the error before sending.
4. Button: "Open paper long" / "Open paper short". The plan pre-trade check stays in front of sending, unchanged, and uses loss at stop.
5. Notice on the screen, exactly: "Paper trading uses virtual money. Leverage multiplies losses as well as gains. No funding cost is modelled."
6. Send `side` and `leverage`; show the new 422 codes in plain words.
7. Diary detail and summaries say "Long 3×" / "Short 2×", and "Liquidated" as a close reason.

## B. Coach (`/diary/coach`, entry "Coach" on the Trading diary screen)
1. Chat screen: message list, input, send. First assistant message is local, exactly: "I read your plan, diary and paper trades. Before any feedback I ask a few exact questions. Which trade do you want to look at?"
2. Before the first send, a consent sheet, exactly: "Your plan, diary entries and paper trades are sent to OpenAI to write the reply. Nothing else is sent. Continue?" Buttons "Continue" and "Not now". Store the choice locally; send `consent: true`.
3. `503 COACH_NOT_CONFIGURED`: "The coach is not switched on yet." `429`: "Daily limit reached. Try again tomorrow (UTC)." `504` and network errors: "No reply. Try again." with retry. Locked plan access: the existing paywall state.
4. Fixed line under the input: "Feedback on your own records. Not financial advice."
5. Conversation kept in memory only; "Clear chat" button.

## Done when
tsc, lint, vitest pass with tests for the read-out maths, validation and each coach state. Commit on `agent/mobile`. Handoff `docs/handoffs/T-PD-28.md`.
