# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

The product is the React Native (Expo) app for Android and the Solana Seeker, package `fi.tradefolio.app`. The landing page at tradefolio.fi (`web/`) is its marketing and download surface.

## Users

Curious crypto retail users on Android and the Solana Seeker. They see trading "signals" everywhere and want to check, on real price history, whether a rule has any edge after costs, without risking money.

## Product Purpose

tradefolio.fi lets people question every trading edge. It shows live rule triggers for SOL, BTC and ETH, then shows how each rule did before on CoinGecko history after costs. Users can practise with challenges ("Up or down? You decide.") and a paper portfolio. Success means users leave better calibrated about signals, not trading more.

## Positioning

Most signal apps sell edges. tradefolio.fi is event-driven and honest: when a rule triggers but the history shows no edge after costs, the card says so ("Rule triggered · No edge after costs").

## Operating Context

- Phone-first, on Android and the Seeker, often in short sessions.
- Wallet sign-in through Phantom using Sign in with Solana (SIWS). The app never holds funds.
- Built for the Long Tail hackathon (CoinGecko API × Superteam), track "Seeker Mobile Apps with CoinGecko Data". Final deadline 2026-12-15 23:59 UTC.

## Capabilities and Constraints

- Assets: SOL, BTC and ETH only (ADR 0002).
- Signals are event-driven. Cards that don't qualify read "Rule triggered · No edge after costs" (ADR 0003 §2a).
- Swap is off and labelled "Coming soon" (ADR 0004).
- Charts use Lightweight Charts (ADR 0005).
- Data comes from the CoinGecko API through the backend Worker. The API key never ships in the client, the repo or front-end code.
- Paper trading only: no deposits and no custody.
- Distribution is a signed APK on GitHub Releases and the landing page.

## Brand Commitments

- Name: tradefolio.fi, always lower case.
- Voice is plain, sentence case and honest.
- Required notice on cards: "Historical research, not financial advice."
- Required notice on the landing page: "Past results don't guarantee future results."
- Never give personalized financial advice.

## Evidence on Hand

- Screenshots: `docs/submission/screenshots/` (v0.1.3 build) and `web/public/screens/`.
- Demo clips: `dist/demo-clips/`. They are local only; the founder edits the video.
- Do not fabricate testimonials, user counts, predictive accuracy or returns.

## Product Principles

1. Honest over hype. Show "No edge after costs" when that is the truth.
2. Historical research, not financial advice.
3. Paper only. No custody, and swap stays off.
4. CoinGecko data, and the key never reaches the client.
5. Scope stays at SOL, BTC and ETH.
