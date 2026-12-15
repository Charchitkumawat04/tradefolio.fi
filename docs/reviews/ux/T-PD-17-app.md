**87/100 (+1 vs T-PD-08) · HOLD · P0: 0 · P1: 1 · P2: 15 · P3: 6.** A cancelled restart can leave an old “None, to anyone” disclosure on a new 5 USDC quote. The repeat-payment invitation after refusal is fixed.

# T-PD-17 — Android UX re-review

UXR · 2026-12-15 UTC · `agent/mobile@a818a1d`. Scope: T-PD-08 app findings, T-PD-17 restart, New paper trade and Plan saved. Counts are open items only, including carried findings; the remaining P1 is counted once. Release requires ≥90 and no P0/P1.

**Evidence:** `git show` at the pin and diff from `35a22b7`. No new screenshots in that diff. Rechecked V12/14/16/40 and N07/10/13/14 (filename prefixes in `docs/design/evidence/app-v020/` and `app-navbar/`). They show earlier signed-out emulator builds, not the new screens. Payment, New paper trade, saved footer and navigation behavior are **code-only**, not live validation. Two read-only Node probes transpiled pinned TypeScript in memory, using synthetic state, mock cancellation/storage and no network (both exit 0). No device, wallet, signing, orders, TalkBack or full test suite. Paths below start in `mobile/src/`; C = `features/capital/`, D = `features/discipline/`, P = `features/paper/`.

## P1 retest

**P1.1 PARTLY — correct while awaiting approval, stale on the next review.** `fbd4c99` fixes the original wallet prompt: paid names 5 USDC, recipient and SOL; unknown is neutral. A cold resume prefers the saved terms. `C/commit-copy.ts:73–121`, `C/use-capital.ts:235–246`, `C/pending-tx.ts:84–96`.

- **Reproduced in the flow and copy functions:** decline a verified fee-free restart, stay on the screen, edit capital and supply a new paid quote. `feeTerms` still returns free and `moneySentText` returns “None, to anyone”. Reversing the quotes still displays 5 USDC. This requires changed terms, not an ordinary unchanged retry. No charge was attempted.
- `C/wallet-flow.ts:201–203,370–378` merges the decline into state without dropping `reviewed`. `C/commit-screen.tsx:42–79,90–123,169–183` prefers that old record for the disclosure and CTA, but uses the **new** note for balances, memo and submission. The next wallet prompt corrects the amount too late for the app's consent decision.
- **Fix:** keep pending receipts authoritative. Use `reviewed` only for the matching in-flight approval; clear it on terminal unsent outcomes. On an editable form derive the CTA, payee, amounts and submit payload from one current quote keyed to wallet, journey, amount and nonce. Disable while changing terms; say “Checking restart fee…” instead of “Commit $0.00”. Remove “Nothing else” alongside SOL/deposit charges. Retest free → paid, paid → free and changed recipient after cancel/timeout, plus cold resume.

**P1.2 FIXED — paid or unknown refusal no longer offers a new payment.** `809822f` shows “Restart not recorded. Do not pay again.”, the signature and **Check again** only. Only a verified free refusal offers Start again. In both paid and legacy-unknown mock cases, resume → recheck refused → dismiss attempt → start attempt retained the receipt, rechecked the same signature once, cleared nothing and prepared zero new transactions. `C/commit-copy.ts:165–194`, `C/commit-screen.tsx:208–218`, `C/use-capital.ts:219–228`, `C/wallet-flow.ts:207–223,321–359,442–482`. This verifies the UX path, not settlement in production.

## Prior P2s

| ID | Verdict and evidence | Exact fix |
|---|---|---|
| P2.1 | **Not fixed.** V12/14: green “trade 1 of 3” plus “Could not check today's trades”. `D/check.ts:157–164`, `D/order-check.tsx:524–550`, `D/diary-screen.tsx:132–154`. Send stays blocked. | Use a neutral “Today · Not checked” row and spoken state until trusted. Keep Retry and the known hard-loss correction together. State that another phone keeps its own count. |
| P2.2 | **Not fixed.** `D/diary-screen.tsx:76–95,110–128,171,231`: no-plan return omits Earlier journeys; request failure becomes an empty list. | Render read-only history independently of a local plan. Distinguish loading, retry and empty. |
| P2.3 | **Not fixed.** `C/kill-switch-screen.tsx:33–35,137–166`, `C/commit-copy.ts:55–58`: checkbox promises 5 USDC before verified terms; “End journey” only opens the next step. | Say “Choose new capital”. Show price in Profile and obtain consent alongside verified fee, shortened recipient and SOL on review. Reset consent on terms/account change. |
| P2.4 | **Not fixed.** `C/commit-screen.tsx:61–73,160–166`: failed balance read without data disables Pay without a message. | Show checking, error and Retry beside the action. Handle `balances.isError` separately from insufficient funds. |
| P2.5 | **Partly.** Unreadable records no longer invite Start again, but Check again can return the same unreadable state forever. “Written” still precedes send; unconfirmed still says it is on Solana. `C/commit-copy.ts:138–153,211–222`, `C/wallet-flow.ts:425–436,442–456`. | Say “Sending…” then “Not confirmed. Do not submit again.” Only claim inclusion with evidence. Offer wallet-activity guidance and a reachable support path without discarding the receipt. |
| P2.6 | **Not fixed, code risk.** The shared index anchor remains; cross-tab pushes still omit `withAnchor`, now also `D/diary-screen.tsx:170` and `P/paper-order-card.tsx:70`. Prior router analysis still applies. | Build root → child on cold cross-tab entry, e.g. `{ withAnchor: true }`. Test arrow, hardware Back and tab reselect from both entry points, cold and warm. |
| P2.7 | **Not fixed, fit risk.** `ui/primitives.tsx:334–347`, `C/commit-copy.ts:48`: prior 360 dp measurement still applies (~317 dp text at 1.3× vs 264 available, 234 busy). | Center and wrap shrinking text, remeasure footer, test two-digit journey with spinner and keyboard. No new clipping claim. |
| P2.8 | **Not fixed.** V40: “Discove” / “r” at 360 dp, 1.3×. `features/discover/discover-screen.tsx:59` unchanged. | Move the UTC freshness line below the heading when the pair does not fit. |

## Plan saved and New paper trade

**What works in code.** `d4102af` replaces the disappearing message with a persistent version, live region, applicable limits and two next actions (`D/plan-screen.tsx:231–260`). Diary, portfolio and ended signals now reach `/play/new-trade` without needing a current signal. `2083f39` follows late plan defaults for untouched market and exits. Missing stop no longer passes at $0. The form identifies virtual 1× long, offers 1–720 hours (24 default), previews levels from the hourly close, explains fills and costs, and puts the own-idea notice immediately above the action. It uses the shared check, idempotency key and `setup_id: null`. Success requests the portfolio; Diary shows “Own idea” without a signal link or grade. `P/new-trade-screen.tsx:37–120,180–223`, `P/own-idea.ts:18–39,69–82`, `P/order-flow.ts:295–326`, `D/entry-screen.tsx:203–225`. A visible pending row after navigation is not established by code alone.

### Additional P2s

| ID | Finding | Exact fix |
|---|---|---|
| P2.9 | **Invalid edit can still say Plan saved.** Probe: leave optional stop blank in a saved plan, type `1,50`. Field error exists, but `dirty=false`, footer=`next`. JSON equality collapses invalid `NaN` to saved `null`; leave protection also uses `dirty`. `D/form.ts:59–62,88–99`, `D/plan-screen.tsx:125–132,164,265`. | Treat invalid changed text as dirty. Require no blockers for the saved footer. Show the field link and guard leaving until fixed or reverted. Test every blank optional number. |
| P2.10 | **Saved limits can disagree with enforcement.** Probe: raise 3 to 5 at 10:00 UTC, move from UTC to UTC+2 by 23:00 UTC. The editor calculates 5 with nothing pending; the check still enforces 3. `D/plan-screen.tsx:133–136`, `D/use-discipline.ts:59–67`, `D/daily-count.ts:23–30`. | Use the same stored day start for both editor calculations and the check. Show the actual local reset time when it is not midnight. |
| P2.11 | **One market inherits another's ticks and reason.** BTC and ETH produced identical form keys. `D/subject.ts:33–35`, `D/order-check.tsx:126–141`, `D/send-guard.ts:68–69`. | Keep `own-idea` for diary classification, but include market in the draft and notice keys. Reset or require reconfirmation on market change. |
| P2.12 | **Wrong override reason.** Probe: excluded ETH correctly says “My markets” but confirmation says “outside my hours”; summary counts My hours. `D/check.ts:95–101,165–175`, `D/diary.ts:190–194`. | Give market exclusion a distinct reason used by the row, confirmation, diary and summary. Retain hours only for an allowed market outside its window. |
| P2.13 | **Invalid trade can look ready.** With a valid stop and empty target, a passing check can say “Follows my plan”. Tapping Place just returns after setting an error above the fold. Invalid stop can instead disable the action before `touched` is set. `P/new-trade-screen.tsx:104–120,150–177,213–223`. | Mark required fields, validate on blur, surface the first blocker beside Place and focus/scroll to it. Distinguish missing from malformed stop; do not announce “Past a hard limit” for missing input. |
| P2.14 | **Changed close refusal doesn't refresh the preview.** The fresh read rejects changed levels, but the mutation invalidates only paper data. Candle polling is five minutes; empty success can say “Loading…” indefinitely. `P/order-flow.ts:303–314`, `P/use-paper.ts:179–184`, `features/data/hooks.ts:95–102`, `P/new-trade-screen.tsx:187–194`. | Refetch that market's candles immediately on mismatch. Show revised levels for review, never auto-resubmit. Provide Retry for empty or failed data. |
| P2.15 | **Size can miss late plan loading.** Unlike market and exits, `useOrderSize` caches by access boolean. If access stays open, initial $500 can survive a loaded $100 plan. `D/order-check.tsx:56–61`, `D/access-view.ts:9–12`, `P/new-trade-screen.tsx:68–82`. | Derive untouched size from the current plan until manually picked. Scope the pick to wallet, journey and plan version. Show when no chip fits. |

## P3 polish

| ID | Evidence and fix |
|---|---|
| P3.1 | V16, `D/diary-screen.tsx:198–222`: replace duplicate open-summary controls with one highlighted range row. |
| P3.2 | N14, `ui/primitives.tsx:696–748`: mask the gesture inset below pinned controls. The old Save shot shows text under the handle, not the new saved footer. |
| P3.3 | `C/ui.tsx:88–104`: name the input “Paper capital, virtual US dollars”; give the input itself ≥48 dp height. |
| P3.4 | `D/check.ts:155,201`: when cents would print `$1.50 > $1.50`, show enough precision to distinguish the values. |
| P3.5 | `D/plan.ts:476–483`, `D/diary-screen.tsx:163–170`: saved primary still sends users to potentially empty Discover. Offer **New paper trade** directly, keep Diary reachable and shorten the empty-state instructions to “Use your own idea or a current signal.” |
| P3.6 | `P/unavailable-panel.ts:17–23`, `P/paper-order-card.tsx:58–73`: `offerCurrent: false` hides the requested companion link. Offer **Browse signals** without promising a current one exists. |

## Release checklist

| Criterion | Score | Evidence |
|---|---:|---|
| Visual hierarchy | 11/12 | V14 distinguishes warning from hard stop; daily tick still contradicts warning. |
| Spacing and layout | 9/10 | N10 clears the last row; N14 leaks under the handle. |
| Typography | 7/8 | N13 grid wraps cleanly; V40 splits the title. |
| Icon consistency | 8/8 | N07/10/13 show distinct filled selection and consistent outline icons. |
| Information density | 8/10 | V16 duplicates the summary; `P/own-idea.ts:18–25` repeats virtual trading and direction already in the form. |
| Navigation and usability | 10/12 | Three own-idea entrances, but cold Back and history remain open (P2.2/6). |
| Onboarding | 11/12 | Persistent version and onward actions; no direct own-idea path from Save. |
| Brand distinctiveness | 10/10 | N07/10/13 retain the mint wash, glass dock and green selected glyphs. |
| Accessibility | 6/8 | Polite saved feedback and labeled controls. `P/new-trade-screen.tsx:151,160` says “entry” rather than hourly close; change both spoken labels to the actual reference. P2.7 remains. |
| Interaction feedback | 4/5 | Receipt survives refusal, saved state persists; weak field and stale-price recovery. |
| Copywriting | 3/5 | Own idea is clearly distinguished; stale fee and incorrect override reason remain. |
| **Total** | **87/100** | **HOLD. Recheck P1.1 before approval.** |
