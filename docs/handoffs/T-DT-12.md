# Handoff: T-DT-12 (simplify the website and the app)

- Role: DL (Design Lead). Branch `agent/design`.
- **Interim handoff: Part A is done and ready to show the founder. Part B is in progress** (A0's instruction of 2026-12-13: do not wait between the parts).
- Written 2026-12-13 UTC.

## Show the founder

`docs/design/SIMPLIFY.md`, and the pictures in `docs/design/evidence/simple/`:

| Picture | What it is |
|---|---|
| `landing-390.png`, `landing-390-first-view.png`, `landing-1440.png` | The landing page, phone and desktop |
| `discover-390.png`, `discover-390-full.png` | Discover |
| `evidence-390.png`, `evidence-390-full.png` | Signal evidence |
| `challenge-390.png`, `reveal-390.png` | Play: a challenge, and after the answer |
| `paper-signed-out-390.png`, `paper-signed-in-390.png` | Paper portfolio |
| `profile-390.png` | Profile |

## The direction in five lines

1. One typeface (Libre Franklin). The serif is dropped.
2. Blue means "you can tap this" and nothing else. The grade is black and bold with a small sign.
3. A signal is four lines: coin and time, what the rule saw, the grade, the notice. No bar, no percentages, no chips on the row.
4. Lists of plain rows; no cards; one filled button on a screen at most.
5. Everything removed from a row or a section still exists one tap away. Nothing material is hidden.

## Targets (acceptance criterion 3)

| Target | Measured | Met |
|---|---|---|
| Landing at most 5 phone screens, questions closed | 2,815 px = 3.3 screens of 844 | Yes |
| Landing at most 250 visible words outside notices and the hash block | 238 at 390, 243 at 1440. Today 843 | Yes |
| One main action per view | Filled buttons on the landing page are 1,520 px apart at 390 and 1,335 px apart at 1440; app mocks have none or one | Yes |
| Discover row: three text lines and a notice line | Holds at 390. At 360 one of the three rows has five lines | Not yet at 360 |
| No first view above 60 words | Evidence 55, challenge 36, after the answer 46, paper 59 and 49, Profile 51, **Discover 87** | **Not for Discover** |

Discover cannot reach 60 with three signals in view while each keeps its time, its sentence, its grade and its notice (68 words for the three). `SIMPLIFY.md` section 1 explains; the founder is asked to accept it (section 11, item 2).

## Changed files

- New: `docs/design/SIMPLIFY.md`
- New: `docs/design/mocks/simple.css`, `simple.js`, `simple-render.js`, `simple-landing.html`, `simple-discover.html`, `simple-evidence.html`, `simple-challenge.html`, `simple-reveal.html`, `simple-paper.html`, `simple-profile.html`
- New: `docs/design/evidence/simple/` (12 PNG files, `words-before.txt`, `words.awk`)
- New: this file
- Also on this branch from the paused T-DT-10: commit `c9b60ed` (`MOBILE_IA.md` sections 8 and 9 and its handoff)

No file under `web/`, `mobile/` or any A0-owned path was edited. `DESIGN.md` is unchanged so far (Part B).

## Commands

| Command | Result |
|---|---|
| `git merge main` | exit 0, merge commit `1e00282` |
| `python3 -I -m http.server 4391 --bind 127.0.0.1` in the worktree root | Background; still running for Part B; I will stop it by its task id |
| Playwright: `docs/design/mocks/simple-render.js` (11 captures and the word counts) | Ran three times; last run: no broken images on any page |
| Playwright: per-section word count of the landing mock at 390 and 1440; height with every disclosure open (4,929 px); page width at 390 (390, no sideways scroll) | ok |
| Playwright: line count of each Discover row at 390 and 360 | 390: all rows 1+1+1+1. 360: third row 1+2+2+1 |
| `awk -f docs/design/evidence/simple/words.awk docs/design/evidence/simple/words-before.txt` | exit 0: Discover 140, evidence 101, challenge 89, reveal 121, paper signed out 129, Profile 89 |
| `python3 -I -c …` counting `git show agent/eng:web/index.html` (commit `cdc4dd1`) with the same word rule | exit 0: 1,119 words in all; 930 with questions closed; 843 outside notices and hash values |
| Playwright: read `cds.coinbase.com` (home, Introduction, Theming, Text, ListCell, Button) and `design.duolingo.com` (forwards to `blog.duolingo.com/hub/design/`; two articles) | ok. No account, no form, nothing sent but page requests |

## Limitations

1. Mocks are pictures of one state each. Nothing ran in the app or on a phone.
2. Each PNG was looked at once. Not checked: large text, dark mode, a screen reader, widths other than 390 and 1440 (360 only for the Discover line count).
3. The two charts in the mocks are crops of real version 0.1.3 screenshots, in the old colours.
4. Markets rows show no price: I had no real figure for them.
5. The evidence mock shows a signal that is over, so the one main button of an open signal ("Paper trade this plan") is described, not drawn.
6. "Today" counts for the app were typed by hand from screenshots.
7. Duolingo's brand guide could not be opened. The "one question, then a result panel" pattern is from general knowledge of their app, and `SIMPLIFY.md` says so.
8. `SIMPLIFY.md` section 9 lists four things that `MOBILE_IA.md` 7.7 said must always be visible and that this revision moves one tap away. A0 and QAS should accept or refuse each.
9. New wording is listed in `SIMPLIFY.md` section 10 and has not been checked by QAS. Two points go against an earlier QAS note unless accepted: the outcome "neither within 24 hours" and how a paper order fills are now one tap away on the website, not in the visible steps.

## Decisions wanted from the founder (via A0)

1. Is this the direction?
2. Accept Discover at 87 words in the first view, against the target of 60?
3. Redraw the app icon's "t" in the new typeface (the tick and colours stay)?
4. No screenshots on the website until the rebuilt app exists?

## Next

Part B, now: `DESIGN.md`, `CONTENT_GUIDELINES.md`, `BRAND.md` and `MOBILE_IA.md` brought to this revision, and a change list for the Engineering Lead mapped to T-DT-07, T-DT-08, T-DT-09 and a landing task. The change list is written first.
