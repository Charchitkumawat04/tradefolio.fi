#!/usr/bin/env bash
# T-DT-02: run the "before" capture flows on the emulator and copy the screenshots into the evidence folder.
# Usage (repo root): bash qa/maestro/app-before/run.sh [flow.yaml ...]
# Emulator only: the device is pinned to emulator-5554. Never point this at a physical phone.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
. "$ROOT/scripts/android-env.sh"
DEVICE=emulator-5554
OUT="$ROOT/docs/design/evidence/app-before"
mkdir -p "$OUT"
[ "$(adb -s "$DEVICE" get-state 2>/dev/null)" = "device" ] || { echo "emulator $DEVICE is not running" >&2; exit 2; }
if [ "$#" -eq 0 ]; then set -- "$ROOT"/qa/maestro/app-before/[0-9]*.yaml; fi
failed=0
for flow in "$@"; do
  tmp="$(mktemp -d)"
  echo "== $(basename "$flow")"
  status=0
  slow=0
  case "$(basename "$flow")" in *loading*) slow=1 ;; esac
  # The loading flow needs a slow network so skeletons stay on screen; restore full speed afterwards.
  if [ "$slow" = 1 ]; then adb -s "$DEVICE" emu network delay gprs >/dev/null; adb -s "$DEVICE" emu network speed gsm >/dev/null; fi
  maestro --device "$DEVICE" test --test-output-dir "$tmp" "$flow" || status=$?
  if [ "$slow" = 1 ]; then adb -s "$DEVICE" emu network delay none >/dev/null; adb -s "$DEVICE" emu network speed full >/dev/null; fi
  find "$tmp" -name '*.png' -path '*takeScreenshot*' -exec cp {} "$OUT/" \;
  echo "   exit $status, $(find "$tmp" -name '*.png' -path '*takeScreenshot*' | wc -l | tr -d ' ') screenshots"
  rm -rf "$tmp"
  [ "$status" = 0 ] || failed=$((failed + 1))
done
echo "flows failed: $failed"
[ "$failed" = 0 ]
