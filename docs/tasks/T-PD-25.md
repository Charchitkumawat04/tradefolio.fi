# T-PD-25 · One design language on every screen, glass, roadmap, onboarding hand-off

Owner: DL (`agent/design`). App only. Founder request 2026-12-15. Start: merge `agent/mobile` (`5457558`), then `main`.

Do not edit these files; other workers own them: the Paper portfolio screen, `paper/new-trade-screen.tsx`, `discipline/order-check.tsx`, anything under `features/learn/detect.ts`, the new `features/notifications` and `features/coach` folders. You own the shared primitives they will use, so land primitives first and commit early.

## 1. Primitives (commit first, within 15 minutes, message "T-PD-25 primitives")
1. `Card` (white, radius 24, soft shadow, no border), `StatCard` (small label, large value, small muted line), `SectionHeader` (heading + one-line description), `PageHeader` (large title left; right slot for circle buttons), `CircleButton` (green circle, 44 dp visible, 48 dp target), `GlassSurface`.
2. `GlassSurface`: translucent blur for the nav pill, sticky headers and bottom sheets. Use `expo-blur` only if it is already installed; otherwise a translucent white fill with a hairline highlight. Text on glass keeps 4.5:1 contrast. With "reduce transparency" on, use the solid fill.
3. Motion: press scale 0.98 on cards and buttons, 220 ms ease-out screen transitions. Reduce-motion turns both off.

## 2. Apply to every screen
Play (Learn list and lesson pages become cards), Trading diary and all its sub-pages, Profile and all its sub-pages (grouped cards, account card at the top), wallet actions, plan access, kill switch, methodology, licences. Keep every fact, notice, number and action. Add no claims.

## 3. Roadmap screen
Three sections as cards: "In the app now", "Next", "Later". Write only what is true. "In the app now": signals on hourly candles, paper trading, plan and pre-trade check, trading diary, Learn, kill switch. "Next" and "Later": take items from the existing roadmap screen; add "15-minute candles" and "Trade import" under Later only if they are already listed there. No dates, no promises.

## 4. Onboarding
Restyle `/welcome` to the same language (cards, glass footer). Folio and all copy unchanged. Last screen primary button: "Start with Learn" → Play, Learn view. Secondary: "Look around" → Discover.

## Done when
tsc, lint, vitest pass. Commit on `agent/design`. Handoff `docs/handoffs/T-PD-25.md`.
