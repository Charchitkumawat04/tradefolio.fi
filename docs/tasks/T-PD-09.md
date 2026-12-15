# T-PD-09: interim security reviews while the Codex reviewers are rate-limited

Issued by A0 on 2026-12-15, 07:45 IST. Owner: an interim reviewer (Claude, a different model from the authors, a fresh session with no part in writing the code). Worktree `.worktrees/quant`.

## Why

Both Codex reviewers (QAS and UXR) hit their usage limit at about 07:40 IST and resume at 12:01 IST. The engineers are still working. So that findings reach them now, you review in the meantime. **Your review does not replace the Codex gate:** QAS confirms on the final code after 12:01, before any public release.

## Rules

- You did not write this code. Do not trust the handoffs: check the code.
- Do not edit code. Do not commit. Write only the two report files named below.
- Send nothing to any network except package installs. No wallet, no device, no deploy.
- Work in clean exports (`git archive <sha> <paths> | tar -x -C <new temp dir>`), not in another worker's worktree.
- No secret, no payment-recipient address, no phone serial in any file.
- First line of each report: PASS or FAIL. Findings P0 to P3, each with file:line, how you showed it (a test or probe you ran, or reading only), and the fix. Say plainly what you did not check.
- P0: a user can lose money or sign something other than what the screen says. P1: a security or correctness failure that must be fixed before release.

## Part 1: T-PD-04, the app's wallet actions

Branch `agent/pay-mobile` at `6cb1566` (also merged into `agent/mobile` at `ecaf1cd`). Handoff `agent/pay-mobile:docs/handoffs/T-PD-04.md`. Packet `main:docs/tasks/T-PD-04.md`. Backend it talks to: `agent/pay` at `712d720`. Contract `main:contracts/openapi.yaml` v0.6.0.

This code asks a real wallet to sign a memo transaction and a 12 USDC transfer on mainnet. Look for anything that could make a user sign or pay something other than what the screen says, pay twice, pay the wrong account, or lose a payment without getting access.

1. Decode the two transactions with your own code from the app's builders, not with the app's `tx-shape.ts`: instructions, accounts and roles, amount, decimals, memo, fee payer, version.
2. The pins on payment instructions: what could a hostile or mistaken backend answer still get signed?
3. The wallet returns something different from what was built: is anything sent?
4. Double tap; app killed between sign and send, between send and verify; answer lost. Does the pending record make every case recoverable without a second payment?
5. The T-PD-05 app rules: one intent per purchase reused with `?reference=`; reference sent on verify; same-body retry on `409 CONFLICT` and `503`; `422 TX_VERSION_UNSUPPORTED` shown as a plain final sentence.
6. Which Solana RPC endpoint the app itself uses, what it trusts from it, and what a lying endpoint could cause.
7. Entitlement: can the plan and diary be opened without a backend `active` answer (stored value edited, clock changed, offline, allow-list)?
8. Kill switch: can it be triggered by accident or left half-done, and what does the user see in each failure?
9. Release build: no development route, test key or sample data reachable.
10. Every refusal shows a plain sentence, never promises a refund, and never says pay again when a payment may exist.
11. Run in a clean export of `mobile`, `packages`, `contracts`, `fixtures`: `npm ci`, `CI=1 npx tsc --noEmit`, `npx expo lint`, `npx vitest run`, with exit codes and counts.

Report: `docs/reviews/qa/T-PD-04-interim.md` in `.worktrees/quant`.

## Part 2: recheck of T-PD-05, the backend security fixes

Branch `agent/pay` at `712d720`. The original review is `main:docs/reviews/qa/T-PD-03.md` (FAIL, seven P1, three P2). The fix packet is `main:docs/tasks/T-PD-05.md`. The engineer's account is `agent/pay:docs/handoffs/T-PD-05.md`, including its addendum (bounded RPC retry, `TX_VERSION_UNSUPPORTED`, CPU benchmark).

For each of the seven P1 findings: is it fixed, partly fixed or not fixed? Show it with your own test or probe where you can, not with the engineer's test alone. Then look for what the fixes broke or opened:

1. Payment attribution: build your own adversarial transactions (CPI transfer, two transfers, Token-2022, wrong decimals, another wallet's payment replayed, a sponsored fee payer, a multisig authority, an account created in the same transaction).
2. Incomplete or contradictory chain evidence never grants anything and never spends a nonce or an intent.
3. One intent per purchase: can an intent be paid twice, reused by another wallet, or paid after expiry? What happens to a real second payment?
4. No capital without a commitment, whatever the configuration says. Legacy accounts from migration `0007` unchanged.
5. Idle cleanup can never reset or lose a journey's totals.
6. The kill switch is one transition: an order racing a restart, an interrupted rollover, a retry of the same commit.
7. RPC trust: wrong cluster, a second endpoint that disagrees, a rate-limited endpoint, a version 1 transaction.
8. Migrations `0007` to `0011` applied in order on a database that already holds data from `0001` to `0006`: do they run, and are they safe to run once in production?
9. No address, key or provider URL in any committed file or log line.
10. Run in a clean export of `backend`, `packages`, `contracts`: `npm ci`, `npx tsc --noEmit`, `npx vitest run`, with exit codes and counts.

Report: `docs/reviews/qa/T-PD-05-interim.md` in `.worktrees/quant`.

Do Part 1 first, tell A0 in one line when its report is written, then do Part 2.
