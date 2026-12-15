# tradefolio.fi

Live crypto rule triggers, shown with their tested evidence, plus paper trading, for Android and the Solana Seeker.
Built for the CoinGecko API × Superteam hackathon, track "Seeker Mobile Apps with CoinGecko Data" (`docs/HACKATHON.md`).

> **Status: hackathon build, not financial advice.** Paper trading only, with virtual money: no trade is ever placed. The only real transfers are the
> ones you approve in your own wallet: 12 USDC for the plan, check and diary, and a 5 USDC fee for each restart after the first journey.
> The in-app swap is **off** and shows "Coming soon".

**Website:** https://tradefolio.fi · **Android APK:** see [Install](#install) · **Demo plan:** `docs/submission/DEMO_PLAN.md`

<p>
  <img src="docs/submission/readme/01-welcome.png" width="200" alt="First launch: live SOL, BTC and ETH prices from CoinGecko" />
  <img src="docs/submission/readme/06-discover-signal-card.png" width="200" alt="A live ETH rule trigger with its two tested plans and historical outcome mix" />
  <img src="docs/submission/readme/07-signal-detail.png" width="200" alt="Signal detail chart: plan levels and the band of past outcomes, marked not a forecast" />
  <img src="docs/submission/readme/04-signed-in.png" width="200" alt="Profile: optional Sign in with Solana through Mobile Wallet Adapter; no seed phrase, signing moves no funds" />
</p>

Screenshots from the release-signed build on a Samsung Galaxy S23 FE against the production API, 11 Dec 2026 (the ETH trigger is a real
01:00 UTC trigger, graded "No edge after costs").

## Install

1. Download `tradefolio-fi.apk` from the latest [GitHub release](https://github.com/Charchitkumawat04/tradefolio.fi/releases/latest) and check its SHA-256 against the release notes.
2. On Android, allow installs from your browser or file manager, then open the APK.
3. Have a Mobile Wallet Adapter wallet installed (tested with Phantom) to sign in. Browsing, Learn and charts work without a wallet.
4. The app appears in the launcher as **Trade Folio**.

The app talks to the production API at `https://tradefolio-api.tradefolio-backend.workers.dev`; no keys or setup are needed on the phone.

## 1. What it is, and what it is not

tradefolio.fi is a mobile app that checks eight fixed, pre-declared trading rules on hourly CoinGecko candles for SOL, BTC and ETH
(24 rule and coin pairs, `docs/ADR/0002-data-and-quant.md`). When one of those rules fires on a freshly closed hour, the app shows it
as a card with the plan that was tested (stop, target, 24-hour limit) and its evidence grade from a locked historical test. You can
practise the plan as a **paper trade** with virtual money, and learn trading concepts in **Learn**, on real past hourly charts.

What it is not:

- **Not financial advice**, and not a recommendation to buy or sell anything.
- **No real trading.** tradefolio.fi never custodies funds and never places a trade. Your wallet signs in, commits paper capital in a
  memo transaction and pays in USDC; nothing else (see [How the wallet is used](#how-the-wallet-is-used)).
- **The in-app swap is switched off** for this build ("Coming soon"). The founder decided to ship paper-only after the swap security
  reviews did not pass (`docs/ADR/0004-in-app-swap.md` as amended, `docs/security/SWAP_REVIEW.md`, `STATUS.md`).

### The locked evaluation result, stated plainly

All three validation gates **failed**: after costs, the rule that won training on each coin lost money in the validation period
(SOL −41.69, BTC −44.56, ETH −48.51 basis points per trade, `docs/research/EVALUATION.md`). The sealed final test was never opened and no
rule is "evidence-qualified". A second analyst reproduced the result blind (`STATUS.md`). Signals are event-driven: a card appears only when a
tested condition recurs, and today every card is graded "No edge after costs" or "Insufficient evidence" (ADR 0003 §2a). The app says so;
when nothing reliable exists it shows the state `NO_RELIABLE_SETUP` with the reason, not a manufactured pick.

## 2. How CoinGecko API is used

All CoinGecko traffic goes through the backend (`backend/src/lib/ingest.ts`, `backend/src/lib/quote.ts`, `backend/src/lib/markets.ts`):

| Purpose | Endpoint |
|---|---|
| Hourly candles, SOL / BTC / ETH index | `coins/{id}/ohlc/range` with `interval=hourly` |
| Hourly candles, SOL/USDC pool (Orca) | `onchain/networks/solana/pools/{pool}/ohlcv/hour` |
| Public price quotes | `/simple/price` |

- **Hourly cron `5 * * * *`:** ingest the new bars, then run the signal job over all 24 rule and coin pairs.
- **Quote cron `*/2 * * * *`:** one provider call refreshes a cached quote; the public quote endpoint reads only the cache, so app traffic
  cannot spend CoinGecko quota (`backend/wrangler.toml`).
- **The API key** lives only as a Cloudflare Worker secret (local dev: `backend/.dev.vars`, git-ignored). It is sent only in the
  `x-cg-pro-api-key` request header from the Worker, and is never in the app or the repository. Every commit is scanned with
  `git grep -nE "CG-[A-Za-z0-9]{16,}"` (no match).
- The research data and API probes behind these choices: `docs/research/API_MATRIX.md`, `docs/research/DATA_AUDIT.md`.

## 3. Features as built

- **Discover:** live setups from `GET /v1/setups` with the `NO_RELIABLE_SETUP` state, each card's evidence and grade, and price charts drawn
  with Lightweight Charts on CoinGecko candles (`docs/ADR/0005-charts.md`).
- **Learn:** eight lessons on trading concepts, each shown on real hourly charts of SOL, BTC or ETH. The markings on the charts are drawn
  by fixed rules from the candles, never by hand. Every lesson ends with the notice that a marking describes what price did, does not
  predict what it does next, and that no pattern was tested for profit. Learn replaces the earlier history challenge.
- **Paper portfolio:** virtual orders with stop, target and time limit, a server-side ledger, and an order check by idempotency key.
- **Sign in with Solana** through Mobile Wallet Adapter, as one combined wallet sheet. Tested with Phantom on a Samsung Galaxy S23 FE against
  the production API: signed in, session survived an app restart, paper portfolio read, sign-out revoked the session server-side
  (`docs/evidence/device/`, screenshots 18 to 21).
- **Swap:** off, "Coming soon".

### New in v0.2.0

- **Plan, pre-trade check and diary:** 12 USDC per 30 days, paid in USDC from your own wallet. There is no automatic renewal: each payment
  covers 30 days (`docs/product/DISCIPLINE_BRIEF.md`).
- **Paper capital, committed once per numbered journey** in an on-chain Memo transaction. The backend verifies it on chain, and committed
  capital cannot be changed afterwards.
- **Kill switch, the only restart.** It ends the current journey (its summary stays readable) and starts the next with new committed
  capital. `POST /v1/paper/reset` is refused for a committed wallet. From journey 2 on, each restart costs a **5 USDC fee**, paid in the same
  transaction as its memo; the note you sign says "Restart fee: 5.00 USDC to tradefolio.fi.".
- **New paper trade without a signal.** Signals are rare, so you can practise a trade of your own. It is labelled "Own idea", has no signal
  and no grade, and is not a tested signal.
- **Floating tab bar.**

### Added after v0.2.0

- **Paper trading long or short, with leverage from 1x to 125x**, all with virtual money.
  - The margin is what leaves the paper balance. The entry fee is paid out of it, so the position is margin × leverage / (1 + fee × leverage).
  - Above 1x a stop is required. A stop at or beyond the liquidation price is refused.
  - Liquidation is at entry × (1 − 1/leverage) for a long and entry × (1 + 1/leverage) for a short; a 1x long has none. A liquidated
    trade closes at that price, and a trade never loses more than its margin, fees included.
  - The loss at the stop counts spread, slippage and both fees. An order whose loss at the stop exceeds the plan's limit is refused, or
    cancelled before it opens if the real fill would exceed it.
  - **No funding cost is modelled.**
- **In-app notifications** for paper fills and closes, plan access and a held restart receipt. They are built from what the app already fetched: no
  push, no background work.
- **AI Coach (OpenAI).** It reviews your past paper decisions; it does not tell you what to trade.
  - It asks for your consent first. Your messages in the chat and your last 30 paper trades are sent to OpenAI to write the reply.
  - It gives feedback on past decisions only. A reply that tells you to trade, predicts price or promises a result is replaced on the
    server by a fixed sentence.
  - The server signs each reply, and the app must send it back unchanged: altered turns are refused.
  - 30 replies per wallet per UTC day. Plan access is required.

### How the wallet is used

- **Sign-in message** (Sign In With Solana): proves you own the wallet. It is no transaction and moves no funds.
- **Memo commitment:** a transaction whose memo is the note the server issued (wallet, journey, virtual capital, nonce, expiry). For the
  first journey it moves nothing but the network fee. For a restart it also carries the 5 USDC transfer.
- **USDC transfer:** a classic Token `transferChecked` of exactly 12 USDC (subscription) or 5 USDC (restart) to the payee's USDC account,
  with a memo. The backend credits a payment only after reading it finalized on Solana mainnet.
- **The app signs only what the screen shows.** It builds each transaction from the terms on screen. Before sending, it decodes what the
  wallet returns, and it refuses a changed amount, recipient, memo or price, or any extra instruction.
- **Wallet-added instructions.** Wallets such as Phantom add ComputeBudget and Lighthouse instructions before signing. The app and the
  backend accept these two programs by structure and refuse any other program. Lighthouse is recognised by its program id; its
  assertions are not decoded (open P2, section 5).
- **Payee pinned in the build** by the SHA-256 digest of its address (`EXPO_PUBLIC_PAYEE_SHA256`, checked by
  `npm run check:release-env`). A build without the digest refuses every payment and every restart fee.
- **Swap is off.**

### How Solana Mobile is used

- **Built from the official Solana Mobile template** (`solana-mobile@0.6.0`, expo-kit-wallet scaffold; Expo / React Native, native
  Android, not a web wrapper). The research engine, signals, challenges, paper simulator and design are our own.
- **Mobile Wallet Adapter** (`@wallet-ui/react-native-kit`, MWA protocol): connect, then **Sign In With Solana** as one `authorize` request
  carrying a `sign_in_payload`. The app checks that the signed bytes are exactly the server's canonical message for the connected
  address before sending them; the Worker verifies the Ed25519 signature, consumes the single-use nonce and issues a session
  (`mobile/src/features/auth/sign-in.ts`, `backend/src/lib/auth.ts`).
- Signing in proves wallet ownership only: no transaction, no funds. Payments and the capital commitment are separate transactions (above). The session keys the server-side paper portfolio to the wallet address.
- The session token is kept in Android secure storage and revoked server-side on sign-out.
- Release APK is signed with the project's own release key (for Solana dApp Store readiness).

## 4. Architecture

```
mobile/    Expo / React Native app (Android)  ──HTTPS──►  backend/   Cloudflare Worker (Hono) + D1 (SQLite)  ──►  CoinGecko API
packages/engine   shared TypeScript rule and paper-ledger engine (used by the backend and tests)
contracts/openapi.yaml   the API contract, v0.6.0
research/, docs/research/   locked evaluation (config, freeze, run, evidence)
web/       static landing page (Vite)
```

- API: `https://tradefolio-api.tradefolio-backend.workers.dev` (Workers free plan, D1 in APAC, migrations 0001 to 0012; `STATUS.md`).
- Routes: `/health`, `/v1/markets`, `/v1/markets/{id}/candles`, `/v1/markets/{id}/quote`, `/v1/signals`, `/v1/setups`, `/v1/setups/{id}/evidence`,
  `/v1/auth/challenge`, `/v1/auth/verify`, `/v1/paper/portfolio`, `/v1/paper/orders`, `/v1/paper/orders/by-key/{key}`,
  `/v1/paper/positions/{id}/close`, `/v1/paper/reset`, `/v1/challenges/next`, `/v1/challenges/{id}/reveal` (`backend/src/app.ts`).
- New in contract 0.6.0:
  - Capital: `/v1/paper/capital`, `/v1/paper/capital/challenge`, `/v1/paper/capital/commit`.
  - Journeys: `/v1/paper/journeys`.
  - Subscription: `/v1/subscription`, `/v1/subscription/payment-instructions`, `/v1/subscription/payment-intents/{reference}`,
    `/v1/subscription/verify`.
- Design decisions are recorded in `docs/ADR/`. Money is integer micro-USD throughout; stop and target levels use exact basis-point
  half-up arithmetic.

## 5. Security and review

Independent reviews by Codex are in `docs/security/`:

- **Backend** (`BACKEND_REVIEW.md`): an initial review and five re-checks; the first five verdicts were FAIL on specific findings that were then fixed, and **Re-check 5 passed for a public
  hackathon deploy on the scoped code gate** (it does not clear the production deployment checklist).
- **App** (`APP_REVIEW.md`): the latest review, Re-review 4, is **PASS WITH FIXES for the paper-only release with swap off**. Its one
  follow-up (a receipt miss after an ambiguous send must not be treated as proof that nothing was placed) is fixed in T-A5-11:
  the app keeps the order on watch and offers an explicit "Stop tracking" with an honest warning.
- **Swap** (`SWAP_REVIEW.md`): **FAIL for release**, which is why swap is off.

### Reviews in `docs/reviews/`

QAS (security and truth) and UXR (usability) reviews, verdicts as written.

v0.2.0, plan, payments and wallet actions:

- **QAS T-PD-01** (plan, check, diary): FAIL on wallet isolation and hard limits. The fixes were made in T-PD-08 (`docs/handoffs/T-PD-08-A.md`, `-B.md`). There is no separate QAS recheck file.
- **UXR T-PD-01:** 78/100, HOLD (2 P1).
  - The fixes were made in T-PD-08.
  - The re-review **UXR T-PD-08-app** scored 86/100, still HOLD. Its two P1: a paid restart could say it sends no money at approval, and a refused restart could invite another payment.
- **QAS T-PD-03** (backend payments and commitment): FAIL, seven P1.
  - Fixed in T-PD-05.
  - The interim recheck **T-PD-05-interim** was FAIL, and the Codex recheck first failed at `69b00d9`.
  - After further fixes, **QAS T-PD-05-recheck: PASS** at `1df9413` for the scoped backend fixes. It says it is not a deployment or wallet-app pass.
- **QAS T-PD-04-interim** (app wallet actions): FAIL, two P1, fixed in T-PD-10.
- **QAS T-PD-04:** FAIL, three P1, fixed in T-PD-14.
- **QAS T-PD-14-recheck:** FAIL, three P1 on paid restart: the approval copy, receipt evidence that could be erased, and a paid restart that could be lost. These are addressed in T-PD-17.
- **QAS T-PD-06** (sentences made untrue by payments): FAIL with corrections. Applied in T-PD-07.
- **UXR T-PD-07-web:** 94/100, pass with minor polish.
- **QAS T-PD-17-recheck:** FAIL, no P0, two P1 on paid restart: a second payable quote after a refused payment, and overlapping identical retries marked unmatched. Both are addressed in T-PD-21 (backend) and T-PD-22 (app). The report's P2 items remain open.
- **QAS T-PD-FINAL** (final release check): **FAIL, seven P1**, no P0. They are addressed in T-PD-30 (paid-restart quote, loss limit, sizing,
  liquidation, journey figures, coach consent) and T-PD-32 (coach prompt and enforcement). **QAS T-PD-FINAL-recheck: FAIL.**
  - Findings 2 (plan loss cap), 3 (exposure), 4 (liquidation) and 7 (coach consent) are **closed**.
  - Findings 1, 5 and 6 are **partial**, and this remains:
    - **1, paid restart:** two concurrent pre-sign refreshes can still receive the same payable quote, so two approvals could pay
      5 USDC twice. There is no exclusive reservation of one signing attempt per wallet and journey.
    - **5, journey P&L:** the figures are computed from order rows, so the 90-day cleanup of old rows can drop a loss from them. Per-journey totals
      kept independently of row retention are not built.
    - **6, coach:** a reply that said "Sell your BTC today." passed the output check. The check is now sentence-based (T-PD-33), but it is a
      list of patterns, not a check that renders only approved feedback types.
  - Report: `docs/reviews/qa/T-PD-FINAL-recheck.md`.
  - **Two further rechecks (`T-PD-FINAL-recheck2.md`, `T-PD-FINAL-recheck3.md`): both FAIL**, on the same three findings. After T-PD-37 the state is:
    - **1, paid restart (partial):** one signing attempt is now reserved per quote, and a second concurrent attempt is refused. After a quote
      expires, a new quote for the same journey can be reserved before 600 seconds have passed, so the lock does not yet span quotes.
    - **5, journey P&L (partial):** unchanged.
    - **6, coach (partial):** the pattern check caught 19 of the reviewer's 24 advice sentences. A second check asks the model to classify each
      reply and replaces it unless the answer is a clear no; it depends on that classification being right.

Website and earlier app (v0.1.x):

- **QAS, landing page:**
  - T-DT-04, T-DT-06 and T-DT-11 failed on risk notices and outcome wording, each fixed in the next round. **T-DT-11-recheck: PASS.**
  - T-DT-13 failed on a screenshot without its notice. **T-DT-13-recheck and T-DT-13-r2: PASS.**
- **QAS, app and workflow:** T-DT-05 (pinned mobile regression): PASS. T-WF-01: PASS.
- **UXR, landing page:** T-DT-04 80/100 (returned), then T-DT-06 91/100, then T-DT-11 97/100. T-DT-13 87/100 (returned), then T-DT-13-r2 96/100. T-WF-01: PASS.
- **UXR, app:** T-DT-01 spot-check (5 confirmed, 4 overstated, 1 not reproduced). T-DT-05 screenshot review and its phone follow-up.

Secrets: the CoinGecko key is a Worker secret only; sessions are bearer tokens revoked server-side on sign-out; wallet addresses appear
in docs only truncated (for example `7RjmVx...6Ko3ae`).

## 6. Run it

### Backend (`backend/`)

```sh
cd backend
npm install
cp .dev.vars.example .dev.vars          # then set COINGECKO_API_KEY=<your CoinGecko key>
npx wrangler d1 migrations apply DB --local
npm run dev                             # wrangler dev --test-scheduled; prints the local URL
npm test                                # vitest, mocks only, no live CoinGecko, Solana or OpenAI calls (394 tests)
npm run typecheck
```

`wrangler.toml` binds the database as `DB`. Never commit `.dev.vars`.

### Mobile (`mobile/`)

```sh
cd mobile
npm install
export EXPO_PUBLIC_API_URL=https://<your-worker-origin>       # bare https origin
export EXPO_PUBLIC_API_ORIGIN_PIN=https://<your-worker-origin> # optional pin; must equal the API origin
npm test                                                       # vitest (1,608 tests)
npm run check:release-env                                      # release gate for the variables above
npm run android                                                # development build (needs a device or emulator)
```

- `EXPO_PUBLIC_DEVICE_LOOPBACK` is for device-test builds only and fails the release check. `EXPO_PUBLIC_SWAP_ENABLED` must stay unset or off.
- The app uses native modules, so use a development build, not Expo Go.
- **Release APK:** after `. scripts/android-env.sh`, run `npm run android:build` (Expo prebuild) and then, in `mobile/android`,
  `./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a` (as recorded in `docs/handoffs/T-A7-03.md`). Release signing is not
  documented here (see limitations).

### Landing page (`web/`)

`cd web && npm ci && npm run dev` (see `web/README.md`).

## 7. Honest limitations

From `STATUS.md` ("Not verified / open") and the reviews:

- **No validated edge.** All three validation gates failed (section 1). Nothing in the app is a profitable strategy, and none of the figures
  is a performance claim.
- Order check (the read-only by-key lookup) is not yet exercised on a device.
- After the single combined Phantom sheet, the Mobile Wallet Adapter fallback still sends `sign_messages`; it completed in about 2 s without a
  second sheet on the last run, but earlier two-step builds stalled there. Do not assume one prompt on every wallet.
- Declining the one-sheet sign-in is not yet re-run on production (earlier builds: decline safe, nothing signed).
- HSTS and ingress limits are not separately verified (workers.dev default TLS). The by-key lookup has no Worker-side rate limit.
- APK release signing and size, and the public repository, are not finalised. The wallet test coverage is one phone (Samsung Galaxy S23 FE) and one wallet (Phantom).
- **Signals are rare.** None of the 24 rule and coin pairs (0 of 24) is evidence-qualified, and a card appears only when a tested condition recurs.
- **Paper fills appear only after the hour closes.** Leveraged paper trades model no funding cost.
- **The daily limit, the plan and the diary are stored on the phone,** per phone, not on the server. They do not follow the wallet to
  another device.
- **The backend reads Solana through a single RPC provider.** A second one can be configured to cross-check.
- **Version 1 transactions are not supported.** The backend answers `TX_VERSION_UNSUPPORTED`.
- The signals and quotes depend on CoinGecko availability; when the newest bar is older than two hours the app shows a data-stale state instead of a current signal.
- **Paid restart:** the double-payment race is narrowed, not closed. The server no longer quotes a payable restart while a payment is
  held, and the app fetches a fresh quote just before opening the wallet, but there is no exclusive reservation before signing.
- **A held restart payment is released by hand** after reconciliation.
- **The P2 items of QAS T-PD-17-recheck remain open.**
- **The AI Coach** depends on OpenAI. Its output check is a fixed list of patterns, and it is off whenever the key or model is not set.
- The README itself is a draft for the submission.

## Notes on this public repository

- Raw CoinGecko API responses captured during the day-1 probes (`docs/research/evidence/*.json`) are not published, out of respect for
  CoinGecko's data terms; the summaries and tables derived from them (`docs/research/API_MATRIX.md`, `DATA_AUDIT.md`) are.
- History was rewritten once before publication to remove those files. Commit hashes quoted inside the docs refer to the
  pre-publication history and will not resolve here.
