# T-DT-13 · 87/100 · No P0 · P1: fixed header hides keyboard-focused FAQ questions at both widths

**Return to EL.** The green page is immediately recognizable and the short messaging works. Keep that direction. The [release gate](../../RELEASE_CHECKLIST.md) requires 90 and no P1. The most important repair is to keep the focused question visible when moving backwards, even with the menu closed.

UXR · 2026-12-13 UTC · Playwright, normal motion, 390 × 844 and 1440 × 900. Compared `https://www.tradefolio.fi/` with the supplied `http://localhost:4340/` preview (`agent/web` HEAD `e2f47a3`), against the T-DT-13 packet, handoff, `simple-landing.html`, `SIMPLIFY.md` §10 and verified wording at `cdc4dd1`. The founder’s live green design, not the shelved white design, is the visual standard. AC4, 5 and 8 remain with QAS.

## Acceptance

| AC | Verdict | Rendered evidence |
|---|---|---|
| 1 · Look | **PASS** | [Live phone](evidence/T-DT-13/live-hero-390.png) → [preview](evidence/T-DT-13/preview-hero-390.png); [live desktop](evidence/T-DT-13/live-hero-1440.png) → [preview](evidence/T-DT-13/preview-hero-1440.png). Same translucent header, green gradient and arc, centered General Sans headline (46 / 84 px), white pill button and framed phone. The same tilted cards, pale panels, dark download panel and oversized footer survive the cuts. |
| 2 · Words | **PASS** | Checked closed copy, all seven expanded answers, title and standard/social descriptions. The shared headline is in the mock. The old marketing paragraphs, live strip, pricing pitch and long footer are gone. The dated plan, eligible cases and [data gaps / no fill](evidence/T-DT-13/test-390.png) use the permitted verified wording. Retained labels, links, hash UI and phone graphics fit the map. |
| 3 · Map | **PASS** | [Phone](evidence/T-DT-13/preview-full-390.png) and [desktop](evidence/T-DT-13/preview-full-1440.png): one hero download, dated example, four proof labels, three steps, Discover and Play each with phone, short heading (5 / 3 words) and one sentence. One zero-of-24 research section, seven questions, Get with two hashes, short footer with existing links. No fan or pricing cards. See P2 below for the conflicting examples. |
| 6 · Anchors | **PARTLY** | All eight fragments resolve by footer click and Tab → Enter at both widths. At 390, [How it works](evidence/T-DT-13/how-390.png) starts at y=60 under the header ending at 74, also via Menu. At 1440 it clears at 84 vs 80. The other destinations are usable; see below. |
| 7 · ≤320 words | **PASS at 390; over at 1440** | **319 words, 6,551 px** at the specified reporting size. Desktop has **325** because the expanded header adds six words. If the cap applies at both widths, trim five words by the handoff convention. |

### Size with FAQ and menu closed

| Viewport | Live height | Preview height | Screens | Visible words |
|---|---:|---:|---:|---:|
| 390 × 844 | [15,250](evidence/T-DT-13/live-full-390.png) | [6,551](evidence/T-DT-13/preview-full-390.png) | 7.76 | 319 |
| 1440 × 900 | [12,025](evidence/T-DT-13/live-full-1440.png) | [7,109](evidence/T-DT-13/preview-full-1440.png) | 7.90 | 325 |

Scrolled through both pages to load images, returned to top, no horizontal overflow. Counted visible text-node words containing a letter or digit, including summaries, excluding answers, notices, hash values, hidden labels and skip link. Header 2 / 8, hero 78, proof 7, steps 54, Discover 14, Play 15, research 39, FAQ 34, Get 43, footer 33. Counting each visually joined `tradefolio.fi` wordmark as one rather than two gives **317 / 323**; the pass/fail split is unchanged.

## Interaction results and defects

- **P1 · Hidden keyboard focus.** Fresh top, menu closed, pause for scrolling between sections. At 390, Tab ×12 to the lower Download, then Shift+Tab once: [“What are the limits?”](evidence/T-DT-13/reverse1-390.png) occupies y≈0–69 behind the header; the ring looks like it belongs to the header. At 1440, Tab ×15 to that Download, then Shift+Tab ×7: [“Is it free?”](evidence/T-DT-13/reverse7-1440.png) is similarly invisible. Both matched `:focus-visible` and center hit-testing returned the header after settling. [Phone first question](evidence/T-DT-13/reverse7-390.png) is also partly covered. Reserve clearance for focused controls, not just fragment targets. All seven disclosures otherwise opened and closed by click and Enter/Space on both widths.
- **P2 · Navigation clearance.** The [phone heading](evidence/T-DT-13/how-390.png) loses its top 14 px. The expanded menu also stays over the page as Tab leaves [the menu for Download](evidence/T-DT-13/menu-tab-390.png) and [continues into FAQ](evidence/T-DT-13/tab-faq-390.png); Escape restores Menu focus. Close it when focus leaves. `#discover` reaches the feed, `#play` the challenge, `#research` and `#limits` the merged finding, `#faq` Questions and `#get` [Get the app](evidence/T-DT-13/get-1440.png). `#pricing` opens the free answer at y≈100 by link and fresh load on [phone](evidence/T-DT-13/pricing-390.png) and [desktop](evidence/T-DT-13/pricing-1440.png).
- **P2 · Different ETH examples look like one.** The [overlaid card](evidence/T-DT-13/example-390.png) describes a 12 Dec 24-hour breakout, but the underlying phone shows an 11 Dec 72-hour average reclaim. Match the image to the card or explicitly identify separate examples.
- **P2 · Download works, but the next step is unclear.** Both Android buttons issued the same GitHub latest-release request by click and Enter at both widths. They open [v0.1.3 release notes](evidence/T-DT-13/release-1440.png), not a file. Scroll to [Assets → tradefolio-fi.apk](evidence/T-DT-13/asset-390.png); click at 390 and Enter at 1440 each started that download, then I cancelled it. No installation or byte verification. [Get](evidence/T-DT-13/get-390.png) explains browser installation permission but neither where to find the APK nor how to compare its hash before opening. Keep the panel; explain the handoff and link verification instructions.
- **P2 · Copy feedback is ambiguous.** Both buttons have the accessible name “Copy”. All eight permitted writes (two hashes × two inputs × two widths) matched the selected displayed value on browser clipboard readback. Denial selected the correct text for both hashes at both widths. In quick succession [both can say Copied](evidence/T-DT-13/copy-390.png) although only the last value remains. Give each a distinct name and clear the previous confirmation.

## Whole-page rubric

| Criterion | Score | Evidence |
|---|---:|---|
| Visual hierarchy | 11/12 | [Single dominant action](evidence/T-DT-13/preview-hero-390.png); the dated judgment is below the first phone view. |
| Spacing and layout | 9/10 | [Panels and gutters](evidence/T-DT-13/preview-full-1440.png) hold; the [phone anchor](evidence/T-DT-13/how-390.png) clips its title. |
| Typography | 7/8 | [Headline and lede](evidence/T-DT-13/preview-hero-1440.png) are clear; [embedded chart text](evidence/T-DT-13/example-390.png) is tiny. |
| Icon consistency | 8/8 | [Download glyph](evidence/T-DT-13/get-390.png) and [FAQ plus/close pair](evidence/T-DT-13/pricing-390.png) keep consistent roles. |
| Information density | 9/10 | [Much shorter scroll](evidence/T-DT-13/preview-full-390.png); desktop narrowly exceeds the cap. |
| Navigation and usability | 10/12 | [Pricing redirects well](evidence/T-DT-13/pricing-1440.png); persistent mobile overlay and indirect APK path add friction. |
| Onboarding | 10/12 | [Free, virtual, Android](evidence/T-DT-13/preview-hero-390.png) is clear. [Verification](evidence/T-DT-13/get-390.png) assumes prior knowledge. |
| Brand distinctiveness | 10/10 | [Green hero, raised cards and footer](evidence/T-DT-13/preview-full-1440.png) remain recognizably one page. |
| Accessibility | 5/8 | [Reverse focus disappears](evidence/T-DT-13/reverse7-1440.png); two identical Copy names. |
| Interaction feedback | 4/5 | [FAQ state](evidence/T-DT-13/test-390.png) and [individual confirmation](evidence/T-DT-13/copy-1440.png) work; rapid copies leave conflicting states. |
| Copywriting | 4/5 | Concise [method](evidence/T-DT-13/how-390.png), but [two ETH stories](evidence/T-DT-13/example-390.png) undermine the example. |
| **Total** | **87/100** | **Three points below threshold; the P1 independently blocks UX sign-off.** |
