# T-PD-10: interim security review fixes, app (EL3, branch agent/pay-mobile)

Review: `main:docs/reviews/qa/T-PD-04-interim.md` (FAIL, no P0, P1 F1 and F2). Work starts after T-PD-08 Group A (`2d3232b`).
- Test first for every finding.
- One commit per finding. F2's app half and F6 overlap: F6's effect is what lost F2's signature, so they share `2f2bf84`, and F2's screen is in `f49eb37`.
- Not pushed or deployed. Main, the backend and `web/` are untouched.
- Backend contract used: EL2's F2 note on `agent/pay` (`36f3aa8`). It adds no new code or field.

## Final checks (in `mobile/`, at `5e85803`)

| Check | Result |
|---|---|
| `CI=1 npx tsc --noEmit` | exit 0 |
| `npx expo lint` | exit 0, 0 errors, 0 warnings |
| `npx vitest run` | exit 0, 70 files, 1116 tests passed, none skipped (2d3232b: 69 files, 1079) |

Scan of the diff `2d3232b..HEAD`:
- No secret, no API key, no wallet or recipient address, no phone serial.
- The only address-like strings are public Solana program ids, in F5's refusal list.

## Findings

All paths below are under `mobile/src/features/`.

| Finding | Commit | Where (file:line) | Tests |
|---|---|---|---|
| **F1 (P1)**: a payment record is never cleared on the RPC endpoint's word alone | `32da562` | `capital/wallet-flow.ts`: `:204` the endpoint's word decides only without `backendVerdict` (the commitment); `:214–229` the payment posts the signature first and clears only on `TX_NOT_FOUND` after an expiry, or on `TX_FAILED`; `:153` an error status on the re-read counts only at confirmed or finalized; `:322` a JSON-RPC error to send keeps the record. `capital/solana-rpc.ts:97` reads expiry at `confirmed`. `subscription/subscription-api.ts:137` `payBackendVerdict` (only 404 `TX_NOT_FOUND`, 422 `TX_FAILED`). `subscription/use-subscription.ts:213` wiring. The `rejected` not-sent reason and its "nothing was charged" copy are removed. | `capital/wallet-flow.test.ts`, describe "T-PD-10 F1: a payment's record is never cleared on the RPC endpoint's word alone" (4 tests, including **the reviewer's probe**: landed, verify answer lost, one wrong RPC answer, second tap → `chain.sent` has length 1); 2 tests "T-PD-10 F1: …" in the shared flow; `capital/solana-rpc.test.ts` (new); `subscription-api.test.ts` "T-PD-10 F1: only 404 TX_NOT_FOUND and 422 TX_FAILED…" |
| **F2 (P1)**, app half: a refused payment's signature is kept until dismissed on purpose, and shown on "Plan and diary" | `2f2bf84`, `f49eb37` | `capital/wallet-flow.ts:355` `forget()` no longer clears a refused record; `:363` `dismissRefused()` is the only way. `subscription/pay-copy.ts:35` `keptRefusal`; the refused view has "Remove from this phone". `subscription/use-subscription.ts:283` `useKeptRefusal`. `subscription/paywall-offer.tsx:133` the refusal and its signature on "Plan and diary", with a confirm before removal; `:115` the Profile row shows "Payment not accepted" and opens that screen. | `wallet-flow.test.ts` "T-PD-10 F2/F6: a refused record survives leaving the screen and a restart; only dismissRefused() clears it"; `pay-copy.test.ts` "T-PD-10 F2: a refusal is removed only on purpose…" and describe "T-PD-10 F2: a refused payment stays on "Plan and diary"…" (2 tests) |
| **F3**: 300 s margin, checked again after the wallet returns | `f517df4` | `capital/wallet-flow.ts:70` `TX_MARGIN_SEC = 300`; `:292` after the wallet returns, with less than 300 s left, the signed bytes are discarded (`not-sent`, `expiring`). `subscription/intent.ts:28` intent reuse uses the same margin. Both prepares pass `expiresTs`. Copy: "The payment request was about to expire, so the payment was not sent." and "The note was about to expire, so it was not sent." | `wallet-flow.test.ts` 2 tests "T-PD-10 F3: …"; `intent.test.ts` "T-PD-10 F3: an intent is used only with at least 300 seconds left"; `pay-copy.test.ts` and `commit-copy.test.ts` "T-PD-10 F3: …" |
| **F4**: the one-time account deposit is its own line | `5824306` | `subscription/pay-copy.ts:196` `depositLine` ("One-time account deposit: 0.00203928 SOL, to open tradefolio.fi's USDC account"); the too-little-SOL banner names the deposit. `use-subscription.ts` `PayBalances.depositLamports`; `pay-screen.tsx` shows the line under "Network fee". | `pay-copy.test.ts` describe "T-PD-10 F4: …" (3 tests) |
| **F5**: no program id or mint as recipient; renewed instructions or note shown, never signed unseen | `e849000` | `subscription/instructions.ts:49,115` `NOT_A_RECIPIENT` (the mint plus public program and sysvar ids). `capital/wallet-flow.ts:76,84` `ShowAgain`, `assertShownIsUsable`. `use-subscription.ts:231` and `capital/use-capital.ts:176`: prepare builds only what is on screen; too close to expiry, it stops. The pay screen shows "Check the payment again" with "Show it" (`pay-copy.ts:111`); the commitment screen shows "Read the note again" with "Show the new note". | `payment-tx.test.ts` 7 cases "T-PD-10 F5: are refused when the recipient is …"; `wallet-flow.test.ts` "T-PD-10 F5/F8: what is on screen is used only with 300 s left…"; `pay-copy.test.ts` "T-PD-10 F5: instructions renewed before signing are shown first…" |
| **F6**: no effect forgets a refusal | `2f2bf84` | `subscription/pay-screen.tsx:35`: the effect is removed. `capital/commit-screen.tsx`: "Start again" calls `dismissRefused`. | Same as F2 (`wallet-flow.test.ts` "T-PD-10 F2/F6: …") |
| **F7**: plain words in `commit-copy.ts`, and `TX_VERSION_UNSUPPORTED` gets its own sentence | `56fe803` | `capital/commit-copy.ts:91`. No code was shown before either (T-PD-07 part 3). The new sentence is "tradefolio.fi could not accept this note: your wallet built a kind of transaction our server cannot check yet." | `commit-copy.test.ts` "T-PD-10 F7: …" |
| **F8**: the note is accepted only with the known lines, in order | `0ed10bd` | `capital/memo-tx.ts:86`: exactly heading, Wallet, Journey, Capital, the fixed sentence, Kill switch (only when ending a journey), `Chain ID: mainnet`, Nonce (32 hex), Issued At, Expires At. Nothing more, nothing missing. The backend's time format without milliseconds is accepted. Field errors keep their earlier messages; this check is last ("unexpected line"). | `memo-tx.test.ts` "T-PD-10 F8: only the known lines, in order…" and "T-PD-10 F8: the backend's own time format…" |
| **F9**: offline access bounded by server time; 72 h cap | `5e85803` | `subscription/subscription-api.ts:32` `OFFLINE_GRACE_SEC`; `:35` `serverSeconds` (from the HTTP `Date` header); `:41` `parseRemembered` (needs `seenTs`); `:106` refused when the clock is before the last answer or more than 72 h after it. An answer kept in memory while the latest read failed counts as offline. `data/api.ts:438` the optional `onDate` hook in `request()`. `use-subscription.ts:62` `remember` stores `seenTs`. | `subscription-api.test.ts` describe "T-PD-10 F9: offline access is bounded by the server time of the last answer" (5 tests) |

## Earlier tests changed (none deleted or skipped)

- **`wallet-flow.test.ts`**, "a refusal from the RPC to send keeps the record until finality decides (T-PD-10 F1; was: cleared at once)". It used to assert the behaviour F1 forbids. It now asserts the record is kept until the confirmed expiry.
- **`commit-copy.test.ts`**:
  - The `st()` helper uses `discarded` instead of the removed `rejected`.
  - The "never shows the backend code" test accepts the new `TX_VERSION_UNSUPPORTED` sentence.
- **`subscription-api.test.ts`**: the remembered fixtures carry `seenTs`.

## Decisions and limits

- **F1, the commitment.** The commitment keeps taking the endpoint's expiry at confirmed. Its backend has no `TX_NOT_FOUND`, and a second note costs only a fee (the review says so). Its send error now also keeps the record.
- **F1, a sent payment the backend can't confirm** stays "Sent, not confirmed yet. Do not pay again." with "Check again" until the backend agrees. Under a long outage the user can't pay again, by design.
- **F2.** "Remove from this phone" deletes only the phone's copy of the signature. Since `03dc778`, the backend writes every refused real payment to `payment_reconciliation`.
- **F3, the commitment margin.** A note is issued for 15 minutes, so 300 s leaves 10 minutes to approve.
- **F5, the recipient.** The recipient is still whatever the backend says, apart from the refused ids (packet rule 7). A build-time pin of the recipient is the founder's call and was not done.
- **F8, the fixed sentence is matched exactly.** If the backend changes "This commits virtual capital. It moves no funds. It cannot be changed." or the line order, commitments stop until the app follows.
- **F9, the server's time.**
  - The backend sends no server time in the body, so it is read from the HTTP `Date` header. Without the header, the phone's time when the answer arrived is used, which still blocks a clock set back after that.
  - A `server_ts` field in `/v1/subscription` would be firmer; that is a contract change for EL2 if wanted.
  - Entitlements remembered before this change have no time and are not used offline until the next live answer.

## Not done

- **No device run, no wallet, nothing sent to any network.** The physical phone was not used. Screens were type-checked and linted, not rendered.
- **The pay screen's "Show it" and the commitment's "Show the new note"** rely on react-query `refetch()` running while the query is disabled. That is react-query's documented behaviour, but no test covers it.
- **EL's row in T-PD-10** (`check-release-env.js`, the paywall flag) is EL's on `agent/mobile`, and was not touched here.

## T-PD-12: wallets that add instructions before signing (Phantom), commit `14e3b65`

The founder's mainnet test with Phantom stopped at "Your wallet returned something other than this note". The app used to require the returned bytes to match ours exactly. It now checks their structure instead. All paths are under `mobile/src/features/`.

**1. Our own compute budget** (`capital/compute-budget.ts`). Both transactions now start with SetComputeUnitLimit and SetComputeUnitPrice.

| | Unit limit | Price | Priority fee |
|---|---|---|---|
| Commitment | 100,000 | 50,000 micro-lamports per unit | 5,000 lamports |
| Payment | 200,000 | 50,000 micro-lamports per unit | 10,000 lamports |

- Phantom's page `docs.phantom.com/developer-powertools/solana-priority-fees` says: "An existing `SetComputeUnitPrice` instruction prevents automatic fee augmentation".
- The SOL the screens ask for now includes the priority fee: `FEE_LAMPORTS` and the payment's `needLamports`.
- The exact-shape checks of what we build now expect these two instructions first: `assertOwnComputeBudget` in `capital/memo-tx.ts`, used by `assertCommitmentShape` and `assertPaymentShape`.

**2. The structural check** (`capital/wallet-return.ts` `checkWalletReturn`, called in `capital/wallet-flow.ts` in place of `bytesEqual`). What the wallet returned is accepted only when all of these hold:
- The version, the fee payer (the wallet, and the only signer) and the blockhash are ours.
- Every one of our instructions is present, unchanged and in order: program, accounts with their roles, and data.
- Every added instruction is the Compute Budget program or Lighthouse.
- The Compute Budget holds only a unit limit and a unit price, each at most once, and no accounts.
- **The priority-fee cap is 100,000 lamports (0.0001 SOL)**, computed as limit × price (`MAX_PRIORITY_FEE_LAMPORTS`).
- No account is writable that was not writable in ours.
- No address lookup table is used.

The signature must now verify over the returned bytes, which are what is sent.

**The Lighthouse id**, `L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95`, was checked character by character against `github.com/Jac0xb/lighthouse`: the README's mainnet-beta address and `declare_id!` in `programs/lighthouse/src/lib.rs`.
- I found no Phantom page that prints the id. EL2 cites `docs.phantom.com/developer-powertools/lighthouse`, which says Phantom may add Lighthouse assertions.
- Lighthouse may read any account. If Phantom uses a Lighthouse instruction that writes, such as a writable memory account, it is refused, and the refusal names Lighthouse.

**3. A refusal is described in plain words.** `FlowState.walletChange` holds it, and the commitment and payment screens show it.
- Example: "Your wallet changed this note before signing: it added an instruction for the System Program. It was not sent."
- Programs are named (System, Token, Token-2022, Associated Token Account, Memo, Compute Budget, Lighthouse). An unknown program is shown by the first and last 4 characters of its id.
- Other reasons are named too: a changed fee payer, blockhash or version, an added signer, a changed or removed instruction of ours, an account made writable, a lookup table, a compute budget setting not accepted, and a priority fee above 0.0001 SOL.

**4. Unchanged:** the pending record is saved before the send, the transaction is sent once, and the wallet-changed check and the 300 s margin both still run.

**Tests:**
- `capital/wallet-return.test.ts` (new, 24 tests).
  - Accepted: ours unchanged; Lighthouse at the end, or between ours, reading any account; a wallet price at the cap.
  - Refused: System, Token, Associated Token, unknown program and a second memo, each named; memo changed, removed or reordered; fee payer; blockhash; extra signer; extra writable account; a second price; a heap frame; a compute budget instruction with accounts; a fee above the cap; a lookup table; bytes that do not decode.
- `capital/wallet-flow.test.ts`, 3 "T-PD-12" tests:
  - Lighthouse added: sent once, as signed.
  - System instruction added: not sent, nothing saved, the program named.
  - Signature over our bytes but changed bytes returned: discarded.
- `commit-copy.test.ts` and `pay-copy.test.ts`: the plain-words sentences.

**Earlier tests changed, none deleted:** the decode and tamper tests in `memo-tx.test.ts` and `payment-tx.test.ts` now expect our two compute-budget instructions first, so their instruction indices shift by 2. The commitment's shape error now reads "not exactly the compute budget and one memo".

**Checks:** tsc exit 0, lint exit 0, vitest exit 0 (71 files, 1146 tests).

**Deploy order matters.** Every commitment now carries our Compute Budget instructions, so EL2's backend change (`agent/pay` `1a6e681`: the memo commit accepts Compute Budget and Lighthouse) must be live before this app build. Otherwise each commitment gets `TX_EXTRA_INSTRUCTION`. Payment verify already ignored both programs.

**Not done:** no device run with Phantom. Whether Phantom's Lighthouse instructions only read accounts is unconfirmed; if they write, the on-screen refusal will say so.

## T-PD-15: Phantom "Request blocked" on the T-PD-12 build, commit `366c972`

**Cause (measured, not guessed).** T-PD-12's commitment unit limit of 100,000 was below what the note costs.
- In a read-only mainnet simulation (`simulateTransaction`, `sigVerify: false`; nothing sent), a 384-byte commitment note used **137,167 units**, about 357 per byte for the SPL Memo program.
- At limit 100,000 the result was `InstructionError [2, ProgramFailedToComplete]`, with the log "Memo… failed: exceeded CUs meter".
- Without our compute budget (before T-PD-12) Solana's default limit was enough, which is why Phantom signed then.
- Phantom's page `docs.phantom.com/developer-powertools/domain-and-transaction-warnings` says: "If Phantom can't accurately simulate a transaction before it's sent, users may see the following message: 'This dApp could be malicious…'". The help-center article says Phantom "may prevent you from completing the interaction".
- That page's remedies are to sign with `signTransaction` and submit with preflight, limit the transaction to one signer, and simulate with `sigVerify: false` before signing. That is the path we already use.
- So A0's hypothesis (sign-only requests are blocked; move to `signAndSendTransactions`) is not what the docs or the measurement show, and the signing path is unchanged.
- The transaction version (v0) is not involved: the v0 transaction signed before T-PD-12.

**Fix:**
1. Unit limits: commitment 300,000 (covers a 512-byte note at 1.5×), restart 400,000 (adds the fee transfer and account create), payment 200,000 (short memo, unchanged).
   - Priority fees at 50,000 micro-lamports per unit: 15,000, 20,000 and 10,000 lamports, all under the 0.0001 SOL cap.
   - Re-simulated at 300,000: err null, 137,167 units.
2. Our own simulation before the wallet opens (`TxRpc.simulate`, `sigVerify: false`).
   - A transaction that would fail is never shown to the wallet. The screen says "Solana's check of this note/payment failed before your wallet was opened, so it was not sent."
   - If the simulation can't be read (network), the wallet is still opened, and the wallet checks it.

**Kept unchanged:** one signing per nonce, the signature saved before any further I/O, and every recovery state.

**Tests:**
- `solana-rpc.test.ts`: 2 (the simulate request and parse).
- `wallet-flow.test.ts`: 3 (a failed simulation opens no wallet and sends nothing; an unreadable simulation proceeds; a clean one proceeds).
- `wallet-return.test.ts`: 3 (the limits cover the measured cost; the fee cap).
- `commit-copy.test.ts` and `pay-copy.test.ts`: 1 each.
- Changed, not deleted: the `wallet-return.test.ts` fixture now uses `COMMIT_UNIT_LIMIT` instead of a literal 100,000.

**Checks:** tsc 0, lint 0, vitest 0 (74 files, 1218 tests).

**Not done:**
- No device run.
- The payment's 200,000 was not simulated, because that needs a funded USDC account. Its memo is about 70 bytes, roughly 25,000 units, plus the token instructions.
- If Phantom still warns after this build, the same page lists the domain review form as the next step.
