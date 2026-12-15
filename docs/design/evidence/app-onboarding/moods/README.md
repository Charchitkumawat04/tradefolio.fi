# Folio's eight moods (T-PD-20)

| File | What |
|---|---|
| `hello-240.png`, `curious-240.png`, `thinking-240.png`, `surprised-240.png`, `proud-240.png`, `wink-240.png`, `calm-240.png`, `cheer-240.png` | One mood each, 240 dp on the green stage, captured at 2× (480 px) |
| `all-eight-240.png` | The eight together, with their names |
| `all-eight-96.png` | The eight at 96 dp, the size beside a question |

**These are not emulator screenshots.** They are the app's own drawing data (`mobile/src/features/onboarding/folio-art.ts`, function `folioSvg`) written as SVG and captured in Chromium. They show each mood's still pose: the face, the arms, the head tilt and, for `cheer`, the confetti dots part-way up.

They do not show the component running. Nobody has yet seen `folio.tsx` on an emulator or a phone, so the motion (bob, blink, wave, leaf, shine, breathing, confetti, the cross-fade and the squash) is unverified.

## Addendum pictures (2026-12-15)

| File | What |
|---|---|
| `screen-02-wrong.png` | Screen 2 after Check with the wrong choice: red outline and cross on the pick, green outline and tick on the answer, Folio in `oops` (head and shoulders), the wrong-answer callout, "Continue" |
| `screen-05-wrong.png` | Screen 5, the same state ("Careful! A lucky win…") |
| `screen-01-deep-stage.png` | Screen 1 with the deep green stage (`#0B4134` at the top to `#86CDAC` at the bottom, with a light patch behind Folio) |

These three are also **not emulator screenshots**. They are HTML pages laid out by hand at 360 × 760 to look like the app screen, using the app's own copy (`copy.ts`), drawing (`folioSvg`, `deepStageSvg`) and colour tokens. Spacing, fonts and the bubble are approximations of `paradox-screen.tsx`, not its output. The shake, the cross-fade to `oops` and the screen-reader announcement are not shown and have not been run on a device.

The eight single-mood pictures above were taken before the addendum: `hello` and `cheer` still show the pale stage and the darker sparks, and there is no single picture of `oops`.

How the first set was made: a small script imported `folio-art.ts` with Node and wrote one HTML page holding `folioSvg(mood, 240)` for each mood on a `#D5ECE0` stage with radius 32; Playwright captured each stage.
