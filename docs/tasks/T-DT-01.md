# T-DT-01: Phase 1 visual and functional audit

| Field | Value |
|---|---|
| Task ID | T-DT-01 |
| Owner | DL |
| Objective | Phase 1 of `docs/design/DESIGN_TRANSFORMATION_BRIEF.md`: audit the rendered website and app and write `docs/design/UX_AUDIT.md` |
| Dependencies | T-DT-02 supplies emulator screenshots of app states that the release screenshots lack; start without them and add them when they land |
| Acceptance criteria | 1. Every finding has an ID, severity P0 to P3, the screen or section, a screenshot path, and the fix direction. 2. Website inspected in a browser at 360, 390, 768, 1280 and 1440 px. 3. Every app screen in `docs/submission/screenshots/` and `docs/design/evidence/app-before/` is covered. 4. A component, icon, colour, type and spacing inventory with file references, listing duplicated components and hard-coded values. 5. A list of every visible pattern that reads as AI-generated, judged against the brief's anti-slop rules. 6. States not inspected (and why) are listed; nothing is claimed that was not looked at. |
| Status | RUNNING |
| Relevant files | `docs/design/UX_AUDIT.md`, `docs/design/COMPONENT_INVENTORY.md`, `docs/design/evidence/`, `docs/handoffs/T-DT-01.md` |
| Evidence of completion | The files above and the commit hash |
| Independent reviewer | UXR spot-checks ten findings against the rendered product |
| Review outcome | pending |

## Context

- Website: live at https://www.tradefolio.fi/ and current `main` at http://localhost:4320. Source in `web/`.
- App: v0.1.3, source in `mobile/` (read only for you). Twelve release screenshots in `docs/submission/screenshots/`. A0's earlier critique is `.impeccable/critique/2026-12-13T05-02-32Z__mobile-app.md`; verify it, do not copy it.
- Use Impeccable (`critique`, `audit`), `web-design-guidelines`, and the Expo `expo-design-system` and `expo-native-ui` skills as references.
- Hackathon freeze is 2026-12-15 11:59 UTC. End the audit with a section "What fits before the freeze" ranking fixes by user impact per hour of work.

## Out of scope

Editing `web/` or `mobile/`. Choosing the visual direction (that is T-DT-03). Touching the founder's phone.
