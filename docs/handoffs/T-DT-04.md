# T-DT-04 handoff: landing batch 1 and the "Checked" hero

Owner: EL (Claude Opus 5.5). Branch: `agent/eng`. Not deployed.

## Result

The landing hero is rebuilt to DL's Checked mock, and batch 1 is done: ranks 1 and 3 to 9 (W-01, W-14, W-04, W-05, W-06, W-09, W-10, W-08 and part of W-02). Rank 2 was already live.

Files changed: `web/index.html`, `web/src/main.css`, `web/src/main.js`, `web/package.json` and `web/package-lock.json`. `web/worker.js` is unchanged.

## Acceptance criteria

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Batch 1 ranks 1, 3–9 | done | table below |
| 2 | Hero matches the Checked mock | done | `after-390-first-viewport.png`, `after-1440-first-viewport.png` |
| 3 | Hero signal uses real published figures | done | sources below |
| 4 | No horizontal scroll; targets ≥ 44 px; visible focus; reduced motion | done, one exemption | measurements below |
| 5 | Notices, both SHA-256 values, FAQ, verify block | done | counts below |
| 6 | `npm run build` exits 0; preview on 4330 | done | commands below |
| 7 | Before and after screenshots at 390 and 1440 | done | `docs/design/evidence/T-DT-04/` |

## Batch 1, finding by finding

| Finding | What changed |
|---|---|
| W-01 footer wordmark | Removed the gradient "tradefolio" giant word (`.footer-word`). The full name stays in the header wordmark and in the footer brand. |
| W-14 one download label | Every download link reads **Download for Android (APK)**: header, mobile menu, hero and download panel. All go straight to the GitHub `releases/latest` URL; the header no longer links to `#get`. |
| W-04 float cards | Removed with the old hero. This also removes the fake Up/Down/Skip card (UXR M5) and the 31/62/6 % bars shown without their sample (UXR M2). |
| W-05 pricing | Removed the Pricing section and the Pricing links in the header and footer. It is now one FAQ item, "Does it cost anything?", which says the app is free, there is nothing to buy, no paid plan is available, and risk information never sits behind a paywall. The item carries `id="pricing"` so old `#pricing` links still land. |
| W-06 plan-status pills | Gone with the pricing cards. |
| W-09 header and menu | The header is sticky, solid white, with a hairline bottom border; there is no glass or blur. The mobile menu is opaque white. Escape closes it and returns focus to the toggle (checked). |
| W-10 anchors and order | `html { scroll-padding-top }` plus `scroll-margin-top` on every `main section[id]` and `details[id]` clear the 60–64 px header. In both `.split` sections (Discover and Limits) the text now comes before the media in the DOM, so phones read the heading first. From 810 px, `order: -1` puts the media back in the left column. |
| W-08 touch targets | 44 px minimum height on header links, wordmark, menu items, footer links (also 44 px wide, since "Play" was 28 px), the footer brand, "See the research tools" and "Back to top". |
| W-02 (part) repeated notices | Counts below. I also corrected the Discover and Limits leads, which claimed every card says "No edge after costs" (UXR M1: BTC shows "Not enough history"), and dropped the duplicate "Virtual balance" tile and the sign-off line that repeated the notice. |

**Inline-link exemption:** the CoinGecko attribution link in the footer note is 67×16. It is a link inside a sentence, which WCAG 2.5.8 exempts. Making it 44 px tall would break the paragraph's line spacing. I left it as is.

## Hero (criteria 2 and 3)

The content order follows the mock:
1. wordmark
2. serif `h1` "Question every trading edge."
3. lead
4. one blue primary button
5. small print
6. the example signal

The example signal, in order:
- caption
- ETH / USD meta row
- the claim in Literata
- "The rule says go long." in Literata italic
- the pencil-blue check: x mark, "Rule triggered", **No edge after costs**, and "Checked on 2,781 past cases, 2020–2025. This time the stop was hit first."
- the notice

Desktop (≥ 900 px) uses the mock's grid: 1.1fr / 0.9fr columns, a 72 px gap, `h1` at 72/76 px.

The header download link is a pencil-blue outline button, so the hero button remains the page's one filled primary button.

The figures come from the app as it ran on the emulator in T-DT-02. They appear in `docs/design/evidence/app-before/10-discover-all-p1.png` and `23-signal-noedge-p1.png`:
- ETH / USD
- "Price broke above its 24h high"
- Long
- "Rule triggered · No edge after costs"
- "Stop hit first"
- "Plan 1 · 2781 past cases · 2020–2025"
- "Triggered 12 Dec 15:00 UTC"

Nothing is invented. Two departures from the mock:
- **Caption.** The mock says "The latest live signal, with our check". The example is static, so it will not stay the latest. I wrote "One live signal, with our check". The footer adds that the signal at the top is one the app published on 12 Dec 2026.
- **Notice line.** The mock says only "Past results don’t guarantee future results." I wrote "Historical research, not financial advice. Past results don’t guarantee future results." That keeps both required notices together under the evidence they qualify.

The old live strip (`/api/latest-signal`) is removed from the page along with its JS. The Worker route is untouched and now unused by the page. If the founder wants the example to be live again, that is a follow-up task. It needs the Worker running in dev to test, and it would change the honesty of the static figures.

## The join between the two colour worlds

The white hero ends on a single `#e1e5ea` hairline, with no gradient between it and the sections below. The green sections start 40 px below it.

I judged the page coherent without restyling more sections:
- The sections below sit on white panels with pale-green surfaces.
- The header and hero are their own white band.

It does read as two styles, however: serif and blue above, General Sans and green below. Restyling the rest is out of scope by the packet, and I did not do it. If the founder wants one world, it is the natural next batch.

## Fonts (self-hosted; no new third-party requests)

| Package (exact pin) | Imported CSS | Files the browser loads for English | Licence |
|---|---|---|---|
| `@fontsource-variable/literata` 5.3.1 | `wght.css`, `wght-italic.css` | `literata-latin-wght-normal.woff2` (52 kB), `literata-latin-wght-italic.woff2` (54 kB) | SIL OFL 1.1, `node_modules/@fontsource-variable/literata/LICENSE` |
| `@fontsource-variable/libre-franklin` 5.3.1 | `wght.css` | `libre-franklin-latin-wght-normal.woff2` (29 kB) | SIL OFL 1.1, `node_modules/@fontsource-variable/libre-franklin/LICENSE` |

Vite bundles the files into `dist/assets/` and serves them from our own origin. The other subsets (latin-ext, cyrillic, greek, vietnamese) are also in `dist`. Browsers fetch them only through `unicode-range`, so English pages never download them.

Third-party hosts seen in the page's resource timing: `api.fontshare.com` and `cdn.fontshare.com`. These are the existing General Sans requests, unchanged.

Other assets:
- **ETH coin mark:** cryptocurrency-icons 0.18.1, CC0-1.0, inlined in the sprite. It is the same file as `mobile/src/assets/icons/coins/eth.svg`, whose CC0 text is in `mobile/src/assets/icons/coins/LICENSE.md`.
- **x mark:** the existing sprite `#i-close`, an x drawn with two lines, at stroke 2.6. I did not vendor Lucide. That keeps the page free of new dependencies, and the glyph is the same shape.

## Measurements

All checks were run in Playwright against `vite preview` on :4330, with reduced motion emulated.

| Width | Horizontal scroll | Targets < 44 px | Header after scrolling 3000 px |
|---|---|---|---|
| 360 | none | CoinGecko inline only | top 0 (sticky) |
| 390 | none | CoinGecko inline only | top 0 |
| 768 | none | CoinGecko inline only | top 0 |
| 1280 | none | CoinGecko inline only | top 0 |
| 1440 | none | CoinGecko inline only | top 0 |

- **Focus:** the hero button shows a solid 3 px `#1d3fd0` outline, and the header and hero use the same ring. The other sections keep their green ring, and the dark download panel keeps its pale ring.
- **Reduced motion:** the hero has no animation at all now. Entrance reveals are switched on immediately by JS. The existing reduced-motion block (marquee, button hover) is unchanged.
- **Page height:** 390 px went from 15,137 to 12,433 px; 1440 px went from 11,930 to 9,785 px. Visible words dropped from 1,276 to 977.

## Notices and verify block (criterion 5)

Counts are from `document.body.textContent`, which includes closed FAQ answers.

| Phrase | Before (visible text) | After (all text) |
|---|---|---|
| "Historical research, not financial advice" | 2 | 1 (hero) |
| "Past results don’t guarantee future results" | 2 | 1 (hero) |
| "No edge after costs" | 4 | 1 (hero example) |
| "no deposits" | 3 | 2 (hero small print; decorative Limits chip, `aria-hidden`) |
| "custody" | 5 | 2 (hero small print; decorative Limits chip) |
| "security review" | 4 | 2 (FAQ swap answer; proof row "Open source with published security reviews", a different claim) |
| "paper" | 14 | 8 |

- **Before counts:** these came from `innerText`, which leaves out closed FAQ answers, so the before numbers are a floor.
- **SHA-256 values:** APK `ad80a110…320dc8` and signing certificate `fbad4bb1…ad60ca` each appear once, in `#apk-sha` and `#cert-sha`.
- **Copy button:** clicking it changes the label to "Copied" and the status line to "Copied to clipboard".
- **FAQ:** the new `#pricing` item opens on click. There are 7 FAQ items, up from 6.

## web-design-guidelines pass

I ran the bundled skill (pinned upstream 434b7f9) on the three changed files.

Fixed:
- The sticky header could cover keyboard focus: added `html { scroll-padding-top }`.
- The brand name lacked `translate="no"`: added it to the wordmark.
- There was no `touch-action: manipulation`: added it on `a`, `button` and `summary`.
- The count in new copy was a word: "eight rules" became "8 rules".
- Also fixed in the same pass: the menu download button was not full width.

Left as they are:
- **No font preload.** Vite hashes the file names, so a preload link would need a build plugin. `font-display: swap` is in place.
- **Hard-coded date "12 Dec, 15:00 UTC".** It is static copy with a machine-readable `<time datetime>`, not a value rendered at run time.

## Impeccable design hook

At the end of the session the hook reported `flat-type-hierarchy` on `web/index.html`: "heading and body roles separated by less than 1.25× at every step". The hook reads `index.html` alone, but all sizes live in `src/main.css`. The rendered sizes at 390 px are:

| Step | Sizes | Ratio |
|---|---|---|
| hero `h1` → example claim | 45 → 25 px | 1.8× |
| example claim → hero lead | 25 → 17.5 px | 1.43× |
| section `h2` → lead | 34 → 16 px | 2.1× |

At 1440 px the steps are wider: `h1` 72 px, `h2` 52 px. The only step under 1.25× is the card `h3` against card text (17 → 15 px), which predates this task.

I left it as is and did not register an exception with `impeccable hooks ignore-value`, because that writes Impeccable configuration outside the paths this packet allows. This is the same handling as in T-DT-03.

## Not done (outside batch 1)

- UXR M4: both copy buttons are still labelled "Copy".
- The proof row and the sections below are not restyled into the Checked world.

## Commands and exit codes

```
cd web && npm install --save-exact @fontsource-variable/literata@5.3.1 @fontsource-variable/libre-franklin@5.3.1   # exit 0, 0 vulnerabilities
cd web && npm run build                                                                                          # exit 0 (vite 8.3.8)
vite preview --port 4330 --strictPort                                                                            # running in the background, serving web/dist
```

Screenshots are in `docs/design/evidence/T-DT-04/`:
- `before-390-first-viewport.png`, `before-390-full.png`, `before-1440-first-viewport.png`, `before-1440-full.png`
- `after-390-first-viewport.png`, `after-390-full.png`, `after-390-menu-open.png`, `after-1440-first-viewport.png`, `after-1440-full.png`

For the after full-page shots, lazy images were forced to load first so the phone screens are not blank. The before shots were taken without that, so some phone screens appear empty there.
