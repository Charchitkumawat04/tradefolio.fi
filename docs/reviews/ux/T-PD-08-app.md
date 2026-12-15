**86/100 (+8 vs T-PD-01) · HOLD · P0: 0 · P1: 2 · P2: 8 · P3: 4.** A paid restart can say it sends no money at wallet approval. A refused restart can invite another payment after the first transaction reached finality.

# T-PD-08 app re-review — UXR

2026-12-15 UTC · `agent/mobile@35a22b7` · My plan, check, Diary, navigation and capital/restart flows. Both original P1s are closed on inspection. The two P1s below are new. The expanded scope makes the score delta directional. Release needs ≥90 and no P0/P1.

**Evidence boundary:** engineer's Android emulator screenshots and pinned code, **not a live build**. Reviewed all 37 PNGs in `docs/design/evidence/app-v020/` (V, `72246da` plus dev helper) and 14 in `docs/design/evidence/app-navbar/` (N, T-PD-11). Numbers below are filename prefixes in each `INDEX.md`. Signed out, 448/360 dp, selected 360 shots at 1.3× type. The gear is Expo's dev menu. The check is a non-sending preview, the 21 trades fixtures. V38 predates the fee change. N predates the stack and action-pinning corrections; reduced motion was on. No signed-in kill, capital, payment or recovery screen is pictured. No wallet, real order, device, TalkBack or navigation interaction tested. Code paths start at `mobile/src/`; D = `features/discipline/`, C = `features/capital/`.

## Open findings and exact fixes

No P0 identified. Counts cover the following findings only, not the previous IDs in the retest table.

### P1 — payment decisions

1. **The app contradicts the paid transaction (code).** Profile names 5 USDC. On the next screen an empty, edited, fetching or restored amount can make `noteReady` false. That selects “It sends no money to anyone”, “None, to anyone” and sometimes a disabled “End journey … and commit $0.00” (`C/commit-screen.tsx:27–69,79–111`). A valid paid quote correctly shows the recipient, SOL, possible deposit and **Pay 5 USDC and start journey N**. But `C/commit-copy.ts:74–75` again says **“Approve the note in your wallet. It sends no money.”** under that button (`C/commit-screen.tsx:157–171`; `C/wallet-flow.ts:320–324`). The memo fix at `C/memo-tx.ts:125–127` does not fix this UI. **Fix:** distinguish first, awaiting quote, explicitly waived, and paid. Until priced, say “Enter paper capital to check the restart fee” or “Checking restart fee…”; never infer free from missing data. Use the same reviewed terms for the note, button, wallet wait and resume; persist fee and payee with the pending record (`C/use-capital.ts:230–238`). Paid prompt: “Review 5 USDC to tradefolio.fi in your wallet. SOL charges also apply.” Replace “Nothing else” with the actual SOL fee/deposit breakdown. Test blank → valid → edit → approve prompt → resume, fee on and off.
2. **A final but uncredited payment is treated like a fresh start (code).** `C/wallet-flow.ts:209–266` distinguishes conflicting evidence (`held`, correctly check-only) from other permanent refusals after finality. In the latter case `C/commit-copy.ts:119–134` recommends a new note. The only action, **Start again**, dismisses the saved refusal and signature (`C/commit-screen.tsx:196–202`; `C/wallet-flow.ts:423–429`). A new note could charge another 5 USDC. This is a retry risk, not an observed double charge. **Fix:** for a paid or possibly paid restart, say “Restart not recorded. Do not pay again.” Keep the transaction reference, offer **Check again** against that signature and a support route. Do not offer a new paid note or discard the receipt until resolved. Test final + permanent refusal, relaunch and recheck; no second signing prompt.

### P2 — state, navigation and controls

1. **Unknown daily count looks passed.** V12/V14 show a tick and “This is trade 1 of 3” alongside “Could not check today's trades” (V13). V14's known hard loss also loses its recovery banner to the count warning. Sending is blocked, not bypassed. `D/check.ts:144–151`, `D/order-check.tsx:457–475,517–547`, `D/diary-screen.tsx:132–154`. Show “Trades today · Not checked” with a neutral icon and retry, including in the spoken row and Diary. Keep the known loss and corrective size visible independently. At the daily limit field state “Limit applies on this phone. Another phone keeps its own count.” The midnight helper and “Saved on this phone only” do not say that (`D/plan-screen.tsx:338–345,454`).
2. **Earlier journeys disappear without a local plan (code).** `D/diary-screen.tsx:75–96,110–127,170,230` constructs the row but returns before showing it in the no-plan state (V01 is the empty-state layout). A returning wallet on a cleared phone may have server history but no local plan. A failed journey lookup also looks like an empty list. Render the read-only row below the primary action even without a plan; distinguish loading, unavailable with retry, and genuinely empty. Test an ended journey on a fresh phone, including no local entries.
3. **Kill-switch consent precedes complete terms (code).** `C/kill-switch-screen.tsx:25–36,90–166` correctly describes cancellation after verification, retained history and the unchanged daily count. But Profile's row gives no price, the fee line names only the brand, and the checkbox asserts payment even when fees can be switched off (`C/restart-fee.ts:33–42`). The red **End journey N** only navigates. Show the fee by the Profile row and the verified shortened recipient beside 5 USDC before consent, as T-PD-13 requests. If terms are unavailable here, label this step **Choose new capital** and collect fee-specific consent on the priced review. Reset consent on wallet, journey or terms change. Say “No restart fee for journey 1” rather than implying no SOL cost.
4. **Balance failure can silently disable Pay (code).** At `C/commit-screen.tsx:51–63,148–155` no balance data means no blockers object, a disabled button and no error. Even the unreadable banner has no retry. Mirror `features/subscription/pay-screen.tsx:175–177,210–224`: show “Checking balances…”, handle query errors as well as unreadable values, and provide **Try again** to refetch without retyping. Show the blocker by the pinned action.
5. **Pending and unreadable states give the wrong next step (code).** `C/commit-copy.ts:92–106,152–162` says “Written” even before the send returns, or claims the note is on Solana when status is unknown (`C/wallet-flow.ts:234–236,374–385`). An unreadable record gets **Start again** via the refusal UI, but `dismissRefused` cannot clear it; the next start reads it again (`:187–193,295–297,416–429`). Use “Sending…” then “Not confirmed. Do not submit again.” Reserve “Written” for verified finality. Give unreadable records a distinct **Check wallet activity** and reconciliation/support path, not a loop or automatic deletion.
6. **Cold cross-tab Back remains at risk (code, not reproduced).** `ui/stack-header.ts:8–22` supplies an index anchor and native headers. But Discover → Profile methodology, check → Diary plan and Profile → Play commitment use plain pushes (`features/discover/discover-screen.tsx:124`, `D/order-check.tsx:454`, `C/kill-switch-screen.tsx:162`). The installed `mobile/node_modules/expo-router/build/global-state/resolveNavigationDestination.js:152–155,185–245` builds an unmounted destination with only the child unless `withAnchor` is true. Pass `{ withAnchor: true }` on cross-tab child pushes or explicitly construct root → child. Test each with the destination never visited, then warm: arrow and hardware Back pop once to that tab's root; reselect returns to root, respecting unsaved changes.
7. **Long payment labels lack space at large type (measurement, not a clipped screenshot).** `ui/primitives.tsx:334–347,643–655`, `ui/text.tsx:55`, `C/commit-copy.ts:41`. At 360 dp, 20 dp gutters and 28 dp button padding leave 264 dp, or 234 with spinner and gap. HarfBuzz shaping of the bundled Inter SemiBold with tabular figures (`hb-shape --features=tnum --font-size=16000`) puts “Pay 5 USDC and start journey 2” at ~244 dp at 1×, ~317 at 1.3× before Android layout. The row's text has no shrink rule. Allow centered wrapping with `flexShrink: 1`, grow and remeasure the footer, and verify normal/busy states at 360/1.3× with keyboard and a two-digit journey. Never truncate price or journey.
8. **Discover breaks inside its title.** V40 `40-360dp-fs13-discover-title-breaks.png`: “Discove” / “r” next to the hourly close. This is the screen heading, not the glass tab label. Stack freshness below the title when the pair cannot fit (`features/discover/discover-screen.tsx:59`, `ui/primitives.tsx:583–590`). Keep the full UTC time and text scale.

### P3 — polish

1. **Duplicate summary action.** V16–17 show “Open trades 1 to 20” and “Summary, trades 1 to 20 · Not opened” for the same destination (`D/diary-screen.tsx:198–222`). Use one highlighted **Open summary · trades 1–20** row, retaining other ranges and their own seen state.
2. **Content leaks below the fixed footer.** N14 `14-360-fs13-plan-footer-above-bar.png`: “Position size: $1,000.00” peeks out under the glass through the gesture handle. Mask the system inset on pinned screens while retaining glass over the list. N10/N12 show enough end padding; don't add another empty row.
3. **Capital entry loses its unit when spoken (code).** `C/ui.tsx:88–104` puts `$` outside an input named only “Paper capital”. Use “Paper capital, virtual US dollars”, associate its range/error and give the input itself a 48 dp minimum height, not just the 52 dp wrapper.
4. **A correct rejection can print equal amounts (code).** In the existing `$1.495` limit vs `$1.50` loss case (`D/numbers.test.ts:68`, `D/check.ts:142,185`, `features/paper/paper-format.ts:12–21`), cent formatting yields “$1.50 > $1.50”. New three-decimal USD input is refused. For existing or calculated amounts, reveal enough precision to distinguish the pair when cent rounding hides a breach.

## T-PD-01 disposition

IDs follow the original order within each severity. **Fixed (code)** means the change is present, not that the state was exercised. Partial items map to the open findings above and are not counted twice.

| Prior | Verdict | Evidence |
|---|---|---|
| P1.1 numeric input | Fixed | V04–06: grouped amount accepted, `1,50` refused inline, `1.5` previews $1.50. `D/form.ts:37–68`, `D/check.ts:118–126` compare before cent display. Separate display edge P3.4. |
| P1.2 unreadable storage | Fixed (code) | `D/store-gate.tsx:13–54`, `D/store.ts:105–140`, `D/order-check.tsx:203,414–426`: wait or retry, explicit destructive confirmation, no fresh plan overwrite or checked send. |
| P2.1 Save/defaults | Fixed | V02–03, V06–07, V10: blank means all, optional target, hard limits before exits, first error named. `D/plan-screen.tsx:147–154,179–184` scrolls there. |
| P2.2 rule width | Fixed | V30–36: actions below text, paired exits/hours stack when scaled; active rule and exit visible above keyboard. |
| P2.3 targets | Fixed (code) | `ui/primitives.tsx:431–436`, `D/plan-screen.tsx:493,515–519,619–668`: 48 dp options/actions, 56 dp whole-row coin switch, 52 dp time trigger. |
| P2.4 reason | Fixed | V13 names the required reason and says how to continue. The separate trust conflict is P2.1 above. |
| P2.5 stale tick | Fixed (code) | `D/order-check.tsx:123–148`: wallet, signal, journey and plan version scope the answers; changes clear them. |
| P2.6 silent recheck | Fixed (code) | `D/send-guard.ts:113–137`, `D/order-check.tsx:317–329,538–547`: locked check, “Checking…”, changed/blocked reasons and “Nothing was sent”. |
| P2.7 loss wording/exits | Fixed | V06/V14/V37 specify stop before fees. `D/check.ts:212–217` compares stop and target independently. |
| P2.8 earlier journeys | Partly | `D/journeys-screen.tsx:41–96` has read-only capital, final equity, followed count, summaries and entries. No-plan route gap P2.2. |
| P2.9 skipped summaries | Fixed (code) | V16–20 show the first range changing to seen. `D/summary-screen.tsx:37–49`, `D/summary-seen.ts:5–12`, `D/diary.ts:217–222` key by wallet, journey and block; no 40-close capture. |
| P2.10 deletion | Fixed | V24–25 name plan and diary first, warn of permanent loss and say Delete local data. |
| P2.11 density | Partly | V01/V06/V18/V21–22 are shorter. `features/paper/paper-order-card.tsx:112–136` keeps costs visible and folds fill mechanics. Duplicate summary P3.1 remains. |
| P3.1 eligibility | Fixed | V11 says current signal, with Browse signals. |
| P3.2 grid/totals | Fixed | V16/V18–19 label After costs, Profit, Loss or flat and multiple checks per trade. `D/diary.ts:194` groups stable rule IDs. |
| P3.3 names | Fixed (code) | Group + option, coin + market/hours, named close and hour choices (`ui/primitives.tsx:431`, `D/plan-screen.tsx:515–545,626–665`). |
| P3.4 active override | Fixed (code) | `D/order-check.tsx:538–543`, `ui/primitives.tsx:324–334` give Review plan break a strong enabled outline vs faint disabled. V13 shows only disabled; verify side by side. |

## Navigation and pinned actions

**Keep four tabs and the glass treatment.** N01–09/N11 show a stable Discover / Play / Diary / Profile order, filled selected glyph plus pill, and legible labels over chart/list content. N13–14 fit 360 at 1.3×. `ui/tab-bar.tsx:45–76,94–124,149–220` provides selected tab semantics, ≥48 × 52 dp, keyboard hiding, reduced motion and opaque fallback. N02/N07/N14 show child arrows, not proof of cross-tab Back. All four `app/(tabs)/*/_layout.tsx` stacks opt into the shared header settings.

**Pinning is implemented, not visually signed off.** `app/(tabs)/_layout.tsx:48–89` reserves measured bar + lift + inset, zero with keyboard. `ui/primitives.tsx:643–662,696–748` registers an out-of-scroll footer and reserves its height. N14 proves Save clears the bar, not that the later buttons do. First/restart commit (`C/capital-gate.tsx:42–47`, `C/commit-screen.tsx:157`), kill (`C/kill-switch-screen.tsx:156`) and subscription (`features/subscription/pay-screen.tsx:222`) use the slot. Obtain 360 dp 1×/1.3× captures of the last scroll row, fee/deposit, consent, error and busy states with keyboard up/down, plus cold Back recordings. Use mocked wallet states, not a real payment.

## Release checklist score

| Criterion | Points | Evidence |
|---|---:|---|
| Visual hierarchy | 11/12 | V14 triangle vs octagonal X and explicit dollar comparison make the breach clear at a glance; the green count undermines it. |
| Spacing and layout | 9/10 | V30–36, N10/N12/N14: usable keyboard space and list ends; inset leak. |
| Typography | 7/8 | N13 and V37 retain readable labels at scale; V40 splits a word. |
| Icon consistency | 8/8 | N01–05 use one selected/unselected family. V14/V21 pair shapes with words, not colour alone. |
| Information density | 9/10 | V06 shows the daily arithmetic once; V16 duplicates summary entry. |
| Navigation and usability | 10/12 | N07/N14 visible Back and direct Diary; cold stack and history gaps P2.2/6. |
| Onboarding | 10/12 | V01 → V11 gives one clear next step each. Restart terms change between steps. |
| Brand distinctiveness | 10/10 | N01–05/N13: mint wash, dark green filled symbols and restrained glass carry across all four tabs. |
| Accessibility | 6/8 | V35–37 and labeled 48 dp controls improve access. Long paid action fit and unit need work (P2.7, P3.3). |
| Interaction feedback | 3/5 | V03/V05/V10 show recovery and save status. Balance and transaction states can mislead or stall (P2.4–5). |
| Copywriting | 3/5 | V16/V18: (8 + 6) of 20 = 70%, independent of profit; V21 separates a breach from +$9.25. Approval and refusal copy block sign-off. |
| **Total** | **86/100** | **HOLD. Correct both payment paths before requesting release approval.** |
