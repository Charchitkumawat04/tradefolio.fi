# T-DT-02: App "before" screenshots on the emulator

| Field | Value |
|---|---|
| Task ID | T-DT-02 |
| Owner | EL |
| Objective | Capture every reachable screen and state of app v0.1.3 on the `tradefolio-seeker` emulator, for the audit and the before-and-after gallery |
| Dependencies | none |
| Acceptance criteria | 1. The release APK `dist/tradefolio-fi-5a56520-signed.apk` (in the main checkout; sha256 must start `ad80a110`) is installed on the emulator, not a new build. 2. Screenshots saved as PNG under `docs/design/evidence/app-before/` with an `INDEX.md` naming each file, the screen, and how it was reached. 3. Covered: welcome, challenge, reveal, Discover (all filters), signal detail top to bottom with each expandable row opened, Play tabs, paper portfolio signed out, Profile, Activity, every dialog, a loading state, and offline or network-error states (emulator airplane mode). 4. Maestro flows that reproduce the captures are saved under `qa/maestro/`. 5. States that could not be reached (for example signed-in, which needs a wallet) are listed with the reason. |
| Status | RUNNING |
| Relevant files | `docs/design/evidence/app-before/`, `qa/maestro/`, `docs/handoffs/T-DT-02.md` (A0 grants EL `qa/maestro/` and this evidence folder for this task) |
| Evidence of completion | Files above, commands with exit codes, commit hash |
| Independent reviewer | UXR uses the screenshots; QAS checks no secret appears in any screenshot or flow file |
| Review outcome | pending |

## Notes

- `source scripts/android-env.sh` sets Java and the Android SDK. Use the Maestro tools from your MCP config, or the `maestro` CLI.
- Emulator only. Never run Maestro or adb install against the founder's phone: if a physical device is attached, target the emulator by its serial (`emulator-5554`) in every command.
- Do not change `mobile/`. Do not build. Do not connect a wallet or sign anything.
- Commit small batches so DL can start reading early.
