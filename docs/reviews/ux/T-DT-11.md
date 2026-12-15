# T-DT-11 · 97/100 · No P0 or P1 observed · 8 FIXED, 1 PARTLY (N03, P2)

UXR · 2026-12-13 UTC · **+6 from [round 1](T-DT-06.md)**. The UX score and severity gates pass. The first download still bypasses the computer prerequisite. Tell visitors beside the hero action that checking the APK hash requires a computer, without displacing the full notice.

Playwright on `http://localhost:4330/` (supplied preview; `agent/eng` HEAD `7a0d571`), 390 × 844 and 1440 × 900 only. [Packet](../../tasks/T-DT-11.md) AC1 as rendered and AC5–12 only. No build, APK download, OS clipboard readback, screen reader or QAS sign-off. An initial batch timed out waiting for offscreen lazy images; retested after navigating to the figures.

## Retest

| AC / finding | Verdict | Evidence at both widths unless noted |
|---|---|---|
| 1 · D01 | **FIXED** | [Discover](evidence/T-DT-11/caption1-390.png) and [ETH](evidence/T-DT-11/caption2-390.png) each have all three sentences through “in other apps” in their own figure caption, starting the caption 14 px below its image. [Desktop](evidence/T-DT-11/caption1-1440.png) keeps each notice in its column. Neither depends on scrolling past Play. |
| 5 · D06 | **FIXED** | Verify → Copy, both hashes, both widths. With clipboard writes allowed, Tab + Enter gave [APK](evidence/T-DT-11/allow0-390.png) and [certificate](evidence/T-DT-11/allow1-390.png) confirmations. Denied clicks selected exactly the requested value and showed the full instruction [below APK](evidence/T-DT-11/deny0-390.png) or [below certificate](evidence/T-DT-11/deny1-390.png). At 390 the APK messages ended at y=843.84 without manual scrolling. Only the current status remained. [Desktop success](evidence/T-DT-11/allow0-1440.png) / [denial](evidence/T-DT-11/deny0-1440.png). |
| 6 · D10 | **FIXED** | [15.5 px captions](evidence/T-DT-11/caption1-1440.png) give BTC 353 / 2,461 cases (2020–2025) with distinct verdicts, and ETH +1.5% target, −1.0% stop, 2,768 complete 24-hour paths, April 2020–July 2025, “Not a forecast”. Matches [QAS](../qa/T-DT-06.md), not the hero’s 2,781 plan cases. |
| 7 · D14 | **FIXED** | [Phone hero](evidence/T-DT-11/hero-390.png) ends at y=836, 8 px to spare with all three sentences. First FAQ Tab shows a 3 px outline at +2 px, clear of the initial “I” on [phone](evidence/T-DT-11/faq-390.png) and [desktop](evidence/T-DT-11/faq-1440.png). |
| 8 · N01 | **FIXED** | Fresh `#discover` and `#play` loads land on the corresponding [BTC feed](evidence/T-DT-11/discover-390.png) and [SOL challenge](evidence/T-DT-11/play-390.png) figures at y≈24. [Desktop](evidence/T-DT-11/discover-1440.png) shares a row; each fragment targets its own figure. |
| 9 · N02 | **FIXED** | Hero CTA → Tab: “Is it free?” immediately at y=394 / 422, unchanged after capture. Shift+Tab returned immediately to y=299 / 386, unchanged after 300 ms. Root scroll behavior `auto`. |
| 10 · N03 | **PARTLY · P2** | [Verify at 390](evidence/T-DT-11/get-390.png) and [1440](evidence/T-DT-11/get-1440.png) now warn before the second button; the authenticity FAQ also starts “On a computer”. But the [phone](evidence/T-DT-11/hero-390.png) and [desktop](evidence/T-DT-11/hero-1440.png) hero buttons link straight to the same `.apk`, not Verify. A visitor can download before seeing either warning. No phone-only method is given. |
| 11 · N04 | **FIXED** | Enter on “Do I need to sign in?” explicitly distinguishes wallet sign-in for Paper from unauthenticated browsing and challenges. [Phone](evidence/T-DT-11/signin-390.png) / [desktop](evidence/T-DT-11/signin-1440.png). |
| 12 · N05 | **FIXED** | Both documents preload `literata-latin-wght-normal-DLxlUchJ.woff2` as a cross-origin font. Resource timing: one entry each, initiator `link`, HTTP 200. Literata normal loaded; H1 computed weight 500. |

## Whole-page [rubric](../../RELEASE_CHECKLIST.md) against [DESIGN.md](../../../DESIGN.md)

| Criterion | Score | Evidence |
|---|---:|---|
| Visual hierarchy | 12/12 | [Claim, download and dated counterexample](evidence/T-DT-11/hero-1440.png) are distinct; risk text now follows each signal figure. |
| Spacing and layout | 10/10 | [20 px phone gutters](evidence/T-DT-11/hero-390.png), full hero fit and [aligned columns](evidence/T-DT-11/how-it-works-1440.png). Document widths equal viewports. |
| Typography | 7/8 | Literata 45/49 and 72/76 headlines; caption text is readable, but [chart ticks and labels](evidence/T-DT-11/caption2-390.png) still need magnification. |
| Icon consistency | 8/8 | [Download and cross](evidence/T-DT-11/hero-390.png), [chevrons](evidence/T-DT-11/faq-390.png) and [outbound marks](evidence/T-DT-11/get-390.png) pair consistently with text. |
| Information density | 9/10 | Closed page 8,223 / 4,884 px (9.74 / 5.43 screens). [Step two](evidence/T-DT-11/how-it-works-1440.png) repeats much of the [research method](evidence/T-DT-11/research-1440.png). |
| Navigation and usability | 12/12 | [Verify](evidence/T-DT-11/get-390.png) lands at the instructions; legacy figure links and reverse keyboard travel work. |
| Onboarding | 11/12 | [Hero](evidence/T-DT-11/hero-390.png) explains free Android access and virtual trading, but not the computer prerequisite before the first download. |
| Brand distinctiveness | 10/10 | The [blue verdict on white](evidence/T-DT-11/research-1440.png) repeats the hero’s editorial treatment. Green stays inside [app captures](evidence/T-DT-11/discover-1440.png). |
| Accessibility | 8/8 | [Visible focus](evidence/T-DT-11/faq-390.png), immediate keyboard jumps, descriptive image alternatives and figure-specific notices. |
| Interaction feedback | 5/5 | [Manual recovery](evidence/T-DT-11/deny0-390.png) and [success](evidence/T-DT-11/allow1-390.png) now identify the active value in view. |
| Copywriting | 5/5 | [Sign-in](evidence/T-DT-11/signin-390.png) names the exception; [BTC captions](evidence/T-DT-11/caption1-390.png) distinguish insufficient history from no edge. |
| **Total** | **97/100** | **No new defect observed in scope.** |
