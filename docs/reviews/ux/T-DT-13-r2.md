# T-DT-13 round 2 · 96/100 · No P0 or P1 observed

**UX pass, up from [87/100](T-DT-13.md). All five findings fixed.** The green design still matches live, both layouts meet the word cap, and the previously hidden FAQ labels remain visible on reverse Tab. Two P3 details remain.

UXR · 2026-12-13 UTC · Playwright, normal motion, 390 × 844 and 1440 × 900. Compared the restarted `http://localhost:4340/` preview (`agent/web` HEAD `cff3b5b`) with `https://www.tradefolio.fi/`. Scrolled to load all images before full captures. No horizontal overflow. UX only: no installation, binary verification, screen-reader speech or physical-device test.

## Retest

| Round 1 finding | Verdict | Rendered evidence |
|---|---|---|
| P1 · Header hides FAQ focus | **FIXED** | From a fresh top with the menu closed, Tab from Skip through Back to top, then Shift+Tab back: 27 forward / 26 reverse stops on phone, 30 / 29 on desktop. Reverse order matched. After scrolling settled, no label was behind the header. From the lower Download, Shift+Tab once puts [What are the limits?](evidence/T-DT-13-r2/reverse-390.png) at y=86, header bottom 74. Seven times on desktop puts [Is it free?](evidence/T-DT-13-r2/reverse-1440.png) at y=92, header bottom 80. |
| P2 · Menu and section clearance | **FIXED** | At 390, Menu → Enter → Tab ×5 [closes the panel on hero Download](evidence/T-DT-13-r2/menu-exit-390.png). Backwards it stays open on the header wordmark, then closes on Skip. Escape returns focus to Menu. [How it works](evidence/T-DT-13-r2/how-390.png) lands at y=150 on phone by click and keyboard, y=180 on desktop by click. Footer Tab → Enter and fresh `#pricing` loads both open the free answer at y=90 / 96. |
| P2 · Conflicting ETH examples | **FIXED** | The [phone overlay](evidence/T-DT-13-r2/story-390.png) and [desktop card](evidence/T-DT-13-r2/story-1440.png) match the leading Discover row: 12 Dec 15:00 UTC, ETH 24h high, 2,781 past cases, no edge after costs, stop first. The 11 Dec 72h average detail is now a separate illustration below. The alt texts distinguish them. |
| P2 · Download and verification | **FIXED** | Both actions target the v0.1.3-hackathon APK directly. Hero Enter / lower click at 390 and hero click / lower Enter at 1440 each started `tradefolio-fi.apk`; cancelled after the download event. No release-page detour. [Phone](evidence/T-DT-13-r2/check-390.png) and [desktop](evidence/T-DT-13-r2/check-1440.png) disclosure opened and closed with clicks and Enter/Space. It explains the computer requirement, OS commands, mismatch action, optional certificate and Android permission. |
| P2 · Ambiguous Copy feedback | **FIXED** | Accessible names are “Copy APK hash” and “Copy certificate hash”. Click APK → certificate, then Enter certificate → APK at both widths. Browser clipboard matched the requested value 8/8 times. Only the latest button said Copied on [phone](evidence/T-DT-13-r2/copy-390.png) and [desktop](evidence/T-DT-13-r2/copy-1440.png); the live status named that hash. With permission denied, the same sequence selected the right value 8/8 times. |

## Look and length

| Viewport | Live → preview | Closed height | Words |
|---|---|---:|---:|
| 390 × 844 | [Live](evidence/T-DT-13-r2/live-390.png) → [preview](evidence/T-DT-13-r2/full-390.png) | 6,560 px | 313 |
| 1440 × 900 | [Live](evidence/T-DT-13-r2/live-1440.png) → [preview](evidence/T-DT-13-r2/full-1440.png) | 7,139 px | 319 |

**Same green design.** The translucent header, gradient arc, General Sans headline (46 / 84 px), white pill action, framed phone, tilted cards and oversized footer remain recognizable. The changes simplify the story rather than restyle it.

Round 1 method: visible text-node tokens containing a letter or digit, menu and disclosures closed, summaries included; exclude notices, hashes, hidden labels and Skip. Header 2 / 8, hero 78, proof 7, steps 54, Discover 14, Play 15, research 39, FAQ 34, Get 37, footer 33. Joining the two styled wordmarks gives 311 / 317. My primary counts are five above EL’s 308 / 314; **both still pass ≤320**.

## Remaining details

- **P3 · Focus ring:** At 1440, Tab ×14 from the top places [What are the limits?](evidence/T-DT-13-r2/forward-1440.png) at y=831–900. The bottom outline falls outside the viewport, but the label, sides and top remain visible. Allow a few pixels below the row.
- **P3 · Clipboard denial:** [Selected](evidence/T-DT-13-r2/denied-390.png) is visible and accurate, but the manual copy instruction is in a visually hidden status at both widths. Show the instruction beside the active button for sighted users too.

## [Whole-page rubric](../../RELEASE_CHECKLIST.md)

| Criterion | Score | Evidence |
|---|---:|---|
| Visual hierarchy | 11/12 | [One clear phone action](evidence/T-DT-13-r2/full-390.png); the dated explanation still requires scrolling. |
| Spacing and layout | 10/10 | [Heading clears the header](evidence/T-DT-13-r2/how-390.png); [desktop panels](evidence/T-DT-13-r2/full-1440.png) retain their spacing. |
| Typography | 7/8 | Strong headline and lede; [embedded signal statistics](evidence/T-DT-13-r2/story-390.png) remain small despite the readable overlay. |
| Icon consistency | 8/8 | [Download arrow and disclosure mark](evidence/T-DT-13-r2/check-390.png) pair with text and match the FAQ controls. |
| Information density | 10/10 | Both counts pass. [Verification steps](evidence/T-DT-13-r2/check-1440.png) expand only on request. |
| Navigation and usability | 12/12 | [Menu releases focus](evidence/T-DT-13-r2/menu-exit-390.png), anchors clear the header and both APK actions are direct. |
| Onboarding | 11/12 | [Verification](evidence/T-DT-13-r2/check-390.png) explains what to do, though the computer requirement is only inside the disclosure after Download. |
| Brand distinctiveness | 10/10 | [Live](evidence/T-DT-13-r2/live-1440.png) and [preview](evidence/T-DT-13-r2/full-1440.png) share the green arc, phone and typography. |
| Accessibility | 7/8 | [Reverse focus restored](evidence/T-DT-13-r2/reverse-1440.png) and Copy names distinct; lower ring clips on forward Tab. |
| Interaction feedback | 5/5 | [Only the latest hash confirms](evidence/T-DT-13-r2/copy-390.png); denial selects rather than claiming success. |
| Copywriting | 5/5 | [One dated ETH example](evidence/T-DT-13-r2/story-1440.png) now tells the same story in the screenshot and text. |
| **Total** | **96/100** | **+9; UX score and severity gates met.** |
