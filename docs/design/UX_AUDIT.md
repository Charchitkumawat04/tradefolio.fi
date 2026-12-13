# UX audit: website and app, before the design transformation

Task T-DT-01 · DL · 2026-12-13 (UTC) · Phase 1 of `docs/design/DESIGN_TRANSFORMATION_BRIEF.md`

This audit records what is on screen today and what is wrong with it. It does not choose the new visual direction; that is T-DT-03. The counts behind it are in `docs/design/COMPONENT_INVENTORY.md`.

## Summary

- **61 findings: 0 P0, 15 P1, 33 P2, 13 P3.** 22 on the website, 39 on the app.
- Nothing found blocks a task, leaks a secret or misstates the evidence, so there is no P0. The honest tone of the copy is the strongest thing on both surfaces and should survive the redesign.
- **Website:** technically sound (no horizontal scroll at five widths, visible focus, reduced motion respected) but built from a template. It is about 18 phone screens long, says the same four facts three to five times, and shows the real app at 41 to 71 % of its size with hand-built fake cards on top of it.
- **App:** the content is truthful and the structure is simple (three tabs), but every screen is a stack of rounded, bordered, shadowed cards full of 11 to 13 px text and trading codes. A second component system from the starter template still reaches the Profile screen.
- **The app audit is incomplete.** It rests on 20 still screenshots and a read of the source. The emulator task T-DT-02 is blocked, so loading, error, offline, empty and signed-in states, the swap and Activity screens, large text and TalkBack were not seen. Section 7 lists every gap.

## 1. What was inspected, and how

| Surface | What | How |
|---|---|---|
| Website, current `main` | 12 sections at 360, 390, 768, 1280 and 1440 px | Chromium through Playwright against `http://localhost:4320`, device pixel ratio 1. 65 screenshots plus 5 state captures. Measurements read from the DOM. |
| Website, live | First viewport at 390 and 1440 px | Same tool against `https://www.tradefolio.fi/` |
| Website, interaction | Mobile menu, keyboard order, focus ring, skip link, in-page anchors, reduced motion, dark scheme | Clicks and key presses in the same browser |
| App v0.1.3 | 12 release screenshots and 8 real-phone screenshots | Read each image |
| App source | Tokens, primitives, screens named in findings | Read only. Used to confirm a cause, never as a substitute for seeing the screen. |
| Automated check | Impeccable detector on the preview at 390 × 844, and on the source | 23 hits on the page in 8 rule kinds. On the two website source files it reported two hits, one of them a false positive ("flat type hierarchy": a static scan cannot resolve the stylesheet's sizes). On `mobile/src` it reported nothing because it does not parse React Native inline styles; that zero means "not checked". |

References used as yardsticks: the brief's anti-slop rules and auth requirements, Impeccable's audit and critique rubrics, the Web Interface Guidelines, and Expo's design-system and native-UI guidance (including its list of 20 "native slop" tells).

**Evidence path prefixes used below**

| Prefix | Full path |
|---|---|
| `WB/` | `docs/design/evidence/web-before/` (this branch). Width folders `360/` `390/` `768/` `1280/` `1440/`, plus `states/` and `live/`. |
| `SS/` | `docs/submission/screenshots/` |
| `PH/` | `docs/design/evidence/app-before-phone/` (on `main`, commit `30d33e4`) |

**Severity**

| | Meaning |
|---|---|
| P0 | Blocks the main task, breaks a hard rule in a way that could disqualify the entry, or misleads about risk |
| P1 | Clearly hurts understanding, trust or reachability for most users; fix in this transformation |
| P2 | Noticeable friction or inconsistency |
| P3 | Polish and clean-up |

## 2. Scores

### 2.1 Website (Impeccable audit, 0 to 4 per dimension)

| # | Dimension | Score | Main reason |
|---|---|---|---|
| 1 | Accessibility | 3 | Focus ring, skip link, keyboard order and reduced motion all pass. Small touch targets and 10 px text pull it down. |
| 2 | Performance | 3 | Live page about 290 KB transferred, loaded in about 1.1 s at 390 px (one unthrottled run). Two extra origins for the display font. 39 gradients, 52 shadows and 4 blur filters are paint cost that was not profiled. |
| 3 | Theming | 2 | 39 tokens, but 140 hex and 102 `rgba` literals sit outside them. No dark scheme. |
| 4 | Responsive design | 3 | No horizontal scroll at any tested width and a deliberate tablet layout. The screenshots shrink until they cannot be read, and two anchors land badly. |
| 5 | Implementation integrity | 1 | The structure is a template that would fit any product: eyebrow pill, heading, lead, card grid, repeated ten times, with decorative panels and fake UI. |
| | **Total** | **12 / 20** | Acceptable: significant work needed |

### 2.2 App (Impeccable native audit, 0 to 4)

Scored from screenshots and source only. Two dimensions cannot be scored without a running app.

| # | Dimension | Score | Main reason |
|---|---|---|---|
| 1 | Accessibility | 2 (provisional) | Roles and labels are set in the primitives. Text is mostly 11.5 to 13, two controls are under 48 dp (A-05, A-24), font scaling is capped. TalkBack was not run. |
| 2 | Performance | not scored | Nothing was measured on a device |
| 3 | Appearance and theming | 2 | Colour is tokenised; spacing and type are not. Light only. A second palette and a dark system dialog break the look. |
| 4 | Platform conformance | 1 | Four kinds of violation: content visible under the status bar, a hand-built header and back button instead of a top app bar, web-style gradient pill buttons, and two icon families. |
| 5 | Adaptivity | not scored | Portrait is locked in `mobile/app.json`. No other screen size, font scale or window mode was rendered. |
| | **Total** | **5 / 12 scored** | |

### 2.3 App usability heuristics (Nielsen, 0 to 4)

Only the six that still images can support.

| Heuristic | Score | Note |
|---|---|---|
| Visibility of system status | 3 | Live dot and "Last hourly close 04:00 UTC" are good. Welcome prices carry no time. |
| Match with the real world | 1 | R, R72, bp, "non-overlapping", "train and validation" |
| Consistency and standards | 2 | Six words for one concept; five pill components; two component systems |
| Recognition over recall | 2 | Codes must be remembered between card and detail |
| Aesthetic and minimalist design | 1 | Verdict stated three times; about ten items per card |
| Help and documentation | 3 | "How we test" is clear and reachable |
| **Total** | **12 / 24** | Control and freedom, error prevention, flexibility and error recovery were not scored: they need interaction or an error state. |

## 3. Website findings

Screens are named by section. Measurements are from the local preview unless marked "live".

| ID | Sev | Section | Finding | Evidence | Fix direction |
|---|---|---|---|---|---|
| W-01 | P1 | Footer | The giant footer wordmark reads "tradefolio", without ".fi". The name rule (AGENTS.md rule 9) is `tradefolio.fi`, always. It is also gradient-filled text (`main.css:453`). Source `web/index.html:416`. | `WB/390/12-footer.png`, `WB/1440/12-footer.png` | Write the full name in solid colour, or remove the oversized wordmark. |
| W-02 | P1 | Whole page | The page is 15,137 px tall at 390 px (about 18 screens) and 11,910 px at 1440. In 1,303 visible words it says "no edge" 5 times, the past-results notice 3 times, "no deposits" 3 times, custody 4 times, "paper" 14 times. "Paper portfolio" and "Virtual balance" are two headings for one thing. | `WB/390/01-hero.png` to `WB/390/12-footer.png` | Five or six sections. State each fact once, where it matters. Merge Play with Inside the app, and Limits with FAQ. |
| W-03 | P1 | Hero, Discover, Inside the app, Research, Get | Real app screenshots are shown too small to read: 293 px wide in the hero (0.71 of a 412 px phone), 232 px in Discover (0.56), 248 px in Research (0.60), 190 px in the fan at phone widths (0.46), 169 to 193 px at desktop (0.41 to 0.47). The product is the proof and visitors cannot read it. | `WB/390/01-hero.png`, `WB/390/04-discover.png`, `WB/390/06-inside-the-app.png`, `WB/1440/06-inside-the-app.png` | Fewer, larger screenshots. On phones show one at 0.85 or more of native width, or crop a real detail at full size. |
| W-04 | P1 | Hero | Four hand-built "floating cards" surround the phone (two at phone widths). The "Paper portfolio $10,000" card covers the screenshot's key sentence ("Tested, but no reliable edge after costs…") and the Plan 2 tab; "History challenge" covers the app's bottom navigation. Fake UI hides real UI. | `WB/1440/01-hero.png`, `WB/390/01-hero.png` | Remove the float cards. If a point needs calling out, annotate beside the screenshot. |
| W-05 | P1 | Pricing | 1,370 px tall at 390 px for an app that is free with nothing to buy. Shows "$20 / month, proposed" and a "Planned" badge. A price that cannot be paid reads as a product that is not finished. | `WB/390/09-pricing.png`, `WB/states/1440-anchor-pricing.png` | One short statement: free today, no paid tier available. Move it into the FAQ or the download block and drop "Pricing" from the header. |
| W-06 | P2 | Pricing | "Free · available now as an Android APK" and "Planned · not available to buy" are pill-shaped and sit where a button would. Neither does anything. | `WB/390/09-pricing.png` | Plain text, or make the first one the real download link. |
| W-07 | P2 | Every section | The same head block repeats ten times: bordered pill with a green dot, large heading, grey lead. The detector flags the hero instance as the default AI hero. | `WB/390/03-how-it-works.png`, `WB/390/05-play.png`, `WB/390/07-research.png` | Drop the eyebrow pills. Let each section open in the way its content needs. |
| W-08 | P2 | Footer, hero, header | Touch targets under 44 px: nine footer links 30 px tall; "See the research tools" 187 × 40; header brand 138 × 30; "Back to top" 64 × 15; inline "CoinGecko" link 67 × 16; desktop nav links 34 px tall. | `WB/390/12-footer.png`, `WB/390/01-hero.png` | 44 px minimum height or padding on every link that stands alone. |
| W-09 | P2 | Header, mobile menu | The header is translucent with a 22 px blur. At 390 px the open menu panel is also translucent, so hero text shows through behind the menu links. (Opening, `aria-expanded` and Escape all work.) | `WB/states/390-menu-open.png` | Opaque menu surface. Solid header once the page scrolls. |
| W-10 | P2 | In-page navigation | At 390 px "Signals" jumps to `#discover` and lands on a 480 px decorative panel; the section heading is 644 px further down. "How it works" lands with its first line at 40 px (390) and 64 px (1440), under the fixed header whose bottom edge is at 74 and 80 px. | `WB/390/04-discover.png`, `WB/390/03-how-it-works.png` | `scroll-margin-top` on sections. On phones put the heading before the media. |
| W-11 | P2 | How it works, Play, Limits, hero cards | Text below a readable size: 10 px status pills ("Default", "Coming soon", "Always" twice) and 11 px sub-labels. 34 style rules set 11 px or less. | `WB/390/08-limits.png`, `WB/390/01-hero.png` | 12 px floor for anything meant to be read. Most of it disappears with the fake UI. |
| W-12 | P2 | Limits, Discover, Research | Large green panels that carry no information. The Limits panel (about 480 px at 390) holds rings, a shield and four chips that repeat the text beside it. Research puts the phone inside concentric rings with four cards on coloured circular icons. | `WB/390/08-limits.png`, `WB/1440/08-limits.png`, `WB/1440/07-research.png` | Remove decoration that says nothing. State the limits as text. |
| W-13 | P2 | How it works | Four cards, each rotated, with gradient, shadow and a mono "01" to "04". The tilt makes four short steps harder to read. | `WB/1440/03-how-it-works.png`, `WB/390/03-how-it-works.png` | A straight numbered list. |
| W-14 | P2 | Hero, header, Get | One download link has two labels ("Download for Android", "Download the APK"). The header button "Get the app" goes to `#get`, not to the download, so it takes two steps. The page has 8 buttons. | `WB/390/01-hero.png`, `WB/390/11-get.png`, `WB/states/390-direct-link-get.png` | One label everywhere, for example "Download for Android (APK)". |
| W-15 | P2 | Hero (live only) | The live strip is a third dark pill block in the hero, 358 × 95 px at 390: "ETH / USD · 24h breakout · 12 Dec, 15:00 UTC close · No edge after costs · Resolved: stop hit first / record 472eebb7e57f…". It is written in the app's codes and pushes the phone almost out of the first viewport. Locally the strip is hidden because `/api/latest-signal` returns 404 in the preview. | `WB/live/390-first-viewport.png`, `WB/live/1440-first-viewport.png` | One plain sentence with a link to the record, placed after the download button or in the Discover section. |
| W-16 | P2 | Inside the app | Three phones in a 3-D fan. At 360 and 390 px the side phones are cut off by the viewport and none can be read. The welcome screenshot advertises a spot swap that is "coming soon". | `WB/390/06-inside-the-app.png`, `WB/1440/06-inside-the-app.png` | One readable screen at a time, or remove the section (see W-02). |
| W-17 | P2 | Play | Four identical cards: icon in a rounded square, heading, two lines. Flagged by the detector as the standard generated feature card. Cards also sit inside cards in three places. | `WB/390/05-play.png`, `WB/1440/05-play.png` | Say it in a sentence or a short list; show the real challenge screen instead. |
| W-18 | P2 | Get | Three buttons, a long lead, the checksum block and a peeking phone compete in one block, 1,253 px tall at 390. The copy buttons are 61 × 34 px in the preview and on the live site; the 44 px fix (`f73ff0a`) is in source but not built or deployed. | `WB/390/11-get.png` | One primary action. Checksums in a quiet block below. Deploy the existing fix. |
| W-19 | P3 | Hero | The note under the buttons is a dark pill that nearly touches both edges at 768 px. | `WB/768/01-hero.png` | Plain text line. |
| W-20 | P3 | Whole page | No dark scheme: with the system set to dark the page stays white and `color-scheme` is not declared. Acceptable for a landing page, but it is a decision nobody made. | Not captured; checked by emulating dark mode | Declare `color-scheme: light`, or design dark in T-DT-03. |
| W-21 | P3 | Source | Dead weight: Instrument Serif is imported and never applied; 8 of 31 icons are unused; 4 tokens are unused; `serif` class on nine elements does nothing; 30 inline `style` attributes. | `docs/design/COMPONENT_INVENTORY.md` §3 | Remove during the rebuild. |
| W-22 | P3 | Body copy | Seven paragraphs end with one word alone on the last line at 390 px. Inter is 71 % of the text. | Detector run, 390 × 844 | `text-wrap: pretty` on body copy. Typeface is a T-DT-03 decision. |

**What works on the website and should be kept**

- No horizontal scroll at 360, 390, 768, 1280 or 1440 px.
- A visible focus ring on every interactive element, a skip link, and a sensible keyboard order.
- Reduced motion is fully respected: no animation and no hidden content.
- The hero says what the product is and has the download button in the first viewport (button bottom at 557 of 844 px at 390).
- One icon family, drawn consistently.
- The copy never promises profit. It states the limits plainly.

## 4. App findings

The screen name is the app screen. "Source" means the cause was confirmed by reading the file; the screen itself is in the named screenshot.

| ID | Sev | Screen | Finding | Evidence | Fix direction |
|---|---|---|---|---|---|
| A-01 | P1 | Submission screenshots | `13-profile.png` shows a shortened wallet address in a public file. Five shots (05, 07 to 10) show other apps' notification icons in the status bar. | `SS/13-profile.png`, `SS/05-discover.png`, `SS/07-signal-detail.png` | Recapture with a throwaway wallet and a clean status bar (Android demo mode). For A0 and the founder. |
| A-02 | P1 | Profile, footer | The footer reads "tradefolio.fi v0.0.0 · paper trading by default · server tradefolio-api.tradefolio-backend.workers.dev". The release is v0.1.3. The string reads `mobile/package.json`, which still says `0.0.0` (`profile-screen.tsx:247`). It also prints the backend host name to every user. | `PH/profile-settings-about.png` | Show the real app version. Remove the server host from the release screen. |
| A-03 | P2 | Welcome | Status-bar icons are dark on the dark green background and cannot be read (estimated contrast 1.4 : 1). Source: the status-bar style follows the template theme, not the screen (`shell-ui-theme-status-bar.tsx:8`). | `SS/01-welcome.png`, `PH/welcome.png` | Light status-bar content on dark screens. |
| A-04 | P1 | Play, Paper portfolio (signed out) | Paper trading, the main practice feature, cannot be used without connecting a wallet and signing (`paper-screen.tsx:31`). The screen says "Paper portfolio" three times. The title and the button both read "Sign in with Solana"; the button carries a pen icon. The brief asks for "Sign in with wallet", a wallet icon, the value explained first, and no sign-in before features that can work without it. | `SS/12-paper-signed-out.png`, `SS/11-play.png` | Decision for T-DT-03 and A0: a local paper portfolio with optional sign-in to keep it, or a value-first sign-in. Either way: "Sign in with wallet", wallet icon, Solana in the secondary text. |
| A-05 | P1 | Profile, wallet card | The connected-wallet card is the starter template's component, not a tradefolio one. It shows the wallet's internal slug "phantom-wallet" as its title. The only way to disconnect is an 18 px power icon with no text and no minimum size (`wallet-feature-account.tsx:52-60`), so the touch target is about 18 dp against a 48 dp rule. | `SS/13-profile.png`, `PH/profile-top.png` | Rebuild with the app's primitives: wallet name in plain words, address, a labelled "Disconnect" button at 48 dp. |
| A-06 | P1 | Profile | The header says "Wallet connected" and the next card still asks to "Sign in with Solana". Connecting and signing in are two technical states shown as two unrelated things. | `PH/profile-top.png`, `SS/13-profile.png` | One account block with one current state and one next action. |
| A-07 | P1 | Discover, signal detail, Profile, How we test | Every container is the same card: 26 dp corners, a border and a shadow together (`primitives.tsx:30`). Accordion rows are each their own card. The chart sits in a card. Six explanation points are six cards. | `SS/05-discover.png`, `SS/07-signal-detail.png`, `SS/08-signal-evidence.png`, `PH/how-we-test-1.png` | Sections separated by space and hairlines. Keep a card only for an item that is tapped as a whole. |
| A-08 | P1 | Discover, signal card | About ten items per card: pair and interval, title, grade pill, direction, outcome with "−1.35R after costs", a bar, three percentages, "Plan 1 · 2781 past cases · 2020–2025 · not a probability", trigger time, "2 tested plans · see details", and a notice. Most of it is 11 to 13 px. | `SS/05-discover.png`, `SS/06-discover-signal-card.png`, `PH/discover-all.png` | Three lines: what happened, on which coin, and the verdict in plain words. Everything else on the detail screen. |
| A-09 | P1 | Signal detail | The verdict is stated three times. Three codes name one rule: "R72", "72h mean reclaim", "R72-1". The outcome appears twice in the plan card. | `SS/07-signal-detail.png` | Say the verdict once, at the top. Use one plain name for the rule. |
| A-10 | P1 | Signal detail, evidence | Opened evidence is written for a quant: "627 (331 non-overlapping)", "train and validation, descriptive only", "fee 10 bp + slippage 10 bp per side, half-spread 5 bp", "Not measured — the rule was not selected…". The target user is a beginner. | `SS/08-signal-evidence.png` | Plain sentence first ("Tested on 627 past cases. After typical fees it lost money on average."), exact figures under a "Details" level. |
| A-11 | P1 | Signal detail | The section "Paper trade this plan" is followed by "This signal is over…". A heading offers an action that is not available, with nowhere to go next. | `SS/09-signal-paper-cta.png` | When a signal is over, do not show the action. Offer the next useful step, such as the latest live signal or a challenge. |
| A-12 | P2 | Discover, signal detail | Coin logos are drawn by hand in code (`src/ui/coin.tsx:37-77`): an approximated ₿, a diamond for ETH, three bars for SOL. The brief bans improvised cryptocurrency logos. Licensed CC0 marks are already in the app and credited on the Licences screen, but only the swap and futures screens use them. | `SS/05-discover.png`, `SS/07-signal-detail.png`, `PH/licences.png` | Use the vendored marks everywhere and delete the hand-drawn ones. |
| A-13 | P2 | Welcome, challenge, Discover, signal detail, Paper, Profile | Labels that cannot be tapped are drawn as pills, the same shape as the filter chips that can: "Live signals · real history", "Market: SOL/USD hourly (aggregated index)", "Last hourly close 04:00 UTC", three pills in the plan card, "Paper portfolio", "Not in this build". One component, `Chip`, is both a button and a label (`primitives.tsx:229`). | `SS/01-welcome.png`, `SS/02-challenge.png`, `SS/05-discover.png`, `SS/07-signal-detail.png`, `SS/12-paper-signed-out.png` | Plain text for information. Pills only for filters and for one status per item. |
| A-14 | P2 | Discover | "0 of 24 listed rule–coin pairs are evidence-qualified" is the most important and most honest sentence in the product. It appears only after the last card. | `PH/discover-all.png` | Lead the screen with it, in plain words. |
| A-15 | P2 | Discover | A BTC card shows "Target hit first · +1.15R" next to "No edge after costs". One is this event, the other is the history, and nothing says so. A second grade, "Rule triggered · Not enough history to judge", uses a different icon with no explanation. | `PH/discover-all.png` | Label the two time frames: "This time" and "Over past cases". Explain grades once, in one place. |
| A-16 | P2 | Signal detail | Explanations come before actions. Three accordion cards, then two full-width outline buttons of equal weight, then a long disclaimer. | `SS/08-signal-evidence.png`, `SS/10-signal-actions.png` | Decide the one main action per screen and place it before the detail. |
| A-17 | P2 | Signal detail, chart | Chart labels are upper-case mono at 10 px and overlap the candles: "TARGET +1.5% · $1,479", "24H LIMIT", "ENTRY REF.", "STOP", "NOT A FORECAST". Rule 11 wording is "Not a forecast"; the label is present but shouted (`chart-html.ts:130,147,152`). A line of instructions sits above the chart. | `SS/07-signal-detail.png` | Sentence case, 12 px or more, labels kept off the data, a legend under the chart. |
| A-18 | P2 | Onboarding challenge | Two skips with different effects: "Skip" (top right) leaves onboarding, "Skip this one" skips the question. The title "Up or down? You decide." is repeated by the card's own question. Empty space fills the lower third. | `SS/02-challenge.png` | One skip. Ask the question once. |
| A-19 | P2 | Challenge reveal | The "Next challenge" button sits at the gesture bar. The explanation uses "72 bars before the cutoff" and "realized high-to-low range … 6.50% of the cutoff close". "cut-off" and "cutoff" both appear. | `SS/03-challenge-reveal.png` | Bottom inset under the button. Plain wording; one spelling. |
| A-20 | P2 | Welcome | Gradient background with a radial glow, a translucent "Live prices" card, and a pill. Prices carry no time. The middle of the screen is empty. The footnote promises a spot swap "coming soon" and is 11.5 px on green at about 3.4 to 4.1 : 1. | `SS/01-welcome.png`, `PH/welcome.png` | Direction is T-DT-03. Now: remove the swap mention, add "as of HH:MM UTC". |
| A-21 | P2 | All screens | The brand mark is the text character "↗" on a gradient tile (`onboarding-screen.tsx:142`). The same arrow means "price up" and "Long" elsewhere, so the logo and a data symbol are identical. | `SS/01-welcome.png`, `SS/05-discover.png` | A real mark that is not a data symbol (T-DT-03). |
| A-22 | P2 | Scrolling screens | Scrolled content is faintly visible behind the status-bar icons. The scrim is 94 % white, not opaque (`primitives.tsx:459`). | `SS/06-discover-signal-card.png`, `SS/08-signal-evidence.png`, `SS/10-signal-actions.png`, `PH/how-we-test-2.png` | Opaque scrim, or a real top app bar. |
| A-23 | P2 | Detail and Profile sub-screens | No top app bar. The header is hidden and replaced by a floating round back button and a title inside the scroll content (`market-screen.tsx:40`), so the title scrolls away and a long screen has no name. | `SS/07-signal-detail.png`, `PH/how-we-test-1.png`, `PH/licences.png` | Android top app bar with back and a fixed title. |
| A-24 | P2 | Signal detail, Play | Controls under 48 dp: the Plan 1 / Plan 2 and Challenges / Paper portfolio switches are 40 dp with no extra hit area (`primitives.tsx:365`). See also A-05. | `SS/07-signal-detail.png`, `SS/11-play.png` | 48 dp minimum in the shared components. |
| A-25 | P2 | Profile | Settings mixes unrelated things: a "Roadmap" card with a "Not in this build" pill, "Assets on Discover" chips, and About rows. The row "Methodology & limitations" opens a screen titled "How we test". "Methodology & limitations" and "Licences" share one book icon. Every row has a tinted icon tile. | `PH/profile-settings-about.png`, `PH/how-we-test-1.png` | Group by what the user wants to do. A row and its screen share one name. Icons only where they help find a row. |
| A-26 | P2 | Profile | "Activity · Recent signatures for this address" is blockchain wording for "your recent wallet activity". | `SS/13-profile.png`, `PH/profile-top.png` | Plain label. The Activity screen itself was not seen (section 7). |
| A-27 | P2 | Clear local data | The confirmation is an unstyled system alert: dark on a light-only app, upper-case teal "CANCEL" and "CLEAR", four sentences of body, and the destructive choice looks the same as cancel. | `PH/clear-local-data-dialog.png` | A dialog in the app's own style. A specific verb ("Clear data"). Two short sentences. |
| A-28 | P2 | Whole app | One concept has six names: signal, trigger, rule, setup, plan, case. "How we test" says "no reliable setup" where cards say "No edge after costs". "Sign in with Solana" and "Connect wallet" are used for neighbouring steps. | `PH/how-we-test-1.png`, `PH/how-we-test-2.png`, `SS/05-discover.png`, `SS/12-paper-signed-out.png` | A short glossary in `DESIGN.md`. One word per concept. |
| A-29 | P2 | Paper portfolio (signed out) | A gradient hero card, then "How a paper trade moves" with three tinted icon tiles. Decoration takes the space where an example portfolio could show what the feature is. | `SS/12-paper-signed-out.png` | Show the thing itself: an example portfolio. |
| A-30 | P2 | Whole app | Two component systems ship in the release. The wallet card (A-05) and the Activity screen are built with the starter template's library, with their own palette, icons (Ionicons) and type. | `SS/13-profile.png`; source `wallet-feature-account.tsx`, `wallet-feature-activity.tsx` | One system. Rebuild the two reachable template screens with tradefolio components. |
| A-31 | P3 | Onboarding challenge | The Up button is a green gradient and the Down button a near-black gradient. Primary buttons everywhere are gradients with a tinted shadow. Colour implies "up is good". | `SS/02-challenge.png` | Two equal, flat choices. Direction in T-DT-03. |
| A-32 | P3 | Discover | A "Good morning" greeting sits above the title. The app does not know the user, and it costs a line. | `SS/05-discover.png` | Remove. |
| A-33 | P3 | Signal detail | "Live record · 2 plan results · latest 200" does not say latest 200 of what. | `SS/10-signal-actions.png` | "The last 200 results". |
| A-34 | P3 | Licences | Lists Instrument Serif, which the app no longer loads. The TradingView URL breaks across two lines. A "Notice" label sits above ordinary text. | `PH/licences.png` | Match the list to what ships. Link text instead of raw URLs. |
| A-35 | P3 | Tab bar | A large grey press ripple spreads well beyond the tab. | `SS/13-profile.png` | Bounded ripple. |
| A-36 | P3 | Whole app | Light theme only. A user in system dark mode gets a bright app and dark system dialogs (A-27). | `PH/clear-local-data-dialog.png` | Decide in T-DT-03. |
| A-37 | P3 | Whole app, source | Text scaling is capped at 1.8 times, and 1.4 for the largest sizes (`text.tsx:43`). A user at Android's largest font setting gets less than they asked for. Not rendered. | Source only | Let text grow and let rows reflow. Test at 200 %. |
| A-38 | P3 | Whole app, source | Spacing has no scale: 249 literal values, 5 token uses, with 6, 10 and 14 used 98 times. 31 font-size overrides. | `docs/design/COMPONENT_INVENTORY.md` §2.4 | A spacing scale and a complete type scale in the tokens. |
| A-39 | P3 | Tags | Tag text is 9.5 px (`primitives.tsx:284`); chart axis text is 10 px. | `SS/07-signal-detail.png` | 12 px floor. |

**What works in the app and should be kept**

- The tone. "Your read matched what happened" and "not a probability" treat the user as an adult.
- The hatched "Hidden" zone on the challenge chart explains the game without words.
- Three labelled tabs.
- "Last hourly close 04:00 UTC" tells the user how fresh the data is.
- The shared components set accessibility roles, labels and states consistently.
- Error messages in source are specific and plain, for example "Market data is behind right now, so new paper orders are paused until it catches up." (`features/data/error-text.ts`). These were read, not seen on screen.

## 5. Patterns that read as AI-generated

Each row is judged against the anti-slop rules in the brief. "Verdict" is whether the pattern has a reason to exist in this product.

### Website

| # | Pattern | Where | Brief rule | Verdict |
|---|---|---|---|---|
| 1 | Green gradient hero with a radial glow and an arc | Hero, CTA (`WB/1440/01-hero.png`) | No decorative gradients; no neon glows | Decoration. 39 gradients in the stylesheet. |
| 2 | Blurred glass header, glass button, glass cards | Header, hero (`WB/states/390-menu-open.png`) | No glassmorphism | Decoration, and it hurts legibility in the menu. |
| 3 | Eyebrow pill with a dot above every heading | All ten sections | No excessive badges or pill-shaped labels | Template. 26 pill shapes on the page. |
| 4 | Floating fake-UI cards around a phone | Hero | No unnecessary cards; no repeated information | Harmful: they cover the real screen. |
| 5 | Icon-in-rounded-square + heading + two lines, in a grid of four | Play, Limits (`WB/390/05-play.png`) | No arbitrary coloured icon backgrounds; no meaningless decorative icons | Template. 17 icon tiles. |
| 6 | Tilted cards | How it works | No UI changes only because they look modern | Decoration. |
| 7 | Phone inside concentric rings; three-phone 3-D fan | Research, Inside the app | No gratuitous decoration; no cramped layouts | Decoration that shrinks the product. |
| 8 | Decorative panel with shield and floating chips | Limits | No meaningless decorative icons; no repeated information | Decoration. |
| 9 | Pricing table with a "Planned" tier | Pricing | No generic marketing copy | Template section with nothing to sell. |
| 10 | Giant gradient-filled wordmark in the footer | Footer | No decorative gradients | Decoration, and it drops ".fi". |
| 11 | Cards inside cards | Three places (detector) | No cards nested in cards | Not justified. |
| 12 | Mono "01" to "04" step numbers and mono micro-labels | How it works, hero cards | No UI changes only because they look modern | "Technical" styling without a technical reason. |
| 13 | Every section the same rhythm: pill, heading, lead, grid | Whole page | No generic marketing structure | The page could be re-skinned for any product. |
| 14 | Inter as the body face for 71 % of the text | Whole page | (Typography brief) | Common default. A T-DT-03 decision, not a defect by itself. |

### App

| # | Pattern | Where | Brief rule | Verdict |
|---|---|---|---|---|
| 1 | Everything is a card: 26 dp radius, border and shadow | All screens (`SS/05-discover.png`) | No unnecessary cards; no unnecessary borders or shadows; no excessively rounded containers | Systemic. Expo's list names it "Everything's a Card". |
| 2 | Pills for everything, five components | All screens | No excessive badges or pill-shaped labels | Systemic. |
| 3 | Gradient welcome screen with glow and a glass card | Welcome (`SS/01-welcome.png`) | No decorative gradients; no glassmorphism | Decoration. |
| 4 | Gradient buttons with a tinted shadow | Primary and dark buttons | No decorative gradients; no unnecessary shadows | Decoration. |
| 5 | Tinted icon tile on every settings row; three tiles on the paper screen | Profile, Paper | No arbitrary coloured icon backgrounds; no meaningless decorative icons | Decoration. One icon is reused for two rows. |
| 6 | Hand-drawn coin logos | Discover, detail | No improvised cryptocurrency logos | Direct breach. |
| 7 | Two icon families | Profile wallet card and Activity use Ionicons, the rest Lucide | No mismatched icon families | Direct breach, from the template. |
| 8 | A text arrow as the logo | Welcome | No meaningless decorative icons | Placeholder, not a mark. |
| 9 | "Good morning" greeting | Discover | No generic copy | Filler. |
| 10 | Hand-built header and round back button | Detail screens | (Platform conventions) | Expo's list names it "The Hand-Rolled Header". |
| 11 | The same statement repeated on one screen | Signal detail (verdict three times), Paper ("Paper portfolio" three times) | No repeated information | Direct breach. |
| 12 | Roadmap and "coming soon" inside the product | Profile, Welcome footnote | No generic marketing copy | Promises in place of features. |
| 13 | Upper-case mono chart labels | Signal detail | No UI changes only because they look modern | "Terminal" styling that lowers legibility. |
| 14 | System alert for a destructive confirm | Clear local data | (Platform conventions) | Acceptable pattern, unstyled result. |

Not found, and worth saying: no gamification (no streaks, points or confetti), no emoji used as icons, no testimonials, no entrance animation running at rest on the website.

## 6. A0's earlier critique, checked

A0's critique (`.impeccable/critique/2026-12-13T05-02-32Z__mobile-app.md` in the main checkout, 25 / 40, findings F1 to F12) was read after the screenshots, and each point was checked against an image. In this table `SS/05` means the file in `SS/` whose name starts with `05`, and `PH/discover-all` means `PH/discover-all.png`.

| A0 | Claim | Seen in | Result | Here |
|---|---|---|---|---|
| F1 | Cards too dense | `SS/05`, `SS/06`, `PH/discover-all` | Confirmed | A-08 |
| F2 | Jargon: R, R72, Plan n, bp | `SS/07`, `SS/08` | Confirmed | A-09, A-10 |
| F3 | "0 of 24" buried | `PH/discover-all` | Confirmed | A-14 |
| F4 | Verdict stated three times | `SS/07` | Confirmed | A-09 |
| F5 | Explanations before actions | `SS/08`, `SS/10` | Confirmed | A-16 |
| F6 | "phantom-wallet" label, unlabelled power icon | `SS/13`, `PH/profile-top` | Confirmed; source adds that the control has no minimum size | A-05 |
| F7 | Welcome footer mentions swap | `SS/01` | Confirmed | A-20 |
| F8 | Two Skips | `SS/02` | Confirmed | A-18 |
| F9 | Roadmap inside settings | `PH/profile-settings-about` | Confirmed | A-25 |
| F10 | "latest 200" | `SS/10` | Confirmed | A-33 |
| F11 | Prices without a time | `SS/01` | Confirmed | A-20 |
| F12 | R72 code shown to users | `SS/07` | Confirmed | A-09 |

Not in A0's critique and added here: the wrong version in the footer (A-02), the unreadable status bar (A-03), the sign-in wall on paper trading (A-04), connected versus signed-in (A-06), the card system (A-07), the dead-end action (A-11), hand-drawn logos (A-12), static pills (A-13), content under the status bar (A-22), the missing app bar (A-23), the dialog (A-27), the second component system (A-30) and the wallet address in a public screenshot (A-01).

My heuristic scores are lower than A0's on "match with the real world" and "aesthetic and minimalist design". The two totals are not comparable: A0 scored ten heuristics, I scored six.

## 7. Not inspected, and why

Nothing in this audit is claimed for the items below.

**App: blocked by T-DT-02.** The emulator shuts down about 20 seconds after boot (engineering branch, commits `b8be4ce` and `c9d046c`), so `docs/design/evidence/app-before/` does not exist. Touching the founder's phone is out of scope for this task. Not seen in any form:

| Not seen | Consequence |
|---|---|
| Loading, error, offline, stale-data and empty states on every screen | Their text was read in source; layout and tone on screen are unknown |
| Paper portfolio signed in: open position, pending order, history, reset, order result | The main practice flow after sign-in is unaudited |
| Activity screen | Known from source to be template UI; not seen |
| Swap screen and Futures screen | Not seen. Source describes in-app swap as "switched off" (`features/profile/roadmap.ts:40`), yet a route and a deep link to it exist. Whether a release user can reach the screen was not determined. |
| Market screen (chart by coin) | Not seen |
| Roadmap screen | Not seen |
| Wallet connect and sign-in sheets, sign-out, errors from the wallet | Not seen; never to be driven by an agent (AGENTS.md rule 12) |
| Dialogs other than "Clear local data" | Not seen |
| Large font sizes (130 %, 200 %), display size, bold text | Not rendered. A-37 is from source. |
| TalkBack reading order and labels | Not run |
| Small phones, tablets, landscape, split screen | Not rendered. Portrait is locked in config. |
| System Back and predictive back on every screen | Not tested |
| Press, focus and disabled states; motion; keyboard over inputs | Not visible in stills |
| Dark system theme | Only its effect on one dialog was seen |
| Performance on a device | Not measured |

**App: limits of what was seen.** The 20 screenshots come from one phone at 1080 × 2340. Colours and contrast in section 4 are computed from token values, not sampled from pixels.

**Website**

| Not inspected | Why |
|---|---|
| The live strip in the local preview | `/api/latest-signal` returns 404 under `vite preview`. Seen on the live site only. |
| Live site below the first viewport, and at 360, 768 and 1280 px | The packet asks for `main`; the live site was sampled at two widths to see the strip |
| Every screenshot individually | All 65 were captured. I looked at all 12 at 390, eight at 1440, three at 768 and one at 360. The 1280 set and the rest were checked by measurement (overflow, heights, target sizes), not by eye. |
| Safari, Firefox, real phones | One engine, Chromium |
| Screen readers | Not run. Landmarks and the skip link were checked through the DOM. |
| 200 % and 400 % zoom, text spacing overrides | Not tested |
| Throttled network, Core Web Vitals, layout shift from the font swap | One unthrottled load only |
| Print styles | A print rule exists; not rendered |
| FAQ answers opened | The word counts exclude them |
| Hover states | Not captured |
| Direct links to anchors | A first measurement was distorted by smooth scrolling and was discarded; W-10 uses clicks with a 2.5 s wait |

**Stale preview.** The preview on port 4320 was one commit behind source for the copy buttons (it renders 61 × 34 px; source says 44 px). Every other measured value matches source, because `git diff 84a00d8 HEAD -- web/` shows that one line only.

## 8. What fits before the freeze

The freeze is 2026-12-15 11:59 UTC, about two days from this audit. Ranked by user impact per hour of work. Hours are my estimates, not measurements.

Two facts shape the ranking:

1. **Any app change costs a full release**: version bump, signed build, new SHA-256 values on the website, a check on the physical phone by the founder (the emulator is down), and a deploy. That overhead is paid once, so app fixes should go in one batch or not at all.
2. **Website changes are cheap and reversible**, but each deploy needs the founder's approval.

### Batch 1: website, text and small CSS. About 3 hours, one deploy.

| Rank | Fix | Finding | Est. | Why it ranks here |
|---|---|---|---|---|
| 1 | Footer wordmark reads "tradefolio.fi" | W-01 | 5 min | A naming-rule breach on the public page |
| 2 | Deploy the copy-button fix that is already merged | W-18 | 0 (deploy) | Done work that users do not have |
| 3 | One label for the download link everywhere | W-14 | 10 min | Removes doubt at the one action that matters |
| 4 | Remove the two float cards that cover the hero screenshot | W-04 | 30 min | The first screen shows the real product's key sentence |
| 5 | Pricing shrinks to a short "free, nothing to buy" block; plan-status pills become text | W-05, W-06 | 45 min | Removes about one and a half phone screens and a false affordance |
| 6 | Opaque mobile menu | W-09 | 10 min | Legibility on the most used phone control |
| 7 | `scroll-margin-top` on sections | W-10 | 10 min | Navigation lands where it says |
| 8 | Footer links and "See the research tools" to 44 px | W-08 | 20 min | Touch reachability |
| 9 | Cut the repeated notices to one each | W-02 (part) | 45 min | Shorter page, same honesty |

### Batch 2: app, one build. About 4 hours of work plus the release overhead. Only if the founder can test on the physical phone.

| Rank | Fix | Finding | Est. | Why it ranks here |
|---|---|---|---|---|
| 1 | Real version in the Profile footer; remove the server host | A-02 | 15 min | A judge who opens Profile sees "v0.0.0" |
| 2 | Disconnect becomes a labelled 48 dp button; wallet shown by a plain name | A-05 | 45 min | The only unreachable control found |
| 3 | "Sign in with wallet" and a wallet icon, on the title and the button | A-04 (wording only) | 20 min | The brief's explicit requirement; copy only |
| 4 | Hide "Paper trade this plan" when the signal is over | A-11 | 30 min | Removes a dead end on the main screen |
| 5 | Vendored coin marks instead of hand-drawn ones | A-12 | 20 min | A direct breach of the brief, small change |
| 6 | "0 of 24…" moves to the top of Discover | A-14 | 20 min | The product's honesty becomes the first thing read |
| 7 | Light status-bar icons on the welcome screen | A-03 | 15 min | First screen of the app |
| 8 | Remove the swap mention from the welcome footnote; one Skip | A-20, A-18 | 20 min | First-run clarity |
| 9 | Segmented control to 48 dp; opaque status-bar scrim | A-24, A-22 | 10 min | Two one-line changes in shared components |
| 10 | Licences list matches what ships | A-34 | 10 min | Accuracy |

### No code needed

| Fix | Finding | Who |
|---|---|---|
| Recapture the submission screenshots with a clean status bar and a throwaway wallet | A-01 | Founder or EL, about 30 min |

### Does not fit before the freeze

These need the direction from T-DT-03 or carry too much risk for two days: the card system (A-07), signal card and detail restructure (A-08, A-09, A-10, A-16), a top app bar (A-23), the pill sweep (A-13), the glossary sweep (A-28), paper trading without sign-in (A-04 in full), removing the template component system (A-30), a dark theme, a spacing scale, and the website's restructure and larger screenshots (W-02 in full, W-03, W-07, W-12, W-13, W-16, W-17).

### Recommendation

Do batch 1. Do batch 2 only as a single build, and only if the founder can check it on the phone on 14 December; otherwise ship items 1 and 3 of batch 2 alone, or nothing. Do the screenshot recapture either way.

## 9. For A0

- The live website does not have the T-WF-01 copy-button fix. It is merged, not deployed.
- `docs/submission/screenshots/13-profile.png` contains a shortened wallet address (A-01).
- `mobile/package.json` still carries the starter's version `0.0.0`, display name and description (A-02).
- T-DT-02 being blocked leaves the gaps in section 7. A second pass on those states should follow once screenshots exist.
- Impeccable's "save the report" step writes outside the paths this task allows, so it was skipped. This file is the report.
