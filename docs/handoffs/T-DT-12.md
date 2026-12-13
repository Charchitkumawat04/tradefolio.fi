# Handoff: T-DT-12 (simplify the app; the green look)

- Role: DL (Design Lead). Branch `agent/design`. Nothing merged, nothing pushed.
- **Part A and Part B are done, for the app, in the green look.** The website was taken out of this task by the founder.
- Written 2026-12-13 11:40 UTC. This replaces the interim handoff of Part A.

## Summary

The founder changed the direction four times on 2026-12-13. The last instruction governs.

| # | Founder | What I did |
|---|---|---|
| 1 | The Checked design is cluttered; make it simpler | Part A: `docs/design/SIMPLIFY.md`, six mocks, word counts (blue, one typeface) |
| 2 | "Bring back the green design which we had previously." | Stopped Part B; made a green skin of the same mocks behind one stylesheet |
| 3 | "…while keeping the wording and UX intact." | Made the skin as close to version 0.1.4 as the simple screens allow |
| 4 | Website: "bring back the old website design completely". App: the green mocks are "decent enough"; comments later | Dropped every landing-page design item; finished Part B for the app only |

**What is ready**

1. **The change list for the Engineering Lead: `docs/design/SIMPLE_CHANGES.md`.** It maps to T-DT-07 (sections 1 and 2), T-DT-08 (section 3) and T-DT-09 (section 4). Section 1.1 gives every colour token with its value, what is built now, where the value comes from on `main`, and its contrast. Section 1.3 gives the fonts. Section 7 lists what could not come back and why.
2. **The documents:** `DESIGN.md`, `docs/design/BRAND.md`, `docs/design/CONTENT_GUIDELINES.md`, `docs/design/MOBILE_IA.md`, and a note at the top of `docs/design/SIMPLIFY.md`.
3. **The app icon files, remade in green:** `docs/design/brand-assets/`.

## Which typefaces replaced General Sans, and why

- **Instrument Sans, weight 600, replaces General Sans** for titles, what a rule saw, and figures.
- **Inter stays** as the body face, as in the green app on `main`. It did not need replacing.
- **Why:** General Sans is under the ITF Free Font License v2.0, which is not an open licence. It forbids putting the font files in a repository or on a public server, and forbids converting or subsetting them. So the old build downloaded them from `api.fontshare.com` at install time (`mobile/scripts/fetch-general-sans.sh` on `main`). The T-DT-12 packet says "Fonts must be openly licensed and self-hosted." General Sans cannot meet that.
- **Why Instrument Sans:** it is the face the live website names directly after General Sans, as its fallback (`--f-display`, `web/src/main.css:638` on `main`). It is under the SIL Open Font License 1.1 and can be bundled from `@expo-google-fonts/instrument-sans` 0.4.2. It is a little narrower than General Sans.
- **A correction to what I wrote in commits `53e19e9` and `aa6f8b4`:** I said Instrument Sans was "the display typeface of the live website". That was wrong. The website shows General Sans, served by Fontshare, with Instrument Sans as the fallback. The documents are corrected in the last commit of this task.
- If the founder wants General Sans itself in the app, that needs A0 to waive the packet's rule; the install-time download would have to return.

## Other things from the old look that could not come back

| Old look | Hard reason | Used instead |
|---|---|---|
| `inkMuted #5F706A` for small text on mint `#E2F1EA` | Contrast 4.49 : 1 | `inkSoft rgba(11,42,34,0.70)`, also from `main`: 5.0 : 1 |
| `up #1B8F6D`, `down #E0604C`, `flat #8A9893` as text colours | Contrast 4.0, 3.5 and 3.0 : 1 | Kept for candles and chart lines only (`chartUp`, `chartDown`). Text uses `brand600 #17735A` (5.8), `coralInk #A8321F` (6.7) and `inkMuted` (5.2), all from `main`. |
| `hairlineStrong` as the outline of a control | 1.3 : 1; an outline needs 3 : 1 | `#7F8E88` (3.4 : 1). This is the only colour value that is not from `main`. |

**Gradients.** The app has one: the mint wash at the top of each screen (`gradient.page` on `main`), 200 dp tall. The button gradient and the other six are not used.

**Left out by choice, because the founder kept the simple screens:** cards around signals, the grade pill, the outcome bar on a row, shadows, "Good morning", the pulsing freshness pill, the green "Up" and dark "Down" pair, the mint and coral result panels, the green welcome screen, Geist Mono.

## Changed files

All under `docs/design/`, plus `DESIGN.md` and this handoff. Nothing under `web/`, `mobile/` or an A0-owned path was edited. `git diff --stat 1e00282..HEAD`: 71 files before this handoff's commit.

| Path | What |
|---|---|
| `DESIGN.md` | The app in green. Website sections (3.3, 4.2, 5, 7.19, 12, 13.4) now only say the website keeps its existing design. |
| `docs/design/SIMPLE_CHANGES.md` | The change list for the build |
| `docs/design/BRAND.md` | Green colours, two typefaces, the earlier logo, the icon |
| `docs/design/CONTENT_GUIDELINES.md` | One voice, word budgets, new strings; website wording points to T-DT-13 |
| `docs/design/MOBILE_IA.md` | A "read this first" section mapping each item to the simple revision; 5.1, 5.2, 5.4 and 7.7 rewritten |
| `docs/design/SIMPLIFY.md` | Part A, with a note at the top giving the founder's decisions |
| `docs/design/mocks/simple-*.html`, `simple.css`, `simple.js` | The six mocks |
| `docs/design/mocks/simple-green.css` | The green skin; a mock shows it when opened with `?theme=green` |
| `docs/design/mocks/simple-render.js`, `simple-contrast.js` | Capture and word count; contrast of every text node |
| `docs/design/mocks/fonts/` | Instrument Sans and Inter files with their licence texts; `LICENCES.md` |
| `docs/design/evidence/simple/`, `docs/design/evidence/simple-green/` | Captures, blue and green |
| `docs/design/brand-assets/` | Six PNG files, five SVG masters, `make/`, `proof.png`, `README.md` |

## Commits on `agent/design`

`0457c31`, `91b0968` (Part A); `c632329` (blue change list, replaced); `1062d55` (`DESIGN.md`, blue, replaced); `f01358b` (blue mark, replaced); `c95055c` (green skin and captures); `53e19e9` (green change list); `aa6f8b4` (`DESIGN.md`, green); `90a2d63` (icon files, `BRAND.md`); `3aa2e0f` (`CONTENT_GUIDELINES.md`, `MOBILE_IA.md`, `SIMPLIFY.md`); and the commit that carries this handoff.

## Commands and exit status

| Command | Result |
|---|---|
| `python3 -I -m http.server 4391 --bind 127.0.0.1` in the worktree root | Ran in the background; stopped by its task id when the work ended |
| `docs/design/mocks/simple-render.js` through Playwright | Wrote 12 blue and 12 green PNG files; no broken image |
| `docs/design/mocks/simple-contrast.js` through Playwright, on the green mocks with every disclosure open | Run twice; no text under 4.5 : 1 |
| `python3 -I docs/design/brand-assets/make/build_mark.py docs/design/brand-assets/source` | Exit 0; five SVG files |
| `docs/design/brand-assets/make/render.js` through Playwright | Six PNG files written |
| Section and line replacements in the documents, by two small scripts in the session's scratch folder | Each exit 0 on its final run. One run stopped at "35 of 36 replaced" because a heading appeared twice; I fixed the pair and re-ran: "36 of 36". |

## Measured evidence

**Word counts, first view** (the same in blue and in green):

| Screen | Budget | Mock |
|---|---|---|
| Discover | 90 | 87 |
| Signal evidence | 60 | 60 |
| Play, a challenge | 40 | 36 |
| Play, after the answer | 50 | 46 |
| Paper portfolio, signed out | 60 | 59 |
| Paper portfolio, signed in and new | 50 | 49 |
| Profile | 55 | 51 |

**Contrast, lowest text in each green app mock:** Discover 4.72, evidence 4.84, challenge 5.07, reveal 5.07, paper 5.18 and 5.08, Profile 5.05.

**Discover row, green, in the HTML mock:** at 390 px every row has one line for each of its four parts. At 360 px the longest grade wraps unless the narrow sizes are used (claim 16 / 22, grade 14); with them it holds. At 320 px it wraps.

**Icon files, from their pixels:** adaptive foreground ink 294 to 729 px across and 383 to 640 px down, furthest ink 243 px from the centre (the safe zone is 313 px); `icon.png` furthest ink 284 px (limit 512); every file centred; background `#0D4F3E`.

**Seen by eye:** `proof.png` once; the green captures of Discover and the reveal after the last render; the other green captures before the last two small colour changes.

## Limitations

1. **Nothing was seen on a device or an emulator.** Every picture is static HTML in Chromium at 390 px.
2. **Large text, the screen reader and a 360 dp phone were not tested**, only measured in HTML where stated.
3. **QAS has not checked the new strings.** They are listed in `docs/design/CONTENT_GUIDELINES.md` section 12.
4. **The Instrument Sans package was not installed.** Its file path in the change list follows the other `@expo-google-fonts` packages and must be checked in the build.
5. **The founder has not seen the icon files.**
6. **Charts in the mocks are crops of real version 0.1.3 screenshots.** This task did not redesign charts.
7. **Paper order sheet and first run have budgets but no mocks.**
8. **I missed two lines of the built Discover screen in Part A:** the summary "0 of 24 listed rule–coin pairs are evidence-qualified. Triggers are shown for transparency." and "Triggers appear 5–10 min after the hourly close and are scored later from real candles." The mock the founder saw has neither, and nobody decided to remove them. The change list keeps both at the end of the feed until A0 decides (`SIMPLE_CHANGES.md` 2.1).
9. **Process slips against the rule "use the edit tools, not heredocs":** one file edit through a heredoc in an earlier session, and one empty heredoc in a shell call in this one (no effect). Every other file change used the edit tools or a script file.
10. **This file and `DESIGN.md` were written before I saw the T-DT-13 packet.** I then corrected the documents: the website keeps its old design and takes the short messaging, built by the Engineering Lead.
11. `docs/design/SIMPLIFY.md` still describes the blue look in its body. The note at its top says what to read instead.

## Open decisions for A0

| # | Question | My recommendation |
|---|---|---|
| 1 | Four things moved from "always visible" to one tap (`MOBILE_IA.md` 7.7): the past-case count on a Discover row; what happened this time on a row; the rule of a challenge; "fees and slippage are modelled" on an empty paper portfolio. Accept or refuse each. | Accept all four. The table gives the words each adds if refused. |
| 2 | The two Discover lines in limitation 8: keep, move or drop | Keep the summary at the end of the feed. Drop the timing line only if QAS agrees it is not material. |
| 3 | Discover's first view is 87 words; the founder's first target was 60 | Accept. The difference is the grade and the notice on each of three signals, which rule 11 requires. |
| 4 | The icon files: wire them in T-DT-09? | Yes. The app's icon files are still the Expo template's. |
| 5 | The rising line as the logo of a product whose finding is "0 of 24" | Use it, as the founder asked. It appears only in the logo, never as a "price up" or "long" symbol. |
| 6 | Rename `pencil*` tokens to `brand*`, or keep the built names with new values | Rename if time allows; the old names with new values are acceptable. |

## Blockers

None for the build. T-DT-07 step 3 can start from `SIMPLE_CHANGES.md`.

## Next dependency

- **EL:** rework T-DT-07 steps 1 and 2 to the green tokens and fonts (`SIMPLE_CHANGES.md` section 1), then step 3, then T-DT-08 and T-DT-09.
- **QAS:** the new strings, and decisions 1 and 2.
- **Founder:** app comments, when ready; they may change these documents.
- **DL, when A0 resumes it:** T-DT-10 criterion 3, the design reviews of each build batch.
