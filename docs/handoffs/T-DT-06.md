# T-DT-06 handoff: landing page correction round 1

Owner: EL (Claude Opus 5.5). Branch: `agent/eng`.
- Commit: see `git log` for the "T-DT-06" commit; the hash is in the final report.
- Not deployed. `mobile/` was not touched.
- The preview on port 4330 still runs and serves this build.

## Result

The whole landing page is now in the Checked world (DESIGN.md §5 and §12), not only the hero. Both P1s are fixed:
- **D01:** the full signal notice is on the hero example and under the app screenshots.
- **D02:** there is no menu and nothing sticky, so nothing can cover keyboard focus.

Every other defect, D03 to D16, is fixed. None was declined. QAS's two FAILs are cleared:
- the per-signal notice is complete;
- the page makes no third-party request.

What changed:
- The page now has seven sections in DESIGN.md §12 order: hero, how it works, what you see, research, questions, download, footer.
- It is **9.17 screens tall at 390 × 844**. It was 14.8 at review, and the target was 10 or fewer.
- No gradient, box-shadow, backdrop filter, pill, eyebrow, device frame, rotated card or scroll reveal is left.
- The page uses one font pair, Literata and Libre Franklin, both self-hosted. General Sans, Instrument Sans, Instrument Serif, Inter and Geist Mono are gone: the Fontshare link is removed and the four packages are uninstalled.

## Defects

Screenshots are in `docs/design/evidence/T-DT-06/`.

| ID | What changed | Shown in |
|---|---|---|
| D01 (P1) | The hero example's notice is the full signal notice: "Historical research, not financial advice. Past results don't guarantee future results. You decide and trade at your own risk in other apps." The same notice sits under the three app screens. The FAQ's advice answer now ends "…at your own risk in other apps." The paper wording follows ADR 0003 §7 for this swap-off build: "No trading happens in tradefolio.fi. Paper trades are virtual." It is in the hero small print and replaces "Paper trading only: no deposits, no custody." | `after-390-first-viewport.png`, `after-1440-first-viewport.png`, `app-screens-390.png` |
| D02 (P1) | There is no menu any more. The header is the wordmark and three text links, as DESIGN.md §12 asks: "How it works", "Questions" (from 600 px) and "Verify". It is not sticky, and the page has no fixed or sticky element (0 found). I repeated the reviewer's route at 768 (Tab ×5 to the hero download, then Shift+Tab ×3): every stop was visible and unobscured. At all five widths, every focusable element (23 or 24) was focused in order and hit-tested at its centre, with its 3 px ring and 2 px offset required to be fully inside the viewport: 0 failures. | `focus-hero-cta-768.png` |
| D03 | The example reads as past and names its plan. The caption is "An example from 12 Dec 2026, with our check". The meta line gives "12 Dec 2026, 15:00 UTC". The claim is reported in the past: "The rule said go long." The note says "Plan 1 of 2, checked on 2,781 past cases, 2020–2025." | `after-1440-first-viewport.png` |
| D04 | Each download button now gets the file itself: `releases/download/v0.1.3-hackathon/tradefolio-fi.apk`, which returns a 302 to the asset (checked with `curl -I`). Neither button opens the release page. The download section names the file, version and size: "Version 0.1.3, 48.6 MB. The button downloads tradefolio-fi.apk from the project's GitHub release." A separate text link goes to the release notes. The header's "Verify" link jumps straight to the hashes, which gives a return path from anywhere. | `get-390.png` |
| D05 | The hash and the file can no longer drift apart: the buttons point at the **versioned** asset, not `latest`, so the file always matches the value shown. Under "Check the file before you open it" a numbered list gives: the command for macOS or Linux (`shasum -a 256`) and for Windows (`certutil -hashfile … SHA256`); compare character by character; if it differs, delete the file and don't install it; optionally, `apksigner verify --print-certs` for the certificate value. | `get-390.png` |
| D06 | The buttons are named "Copy APK hash" and "Copy certificate hash". Pressing one resets the other, so only the latest says "Copied" (tested: both pressed in turn, result `["Copy APK hash", "Copied"]`). A visible status line names the value: "Certificate hash copied." When the clipboard is refused, the value is selected and the visible line says "APK hash selected. Copy it with your device's copy command, or press and hold it." | `copy-denied-390.png` |
| D07 | The CoinGecko credit is its own line in the footer, "Data provided by CoinGecko" with the external-link icon, at least 44 px tall. The audit found no link or button smaller than 44 × 44 at any of the five widths. | `footer-390.png` |
| D08 | One world. The same tokens as the hero run through every section: white paper, `line` hairlines between sections, serif `h2`, Franklin body text and left alignment. The download action has one treatment everywhere: a pencil 56 px "Download for Android" in the hero and in the download section. "Verify" and the copy controls are text links and secondary buttons. | `after-1440-full.png`, `after-768-full.png` |
| D09 | The page went from ten blocks to seven. "Built on", "Play", "Inside the app" and "Limits" are gone as separate sections; their facts are kept once each. The "How it works" cards became three numbered steps. "Research" and "Limits" merged into "What the research found". The FAQ dropped "Does any rule have an edge?" because the research finding states it. "No deposits" and "no custody" no longer repeat. Page height at 390 is 9.17 screens; at 360 it is 9.71. | `after-390-full.png` |
| D10 | The three app screens are real v0.1.3 release captures from `docs/design/evidence/app-before/` (`10-discover-all-p1`, `23-signal-noedge-p1`, `41-play-reveal-p1`). Each is exported at 720 × 1603 WebP, about 65 KB. They are shown whole, at their own aspect ratio (checked), with a 1 px frame and radius 16. There is no device frame, fan or crop. At 390 each is 350 × 777 px, so app text is about 11 to 14 px. From 600 to 1023 px they are 320 px wide with the caption beside; from 1024 px, three columns at about 341 px. | `app-screens-390.png`, `after-1440-full.png` |
| D11 | Each caption describes only what its screen shows. The Discover caption mentions the two different verdicts visible in it; the evidence caption mentions the target, entry, stop and the band labelled "Not a forecast"; the challenge caption mentions the hidden 24 hours and the reveal. The "sample before any percentage" and "grade and plan on every card" claims are removed. Alt text follows CONTENT_GUIDELINES §11. | `app-screens-390.png` |
| D12 | The swap is mentioned in one place only, the FAQ answer "Does tradefolio.fi hold my money?": "An in-app swap is planned but switched off in this version until its security review is complete." The "Coming soon" badge and the footer's present-tense fee sentence are removed. | `faq-key-open-768.png` |
| D13 | With no sticky header, sections use `scroll-margin-top` so the heading lands 24 px from the top. At 1440, every anchor (`#how-it-works`, `#research`, `#faq`, `#get`) and every old alias (`#pricing`, `#limits`, `#status`) put its heading at y = 24 to 25. | `how-jump-1440.png` |
| D14 | Year ranges are kept on one line (`.nowrap`): checked at 360, all on one line. FAQ rows draw their focus ring inside the row, so the next hairline cannot trim it. Every link and button has `scroll-margin-block: 24px`, so a focused element is never left flush with the viewport edge. Before this, the footer wordmark at 1280 landed with its ring clipped at the bottom edge; the five-width audit above then found 0 clipped rings. | `faq-key-open-768.png` |
| D15 | The decorative arc is gone. The hashes sit on plain `paper-sunk` boxes. | `get-390.png` |
| D16 | "How sure we can be" is gone with the old How section. A search of `index.html` for the banned words in ADR 0003 §7 and CONTENT_GUIDELINES §4 finds none; "probability" appears only in "not a probability". | — |

## Acceptance criteria

1. **Full notice (D01, QAS):** done. It is on the hero signal, under the screens that show signals, and in the FAQ.
2. **Focus never hidden (D02):** there is no menu, and nothing is fixed or sticky. Audited at 360, 390, 768, 1280 and 1440, as in the D02 row.
3. **Whole page in Checked (D08):**
   - The built CSS has 0 `box-shadow`, `gradient` or `backdrop-filter`.
   - There are no pills and no centred sections.
   - The download action has one button treatment.
4. **D09, D10, D11:** seven sections, readable and uncropped screens, and only claims the screens show. Page heights:

   | Width | Screens |
   |---|---|
   | 360 | 9.71 |
   | 390 | 9.17 |
   | 768 | 6.46 |
   | 1280 | 5.82 |
   | 1440 | 5.17 |

5. **D03 to D07 and D12 to D16:** all fixed; none declined.
6. **No third-party request at runtime:** after a full load with all images, `performance.getEntriesByType('resource')` lists nothing off-origin. The Fontshare preconnects and stylesheet are removed. Only three faces load: Literata normal and italic, and Libre Franklin normal, all from `/assets/`.
7. **T-DT-04 criteria still hold:**
   - `scrollWidth` equals `innerWidth` at all five widths.
   - No link or button is smaller than 44 px.
   - Focus is visible: a 3 px pencil outline with a 2 px offset.
   - Under reduced motion, transitions are 0 s, there are 0 animations and scrolling is `auto`.
   - Both SHA-256 values are unchanged in `index.html` and `dist/index.html`: APK `ad80a110…6320dc8` and certificate `fbad4bb1…55ad60ca`.
   - All six FAQ rows work by pointer and keyboard (Enter opens).
   - The verify block, the build (below) and the preview on 4330 all work.
8. **D-number table:** above.

## Commands

Run in `web/` unless noted.

| Command | Exit |
|---|---|
| `npm uninstall @fontsource/geist-mono @fontsource/instrument-sans @fontsource/instrument-serif @fontsource/inter` | 0 |
| `cwebp -q 84` on three v0.1.3 captures, after `sips -Z 1603` | 0 |
| `npm run build` (Vite 8.3.8, 5 modules) | 0 |
| `curl -sI` on the versioned APK URL (302 to the asset) and on the release tag page (200) | 0 |
| Playwright checks at the five widths (figures above) | pass |
| From the repo root: `git grep -nE "CG-[A-Za-z0-9]{16,}"` | 1, no match |

## Decisions, and gaps for DL or A0

- **The download link is pinned to v0.1.3** (D04 and D05). When A0 publishes v0.1.4, four values must change together in `web/index.html`:
  - the tag in both download hrefs and in the release-notes link;
  - "version 0.1.3" in the copy;
  - the size;
  - both SHA-256 values.

  The screens and the footer also say "version 0.1.3"; they stay true until they are re-shot.
- **The hero is slightly taller than one screen at 390 × 844.** DESIGN.md §5.3 says it fits at 844, but the full three-sentence notice adds two lines, so the notice now ends just below the fold. The notice the packet requires outranks the mock's fit. DL may want a shorter caption or meta line.
- **Gap in DESIGN.md:** it does not specify phone section padding (I used 48 px, `space.12`) or how a screenshot sits beside its caption on a tablet (I used a 320 px column with the caption beside). Both are noted for DL.
- **The header is not sticky**, as DESIGN.md §12 says. This reverses T-DT-04's sticky header (W-09/W-10). The "Verify" link and the footer links provide the navigation the sticky bar gave.
- **The download label is "Download for Android"** everywhere (CONTENT_GUIDELINES §7). It was "Download for Android (APK)"; the small print and the download section say it is an APK.
- **Not changed:**
  - `og.png` and the favicon still carry the old brand. BRAND.md step 8 ships them later.
  - The six old PNGs in `web/public/screens/` stay, because PRODUCT.md and the README point at that folder. The page no longer uses them.
- **Not tested:** no screen reader, no physical Android browser, and no real download-and-install. As in T-DT-04, these are browser viewport and keyboard checks only.
