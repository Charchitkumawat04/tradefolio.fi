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

## Addendum (founder, 2026-12-15 16:00 IST): wrong answers and two visual fixes

The founder overrides the "never red" rule of T-PD-19: "on the wrong, highlight it with red outline and cross icon and do a different callout."

After Check, when the chosen answer is the wrong one:
- The chosen card gets a red outline (the app's error token), a cross icon on the right, and one short horizontal shake (3 dp, 240 ms; none with reduced motion).
- The right card gets the green outline and tick, as today, so the user sees which one it was.
- Folio shows a new mood `oops`: soft worried brows, small sideways mouth, a tiny sweat drop, head tilted the other way. Kind, never mocking.
- The bubble shows the wrong-answer callout below, not the right-answer one.
- Accessibility: announce "Not quite" and the callout; the cross and tick have text alternatives; colour is never the only signal.
- The button is "Continue" in both cases. Nothing is scored or stored.

Wrong-answer callouts (exact):

2. "Not quite. Hoping is not a plan. Take the loss you planned. One result is noise."
3. "Not quite. More screen time is not more skill. Set the plan, then let it work."
4. "Not quite. Three wins can be luck. Testing the same setup again and again is the signal."
5. "Careful! A lucky win teaches a bad habit. I grade one thing: did you follow your plan?"
6. "Not a failure. It is a data point. Your diary keeps every one, so you learn from the record."
7. "Not quite. More is not safer. Information helps only when it improves your next decision."
8. "Not quite. History is a record, not a promise. Markets change, so keep checking."
9. "Not quite. In the middle of a trade, emotions decide. Set your limits before, while calm."

Two visual fixes:
- On screens 2 to 9 Folio is drawn full-body at 96 dp and the face is tiny. Crop to head and shoulders (viewBox on the head, badge just visible) so the expression reads.
- The stage on screens 1 and 10 is pale. Use a deep green gradient close to the founder's image (dark at the top, lighter at the bottom) with Folio's colours still readable on it.

Tests: the copy test pins the eight wrong callouts; a test that a wrong choice selects `oops` and the wrong callout. Screenshots: screen 2 wrong, screen 5 wrong, screen 1 with the new stage.
