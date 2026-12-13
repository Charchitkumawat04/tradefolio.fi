# BRAND.md: the tradefolio.fi brand

Direction: **the simple screens, in the green look. App only.** Owner: DL. Tasks T-DT-03 Part B and T-DT-12 Part B, 2026-12-13.

**How it got here.** The founder chose Checked, asked for it to be simpler, asked for the earlier green design back "while keeping the wording and UX intact", and then decided that the website keeps its existing design. So this file covers the app and the brand in general. Sections 4 to 7, 10 and 12 were rewritten for the green look; the character and the rules of sections 1 to 3, 9 and 11 did not need to change.

This file says who tradefolio.fi is and how it presents itself. The measurable rules (tokens, type sizes, components) are in `DESIGN.md`. The wording rules are in `CONTENT_GUIDELINES.md`. Product facts are in `PRODUCT.md`.

**Status of what is in here**

| Item | Status |
|---|---|
| Name and voice | Decided. Unchanged since T-DT-03. |
| Colour and type | Decided: the green look, by the founder's instruction of 2026-12-13. |
| Wordmark and brand mark | The earlier logo, flat. The founder asked for its feel back; the founder has not seen the files. |
| App icon and splash image | Made, in `docs/design/brand-assets/`. Not seen on a device. |
| The website | Keeps its existing design. Nothing here changes it. |

Proof (static HTML, rendered at 390 px): `docs/design/evidence/simple-green/`; the icon files and `proof.png` in `docs/design/brand-assets/`.

---

## 1. The brand in one line

**tradefolio.fi is the note written under a trading signal.**

Everyone else in this market shows you a signal and asks you to trust it. tradefolio.fi shows you the same signal with its record written underneath, including when the record says "no edge after costs". The brand is the checker, not the tipster.

## 2. Character

The brief asks for a product that feels intelligent, calm, curious, trustworthy and human. Each has to show up as something you can point to.

| Trait | What it looks like here | What it does not look like |
|---|---|---|
| **Intelligent** | Every verdict comes with its sample and its period. Numbers are exact. | Jargon, codes, dense tables on the first screen |
| **Calm** | White page, one ink, one green, nothing moving. A wrong answer and a right answer are shown the same way. | Alerts, urgency, red and green everywhere, countdowns |
| **Curious** | The headline is a question to the market: "Question every trading edge." Challenges ask before they tell. | Telling the user what to think or what to buy |
| **Trustworthy** | We say what we found, what we could not judge, and what we did not test. "No edge after costs" is as visible as a pass would be. | Hiding failed rules, round numbers without a source, borrowed logos |
| **Human** | Sentences, not labels. What a rule saw is said in plain words, and the grade sits right under it. | A mascot, exclamation marks, forced friendliness |

**Where the personality lives.** The brief points to Duolingo for personality and progression. tradefolio.fi has no mascot and no streaks. Its personality is the checker's voice: candid, specific, a little dry, never unkind. Its sense of progress is a learner's own record of reads. Borrow the philosophy, nothing else.

## 3. Name

- Always **tradefolio.fi**: lower case, with `.fi`, also at the start of a sentence and in headings.
- Never "Tradefolio", "TradeFolio", "tradefolio" alone, "TF" or "tradefolio.fi app".
- In running text it is a name, not a link, unless it is one.
- The package name `fi.tradefolio.app` and host names are technical strings. They are never shown to users as the product's name.

## 4. Wordmark

The wordmark is the earlier logo, as on the live website: the tile with the rising line, then the name with a green `.fi`.

| | |
|---|---|
| Tile | A square with rounded corners (28 dp, radius 9, in the app), filled brand green `#0E5C48`, with a white rising line: the Lucide `trending-up` icon, 16 dp, stroke 2.5 |
| Text | `tradefolio` in ink `#0B2A22`, then `.fi` in brand green `#0E5C48` |
| Font | Instrument Sans, weight 600 |
| Tracking | −0.03 em |
| Sizes | 19 sp in the app; 22 sp on the first-run screen; never below 16 |
| Space | 10 dp between the tile and the text. Clear space around the whole: the height of the tile. |

- To a screen reader it is one name: "tradefolio.fi".
- The tile is flat. The website's tile has a gradient (`--g-tile`); the app's does not (`DESIGN.md` 2.2).
- Do not put it on a photograph or a coloured panel. Do not outline, tilt, stretch or animate it.
- On a dark green surface (the splash screen) only the white line is shown, without the tile and without the name.
- Replaces the app's `Wordmark` component (`mobile/src/features/onboarding/onboarding-screen.tsx:127`), which draws a "↗" character on a gradient tile.
- The website keeps its own wordmark as it is.

## 5. Brand mark and app icon

**The mark is the website's own: a white rising line on green.**

- Shape: the two paths of `web/public/favicon.svg` on `main`. It is the shape of the Lucide `trending-up` icon.
- Colours: white on `#0D4F3E`, the green `mobile/app.json` already uses behind the icon.
- Flat: no gradient, no shadow, no badge, no coin.

**App icon (Android adaptive icon).**

| Layer | Content |
|---|---|
| Background | Solid `#0D4F3E`, as `mobile/app.json` has today |
| Foreground | The white line, inside the central 66 dp safe zone of the 108 dp canvas |
| Monochrome | The same line in one colour, for themed icons |

The files are in `docs/design/brand-assets/`, with a README that names each one and gives its measurements. `mobile/app.json` needs no change.

**Why this matters now: the app's icon files are still the starter template's.** `mobile/assets/images/icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png` and `splash-icon.png` were added by the scaffold commit `268b3c6` on 2026-12-10 and have not changed since (`git log -- mobile/assets/images`, the same on `main` and on `agent/mobile`). The foreground is the Expo template's chevron. I read the files; I did not see the launcher icon on a device.

**The rising line appears in the logo and nowhere else.** It is not the "price up" symbol and not the "long" symbol (audit A-21 found one arrow doing all three jobs). Inside the product, direction is written as a word and a change has a sign.

**One thing to weigh.** A rising line as the logo of a product whose main finding is "0 of 24 rule–coin pairs passed the test" can read as a promise that prices go up. It is the existing mark and the founder asked for the old logo's feel back on 2026-12-13, so it is used. If that ever changes, the wordmark's text alone is a complete identity inside the app, and only the icon needs a symbol.

**Not done.** Nobody has seen the icon on a device, in round and rounded-square masks or as a themed icon. The founder has not seen the files. The earlier proposal of this section (a blue tick and a "t") is withdrawn; it is in this file's history at commit `f01358b`.

## 6. Colour in brand use

The palette is in `DESIGN.md` section 2. It is the green look the product started with. For anything that represents the brand in the app (the icon, the splash, the wordmark):

- **White is the ground** of every screen, with a faint mint wash at the top.
- **Deep green ink (`#0B2A22`) carries the words.**
- **Brand green (`#0E5C48`) is the one colour, and it means "you can tap this":** one button, links, the active tab. Also the logo's tile and the `.fi`.
- **The darker green (`#0D4F3E`) is the icon's background;** `#0B4134` is the splash screen's, as `mobile/app.json` has them.
- The "price up" green and the "price down" red belong to charts and to figures with a sign. They are not brand colours.
- The Checked direction's pencil blue (`#1D3FD0`) is retired and must not appear.

## 7. Type in brand use

- **Instrument Sans**, weight 600, for the wordmark, titles, what a rule saw, and figures.
- **Inter** for everything else.
- Both are under the SIL Open Font License and are bundled with the app. Instrument Sans stands in for General Sans, which the green app used before and whose licence does not allow the files to be kept in a repository (`DESIGN.md` 3.1).
- Sentence case. No all-capitals. No letter-spaced labels. No italic, no serif.

## 8. Imagery

- **Real screenshots of the real app, with real data.** Shown flat, at their own proportions, with a thin outline. No device frame, no tilt, no reflection, no floating interface fragments.
- **Charts are real charts** from the app, with their labels.
- **Diagrams** are drawn in ink lines on white.
- Not used: stock photographs, 3D coins, rockets, rising arrows other than the logo's own line (section 5), glowing graphs, abstract gradient shapes, illustrations of people, generated imagery of any kind.
- Never show a fabricated screen, an invented number, a testimonial, a user count, an accuracy figure or a return (`PRODUCT.md`).

## 9. Other people's marks

- **Coin logos:** only from the vendored `cryptocurrency-icons` set (CC0-1.0), unmodified (`DESIGN.md` 6.2).
- **CoinGecko:** credited in text, "Data provided by CoinGecko" (the app's existing wording), with a link. Their logo is used only if their attribution terms require it, and then exactly as they supply it.
- **Solana:** named in text ("Works with Solana wallets", "Solana Seeker"). No logo.
- **Wallets and exchanges:** no names and no logos for anything that is "coming soon" (AGENTS.md rule 11). A connected wallet is shown by a generic wallet icon and its address.

## 10. Applications

| Item | Specification | Replaces |
|---|---|---|
| App, first run | The wordmark at 22 sp at the top of the first screen, then straight into a challenge | `Wordmark` on a gradient, the welcome slide |
| App icon | Section 5. Files in `docs/design/brand-assets/` | The Expo template's files |
| Splash screen | `#0B4134`, as today, with the white line centred | `splash-icon.png` (the template's) |
| Store or release listing | The icon as above; screenshots flat and unframed | |
| Website header, footer, tab icon, social image | No change. The website keeps its existing design. | |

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
| Idea | The record written under a signal |
| Signature | The grade line: a small icon and the grade in bold ink, on every signal |
| Colours | White, deep green ink `#0B2A22`, brand green `#0E5C48`, mint `#E2F1EA` |
| Type | Instrument Sans for titles and figures, Inter for everything else |
| Shape | Rows and hairlines; pill-shaped buttons and chips; one faint wash; no shadows, no cards around signals |
| Voice | Plain, exact, calm, in sentences |
| Logo | A green tile with a white rising line, then `tradefolio` in ink and `.fi` in green |
