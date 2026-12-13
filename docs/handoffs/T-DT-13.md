# T-DT-13 handoff: the old green landing page with the new short messaging

EL · branch `agent/web` (from main) · 13 Dec 2026

The page keeps the design live today. Only its words change, to the simple mock's messaging (`.worktrees/design/docs/design/mocks/simple-landing.html`). Where the mock is looser than the QAS-verified page at `cdc4dd1`, the verified wording is used.

## Changed files

| File | Change |
|---|---|
| `web/index.html` | All text replaced per the section map. The head links, the icon sprite and the markup of the header, hero, cards, phones, CTA panel and footer are kept. |
| `web/src/main.css` | 35 lines appended in one marked block (`T-DT-13`); no existing rule changed. No new colour, font, radius or shadow. See below. |
| `web/src/main.js` | Removed the "latest live trigger" fetch (the hero example is now dated, not live). Added 7 lines that open a `<details>` when the URL hash points at it, so `#pricing` opens "Is it free?". The navigation and copy-button code is unchanged. |

## Criteria

| # | Result | Evidence |
|---|---|---|
| 1 Look unchanged | Kept | The CSS additions only fill gaps the removals left (`main.css`, end of file): <br>• the example card's inner lines (`.fc-meta`, `.fc-grade`, `.fc-notice`, using `--grey-50`, `--ink`, `--ink-muted` and the float-card type); <br>• three method cards instead of four; <br>• the Discover screenshot caption (the Play caption type); <br>• the Play screenshot centred alone; <br>• an FAQ answer that is a list; <br>• the footer CoinGecko link (the old footer-note link style); <br>• `scroll-margin-top: 100px` on `#pricing`, as `.faq-section` already has. <br>See `hero-1440.png`, `full-1440.png`. |
| 2 Words replaced | Done | Every heading, paragraph, list item, caption, FAQ answer and meta description (title, description, og and twitter) comes from the mock or the QAS-verified page. Nav labels follow the mock (How it works, Research, Questions, Download). |
| 3 Section map | Done | See "Section map" below. |
| 4 Notices | Done | The full three-sentence notice appears in the hero example card and in the caption under the Discover screenshot (the only other screenshot showing a signal). The FAQ "Is this financial advice?" answer contains all three sentences. The footer has "Past results don’t guarantee future results." |
| 5 Truth | Done | See "Truth" below. |
| 6 Anchors | Pass | Measured at 1440 × 900 with smooth scrolling off: <br>• `#how-it-works`, `#discover`, `#play`, `#research`, `#get`: section top at y = 0 (each section's own top padding clears the header, as before); <br>• `#limits`: alias at the top of the merged research section; <br>• `#pricing`: "Is it free?", opened, at y = 100 below the 80 px header; <br>• `#faq`: y = 100 (existing scroll margin); <br>• `#status`: kept as an alias for `#get`. |
| 7 Words and height | **319 words**; **6,551 px** at 390 × 844 | Counted in the browser: visible text nodes with every FAQ closed (summaries counted), excluding the notices, the two hash values, visually hidden text and the off-screen skip link. Per section: header 2, hero 78, proof row 7, how it works 54, discover 14, play 15, research 39, FAQ 34, get 43, footer 33. The old page was about 1,100 words. 1440 × 900 height: 7,109 px. No horizontal scroll at either width. |
| 8 Build | Pass | `npm ci` exit 0. `npm run build` exit 0. In `dist/index.html` each hash appears once. "v0.1.3" and "Version 0.1.3" each appear once. |
| 9 Preview and screenshots | Done | Preview on port 4340 (`npx vite preview --port 4340 --strictPort` in `web/`). The screenshots are listed below; each one was looked at. |

## Section map

**Hero**
- New headline (same two-line sans/serif markup), sub-line, one download button and the line under it ("Free. No trading happens in the app. Paper trades are virtual.").
- The eyebrow, the second button and the live strip are gone.
- The phone stays.
- The four float cards become one: the dated example ("An example the app published on 12 Dec 2026", ETH / USD 15:00 UTC, the claim, "Rule triggered · No edge after costs", the QAS-verified result line) plus the full notice.

**Proof row:** labels only (CoinGecko API, Solana Mobile, TradingView, Open source).

**How it works:** the mock's three steps replace the four old cards. The big words (Define, Replay, Count, Qualify) are gone.

**Discover split:** the phone screenshot stays, now captioned with the full notice. Heading "Every signal, checked against history." (6 words, from step 2) and the mock's sentence "Each trigger in the app shows its own verdict." The feature list and button are gone.

**Play panel:** heading "Practise without money." (from step 3) and one sentence. The challenge screenshot stays; the four tiles, the old caption and the pill note are gone.

**Research and limits:** merged into `#research`, with `#limits` as an alias:
- eyebrow "What the research found";
- heading "0 of 24 rule–coin pairs passed the test.";
- the mock's paragraph.

The research phone, insights, trust panel and trust grid are gone.

**FAQ:** the seven new questions and answers. "Is it free?" carries `id="pricing"`.

**Get the app**
- "Get the app", one line of new copy, one download button.
- The hash check is exactly as today: both values, labels and Copy buttons.
- The two extra buttons and the eyebrow are gone.

**Footer**
- New text: "Past results don’t guarantee future results. Data provided by CoinGecko."
- The existing column links are kept.
- The tagline is gone (it repeated the hero headline and pushed the word count over 320).

### Removed, so the founder can ask for them back

- The "Three tabs. One honest loop." phone fan (`#app`): the new messaging has no words for it.
- The "Proposed pricing" section with its two cards: the new messaging has no words for it. `#pricing` now opens the "Is it free?" answer.
- Also gone with their sections: the hero float cards (challenge, outcome bars, grade, $10,000 paper balance), the research insights, the "Honest by design" trust panel and the latest-live-trigger line.

## Truth (criterion 5)

- **Costs:** named as fees, spread and slippage in step 2, the research paragraph and the FAQ. The hero lede says "after costs" (the mock's line, as on the verified page).
- **Paper trades:** "virtual: no deposits, payouts or prizes" in step 3, the Play line and the FAQ.
- **"How was each rule tested?"** uses the `cdc4dd1` sentence, replacing the mock's "Each ended at the target, at the stop, or at the 24-hour limit.", which QAS failed. The new sentence: "The app shows the share of eligible cases that hit the target first, hit the stop first or timed out at 24 hours. Some cases had data gaps or no fill." The same-hour rule and "the sealed final test was never opened" are kept as verified.
- **Step 2** says "Its eligible past cases from 2020–2025" (the mock said "Its past cases"; "eligible" is from the verified page).
- **The example result line** is the verified "Plan 1 of 2, checked on 2,781 past cases, 2020–2025. This time the stop was hit first." The mock dropped "Plan 1 of 2".
- **No new numbers.**
  - 2,781, 0 of 24, 2020–2025, 48.6 MB and 0.1.3 are all on the verified page or in `release.config.js` on `agent/eng`.
  - Searching `dist/` for "every past trigger", "Each ended at", "neither within", "proposed", "$20" and "latest-signal" finds 0 matches.

## Known, unfixed on purpose

- **Third-party font request (QAS finding).** As the packet asks, the old page's Fontshare preconnects and General Sans stylesheet are kept exactly; the browser loads `api.fontshare.com` and `cdn.fontshare.com` on every visit.
- **The hero phone shows a different signal from the example card.** The phone screenshot (`detail.png`) shows the 11 Dec "Price moved back above its 72h average" trigger. The card beside it is the 12 Dec "Price broke above its 24h high" example, with its own date caption. `discover.png`, already on main, shows the 12 Dec example at the top. If A0 wants the phone and the card to match, swapping the hero image to it is a one-line change. I left it because the packet says the phone stays.
- **APK check steps:** the old FAQ "How do I check the APK is genuine?" is not among the seven new questions, so the page shows the two hashes without how-to steps. The mock had steps in a "Check the file before you install" disclosure; adding one would be a new component in the CTA panel.
- **Smooth scrolling:** the old `scroll-behavior: smooth` is kept (old design).

## Screenshots (`docs/design/evidence/T-DT-13/`)

| File | What |
|---|---|
| `hero-390.png` | Hero at 390 × 844 after the entrance animation |
| `example-390.png` | The example card with its notice over the phone, 390 |
| `full-390.png` | Full page at 390 after scrolling so every lazy image loaded (all 3 images loaded) |
| `faq-tested-390.png` | "How was each rule tested?" open, showing the verified wording |
| `hero-1440.png` | Hero at 1440 × 900 |
| `full-1440.png` | Full page at 1440 after scrolling (all images loaded) |

In full-page captures, the fixed header appears where the page was scrolled when the capture started. That is a capture artefact, not a layout overlap.

## Commands

```
cd .worktrees/web/web
npm ci                                       # exit 0
npm run build                                # exit 0
npx vite preview --port 4340 --strictPort    # running
```

Not tested: a screen reader, a real phone, widths other than 390 and 1440.

**Fix after QAS (criterion 4):** the hero phone (`detail.png`, the 11 Dec 72h-average trigger) is now its own `<figure>` with a `figcaption` holding the full three-sentence notice, in the Discover caption type on a 90 % dark-green backing. It is absolutely placed inside the hero stage: right of the phone at 1440 and 1024; across the stage foot at 390 and 360, with the example card raised above it (its own notice kept). Page heights are unchanged (6,551 at 390, 7,109 at 1440). At 820 it overlaps the phone edge by 10 px, like the old float cards.
**Checked:** `npm run build` exit 0; preview on 4340 restarted; new `hero-390.png` (scrolled to the stage foot) and `hero-1440.png`, both looked at; no overlap between the caption and the example card at 360 or 390.

## Round 2 (UXR 87/100, one P1; `docs/reviews/ux/T-DT-13.md` in the qa worktree)

1. **P1, focus under the header:** `html { scroll-padding-top: 96px }` (90 px below 810 px wide), replacing the two per-element scroll margins, plus a `focusin` guard in `main.js` that scrolls any focused control the browser leaves behind the header. Tab and Shift+Tab through the whole page after each scroll settles: 390, 54 forward and 54 back; 1440, 60 forward and 59 back from the last link. No focused control sits under the header in either direction (the skip link sits above the header by design).
2. **Menu and "How it works":** the phone menu closes when focus leaves it (Tab past Download, or Shift+Tab out); Escape still returns focus to Menu. "How it works" lands at y=150 under a header that ends at 74 (390); `#pricing` still opens its answer.
3. **One story in the hero:** the hero phone now shows `discover.png`, which opens on the card's own signal (ETH, 24h high, 12 Dec 15:00 UTC, 2,781 cases, stop hit first). `detail.png` (11 Dec, 72h average) moves to the Discover section, under its own full-notice caption. Alt texts name each signal and date. No new numbers.
4. **Download:** both buttons go straight to `releases/download/v0.1.3-hackathon/tradefolio-fi.apk`, as at cdc4dd1 (checked: 302 to the release asset; nothing downloaded). Get the app has one closed disclosure, "Check the file before you install", holding the verified cdc4dd1 steps and the install-permission sentence. The hashes stay visible above it, once each in `dist`.
5. **Copy:** accessible names "Copy APK hash" and "Copy certificate hash" (the visible label stays "Copy"). Pressing one clears the other's "Copied", and the status line names the hash (cdc4dd1 behaviour). Checked: after APK then certificate, only the certificate button says Copied and the clipboard holds the certificate hash.
6. **Words:** 308 at 390 and 314 at 1440, by the reviewer's method (closed answers, notices, hash values and hidden labels left out). The disclosure summary adds 6; moving the install-permission sentence into it removes 13. Heights are 6,560 and 7,139 px.
- Evidence: new `hero-390.png`, `hero-1440.png`, `get-390.png`, `get-steps-390.png` and `get-1440.png`, each looked at. `npm run build` exit 0; the 4340 preview restarted.
