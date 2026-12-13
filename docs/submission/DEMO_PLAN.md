# Demo video plan — tradefolio.fi (3:00 max)

Track: Seeker Mobile Apps with CoinGecko Data. Judges score usefulness, CoinGecko data at work, execution (APK installs, connect + sign works), Solana integration, design and demo (`docs/HACKATHON.md`).

**Recording:** the founder's Samsung (SM-S711B) with the release-signed build, live production API. Screen capture with `adb shell screenrecord --time-limit 180 --bit-rate 8000000 /sdcard/demo.mp4` (A0 runs it; founder holds the phone and does every Phantom step). Voice-over recorded separately and laid over the capture. No edited numbers: everything on screen is live or real history.

**Rule for the voice-over:** say only what the screen shows. Never "profitable", "predicts", "edge", "accuracy". The honest result is the story.

## Script

| Time | On screen | Voice-over (approx.) | Reference shot |
|---|---|---|---|
| 0:00–0:12 | Fresh install opens: "Question every trading edge." Live SOL / BTC / ETH prices, "Data provided by CoinGecko". | "Crypto apps sell signals. tradefolio.fi shows you whether a signal ever worked, using CoinGecko's own history." | `screenshots/01-welcome.png` |
| 0:12–0:40 | Tap "Try a real history challenge". SOL chart, date hidden, next 24 h hidden. Tap Up. Reveal: date, real outcome, "One past case says little about the next one." | "Start with a real moment from SOL's hourly history. The future is withheld by the server until you answer. No points, no streaks — just what actually happened." | `02-challenge.png`, `03-challenge-reveal.png` |
| 0:40–0:55 | Discover: "Data is current", hourly bar time; state NO_RELIABLE_SETUP with the reason. | "We tested 24 rule and coin combinations on CoinGecko hourly data with a locked protocol. All three validation gates failed after costs. The app says so instead of hiding it." | `05-discover.png` |
| 0:55–1:35 | A live trigger card (e.g. ETH 72h mean reclaim, "Rule triggered · No edge after costs"). Open it: chart with stop / target / 24 h box and the band of past outcomes marked "Not a forecast"; outcome mix, past cases, costs, "sealed final test was not run"; live record hash. | "When a tested rule fires on a fresh hourly close, it shows up within minutes — with its evidence grade, the exact plan that was tested, and how 600-plus past triggers played out, costs included. Every live trigger is hashed and resolved later from real candles, losses included." | `06-discover-signal-card.png`, `07-signal-detail.png`, `08-signal-evidence.png` |
| 1:35–2:10 | Tap "Connect wallet" → Phantom: **one** Sign in with Solana sheet → Approve → "Signed in". | "Sign in with Solana through Mobile Wallet Adapter: one sheet, one signature, no transaction, no funds. The server verifies the signature and issues a session." | `docs/evidence/device/18-prod-siws-signed-in.png` |
| 2:10–2:35 | "Paper trade this plan" → pending until the next hourly open → Play › Paper portfolio ($10,000 virtual). | "Practise the plan with virtual money. It fills at the next hourly open with fees and slippage modelled — exactly what was tested, nothing more." | `12-paper-signed-out.png` (signed-in version recorded live) |
| 2:35–2:52 | Quick cuts: Profile (Swap "Coming soon"), README on GitHub, tradefolio.fi landing. | "CoinGecko's API runs behind our Cloudflare Worker — the key never ships in the APK. The code, the locked evaluation and the independent security reviews are public." | `13-profile.png` |
| 2:52–3:00 | Logo + URLs. | "tradefolio.fi — question every trading edge." | — |

**Only if a live trigger is not on screen at record time:** keep 0:55–1:35 on the NO_RELIABLE_SETUP state and the "How we test" page, and say that triggers appear only when a tested condition recurs. Do not stage or fake a trigger.

## Shot list already captured (2026-12-11, release-signed builds `2e4956c` for 01–03 and `7634657` for 05–13, production API)

Onboarding is one step (welcome → challenge → reveal), so there is no separate market-selection screen any more. 05–13 were taken at 08:33 UTC as a guest, after the ETH R72 trigger had resolved (stop hit first, −1.35R after costs).

| File | Shows |
|---|---|
| `screenshots/01-welcome.png` | First launch, live CoinGecko prices, headline |
| `screenshots/02-challenge.png` | History challenge, date and next 24 h hidden |
| `screenshots/03-challenge-reveal.png` | Reveal with the real outcome and caveat |
| `screenshots/05-discover.png` | Discover filtered to ETH: two resolved triggers ("Stop hit first · −1.35R after costs"), e.g. "Plan 1 · 627 past cases · 2020–2025 · not a probability", per-card notice, evidence-count note |
| `screenshots/06-discover-signal-card.png` | Discover (all assets) scrolled: ETH and BTC trigger cards with grade, result, outcome mix and sample |
| `screenshots/07-signal-detail.png` | Signal detail: plain rule name, grade, one-line explainer, plan tabs, chart with band label (sample, dates, "Not a forecast") |
| `screenshots/08-signal-evidence.png` | Selected plan card with its result, then closed rows: How this plan did before, Market context, Live record |
| `screenshots/09-signal-paper-cta.png` | "How this plan did before" opened: outcome mix, sample, period, costs |
| `screenshots/10-signal-actions.png` | Closed rows, paper panel ("This signal is over"), links, one notice line; no sticky bar on an ended signal |
| `screenshots/11-play.png`, `12-paper-signed-out.png` | Play: challenges; paper portfolio signed out |
| `screenshots/13-profile.png` | Profile with a wallet connected but not signed in: optional Sign in with Solana, settings, Roadmap |
| `../evidence/device/18–21` | Production SIWS: signed in, restart, paper portfolio, sign-out |

## Before recording
1. Phone on Do Not Disturb, battery > 50 %, screen timeout 10 min (the Phantom sheet timed out once when the screen slept).
2. Fresh install of the release APK (judges start from one).
3. Phantom unlocked; founder taps Approve at 1:35.
4. A0 checks `GET /v1/signals` and the Discover freshness line right before recording.
