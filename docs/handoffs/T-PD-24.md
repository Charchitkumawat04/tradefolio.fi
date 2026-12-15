# T-PD-24 handoff: the historical challenge removed; Learn added (concepts on real historical charts)

EL, `agent/mobile`. App only; no backend change. Built from `docs/tasks/T-PD-24.md`, with the lesson copy exactly as written there.

**Commits:**
- `6e43c85`: the marking rules, with tests.
- `dbe3c04`: the Learn screens and the challenge removal.
- This handoff is the next commit.

**Checks:**
- `npx tsc --noEmit`: 0.
- Lint: 0.
- Vitest: 90 files, 1423 tests passed.

## Scope

T-PD-23 is changing the tab layout and Discover in parallel on `agent/design`, so I stayed off those.

- **Not touched:** `app/(tabs)/_layout.tsx` and every Discover file.
- **One shared file touched:** the Lightweight Charts wrapper, `features/charts/tv/`. The change is additive: a new optional `learn` payload field. Discover's market screen does not send it, so its chart is unchanged.

## Changed files

**New**
- `mobile/src/features/learn/detect.ts` and `detect.test.ts`: the §3 rules as pure functions, with 24 tests on fixed candle arrays. One case is a flat series with no example.
- `mobile/src/features/learn/lessons.ts`: every Learn string.
- `mobile/src/features/learn/lessons.test.ts`: pins that copy word for word, and enforces rule 1 (claim words) and rule 5 (timeframes, leverage, exchange names) over lessons.ts and the screen files.
- `mobile/src/features/learn/examples.ts` and `examples.test.ts`: picks each lesson's example, the most recent occurrence in the candles, with about 80 candles around it, and builds the chart payload.
- `mobile/src/features/learn/learn-list.tsx`: the Learn section on Play. Each lesson shows its number, title and summary, plus a "Read" tick once opened.
- `mobile/src/features/learn/lesson-screen.tsx`: the lesson.
  - Content in this order: title, paragraphs, market switch (BTC, SOL, ETH; default BTC), chart, market and UTC date range, legend, Mindset, notice.
  - Previous and Next sit above the tab bar.
  - Lesson 6 has the hypothetical example and no chart.
  - Lesson 7 has the checklist: "{n}/8 done", Reset, stored locally.
  - Lesson 8 has the Before/After table.
  - Loading, stale and error states follow the market screen.
- `mobile/src/features/learn/challenge-removed.test.ts`: checks that the files are gone, nothing uses the old hooks or field, no route leads to `/onboarding`, and no visible sentence in the listed files says "challenge".
- `mobile/src/app/(tabs)/play/learn/[id].tsx`: the route.

**Changed**
- `app/(tabs)/play/_layout.tsx`: adds the `learn/[id]` screen, with header "Learn".
  - Previous and Next use `router.replace`, so back always returns to Play.
- `features/play/play-screen.tsx`: the Learn / Paper portfolio switch replaces Challenges / Paper portfolio.
- `features/local/local-store.ts`: adds `learnRead` and `learnChecklist`, and removes `seenChallenges`.
- `features/data/hooks.ts`: removes `useNextChallenge`, `useReveal` and `newAttemptId`.
- `features/charts/tv/tv-chart.tsx` and `chart-html.ts`: the optional `learn` payload.
  - Labels become text markers.
  - Lines and zones are drawn on the existing overlay canvas.
  - Zones are shaded.
- `features/onboarding/gate.ts`: returns `/welcome` or `/discover` only.
- `features/onboarding/gate.test.ts`: the last case now expects `/discover`.
- `app/_layout.tsx`: the `onboarding` screen is removed.
- `features/profile/profile-screen.tsx` and `features/discipline/paywall.tsx`: sentences reworded (listed below). "Delete local data" now goes to `/welcome`.
- `ui/type-voice.test.ts`:
  - Three assertions that read the deleted onboarding screen and `welcome.ts` now check that both files are gone.
  - The font-size check now reads `paradox-screen.tsx`.
  - The "Real history" eyebrow check is inverted: the label must now be absent.

**Deleted**
- `features/play/challenge-card.tsx`.
- `features/onboarding/onboarding-screen.tsx` and `app/onboarding.tsx`. No path reached them except "Delete local data", which now opens `/welcome`.
- `features/onboarding/welcome.ts`. It held the earlier onboarding's challenge intro, status-bar rule, footnote and price time, and was used only by that screen.
- `features/onboarding/welcome.test.ts`. It tested only the deleted screen and `welcome.ts`; `challenge-removed.test.ts` replaces it. This is the one test file removed, and only because its subject was deleted by the packet.

## Every challenge sentence removed or reworded

**Play** (`play-screen.tsx`)
- Segment label "Challenges": now "Learn".
- Removed: "Challenges use completed CoinGecko hourly history. The part after the cut-off is withheld by the server until you answer. No points, streaks or rankings."

**The challenge card** (deleted with `challenge-card.tsx`)
- "Real history", "Up", "Down", "Skip this one", "Start over", "Next challenge", "Retry".
- "You have seen every challenge in the current set." / "Could not load a challenge. You may be offline or the server is not running."
- "No challenge left" / "Challenge unavailable", "Reveal failed".
- "Your read matched what happened", "The market went the other way".

**Earlier onboarding** (deleted)
- "Try a real history challenge".
- "A real history challenge" and "A real moment from SOL's history. The next 24 hours stay hidden until you answer."
- "Go to Discover".

**Profile** (`profile-screen.tsx`)

| Before | After |
|---|---|
| "Also clears preferences, challenges and onboarding…" | "Also clears preferences, lesson progress and onboarding…" |
| "Browse signals and play challenges without signing in." | "Browse signals and lessons without signing in." |
| "Plan, diary, preferences, challenges, onboarding" | "Plan, diary, preferences, lessons, onboarding" |

**Paywall** (`paywall.tsx`)

| Before | After |
|---|---|
| "Free: signals, evidence, history challenges and paper trading." | "Free: signals, evidence, lessons and paper trading." |

**Other screens checked:** methodology, roadmap, About, and the `/welcome` flow (copy.ts and paradox-screen) had no challenge sentence.

## Rule choices worth knowing

**Look-ahead**
- A swing needs the 3 candles after it.
- Sweeps, BOS and CHoCH at candle t only use swings already confirmed before t, so nothing uses later candles.
- The legend says that the last 3 candles on a chart have no swing.

**Each rule as implemented**
- **Sweep:** against the latest confirmed swing high or low.
- **BOS / CHoCH:** only the first close past a given swing is marked, so it is not marked again on every later candle. Mixed structure marks nothing.
- **Level:** swings are grouped when each is within 0.15% of the lowest in the group, and the line is drawn at the group mean.
  - Lesson 2's example is the latest pair of a level's swings that fit on one chart.
  - Support or resistance is decided against the last close on the chart.
- **Order block:** searched back from the BOS candle with no limit, as the packet words it.
- **Zones:** drawn from where they formed to the chart's right edge.
  - Lesson 5 shows the latest OB, with its BOS, and the latest FVG in the same window.
  - If there is no OB, the example is the latest FVG.
- **Lesson 7:** the latest 80 candles with every marking; for gaps and blocks, only the latest one.

**No example**
- The no-example message appears and the latest 80 candles are drawn with no markings.

**Data**
- Charts use `GET /v1/markets/{id}/candles?limit=500`, the same query as the market screen, so the two share the cache.
- That endpoint never includes the forming bar.

**Legend wording**
- The packet does not give it; I wrote one line per marking, stating the §3 rule. The same claim-word tests cover it.

## Verified on the emulator

On the emulator only, not the physical phone, against live BTC data:
- The Play list.
- Lesson 1: HH/LH/HL/LL labels, with "structure at the end is down" matching the labels.
- Lesson 5: OB and FVG shaded zones, and the BOS label.
- Lesson 7: all markings, the checklist and Reset.

To get there I tapped Skip on `/welcome`, so onboarding is now marked done on the emulator.

## Not done or open

- **No evidence screenshots committed**, because the packet does not ask for them. The emulator shots were only for my own check.
- **Crowded charts at the right edge:** when the latest example is in the last few candles (lesson 5 on BTC today), the zones sit at the right edge and are small. A fixed rule could later end the window a few candles after the example, if the founder wants that.
- **Lesson 7 can be busy** on a volatile window, because every swing label is drawn.
- **Font scale 1.3 and 360 dp** were not checked for the lesson screen.
- **Unused code left in place:**
  - The SVG `features/charts/candle-chart.tsx`, now unused; its challenge mode is only in code comments.
  - The challenge endpoints in the API client (`api.nextChallenge`, `api.reveal`).
  - Both are left because the packet says to leave the backend alone and does not name them. They can be deleted in a follow-up.
- **No APK built.**
