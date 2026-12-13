# T-DT-12: Simplify. Cut the clutter on the website and the app; Coinbase's simplicity, Duolingo's warmth

| Field | Value |
|---|---|
| Task ID | T-DT-12 |
| Owner | DL, acting as chief marketing officer and principal design lead |
| Objective | The founder saw the Checked landing page and the Discover mock on 2026-12-13 and found them cluttered. Revise the design and the content so both surfaces carry the minimum text a visitor responds to and needs to understand the product, with a sober look that follows Coinbase's and Duolingo's design language closely |
| Dependencies | Founder's instruction below; `DESIGN.md`, `docs/design/CONTENT_GUIDELINES.md`, `docs/design/MOBILE_IA.md`; QAS findings in `docs/reviews/qa/T-DT-06.md` (which wording must stay true) |
| Acceptance criteria | **Part A, for the founder's approval (deliver first, within about an hour).** 1. `docs/design/SIMPLIFY.md`: (a) what you read on `cds.coinbase.com` and `design.duolingo.com` today, page by page, and the specific patterns taken from each (type scale, spacing, one action per view, list rows, tone of voice, feedback moments); (b) what is not taken, and why: their logos, mascot, illustrations, proprietary typefaces and trade dress; (c) a word budget for every landing section and every app screen, with the count today and the count proposed; (d) the list of text removed, moved behind a tap, or kept, with the reason for each kept item. 2. Mocks as HTML in `docs/design/mocks/`, rendered to PNG in `docs/design/evidence/simple/`: the landing page at 390 and 1440, and at 390 the app's Discover, signal evidence, Play challenge, paper portfolio and Profile. 3. Measurable targets, met by the mocks: landing page at most 5 phone screens at 390 x 844 with the FAQ closed and at most 250 visible words outside the notices and the hash block; one primary action per view; a Discover row of at most three text lines plus one notice line; no screen's first view above 60 words. If a target cannot be met honestly, say which and why. **Part B, after the founder approves Part A.** 4. `DESIGN.md`, `CONTENT_GUIDELINES.md`, `BRAND.md` and `MOBILE_IA.md` updated to the approved revision, with a change list for the Engineering Lead mapped to T-DT-07, T-DT-08, T-DT-09 and a landing task. **Always.** 5. Kept on every signal, visibly, not behind a tap: the grade ("Rule triggered · No edge after costs" where it applies) and "Historical research, not financial advice." The full three-sentence notice stays with each signal figure on the website. Material risk information is never hidden to save words. 6. Kept on the website: that no rule passed the test after costs (0 of 24), that paper trades are virtual with no deposits, payouts or prizes, and the download hash check; the last may sit behind one disclosure. 7. No fabricated figure, claim, testimonial, user count or performance statement. No "win rate", "prediction" or "guaranteed". 8. Original identity: nothing a visitor could mistake for Coinbase's or Duolingo's own product. Fonts must be openly licensed and self-hosted. |
| Status | IN PROGRESS |
| Relevant files | `docs/design/`, `DESIGN.md` (Part B only), `docs/handoffs/T-DT-12.md` |
| Evidence of completion | The files above, word counts with the command used, PNG paths, commit hashes |
| Independent reviewer | Founder approves Part A. UXR and QAS review the builds that follow |
| Review outcome | pending |

## The founder's instruction, verbatim

"I just saw the website and mobile app. The thing is, it's very cluttered. Get inspired from Coinbase. Act like a CMO, principal design lead. Do copy from Duolingo and Coinbase their design language, their aesthetics, both in mobile app and website. Keep the content minimum, aesthetic sober, and only have relevant text such that on which people would respond to and understand the product."

## Steps

1. This task comes before the rest of T-DT-10 (brand assets and batch reviews wait; the mark may change here).
2. Start from what the founder saw: `docs/reviews/ux/evidence/T-DT-06/hero-1440.png`, `docs/design/evidence/directions/checked-discover-390.png` and `checked-brand-390.png`. Count the words. Ask of each line: would a first-time visitor miss it?
3. Keep what already works in Checked if it survives that test (white page, one blue, the verdict in our voice). Change what does not. You are free to drop the serif, the margin mark or anything else; say why.
4. Write Part A, commit, write the handoff. A0 shows the mocks to the founder.

## Out of scope

- Code in `web/` or `mobile/`.
- Building any retention feature.
