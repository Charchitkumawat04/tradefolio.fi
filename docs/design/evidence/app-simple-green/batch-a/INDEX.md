# T-DT-07 batch A: after-screenshots (green, simple)

Emulator `emulator-5554` (1344×2992, 480 dpi, so 448×997 dp), development build of 0.2.0 on Metro, live API (`tradefolio-api.tradefolio-backend.workers.dev`), 13 Dec 2026 between 05:25 and 05:34 local. Every picture was looked at. The round grey gear at the top right is the Expo development menu button: it exists only in a development build and covers the freshness line in every picture.

| File | Screen and state | What to look at |
|---|---|---|
| `01-discover-top.png` | Discover, first view, All | AppBar and freshness line; pill chips without "/ USD"; five SignalRows, newest first (§2.1): logo, ticker and time; the claim; GradeLine; the short notice. No card, pill, bar or chevron. The summary and timing line now sit after the rows. |
| `02-discover-markets-foot.png` | Discover, scrolled to the foot | The summary and timing line at the end of the feed; "Markets" with three Rows (32 dp logo, name and ticker, price and 24h change, chevron); the full notice once; the index sentence; "How we test" as its own 48 dp link; CoinGecko attribution. |
| `03-discover-filter-sol.png` | Discover, SOL selected, no SOL signals | The feed state "No reliable setup right now" (icon inline, no tile) with one "Practise on history"; "No setups right now" below it without a second button; one market row. |
| `04-evidence-top.png` | Evidence, ETH 12 Dec 15:00, Plan 1, first view | Logo, ticker and date with year; claim in `claimLarge`; GradeLine; "Checked on 2,781 past cases, 2020–2025."; short notice; Plan 1 / Plan 2; the chart with no heading or instructions above it; band sentence under it; Target, Entry and Stop rows. |
| `06-evidence-more-ended.png` | Evidence, scrolled to the foot, signal over | Time limit, What happened; the levels sentence; "More" with four closed Disclosures ("How this plan did before" shows "2,781 cases"); "This signal is over" with no button (PO-5); full notice; chart attribution. |
| `07-evidence-past-open.png` | "How this plan did before" open | Three labelled ink bars (Target first 34%, Stop first 62%, Timeout 4%), the count and period with "not a probability", "Long only · 1× · Fees and slippage modelled", then the existing past-results rows. |
| `08-evidence-context-open.png` | "Market context" open | The existing descriptive indicators, unchanged. |
| `09-evidence-live-open.png` | "Live record" open | The result in R after costs, the record explanation, the resolved row and the record hash. |
| `10-evidence-chartkey-open.png` | "Chart key" open | The touch instructions moved here from above the chart; the swatches (target in brand green). |
| `11-evidence-plan2.png` | Evidence, Plan 2 selected | Plan 2 levels on the chart; the paper bar "Paper-trade plan 2" with the sign-in sentence (open plan 2 is not over at capture time). |
| `12-coin-chart-btc.png` | Coin chart, BTC, 3D | Green tokens on the existing chart screen; candles in `chartUp` and `chartDown`. Layout unchanged (not in this batch). |
| `13-how-we-test.png` | How we test | Green tokens; layout unchanged. |
| `14-play.png` | Play, Challenges | Green tokens; layout unchanged (T-DT-08). |
| `16-profile.png` | Profile, signed out | Green tokens; layout unchanged (T-DT-09). |
| `17-profile-scrolled.png` | Profile, foot | "tradefolio.fi v0.2.0 · paper trading by default". |
| `18-discover-offline-cached.png` | Discover, Wi-Fi and data off, pull to refresh | The cached feed stays and the refresh spinner shows at the top. No offline banner appears while cached data is shown; that is the behaviour before this task too. |
| `19-discover-offline-cached-markets.png` | The same, scrolled | Cached markets and prices stay. |

**Not captured:** the SignalRow-shaped loading skeleton (the cached feed is drawn before a frame can be taken, on ten tries), and the stale state (the data was fresh). Both use the same components as the captured states. The open-plan paper bar is in `11` (Plan 2 was still open).

**First-view words** (text outside the chart; counted from the view hierarchy inside a 390×844 phone's content area, that is the top 764 dp above the tab bar):
- Evidence: 57 (60 counted, of which "Charting by TradingView" is inside the chart). Budget 60.
- Discover: 115. Budget 90. Each row is 22 or 23 words, the same as the mock; the mock shows three signals, and the live feed has five. The emulator is 448 dp wide, so no claim wraps, and more than four rows fit above 764 dp. The mock counts 87 for three. SIMPLIFY.md section 1 explains why Discover cannot reach 60 with the notice on every row.
