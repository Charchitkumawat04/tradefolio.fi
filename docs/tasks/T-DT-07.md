# T-DT-07: The app in Checked, batch A (tokens, fonts, primitives, Discover, signal evidence)

| Field | Value |
|---|---|
| Task ID | T-DT-07 |
| Owner | EL |
| Objective | Brief Phase 3, first batch: move the Android app onto the Checked design system (`DESIGN.md`), steps 1 to 3 of `DESIGN.md` §14, so that every screen renders in the new palette and type and Discover and the signal evidence screen are rebuilt to the spec |
| Dependencies | `DESIGN.md`, `docs/design/BRAND.md`, `docs/design/CONTENT_GUIDELINES.md`, `docs/design/mocks/checked-discover.html`; app v0.1.4 (`aa31e43`) |
| Acceptance criteria | 1. Step 1: `mobile/src/theme/tokens.ts`, fonts and `mobile/src/ui/text.tsx` roles follow `DESIGN.md` §2, §3.1, §3.2, §4 and the map in §13.1 and §13.2. Fonts are bundled in the app (no network font request). 2. Step 2: the primitives follow §7 and the actions in §13.3 for: Note, Button, Chip, Segmented, Row, Banner, top app bar, bottom navigation; `Card`, `Tag`, `Eyebrow`, `Gradient`, `IconTile` are retired or no longer used by any shipped screen. 3. Step 3: Discover and the signal evidence screen match §7.2, §7.13, §7.16, §7.17 and `checked-discover.html`. 4. Coherence: at the end of this batch no shipped screen shows a gradient, a shadow, the old green action colour or a dark surface. Screens not yet rebuilt (Play, Paper, Profile) still work and render in the new tokens. `grep` evidence in the handoff. 5. Interactive targets are at least 48 dp; text contrast meets §11. 6. Nothing changes in: the sign-in protocol and sessions, backend contracts, the engine, any number shown, the required notices (`AGENTS.md` rule 11, ADR 0003 §2a wording) or their presence on every signal. Swap stays off. 7. In `mobile/`: `CI=1 npx tsc --noEmit` exits 0; `npx vitest run` passes with no test deleted or skipped (tests that assert an old colour or component may be updated, listed in the handoff); `npx expo lint` exits 0. 8. After-screenshots of every screen and state reachable on the emulator, from the Maestro flows, in `docs/design/evidence/app-checked/batch-a/`, with an INDEX. You looked at each one. |
| Status | IN PROGRESS |
| Relevant files | `mobile/`, `qa/maestro/`, `docs/design/evidence/app-checked/`, `docs/handoffs/T-DT-07.md` |
| Evidence of completion | Handoff with commands, exit codes, test counts, the grep results for criterion 4, screenshot paths, commit hashes |
| Independent reviewer | UXR (rendered screens, scored on the 100-point rubric in `docs/RELEASE_CHECKLIST.md`) and QAS (code, auth, numbers, notices) |
| Review outcome | pending |

## Context

The founder asked on 2026-12-13 to start the app transformation in `docs/design/DESIGN_TRANSFORMATION_BRIEF.md` now, ahead of the order in `DESIGN.md` §14 ("after the freeze"). The freeze is 2026-12-15 11:59 UTC. v0.1.4 stays the release candidate until a Checked build passes the gate, so this work must not touch it.

## Steps

1. Work in `.worktrees/mobile` on branch `agent/mobile` (it is at v0.1.4 plus main). Do not commit app restyle work to `agent/eng`: that branch carries the landing page awaiting review, and its corrections must stay separable.
2. Read `DESIGN.md` fully, then §13 and §14 again. Read `docs/reviews/ux/T-DT-05.md` for what the reviewer still found open.
3. Step 1 in one commit, step 2 in one or more, step 3 after. Small, reviewable commits.
4. Check your work on the emulator only (`emulator-5554`, `-no-window`). Never target the physical phone, and never write its serial anywhere.
5. Set the app version to 0.2.0 (`app.json`, `package.json`).
6. Write the handoff, then go straight on to T-DT-08 without waiting for the reviews. A0 sends review findings as corrections.

## Out of scope

- Play, the challenge, paper portfolio, Profile, sign-in and settings layouts (T-DT-08, T-DT-09). They must only keep working in the new tokens.
- New features, new navigation destinations, anything in the retention list of the brief's Phase 4.
- Release builds and signing (A0).
- `web/`, `backend/`, `packages/`.
