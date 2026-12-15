# Handoff: T-DT-10 (mobile information architecture, brand assets, design reviews)

- Role: DL (Design Lead). Branch `agent/design`.
- Written 2026-12-13 UTC.
- Status: **PAUSED on A0's instruction** (founder's priority change to T-DT-12). Criteria 1 and 2 are written and committed. Criterion 3 (design reviews of T-DT-07, 08, 09) is not started: no batch had handed off.

## What is done

| Criterion | State | Where |
|---|---|---|
| 1. `docs/design/MOBILE_IA.md`, parts (a) to (f) | Written, all nine sections. Not re-read end to end after the last section was added. | `docs/design/MOBILE_IA.md` |
| 2. Icon, adaptive layers, splash, with a README | Done. Not seen on a device. | `docs/design/brand-assets/` |
| 3. Design review of each build batch | Not started | |
| 4. No invented numbers | The two money examples in `MOBILE_IA.md` 8.3 (R-1, R-2) are marked as illustrations of arithmetic. Every other figure is quoted from the app or the mocks. | |

## Commits

| Hash | Content |
|---|---|
| `a5e4b81` | `MOBILE_IA.md` section 7, "Before the freeze"; `DESIGN.md` 7.2 and 13.3 corrected |
| `99998bb` | Brand assets: six PNG files, seven SVG masters, proof, README; `BRAND.md` section 5 updated |
| `4714875` | Brand assets: the scripts and proof page (folder `make/`, because `build/` is git-ignored) |
| `d980dc6` | `MOBILE_IA.md` sections 2 to 6 |
| (this commit) | `MOBILE_IA.md` sections 8 and 9; this handoff |

## Edits to `DESIGN.md` (the packet asks for each to be noted)

1. **7.2 and 13.3:** the signal row no longer "replaces" `market-card.tsx`. The three market cards become list rows under "Markets" below the feed. The earlier text would have removed prices and the entry to the coin chart from Discover.
2. **7.2:** added that the full three-sentence notice stays once at the end of the feed and once on the evidence screen (A0's decision in T-A5-20, TXT03).

## Commands

| Command | Exit |
|---|---|
| `git merge --ff-only main` | 0, already up to date |
| `git show agent/mobile:<file>` and `git grep … agent/mobile`, to read the app's code without touching that worktree | 0 |
| `python3 -m venv` and `pip install fonttools brotli`, in the session's scratch folder outside the repository | 0 |
| `python3 -I docs/design/brand-assets/make/build_mark.py docs/design/mocks/fonts/literata-latin.woff2 docs/design/brand-assets/source` (run as `build/…` before the folder was renamed) | 0; a re-run into a scratch folder matched the committed masters byte for byte |
| `python3 -I -m http.server 4391 --bind 127.0.0.1` in `docs/design/brand-assets` | Background; stopped by its task id |
| Playwright: `make/render.js` (six PNG files), then the proof capture and a pixel measurement | ok |
| `git add`, `git commit` × 5 | 0 |

## Measured

- Brand assets, from the PNG pixels: see the table in `docs/design/brand-assets/README.md`. The adaptive foreground's furthest ink is 272 px from the centre; the safe zone's radius is 313 px.
- How Expo sizes the splash image and the adaptive layers was read from the installed plugin source in another worktree's `node_modules` (read only).

## Limitations

1. `MOBILE_IA.md` is a specification. Nothing in it has been built or seen running.
2. Tap counts are from the code. Nothing was timed and no user was observed.
3. Two behaviours are described from reading the code and were not reproduced: Play not following `view=portfolio` when already open (C-3), and first run repeating if the app is closed before the button (7.3).
4. The icon was not seen in a launcher, as a themed icon, or on a splash screen.
5. The brand mark has no recorded founder approval.
6. The font licence statement in the brand-assets README is my reading, not a legal check.
7. A mistake caught and fixed during the task: the scripts folder was first named `build`, which the repository ignores, so the first assets commit lacked the scripts. Fixed in `4714875`.

## For A0, when this task resumes

`MOBILE_IA.md` section 9 lists eight questions. The three that affect the build now: D-1 to D-4 as a correction to T-DT-07 (question 3); the coin chart screen belongs to no batch (question 2); the mark's approval (question 1).

**T-DT-12 may change parts of this document.** The founder found the Checked landing page and Discover mock cluttered. Section 7's rules for Discover rows (D-1 to D-4) and the per-screen content lists should be read again after T-DT-12 is decided.

## Next dependency

A0's word to resume; the handoffs of T-DT-07, T-DT-08 and T-DT-09 for the design reviews.
