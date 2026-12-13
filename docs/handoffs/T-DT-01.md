# Handoff T-DT-01 (DL): visual and functional audit, Phase 1

Agent DL · branch `agent/design` · base `701d55a` · not merged · written 2026-12-13 05:54 UTC (machine clock).
No file under `web/`, `mobile/` or any A0-owned path was edited. Next: UXR spot-check, then T-DT-03.

## Summary

The audit is done for the website and partly done for the app.

- **61 findings: 0 P0, 15 P1, 33 P2, 13 P3.** 22 website, 39 app. Each has an ID, a severity, the screen or section, a screenshot path and a fix direction.
- **Website:** inspected in a browser at 360, 390, 768, 1280 and 1440 px. Technically sound; structurally a template. About 18 phone screens long, repeats four facts three to five times, shows the app at 41 to 71 % of its size, and covers the real screenshot with fake cards. The footer wordmark drops ".fi".
- **App:** all 20 available screenshots covered (12 release, 8 from the founder's phone). Honest content inside a uniform stack of rounded, bordered, shadowed cards with small text and trading codes. A second component system from the starter template still renders on Profile. The Profile footer says "v0.0.0".
- **The app audit is incomplete and says so.** T-DT-02 is blocked, so no loading, error, offline, empty or signed-in state, no Activity or swap screen, no large text and no TalkBack run was seen. `docs/design/UX_AUDIT.md` §7 lists every gap.
- A0's critique F1 to F12: all twelve confirmed against screenshots; thirteen further findings added.
- The audit ends with "What fits before the freeze": a website batch of about 3 hours and an app batch of about 4 hours plus one release, ranked by impact per hour.

## Changed files

| Path | What |
|---|---|
| `docs/design/UX_AUDIT.md` | The audit, 347 lines |
| `docs/design/COMPONENT_INVENTORY.md` | Components, icons, colours, type, spacing, duplicates and hard-coded values with file references, 316 lines |
| `docs/design/evidence/web-before/{360,390,768,1280,1440}/` | 13 screenshots per width, 65 files |
| `docs/design/evidence/web-before/states/` | 5 captures: open menu, skip-link focus, CTA focus, pricing anchor, direct link to `#get` |
| `docs/design/evidence/web-before/live/` | Live site first viewport at 390 and 1440 px |
| `docs/design/evidence/T-DT-01/scripts/` | The two read-only counting scripts behind the inventory |
| `docs/handoffs/T-DT-01.md` | This file |

Evidence under `web-before/` is 17 MB.

## Commits on `agent/design`

| Hash | Content |
|---|---|
| `0396ff8` | Website before-screenshots, 12 sections at five widths |
| `1244384` | Website state captures and live first viewports |
| `73933a0` | Component inventory |
| `7f05883` | UX audit |
| (the commit that adds this file) | Handoff and inventory scripts |

## Acceptance criteria

| # | Criterion | Status | Where |
|---|---|---|---|
| 1 | Every finding has an ID, severity, screen, screenshot path, fix direction | Met. A script checked all 61 rows and confirmed every cited image exists. Five rows cite a source reference or a tool run instead of an image and say so (W-20, W-21, W-22, A-37, A-38). | `UX_AUDIT.md` §3, §4 |
| 2 | Website inspected at 360, 390, 768, 1280, 1440 px | Met by capture and measurement at all five. By eye: 12 images at 390, eight at 1440, three at 768, one at 360; the 1280 set by measurement only. | §1, §7 |
| 3 | Every app screen in `docs/submission/screenshots/` and `docs/design/evidence/app-before/` covered | Met for the 12 release screenshots and the 8 phone screenshots. `app-before/` does not exist (T-DT-02 blocked). | §4, §7 |
| 4 | Inventory with file references, duplicates and hard-coded values | Met | `COMPONENT_INVENTORY.md` |
| 5 | List of AI-generated patterns judged against the anti-slop rules | Met: 14 website, 14 app | `UX_AUDIT.md` §5 |
| 6 | States not inspected are listed; nothing claimed that was not looked at | Met | §7 |

## Commands and tool actions

All run from the worktree root unless stated.

| Command or action | Exit / result |
|---|---|
| `curl -s -o /dev/null -w '%{http_code}' http://localhost:4320/` | exit 0, `200` |
| Playwright (Chromium, DPR 1): navigate, resize to five widths, full-section screenshots, DOM measurement by `evaluate`, key presses, clicks, reduced-motion and dark-scheme emulation | All succeeded. One error in the console: `/api/latest-signal` 404 on the local preview. |
| Playwright against `https://www.tradefolio.fi/` at 390 and 1440 | Status 200 |
| `python3 -I docs/design/evidence/T-DT-01/scripts/mobile_inventory.py mobile` | exit 0 |
| `python3 -I docs/design/evidence/T-DT-01/scripts/web_inventory.py web/src/main.css web/index.html` | exit 0 |
| `.claude/skills/impeccable/scripts/impeccable context` | Ran once at the start; exit status not recorded |
| `.claude/skills/impeccable/scripts/impeccable detect --json --viewport 390x844 http://localhost:4320/` | exit 2 (the detector's code for "findings reported"), 23 hits in 8 rule kinds |
| `.claude/skills/impeccable/scripts/impeccable detect --json web/index.html web/src/main.css` | exit 2, 2 hits, one a false positive |
| `.claude/skills/impeccable/scripts/impeccable detect --json mobile/src` | exit 0, 0 hits. It does not parse React Native inline styles, so this is "not checked", not "clean". |
| `git diff --name-only 701d55a HEAD -- web mobile TASKS.md STATUS.md AGENTS.md CLAUDE.md contracts MASTER_WORKFLOW_V4.md` | exit 0, no output: no protected path changed |
| `git commit` ×5 | exit 0 each |

Not run: tests, lint, type checks. This task changed documents and images only.

## Measured evidence

Website, local preview, Chromium, DPR 1:

| Measure | Value |
|---|---|
| Page height | 15,581 px at 360; 15,137 at 390; 12,623 at 768; 11,822 at 1280; 11,910 at 1440 |
| Horizontal scroll | None at any of the five widths |
| Hero screenshot width | 293 px at every width (0.71 of a 412 px phone) |
| Smallest screenshot | 169 px in the desktop fan (0.41) |
| Touch targets under 44 px | Nine footer links at 30 px; "See the research tools" 187 × 40; header brand 138 × 30; "Back to top" 64 × 15; copy buttons 61 × 34 (stale build) |
| Text 11 px or smaller | 34 style rules |
| Visible words | 1,303, with "no edge" ×5 and the past-results notice ×3 |
| Pill shapes / cards / icon tiles / phone frames | 26 / 25 / 17 / 7 |
| Reduced motion | 0 animations, 0 hidden elements |
| Live page | About 290 KB transferred, about 1.1 s to load at 390 (one unthrottled run) |

Source counts:

| Measure | Website | App |
|---|---|---|
| Tokens defined | 39 custom properties | 30 colours, 8 gradients, 7 radii, 3 spacing, 3 shadows |
| Hex literals outside tokens | 140 (43 distinct) | 92 (46 hand-written) |
| `rgba` literals outside tokens | 102 | 45 |
| Spacing literals | 61 distinct px values | 249 literals against 5 token uses |
| Font sizes | 23 distinct px values plus 7 `clamp()` | 13 roles, 31 overrides, 20 distinct sizes |
| Radius values | 27 distinct | 7 tokens, 12 literals |
| Pill components | 7 classes | 5 components |
| Icon sets | 1 (31 symbols, 8 unused) | 2 (Lucide 59, Ionicons in 10 template files) |

Scores (Impeccable rubrics): website 12 / 20. App 5 / 12 on the three dimensions that could be scored from stills and source.

## Limitations

1. **App coverage is stills and source only.** See `UX_AUDIT.md` §7. App colours and contrast are computed from token values, not sampled from pixels. No app measurement was taken on a device.
2. **The port 4320 preview is one commit behind for one rule.** It renders the copy buttons at 61 × 34 px; source after `f73ff0a` says 44 px. `git diff 84a00d8 HEAD -- web/` shows that single line, so no other measurement is affected.
3. **The live strip was seen on the live site only**, because the preview has no `/api/latest-signal`.
4. **One browser engine.** No Safari, Firefox, real phone, screen reader, zoom or throttled-network test.
5. **Not every screenshot was viewed by eye** (criterion 2 above).
6. **Regex counts are lower bounds.** They can miss a literal written in an unusual form.
7. **The eight phone screenshots are on `main`** (`30d33e4`, `docs/design/evidence/app-before-phone/`), not on this branch. The audit cites them as `PH/`.
8. **Heuristic scores are partial.** Six of Nielsen's ten were scored; the other four need interaction or an error state.
9. **Hour estimates in the freeze section are estimates**, not measured.
10. **Impeccable's "save the report" step was skipped.** It writes outside the paths this packet allows. `UX_AUDIT.md` is the report.
11. **The Expo skills were used as reading material only.** Their feedback command, which posts to an outside service, was not run.

## Judgement calls

- **No P0.** Nothing found blocks a task, exposes a secret or misstates the evidence. The closest are W-01 (the name without ".fi" on the public page) and A-02 ("v0.0.0" in the release), both P1. A0 may rank them higher for the submission.
- **A-04 is graded P1 with a split fix.** The wording ("Sign in with wallet", wallet icon) is a small change that fits before the freeze. Whether paper trading should work without sign-in is a product decision for T-DT-03 and A0, not something this audit decides.
- **Typeface (Inter at 71 % of the website's text) is listed as a pattern, not a defect.** Choosing type is T-DT-03.

## Blockers

None for this task. For the work that follows:

- **T-DT-02 is blocked** (emulator shuts down about 20 s after boot). Until it or another source of app screenshots exists, the states in §7 stay unaudited and no app change can be checked by an agent.

## For A0 and the founder

1. The live website does not have the T-WF-01 copy-button fix. It is merged, not deployed. Deploying needs the founder's approval.
2. `docs/submission/screenshots/13-profile.png` shows a shortened wallet address, and five submission screenshots show other apps' notification icons (A-01). Recapturing needs the founder's phone.
3. The release build prints "v0.0.0" and the backend host name in the Profile footer (A-02).
4. Source calls in-app swap "switched off", but a route and a deep link to it exist. Whether a release user can reach that screen was not determined here. Worth one check by EL or QAS.
5. Freeze recommendation: do the website batch; do the app batch only as one build that the founder can test on the phone on 14 December.

## Next dependency

- **UXR:** spot-check ten findings. Suggested sample across both surfaces and all severities: W-01, W-03, W-04, W-08, W-10, A-02, A-05, A-11, A-12, A-22.
- **DL, T-DT-03:** choose the visual direction, using §3 to §5 as the "do not repeat" list and the inventory as the starting component set.
- **EL:** the freeze batches in `UX_AUDIT.md` §8, once A0 issues packets.
