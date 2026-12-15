# T-PD-08: fixes from the T-PD-01 reviews (plan, pre-trade check, diary)

Issued by A0 on 2026-12-15. Two owners, working at the same time on top of the merged app branch (after T-PD-07 Part 3).

- **EL3** in `.worktrees/paymobile` on `agent/pay-mobile`: first `git merge agent/mobile` (fast-forward), then group A.
- **EL** in `.worktrees/mobile` on `agent/mobile`: group B. EL merges `agent/pay-mobile` again at the end and runs the checks.

## Reviews (read both in full)

- `docs/reviews/qa/T-PD-01.md` on `main`: QAS, **FAIL**, five P1.
- `docs/reviews/ux/T-PD-01.md` on `main`: UXR, **78/100, HOLD**, two P1, eleven P2, four P3, and a table of sentence cuts.

The founder's rule for this feature is that the limits are strict. A limit that can be passed by a stale screen, a failed read, a typed comma or a second wallet is a broken product, so every P1 is fixed before release, test first.

## Group A (EL3): limits cannot be passed, data belongs to one wallet

Files you own for this task: `features/discipline/store.ts`, `use-discipline.ts`, `access.ts`, `seams.ts`, the send path in `order-check.tsx`, and the counting and reconciling parts of `diary.ts`.

| # | From | What must be true afterwards |
|---|---|---|
| A1 | QAS P1.1 | Plan, rules, diary, offer and summary flags are stored per verified wallet. A signed-out reader has a separate guest scope. Wallet B never sees wallet A's data, including the same journey number. Views in memory are cleared when the session changes. An entry opened by id belongs to the current wallet or is not shown. Existing data on a phone migrates to the wallet that is signed in at first start, once. If a device-backed key is available without a new native library, encrypt the store with it; if not, say so in the handoff. |
| A2 | QAS P1.4, UXR P1.2 | A read that fails or does not validate is **unreadable**, never **empty**. Both keys are read and validated before any state is published. Unreadable data is kept as it is and never overwritten; writes are refused until the user recovers or deletes it. The store exposes loading, ready and unreadable as three states. |
| A3 | QAS P1.2, UXR P2.5, P2.6 | From the tap to the end of the send there is one lock: a second tap does nothing. Inside the lock, immediately before the send, the check runs again on fresh values: time now, the current plan version and limits, wallet, journey, access, and the real order inputs. If anything changed, nothing is sent and the screen shows what changed. Ticks and the reason are cleared when the signal, the plan version or the account changes. |
| A4 | QAS P1.3 | Today's count is by wallet and by distinct order id, across journeys, from the union of the server's list and the local record. A filled order cancelled at a journey change still counts. A slot is reserved while a send is in flight. If the count cannot be trusted (refresh failed and nothing reliable is stored), no checked order is sent and the screen says why with a retry. A change of time zone or a daylight-saving change can never lower today's count or loosen a limit early. |
| A5 | QAS P1.4 (access) | Access that is still loading, or failed to load, pauses checked sends with a visible reason and a retry. Only a confirmed "no subscription" takes the unchecked path. |
| A6 | QAS P2 receipt | The exact idempotency key is saved with the diary entry before the POST. After a restart, entries are reconciled by wallet and key or order id. No entry is ever matched to an order by closeness in time or size. |
| A7 | QAS P2 locked | A user without access gets no plan-derived chip, hint or earlier check result. State is cleared when access is lost, and access is checked again on focus and on tap. |

Limit to state in the app and the handoff, not to solve today: the daily limit is enforced on this phone. A second phone with the same wallet has its own count.

## Group B (EL): numbers, labels, layout, wording, history

Files you own for this task: `features/discipline/form.ts`, `plan.ts`, `check.ts`, `plan-screen.tsx`, `diary-screen.tsx`, `entry-screen.tsx`, `summary-screen.tsx`, `paywall.tsx`, the text and summary parts of `diary.ts`, the labels in `order-check.tsx`, `features/paper/paper-order-card.tsx`, `ui/primitives.tsx`, `ui/field.tsx`, the Profile alert.

| # | From | What must be true afterwards |
|---|---|---|
| B1 | QAS P1.5, UXR P1.1 | A typed or pasted number means one thing or is refused. `1,50`, `1..5` and other ambiguous input are errors, shown at the field, and the normalised dollar amount is shown before saving. Empty is different from invalid. Margin, leverage and their product are bounded to finite, sensible values. A limit is compared in exact integer micro-USD before any rounding for display: a $1.495 limit does not pass a $1.50 loss. |
| B2 | QAS P2 rounding | Money and ratios are computed in integers or exact fractions and rounded once, at display. The cases in the QAS report become tests ($100.50 at 1%, ±1,005,000 micro-USD, 2.49 ÷ 2, 29 of 200). |
| B3 | QAS P1.5, UXR P2.7 | The limit is labelled "Loss limit at the stop, before fees" everywhere. It is never presented as the most that can be lost. Each signal exit that differs from the plan is shown by itself. |
| B4 | QAS P2 wording | Following the plan is never called a good trade, in screens or tests. "Followed the plan" and the result are shown separately. The signal's grade is saved with the entry when the trade is placed. |
| B5 | UXR P2.1, P2.4, P3.1 | Save names the first thing that blocks it and takes the user to it. Optional fields say optional. The reason field reads "Why this trade? (required)" and the button area says "Add a reason to continue" until it is filled. An unchecked rule is named by its number. |
| B6 | UXR P2.3, P3.3, P3.4 | Every option and action is itself at least 48 by 48 dp. A whole coin row is one switch. Accessible names carry the coin and the group. The enabled override does not look disabled. |
| B7 | UXR P2.2 | At 360 dp wide: rule actions sit below the rule text, paired fields stack when there is no room, nothing is clipped. Evidence: screenshots at 360 dp at font scale 1.0 and 1.3 with the keyboard open on the rules and exit fields. |
| B8 | UXR P2.8, P2.9, QAS P2 history | "Earlier journeys" is a read-only row in Diary: journey number, capital, final equity, and its own followed-the-plan count, with its entries reachable. Summaries are tracked per wallet, journey and block; a block is marked seen only when it was opened; with 40 closes both blocks can be opened. |
| B9 | UXR P2.10 | Clearing local data leads with "Deletes this phone's plan and diary permanently", then the rest. The button reads "Delete local data". |
| B10 | UXR P2.11 and the cuts table | Apply the table "Sentence cuts for the design lead" as written. A0 approves it: the founder wants the least text that still says what is true. Do not cut: the full signal notice, costs, wallet safety, data loss, pending-limit timing, "Twenty trades are too few to show whether a setup works", and every fact in T-PD-07. |
| B11 | QAS P3, UXR P3.2 | Rule misses are totalled by stable rule id. The grid reads "Profit" and "Loss or flat" under "After costs"; broken checks are labelled as counted more than once per trade. |

Not in this task: the per-row notice on Discover (the short notice is the one ADR 0003 §2a sets), and a server-side daily counter.

## Rules for both

- Test first for every P1: the failing test, then the fix. No test deleted or skipped. Name the test for each row in the handoff.
- Commit per row or small group. Do not push. Do not deploy. Do not touch `main`, the backend or `web/`.
- Edit and Write tools for files. No heredoc file writes, no `sed -i`.
- No secret, no payment-recipient address, no phone serial in any file.
- Keep edits to files the other owns small and say which lines in the handoff, so the merge is clean.
- Checks at the end, in `mobile/`: `CI=1 npx tsc --noEmit`, `npx expo lint`, `npx vitest run`, all exit 0, with counts.
- Handoffs: `docs/handoffs/T-PD-08-A.md` (EL3) and `docs/handoffs/T-PD-08-B.md` (EL): row, commit, file and line, test name; what was not done and why.
