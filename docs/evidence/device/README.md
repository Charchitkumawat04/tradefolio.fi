# Real-device wallet test — 2026-12-10 08:17–08:28 UTC

Device: Samsung Galaxy S23 FE (SM-S711B), Android 16 (SDK 36), arm64-v8a, over USB (adb). Build: template release APK, SHA-256 prefix `978e5caebdc9c958`, network Devnet.

| Step | Result |
|---|---|
| Install + launch `fi.tradefolio.app` | Success (`01-launch.png`) |
| Connect, first try (Phantom on mainnet only) | Phantom refused: "Incorrect mode … trying to use a testnet, but you are not in Testnet mode". The app handed off to Phantom through Mobile Wallet Adapter correctly. Phantom labelled the dApp "mobile" (template default identity; must become tradefolio.fi). |
| Connect, after the founder enabled Testnet mode in Phantom | Connected; founder approved in Phantom |
| Sign Message "Hello Solana!" | Founder approved in Phantom; app shows "Message signed", signature 64 bytes (`07-after-sign.png`) |
| Sign Message, founder taps Reject in Phantom | No crash; app process alive; app shows "Sign Message failed" / "-3/sign request declined" (`08-after-reject.png`). Raw error code: the product app must show a plain-language message. |
| Not yet tested on device | Disconnect, Sign In (SIWS) against the tradefolio backend |

Screenshots showing the wallet address or Phantom's own UI are kept local and not committed.

## 2026-12-10 ~10:20 UTC — swap build (T-A5-03, APK sha256 d3dee9d4…), Samsung, Phantom Testnet mode off, app on mainnet
| Step | Result |
|---|---|
| Install release APK, launch | OK |
| Swap screen (`tradefolio://discover/swap?market=SOL-USD-1H`) | Renders: risk notice, "tradefolio.fi fee: None", slippage cap note |
| Wallet balance on mainnet | 0.009451 SOL (below the 0.01 SOL reserve). **Bug:** shows "Balance 0.00 SOL" for a few seconds before the balance loads; should show a loading state |
| Tap 25% | "No amount to swap — Your balance is too low for this preset after keeping SOL for fees." ✓ (`09-swap-balance-gate.png`) |
| Main button in that state | **Bug:** stays "Getting amount…" (disabled) instead of a "Balance too low" label |
| Phantom approval sheet / decline path | **Not reached**: needs ≥ ~0.012 SOL on mainnet. Not tested. No transaction was requested from the wallet |
| Deep link while on the Profile tab | Opened the Profile stack, not the swap screen (minor routing issue) |
| 10:35 retest, balance 0.025985 SOL, tap 25% (twice) then "Get a new quote" | **Fails closed every time:** "This transaction did not pass the safety checks, so nothing was signed." (`10-swap-safety-fail-closed.png`). No wallet sheet, nothing signed. Release build has no JS logs, so the failing check is unknown; A5's handoff predicted PDA derivation (`crypto.subtle.digest`) may be missing on Hermes. Decline path still **not tested** |
| ~11:05, kill-switch build (APK sha256 30560aaa…, T-A5-05, swap flag unset) installed over the previous build | Swap screen shows "In-app swap is in security review. Coming soon." (`11-swap-kill-switch.png`); no quote requested. The founder's phone no longer carries the swap-enabled build |

## 2026-12-10 ~21:30 UTC — build `c0b1f42` (T-A5-02, APK sha256 319090e7…92607f3), local backend `552ff54` via adb reverse
- `12-discover-live-backend.png`: Discover reads `/v1/setups` live: state NO_RELIABLE_SETUP with the server's reason, empty state "No setups right now. We only show one when a tested condition appears." Server reason still mentions "cards below" while none show (copy fix in T-A4-09).
- Play → Challenges and Paper portfolio render; paper asks for Sign in with Solana; sign-in not exercised (waits for T-A5-06 A01 fix and the founder at the wallet).
- `13-deeplink-from-profile-swap-off.png`: `tradefolio://discover/swap?market=SOL-USD-1H` sent with the Profile tab in front lands on Swap, showing "In-app swap is in security review. Coming soon." Back once returns to Discover (no duplicate swap screen). Fixes the 10:20 finding.
- Observation: Profile still lists the template's "Wallet actions — Sign a message, sign in with Solana, test transactions" page. To hide in the hackathon build (queued for A5 after T-A5-06).

## 2026-12-10 ~21:50–22:01 UTC — Sign in with Solana on the Samsung with Phantom (founder at the wallet; A0 never touched Phantom)
Build `24c5acb` + `4ba3e6b` (device-test loopback opt-in), then `4985ba1`. Local backend via adb reverse.
- **Approve** (`14-siws-signed-in.png`): Phantom showed the tradefolio.fi sign-in; backend `POST /v1/auth/challenge` 200, `POST /v1/auth/verify` 200; app "Signed in". Force-stop + reopen: still signed in; paper portfolio loads ($10,000 virtual, no trades) (`15-paper-portfolio-after-restart.png`). Sign out: `DELETE /v1/auth/session` 204, app signed out. Repeated twice more (founder approved), each signed out with 204.
- **Decline 1** (close next to Approve on Phantom's authorize sheet): no verify call, stays signed out; app said "Your wallet session ended…" (MWA -1 on `authorize`). Wording fixed in `4985ba1` (-1 on the sign-in path = declined; unit test).
- **Decline 2** (build `4985ba1`): `reauthorize` then `authorize` sent; no wallet response for ~2 min, then the MWA socket closed (broken pipe). No verify call, stays signed out; app said "Your wallet could not complete that. Nothing was signed." (`16-siws-declined.png`). Safe and truthful; the exact "You declined" wording is not shown for this Phantom path. Not investigated further.

## 2026-12-10 ~22:35 UTC — first production build against the deployed API
Build `5bd1f78` (T-A5-08), `EXPO_PUBLIC_API_URL` = `EXPO_PUBLIC_API_ORIGIN_PIN` = `https://tradefolio-api.tradefolio-backend.workers.dev`, no loopback flag, swap flag unset; `npm run check:release-env` OK; APK sha256 `e81ae4ad73ae0db4…5ef06cc4`, bundle has 0 key matches. `adb reverse` removed, so the phone reaches the Worker over the internet.
- `17-production-api-discover.png`: Discover live from production (bar 22:00 UTC, NO_RELIABLE_SETUP, empty state). Production quote cron verified 22:30 UTC (`job_status` quote_refresh ok; SOL quote 200).
- Profile (release): only "Activity" under the wallet card; "Wallet actions" and "Network" hidden (T-A5-07).
