# T-PD-04 work in progress (EL2, stopped 2026-12-15 ~01:55 UTC on A0's instruction; a third engineer takes over)

Done (untested, no tests yet; tsc passes):

- `tx-shape.ts`: decodes a compiled message into plain instructions with signer and writable flags. No lookup tables.
- `memo-tx.ts`: `checkCommitmentMessage` (heading, this wallet, journey, amount), `buildCommitmentTransaction` (one Memo
  instruction, fee payer = wallet), `assertCommitmentShape`.

Facts to keep:

- `@solana-program/memo` 0.15 `MEMO_PROGRAM_ADDRESS` is `Memo4c2p…`, which the backend does NOT accept. Always pass
  `LEGACY_MEMO_PROGRAM_ADDRESS_V3` (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`). The existing
  `wallet/util/execute-wallet-sign-and-send-transaction.tsx` uses the default (not our concern, but note it).
- The ATA program is `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` (`swap/verify.ts`). The backend had wrong ids until
  `agent/pay` commit `d97e41f`.
- The EL's seams are in `.worktrees/mobile` `mobile/src/features/discipline/seams.ts` (`useEntitlement`,
  `useCommittedCapitalUsd`, `useJourney`) and `paywall.tsx`. Provide hooks with the same shapes.
- Endpoint contracts: `docs/handoffs/T-PD-03.md` on `agent/pay` (check T-PD-05 for changes).

Plan I was following:

1. Pure builders and tests (memo; payment: idempotent ATA create plus one transferChecked plus memo, built from validated
   instructions with the pinned USDC mint and a maximum price).
2. A generic runner: sign with `signTransactions`, check the returned bytes equal the built ones and the signature
   verifies (`swap/signature.ts`), persist {signature, blockhash} before sending (own MMKV instance), send via RPC,
   poll finality (`swap/chain.ts` reader), post to the backend, and keep the record until it is recorded or refused.
3. Screens per `PLAN_DIARY.md` (e), (f) and (j).

Baseline in `mobile/`: tsc 0; vitest 54 files, 889 tests; expo lint 0.
