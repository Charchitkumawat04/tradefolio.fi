# App "before" screenshots: tradefolio.fi v0.1.3

Task T-DT-02 (EL). These are the app as shipped in release build `5a56520`, before the design transformation.

- **Build:** `dist/tradefolio-fi-5a56520-signed.apk` from the main checkout, unchanged. SHA-256 `ad80a110c9291e27fcfb325f1dd021a65b0773e0bf7fe728885d226356320dc8`. The APK pulled back from the emulator after install has the same hash. Nothing was rebuilt.
- **Device:** Android emulator AVD `tradefolio-seeker`, run headless (`-no-window`), serial `emulator-5554`, 1344 × 2992 px. No physical device was used.
- **Data:** live, from the production backend. Every file here comes from one clean run of all eight flows, 2026-12-13 about 06:00–06:12 UTC. Prices, triggers and challenge moments are whatever the server returned then. The emulator's status-bar clock shows IST (UTC+5:30), so 11:36 on screen is 06:06 UTC.
- **Session:** always signed out (guest). No wallet was connected and nothing was signed.

## Reproduce

From the repo root, with the emulator running as `emulator-5554`:

```sh
bash qa/maestro/app-before/run.sh                                        # all flows, in order
bash qa/maestro/app-before/run.sh qa/maestro/app-before/05-play.yaml     # one flow
```

`run.sh` pins every command to `emulator-5554` and copies each flow's screenshots into this folder. Flow 01 clears app data and does onboarding; every later flow needs that onboarded state. Flow 07 slows the emulator network while it runs, and flow 08 switches airplane mode on and off again.

File names give the order: the first two digits are the screen group, and `-pN` is the page when the screen is scrolled top to bottom (about half a screen per step, so consecutive pages overlap).

## Index

### Onboarding (flow `01-onboarding.yaml`, fresh app data)

| File | Screen and state | How it was reached |
|---|---|---|
| `01-welcome.png` | Welcome: live prices, headline, "Try a real history challenge" | Launch with cleared app data |
| `02-challenge.png` | Onboarding challenge "Up or down? You decide." before answering | Welcome → "Try a real history challenge" |
| `03-reveal-top.png` | Challenge revealed after answering Up: result, cut-off, bullet facts | Challenge → "Up" |
| `04-reveal-bottom.png` | The same reveal scrolled toward "Go to Discover". In this run it is byte-identical to `03-…`: the reveal could not scroll further, and "Go to Discover" sits at the bottom edge under "Next challenge". In an earlier run with a different challenge it scrolled. | Scroll down; the flow then taps "Go to Discover", which finishes onboarding |

### Discover (flow `02-discover.yaml`)

| File | Screen and state | How it was reached |
|---|---|---|
| `10-discover-all-p1.png` … `p4.png` | Discover, filter "All": live signal cards, then Market charts and footer (p4 is the bottom) | Launch (onboarded); scroll |
| `11-discover-sol-p1.png`, `p2.png` | Filter "SOL / USD": empty states "No reliable setup right now" and "No setups right now" | Tap "SOL / USD" chip |
| `12-discover-btc-p1.png`, `p2.png` | Filter "BTC / USD" | Tap "BTC / USD" chip |
| `13-discover-eth-p1.png`, `p2.png` | Filter "ETH / USD" | Tap "ETH / USD" chip |

### Signal detail (flows `03-signal-detail.yaml`, `04-signal-noedge-market.yaml`)

| File | Screen and state | How it was reached |
|---|---|---|
| `20-signal-closed-p1.png` … `p3.png` | Signal detail of the first card under "All" (BTC, "Not enough history to judge"), every expandable row closed, top to bottom | Discover → first "… see details" |
| `21-signal-open-p01.png` … `p05.png` | The same signal with every expandable row open: Chart key, How this plan did before, Market context, Live record; top to bottom (p05 is the bottom, with the paper-trade card, chart and Practise buttons) | Tap each row title |
| `22-signal-plan2-p1.png`, `p2.png` | The same signal on the "Plan 2" tab | Tap "Plan 2" |
| `23-signal-noedge-p1.png` … `p3.png` | First ETH signal, a "Rule triggered · No edge after costs" case, rows closed | Discover → "ETH / USD" → first "… see details" |

### Market chart (flow `04-signal-noedge-market.yaml`)

| File | Screen and state | How it was reached |
|---|---|---|
| `30-market-eth-p1.png`, `p2.png` | ETH market screen, range 3D, overlay None: price, chart, Last 72 hours, Data and freshness | ETH signal detail → "ETH chart" |
| `32-market-eth-range-1d.png`, `-1w.png`, `-3w.png` | The same chart on ranges 1D, 1W and 3W | Tap the range tab |
| `33-market-eth-overlay-24h-high.png`, `-72h-high.png`, `-72h-mean.png`, `-168h-mean.png` | Range 3D with each rule-line overlay | Tap the overlay chip (the row is scrolled left for "168h mean") |
| `31-market-sol-p1.png` | SOL market screen | Discover "All" → tap the "Solana" market card |

### Play (flow `05-play.yaml`)

| File | Screen and state | How it was reached |
|---|---|---|
| `40-play-challenge-p1.png` | Play, "Challenges" tab, a question (fits one screen) | Tab bar → Play |
| `41-play-reveal-p1.png` | The challenge revealed after answering Down | Tap "Down" |
| `42-play-skipped-p1.png` | The next challenge, revealed after "Skip this one" | "Next challenge" → "Skip this one" |
| `43-play-paper-signed-out-p1.png`, `p2.png` | "Paper portfolio" tab signed out: intro card, "Sign in with Solana" panel with "Connect wallet", "How a paper trade moves" | Tap "Paper portfolio" |

### Profile (flow `06-profile.yaml`)

| File | Screen and state | How it was reached |
|---|---|---|
| `50-profile-p1.png`, `p2.png` | Profile signed out (guest): connect card, Your settings, Not in this build, About the data, version footer | Tab bar → Profile |
| `51-profile-sol-hidden.png` | Asset toggle with SOL switched off (switched back on straight after) | Tap the "SOL / USD" asset chip |
| `52-roadmap.png` | Roadmap | Profile → Roadmap |
| `53-methodology-p1.png`, `p2.png` | Methodology & limitations | Profile → Methodology & limitations |
| `54-licences-p1.png`, `p2.png` | Licences | Profile → Licences |
| `55-dialog-clear-local-data.png` | Dialog "Clear local data?" with Cancel and Clear (Cancel was pressed) | Profile → Clear local data |
| `56-swap-unavailable.png` | Swap screen with the kill switch off: "Swap unavailable · In-app swap is in security review. Coming soon." | Deep link `tradefolio://discover/swap?market=SOL-USD-1H` (the only allowlisted outside link) |

### Loading (flow `07-loading.yaml`, emulator network slowed to GPRS delay and GSM speed)

| File | Screen and state | How it was reached |
|---|---|---|
| `60-loading-discover.png` | Discover skeletons while the signal feed loads | Launch |
| `61-loading-play-challenge.png` | Play challenge-card skeleton | Tab bar → Play straight away |

### Offline and recovery (flow `08-offline.yaml`, emulator airplane mode)

| File | Screen and state | How it was reached |
|---|---|---|
| `70-offline-discover-p1.png`, `p2.png` | Discover offline: "Tested-rule summary unavailable", "Signals unavailable", "Market data unavailable", each with Retry | Airplane mode on → launch |
| `71-offline-play-challenge.png` | Play offline: "Challenge unavailable" with Retry | Tab bar → Play |
| `72-offline-play-paper.png` | Paper portfolio offline (signed out, so it shows the sign-in panel and needs no network) | Tap "Paper portfolio" |
| `73-offline-profile.png` | Profile offline | Tab bar → Profile |
| `74-online-recovered.png` | Discover after airplane mode is switched off: signals load again | Airplane mode off → Discover (Retry if still shown) |

## Not captured, and why

| State | Reason |
|---|---|
| Signed in: Profile with a connected wallet, the wallet rows, **Activity** (`/profile/activity`), signed-in paper portfolio (cash, orders, positions) | Needs a wallet connection. T-DT-02 forbids connecting a wallet or signing. The emulator has the Solana MWA test wallet (`com.solana.mobilewalletadapter.fakewallet`) installed, so "Connect wallet" was never pressed. Activity has no route from a signed-out Profile, and the deep-link allowlist sends `/profile/activity` to Discover. |
| Dialogs "Reset paper portfolio?", "Cancel this paper order?" / "Close this paper position?", "Stop tracking this order?" | Each needs a signed-in paper portfolio, and the last three need an existing paper order. Same reason as above. |
| Paper order panel on a live signal (size choice, guards, order result) | Needs a signal that is still open **and** a signed-in session. The signals on screen during the capture had already closed ("This signal is over."). |
| Wallet actions and Network (`/profile/wallet-actions`, `/profile/cluster`) | Development builds only (`releaseVisible: false` in `profile-routes.ts`); not in this release APK. |
| Futures positions (`/profile/futures`) | The `futuresRow` feature flag is off in this build, so the row is absent and the route redirects to Roadmap. |
| Live swap screen | The swap kill switch is off in release; only the "Swap unavailable" screen exists (`56-swap-unavailable.png`). |
| "Data attribution" link | Opens coingecko.com in the browser, outside the app. |
| Error states "Signal unavailable", "Signal not found", "Candles unavailable", "Chart unavailable", "Paper portfolio unavailable", "Reveal failed", "Could not reset" | With airplane mode on, signal and market screens are not reachable, because the feed that links to them fails first. These states need a server error or a dropped connection after the list has loaded, which airplane mode cannot set up reliably. |
| Loaded challenge on a slow network | With GSM speed and GPRS delay, the Play challenge did not finish loading within 90 s. Only its skeleton (`61-…`) was captured. Not investigated further (out of scope). |
