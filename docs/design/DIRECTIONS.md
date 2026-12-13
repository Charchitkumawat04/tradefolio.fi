# Three visual directions for tradefolio.fi

Task T-DT-03, Part A · DL · 2026-12-13 (UTC) · Phase 2 of `docs/design/DESIGN_TRANSFORMATION_BRIEF.md`

**This document asks the founder for one decision: which direction to build.** Nothing here changes the product. Part B (the design system) starts only after the choice comes back through A0.

## The short version

| | 1. Notice | 2. Checked | 3. Plain |
|---|---|---|---|
| Idea | A public notice board: every signal carries its verdict on a sign | Two voices: the rule's claim in print, our check written under it in one ink | The Android standard, done cleanly |
| Looks like | Flat green fields, heavy plain type, a dark verdict plate | White page, a serif for the rule, pencil-blue notes and a mark in the margin | White, system type, outlined cards, one green accent |
| Product fit (5) | 4 | 5 | 3 |
| Usability (5) | 5 | 4 | 4 |
| Distinctiveness (5) | 3 | 5 | 2 |
| Total (15) | 12 | **14** | 9 |
| Risk before the freeze | Medium | High | Low |

**Recommendation: Direction 2, "Checked", as the identity.** It is the only one of the three whose look comes from what the product does. It should not be rushed into the app before the freeze; section 6 says what can land in time for each choice.

Proof for every direction is a rendered mock, not a description: `docs/design/evidence/directions/`.

## 1. What every direction had to obey

From the brief, `PRODUCT.md`, `AGENTS.md` and the audit (`docs/design/UX_AUDIT.md`):

- No decorative gradients, glass, glows, nested cards, tinted icon tiles, improvised coin logos, excess pills, or borders and shadows without a job.
- One icon family. Real coin logos from a licensed source only.
- The verdict is said once, first, in plain words. The honest lead, "0 of 24", opens the screen instead of closing it.
- Required text stays: "Historical research, not financial advice." on every signal, "Past results don't guarantee future results." on the landing page, and the verdict wording "Rule triggered · No edge after costs" from ADR 0003.
- Android conventions: 48 dp touch targets, three labelled destinations in the bottom navigation, standard controls.
- No invented data. Every number in the mocks is read from the v0.1.3 screenshots (`docs/design/evidence/app-before-phone/discover-all.png`, `docs/submission/screenshots/06-discover-signal-card.png`) or from the current landing page copy.

All three directions pass these. Section 5 has the check, rule by rule.

## 2. How these three were chosen

I listed seven visual traditions that this audience already reads without effort and that could carry the product's one mechanism: *a rule fires, and we show what its history says.* In order of fit:

1. A note attached under a claim: marked homework, an editor's pencil, the reader notes under posts on X.
2. A win–loss record, as on a scoreboard.
3. Public-information signage: road, rail and airport signs.
4. A till receipt, where costs are deducted line by line.
5. Quiz cards with instant feedback.
6. A field guide, one specimen per page.
7. A standard facts label, as on food.

To avoid presenting only my favourite, one place on the table was drawn at random with Impeccable's direction seed. It drew number 3, which became **Notice**. Number 1 is my own first choice and became **Checked**. The third place goes to the category standard played straight, **Plain**, so the founder can always choose the familiar option.

Number 2 was set aside for a product reason, not taste: a scoreboard frames trading as a game to win, which is the opposite of what `PRODUCT.md` asks for. A weather-forecast direction was never listed because AGENTS.md rule 11 forbids presenting anything as a forecast.

## 3. The directions

The same content is used in all six mocks so they can be compared fairly: the Discover screen with three live signals from the screenshots, and the landing hero with the latest live signal (ETH / USD, 12 Dec, 15:00 UTC).

---

### Direction 1: Notice

**The idea.** tradefolio.fi is a public notice board for trading signals. Every signal carries its verdict on a plate, like a sign: same place, same words, large enough to read at a glance.

| | Choice |
|---|---|
| Colour | The existing brand green `#0E5C48`, used flat as a field for the app header and the landing hero. Ground `#E9EFEC` (tinted from the green), paper white, ink `#0B2A22`. The verdict plate is ink with white text. Amber `#F6BB42` appears only on the "not enough history" plate. No gradient anywhere. |
| Type | Overpass, an open-licence descendant of the US highway sign alphabet. Weights 500, 700 and 800. One family for everything. |
| Shape | White panels on the tinted ground, 8 px corners, no border and no shadow: the ground separates them. Plates and chips 6 px. Nothing is pill-shaped. |
| Icons | Lucide, as vendored, at a 2.25 stroke. One pictogram per plate: a barred circle for "no edge", stacked layers for "not enough history". |
| Signature | **The verdict plate.** It appears on the signal, on the landing page, and as the reveal in a challenge. |

**Signal card.** Coin logo, pair and time on one line. The event as the title. Then the plate: "Rule triggered" small, the verdict large, and the number of past cases. One sentence under it says what happened this time. The required notice and an "Evidence" link close the panel. The R figures, the three percentages and "2 tested plans" move to the evidence screen.

**Challenge.** The question is set like a sign: "Up or down in the next 24 hours?" Two equal, flat buttons, neither green nor red. The reveal is a plate in the same position as a verdict plate, followed by one sentence of explanation and "Next challenge".

**Landing hero.** One flat green field. The headline, one sentence, one white download button, then the latest live signal drawn as the same panel and plate the app uses. No eyebrow, no float cards, no phone frame.

**Trade-offs.**
- For: the most legible of the three, and the verdict cannot be missed. Keeps the green, so the icon, the website and the app stay recognisable.
- Against: a green fintech app with bold sans type is still familiar ground. The plates are heavy; a screen with six of them is a wall of dark blocks. Its signals are the tallest of the three (293 px against 245 and 230), so the feed takes the most scrolling. The tone leans official, which is trustworthy but less curious and human than the brief asks.

**Risk before the freeze: medium.**
- Could ship: the landing hero (static HTML and CSS). In the app, the flat green header on Discover, the plate in place of the grey pill, and flat buttons in place of gradient ones. These are changes to `src/ui/primitives.tsx` and `src/features/signals/signal-card.tsx` using colours that already exist.
- Must wait: Overpass in the app (a new bundled font; until then the plate would be set in General Sans and lose part of its voice), removing the card system everywhere, the evidence screen, the challenge reveal, Profile.

**Proof.**
- `docs/design/evidence/directions/notice-discover-390.png` (one phone screen), `notice-discover-390-full.png` (whole scroll)
- `docs/design/evidence/directions/notice-hero-390.png`, `notice-hero-1280.png`
- Source: `docs/design/mocks/notice-discover.html`, `notice-hero.html`

---

### Direction 2: Checked

**The idea.** Every signal is a claim, and tradefolio.fi is the note written under it. What the rule says is printed in black serif; what the history says is written beneath in one checker's ink, with a mark in the margin.

| | Choice |
|---|---|
| Colour | White paper, ink `#15181C`, grey `#57606A` for secondary text. One ink for our voice: pencil blue `#1D3FD0`. Blue is chosen for a reason: the checker's ink must not be green or red, because those already mean up and down on a chart. A green cross would be read as good news. |
| Type | Two families with two jobs. Literata (serif) for what the rule says. Libre Franklin (sans) for the interface and for our check. The split carries meaning: you can tell who is speaking from the typeface alone. |
| Shape | No containers. A signal is a row; rows are separated by one hairline. 8 px corners on chips, 10 px on the one button. |
| Icons | Lucide at a 2 stroke. The margin marks are Lucide `x`, `minus` and `check` at 2.6, in pencil blue. (`x` is not yet vendored in the app; it is from the same set.) |
| Signature | **The margin mark.** A cross for "no edge", a dash for "not enough history", a tick for a rule that passes. Scroll the feed and the margin tells the story before a word is read: today it is almost all crosses, which is the truth. |

**Signal card.** Coin, pair and time. The event in serif, as a sentence: "Price broke above its 24h high." Under it in italics: "The rule says go long." Then our note in blue, indented, with the mark beside it: "Rule triggered", the verdict in bold, and one sentence with the number of past cases and what happened this time. The notice closes the row. A chevron shows the row opens the evidence.

**Challenge.** Your answer becomes the claim: "You said: up." in serif. The reveal is that answer, marked. A blue tick or cross appears in the margin, the hidden part of the chart is uncovered with a blue annotation, and the explanation is written as the checker's note. Over time a learner's history is a column of their own marks. That gives a sense of progress without streaks or points.

**Landing hero.** A white page. The headline in the serif. One sentence. One blue download button. Then a real signal with our check written under it: the product explained by showing one.

**Trade-offs.**
- For: the look is the mechanism. It scales to every screen: evidence, challenge, paper trades and the website all become "claim, then check". It reads as intelligent and human, and it does not look like any other crypto app.
- Against: more reading and smaller type than Notice; it needs care at large font sizes. A serif on a trading app is unusual and some users will find it bookish. It moves the brand away from green: the app icon, the website and the store listing would follow.

**Risk before the freeze: high.**
- Could ship: the landing hero, which is static and reversible. In the app, only the wording structure ("The rule says…", then the verdict and one sentence) inside the current colours.
- Must wait: everything that makes it this direction. The blue touches every screen. Two font families must be bundled with their licence files. The app icon and website must change together. A half-blue, half-green app would look worse than either direction finished.

**Proof.**
- `docs/design/evidence/directions/checked-discover-390.png`, `checked-discover-390-full.png`
- `docs/design/evidence/directions/checked-hero-390.png`, `checked-hero-1280.png`
- Source: `docs/design/mocks/checked-discover.html`, `checked-hero.html`

---

### Direction 3: Plain

**The idea.** Do what a careful Android team would do and nothing more: Material 3 structure, the system typeface, neutral surfaces. The honesty of the content is the only personality.

| | Choice |
|---|---|
| Colour | White surface, a light neutral container `#F2F4F3`, near-black text, and the existing green `#0E5C48` as the single accent. Green, red and grey appear in the record bar only, each with a text label. |
| Type | Roboto, the Android system face. Nothing to bundle in the app. |
| Shape | Material 3 defaults: outlined cards with 12 px corners and no shadow, 8 px filter chips, a fully rounded primary button. |
| Icons | Lucide at a 2 stroke. |
| Signature | None, by design. |

**Signal card.** A standard outlined card. Coin logo beside the title and one line of context. The verdict on one line with a small icon, then what happened this time. This direction keeps the three-part record bar with its percentages and "Not a probability." on the card.

**Challenge.** A card with the chart, two tonal buttons, and the result in a standard banner.

**Landing hero.** White page, bold headline, one green button, the latest signal in an outlined card.

**Trade-offs.**
- For: familiar from the first second; nothing to learn. Cheapest to build and to maintain. Fixes most audit findings by subtraction.
- Against: it could be any app. The brief asks for a product that is distinctive and memorable, and this is neither. It keeps more numbers on the card than the audit recommends. The rounded button and the navigation indicator are platform standards, but they sit close to the brief's rule against pill shapes.

**Risk before the freeze: low.**
- Could ship: most of what the mock shows. No new font. The outlined card is one change in `Card` (`src/ui/primitives.tsx:30`). The landing hero is static.
- Must wait: the evidence screen, a top app bar, Profile.

**Proof.**
- `docs/design/evidence/directions/plain-discover-390.png`, `plain-discover-390-full.png`
- `docs/design/evidence/directions/plain-hero-390.png`, `plain-hero-1280.png`
- Source: `docs/design/mocks/plain-discover.html`, `plain-hero.html`

## 4. Scores and reasons

Each out of 5.

| Criterion | Notice | Checked | Plain |
|---|---|---|---|
| **Product fit.** Does the look come from what the product does and how it should feel: intelligent, calm, curious, trustworthy, human? | **4.** The plate makes honesty the loudest thing on screen. The tone is trustworthy and calm, less curious. | **5.** Claim and check is the product. The two voices make "question every edge" visible on every row. | **3.** Nothing wrong and nothing said. Trust comes from convention only. |
| **Usability.** Can a first-time user read the verdict and act, on a phone, in a short session? | **5.** Largest type, highest contrast, one thing per panel. | **4.** Clear order and a glanceable margin, but more reading and a 12.5 px notice. Blue text is our voice, so links need the chevron or an underline to stay distinct. | **4.** Familiar patterns. The card is the densest of the three. |
| **Distinctiveness.** Would someone recognise it without the name? | **3.** The plate is ownable. Green with bold sans is not. | **5.** Nothing else in this category looks like marked paper. | **2.** Deliberately generic. |
| **Total** | 12 | 14 | 9 |

Measured on the mocks at 390 px (Chromium, device pixel ratio 1):

| | Notice | Checked | Plain |
|---|---|---|---|
| Horizontal scroll | none | none | none |
| Lowest text contrast | 6.1 : 1 | 6.4 : 1 | 8.0 : 1 |
| Smallest text | 12.5 px | 12 px | 12 px |
| Smallest touch target, app screen | 48 px | 48 px | 48 px |
| Smallest touch target, landing hero | 44 px | 44 px | 44 px |
| Height of one signal (one-line title / two-line title) | 293 / 318 px | 245 / 272 px | 230 / 254 px |
| Where the first signal starts | 296 px | 269 px | 284 px |
| Signals fully visible on one 844 px screen | 1, half of a second | 1, most of a second | 1, most of a second |

No direction shows two whole signals on the first screen. That is a cost of opening with the "0 of 24" lead, and it applies to all three; Part B should tighten whichever is chosen.

These numbers describe HTML mocks. They are targets for the build, not results from the app.

## 5. Anti-slop and required-text check

| Rule | Notice | Checked | Plain |
|---|---|---|---|
| No decorative gradients, glass or glows | Pass: flat colour only | Pass | Pass |
| No unnecessary or nested cards | Pass: one panel per signal, nothing nested | Pass: no containers | Pass: one outlined card per signal |
| No arbitrary coloured icon backgrounds | Pass. The plate is a state colour, not an icon tile. | Pass | Pass |
| One icon family | Pass: Lucide | Pass: Lucide | Pass: Lucide |
| No improvised coin logos | Pass | Pass | Pass |
| No unnecessary borders or shadows | Pass: none | Pass: one hairline between rows | Pass: one outline per card |
| No excessively rounded containers | Pass: 6 to 8 px | Pass: 8 to 10 px | **Note:** Material's fully rounded button and navigation indicator |
| No excess badges or pills | Pass: no pills | Pass: no pills | Pass: filter chips only |
| No repeated information | Pass: verdict once | Pass: verdict once | Pass: verdict once |
| No gratuitous animation, no gamification | Pass: none designed | Pass. Marks record answers; there are no streaks or points. | Pass |
| "Historical research, not financial advice." on every signal | Present | Present | Present |
| "Past results don't guarantee future results." on the landing page | Present | Present | Present |
| "Rule triggered · No edge after costs" (ADR 0003) | Present, as one text run set on two lines | Present, as one text run set on two lines | Present, on one line |
| Name written `tradefolio.fi` | Yes | Yes | Yes |
| Neutral styling for rules that failed (ADR 0003) | Ink plate, no red | Blue mark, no red | Grey icon, no red |

**Coin logos.** BTC and ETH in the mocks are the files already vendored at `mobile/src/assets/icons/coins/`: `cryptocurrency-icons` 0.18.1 by spothq, licence CC0-1.0, paths unmodified. SOL from the same set would be used the same way. The hand-drawn marks in `mobile/src/ui/coin.tsx` are not used.

**Icons.** Lucide 1.80.0, ISC licence, as vendored at `mobile/src/assets/icons/lucide/`. Two icons in the mocks are from Lucide but not yet vendored: `download` (landing page) and `x` (Direction 2).

**Fonts.** All four families are open-licence and fetched for the mocks only. Details and one caveat are in `docs/design/mocks/fonts/LICENCES.md`.

## 6. Recommendation

**Choose Direction 2, "Checked".**

1. **It is the product, drawn.** tradefolio.fi exists to put a check next to a claim. Notice makes the verdict loud; Checked makes the relationship between rule and verdict visible. That relationship is what the user is meant to learn.
2. **It solves the audit's biggest problems by structure, not by rules.** There is no card to nest and no pill to overuse. The verdict has one place. Jargon has no room to hide, because every row must be a sentence.
3. **It gives the learning side a form.** A marked answer is the natural reveal for a challenge, and a column of marks is an honest record of progress. The brief asks for Duolingo's sense of progression without its mechanics; this is one way to get it.
4. **It is the only one a stranger would remember.**

What it costs: the green. The blue is not a preference; a checker's ink cannot share a colour with "price up". If keeping green matters more than that, choose Notice, not a green version of Checked.

**Timing, whichever is chosen.** The freeze is 2026-12-15 11:59 UTC. My advice is not to start an app-wide restyle before it.

| If the founder chooses | Before the freeze | After the freeze |
|---|---|---|
| Checked | The direction-neutral fixes already ranked in `UX_AUDIT.md` §8. Optionally the Checked landing hero, which is one static section and one deploy. No colour change in the app. | The full system: Part B, then the app screen by screen, icon and website together |
| Notice | The same fixes, plus the plate and flat green header on Discover and the Notice landing hero, as one app build and one deploy, if the founder can test the build on the phone | Overpass, the evidence screen, the rest of the app |
| Plain | The same fixes, plus outlined cards and the Plain landing hero | The remaining screens |

If a visible change in the app before the freeze is a must, Notice is the direction that can partly arrive in time. If the identity matters more than the deadline, Checked is the better product.

One combination is sound and one is not. Sound: Notice's colours with Checked's sentence structure ("The rule said long. This time the stop was hit first."), which Notice already uses. Not sound: mixing the plate and the margin mark; they are two answers to the same question.

## 7. What the mocks are, and are not

- They are static HTML and CSS, drawn at 390 px. They are not React Native. Android renders type differently, and no mock has been seen on a device.
- Each direction shows two things: one Discover screen and the landing hero. The evidence screen, the chart, the challenge, the paper portfolio, Profile, sign-in, empty, loading and error states are described in words only. Part B designs them for the chosen direction.
- No user has seen them. The scores are my judgement against the brief, with reasons, not test results.
- Dark theme is not addressed. It is a Part B decision.
- The wordmark is plain text. A logo mark is a Part B deliverable (`docs/design/BRAND.md`).
- The full-length captures move the bottom navigation to the end of the page so it does not cover the signals. On a phone it stays fixed, as in the one-screen captures.

**Copy I changed in the mocks, for A0 to accept or reject.** None changes a number or a claim.

| In the app today | In the mocks | Why |
|---|---|---|
| "0 of 24 listed rule–coin pairs are evidence-qualified", at the bottom | "0 of 24 rule–coin pairs passed the test.", at the top | Plain words; the website already says "passed the locked test" |
| "1h" | "hourly" | Plain words |
| "Long" with an arrow | "The rule said long." / "The rule says go long." | A sentence instead of a label |
| "Stop hit first · −1.35R after costs" | "This time the stop was hit first." | The R figure moves to the evidence screen |
| "Rule triggered · No edge after costs" on one line in a pill | The same words, with "Rule triggered" on its own line above the verdict (Directions 1 and 2) | The text is unchanged; the layout is. **A0 should confirm this satisfies ADR 0003.** |
| Filters "SOL / USD", "BTC / USD", "ETH / USD" | "SOL", "BTC", "ETH" | Every pair is against USD, and the pair is on each signal |
| "Target first 34% · Stop first 62% · Timeout 4%" on the card | Kept on the card in Plain only; on the evidence screen in Notice and Checked | Progressive disclosure, as the brief asks |

One data note: the third signal's percentages are 31, 59 and 9, which add to 99. That is how the app shows them; it is rounding, and the mock repeats it.

## 8. The decision

Reply through A0 with one of:

- **1**: Notice
- **2**: Checked (recommended)
- **3**: Plain

and, separately, whether anything visual should be attempted before the freeze. Part B does not start until then.
