# T-DT-03: Three visual directions, then the design system

| Field | Value |
|---|---|
| Task ID | T-DT-03 |
| Owner | DL |
| Objective | Phase 2 of `docs/design/DESIGN_TRANSFORMATION_BRIEF.md`, in two parts with a founder decision between them |
| Dependencies | T-DT-01 (done). T-DT-02 screenshots, when they land on `main`, for app states |
| Acceptance criteria | Part A: 1. `docs/design/DIRECTIONS.md` presents three clearly different directions, each with a name, the idea in two sentences, colour, type, shape and icon choices, how it treats the signal card, the challenge and the landing hero, its trade-offs, and its risk before the freeze. 2. Each direction has rendered proof: one HTML mock of the Discover signal card and one of the landing hero, screenshotted at 390 px, under `docs/design/evidence/directions/`. 3. Every direction obeys the brief's anti-slop rules and keeps the required notices in `PRODUCT.md`. 4. A recommendation with reasons, scored against product fit, usability and distinctiveness. Then STOP and hand off; the founder picks. Part B (only after A0 sends the chosen direction): `DESIGN.md`, `docs/design/BRAND.md`, `docs/design/CONTENT_GUIDELINES.md`, with the token, type, spacing, icon, radius, elevation, component, chart, state, motion, haptic and accessibility rules the brief lists, each mapped to the existing code in `docs/design/COMPONENT_INVENTORY.md`. |
| Status | RUNNING (Part A) |
| Relevant files | `docs/design/DIRECTIONS.md`, `docs/design/evidence/directions/`, `docs/design/mocks/`, later `DESIGN.md`, `docs/design/BRAND.md`, `docs/design/CONTENT_GUIDELINES.md`, `docs/handoffs/T-DT-03.md` |
| Evidence of completion | Files above, screenshot paths, commit hash |
| Independent reviewer | UXR reviews the chosen direction's mocks against the rubric in `docs/RELEASE_CHECKLIST.md` |
| Review outcome | pending |

## Notes

- Use the `frontend-design` skill, Impeccable, and the Expo `expo-design-system` and `expo-native-ui` skills. Study the references the brief lists; extract principles, copy nothing.
- Mocks are static HTML under `docs/design/mocks/`, not product code. Do not edit `web/` or `mobile/`.
- Real coin logos only from a vendored, licensed source; say which and under what licence. No invented data: use the numbers already in the screenshots.
- Say for each direction what could ship before the freeze (2026-12-15 11:59 UTC) and what must wait.
