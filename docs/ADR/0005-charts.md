# ADR 0005 — Charts: TradingView Lightweight Charts on CoinGecko data, with our own overlay lines

**Status: DIRECTION SET by the founder, 2026-12-10 ~08:55 UTC** ("charts should be live from TradingView APIs, compatible with the overall branding; on that chart we show our own prediction lines on the historical data from CoinGecko"). **A0 defaults** are marked; the founder may override them.

## 1. Which TradingView product (checked 2026-12-10)

| Option | Verdict | Why |
|---|---|---|
| **Lightweight Charts** (open source, Apache 2.0) | **Chosen** | Free, can be in our public repo, fully themable to the brand, takes our own data. Licence requires crediting TradingView: the built-in `attributionLogo` link on the chart, plus the NOTICE text in the app's About/licences screen. |
| Advanced Charts / Charting Library | Rejected | Free only for approved companies by application; the library is in a private repo and **may not appear in a public repository**. The hackathon requires a public repo. |
| TradingView embedded widgets | Rejected | They show TradingView's own market data, not CoinGecko's. The track requires CoinGecko at the core, and our signals and evidence are computed on CoinGecko's aggregated prices: a chart from another feed would not match them. |

"Live" means: hourly CoinGecko candles from our backend, with the last candle's close updated every 60 s from the backend quote endpoint (ADR 0003 §3). Volume is not shown for the aggregated index (CoinGecko provides none per bar).

## 2. How it runs in the native app

- Lightweight Charts is a web canvas library. It runs inside a `react-native-webview` view used only for the chart; every other screen stays native React Native. This is a native app with an embedded chart, not a wrapped web app.
- **A0 default:** the library file is bundled into the APK (pinned version, no CDN at runtime); data is passed from React Native into the view as JSON; no network access from inside the chart view.
- Theme from the landing tokens: background, grid, text font, candle up/down colours, crosshair, overlay colours. Touch: pan, pinch-zoom, crosshair readout; an accessible text summary sits outside the canvas.
- Cost: one new native dependency (`react-native-webview`, Expo-compatible) and a rebuild. The existing SVG mini-charts on cards may stay SVG for speed.

## 3. "Our own prediction lines": what is drawn, stated honestly

There is no forecast model, and the approved method (ADR 0002) cannot support one. What can be drawn truthfully on the chart, all computed from CoinGecko history:

1. **Signal plan lines:** reference entry, stop and target levels, and a shaded 24-hour time-limit box, for the active signal.
2. **Rule lines:** the level each rule watches: trailing 24h/72h high for breakouts, 72h/168h mean for reclaims. Computed in the app with `packages/engine` from the displayed candles.
3. **Past-trigger outcome band** (the closest honest thing to a forward line): starting at the reference entry, the 10th, 50th and 90th percentile price path over the next 24 hours **across every past trigger of this rule on this asset**, from the train and validation periods only (2020-04 to 2025-07; the sealed test period is never used for display before its locked run). Label on the chart: "How price moved after past triggers of this rule (n = …, 2020–2025). Not a forecast."
4. **Past trigger markers:** where the rule fired before, coloured by outcome (target first / stop first / timeout).

The word "prediction" is not used in the app (AGENTS.md rule 11). The band and lines carry their sample size and period.

## 4. Work this creates

| Task | Owner |
|---|---|
| T-A7-03 addendum 3: chart component on Lightweight Charts, brand theme, attribution, overlays 1–4 on fixtures | A7 Opus (running) |
| T-A3-03 addendum: compute the past-trigger outcome bands and trigger markers per rule and asset (train+validation only) into `research/evidence/<asset>.json` | A3 Codex |
| Contract v0.4: `forward_band` and past-trigger markers on evidence and signals | A0 |
| T-A4-03: serve them with signals | A4 Sonnet |
