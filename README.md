# tradefolio.fi

Live crypto rule triggers, shown with their tested evidence, plus paper trading, for Android and the Solana Seeker.
Built for the CoinGecko API × Superteam hackathon, track "Seeker Mobile Apps with CoinGecko Data" (`docs/HACKATHON.md`).

> **Status: hackathon build, not financial advice.** Paper trading only. The in-app swap is **off** and shows "Coming soon".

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
3. Have a Mobile Wallet Adapter wallet installed (tested with Phantom) to sign in. Browsing, challenges and charts work without a wallet.

The app talks to the production API at `https://tradefolio-api.tradefolio-backend.workers.dev`; no keys or setup are needed on the phone.

## 1. What it is, and what it is not

tradefolio.fi is a mobile app that checks eight fixed, pre-declared trading rules on hourly CoinGecko candles for SOL, BTC and ETH
(24 rule and coin pairs, `docs/ADR/0002-data-and-quant.md`). When one of those rules fires on a freshly closed hour, the app shows it
as a card with the plan that was tested (stop, target, 24-hour limit) and its evidence grade from a locked historical test. You can
practise the plan as a **paper trade** with virtual money, or play history "challenges" in which the future is hidden until you reveal it.

What it is not:

- **Not financial advice**, and not a recommendation to buy or sell anything.
- **No real trading.** tradefolio.fi never custodies funds, never places a trade and uses your wallet only to sign in (ADR 0003).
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
- **Play:** history challenges with a hidden future and a reveal (`/v1/challenges/next`, `/reveal`), and a **paper portfolio** (virtual orders
  with stop, target and time limit, server-side ledger, order check by idempotency key).
- **Sign in with Solana** through Mobile Wallet Adapter, as one combined wallet sheet. Tested with Phantom on a Samsung Galaxy S23 FE against
  the production API: signed in, session survived an app restart, paper portfolio read, sign-out revoked the session server-side
  (`docs/evidence/device/`, screenshots 18 to 21).
- **Swap:** off, "Coming soon".

### How Solana Mobile is used

- **Built from the official Solana Mobile template** (`solana-mobile@0.6.0`, expo-kit-wallet scaffold; Expo / React Native, native
  Android, not a web wrapper). The research engine, signals, challenges, paper simulator and design are our own.
- **Mobile Wallet Adapter** (`@wallet-ui/react-native-kit`, MWA protocol): connect, then **Sign In With Solana** as one `authorize` request
  carrying a `sign_in_payload`. The app checks that the signed bytes are exactly the server's canonical message for the connected
  address before sending them; the Worker verifies the Ed25519 signature, consumes the single-use nonce and issues a session
  (`mobile/src/features/auth/sign-in.ts`, `backend/src/lib/auth.ts`).
- Signing proves wallet ownership only: no transaction, no funds. The session keys the server-side paper portfolio to the wallet address.
- The session token is kept in Android secure storage and revoked server-side on sign-out.
- Release APK is signed with the project's own release key (for Solana dApp Store readiness).

## 4. Architecture

```
mobile/    Expo / React Native app (Android)  ──HTTPS──►  backend/   Cloudflare Worker (Hono) + D1 (SQLite)  ──►  CoinGecko API
packages/engine   shared TypeScript rule and paper-ledger engine (used by the backend and tests)
contracts/openapi.yaml   the API contract, v0.5.3
research/, docs/research/   locked evaluation (config, freeze, run, evidence)
web/       static landing page (Vite)
```

- API: `https://tradefolio-api.tradefolio-backend.workers.dev` (Workers free plan, D1 in APAC, migrations 0001 to 0006; `STATUS.md`).
- Routes: `/health`, `/v1/markets`, `/v1/markets/{id}/candles`, `/v1/markets/{id}/quote`, `/v1/signals`, `/v1/setups`, `/v1/setups/{id}/evidence`,
  `/v1/auth/challenge`, `/v1/auth/verify`, `/v1/paper/portfolio`, `/v1/paper/orders`, `/v1/paper/orders/by-key/{key}`,
  `/v1/paper/positions/{id}/close`, `/v1/paper/reset`, `/v1/challenges/next`, `/v1/challenges/{id}/reveal` (`backend/src/app.ts`).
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
npm test                                # vitest, mocks only, no live CoinGecko calls
npm run typecheck
```

`wrangler.toml` binds the database as `DB`. Never commit `.dev.vars`.

### Mobile (`mobile/`)

```sh
cd mobile
npm install
export EXPO_PUBLIC_API_URL=https://<your-worker-origin>       # bare https origin
export EXPO_PUBLIC_API_ORIGIN_PIN=https://<your-worker-origin> # optional pin; must equal the API origin
npm test                                                       # vitest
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
- The signals and quotes depend on CoinGecko availability; when the newest bar is older than two hours the app shows a data-stale state instead of a current signal.
- The README itself is a draft for the submission.

## Notes on this public repository

- Raw CoinGecko API responses captured during the day-1 probes (`docs/research/evidence/*.json`) are not published, out of respect for
  CoinGecko's data terms; the summaries and tables derived from them (`docs/research/API_MATRIX.md`, `DATA_AUDIT.md`) are.
- History was rewritten once before publication to remove those files. Commit hashes quoted inside the docs refer to the
  pre-publication history and will not resolve here.
