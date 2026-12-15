# T-PD-08 Group A: handoff (EL3, branch agent/pay-mobile)

Base: `git merge agent/mobile` fast-forwarded to `2b8a5a0`. One commit per row, test first. Not pushed or deployed. Main, the backend and `web/` are untouched.

## Final checks (in `mobile/`, at `457a553`)

| Check | Result |
|---|---|
| `CI=1 npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0, 0 errors, 0 warnings |
| `npx vitest run` | exit 0, 69 files, 1079 tests passed (2b8a5a0: 62 files) |

Scan of the diff `2b8a5a0..HEAD`: no API key, no secret, no wallet address and no phone serial. The only address-like string is the test fixture `WalletAaaa…1`.

## Rows

| Row | Commit | Where (file:line) | Tests |
|---|---|---|---|
| A1 per-wallet store, guest scope, migration, encryption | `8ec86d1` | `discipline/store-core.ts:186` (`createDisciplineCore`, keys `w:<wallet>:` / `guest:`, one-time migration flag `migrated-from-phone-wide-v1`), `discipline/store.ts` (boot, key, encrypted MMKV, follows `sessionStore`) | `store-core.test.ts` "A1: plan and diary per verified wallet": 7 tests (wallet B never sees A, even for the same journey; guest scope; view replaced on switch; entry by id belongs to the current wallet; cross-wallet write refused; one-time migration; clear all) |
| A2 unreadable, never empty | `b946777` | `store-core.ts:193` `read()` validates every key before publishing; `:308` `deleteUnreadable`; writes throw `StoreRefused`; `discipline/store-gate.tsx` (`UnreadableNotice`, `WhenStoreReady`) | `store-unreadable.test.ts` "A2: a read that fails or does not validate is unreadable, never empty": 13 tests |
| A3 one lock, fresh re-check, changes named | `deb18c5` | `discipline/send-guard.ts` (`createSendLock`, `guardedSend`, `whatChanged`, `formKey`); `order-check.tsx:193` `recheck`, `:239` `write`, `:332` `onPress`; `paper/order-flow.ts:201` `PlaceOptions.expect`, `:247` refusal if the stop or target changed | `send-guard.test.ts`: 10 tests in "A3: one lock…", "A3: inside the lock the check runs again on fresh values" (includes the QAS case of a $20→$1 limit), "A3: ticks and the reason belong to one signal, plan version and account"; `order-flow.test.ts:99` "T-PD-08 A3: the order sent is the one that was checked" |
| A4 trustworthy daily count | `d0bb696` | `discipline/daily-count.ts:24` `dayWindow`, `:70` `countToday`; `store-core.ts:333` `recordOrders`, `:346` `rollDay`; `diary.ts` `filled` and `applyOrder` | `daily-count.test.ts`: 12 tests in "A4: today's count is by wallet and distinct order id…", "A4: the ledger and today's window are kept per wallet across a restart", "A4: a time zone or daylight-saving change never lowers today's count or loosens a limit early" |
| A5 access loading or failed pauses | `16c7b08` | `discipline/access.ts:21` `sendAccess`; `use-access.ts:22` `useSendAccess`; `subscription/use-subscription.ts:123` `useEntitlementAtTap`; `order-check.tsx:392` paused state with reason and "Try again"; the access is read again inside the lock | `access.test.ts` "T-PD-08 A5: how a paper order goes out while access is unknown": 3 tests |
| A6 receipts by key | `076a602` | `order-check.tsx:247` key created and saved in the entry before the POST; `order-flow.ts:275` `opts.key`, `:132` the lookup returns the key it found; `diary.ts:250` `keysToReconcile`, `:300` `syncEntries` (proximity match removed; the key is kept after placement); `store.ts:165` `reconcileReceipt`; `use-paper.ts:132` "Check order" settles by key, `:138` `lookupOrderByKey` (GET); `use-discipline.ts:52` lookup after a restart | `receipt.test.ts`: 3 tests; `order-flow.test.ts:112,117`; `diary.test.ts:259` "T-PD-08 A6: an unconfirmed send is never matched to an order by closeness in time or size" (replaces the old proximity test, which asserted the behaviour now forbidden) |
| A7 nothing plan-derived without access | `457a553` | `discipline/access-view.ts` (`startingChip`, `showPlanOffer`, `keepTapState`); `order-check.tsx:52` `useOrderSize`, `:142` reset on loss of access or a key change, `:156` access re-read on focus, `:359` offer | `access-view.test.ts` "T-PD-08 A7: nothing plan-derived for a user without access": 3 tests |

## Edits to EL's files (Group B owner)

- **`discipline/entry-screen.tsx`**
  - Line 20: the `WhenStoreReady` import.
  - Lines 69–73: the screen is wrapped in `WhenStoreReady` (A2).
  - Lines 79–80: the entry lookup is restricted to the current wallet (A1).
- **`discipline/diary-screen.tsx`**: line 39, the import; lines 61–65, the `WhenStoreReady` wrap (`title="Diary"`).
- **`discipline/plan-screen.tsx`**: line 36, the import; lines 55–59, the wrap.
- **`discipline/summary-screen.tsx`**: line 14, the import; lines 25–29, the wrap.
- **`discipline/plan.ts:337–344`**: `limitsForToday` takes an optional `dayStart`, which defaults to the old behaviour (A4).
- **`discipline/diary.ts`** (counting and reconciling part only):
  - Lines 48–49: the `filled` field.
  - Lines 246–253: `keysToReconcile` replaces `matchSend`.
  - Lines 258–268: `applyOrder` keeps `key` and sets `filled`.
  - Lines 297–309: `syncEntries` matches by key only.
  - Lines 341–351: `buildEntry` accepts `key`.
- **`discipline/order-check.tsx`**: the send path, state, `useOrderSize` (replaces `initialChip`), the paused, unreadable and untrusted banners, and the busy label "Checking…". EL's labels and JSX for rows and ticks are unchanged.
- **`discipline/check-preview.tsx`**: lines 1, 9 and 39 use `useOrderSize`.
- **`paper/paper-order-card.tsx`**: line 6 is the import; line 38 is `useOrderSize()`; line 155 is `plan.onPress((order) => place.mutateAsync(order))`. The `useState` import was removed.
- **`paper/order-flow.ts`, `paper/use-paper.ts`** (not EL's, listed for completeness):
  - `PlaceOptions { expect, key }`;
  - `key` on a `placed` result from a lookup;
  - `lookupOrderByKey`;
  - `useCheckOrder` `onSuccess`.

Notes for EL:
- **The store validators follow the current `TradingPlan` shape** (`validPlan` in `store-core.ts`). If B1 or B2 change the plan shape, change `validPlan` with it. Otherwise saved plans read as unreadable.
- **`savePlan` throws `StoreRefused`** when the store is not ready. `markPlanOffered` and `markSummarySeen` do nothing in that case.

## Decisions and limits

- **Daily limit, one phone only.** It is enforced on this phone only. A second phone with the same wallet keeps its own count (the packet's stated limit).
- **Day window.** A day is never shorter than 24 h.
  - A move east, or a spring-forward DST change at the end of a day, can make that day up to about 47 h. This is strict by design, so the count is never lowered early.
  - A clock set back keeps the current window.
  - After 24 h or more away, the window resyncs to local midnight.
- **Migration.** Phone-wide data moves once, to the first wallet that signs in. If nobody is signed in at first start, the data waits for the first signed-in wallet; the guest never sees it. Diary entries that name another wallet go to that wallet's scope.
- **Encryption.** Done without a new native library:
  - A 32-character key is generated with `crypto.getRandomValues`.
  - It is stored with expo-secure-store (Keystore, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
  - The MMKV store `tradefolio-discipline-v2` uses AES-256 with that key.
  - If the key can't be read, the store shows as unreadable; it is never shown as empty.
- **Receipts after a restart.** A send whose lookup finds nothing (404) stays `sending` or `unknown` and keeps holding today's slot. "No receipt at lookup time" is not proof that nothing was placed. This is strict: the user can still use "Check order".
- **Unchecked sends.** A confirmed "no subscription" or no plan still sends if the diary entry can't be written. A checked send never goes out without its entry.

## Not done

- **No component or device tests.** The React wiring (lock, focus refresh, resets) is covered only through the pure modules, because vitest runs in node, where RN and MMKV can't load. No device run was made; the physical phone was not used.
- **A1 tests failed first as "module not found".** The old store couldn't be loaded in node, so no behavioural failure of the old code was recorded.
