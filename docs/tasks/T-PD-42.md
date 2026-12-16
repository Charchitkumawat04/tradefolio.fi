# T-PD-42 (app) AI Coach: how-to-use card with three starter prompts, and a trade chart under replies

Owner: EL. Worktree `.worktrees/mobile`, branch `agent/mobile`. Hard stop: 60 minutes. Files: `src/features/coach/*`,
`src/features/charts/candle-chart.tsx` (additive props only). No backend changes: A0 ships the server side.

Founder, 16 Dec: "With every trade, if the user asks specific objective feedback, explain him with the diagram. And also,
before the users come to the AI coach, the AI coach should give 3 prompts ... and the importance of objective feedback
around specific market related data without outcome biases ... tell the user how to use this AI coach effectively."

## 1. How-to-use card (exact copy)

Show it in the coach screen whenever the chat holds no user message yet (first visit and after Clear chat), above the
coach's opening line, and make it reachable later from a small "How to use" text button in the header next to Clear chat
(opens the same card as a sheet or scrolls it into view). Glass card in the app's design language.

Title: How to get the most from AI Coach

Body:
AI Coach judges your decisions, not your results. A trade that made money can still be a poor decision, and a loss can
be a good one.
It reviews each trade against what the chart showed when you placed it: the candle, your entry, stop, target and size.
Ask about one trade at a time and answer its questions honestly. The feedback is only as good as your answers.

Label above the chips: Try one of these

Three tappable chips. Tapping one puts its text in the message field (does not send):
1. Review my last trade: was the decision sound, whatever the result?
2. Did I stick to my stop and target on my last three trades?
3. What mistake do I repeat most, and what has it cost me?

Footer line stays: Feedback on your own records. Not financial advice.

## 2. Trade chart under a reply

`POST /v1/diary/coach` may now return `diagram` next to `reply` and `reply_sig`:

```
diagram?: {
  label: string            // "T3"
  market: string           // "BTC-USD-1H"
  side: "long" | "short"
  leverage: number
  status: string           // OPEN | CLOSED | ...
  placed_ts: number | null // unix seconds
  entry_ts: number         // unix seconds, fill candle open
  exit_ts: number | null
  exit_reason: string | null
  levels: { entry: number, stop: number|null, target: number|null, exit: number|null, liquidation: number|null, last_close: number|null }
  candles: Candle[]        // same shape and units as /v1/markets/:id/candles (micro-USD), 2 to 120 hourly candles
}
```

Under that reply's bubble render a compact card: header "T3 · BTC long 1× · Open" (or "· Closed, stop hit" etc. from
exit_reason), then `CandleChart` (height about 200, scrub on) with:
- horizontal lines: Entry (neutral), Stop (red), Target (green), Exit (neutral, dashed) and Liquidation (red, dashed)
  when present, each with a small right-edge label "Entry $44,954";
- a marker at the entry candle and, when closed, at the exit candle;
- for an open trade, a dashed "Last close" line.
Add these as optional props to `CandleChart` (for example `levels` and `markers`); existing callers are unchanged.
Caption under the chart: "Hourly candles from the records. Market data provided by CoinGecko."
Keep `diagram` with that message in the local chat state so it stays after re-render and app restart if chats are
persisted. Never send `diagram` back to the server: history messages stay `{ role, content, reply_sig }`.
A reply without `diagram` renders exactly as today. A malformed diagram (fewer than 2 candles, missing entry) is ignored.

## 3. Done when

`npx tsc --noEmit`, lint and `npx vitest run` pass, with tests for: card shown on empty chat and hidden after a user
message; chip fills the input without sending; diagram parsed and kept, not sent back; malformed diagram ignored.
Commit on `agent/mobile` with a message starting `T-PD-42`. Reply with a line starting APP42 with the head sha.
