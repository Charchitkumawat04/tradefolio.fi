# Folio's eight moods (T-PD-20)

| File | What |
|---|---|
| `hello-240.png`, `curious-240.png`, `thinking-240.png`, `surprised-240.png`, `proud-240.png`, `wink-240.png`, `calm-240.png`, `cheer-240.png` | One mood each, 240 dp on the green stage, captured at 2× (480 px) |
| `all-eight-240.png` | The eight together, with their names |
| `all-eight-96.png` | The eight at 96 dp, the size beside a question |

**These are not emulator screenshots.** They are the app's own drawing data (`mobile/src/features/onboarding/folio-art.ts`, function `folioSvg`) written as SVG and captured in Chromium. They show each mood's still pose: the face, the arms, the head tilt and, for `cheer`, the confetti dots part-way up.

They do not show the component running. Nobody has yet seen `folio.tsx` on an emulator or a phone, so the motion (bob, blink, wave, leaf, shine, breathing, confetti, the cross-fade and the squash) is unverified.

How they were made: a small script imported `folio-art.ts` with Node and wrote one HTML page holding `folioSvg(mood, 240)` for each mood on a `#D5ECE0` stage with radius 32; Playwright captured each stage.
