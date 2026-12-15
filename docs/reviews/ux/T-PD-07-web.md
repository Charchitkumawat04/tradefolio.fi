# T-PD-07 Part 1 · 94/100 (−2 vs 96) · P0: 0 · P1: 0 · P2: 0 · P3: 4 (3 new, 1 existing)

**UX pass with minor polish.** Against [T-DT-13 round 2](T-DT-13-r2.md): typography 7→6 for awkward line endings, information density 10→9 for long phone answers. Other scores carried forward. Wording presentation only; no factual review, download or clipboard retest.

UXR · 2026-12-15 UTC · Playwright, normal motion. `agent/web@ae95fbf` vs `main@469c8b8`. Clean `git archive` builds: `npm ci --no-audit --no-fund` and `npm run build` exited 0 for both. Main’s `web/` tree is identical to the exported `0b7278c` baseline. Verified both served HTML files against their builds.

| Closed page | Words, main → web | Height, main → web | What moved |
|---|---:|---:|---|
| 390 × 844 | 313 → **313** | 6,560 → 6,636 px | Hero note now one line (−16 px), step 3 adds a line (+23), FAQ adds one row (~70). |
| 1440 × 900 | 319 → **319** | 7,139 → 7,181 px | Play description now one line (−28 px), FAQ +70. |

**Both pass ≤320.** T-DT-13 method: visible text nodes, counting words containing letters or digits, menu and disclosures closed, summaries included; exclude notices, hashes, hidden text and Skip. Header 2/8, hero 76, proof 7, steps 53, Discover 14, Play 14, research 39, FAQ 39, Get 36, footer 33. The five new summary words offset five removed elsewhere.

**Design and reading.** Same green hero, phone, cards, type and download panel; identical built stylesheet. No overlap, clipped copy or horizontal scroll. Play heading breaks “Practise with / virtual money.” on phone and fits one line on desktop. All eight questions fit single lines. Open answers use 16 px type on 25.6 px lines; pricing, custody, sign-in and capital take 13/7/8/10 lines on phone and 7/4/4/5 on desktop. All fit their containers without internal scrolling.

**Interaction.** Tab from Skip to Back to top, then Shift+Tab back: 28/27 stops on phone, 31/30 on desktop, exact reverse. Capital follows sign-in and precedes paper fills. After scroll settled, reverse FAQ focus cleared the header by 12 px at both widths. All eight FAQ rows and the file check opened/closed by click and Enter/Space with focus retained (72/72 transitions). Direct `#pricing` opened at y=90/96, as on main.

## Findings

- **P3 new · Download, 1440** (`web/index.html:256`). Main kept “48.6 MB.” together; now “MB.” sits alone on line two. Use a nonbreaking space between value and unit.
- **P3 new · Step 3** (`web/index.html:152`). At 390 the heading ends with “money” alone; at 1440 the description ends with “prizes.” alone. Keep “virtual money” and “or prizes” together with nonbreaking spaces and recheck both widths.
- **P3 new · FAQ, 390** (`web/index.html:210`, `web/index.html:225`). Pricing and capital are legible but hard to scan as single paragraphs. Keep the approved words; break before “The plan, the check…” and “Capital is fixed…” to separate price from fees and restart rules from setup.
- **P3 existing · Focus outline.** On forward Tab the bottom ring reaches beyond the viewport for paper fills at 390 (row ends y=844) and rule testing at 1440 (y=900). Main does the same one question later. Labels remain visible. Reserve 6 px below focused rows in a separate accessibility pass; no further score deduction.
