# Handoff: T-PD-01 (My plan, pre-trade check, diary)

EL, `.worktrees/mobile` on `agent/mobile`, 15 Dec 2026. P1, P2 and P3 are all done and committed, ahead of the 08:00 UTC
handoff (finished about 02:00 UTC). Spec followed: `DISCIPLINE_BRIEF.md`, the packet, and the Design Lead's
`PLAN_DIARY.md` on `agent/design` (read up to `ce60bba`, including (j) journeys).

## Commits (agent/mobile)

| Commit | What |
|---|---|
| `ec4f675` | Model and pure logic with tests first: plan, pre-trade check, diary labels |
| `246971f` | Journey number on every entry; score, grid and summaries per current journey (founder's kill switch addition) |
| `e4d9d42` | **P1**: My plan, Diary tab, plan on the phone with versions, Clear data clears plan and diary, paywall seam |
| `b69b5f7` | **P2**: the check in the paper order card; diary entry written at the tap |
| `4fa42ea` | **P3**: diary entry and 20-trade summary screens; evidence INDEX |
| `0be412d` | Order card edit made smaller (24+/14−) so the T-PD-04 merge stays clean |

## Commands and results (run in `mobile/`, after the last commit)

| Command | Exit | Result |
|---|---|---|
| `CI=1 npx tsc --noEmit` | 0 | no errors |
| `npx expo lint` | 0 | no warnings, no errors |
| `npx vitest run` | 0 | 55 files, **899 passed**, none skipped or deleted (887 before this task's screens; 83 tests in `features/discipline`) |
| `git grep --cached -nE "CG-[A-Za-z0-9]{16,}"` | 1 | no key, before every commit |
| serial check (every non-emulator `adb devices` serial, `git grep --cached -qF`) | none found | before every commit |

Version stays 0.2.0 (Profile footer shows "tradefolio.fi v0.2.0", picture 21).

## Screenshots

`docs/design/evidence/app-diary/`, 26 pictures plus `INDEX.md`, each looked at. **Read the two limits at the top of the
INDEX**: no signal was current and the emulator is not signed in, so the check is shown on a development-only preview
(same hook and components as the card, `DevOnly`, redirects away in release); pictures named `sample-data` show 21
made-up sample trades from a development-only button, deleted afterwards. Nothing was signed, no wallet connected, the
physical phone was not used.

## Acceptance criteria

| # | Status | Where |
|---|---|---|
| 1 My plan with all fields | Done | `plan-screen.tsx`, `form.ts`; pictures 02 to 05b, 12 |
| 2 Arithmetic as facts | Done | `planFacts`, `planFigures` (tested); picture 04 |
| 3 Device only, versions with dates | Done | MMKV `tradefolio-discipline`, `plan-versions-v1`; each save appends `{version, savedAt, plan}`; no network call in `features/discipline` |
| 4 Check rows, rules, one line of reasoning | Done | `order-check.tsx`, `check.ts`; pictures 07 to 13 |
| 5 Hard limits vs "This breaks my plan" | Done | loss at the stop and trades today disable the button (no override); size, hours and unticked rules need the alert and mark the entry; recomputed each minute and again at the tap with a fresh portfolio read |
| 6 No plan: works as today, offered once | Done | pictures 23, 24 |
| 7 Journey number; current journey only | Done | `useJourney()` seam (default 1); `forJourney`; "Journey n" in the Diary AppBar, the entry line, the summary title; earlier journeys' entries stay stored |
| 8 Process and result separate; four cells; score | Done | pictures 14 to 20 |
| 9 20-trade summary, no model call | Done | `breakSummaries` (pure, tested); picture 18 |
| 10 No change to signals, grades, notices, engine, figures; swap off; no profit promise | Held | only the three word changes of (c).1 in the card ("this signal"); full notice on the entry screen |
| 11 Paper engine unleveraged, one line | Held | "Paper trades stay 1×, long only…" on My plan (picture 03) |
| 12 `EXPO_PUBLIC_DIARY_PAYWALL` | Done | `paywallOn` + `diaryAccess` (tested); off = open (all pictures), on = picture 25 |
| 13 Tests first, all green | Done | above |
| 14 Screenshots, version 0.2.0 | Done, with the limits above | INDEX |

## Seams for T-PD-04 (`mobile/src/features/discipline/seams.ts`, replace only the bodies)

- `useEntitlement(): Entitlement | 'error' | undefined`, now `{ active: false, until: null }`. Read only by `use-access.ts`.
- `useCommittedCapitalUsd(): number | null`, now `null`. Exposed, not yet read by any screen (My plan's "Trading capital" stays the user's own number).
- `useJourney(): number`, now `1`. Read when an entry is written and when the diary is filtered.

I did not touch `features/capital`, `features/subscription`, `backend/`, `web/`, `contracts/` or `qa/`.
Shared files changed: `(tabs)/_layout.tsx` (+1 tab), `paper/paper-order-card.tsx` (24+/14−), `profile/profile-screen.tsx`
(one sentence, one call), `ui/icons.generated.ts` (+5 icons), new `ui/field.tsx`.

## Deviations and decisions for A0 or the Design Lead

1. **Four tabs.** The old comment cited V4 §9 decision 7 ("exactly three tabs"); PLAN_DIARY (a) adds Diary as the fourth. I followed PLAN_DIARY and updated the comment. A0 may want the ledger to record that change.
2. **[L] items not built**: the plan versions screen (the "Checked against version N" line is plain text), earlier summaries list, "Limits that held", the Play order-row link to its diary entry, "In your diary for journey n as…", and (j).5 earlier journeys screen (no journey can end until T-PD-04's kill switch exists; the data is kept per journey so it can be added).
3. The one-time offer sits at the top inside the order card rather than above it (keeps the shared-file diff small).
4. The hard-limit message uses the existing error `Banner` primitive.
5. "Today" means the phone's local midnight to midnight, as PLAN_DIARY says; the trade count takes the larger of the server's orders and this phone's own sends since midnight, so a slow portfolio read cannot reopen the limit.
6. An unconfirmed send is linked to its order by idempotency key after "Check order", or by coin, size and a five-minute window when the portfolio shows it (tested); a refused or unsent order is removed from the diary and does not count.
7. The paywall shows the "payment not open yet" placeholder from (e); payment and its price display are T-PD-04's.
8. Development-only additions (no release effect): `diary/check-preview` route (`DevOnly`), a long press on "Today" or "Write your plan first" to reach it, and `sample-diary.ts`.

## Not verified on a device

A real paper order through the check (no current signal; the emulator has no session and I sign nothing), the
"Waiting for the order's answer" state, and an entry's "The trade" rows from a real closed order. Their logic is unit
tested (`check.test.ts`, `diary.test.ts`). A signed-in tester with a current signal should place one paper order from
the card and open its entry.

## Running

Metro: `cd mobile && CI=1 EXPO_PUBLIC_API_URL=https://tradefolio-api.tradefolio-backend.workers.dev npx expo start --dev-client --port 8081`
(add `EXPO_PUBLIC_DIARY_PAYWALL=1` for the locked state). `CI=1` disables the watcher: restart Metro after each change.
