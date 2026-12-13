# T-DT-08: The app in Checked, batch B (first run, Play and the challenge, paper portfolio)

| Field | Value |
|---|---|
| Task ID | T-DT-08 |
| Owner | EL |
| Objective | Brief Phases 3 and 4: rebuild first run, Play, the challenge and its reveal, the paper portfolio and the order sheet to `DESIGN.md` (steps 4 and 5 of §14) |
| Dependencies | T-DT-07 handed off (same branch) |
| Acceptance criteria | 1. First run follows §7.18: no welcome slide, the first screen is a real challenge, one Skip, sign-in is not offered here. 2. Play, the challenge and the reveal follow §7.14. 3. The paper portfolio and the order sheet follow §7.6, §7.10, §7.11 and §8; sign-in is offered in the paper portfolio as in §7.15, with its value explained before it is asked for. 4. Loading, error, empty and offline states of these screens follow §9. 5. Criteria 4 to 8 of T-DT-07 hold for this batch too (coherence, 48 dp, nothing changed in auth, contracts, engine, numbers or notices, the three checks exit 0, screenshots in `docs/design/evidence/app-checked/batch-b/`). 6. If `docs/design/MOBILE_IA.md` (T-DT-10) exists when you start, follow its "Before the freeze" section; where it and `DESIGN.md` disagree, stop and ask A0. |
| Status | TODO |
| Relevant files | `mobile/`, `qa/maestro/`, `docs/design/evidence/app-checked/`, `docs/handoffs/T-DT-08.md` |
| Evidence of completion | As T-DT-07 |
| Independent reviewer | UXR and QAS |
| Review outcome | pending |

## Steps

1. Same worktree and branch as T-DT-07 (`.worktrees/mobile`, `agent/mobile`).
2. One commit per screen group. Emulator only.
3. Write the handoff, then go on to T-DT-09.

## Out of scope

- Profile, settings and the sign-in block itself (T-DT-09).
- New retention features (streaks, mastery, review): proposals only, in T-DT-10, and they need the founder's approval.
