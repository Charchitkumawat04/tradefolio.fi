# T-PD-24 · Remove the historical challenge; add Learn: concepts on real historical charts

Owner: EL (`agent/mobile`). App only, no backend change. Founder request, 2026-12-15: "remove the challenge section of the app and teach people these concepts on real chart with historical data. think of this as education but never claim anything in front of the users".

## Rules that cannot be broken

1. **No claims.** No lesson says or implies that a pattern predicts price, works, is profitable, or is used by institutions. Words to avoid in lesson copy: "will", "signal to buy", "signal to sell", "proves", "smart money knows", "guaranteed", "high probability", "win rate".
2. **Real data only on charts.** Every chart shows completed hourly candles from the existing API (SOL, BTC, ETH). Show the market and the UTC date range under each chart. Markings are drawn by the fixed rules in section 3, never by hand and never from invented data.
3. **Order flow has no chart.** The app has hourly candles only: no order book, no trades. The order-flow lesson uses a small static example labelled exactly "Hypothetical example. Not market data."
4. Every lesson ends with this notice, exactly: "Education on historical data. A marking describes what price did. It does not predict what price does next. No pattern here was tested for profit. Not financial advice."
5. No 15-minute or 5-minute charts, no leverage, no exchange names.

## 1. Remove the challenge

1. Remove `ChallengeCard` from the Play screen and from the old onboarding screen (`features/onboarding/onboarding-screen.tsx`). If the old `/onboarding` route is no longer reachable, delete it; the `/welcome` flow stays.
2. Delete `features/play/challenge-card.tsx`, its hooks and local-store fields if nothing else uses them. Leave the backend alone.
3. Remove or reword every app sentence that mentions the challenge (Profile, About, methodology, roadmap, welcome flow). List each one in the handoff.

## 2. Learn section

1. On the Play screen, where the challenge was: a section "Learn", one line "Trading concepts shown on real past charts.", then a list of the eight lessons (number, title, one-line summary, a "Read" tick once opened; stored locally).
2. Routes: `/play/learn/[id]`. Back returns to Play. Next and Previous lesson buttons at the bottom, above the tab bar.
3. Lesson layout: title; two to four short paragraphs; chart with markings; a legend listing each marking and its rule in one line; a "Mindset" line; the notice.
4. A market switch (BTC, SOL, ETH) above the chart, default BTC. The example is the most recent occurrence in the latest 500 completed hourly candles; the chart shows about 80 candles around it.
5. If the rules find no example in that window: "No example in the latest 500 hours of {market}. Try another market." No chart markings.
6. Loading, stale and error states as elsewhere in the app.

## 3. Marking rules (pure functions, with unit tests on fixed candle arrays)

Put them in `mobile/src/features/learn/detect.ts`. Inputs are completed candles in time order.

- **Swing high:** a candle whose high is strictly the highest of the 3 candles before and the 3 after. **Swing low:** same with lows.
- **HH / LH:** a swing high above / not above the previous swing high. **HL / LL:** a swing low above / not above the previous swing low.
- **Structure:** "up" when the latest swing high is HH and the latest swing low is HL; "down" when LH and LL; otherwise "mixed".
- **Level (support or resistance):** two or more swing points of the same kind within 0.15% of each other. Draw one horizontal line at their mean.
- **Sweep:** a candle whose high goes above a prior swing high and whose close is back below it (or low below a prior swing low and close back above it).
- **Break of structure (BOS):** with structure up, a close above the latest swing high; with structure down, a close below the latest swing low.
- **Change of character (CHoCH):** with structure down, a close above the latest swing high; with structure up, a close below the latest swing low.
- **Fair value gap (FVG):** three candles where the third candle's low is above the first candle's high (or the third's high is below the first's low). The zone is the gap between them.
- **Order block (OB):** the last candle that closed against the move, before the candle that made a BOS. The zone is that candle's high to low.

Draw labels as chart markers, levels as lines, zones as a band (or two lines if the chart cannot shade). Use the existing Lightweight Charts wrapper.

## 4. Lesson copy (use exactly; `{…}` are filled from data)

**1. Market structure** · summary: "Highs and lows tell you who has been in control."
- "Price action is the study of price itself, without indicators."
- "Mark each swing high and swing low. Higher highs and higher lows describe an uptrend. Lower highs and lower lows describe a downtrend. Anything else is mixed."
- "On this chart the structure at the end is {up|down|mixed}."
- Markings: HH, HL, LH, LL.
- Mindset: "One candle against the trend is not a new trend."

**2. Support and resistance** · summary: "Levels where price turned more than once."
- "A level is a price where swings ended at least twice. Below price it is called support. Above price it is called resistance."
- "A level is a place to pay attention. It is not a wall."
- Markings: level lines, swing points.
- Mindset: "Decide what you do at a level before price gets there."

**3. Liquidity and sweeps** · summary: "Where stop orders may be resting."
- "Many traders put stop orders just past an obvious high or low. Nobody can see those orders on a candle chart. Their location is a guess."
- "A sweep is a candle that goes past a swing point and closes back inside. Some breakouts are sweeps. Some are real."
- Markings: swept swing point, sweep candle.
- Mindset: "Do not assume every breakout continues. Do not assume every breakout is a trap."

**4. BOS and CHoCH** · summary: "Two names for a broken swing."
- "A break of structure is a close past the latest swing in the direction of the trend."
- "A change of character is a close past the latest swing against the trend."
- "Both describe what already happened."
- Markings: BOS, CHoCH, the broken swing.
- Mindset: "Describe what you see. Do not invent a story about who did it."

**5. Fair value gaps and order blocks** · summary: "Zones some traders watch."
- "A fair value gap is three candles where the first and third do not overlap. Price sometimes comes back to the gap, and sometimes does not."
- "An order block is the last candle against the move before a break of structure."
- "These are vocabulary. They do not show what large traders intended."
- Markings: FVG zone, OB zone.
- Mindset: "A zone is a place to look, not a reason to trade."

**6. Order flow** · summary: "What candles do not show."
- "A candle shows the result of trading. Order flow shows the orders behind it: resting orders in the order book and the trades that hit them."
- "Absorption is heavy buying while price barely moves, or heavy selling while price barely falls. Someone is taking the other side."
- "tradefolio.fi has hourly candles only. It cannot show order flow."
- Static example, labelled "Hypothetical example. Not market data.": Market buys 80, Market sells 20, Difference +60, Price move: almost flat.
- Mindset: "Compare effort with result: how much was traded, and how far price moved."

**7. Putting it together** · summary: "A thesis, not a single candle."
- "Context: what is the hourly structure?"
- "Location: is price at a level?"
- "Event: was there a sweep, a break, or neither?"
- "Plan: entry, the price that proves the idea wrong, size, and the loss you accept. Fees count."
- Chart: all markings together.
- Checklist (tick boxes, count "{n}/8 done", Reset; stored locally): "Read the hourly structure", "Marked the nearest levels", "Noted where stops may rest", "Saw a sweep or a break, or wrote that there was none", "Set the entry and the price that proves me wrong", "Worked out reward against risk after fees", "Set the size and the largest loss", "Not trading from fear of missing out or to win back a loss".
- Mindset: "You are building a thesis from several observations."

**8. Mindset** · summary: "The questions that change."
- Two columns "Before" and "After", rows: "Where does price go next?" / "Under what conditions is my idea valid?"; "I need to make money today." / "I need to follow my plan today."; "That candle looks strong." / "What else supports it?"; "I cannot miss this move." / "There is another one later."; "My stop was hit." / "Was my idea proved wrong?"; "I won, so it works." / "What do my last 200 trades say?"; "Raise the size." / "Control the loss."
- No chart.

## Done when

`npx tsc --noEmit`, lint and vitest pass in `mobile/`. Detector tests cover each rule, including a case with no example. Commit on `agent/mobile`. Write `docs/handoffs/T-PD-24.md` with the changed files, every challenge sentence removed, and anything not done.
