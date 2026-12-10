# ADR 0004 — In-app spot swap from the connected wallet; futures view-only

**Status: DIRECTION SET by the founder, 2026-12-10 ~08:45 UTC.** Founder's words, in substance: people connect a wallet and, based on the indicators, place a trade in their connected wallet from inside the app through a simple swap for spot; futures can only be viewed in the app. Test on the founder's Samsung, not the desktop emulator. **A0 defaults** are marked; the founder may override them.

This supersedes the "tradefolio.fi never executes a trade" lines of ADR 0003 §1 and the V4 "no real-money trading" rule, for spot swaps only. Everything else in ADR 0003 (signal definition, evidence grades, wording) stands.

## 1. What the app does and does not do

| | Decision |
|---|---|
| Spot | The user can swap from a signal card or the market screen. The app gets a route and an unsigned transaction from Jupiter, the user reviews it, **signs in their own wallet** (Phantom, Solflare, Seed Vault) through Mobile Wallet Adapter, and Jupiter lands it. |
| Custody | None. tradefolio.fi never holds keys or funds, never signs, never gets token approvals or delegated authority. Each swap is one transaction the user approves in the wallet. |
| Automation | None. No auto-trading, no one-tap trade from a notification, no "copy signal" execution. Every swap starts with the user opening the review screen. |
| Fees | **A0 default: no tradefolio.fi platform fee.** Jupiter's own fees and network fees are shown. Charging a fee would make tradefolio.fi a party to the trade and needs a separate founder decision. |
| Futures | **View-only**: the connected wallet's open perp positions shown read-only. No futures trading, leverage or order entry in the app. P1, after spot works. |
| Network | Swaps are **Solana mainnet** (Jupiter has no devnet). Sign-in and signatures work on mainnet too. The app's wallet cluster becomes mainnet; devnet stays available in a developer setting. |

## 2. Assets

- **P0: SOL ↔ USDC.** Native SOL and native USDC (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`), the deepest Solana pair and the one our signals measure most directly.
- **P1, A0 default: BTC and ETH via wrapped tokens on Solana** (for example cbBTC and Wormhole ETH), only after their mints are checked against Jupiter's verified list. They are not native BTC or ETH: they carry bridge or issuer risk and their price can differ from CoinGecko's aggregated BTC/USD and ETH/USD, which the signals use. The swap screen says so in one line.
- Mints are an allow-list compiled into the app and checked again before signing. The app never swaps a token it has not listed.

## 3. Swap flow (Jupiter Swap V2, verified in Jupiter's docs, 2026-12-10)

1. **Quote:** `GET https://api.jup.ag/swap/v2/order` with input mint, output mint, amount and `taker` = the connected wallet address (without `taker` it returns a quote only).
2. **Review screen** (§4).
3. **Sign:** pass the base64 transaction from the order to MWA `signTransactions`. The user approves in the wallet. The app checks before asking: fee payer = the user, only allow-listed mints, the transaction's message has not been modified since the order.
4. **Execute:** `POST https://api.jup.ag/swap/v2/execute` with `signedTransaction` and `requestId`. Show status, then the transaction signature with an explorer link.
5. **Failure paths with plain messages:** user declined in wallet, quote expired, slippage exceeded, insufficient SOL for fees, network error, wallet on the wrong network.

**Access, A0 default:** the app calls Jupiter directly without an API key (Jupiter allows keyless use at 0.5 requests per second). That is enough for one person's swaps and keeps any key out of the APK. If limits bite, the founder creates a free Jupiter developer key (1 request per second, no cost) and the backend proxies quotes; that needs founder approval because it creates an account. Paid Jupiter plans start at $25/month: not without approval.

## 4. Review screen (the UX that protects the user)

- You pay / You receive, with **minimum received** after slippage.
- Price impact, route summary, Jupiter fee and estimated network fee, all in USD as well.
- Slippage: Jupiter's automatic setting by default; manual override capped at 1%.
- Price impact above 1% shows a warning; above 5% the swap button is disabled.
- The signal it came from, with its evidence grade and the ADR 0003 notice. If the rule's grade is "No edge after costs", that is stated above the swap button in plain words.
- Quote age; a quote older than 30 seconds is refreshed before signing.
- Amount presets based on the wallet's balance (25% / 50% / max minus fee reserve), never on the signal.
- One-line risk notice: "You are swapping real funds from your wallet. tradefolio.fi does not hold your funds and cannot reverse a swap."

## 5. Icons and visual language

Icons follow the landing page's brand: thin, rounded, outline-style UI icons.
- **UI icons:** an MIT- or ISC-licensed set rendered with the already-installed `react-native-svg`: Lucide (ISC) or Phosphor (MIT), one set only, matching stroke weight to the landing page. **A0 default: vendor only the SVGs actually used into `mobile/src/assets/icons/` with the licence file, rather than adding an icon npm package.** This avoids supply-chain risk; icon packages have been targets of npm compromises.
- **Coin marks:** SOL, BTC, ETH, USDC from the CC0 `cryptocurrency-icons` set (verify the repo's LICENSE file) or the logo URLs CoinGecko's API returns, with attribution. No exchange or wallet brand marks anywhere except the wallet's own name returned by MWA.
- A7 verifies each licence from the project's own LICENSE file and lists it in `docs/UX_SPEC.md`.

## 6. Testing on the founder's Samsung

- All app testing moves to the Samsung (SM-S711B, Android 16) over USB; the emulator is retired.
- **Before any tap, swipe or screenshot**, the tester checks that the foreground app is `fi.tradefolio.app` (or the home launcher, to start it). If another app is in front, the founder is using the phone: wait, never capture.
- **Nobody but the founder approves anything in a wallet.** Agents may open the wallet request; the founder approves or rejects.
- **Agents never execute a real swap.** A0's safety rules forbid it even with permission. Agents test everything up to the review screen and the wallet's approval sheet (quote, route, transaction build, error paths); **the founder performs any real swap personally**, with a small amount, when the founder chooses. That run is recorded as founder-executed.

## 7. Risks the founder should know

- **Real money.** Bugs now cost users funds. Codex runs a security review of the swap code (transaction checks, mint allow-list, amounts, error paths) before any release build, and A0 does not ship the swap without it.
- **Regulation (not legal advice).** Signals plus an in-app swap moves tradefolio.fi closer to a trading front end. Rules differ by country. Get advice before a public launch; keep it to the hackathon demo until then.
- **Scope and time.** Swap adds roughly a day of build and review. If the schedule slips, the order is: signals and charts first, swap second, futures view last; swap is cut before signals are.
- **Hackathon fit:** good. A real MWA transaction is a strong Solana Mobile use; CoinGecko stays at the core for signals and charts.

## 8. Work this creates

| Task | Owner | Notes |
|---|---|---|
| T-A7-03 addendum 2 | A7 Opus (running) | icons (§5), swap review screen and states, futures view-only screen design; device testing per §6 |
| T-A5-03 | A5 Sonnet high | Jupiter Swap V2 client, MWA `signTransactions`, mint allow-list, checks, error paths, tests with recorded Jupiter responses |
| T-A6-03 | A6 Codex | security review of T-A5-03 before release |
| T-A5-04 (P1) | A5 Sonnet | futures view-only: confirm a working read-only source (Jupiter Portfolio `/positions/{address}` is beta; Drift via an indexer) before building |

## Amendment (2026-12-10 ~11:08 UTC, founder decision)
After two security reviews (T-A6-03 FAIL, T-A6-03b FAIL: remaining trust-boundary gaps in lookup-table resolution, terminal-state evidence and the Android transport; Jupiter docs now list an API key as required), **the hackathon build ships with the in-app swap switched off** (`EXPO_PUBLIC_SWAP_ENABLED` unset; screen shows "In-app swap is in security review. Coming soon."). No further swap work before the deadline. The code, tests and reviews stay in the repo. B01 (off-state pending reconcile) is reachable only if a pending record exists, which an off build cannot create; it is still to be fixed before any future enablement.
