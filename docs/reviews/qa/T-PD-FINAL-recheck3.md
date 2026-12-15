FAIL

QAS · T-PD-37 · `7e445cf` (includes app `72c8f61`) · P1 recheck only

1. **PARTIAL — Paid restart.** `backend/src/paper/capital.ts:161-178,417`: concurrent reservations gave one success and one `409 RESTART_SIGNING_IN_PROGRESS`, but after nonce expiry a second attempt reserved a new payable nonce for the same journey just 420 seconds after the first reservation, even with `TX_NOT_FINALIZED` recorded. Enforce the lock across nonces by wallet/journey until reconciliation or 600 seconds without a report.
6. **PARTIAL — Coach output.** `backend/src/coach/guard.ts:32-53`, `backend/src/coach/coach.ts:101-121`: patterns caught 19/24 original `coachReply` cases (target ≥20); mocked YES blocked all five remaining, but NO passed and signed all five, including “Raise your leverage to five times.” Garbage, errors and timeout returned fallback. Cover stop-setting, leverage, allocation, switching and indirect sell instructions in the guard and regression tests.

Clean `git archive 7e445cf` export: `npm ci`, `CI=1 npx tsc --noEmit` and `CI=1 npx vitest run` all exited 0 in both projects. Backend 394/394 (21 files); mobile 1,608/1,608 (102 files); no skips. Migrated in-memory SQLite, mock RPC and classifier only; no live debit or model misclassification demonstrated.
