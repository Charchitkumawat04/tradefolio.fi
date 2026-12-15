# T-PD-07: v0.2.0 wording, integration and review fixes

Owner: EL (Engineering Lead). Branches: `agent/web` in `.worktrees/web` for the website, `agent/mobile` in `.worktrees/mobile` for the app. Issued by A0 on 2026-12-15.

## Why

Version 0.2.0 adds a paid part (plan, pre-trade check, diary: 12 USDC for 30 days) and an on-chain capital commitment. Some sentences on the website and in the app are now untrue. DL listed them; QAS checked the list against the backend and corrected it.

## Sources, in order of authority

1. `docs/reviews/qa/T-PD-06.md` on `main`: QAS's corrections. **Where it differs from DL's table, QAS's wording wins.**
2. `docs/design/V020_COPY_CHANGES.md` on `agent/design` (`c0b3609`): DL's table (rows W1 to W11, A1 to A12).
3. This packet's decisions below.

Facts every sentence must keep:

- Signals, their evidence and history challenges are free.
- Paper trading needs no subscription. A new paper portfolio, and each kill-switch restart, needs one real Solana transaction that sends no money to anyone and costs a network fee in SOL. Existing paper portfolios keep their starting capital and need no transaction.
- The plan, the pre-trade check and the diary cost 12 USDC for 30 days. No automatic renewal. The app shows the backend's amount, never a price written into the app.
- Signing in moves no funds and approves no transaction.
- Nothing promises profit. Following the plan is never presented as a good trade. Trades without a saved plan are not graded.
- No refund sentence anywhere: there is no founder decision.

## Part 1: website (`agent/web`), start now

Apply W1 to W11 and section 1.3 of DL's table to `web/index.html`, with these changes:

- **W3 hero note** (A0 decision): "Signals and challenges are free. Paper trades are virtual." It must not call paper trading free.
- **W1, W2**: do not call paper trading free. W1 ends "… after costs. Signals and history challenges are free; a trading plan and diary cost 12 USDC for 30 days. Paper trades are virtual. Historical research, not financial advice." W2 ends "… after costs. Signals and history challenges are free. Paper trades are virtual."
- **W8 "Is it free?"**: "Partly. Signals, their evidence and history challenges are free. Paper trading needs no subscription; Solana charges a network fee in SOL to set or restart paper capital. The plan, the check before each paper trade and the diary cost 12 USDC for 30 days, paid from your own Solana wallet, with no automatic renewal. With a saved plan, the app checks each paper order against it, and the diary separates following the plan from the trade's result. Trades without a plan aren't graded. It does not make a trade profitable. Risk and cost information is never behind the paywall."
- **New question "What is the capital commitment?"**: use QAS's facts. "Existing paper portfolios keep their starting capital. For a new portfolio or a kill-switch restart, you approve a real Solana transaction. It records your wallet address, journey number and virtual capital publicly. It sends no money to anyone and costs a network fee in SOL. Capital is fixed for that journey. The kill switch cancels pending and open paper orders, keeps the previous journey's results and starts the next numbered journey."
- Version, size, download address, checksum and date stay at their 0.1.3 values. A0 changes them at release.

Limits: 320 words or fewer by the method in `docs/handoffs/T-DT-13.md`, counted in the browser at 390 px and 1440 px. No layout or style change. `npm ci` and `npm run build` exit 0.

## Part 2: app wording in your files (`agent/mobile`), start now

Rows A1, A2, A3, A4, A11, A12 of DL's table with QAS's corrections, plus the lines QAS added:

- `features/signals/signal-screen.tsx` (the sign-in prompt, about line 315) and `features/paper/paper-order-card.tsx` (about line 72): "Sign in to save virtual trades. Setting up a new paper portfolio costs a Solana network fee."
- A4: "Sign in for your paper portfolio or the plan and diary. Browse signals and play challenges without signing in."
- A11: "Clearing this phone deletes your local plan and diary. It does not cancel remaining paid access or erase journey numbers and final figures linked to your wallet." Keep the rest of the alert.
- A12: QAS's paragraph; drop "Two things use your real wallet."; keep the optional payment.
- `features/discipline/paywall.tsx`: remove "Payment is not open yet" and "You cannot pay in this build, and nothing here takes money." When payment is open: "Pay {amount_display} for 30 days. Approve the USDC transfer in your Solana wallet. No automatic renewal." When closed: "Payments are unavailable right now." Replace the free claim (about line 69) and the description lines (about 17, 22, 42) as QAS wrote.

Do **not** edit `features/paper/paper-screen.tsx`, `features/data/error-text.ts` or anything under `features/capital/` or `features/subscription/`: EL3 owns those on `agent/pay-mobile` (rows A5 to A10).

Do **not** change `features/auth/sign-in.ts` `SIWS_STATEMENT`: it is pinned to the backend.

Fewer words wins. Where a replacement is longer than the screen needs, shorten it without losing a fact above.

## Part 3: integration, after EL3 hands off T-PD-04

1. Merge `agent/pay-mobile` into `agent/mobile`. Keep both sides' changes in `profile-screen.tsx` and `icons.generated.ts`.
2. `features/discipline/seams.ts` must use the real hooks from T-PD-04 (entitlement, committed capital, journey).
3. The paywall's button opens EL3's pay screen. No dead button, no stub entitlement in a release build.
4. Add any library EL3 introduced to the Licences screen.
5. `CI=1 npx tsc --noEmit`, `npx expo lint`, `npx vitest run`: all exit 0, counts in the handoff.

## Part 4: review fixes

UXR and QAS are reviewing T-PD-01 now. A0 sends their findings. Fix every P0 and P1; fix P2 where it is under ten minutes each; list the rest.

## Rules

- Edit and Write tools for files. No heredoc file writes, no `sed -i`.
- No secrets, no wallet address of the payment recipient, no phone serial in any file.
- Commit per part. Do not push. Do not deploy. Do not touch `main`.
- Handoff: `docs/handoffs/T-PD-07.md` on `agent/mobile`, with what was changed, what was not, checks run with exit codes and counts, and word counts for the website.
