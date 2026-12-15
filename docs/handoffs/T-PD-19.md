# T-PD-19 handoff: mascot onboarding, the eight paradoxes

EL, `agent/mobile`. Built as the packet `docs/tasks/T-PD-19.md` describes; the copy is unchanged from it.

## Where things are

- **Copy:** every string is in `mobile/src/features/onboarding/copy.ts`, and the mascot's name is in one constant (`MASCOT_NAME = 'Folio'`). `copy.test.ts` pins the ten bubbles, the eight answers, the choices and the small print.
- **Screen:** `mobile/src/features/onboarding/paradox-screen.tsx`, on the route `/welcome` (`src/app/welcome.tsx`).
- **First-run gate:**
  - `features/onboarding/gate.ts` decides the entry route, and `gate.test.ts` pins it.
  - The flag is `onboardingV1Done` in the device store (`local-store.ts`).
  - Start and Skip set it, and also set `onboarded`, so the earlier onboarding does not follow.
  - A device that finished the earlier onboarding sees this one once.
  - "Delete local data" shows it again.
- **Replay:** Profile → About → "The 8 paradoxes" opens `/welcome?replay=1`. Start, Skip and back on the first screen return to Profile.
- **Assets:** `mobile/assets/mascot/mascot-hero.png` and `mascot-avatar.png`, copied from `docs/design/mascot/out/`.

## Behaviour

- **Layout:**
  - Top: back, a 10-step progress bar and Skip.
  - Middle: scrolls.
  - Bottom: one pinned button.
- **Questions:**
  - Choices are radio buttons, with 48 dp targets or larger.
  - Check stays off until a choice is made.
  - After Check, the agreeing choice gets a green tick and the other a neutral outline, and the bubble shows Folio's answer.
  - Any choice continues. Nothing is scored or stored.
- **Motion:** a 4 dp bob over 1.6 s, a 180 ms fade-rise on the bubble, and a 0.98 scale on press. All three are off with reduced motion.
- **Android back:** steps back through the screens.
- **Offline:** works signed out, with no network.

## Evidence

`docs/design/evidence/app-onboarding/`: screens 1, 2 (before and after Check), 5 and 10, at 360 dp, at font scale 1.0 and at 1.3.

## Not done or open

- **Untested on a device:** the screens were driven on the emulator only, with reduced motion on there, so the motion itself was not seen.
- **No APK:** not built.
- **Choice order:** the agreeing choice is listed first on every question, in the packet's order. If the founder wants them shuffled, it is a one-line change in `copy.ts`. The copy test pins the current order.
