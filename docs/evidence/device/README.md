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
