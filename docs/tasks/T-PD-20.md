# T-PD-20: an animated Folio with expressions

Founder request, 2026-12-15 15:40 IST: "make the mascot look slightly animated, that it gives different expressions on different questions."

The founder's mascot is one rendered image (`docs/design/mascot/source.png`), so its face cannot change. Redraw Folio as a vector character in code, faithful to that image, so the face and body can move.

Owner: DL, `agent/design` (run `git merge agent/mobile` first; work in `mobile/`). Time box: 50 minutes. EL merges afterwards. No new dependencies: `react-native-svg` and `react-native-reanimated` only (check both are already in `mobile/package.json`; if one is missing, stop and tell A0).

## The character (match the source image)

Cream rounded body and face, deep green hood with a leaf sprout on top, green cape behind, round green badge with a white rising arrow on the chest, small arms, soft mint cheeks, closed-smile eyes. Use the app's green tokens; cream `#F4F1E4` or the nearest token. Soft shading with two or three flat tones or gradients, no filters that are slow on Android.

Component: `mobile/src/features/onboarding/folio.tsx`

```ts
type FolioMood = 'hello' | 'curious' | 'thinking' | 'surprised' | 'proud' | 'wink' | 'calm' | 'cheer'
<Folio mood={...} size={96 | 240} />
```

## Expressions (eyes, mouth, brows, arm, leaf)

- `hello`: smiling eyes, open smile, right arm waving (rotates ±12°).
- `curious`: round open eyes, small smile, head tilted 6°.
- `thinking`: eyes looking up and to the side, flat small mouth, one arm at the chin, leaf sways slowly.
- `surprised`: wide round eyes, small "o" mouth, leaf pops up once.
- `proud`: smiling eyes, wide smile, both arms on hips, badge gives one small shine.
- `wink`: one eye closed, one open, side smile.
- `calm`: eyes closed, gentle smile, slow breathing (body scale 1 to 1.02).
- `cheer`: smiling eyes, open mouth, both arms up, two or three confetti dots rise and fade.

Always on: gentle bob (4 dp, 1.6 s), a blink every 3 to 5 seconds for open-eyed moods. A change of mood cross-fades the face in 160 ms and gives one small squash-and-stretch (scale 0.96 → 1.03 → 1, 240 ms). With reduced motion: no loops, moods change instantly.

## Where each mood shows

| Screen | Question shown | After Check |
|---|---|---|
| 1 Welcome | `hello` | |
| 2 Being wrong | `curious` | `calm` |
| 3 Effort | `thinking` | `wink` |
| 4 Success | `curious` | `surprised` |
| 5 Process over outcome | `thinking` | `proud` |
| 6 Learning | `curious` | `calm` |
| 7 Knowledge | `surprised` | `wink` |
| 8 Historical probability | `thinking` | `calm` |
| 9 Discipline | `curious` | `proud` |
| 10 Ready | `cheer` | |

While a choice is selected and not yet checked, Folio looks toward the choices (eyes down 2 dp).

Replace the avatar image on screens 2 to 9 and the hero image on screens 1 and 10 with `<Folio>` on a soft green rounded stage (keep the stage so the layout does not move). Keep the two PNGs in the repo; they are no longer bundled if unused.

## Rules

Copy stays exactly as in T-PD-19. Accessibility: the SVG is decorative (`accessibilityElementsHidden`, `importantForAccessibility="no"`). 60 fps on a mid-range Android phone: animate transforms and opacity only, on the UI thread.

## Done means

tsc 0, lint 0, vitest 0 with counts; a test that every screen maps to a mood from the table; screenshots of all eight moods at 240 dp in `docs/design/evidence/app-onboarding/moods/`; one line back to A0 with the head commit.
