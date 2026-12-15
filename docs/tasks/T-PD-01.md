# T-PD-01: Trading plan, pre-trade check and diary in the app (v0.2.0)

| Field | Value |
|---|---|
| Task ID | T-PD-01 |
| Owner | EL |
| Objective | Founder decision 2026-12-15: the app becomes a discipline system. The trader writes their setup once, the app holds them to it before each paper trade, and a diary judges each trade by whether it followed the plan, separately from profit or loss |
| Dependencies | `agent/mobile` at `ff93fcb` (T-DT-07, green simple). Screen layouts and copy: `docs/design/PLAN_DIARY.md` from T-PD-02 (arrives within the hour; start on the data model and logic first). Founder's product brief: `docs/product/DISCIPLINE_BRIEF.md` |
| Acceptance criteria | **P1 Plan.** 1. A "My plan" screen where the user sets and saves: trading capital (USD); monthly target (%, with the USD figure computed); margin mode (spot, isolated, cross); available to trade and kept in reserve (USD); target leverage; margin per trade (USD) with position size computed; stop loss and take profit (% from entry), with reward-to-risk computed; maximum trades per day; maximum loss per trade (USD, with % of capital computed); trading windows per asset (SOL, BTC, ETH) with market (spot or perp) and hours; and an ordered list of the user's own written rules. 2. Arithmetic checks only, shown as facts, never as advice: for example "Your stop and size risk $X per trade, above your $Y limit". 3. Stored on the device. Each save keeps the previous version with its date. Nothing is sent to the server. **P2 Pre-trade check.** 4. Before a paper order is placed, a check computed from the plan: size within the plan; risk within the maximum loss; trades today below the maximum; inside a trading window; the user ticks which written rules the trade follows and writes one line of reasoning. 5. The daily trade limit and the maximum loss per trade are hard limits: the order cannot be placed past them. Other failed checks need an explicit "This breaks my plan" confirmation and mark the trade. 6. With no plan saved, paper trading works as today and offers the plan once. **P3 Diary.** 7. Every diary entry carries the journey number (see the kill switch in `DISCIPLINE_BRIEF.md`); the summary and score cover the current journey, and earlier journeys stay readable. Every paper trade has a diary entry: time, signal, plan version, check results, the reasoning line, and later the result. 8. Each closed trade is labelled twice and separately: process ("Followed the plan" or "Broke the plan", computed from the checks, never from the result) and result (profit or loss after costs). A four-cell summary counts the combinations. A process score is the share of trades that followed the plan. 9. After every 20 closed trades, a summary of which checks were broken most often and how many times. Computed, no model call. **Always.** 10. No change to signals, grades, notices, the engine or any figure. The required notice stays on every signal. Swap stays off. No promise of profit anywhere: the diary judges discipline, not returns. 11. Leverage, margin mode and trading windows describe the user's own trading; the paper engine stays unleveraged, and the screen says so in one line. 12. A feature flag `EXPO_PUBLIC_DIARY_PAYWALL`: off means the plan and diary are open; on means they need an active entitlement from the backend (T-PD-03). Payment screens are a later packet. 13. Logic has tests written first. In `mobile/`: `CI=1 npx tsc --noEmit` exits 0, `npx vitest run` passes with nothing deleted or skipped, `npx expo lint` exits 0. 14. Emulator screenshots of every new screen and state in `docs/design/evidence/app-diary/`, each looked at. Version 0.2.0. |
| Status | IN PROGRESS |
| Relevant files | `mobile/`, `qa/maestro/`, `docs/design/evidence/app-diary/`, `docs/handoffs/T-PD-01.md` |
| Evidence of completion | Handoff with commands, exit codes, test counts, screenshots, commit hashes |
| Independent reviewer | UXR and QAS |
| Review outcome | pending |

## Steps

1. Work in `.worktrees/mobile` on `agent/mobile`. Use the green simple primitives you built in T-DT-07.
2. Order: data model and pure logic with tests (plan, checks, diary labels), then P1, P2, P3. Commit after each. If time runs out, P1 and P2 ship without P3.
3. Emulator only. Never the physical phone.
4. The freeze is 2026-12-15 11:59 UTC. Hand off P1 and P2 by 08:00 UTC at the latest, even if P3 is unfinished, so the reviews can start.

## Out of scope

- A 15-minute timeframe, a model-written coach, importing trades from an exchange, leverage in the paper engine, payments. Each is listed in the brief as later work.
- `backend/`, `web/`.
