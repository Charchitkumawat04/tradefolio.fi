# Reference inspection — Vaynex → tradefolio.fi

A7, T-A7-01, 2026-12-10 UTC. Reference: https://vaynex.framer.website/ (public preview of a free Framer template by PixelSwipe Lab). Everything below was measured in Brave 156 through Playwright MCP 0.0.86 from computed styles, Framer's embedded breakpoint and appear-animation config, and element geometry, unless marked *observed* (visual reading of screenshots) or *derived* (our choice).

Internal reference captures are in `design/reference/` (git-ignored, never redistributed): `vaynex-1440-full.png` (1440×14023), `vaynex-768-full.png` (768×17743), `vaynex-390-full.png` (390×19104), plus viewport tiles.

## 1. What was measured

### Typography
| Role | Reference (computed) | tradefolio.fi |
|---|---|---|
| Display / headings | **General Sans** 600 (500/700 also loaded) | **General Sans** 500/600, loaded from Fontshare's hosted CSS (T-A7-02). Instrument Sans (OFL, self-hosted) remains in the stack as the fallback if Fontshare is unreachable. Licence basis below (§ "General Sans licence", T-A7-02). |
| Accent words | **Instrument Serif** 400 *italic* | Same family (OFL-1.1) |
| Body | **Inter** 400/500/600 | Same family (OFL-1.1) |
| Eyebrows / labels | **Geist Mono** 500, uppercase, +0.08em | Same family (OFL-1.1) |
| H1 | 84px / 84px, −3.78px (−0.045em); mobile 46/46, −2.07px | `clamp(46px, 4.6vw + 18px, 84px)`, lh 1, −0.045em |
| H1 pattern | sans line "Your Money," + serif-italic line "Smarter by Design." | "Discover your" + serif-italic "trading edge." |
| H2 | 52px / 55.12px, −1.82px; mobile 34/36.04. Sans part `#5F706A`, serif part `#0B2A22` | Same sizes, ratios and two-tone colour treatment |
| Final CTA heading | 68px / 69.36px, −2.72px | `clamp(36px, 3.2vw + 20px, 68px)`, −0.04em |
| Lead | Inter 18 / 27.9 (mobile 16 / 24.8), `rgba(255,255,255,.78)` on hero | Same; on-dark raised to .84 for contrast margin |
| Body | Inter 15 / 24 | Same |
| Card title | General Sans 600 20 / 23, −0.4px | Instrument Sans 600 20 / 23 |
| Marquee | General Sans 600 150 / 135, −7.5px | Same metrics, Instrument Sans; 64px on mobile |
| Footer wordmark | General Sans 600 ≈356px, gradient text | `clamp(80px, 21vw, 340px)`, white-to-transparent gradient text |

Fonts are self-hosted from `@fontsource/*@5.3.0` (latin subsets only). There are no third-party font requests at runtime.

### Colour (computed, by frequency)
- Text: ink `#0B2A22` (164 nodes), muted `#5F706A` (145), white, brand `#0E5C48` (46).
- Surfaces: white; tints `rgba(14,92,72,.02–.07)`; mint `#E2F1EA`; grey `#E4EAE8`, `#EDF0EF`; page background behind the html is `#06080C`.
- Accents seen in mockups: `#4FA889`, `#8CC9B3`, `#FFB86B` (amber), `#FF7A66` (coral).
- Gradients: hero `180deg #0A3A2F 0% → #11523F 34% → #3E8A70 62% → #CFE5DC 84% → #FFF 100%`; hero glow `radial 55%×45% at 50% 40%, rgba(160,230,200,.35)`; section panels `#F5FAF7 → #EAF3EE`; final CTA panel `160deg #13604B → #0B4134 55% → #072B23`; brand tile `135deg #2A8F72 → #0D4A3A`; primary button `#17735A → #0D4F3E`; dark button `#1A2E28 → #0B1A16`; phone frame `160deg #3A414F → #12161D 22% → #0B0E13 60% → #262C38`.
- All values are in `design/tokens.json`.

### Shape, depth, surfaces
- Radii: pill 100px (188 nodes), nav 22px (20 on mobile), cards 26px, small cards 14–16px, tiles 12px, chips 6px, phone 53px outer / ≈44px screen, section panels 44px, media panels 40px.
- Shadows: nav `0 20px 50px -20px rgba(0,0,0,.6)`; primary button `inset 0 1px 0 rgba(255,255,255,.22), 0 10px 24px -10px rgba(13,79,62,.55)`; light button `0 1px 2px rgba(11,42,34,.06), 0 10px 24px -12px rgba(11,42,34,.25)`; floating card `0 18px 40px -18px rgba(6,8,12,.25)`; phone `inset 0 0 0 1px rgba(255,255,255,.16), 0 70px 120px -40px rgba(0,0,0,.85)`; live dot ring `0 0 0 3px rgba(75,240,192,.18)`.
- Glass: nav `rgba(255,255,255,.72)` + `blur(22px)`; secondary hero button `rgba(255,255,255,.12)` + `blur(14px)`.
- Buttons: 45px tall, padding 15×26, Inter 500 15px.
- Eyebrow pill: white, padding 7/12/7/10, height ≈28px, mono 12px.

### Layout
- Breakpoints (Framer `__framer__breakpoints`): desktop ≥1200, tablet 810–1199.98, mobile ≤809.98. **768 renders the mobile layout** in the reference, and in ours.
- Nav: 1180×66 at x=130, top 14 (1440). Mobile: 366×62, inset 12.
- Content width 1152px (x=144 at 1440). Heading blocks max 700–780px.
- Section panels: 1317px wide, inset 62px, radius 44; final CTA panel inset 40px, 1359×892.
- Hero phone 311×641 at y≈699 (1440); 275×568 on mobile. Media panels 528×614 (r40) next to a bordered content card.
- Vertical rhythm: ≈160–220px between sections at 1440.

### Section order (reference, 1440, y-positions)
1. Hero (h1 y=222) with phone + 4 floating cards over an arc · 2. partner-logo strip · 3. Panel: "SAVE · INVEST · GROW" marquee + "Built for Better Financial Decisions." + 4 tilted stat cards (y≈1390) · 4. Split: phone on green panel + feature card (y≈2750) · 5. Panel: spend dashboard + tiles (y≈3500) · 6. "Financial Copilot" — central phone, rings, 3 AI insight cards (y≈4840) · 7. Split: payments (y≈6270) · 8. Investment tools: three-phone fan over an arc (y≈7130) · 9. Panel: connected-finance orbit + logo grid (y≈8390) · 10. Split: security, green panel with rings + 2×2 tiles (y≈9890) · 11. Panel: pricing with three cards, the middle-right one dark (y≈10720) · 12. Dark green CTA panel with phone + store badges (y≈12020) · 13. White footer card over a green gradient with a giant wordmark (y≈12980).

### Motion (Framer appear config, computed transitions)
- Appear: opacity 0.001→1, translateY 16–30px→0, spring bounce 0.12, duration 0.7–0.8s, staggered delays 0.1 / 0.5 / 0.7 / 0.9 / 0.95s.
- Hero phone: translateY 120px + scale 0.94 → 1, spring 1.2s, delay 0.35s.
- Hover: `color 0.2s cubic-bezier(0.44,0,0.56,1)`.
- Marquee: continuous horizontal ticker (*observed*; speed not exposed).

## 2. Mapping to tradefolio.fi

| Reference section | tradefolio.fi section | Notes |
|---|---|---|
| Hero | Hero: "Discover your *trading edge.*" | Phone shows an original Discover screen: an opportunity card with candles and a TP-first / SL-first / timeout bar labelled by text and icon. Four floating cards: historical challenge, outcome mix, evidence sample, paper portfolio. Every card carries an "Illustrative" tag. |
| Partner logos | **Omitted** | No partners exist; logos would be deceptive. |
| Stats panel | "How it works" panel: marquee "DISCOVER · TEST · LEARN · PLAY" + 4 tilted method cards (Define / Replay / Count / Qualify) | Same composition, with **no metrics**: API evidence isn't gathered yet. |
| Split feature | Discover: evidence-detail phone on a green panel + feature card (feed, distributions, drill-down) | |
| Spend dashboard panel | Play: historical challenge card with hidden future + 4 tiles + dark pill note | |
| Copilot (phone + insight cards + rings) | Research: paper-experiment phone + 4 insight cards (sample context, uncertainty, SL/TP experiments, simulated risk) | Custom SL/TP is visibly labelled "exploratory". |
| Payments split, Investment fan, Connected orbit | **Omitted** (timebox; no product equivalent) | |
| Security split | "Honest by design": rings + shield tile + 4 "Always" tiles (paper only, no real money, history isn't a promise, downside in view) | |
| Pricing (3 cards) | Proposed pricing (2 cards): Discovery $0 and Premium intelligence $20/month, proposed, with a "Planned" badge | No checkout buttons; status pills say "not yet released" and "not available to buy". |
| CTA with store badges | Status panel: "Android app in development *for the Solana Seeker.*" | No store badges and no email capture. CTAs go to #how-it-works and #limits. |
| Footer card + giant wordmark | Same pattern | Methodology and limitations block; CoinGecko text link (no logo); © 2026 tradefolio.fi. |

Truthfulness: every number inside a mockup has a visible "Illustrative" tag or sits in a panel tagged "Illustrative data". The footer states that every figure on the page is illustrative and is not market data. There are no testimonials, user counts, ratings, logos, live prices or guarantees. Outcomes are always conveyed by text + icon (target, octagon-stop, clock) as well as colour.

CoinGecko: the guide (https://brand.coingecko.com/resources/attribution-guide) requires attribution next to displayed CoinGecko data, and forbids implying partnership or endorsement. The page displays **no** CoinGecko data, so it carries only a factual text mention with a link to https://www.coingecko.com/en/api ("The app is being built on market data from CoinGecko"). No logo is used. In-app data surfaces must later use "Data provided by CoinGecko" or "Price data by CoinGecko" next to the data.

## 3. Licence check

Source pages read in Brave on 2026-12-10:
- Listing https://www.framer.com/marketplace/templates/vaynex/: "VAYNEX — SaaS & Mobile App Landing Page", by PixelSwipe Lab, **Free**, **License: Limited** (links to https://www.framer.com/legal/community-terms), published and updated Oct 21, 2026. The only acquisition path is "Remix for Free" inside a Framer account.
- Framer Community Terms §7.3.1 "Limited Commercial License (Free Content)": the end user may "use and modify such Free Content in its own projects, including commercial projects". The end user may not "resell, redistribute, sublicense, share, publish, or make the Free Content available as a standalone asset", repost it on a competing marketplace, create competing templates/components/design assets, or claim ownership of it or "represent it as End User's original work". The licence is revocable and terminates on breach. §3 also forbids reverse-engineering or deriving source code from the Platform.

What this means for us:
- **Permitted** (but not used): remixing the template inside Framer and publishing it as our own site, under the Limited Commercial License, with Framer hosting. That requires a Framer sign-in, which this task forbids, and probably a paid Framer site plan for a custom domain (no spend without approval).
- **Not permitted / not done**: exporting or extracting the template's source, copying its images, icons, illustrations, logos or copy, or presenting the template as our original work.
- **Path taken (default)**: conventional web code (static HTML/CSS/JS with Vite) written from scratch. It reproduces the *visual language*: measured tokens, type pairing, layout rhythm and composition patterns. All assets are original: icons drawn on a 24px grid, phone mockups and charts in HTML/CSS/SVG, wordmark and favicon. Fonts are OFL. No Framer code, images or text were copied. Visual-language similarity (palette, type pairing, layout patterns) is not itself licensed content, but A0 or the founder may want a legal opinion before publishing on a public domain.

## 4. Remaining visual gaps against the reference (from same-width side-by-side)

1. **Display typeface**: Instrument Sans is narrower and more grotesque than General Sans, so headlines set tighter and slightly less rounded. This is the largest typographic difference. Using General Sans would need an explicit decision on the Fontshare ITF FFL.
2. **Fewer sections**: 8 content sections vs the reference's 13 blocks. The payments split, investment three-phone fan and connected-finance orbit are not reproduced, and the logo strip is deliberately omitted. The page is shorter (9,379px vs 14,023px at 1440).
3. **Motion**: Framer's spring (bounce 0.12) is approximated with `cubic-bezier(0.22,1,0.36,1)` CSS transitions, so there is no overshoot. The marquee speed (38s per loop) is our choice, not measured. Hover effects are simpler (1px lift).
4. **Hero phone position**: our phone sits ≈45px lower at 1440 (an extra disclaimer line under the CTAs). The floating cards differ in content and size.
5. **Mockup density**: the reference phone screens carry more UI detail (activity lists, transfer keypad). Ours are simpler.
6. **Tablet (810–1199)**: the reference has a dedicated tablet layout. Ours collapses splits and grids to one column with a 720px max width, and the hero cards hug the viewport edges.
7. **Mobile hero**: the reference overlaps one card across the phone. We overlap two (challenge, portfolio) and hide two (outcome mix, evidence) below 810px, and hide the portfolio card below 360px.
8. **Footer**: the reference wordmark sits on a deep-green band. Ours uses a lighter green gradient, and the wordmark is "tradefolio" without ".fi" for width.


## General Sans licence (T-A7-02, read 2026-12-10 UTC)

Source read in Brave: https://www.fontshare.com/licenses/itf-ffl — **ITF Free Font License (FFL), Version 2.0, 17 Aug 2026**. The General Sans page (https://www.fontshare.com/fonts/general-sans) lists the family as "Closed Source / ITF Free Font License".

Clauses relied on:
- **§01 Grant of License**: "a non-exclusive … license to access, download, install, store and use the Font Software for personal or commercial purposes, free of charge" and "You may use the Font Software in any media, including … Websites … at any scale and in any location worldwide." It also says "Use of the Fontshare API is optional and is not required for web use."
- **Notice to User**: "Fontshare may also make the Font Software available through the Fontshare API. In this case, the Font Software is delivered directly from servers used by Indian Type Foundry to the Licensee's website, without the Licensee having to download or host the Font Software."
- **§02 Limitations of Usage** forbids distributing the font files "through another font website, font library, marketplace, repository, download service … publicly accessible servers". Committing the files to a public Git repository would fall under this, so **no font files are committed**. The page loads `https://api.fontshare.com/v2/css?f[]=general-sans@500,600&display=swap` instead.

Consequences: the page now makes third-party requests to `api.fontshare.com` (CSS) and `cdn.fontshare.com` (WOFF2), so visitors' IP addresses reach ITF's servers. If that is unacceptable for privacy, §01 also permits self-hosting on our own web server, but only if the files stay out of the public repository (for example, added at deploy time). That is a founder/A0 decision; it is not done here.
