# tradefolio.fi

**Question every trading edge.** Rule-based signals for SOL, BTC and ETH, each shown with its five-year test result, lessons on
real charts, and leveraged paper trading held to a plan you commit to from your wallet. Android and the Solana Seeker.

[Website](https://tradefolio.fi) · [Download the APK](https://github.com/Charchitkumawat04/tradefolio.fi/releases/latest) ·
[Demo video](https://youtube.com/shorts/sOTIGHEHTUE)

<p>
  <img src="web/public/screens/discover-720.webp" width="190" alt="Discover: rule triggers on hourly candles, each with its evidence grade" />
  <img src="web/public/screens/lesson-720.webp" width="190" alt="Learn: a lesson marked on real hourly BTC candles" />
  <img src="web/public/screens/ticket-720.webp" width="190" alt="New paper trade: long or short with leverage, stop, target and time limit" />
  <img src="web/public/screens/coach-720.webp" width="190" alt="AI Coach in the Trading diary" />
</p>

> Historical research and practice with virtual money. Not financial advice. The app never places a real trade or holds your funds.

Built for the CoinGecko API × Superteam hackathon, track "Seeker Mobile Apps with CoinGecko Data".

## The result we lead with

Eight fixed rules, tested on SOL, BTC and ETH hourly prices from 2020 to 2025 after fees, spread and slippage: **0 of 24 rule and coin
pairs showed an edge.** The app says so on every signal, and teaches and lets you practise instead of selling signals.
Details: [`docs/research/EVALUATION.md`](docs/research/EVALUATION.md).

## What's in the app

| | |
|---|---|
| **Discover** | Live rule triggers on hourly candles, each with its tested plan and evidence grade. |
| **Learn** | Eight lessons (market structure, liquidity, order flow and more) marked on real past charts. |
| **Paper trading** | Long or short, 1× to 125× leverage, stop, target and time limit. Virtual money only. |
| **Plan and Trading diary** | Write your limits once; every paper order is checked against them. 12 USDC for 30 days, no auto-renewal. |
| **Journeys and kill switch** | Paper capital is committed on Solana per journey. Restarting costs 5 USDC from journey 2 on. |
| **AI Coach** | Reviews past paper decisions from your own records, judging the decision, not the result. Never tells you what to trade. |
| **Folio** | A first-run guide through eight things about trading that feel backwards. |

## Install

1. Download `tradefolio-fi.apk` from the [latest release](https://github.com/Charchitkumawat04/tradefolio.fi/releases/latest) and check its
   SHA-256 against the release notes.
2. Allow installs from your browser or file manager and open the APK. It appears as **Trade Folio**.
3. Install a Mobile Wallet Adapter wallet (tested with Phantom) to sign in. Discover, Learn and charts work without one.

## How CoinGecko API is used

All CoinGecko calls go through our Cloudflare Worker. The key is a Worker secret, sent only in the `x-cg-pro-api-key` header, and is
never in the app or this repository.

| Purpose | Endpoint |
|---|---|
| Hourly candles for SOL, BTC, ETH | `coins/{id}/ohlc/range` (`interval=hourly`) |
| Hourly candles for the Orca SOL/USDC pool | `onchain/networks/solana/pools/{pool}/ohlcv/hour` |
| Live quotes | `/simple/price` |

An hourly job stores the new candles and runs the eight rules on each coin; a two-minute job refreshes a cached quote, so app traffic
never spends API quota. The same candles drive the backtests, the lesson charts, paper fills and the AI Coach's trade charts.
Code: `backend/src/lib/ingest.ts`, `quote.ts`, `markets.ts`.

## How Solana Mobile is used

- **Built from the official Solana Mobile template** (Expo / React Native, native Android, not a web wrapper).
- **Mobile Wallet Adapter:** connect and Sign In With Solana in one request. The Worker verifies the signature and issues a session.
- **On-chain Memo** records the paper capital of each journey; the backend verifies it on chain.
- **USDC payments** (`transferChecked`): 12 USDC for the plan and diary, 5 USDC per restart. Credited only once finalized on mainnet.
- **The app signs only what the screen shows:** it decodes what the wallet returns and refuses any changed amount, recipient or memo.

## Run it

Backend (`backend/`, Cloudflare Worker + D1):

```sh
cd backend && npm install
cp .dev.vars.example .dev.vars        # set COINGECKO_API_KEY
npx wrangler d1 migrations apply DB --local
npm run dev
npm test                              # 395 tests, all external services mocked
```

App (`mobile/`, Expo):

```sh
cd mobile && npm install
export EXPO_PUBLIC_API_URL=https://<your-worker-origin>
npm test                              # 1,616 tests
npm run android                       # development build on a device or emulator
```

Landing page: `cd web && npm ci && npm run dev`. Environment variables are listed in [`.env.example`](.env.example).

## Architecture

```
mobile/     Expo / React Native app  ──HTTPS──►  backend/  Cloudflare Worker (Hono) + D1  ──►  CoinGecko API
                                                                     └──►  Solana RPC, OpenAI (AI Coach)
packages/engine   shared rule and paper-ledger engine
contracts/        OpenAPI contract
web/              landing page (Vite)
docs/             decisions (ADR), research, reviews
```

## Reviews and known limits

Every independent review is published in [`docs/reviews/`](docs/reviews) and [`docs/security/`](docs/security), including the ones that
failed. The open items, stated plainly:

- No rule has a validated edge. Signals are rare by design.
- Leveraged paper trades model no funding cost. Paper fills land after the hourly candle closes.
- Paid restart: a narrow window remains in which two restart quotes for the same journey can exist; a held payment is released by hand.
- AI Coach depends on OpenAI. Its advice filter is a pattern check plus a second model check, not a proof.
- Tested on one phone (Samsung Galaxy S23 FE) with one wallet (Phantom).
- The AI Coach trade charts and the how-to card are on `main`; they reach the APK in the next release after v0.2.0.

Raw CoinGecko responses from the research probes are not published, out of respect for CoinGecko's data terms.
