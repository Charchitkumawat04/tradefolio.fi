# Handoff T-DT-02 (EL): app "before" screenshots — BLOCKED

Agent EL · branch `agent/eng` · base `701d55a` · 2026-12-13 UTC.
Status: **blocked at step 1**. The emulator `tradefolio-seeker` shuts itself down gracefully within about 20 seconds of finishing boot, so the release APK could not be installed. No screenshots and no Maestro flows exist. Nothing under `mobile/` was changed and nothing was built.

## What was done

| # | Command (all adb calls name `-s emulator-5554`; the founder's phone `<device-serial>` was attached and never targeted) | Exit | Result |
|---|---|---|---|
| 1 | `shasum -a 256 dist/tradefolio-fi-5a56520-signed.apk` (main checkout) | 0 | `ad80a110c9291e27fcfb325f1dd021a65b0773e0bf7fe728885d226356320dc8`, matches the packet |
| 2 | `emulator -avd tradefolio-seeker -port 5554 -no-snapshot-save -no-boot-anim -netdelay none -netspeed full` (background) | 0 | booted ("Boot completed in 13960 ms"), then shut down gracefully on its own |
| 3 | `adb -s emulator-5554 shell getprop sys.boot_completed` loop | 0 | `1` after about 14 s |
| 4 | `adb -s emulator-5554 shell dumpsys package fi.tradefolio.app` | 0 | an older build was installed: `versionName=0.0.0`, `lastUpdateTime=2026-12-10 14:06:00` |
| 5 | `adb -s emulator-5554 uninstall fi.tradefolio.app` | 0 | `Success` (removed the old build so the release APK installs clean) |
| 6 | `adb -s emulator-5554 install dist/tradefolio-fi-5a56520-signed.apk` | 1 | `adb: device offline`: the emulator was shutting down during the install |
| 7 | Repair: `nohup emulator -avd tradefolio-seeker -port 5554 -no-snapshot-save -no-boot-anim &` (detached from the agent shell) | — | booted ("Boot completed in 14792 ms"), then shut down gracefully again |
| 8 | `adb -s emulator-5554 install dist/tradefolio-fi-5a56520-signed.apk` | 1 | `adb: device offline` |
| 9 | `adb devices` | 0 | only `<device-serial>` listed; no emulator process left |

## Evidence of the failure

Both emulator logs end with the emulator's own graceful-shutdown line, not a crash:

```
INFO | Wait for emulator (pid 42955) 20 seconds to shutdown gracefully before kill; ...
INFO | Saving snapshot 'default_boot' took 0 ms
```

Something sent the emulator a stop request each time; it did not crash, and there is no crash or out-of-memory line. In the second run, the line just before shutdown is a mouse release on the emulator window with no target:

```
INFO | Warning: skipping QEventPoint(id=1 ... gbl=528.592,110.833 Released ...) : no target window
```

That is consistent with the emulator window being closed from the desktop (a click on its title bar or close control), but I could not prove it. The first run's log has no such line.

What I ruled out:

- No script in `scripts/` contains `emu kill`, `pkill`/`killall` of `emulator` or `qemu`, or any emulator-stop command (`grep -rnE`).
- Not tied to my shell: the second run was `nohup` plus `disown` and still stopped.
- Running at the same time: `scripts/supervise.sh`, `scripts/monitor.sh 10`, and two Maestro MCP Java processes, which belong to other sessions' MCP servers. I did not start a Maestro run.

Logs: the second run's log is at `<local-file>` (my session scratchpad; it may be cleared).

## State left behind

- The emulator has **no** tradefolio.fi app installed now. Step 5 removed the old 2026-12-10 build, and the release APK never installed.
- No emulator is running.
- No file was written under `docs/design/evidence/app-before/` or `qa/maestro/`.

## Acceptance criteria

| # | Criterion | State |
|---|---|---|
| 1 | Release APK `ad80a110…` installed on the emulator | not met: hash verified, install failed (device offline) |
| 2 | Screenshots and `INDEX.md` under `docs/design/evidence/app-before/` | not started |
| 3 | Coverage list | not started |
| 4 | Maestro flows under `qa/maestro/` | not started; I did not write unrun flows, since they would not prove they reproduce anything |
| 5 | Unreachable states listed | partly known from source: the paper-order dialogs ("Reset paper portfolio?", "Cancel this paper order?" / "Close this paper position?", "Stop tracking this order?") need a signed-in wallet session; "Clear local data?" on Profile should be reachable signed out. Unverified on device. |

## Blocker and next step

Blocker: the emulator does not stay up. Something outside this session stops it about 20 s after boot.

To unblock: the founder or A0 confirms nothing is closing the emulator window (or stops whatever is), then re-dispatches. The rerun starts at step 6. Boot `tradefolio-seeker`, run `adb -s emulator-5554 install` on the release APK, then capture.
