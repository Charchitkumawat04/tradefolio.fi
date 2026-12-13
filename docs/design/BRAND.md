# BRAND.md: the tradefolio.fi brand

Direction: **Checked**. Owner: DL. Task T-DT-03, Part B, 2026-12-13.

This file says who tradefolio.fi is and how it presents itself. The measurable rules (tokens, type sizes, components) are in `DESIGN.md`. The wording rules are in `CONTENT_GUIDELINES.md`. Product facts are in `PRODUCT.md`.

**Status of what is in here**

| Item | Status |
|---|---|
| Name, voice, colour and type in brand use | Decided. Follows from the founder's choice of Checked. |
| Wordmark | Decided. It is plain text in a licensed font and can be used now. |
| Brand mark and app icon | **Proposal. Needs the founder's approval.** Drawn as a mock only; no asset file has been produced. |
| Social image, splash screen, store listing | Specified. Not produced. |

Proof (static HTML, rendered at 390 px): `docs/design/evidence/directions/checked-brand-390.png`, source `docs/design/mocks/checked-brand.html`.

---

## 1. The brand in one line

**tradefolio.fi is the note written under a trading signal.**

Everyone else in this market shows you a signal and asks you to trust it. tradefolio.fi shows you the same signal with its record written underneath, including when the record says "no edge after costs". The brand is the checker, not the tipster.

## 2. Character

The brief asks for a product that feels intelligent, calm, curious, trustworthy and human. Each has to show up as something you can point to.

| Trait | What it looks like here | What it does not look like |
|---|---|---|
| **Intelligent** | Every verdict comes with its sample and its period. Numbers are exact. | Jargon, codes, dense tables on the first screen |
| **Calm** | White page, one ink, nothing moving. A wrong answer and a right answer are shown the same way. | Alerts, urgency, red and green everywhere, countdowns |
| **Curious** | The headline is a question to the market: "Question every trading edge." Challenges ask before they tell. | Telling the user what to think or what to buy |
| **Trustworthy** | We say what we found, what we could not judge, and what we did not test. The cross is as visible as the tick. | Hiding failed rules, round numbers without a source, borrowed logos |
| **Human** | Two voices you can tell apart: a printed claim, and a handwritten-feeling note in blue beside it. Sentences, not labels. | A mascot, exclamation marks, forced friendliness |

**Where the personality lives.** The brief points to Duolingo for personality and progression. tradefolio.fi has no mascot and no streaks. Its personality is the checker's voice: candid, specific, a little dry, never unkind. Its sense of progress is a learner's own column of marks. Borrow the philosophy, nothing else.

## 3. Name

- Always **tradefolio.fi**: lower case, with `.fi`, also at the start of a sentence and in headings.
- Never "Tradefolio", "TradeFolio", "tradefolio" alone, "TF" or "tradefolio.fi app".
- In running text it is a name, not a link, unless it is one.
- The package name `fi.tradefolio.app` and host names are technical strings. They are never shown to users as the product's name.

## 4. Wordmark

The wordmark is the name set in type. It is the brand's main signature and it is enough on its own.

| | |
|---|---|
| Text | `tradefolio.fi` |
| Font | Libre Franklin, weight 700 |
| Tracking | −0.02 em |
| Colour | Ink `#15181C` on paper. White on ink. No other colour. |
| Sizes | 19 px in a website header; 22 sp in the app where it appears; never below 16 |
| Clear space | The height of the letter "t" on every side |

- All of it is one colour and one weight. The `.fi` is not lighter, not blue and not smaller.
- Do not put it on a photograph, a gradient or a coloured panel. Do not outline, tilt, stretch or animate it.
- Do not set the name in the serif. Literata is the voice of claims; the brand's name is not a claim.
- Replaces: the footer's gradient "tradefolio" without `.fi` (audit W-01), and the app's `Wordmark` component (`mobile/src/features/onboarding/onboarding-screen.tsx:127`), which draws a "↗" character on a gradient tile.

## 5. Brand mark (proposal)

**The mark is the checker's tick, then a serif "t".**

- A pencil-blue tick (`#1D3FD0`, the Lucide `check` shape, round ends) sits low on the left.
- A lower-case "t" in Literata 500, ink, sits on the right.
- They read left to right exactly like every note in the product: the mark in the margin first, then the words. The "t" is the claim. The tick says it has been checked.
- Background: paper white.

Why a tick, when most verdicts today are crosses: the mark says what tradefolio.fi does ("checked"), not what any one rule scored. A cross as a logo would read as "close" or "error".

**Small sizes.** At 24 px and above, use the full mark. Below 24 px (a 16 px browser tab icon), the tick stands alone in pencil on white. This is the weakest point of the proposal: a lone blue tick is not unique to us. It is acceptable at that size because the page title is next to it.

**App icon (Android adaptive icon).**

| Layer | Content |
|---|---|
| Background | Solid `#FFFFFF`. Today it is `#0D4F3E` (`mobile/app.json`). |
| Foreground | The mark, inside the central 66 dp safe zone of the 108 dp canvas |
| Monochrome | The same mark in one colour, for themed icons |

- No gradient, no shadow, no badge, no arrow, no chart line, no coin.
- The in-app brand glyph, a "↗" character on a gradient tile, is retired. It was also the app's "price up" symbol (audit A-21).

**Found while writing this: the app's icon files are still the starter template's.** `mobile/assets/images/icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png` and `splash-icon.png` were added by the scaffold commit `268b3c6` on 2026-12-10 and have not changed since (`git log -- mobile/assets/images`). The foreground is the Expo template's blue chevron. Only the background colour in `app.json` was changed. I read the files; I did not see the launcher icon on a device, so how it looks installed is not verified. The audit (T-DT-01) did not catch this. It is a brand defect whatever direction is chosen, and it is reported to A0 in the handoff.

**What is needed before this ships.** The founder's approval of the mark, and a check on a device in round and rounded-square masks. Neither is done. The drawing is done (T-DT-10): the vector masters, the three icon layers, the square icon, the splash image and the favicon are in `docs/design/brand-assets/`, with a README that names each file, the `app.json` values to change, and how they were made. The "t" is an outline taken from Literata. The plan was for the icon to change together with the app's colours (`DESIGN.md` section 14, step 8). The finding above changes the question: today's icon is not a tradefolio.fi icon at all, so replacing it is a fix, not a rebrand, and it can go into the next app release if the founder approves a mark in time.

**If the founder prefers no mark:** the wordmark alone is a complete identity for the website and inside the app. Only the app icon needs a symbol; a fallback is the wordmark's first letter, a sans "t" in ink on white, with the tick dropped.

## 6. Colour in brand use

The palette is in `DESIGN.md` section 2. For anything that represents the brand (icon, social image, store listing, a slide):

- **White is the brand's ground.** About nine tenths of any surface.
- **Ink carries the words.**
- **Pencil blue is the brand's one colour, and it is used like ink from a pen:** for a mark, a note, a verdict, one button. Never as a background fill for a whole section, never as a gradient, never as decoration.
- Green and red are not brand colours. They appear only inside a chart.
- The previous green identity (`#0E5C48` and its gradients) is retired. It must not be mixed with pencil blue in one view; the one tolerated exception is the landing page while the sections below the new hero wait their turn (`DESIGN.md` 5.5).

## 7. Type in brand use

- **Literata** (serif) for a claim: a rule's statement, a market event, a user's answer, and the brand's own headline. In brand materials that means the headline only.
- **Libre Franklin** (sans) for everything else, including the wordmark and every verdict.
- Sentence case. No all-capitals. No letter-spaced labels.
- A headline in the serif, with a note under it in blue sans, is the brand's recognisable arrangement. Use it for a social image or a slide: one claim, one check.

## 8. Imagery

- **Real screenshots of the real app, with real data.** Shown flat, at their own proportions, with a thin outline. No device frame, no tilt, no reflection, no floating interface fragments.
- **Charts are real charts** from the app, with their labels.
- **Diagrams** are drawn in ink lines on white, with any comment of ours in pencil blue.
- Not used: stock photographs, 3D coins, rockets, rising arrows, glowing graphs, abstract gradient shapes, illustrations of people, generated imagery of any kind.
- Never show a fabricated screen, an invented number, a testimonial, a user count, an accuracy figure or a return (`PRODUCT.md`).

## 9. Other people's marks

- **Coin logos:** only from the vendored `cryptocurrency-icons` set (CC0-1.0), unmodified (`DESIGN.md` 6.2).
- **CoinGecko:** credited in text, "Data provided by CoinGecko" (the app's existing wording), with a link. Their logo is used only if their attribution terms require it, and then exactly as they supply it.
- **Solana:** named in text ("Works with Solana wallets", "Solana Seeker"). No logo.
- **Wallets and exchanges:** no names and no logos for anything that is "coming soon" (AGENTS.md rule 11). A connected wallet is shown by a generic wallet icon and its address.

## 10. Applications

| Item | Specification | Replaces |
|---|---|---|
| Website header | Wordmark at 19 px, left | The dark floating capsule |
| Website footer | Wordmark at 19 px. Not a giant decorative word. | `.footer-word` |
| App, first run | Wordmark at 22 sp at the top of the first screen, then straight into a challenge | `Wordmark` on a gradient, the welcome slide |
| Splash screen | White, with the mark centred at 96 dp. Today: `#0B4134` background. | `splash-icon.png` |
| Browser tab icon | The mark at 32 px; the tick alone at 16 px | `favicon.svg`, `favicon-32.png` |
| Social image (1200 × 630) | White. Left: the headline in Literata. Right: one checked signal, as in the hero. Wordmark bottom left. | `web/public/og.png` |
| Store or release listing | Icon as above; screenshots flat and unframed; first caption is the headline | |

## 11. What the brand never does

- Promise or imply profit. No "winning", "alpha", "beat the market", "smart money".
- Dress a failed rule as a signal.
- Use urgency: "now", "don't miss", "limited", countdowns.
- Celebrate a correct guess or scold a wrong one.
- Reward trading more often.
- Speak as a financial adviser.
- Borrow trust from logos it has no agreement to use.

## 12. One-screen summary

| | |
|---|---|
| Idea | The note written under a signal |
| Signature | The margin mark: cross, dash, tick or clock, in pencil blue |
| Colours | White, ink `#15181C`, pencil `#1D3FD0` |
| Type | Literata for claims, Libre Franklin for everything else |
| Shape | Rows and hairlines; corners 8 to 16; no shadows, gradients or pills |
| Voice | Plain, exact, calm, in sentences |
| Wordmark | `tradefolio.fi`, Libre Franklin 700, ink |
