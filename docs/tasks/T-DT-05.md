# T-DT-05: App fix batch for release v0.1.4

| Field | Value |
|---|---|
| Task ID | T-DT-05 |
| Owner | EL |
| Objective | The ten direction-neutral app fixes in `docs/design/UX_AUDIT.md` §8 batch 2, as one change set for one release |
| Dependencies | T-DT-04 handed off (same worktree) |
| Acceptance criteria | 1. Batch 2 ranks 1 to 10 are done: A-02, A-05, A-04 (wording and icon only: "Sign in with wallet", Solana named in secondary copy, the no-funds sentence kept), A-11, A-12, A-14, A-03, A-20, A-18, A-24, A-22, A-34. Read each finding, and `docs/reviews/ux/T-DT-01.md`, first. 2. No change to the sign-in protocol, sessions, backend contracts, engine or any number shown; copy and presentation only. 3. Coin marks come from a vendored, licensed source recorded in the Licences screen. 4. The version shown is the real app version, set to 0.1.4. 5. In `mobile/`: `CI=1 npx tsc --noEmit` exits 0, `npx vitest run` passes with no test deleted or skipped, `npx expo lint` exits 0. New behaviour has tests written first. 6. Required notices from `PRODUCT.md` and `AGENTS.md` rule 11 remain on every signal. 7. Swap stays off. |
| Status | READY (after T-DT-04) |
| Relevant files | `mobile/`, `docs/handoffs/T-DT-05.md` |
| Evidence of completion | Handoff with commands, exit codes and test counts; commit hash |
| Independent reviewer | QAS (code, auth, numbers) and UXR (screens from the emulator build that A0 installs) |
| Review outcome | pending |

## Notes

- Do not build or sign a release; A0 builds, signs and installs. You may run a debug build on the emulator (`emulator-5554`, headless) to check your work, and should capture after-screenshots to `docs/design/evidence/app-after/` with the Maestro flows in `qa/maestro/`.
- No colour or type restyle: the "Checked" direction reaches the app after the freeze.
- Never target the physical phone.
