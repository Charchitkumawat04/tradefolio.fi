# Independent visual review — landing page v1 (T-A7-02)

Reviewer: separate Claude session (claude-opus-5-5), Brave via the `brave` MCP (Brave confirmed with `navigator.brave.isBrave()` = true).
Date: 2026-12-10 UTC. Build reviewed: `agent/design` at `aaa93f5`, production build (`npm run build` + `npm run preview`, port 4321).
Reference: https://vaynex.framer.website/ (captures internal only, git-ignored).

## Method
- Reference viewport shots at 1440×900, 1024×768, 768×1024, 390×844, scrolled one viewport at a time with a 1.3 s settle so Framer scroll reveals finish: `design/reference/v2/ref-<width>-<nn>.png` (git-ignored).
- Local viewport shots at the same sizes: `design/screenshots/landing-v2/before/local-<width>-<nn>.png`.
- Side-by-side comparison made with ffmpeg `hstack` (scratch only, not committed).
- This list was written **before** reading `docs/handoffs/T-A7-01.md` or `design/REFERENCE.md` §4.

Severity: **P0** broken or untruthful · **P1** clearly off-reference or poor usability · **P2** polish.

## Issues found (own review)

| # | Sev | Viewport | Area | Reference does | Ours does (v1) | Screenshots | Status |
|---|---|---|---|---|---|---|---|
| R1 | P0 | all | Hero phone, floating card, Play challenge | n/a (truthfulness) | Filter chips "All · BTC · ETH · SOL", an "ETH / USD · 1d" opportunity card, "BTC, 14 Mar 2023. Up or down in 24h?" card, and a "BTC / USD · 1d" challenge. The MVP covers one SOL market only. | local-1440-00, local-1440-04, local-390-01 || **Fixed** — every mockup is SOL / USD · 1h; challenge is "SOL, 9 Aug 2023" with the future hidden; Illustrative labels kept |
| R2 | P0 | 390, 768 | Hero floating cards | Cards sit beside or partly over the phone, never over each other | "Paper portfolio" card overlaps the "Historical challenge" card: the challenge question is cut off ("Up or d…") and its **Illustrative** label is hidden, so a mockup figure is shown without its label | local-390-01, local-768-01 || **Fixed** — 0 hero-card overlaps measured at 1440/1024/768/390/320 |
| R3 | P1 | all | Mockup footers | n/a (truthfulness) | "Test window 2021–2025" and "2021–2025 · method v0" imply a data coverage that has not been verified or approved (Gate 1 still open). Labelled illustrative, but reads as a dataset claim. | local-1024-01, local-1024-04 || **Fixed** — years removed ("window and costs in detail", "illustrative sample") |
| R4 | P1 | 810–1199 (1024 measured) | Split sections, Play, method cards | At 1024 sections stack but use the full width (~976 px card) | Everything collapses to one centred 720 px column with ~150 px empty margins each side; Discover media panel and feature card look like a phone layout floating in a tablet page | local-1024-04, local-1024-06 || **Fixed** — 810–1199: two-column splits (max 1040 px), 4-up method cards and tiles from 960 px, Play up to 920 px |
| R5 | P1 | 1024 | Hero and Research floating cards | Cards inset well clear of the viewport edge, overlapping the phone edge | Hero cards pinned 16 px from the viewport edge, far from the phone; Research insight cards touch the edges | local-1024-00, local-1024-01, local-1024-08 || **Fixed** — cards positioned relative to the phone; ≥92 px from the edge at 1024 |
| R6 | P1 | all | Display typeface | General Sans (semibold, tight tracking) | Instrument Sans: narrower, different `a`/`g`/`y`, lighter colour on large sizes; headline reads less like the reference | local-1440-00 vs ref-1440-00 || **Fixed** — General Sans from Fontshare CSS (ITF FFL v2.0 §01); overflow re-checked: 0 at all widths |
| R7 | P1 | 1440 | Reference sections not built | Three-phone fan ("See more. Invest smarter"), connected orbit, payments split | None of these; the page is visibly shorter (9.4k vs 14k px at 1440) and lacks the reference's signature three-phone composition | ref-1440-08 || **Partly fixed** — three-phone fan added (Discover / Play / Profile). Payments split and connected orbit deliberately not built: no truthful equivalent |
| R8 | P2 | 1440 | Hero composition | Phone top ~632 px; cards at ~650–690 px, both ~in first viewport | Extra disclaimer line pushes the phone to ~675 px and the cards lower; more empty green above the fold | local-1440-00 vs ref-1440-00 || **Partly fixed** — stage margin 56→44 px, but the contrast pill (R14) adds 12 px back; phone top ≈675 px vs 632 |
| R9 | P2 | 1440 | Footer | Giant wordmark sits inside an inset green panel (12 px margin, rounded bottom corners) | Wordmark band is full-bleed with square edges and runs to the very bottom of the page | local-1440-10 vs ref-1440-15 || **Fixed** — inset deep-green panel, 12 px margin (8 px mobile), rounded bottom corners |
| R10 | P2 | 390 | Hero | Two CTAs stacked, phone visible below the fold line | Same, but the lead paragraph runs 5 lines vs 4 and the disclaimer wraps to 2 lines | local-390-00 || Deferred (P2) |
| R11 | P2 | 1024 | Header | Switches to the compact menu at ≤1199 | Full nav at 1024 — acceptable, fits; noted only as a difference | local-1024-00 || No change (acceptable difference) |

What is already close to the reference (no action): header glass bar proportions and position, hero gradient and arc, eyebrow pills, mixed sans + italic serif headings, marquee + tilted method cards, split media/feature cards, pricing card treatment, dark CTA panel, white footer card, scroll reveal timing.

## Builder's gap list compared
Read after the table above was written.

**In both lists:** display typeface (R6 / builder 1), missing reference sections (R7 / 2), hero phone ~45 px low (R8 / 4), tablet 720 px collapse and edge-hugging hero cards (R4, R5 / 6), footer band differs (R9 / 8).

**Builder had, I missed:**
- Motion: Framer spring overshoot approximated with a cubic-bezier; marquee speed not measured; simpler hovers (builder 3). Added as R12 below.
- Mockup density: reference phone screens carry more UI detail (builder 5). Added as R13.
- Footer band lighter green than the reference's deep green (builder 8, folded into R9).

**I had, builder missed:**
- R1 (P0): BTC/ETH content in mockups although the MVP is one SOL market.
- R2 (P0): on mobile the portfolio card covers the challenge card's text **and its Illustrative label**. The builder's gap 7 describes the overlap as intentional and did not notice the clipping.
- R3 (P1): "2021–2025" test-window text implies unverified data coverage.

| # | Sev | Viewport | Area | Reference does | Ours does (v1) | Screenshots | Status |
|---|---|---|---|---|---|---|---|
| R12 | P2 | all | Motion | Framer spring (slight overshoot) on appear | CSS ease-out, no overshoot | — || Deferred (P2) |
| R13 | P2 | all | Mockup density | Dense phone UIs (lists, keypads) | Simpler screens | ref-1440-03 vs local-1440-03 || Partly fixed — the new fan phones are denser; other mockups unchanged |
| R14 | P1 | all | Hero glass CTA "Android app in development" and disclaimer line | n/a (accessibility) | Measured from rendered pixels: white text at ≈2.9:1 (CTA) and ≈2.8:1 (disclaimer) over the hero glow, below WCAG AA 4.5:1. The v1 handoff reported AA as passing; its DOM-based check could not see the gradient. | after-1440-hero | **Fixed** — darker glass and a tinted pill; re-measured 6.6–7.6:1 at 1440/1024/768/390/320 |

## After-fix evidence
`design/screenshots/landing-v2/after/`: `after-{1440,1024,768,390,320}-hero.png` (viewport), `after-{1440,1024,768,390,320}-full.jpeg`, `after-390-reduced-motion-full.jpeg`. Measured values are in `docs/handoffs/T-A7-02.md`.

## Remaining gaps (honest)
- R7: the page is still shorter than the reference (10,556 px vs 14,023 px at 1440). The payments split and connected orbit have no truthful tradefolio.fi equivalent, so they stay out.
- R8: hero phone ≈43 px lower than the reference at 1440, because of the disclaimer pill.
- R12, R13: no spring overshoot; hero and research mockups less dense than the reference.
- Fontshare makes the page depend on a third party for the display face (Instrument Sans fallback if it fails).
