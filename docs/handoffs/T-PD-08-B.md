# T-PD-08 Group B: handoff (EL)

Branch `agent/mobile`. Packet `main:docs/tasks/T-PD-08.md`, rows B1 to B11; plus the EL section of `main:docs/tasks/T-PD-10.md`.
Paths are relative to `mobile/src/` unless they start with `mobile/` or `docs/`. Nothing pushed, nothing deployed.

**Status:** B1 to B11 and the T-PD-10 EL items are committed. **Waiting on A0's word:** the final merge of
`agent/pay-mobile`, the three checks after it, and the screenshots into `docs/design/evidence/app-v020/` with
`INDEX.md`. Those sections below are marked *pending*.

## Rows

| Row | Commit | Where (file:line) | Tests |
|---|---|---|---|
| B1 typed numbers unambiguous; empty ≠ invalid; normalised amount; bounds; exact micro-USD compare | `b6432a6` | `features/discipline/form.ts:43` `readNumber`, `:66` `normalisedUsd`; `ui/field.tsx:27` `reads` ("Saves as $1,000.50"); `features/discipline/plan.ts:87` `toMicro`, `:269` exact 5% check; `planProblems` bounds ($10,000,000.00 a trade, $1,000,000,000.00 capital); `check.ts` `preTradeCheck` compares in micro-USD | `numbers.test.ts` "B1: a typed or pasted number means one thing or is refused" (8 tests, incl. "a decimal comma is refused, not read as 150", "a $1.495 limit does not pass a $1.50 loss at the stop (exact micro-USD, before display rounding)"). Written red first. |
| B2 integer rounding | `b6432a6` | `features/discipline/plan.ts:92` `mulDivRound` (BigInt, half away from zero); `diary.ts` `resultText`, `scoreView` | `numbers.test.ts` "B2: money and ratios in integers, rounded once at display" (5 tests). Red first. Full vitest then: 64 files, 1037 passed. |
| B3 "Loss limit at the stop, before fees"; each differing exit by itself | `09bad01` | `features/discipline/check.ts:77` row name; `:210` `exitDifferences`; plan field label in `plan-screen.tsx`; `order-check.tsx:232` | `check.test.ts:181` "B3: each signal exit that differs from the plan is shown by itself (T-PD-08)" (3) |
| B4 following the plan is never "a good trade"; process and result separate; grade saved with the entry | `c605691` | `features/discipline/diary.ts:261` `entryNote` (only for a broken plan); `diary.ts:375` grade stored; `entry-screen.tsx` Process and Result rows, no verdict panel | `diary.test.ts:258` "B4: following the plan is never called a good trade; process and result stay separate (T-PD-08)" (3) |
| B5 save names the first blocker and goes to it; optional fields; "Why this trade? (required)"; "Add a reason to continue"; rules by number | `8aacae8` | `plan-screen.tsx:123` `blocker`, `:254` "To save: {field}. {error}" (tap scrolls to it); `order-check.tsx:294`; `check.ts:88` `breakListOf` | `check.test.ts:76` "breaks: names size, my hours and each unticked rule by number, in that order"; "the diary names a missed rule by number" |
| B6 48×48 targets; coin row is one switch; names with context; override not disabled-looking | `1323b75` | `ui/primitives.tsx` Segmented: each option ≥ `MIN_TOUCH`, named "{option}, {group}"; `plan-screen.tsx:511` coin row `accessibilityRole="switch"`; hour picker has a labelled close button; `order-check.tsx:315` "Review plan break", outlined (`choice`) | covered by screenshots (*pending*); no unit test |
| B7 360 dp: rule actions below the text; pairs stack; nothing clipped | `1323b75` | `plan-screen.tsx:458` `usePairBasis` (150 dp exit pair, 130 dp hours, × font scale); rule Field `grow` with actions below | evidence: 360 dp at font scale 1.0 and 1.3, keyboard open on rules and exits (*pending*) |
| B8 Earlier journeys, read-only; summaries per wallet, journey and block; seen only when opened | `5346d92` | `diary.ts:219` `unopenedBlocks`, `:234` `earlierJourneys`; `diary-screen.tsx:89` row; `journeys-screen.tsx` (list and one journey's entries and summaries); `summary-seen.ts` (own MMKV, keyed by wallet, journey, block); `summary-screen.tsx:44` marks only the block shown | `diary.test.ts:213` "B8: summaries per journey and block; earlier journeys stay readable (T-PD-08)" (3, incl. "with 40 closes before the first open, both blocks can be opened and neither is marked seen by the other"). Red first. |
| B9 Delete local data | `4da0859` | `features/profile/profile-screen.tsx:50` alert leads with "Deletes this phone's plan and diary permanently."; button and row "Delete local data", row names plan and diary | copy only; screenshot *pending* |
| B10 UXR "Sentence cuts" table | `22e94d6` | `plan-screen.tsx` (labels, `:65` paper rule once under the mode), `plan.ts:437` saved banner, `check.ts:185` hard banner, `order-check.tsx` (offer, "Tick rules followed"), `features/paper/paper-order-card.tsx:129` "How fills work", `diary-screen.tsx`, `summary-screen.tsx`, `entry-screen.tsx:139`, `paywall.tsx` | `plan.test.ts` "savedBanner (T-PD-08 B10: shorter; the pending-limit timing kept)"; `check.test.ts` hard-banner cases; `diary.test.ts` "summaryProgress" |
| B11 rule misses by stable rule id; "Profit" / "Loss or flat" under "After costs"; checks counted more than once per trade | `40c8abb` | `diary.ts:193` key `rule:{id}`; `diary-screen.tsx:262` grid; `summary-screen.tsx:84` heading (spoken "Checks broken. A trade can break more than one.") | `diary.test.ts:188` "B11: rule misses are totalled by stable rule id (T-PD-08)" (2). Red first. |

## T-PD-10, EL section

| Requirement | Commit | Where | Tests |
|---|---|---|---|
| `check:release-env` fails unless `EXPO_PUBLIC_DIARY_PAYWALL` is set explicitly | `b8a6be5`, fixed in `4f381b7` | `mobile/scripts/check-release-env.js:80`: must be 0, 1, true or false, from the shell or the .env files Expo reads | `data/release-env.test.ts` "check:release-env: the diary paywall flag is set on purpose (T-PD-10, EL)" (2). Red first. |
| A release build with it off shows no route to the pay screen | `4f381b7` | `profile-screen.tsx:240` "Plan and diary" row only with the flag on; `app/(tabs)/play/pay.tsx:10` redirects to Play when off, so a link cannot open it. `DiaryLocked` (with `PaywallOffer` and "See the payment") already renders only when access is not open. | `discipline/pay-gate.test.ts` (4): access is always open with the flag off; the only files that push the pay route are `check-preview.tsx` (development only), `paywall.tsx` and `paywall-offer.tsx`; Profile and the route are gated. Red first for the two gates. |

`b8a6be5` went in with one existing release-env case red and two files unformatted. `4f381b7` fixes both. The case "reads the .env files Expo would read" now puts `EXPO_PUBLIC_DIARY_PAYWALL=0` in the same `.env` fixture, because a missing flag now fails by design. Its assertions are unchanged.

## Edits in EL3's files (kept small)

| File:line | Edit | Row |
|---|---|---|
| `features/discipline/order-check.tsx:43` | `initialChip` reads `planFigures(...).positionMicro` | B1/B2 |
| `features/discipline/order-check.tsx:140` | `buildEntry` gets `grade: signal.evidence_grade ?? null` | B4 |
| `features/discipline/order-check.tsx:232` | exit difference lines from `exitDifferences(p, signal.sl_pct, signal.tp_pct)`; `sl`/`tp` locals removed | B3 |
| `features/discipline/order-check.tsx:62, 294, 315, 330` | button variant `'primary' \| 'choice'`; reason field label and line; "Review plan break"; `Alert.alert(outcome.alertTitle, ...)` | B5, B6 |
| `features/discipline/diary.ts:42, 368, 375` | `DiaryEntry.grade`; `buildEntry` takes and stores `grade` | B4 |
| `features/discipline/store.ts` | **not edited.** The old `summariesSeen` counter (`markSummarySeen`) is no longer read. Per-block seen state lives in the new `summary-seen.ts` so A1's per-wallet store is untouched. EL3 may drop the counter. | B8 |
| `app/(tabs)/play/pay.tsx:10` (T-PD-04 route) | redirect when the paywall flag is off | T-PD-10 |

## Not done, and why

- **Final merge of `agent/pay-mobile`, the checks after it, and the screenshots.** A0 said to wait for their word, because EL3 is still committing T-PD-10 fixes. The screenshots must come after the merge to be current.
- **Mode definitions "moved to help" (B10).** The app has no help surface, so isolated and cross keep one line under the mode, and spot's line is dropped.
- **Day line (B10).** It keeps "at the stop, before fees" rather than the table's bare "3 × $10 = $30 (3% of capital)". Costs are protected, and B3 says the limit is never presented as the most that can be lost.
- **"Reason · required, one line" (table).** I used the packet's B5 wording, "Why this trade? (required)".
- **An outstanding payment with the flag off.** If a payment was made under a build with the flag on, a build with it off cannot show it, because the pay screen is gated as T-PD-10 requires. Raising it for EL3 and A0. No change made.

## Checks (in `mobile/`)

At `4f381b7`, before the merge:

| Check | Result |
|---|---|
| `CI=1 npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0, no warnings |
| `npx vitest run` | exit 0; 65 files, 1053 passed |

After the merge of `agent/pay-mobile`: *pending.*

## Screenshots

*Pending, after the merge.* Plan: every changed diary and plan screen, the wallet screens reachable on the emulator, and the B7 set. The B7 set is 360 dp (`wm density 597` on the 1344 px emulator) at font scale 1.0 and 1.3, with the keyboard open on the rules and exit fields, into `docs/design/evidence/app-v020/` with `INDEX.md`. Emulator only; no wallet connected, nothing signed.
