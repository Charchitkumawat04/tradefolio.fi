# Real-device wallet test — 2026-12-10 ~08:48 UTC

Device: Samsung Galaxy S23 FE (SM-S711B), Android 16 (SDK 36), arm64-v8a, over USB (adb). Build: template release APK, SHA-256 prefix `978e5caebdc9c958`, network Devnet.

| Step | Result |
|---|---|
| Install + launch `fi.tradefolio.app` | Success (`01-launch.png`) |
| Connect, first try (Phantom on mainnet only) | Phantom refused: "Incorrect mode … trying to use a testnet, but you are not in Testnet mode". The app handed off to Phantom through Mobile Wallet Adapter correctly. Phantom labelled the dApp "mobile" (template default identity; must become tradefolio.fi). |
| Connect, after the founder enabled Testnet mode in Phantom | Connected; founder approved in Phantom |
| Sign Message "Hello Solana!" | Founder approved in Phantom; app shows "Message signed", signature 64 bytes (`07-after-sign.png`) |
| Not yet tested on device | Reject/cancel path, disconnect, Sign In (SIWS) against the tradefolio backend |

Screenshots showing the wallet address or Phantom's own UI are kept local and not committed.
