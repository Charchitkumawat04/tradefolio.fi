# tradefolio.fi mobile: UX spec

Owner: A7 (design lead). Task: T-A7-03 with addenda 1 (ADR 0003, live signals) and 2 (ADR 0004, in-app spot swap). Written 2026-12-10 UTC.
Source of truth for values: `mobile/src/theme/tokens.ts` (product screens) and `mobile/src/global.css` (HeroUI Native variables). Both trace back to `design/tokens.json` and `web/src/main.css` (the approved landing page).

## 1. Token mapping

### 1.1 Colour

| Token (`tokens.ts`) | Value | Landing source | HeroUI variable (`global.css`) | Use |
|---|---|---|---|---|
| `ink` | `#0B2A22` | body text | `--foreground`, `--*-foreground` | Primary text, icons |
| `inkMuted` | `#5F706A` | secondary text | `--muted` | Secondary text (AA on white and on `page`) |
| `brand` | `#0E5C48` | brand green | `--accent`, `--link` | Primary actions, selected states, icons |
| `brand600` / `brand700` | `#17735A` / `#0D4F3E` | button gradient | – | Primary button gradient |
| `brand400` / `brand300` | `#4FA889` / `#8CC9B3` | hero gradient mid-tones | – | Chart area fills, dots |
| `mint100` | `#E2F1EA` | mint chips | – | Evidence-qualified badge, success tints |
| `grey50` / `grey100` | `#EDF0EF` / `#E4EAE8` | neutral chips | `--default`, `--surface-tertiary` | Neutral badges ("No edge", "Insufficient evidence") |
| `amber` / `amberInk` / `amberTint` | `#FFB86B` / `#8A4B00` / `#FFF3E4` | hypothesis accent | `--warning` | Fixture labels, pending, stale, warnings |
| `coral` / `coralInk` / `coralTint` | `#FF7A66` / `#A8321F` / `#FFEDEA` | loss accent | `--danger` = coralInk | Stop levels, danger notices (text uses `coralInk` for AA) |
| `live` | `#1B8F6D` | live dot | `--success`, `--focus` | Live dot, freshness |
| `page` | `#F5FAF7` | panel gradient top | `--surface-secondary` | Screen top tint |
| `hairline` / `hairlineStrong` | ink at 8% / 14% | card borders | `--border` / `--separator` | Borders, dividers |
| `up` / `down` / `flat` (app) | `#1B8F6D` / `#E0604C` / `#8A9893` | – | – | Candles and change badges. Always paired with an arrow icon and a signed number, never colour alone |

### 1.2 Gradients
`hero`, `panel`, `cta`, `tile`, `button`, `buttonDark` are copied stop for stop from the landing page. Two are app-only:
- `welcome` is the hero gradient stopped before it turns white, so white buttons keep contrast across the full-screen onboarding.
- `page` is the soft tint behind each screen's header.

All gradients render through `src/ui/gradient.tsx` (react-native-svg, sized from `onLayout`, ids sanitised because Android SVG gradient ids are global).

### 1.3 Type

| Role (`T variant`) | Family | Size / line | Landing equivalent |
|---|---|---|---|
| `display` | General Sans Semibold | 34 / 38, tracking −3.5% | h1 |
| `title` | General Sans Semibold | 26 / 30, tracking −3% | h2 |
| `serif` | Instrument Serif Italic | 30 / 34 (or inherits the line it accents) | the italic accent words ("*trading edge.*") |
| `cardTitle` | General Sans Semibold | 19 / 23 | card titles |
| `price` / `priceSmall` | General Sans Semibold | 36 / 40 and 22 / 26 | price displays |
| `lead` / `body` | Inter Regular | 16 / 24 and 15 / 22 | body copy |
| `bodyStrong` / `small` / `micro` / `button` | Inter Medium | 15 / 22, 13 / 18, 11.5 / 15, 15 / 20 | labels, captions |
| `eyebrow` / `mono` | Geist Mono Medium (eyebrow uppercase, +0.92 tracking) | 11.5 / 15 and 12.5 / 16 | eyebrows, data labels |

Every `T` uses `tabular-nums`. Font scaling is allowed, capped by `maxFontSizeMultiplier` at 1.4 for display and price text and 1.8 for everything else.

### 1.4 Shape, space, elevation, motion
- Radius: `pill` 100, `card` 26, `cardSmall` 16, `tile` 12, `chip` 6, `nav` 22, `sheet` 32 (app). HeroUI `--radius` is 0.75 rem (12 px).
- Space: gutter 20, card padding 18, section gap 28.
- Shadows: `card` (elevation 2), `float` (8), `button` (3). Android renders only `elevation`. Gradient buttons sit on a solid base colour, so no grey halo shows.
- Motion: reveals are 420 ms with a 60 ms stagger. No looping animation except the live dot. Reduced-motion review is still open (§7).

### 1.5 Icons
- UI icons: **Lucide**, vendored from `lucide-static@1.80.0`. 59 SVGs live in `mobile/src/assets/icons/lucide/` and are compiled into `src/ui/icons.generated.ts` by `scripts/gen-icons.js`.
- Rendering: `react-native-svg`'s `SvgXml`. Stroke is 1.6 on a 24-unit grid with round caps and joins, matching the landing's `.ic` rule (`stroke-width: 1.6; stroke-linecap: round`). Icons of 13 px and below use 2.0, as the landing's 12 px hypothesis icons do.
- Why Lucide over Phosphor: the landing's own icons are 24-grid, 1.6–2 px round-cap outlines, which is Lucide's native geometry. Phosphor's regular weight is a 256-grid with a different terminal shape and would need re-weighting.
- No icon npm package is installed (ADR 0004 §5). `@expo/vector-icons` is still used by the untouched template wallet screens only.
- Coin marks: `cryptocurrency-icons@0.18.1`, colour SVGs for SOL, BTC, ETH and USDC in `mobile/src/assets/icons/coins/`, rendered by `src/ui/coin.tsx`. They are decorative; the asset name is always shown as text beside them.
- No exchange or wallet brand marks appear anywhere.

## 2. Licences

Each licence below was checked against the project's own LICENSE file on 2026-12-10.

| Asset | Version | Licence | How it ships |
|---|---|---|---|
| General Sans (Indian Type Foundry, Fontshare) | Medium, Semibold OTF | ITF Free Font Licence (FFL) | Fetched at install time by `scripts/fetch-general-sans.sh` into `assets/fonts/licensed/`, git-ignored, embedded unmodified in the APK |
| Instrument Serif | `@expo-google-fonts/instrument-serif@0.4.1` | OFL-1.1 (fonts), MIT (package) | npm, exact pin |
| Inter | `@expo-google-fonts/inter@0.4.2` | OFL-1.1 / MIT | npm, exact pin |
| Geist Mono | `@expo-google-fonts/geist-mono@0.4.3` | OFL-1.1 / MIT | npm, exact pin |
| Lucide icons | `lucide-static@1.80.0` (published 2026-11-25) | ISC; `LICENSE` copied verbatim into `src/assets/icons/lucide/` | Vendored SVGs, unmodified |
| Coin marks | `cryptocurrency-icons@0.18.1` | CC0-1.0; `LICENSE.md` copied verbatim into `src/assets/icons/coins/` | Vendored SVGs, unmodified |
| TradingView Lightweight Charts | `lightweight-charts@5.3.0` (published 2026-11-10) | Apache-2.0; `LICENSE` from the package and `NOTICE` from the GitHub tag `v5.3.0`, both in `src/assets/chart/` | Vendored standalone build, inlined into the chart WebView by `scripts/gen-chart.js`; `attributionLogo` kept on; NOTICE shown in Profile → Licences |
| react-native-webview | 14.0.1 (Expo SDK 58 pin) | MIT | npm, used only by the chart |
| HeroUI Native | 1.1.2 | Apache-2.0 | npm (template) |
| Uniwind | 1.14.1 | MIT | npm (template) |
| react-native-svg | 15.16.0 | MIT | npm (template) |

The General Sans terms that decide how it ships (FFL text in the Fontshare download, `License/FFL.txt`):
- §01: "You may embed the Font Software in mobile or desktop applications and digital documents for the uses permitted under this License."
- §02: "You may not modify, … or otherwise alter the Font Software … This includes modifying or replacing glyphs, subsetting, format conversion…"
- §02: "…may not … be distributed … This includes distributing the Font Software through another font website, font library, marketplace, repository, download service…"
- §02: "nothing in this Section 02 restricts the self-hosting, embedding or other use of the Font Software by the Licensee for the Licensee's own websites, applications…"

What this means in practice:
- The files are never committed.
- They are copied byte for byte, with no subsetting or conversion.
- Fresh checkouts must run `npm install` (postinstall) or `npm run fonts` before bundling.

## 3. Navigation

Exactly three tabs, each with a nested stack (expo-router, `src/app/(tabs)/`):

| Tab | Root | Nested screens |
|---|---|---|
| Discover (compass) | Signal feed + market charts | `market/[id]`, `signal/[id]`, `swap` |
| Play (circle-play) | Challenges / Paper portfolio | – |
| Profile (user) | Wallet, settings, connections, about | `methodology`, `futures`, `wallet-actions`, `activity`, `cluster` |

`/onboarding` sits outside the tabs. The tabs layout redirects there until the user is onboarded. "Clear local data" returns the user to it.

## 4. Component inventory (`src/ui`, `src/features`)

| Component | File | Notes |
|---|---|---|
| `T` | `ui/text.tsx` | All text; variants as in §1.3 |
| `Gradient` | `ui/gradient.tsx` | SVG linear plus optional radial glow |
| `Icon`, `CoinMark` | `ui/primitives.tsx`, `ui/coin.tsx` | Lucide / CC0 coin marks, hidden from screen readers |
| `Card`, `PressableCard`, `IconTile` | `ui/primitives.tsx` | Tones white / tint / mint; `dashed` marks fixtures |
| `Button` | `ui/primitives.tsx` | primary / dark / light / ghost; min height 50; loading and disabled states |
| `Chip`, `Segmented`, `Tag`, `LiveDot`, `Eyebrow` | `ui/primitives.tsx` | Chips and segments expose `selected` to accessibility |
| `Screen`, `PageHeader`, `SectionHead`, `Row`, `Divider` | `ui/primitives.tsx` | Safe area, status-bar scrim, page tint |
| `Notice`, `Attribution`, `Skeleton` | `ui/primitives.tsx` | Notice tones: info / warning / danger |
| `TvChart` | `features/charts/tv/*` | Full market and signal chart (ADR 0005): Lightweight Charts in a WebView with no network access (inline document, CSP `default-src 'none'`, navigation blocked; the attribution link opens in the system browser). Brand theme, Geist Mono axis, UTC ticks, pan/pinch, accessible OHLC readout and text summary outside the canvas |
| Rule lines | `features/charts/rule-lines.ts` | Prior 24h/72h high and 72h/168h mean, computed with `packages/engine` (`highestHigh`, `sma`) imported read-only through a Metro resolver |
| Overlays | `features/charts/tv/overlays.ts` | Plan lines (entry, stop, target), 24 h limit box; **fixture** past-trigger band (p10/p50/p90, labelled "Not a forecast") and **fixture** past-trigger markers |
| `CandleChart` | `features/charts/candle-chart.tsx` | SVG candles, kept for the Play challenge (hidden-future zone and reveal) |
| `Sparkline` | `features/charts/sparkline.tsx` | Market-card mini chart |
| `MarketCard`, `ChangeBadge`, `FreshnessPill` | `features/discover/*` | Real data; stale tag when the API marks the market or quote `stale` |
| `SignalCard`, `GradeBadge`, `SwapEntry` | `features/signals/signal-card.tsx` | ADR 0003 §2 card: grade badge always visible, plan cells, outcome bar with sample, trigger time, notice |
| `SignalFeed`, `SignalScreen` | `features/signals/*` | Feed (Triggers / Quiet / Stale) and detail (grade explanation, plan ladder, history, indicator percentiles, forward record) |
| `OutcomeBar` | `features/discover/setup-feed.tsx` | TP first / SL first / timeout as observed fractions with icons |
| `ChallengeCard`, `RevealPanel` | `features/play/challenge-card.tsx` | `/v1/challenges/next` and `/reveal` |
| `SwapScreen` | `features/swap/swap-screen.tsx` | ADR 0004 §4 review and states (fixture) |
| `FuturesScreen` | `features/profile/futures-screen.tsx` | View-only, empty state |

## 5. Screens and states

| Screen | States designed | Data |
|---|---|---|
| Onboarding welcome → challenge → asset prefs | Skip on every step; challenge before and after reveal | Real (`/v1/quote`, challenges) |
| Discover | Loading skeletons, live, stale, API unreachable; signal feed: triggers, quiet hour, stale feed | Markets and charts real. **Signals are fixtures** (dashed cards, "Fixture" tags) until `/v1/signals` v0.3 ships |
| Market chart (SOL, BTC, ETH) | Lightweight Charts; 1D / 3D / 1W / 3W visible window over 500 fetched bars; live-quote line; stale; rule-line overlay (real); past-trigger markers (fixture); accessible summary | Real candles and rule lines |
| Signal detail | Four evidence grades; pending (no outcomes); fixture notice; chart with plan lines, 24 h box, rule line, past-trigger band and markers | Signal, band and markers are fixtures; candles and rule line are real |
| Licences | TradingView NOTICE verbatim, plus each licence in §2 | Static |
| Swap review | Ready, quoting, quote expired, waiting for wallet, declined, failed (slippage), success with explorer link, price impact over 1% (warning) and over 5% (button disabled) | Fixture; no Jupiter call |
| Play | Challenges; challenge unavailable (404) with Start over; error; paper portfolio empty state ("Not available yet") | Real / empty |
| Profile | Wallet connected / not connected; settings; signal notifications (UI only, evidence-qualified only by default); futures entry; "Connect your trading apps · Coming soon" (disabled generic categories); Premium "Planned"; Methodology; Clear local data | Local |
| Futures (view-only) | Empty ("No open futures positions found for this wallet"); example row (fixture); no wallet | Fixture |

## 5.1 Chart overlay honesty (ADR 0005 §3)
- No forecast is drawn. The band is labelled on the canvas ("NOT A FORECAST") and in full under the chart: "How price moved after past triggers of this rule (n = …, 2020–2025). Not a forecast." Until `forward_band` exists, n reads "fixture".
- On a fixture signal, the plan is anchored to the latest completed bar so the layout reads as a live signal would. The chart says so in amber text.
- Completed candles are never modified. The live quote is a dashed price line labelled "Live", not a forming candle.

## 6. Copy rules applied
- "Prediction", "guaranteed" and "win rate" do not appear. Outcome mixes always show the sample ("200 trades, 150 non-overlapping") and are labelled "observed fractions, not a probability".
- Every signal card and signal detail carries: "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps."
- "Paper trading only" is replaced with "No trading happens in tradefolio.fi. Paper trades are virtual." (ADR 0003 §7).
  - On the swap screens, which ADR 0004 adds, the risk line reads instead: "You are swapping real funds from your wallet. tradefolio.fi does not hold your funds and cannot reverse a swap."
  - Copy conflict for A0: once swap ships, "No trading happens in tradefolio.fi" is no longer literally true for spot. I left it in place on Discover, onboarding and methodology because ADR 0004 §1 keeps ADR 0003's wording "for everything else". A0 or the founder should pick the replacement line (§7).
- A "No edge after costs" grade is neutral grey and sorted last. It is never styled as a winner, and the swap review states it in plain words above the button.
- The swap amount presets come from the wallet balance, never from the signal.

## 7. Open items
- Dark theme not designed. The app is light-only (`userInterfaceStyle: light`).
- Reduced-motion and 200% font-size passes are not yet done. Haptics are not added.
- The app icon and splash still use the template art, recoloured.
- Copy decision for A0: what replaces "No trading happens in tradefolio.fi" once the spot swap is live.
- The wallet cluster still defaults to devnet. ADR 0004 moves it to mainnet; that is T-A5-03.
