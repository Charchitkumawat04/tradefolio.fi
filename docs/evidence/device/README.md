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

## 2026-12-10 22:4x–23:36 UTC — Sign in with Solana on production (founder at the wallet; A0 never touched Phantom)
Production builds, pinned to `https://tradefolio-api.tradefolio-backend.workers.dev`, `check:release-env` OK, 0 key matches in the bundle.
- Build `5bd1f78` / `1ff52e6` (two-step: `authorize`, then `sign_messages`): first attempt Phantom signed but verify hit NETWORK while Phantom was in front (fixed: wait for foreground + NETWORK-only retry, `1ff52e6`). Later attempts: Phantom showed only Connect; the `sign_messages` request was sent but no Approve sheet appeared and the socket closed after ~2 min. Founder: Phantom "only showed me connect".
- Build `fe8dbbf` (T-A5-09 one-sheet SIWS), 23:11:54: one `authorize` with `sign_in_payload`; founder approved one sheet; the MWA protocol's fallback then sent `sign_messages` with a message byte-identical to the server's canonical text and it signed. App refused: "The wallet returned a sign-in that does not match the request". Root cause: `@wallet-ui/react-native-kit` 4.4.2 `convertSignInResult` `TextEncoder`-encodes the base64 `signed_message`/`signature` strings instead of decoding them. Fixed in `305ee14` (`decodeWalletBytes`; strict check unchanged; 5 unit tests; 545/545).
- Build `305ee14` (APK sha256 `533ab0d5e76c522a…`), 23:16:27: Phantom in front 80 s with no approval, then the phone screen slept; MWA session closed 23:18:46; app: "Your wallet could not complete that. Nothing was signed." No verify call.
- Build `305ee14`, 23:34:14: **signed in.** `authorize` (sign_in_payload) 23:34:18 → fallback `sign_messages` 23:34:21 → session end 23:34:23 → app "Signed in" (`18-prod-siws-signed-in.png`). Production D1: session for 7RjmVx...6Ko3ae created 23:34:26, expires +24 h; nonce marked used.
  - Force-stop + relaunch: still signed in (`19-prod-siws-after-restart.png`).
  - Paper portfolio from production with the session: $10,000 virtual, no trades, marked at 23:00 UTC close (`20-prod-paper-signed-in.png`).
  - Sign out: app back to "Sign in with Solana" (`21-prod-signed-out.png`); production D1 `revoked_ts` 23:35:45.

## 2026-12-11 00:06–00:08 UTC — SIWS decline on the one-sheet production build (founder closed Phantom's sheet)
Build `02afef6` (APK sha256 `b0a2a388…`). 00:06:52 `authorize` with `sign_in_payload`; Phantom in front ~82 s; no `sign_messages`; MWA session ended 00:08:22. App: "Could not sign in — Your wallet could not complete that. Nothing was signed." (`22-prod-siws-declined.png`). Production D1: still 1 session total, last created 23:34:26 (the earlier approved sign-in, revoked); no verify call. Safe and truthful; Phantom's close surfaces as a generic wallet failure, not the "You declined" wording.
- Check order / Stop tracking not run on device: production has 0 signals since launch, and paper orders are placed only on a real signal. Not faked.

## 2026-12-11 00:25 UTC — release-signed APK (founder key) on the Samsung
Build `c2f58f0` = main `b72caed` mobile; signed with the founder-held release key (cert SHA-256 `fbad4bb13ed6b3bf3366b9f527d5474b771fb8650dad306050e91f3555ad60ca`), APK sha256 `559524db4173d0a6…`, 0 key hits. Debug build uninstalled first (signature change). First launch shows the welcome screen with live production prices (`23-signed-release-welcome.png`); Skip lands on Discover.

## 2026-12-11 01:15–01:18 UTC — paper order on a real trigger, lost response, Check order (founder approved Connect + Sign in in Phantom)
Build `59e2b13` release-signed. Real trigger: ETH-USD-1H R72 (72h mean reclaim) at the 01:00 UTC close.
- Connect (authorize) 01:15:20; Sign in 01:15:45: `reauthorize` → `authorize` (sign_in_payload) → protocol fallback `sign_messages` → session ended 01:15:49; app shows "Paper trade this plan".
- 01:16:12 A0 tapped "Place paper order · $500" and in the same adb command disabled Wi-Fi and mobile data. The POST reached the server (production D1: 1 order, 1 idempotency receipt) but the phone lost the answer. App: "An order is waiting to be confirmed… checking only looks it up and never sends it again"; placing another is blocked (`24-paper-order-offline.png`).
- Check order offline: "Still not confirmed", record kept (`25-check-offline.png`).
- Network restored 01:16:54; Check order: "Paper order placed · pending until the next hourly open" (`26-check-found.png`). Production D1 still **1** order: no duplicate POST.
- Paper portfolio: cash $9,500, pending long ETH $500, fills at the next hourly open (`27-paper-portfolio-pending.png`). Wi-Fi and mobile data restored on.
- Not exercised on device: the 404 "No order found yet" branch (unit-tested) and Stop tracking (unit-tested; Codex T-A6-04f PASS).
