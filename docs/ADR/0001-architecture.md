# ADR 0001 — Architecture

**Status: APPROVED by the founder, 2026-12-10 07:43 UTC** ("Gate 1 approved for the specific architecture and quantitative methodology presented"). Scope of that approval as recorded by A0: this ADR, which was presented. The quantitative methodology (ADR 0002) had not been presented at that time and is not covered; it goes to the founder when the Codex audit and protocol land.
Author: A0 (`claude-fable-5-2`), 2026-12-10. Evidence: `docs/research/API_MATRIX.md`, `docs/MODEL_REGISTRY.md`, `docs/HACKATHON.md`, the scaffold on `agent/mobile`.

## Constraints that drive the choice
1. Judges install the APK and open it cold, at an unknown time over a week. The backend must answer without a wake-up delay and must keep the paper ledger across restarts.
2. No spend. Hosting must be a free tier.
3. The CoinGecko key must never reach the APK: a server-side proxy is mandatory.
4. No runtime AI; every number shown comes from deterministic code.
5. One implementation of the indicator and simulator maths, or the research report and the live app can disagree.
6. About 137 hours total, 72 to a working product, two workers at a time.

## Recommendation: one TypeScript engine, Cloudflare Workers + D1, the official Expo template

```
packages/engine/      pure TypeScript, zero dependencies: indicators, setup rules, simulator, outcome statistics
research/             Node scripts that run the engine over the full history and write versioned evidence artifacts (JSON + digests)
backend/              Cloudflare Worker (Hono): CoinGecko proxy + hourly cron ingest, evidence and challenge endpoints,
                      paper ledger and audit log in D1 (SQLite), wallet nonce auth (ed25519 verify)
mobile/               official expo-kit-wallet template: Expo 58, React Native 0.88, HeroUI Native, expo-router,
                      three tabs (Discover / Play / Profile), MWA connect + Sign-In-With-Solana
web/                  landing page (static, already built)
qa/reference/         an independent Python re-implementation of the simulator and statistics, written by the other provider,
                      used only to cross-check the engine on shared fixtures
```

Why this shape:
- **One engine, three consumers.** The research scripts, the Worker and (for offline replay) the app import the same `packages/engine`. The evidence a user sees and the paper trade they place are computed by the same code. The independent Python reference exists only to try to prove that code wrong.
- **Heavy maths runs offline, not per request.** Research over 58k bars runs in Node on this machine and produces artifacts: per-setup outcome tables, a precomputed SL/TP grid for the "customise" screen, and the challenge set. The Worker serves them and computes only the latest bar's features. Custom SL/TP values outside the precomputed grid return "unavailable", which V4 §9 explicitly allows.
- **Always on and free.** Workers do not sleep. Measured from Cloudflare's docs today: free plan allows 100,000 requests/day, 10 ms CPU per request and per cron run (network waits excluded), 50 subrequests, 5 cron triggers. The design fits: an hourly ingest pulls only the newest few bars.
- **The template already does the hard mobile parts.** It ships wallet connect, sign-in, sign-message, sign-and-send, cluster switching, the SKR domain lookup and the Seeker Genesis Token check, plus HeroUI Native, which V4 names as the preferred component library. `tsc` and lint pass on it unmodified.

### Known risks
| Risk | Mitigation |
|---|---|
| 10 ms CPU cap on the free plan | Keep requests to lookups and a few hundred bars of arithmetic; measure CPU in tests; anything heavier is precomputed. If a required endpoint cannot fit, fall back to the alternative below for that endpoint only. |
| Founder needs a free Cloudflare account (founder action, no card needed for Workers + D1 free) | Develop and test fully on `wrangler dev` locally first; deploy is one command once the account exists. |
| Quant work in TypeScript instead of Python | The methods are simple arithmetic (EMA, RSI, ATR, event loop, block bootstrap). The Python reference catches numerical mistakes. |
| D1 free-tier quotas not yet read | A0 reads the D1 limits page before the schema is frozen; the ledger is tiny. |
| Template-with-a-new-skin disqualifier | The three-tab app, engine, challenge and ledger are original; the template supplies wallet plumbing only. |

## Alternative: Python FastAPI + Postgres on a conventional free host
FastAPI + NumPy/pandas for research and runtime, Neon or Supabase free Postgres, Render free web service.
- For: the conventional quant stack; pandas speeds up exploratory research; one language server-side.
- Against (measured from Render's docs today): free web services spin down after 15 minutes idle and take about a minute to wake, cannot attach a disk, and free Postgres on Render expires after 30 days. A judge opening the app cold would wait about a minute or see an error. This machine has Python 3.9.6 only. Two services to configure instead of one.
- What is lost by choosing the recommendation instead: pandas convenience during research, and familiarity for anyone who later extends the quant work in Python.

## Decisions inside the recommendation
| Area | Choice | Note |
|---|---|---|
| Mobile data layer | TanStack Query (already in template), typed client generated from `contracts/` | |
| Guest persistence | MMKV (already in template) | Guest challenge and paper portfolio work offline; sync only after wallet sign-in |
| Charts | `react-native-svg` (already in template), hand-drawn candles and outcome bars | No extra native dependency |
| Wallet auth | Sign-In-With-Solana message with server nonce, domain, expiry, single use; ed25519 verify in the Worker; short-lived session token | No transaction, no spend authority |
| Solana use beyond sign-in | Optional devnet Memo commitment of a signal-record hash, using the template's sign-and-send | P1, cheap because the plumbing exists |
| Seeker extras | Show SKR domain and Seeker Genesis Token status in Profile | Track bonus criteria; hooks exist in the template |
| Mobile-specific feature | Opt-in watchlist alert: local scheduled notification driven by a background fetch of `/v1/setups`; deep link to evidence | Remote push (FCM) is P1: it needs a Firebase project |
| Ledger maths | Integer micro-USD and integer base units; no floats in balances | Float arrays only for statistics |
| Contracts | OpenAPI in `contracts/`, frozen by A0 after approval | |
| App identity | `fi.tradefolio.app`, name `tradefolio.fi` | Provisional until the founder confirms |

## Explicit exclusions for P0
Real-money execution, custody, payments, leverage execution (1x only; leverage is an educational calculator at most), derivatives data, any LLM at runtime, more than one market, remote push, iOS.
