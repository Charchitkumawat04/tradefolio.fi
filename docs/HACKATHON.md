# Hackathon requirements — Long Tail (CoinGecko API × Superteam, Solana)

Recorded 2026-12-10 06:52 UTC by A0 from three fetched pages and the founder's access email. Items marked UNVERIFIED could not be read from the page text.

## Sources
| Source | Read status |
|---|---|
| Track listing: https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data/ | Fully read. Remaining-slot counter did not render. |
| Hackathon page: https://superteam.fun/earn/hackathon/long-tail | Thin (JS-rendered). Track names and FAQ answers UNVERIFIED. |
| Builder Kit: https://faint-thicket-5vqq.here.now/ | Read; partly JS-rendered, most links are `#` placeholders. Linked from the official listing. |
| Founder's API access email | Provided by founder. |

## Dates
| Event | UTC | IST |
|---|---|---|
| Build window | 1–15 Dec 2026 | |
| T0 (our kickoff) | 2026-12-10 06:48 | 2026-12-10 12:18 |
| API access form closes | 2026-12-12 23:59 | already claimed |
| 72-hour target | 2026-12-13 06:48 | 2026-12-13 12:18 |
| Internal freeze (deadline − 12h) | 2026-12-15 11:59 | 2026-12-15 17:29 |
| **Submission deadline** | **2026-12-15 23:59** | **2026-12-16 05:29** |
| Winners announced | 2026-12-22 | |
| API access ends | 2026-12-31 | |

Time from T0 to deadline: 137h 11m. To freeze: 125h 11m. The 72-hour plan fits with about 53 hours of margin before freeze.

Deadline evidence: founder email ("by 15 December 2026, 23:59 UTC") and Builder Kit ("before 15 Dec, 23:59 UTC") agree. The listing page itself shows no date; recheck the listing's countdown in a real browser before freeze.

## Track: Seeker Mobile Apps with CoinGecko Data
Prizes: 1st $3,000 USDC + 3 Seekers + 1-year Analyst plan; 2nd $2,000 + 2 Seekers + plan; 3rd $1,250 + 1 Seeker + plan; 4th and 5th: 1 Seeker + 6-month plan (no cash). KYC before payout. 87 submissions at time of reading.

Eligibility: individuals and teams worldwide, subject to Superteam Earn terms and CoinGecko's excluded-countries list. Built during the hackathon. One project, one track.

### Submission requirements
- [ ] Start from the official template: `npx solana-mobile@latest create` (https://templates.solanamobile.com)
- [ ] Native Android app (Expo, React Native or Kotlin). Wrapped web apps and PWAs are not accepted.
- [ ] Working wallet flow: connect **and** sign through Mobile Wallet Adapter or Seeker Connect. Judges install the APK and run it.
- [ ] CoinGecko API at the core, attributed wherever data is shown (https://brand.coingecko.com/resources/attribution-guide)
- [ ] API key kept out of the APK: proxy or backend we control. Never committed.
- [ ] Works against devnet or mainnet.
- [ ] Public GitHub repo
- [ ] Installable APK linked from the README
- [ ] Demo video, 3 minutes maximum
- [ ] README: setup steps, `.env.example`, "How CoinGecko API is used", "How Solana Mobile is used", 2–4 screenshots or GIFs

### Judging
Usefulness ("would someone use it next week?"); CoinGecko data at work; execution (APK installs, connect and sign works); Solana integration; design and demo. Track lens: does it only make sense on a phone. Bonus for Seeker-specific features (SKR, Seeker Genesis Token, dApp Store readiness).

### Disqualifiers
Web app or PWA; wallet flow failing on install; claimed integrations not in the code; **a template with a new skin**; slides without a working build; leaked keys; fabricated results; one project in several tracks.

## Implications for us
- "A recipe with a new skin won't be considered" applies to both the Solana Mobile template and the Builder Kit reference build. Our research engine, challenge flow and paper simulator must be substantively our own.
- The mobile-specific feature (opt-in watchlist notification) matters for the track lens, not just for V4.
- The wallet connect + sign flow is tested by judges on a fresh install. It is a release blocker.

## API access (from founder email)
- Plan: Analyst, until 2026-12-31. REST and WebSocket included; webhooks not included.
- Base URL `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`.

## Tooling suggested by the listing (not installed; A0 decision pending need)
- `npx skills add solana-mobile/solana-mobile-skills -g -y`, `npx skills add coingecko/skills -g -y` (global installs; inspect first)
- CoinGecko MCP `https://mcp.pro-api.coingecko.com/mcp`, docs MCP `https://docs.coingecko.com/mcp`
- Fake Wallet: https://github.com/solana-mobile/mobile-wallet-adapter/releases

## Product framing for judges (ADR 0003, 2026-12-10)
- tradefolio.fi shows live signals for SOL, BTC and ETH, built from CoinGecko hourly data, each with its historical evidence and a live forward track record. Users may swap spot (SOL↔USDC) from their own wallet inside the app via Jupiter on mainnet, signing every transaction in their wallet through Mobile Wallet Adapter (ADR 0004); futures are view-only. tradefolio.fi holds no keys or funds and never trades automatically. Paper trading stays available.
- CoinGecko is the core: hourly OHLC history (evaluation, challenges, indicator context), hourly ingest (signals), live quotes (charts).
- Solana Mobile: Mobile Wallet Adapter connect, Sign In With Solana and user-signed swap transactions (proven on a Samsung with Phantom and on the emulator with Fake Wallet), opt-in local signal notifications.
- Expect the question "is this financial advice?": the answer and the on-screen notices are in ADR 0003 §7–§8.
