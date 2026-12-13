# T-DT-10: Mobile information architecture, onboarding and retention (brief Phases 3 and 4), brand assets, design review of the build

| Field | Value |
|---|---|
| Task ID | T-DT-10 |
| Owner | DL |
| Objective | Give the app build what `DESIGN.md` does not yet settle: the refined information architecture and navigation (brief deliverable 4), the onboarding journey, a documented retention proposal, the app icon and splash assets; then review each build batch against the design system |
| Dependencies | `DESIGN.md`, `docs/design/UX_AUDIT.md`, `docs/reviews/ux/T-DT-01.md`, `docs/reviews/ux/T-DT-05.md`, evidence in `docs/design/evidence/app-before/` and `app-after-phone/` |
| Acceptance criteria | 1. `docs/design/MOBILE_IA.md` exists with: (a) the user journeys the app serves, taken from `PRODUCT.md`; (b) the navigation today and the navigation proposed, with the reason for each change or for keeping it; (c) per screen, what shows first and what sits behind a disclosure, with material risk information always visible; (d) the first-run journey to the shortest time to a real challenge and its feedback, with optional sign-in afterwards; (e) a section "Before the freeze" that lists only changes the Engineering Lead can make inside T-DT-08 and T-DT-09 without new features or backend changes; (f) a section "Proposals needing founder approval" for retention ideas (concept mastery, review, progression, risk education), each with why it is needed, what it costs, and how it avoids rewarding trading frequency, leverage, losses, impulsive predictions or excessive engagement. Nothing in (f) is to be built. 2. App icon, adaptive icon foreground and background, and splash, as files in `docs/design/brand-assets/` at the sizes Expo needs, following `BRAND.md`, with a short README naming each file and its use. 3. For each of T-DT-07, T-DT-08, T-DT-09 after its handoff: a design review `docs/design/reviews/<TASK-ID>.md` from the screenshots in `docs/design/evidence/app-checked/`, listing each departure from `DESIGN.md` with the section it breaks and a severity. This is the designer's check, not the independent review. 4. No fabricated numbers, results or claims; examples use the locked figures already in the repo. |
| Status | IN PROGRESS |
| Relevant files | `docs/design/`, `DESIGN.md` (only to resolve a contradiction you find; note each edit in the handoff), `docs/handoffs/T-DT-10.md` |
| Evidence of completion | The files above; commit hashes; for the assets, the command used to render them |
| Independent reviewer | UXR spot-checks `MOBILE_IA.md` against the rendered app |
| Review outcome | pending |

## Context

The founder asked on 2026-12-13 to start the app transformation now. The Engineering Lead is building in parallel on `agent/mobile` (T-DT-07 first). Deliver in this order so nothing blocks the build: `MOBILE_IA.md` "Before the freeze" section first (the Engineering Lead reads it before T-DT-08), then the brand assets (needed by T-DT-09), then the rest.

## Out of scope

- Editing `mobile/`, `web/` or any code.
- Deciding to build a retention feature.
