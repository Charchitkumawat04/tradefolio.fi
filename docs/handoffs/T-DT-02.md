# Handoff T-DT-02 (EL): app "before" screenshots on the emulator

Agent EL · branch `agent/eng` · 2026-12-13 UTC. Not merged.
Status: **done**. 60 screenshots, an index, and 8 Maestro flows that reproduce every capture in one run.
Next: UXR uses the screenshots (with DL's audit, T-DT-01); QAS checks screenshots and flow files for secrets.

## Summary

Release APK `5a56520` is installed on the `tradefolio-seeker` emulator. Every screen and state reachable signed out is captured: welcome, challenge, reveal, Discover with all four filters, signal detail top to bottom with every expandable row opened (plus Plan 2 and a no-edge case), the market chart with every range and overlay, the Play tabs, the paper portfolio signed out, Profile and its sub-screens, the one release dialog reachable signed out, the swap-unavailable screen, loading skeletons, and offline states plus recovery. States that need a wallet are listed with reasons in `docs/design/evidence/app-before/INDEX.md`.

The first attempt was blocked: the windowed emulator was stopped from outside about 20 s after each boot. The rerun used `-no-window`, as the founder instructed, and the emulator stayed up for the whole task.

## Changed files

| Path | What |
|---|---|
| `docs/design/evidence/app-before/*.png` | 60 screenshots, 1344 × 2992 |
| `docs/design/evidence/app-before/INDEX.md` | each file, its screen and state, how it was reached; reproduce steps; states not captured, with reasons |
| `qa/maestro/app-before/01-onboarding.yaml` … `08-offline.yaml` | the eight capture flows |
| `qa/maestro/app-before/run.sh` | runner: pins `emulator-5554`, slows the network for the loading flow, copies screenshots into the evidence folder, exits non-zero if any flow fails |
| `docs/handoffs/T-DT-02.md` | this file |

Nothing under `mobile/` was changed and nothing was built.

## Commits

| Commit | Content |
|---|---|
| `b8be4ce` | first attempt: blocked handoff |
| `c9d046c` | removed the physical phone's serial from that handoff (founder instruction) |
| `4f67f01` | batch 1: onboarding, Discover, runner |
| `8baefb1` | batch 2: signal detail, market chart |
| `647b96b` | batch 3: Play, Profile, dialog, swap screen |
| `a6be616` | batch 4: loading, offline, INDEX; all 60 captures re-taken in one clean run |
| this commit | handoff |

## Commands (repo root unless noted; every adb and Maestro call names `-s` / `--device emulator-5554`)

| Command | Exit | Result |
|---|---|---|
| `shasum -a 256 dist/tradefolio-fi-5a56520-signed.apk` (main checkout) | 0 | `ad80a110c9291e27fcfb325f1dd021a65b0773e0bf7fe728885d226356320dc8` |
| `nohup emulator -avd tradefolio-seeker -port 5554 -no-window -no-snapshot-save -no-boot-anim &` | — | booted in about 22 s; stayed up for the whole task |
| `adb -s emulator-5554 install dist/tradefolio-fi-5a56520-signed.apk` | 0 | `Success`; `lastUpdateTime=2026-12-13 11:11:09` (emulator clock, IST) |
| `adb -s emulator-5554 pull <installed base.apk>` then `shasum -a 256` | 0 | `ad80a110…6320dc8`, identical to the release file |
| `adb -s emulator-5554 shell pm list packages -3` | 0 | `fi.tradefolio.app` and `com.solana.mobilewalletadapter.fakewallet` (a test wallet, so "Connect wallet" was never pressed) |
| `bash qa/maestro/app-before/run.sh` (first full clean run) | 0 | flows 02–08 failed: flow 01 did not finish onboarding (see below); the runner wrongly reported 0 |
| Fixes: flow 01 taps "Go to Discover"; `run.sh` exits non-zero on any failed flow | — | — |
| `rm docs/design/evidence/app-before/*.png && bash qa/maestro/app-before/run.sh` (second full clean run) | 0 | `flows failed: 0`; each flow exit 0; screenshots 4 + 10 + 10 + 13 + 5 + 10 + 2 + 6 = 60 |
| `diff` of the `takeScreenshot` names in the flows against the PNG names in the folder | 0 | identical: 60 = 60 |
| `md5 -r *.png`, duplicates | 0 | one byte-identical pair, `03-reveal-top` = `04-reveal-bottom` (explained in INDEX) |
| `adb -s emulator-5554 shell settings get global airplane_mode_on` after the run | 0 | `0` (airplane mode is off again) |
| Physical phone serial (read from `adb devices` at run time) checked against `git grep --cached` before each commit | 1 | no match in any committed file |
| `git grep --cached -nE "CG-[A-Za-z0-9]{16,}"` before each commit | 1 | no match |

## Measured evidence

- The full set comes from one clean run (2026-12-13 about 06:00–06:12 UTC), so the flows demonstrably reproduce it. Data is live, so prices and triggers will differ on the next run.
- I checked these files visually against their INDEX descriptions: `02`, `03`, `10-p4`, `11-sol-p1`, `12-btc-p1`, `20-p1`, `21-p02`…`p05`, `23-p1`, `30-p1`, `30-p2`, `33-168h-mean`, `42`, `43-p2`, `55`, `56`, `60`, `61`, `70-p1`, `70-p2`, `71`, `73`. The rest were judged by flow success and their position in the scroll sequence.

## Observations for DL and UXR (seen during capture, not investigated)

- With the network slowed to GSM speed and GPRS delay, the Play challenge stayed on its skeleton for over 90 s.
- On reconnect, Discover refetched by itself; "Retry" was not needed.
- Relaunching the app (`stopApp` then launch) after the swap deep link reopened the swap screen rather than Discover. The flows work around it.
- The Profile footer shows the build as `v0.0.0`, although this is the v0.1.3 release APK.
- In the onboarding reveal, "Go to Discover" sits at the bottom edge and the page could not scroll it fully into view on this run (`03` = `04`).

## Limitations

- Signed-in states are not captured: wallet rows, Activity, the signed-in paper portfolio, three paper dialogs, and the live paper order panel. The packet forbids connecting a wallet. Details are in INDEX.
- Development-only routes and the futures view are not in this build; error states that need a server fault were not forced.
- The emulator only, at one size (1344 × 2992 px, 480 dpi). Not checked on the Seeker or the Samsung.
- One locale (en-US), light theme only.
- The emulator was left running headless for UXR. Stop it with `adb -s emulator-5554 emu kill`.

## Blockers

None.
