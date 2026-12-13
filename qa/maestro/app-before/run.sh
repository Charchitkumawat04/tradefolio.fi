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
for flow in "$@"; do
  tmp="$(mktemp -d)"
  echo "== $(basename "$flow")"
  status=0
  maestro --device "$DEVICE" test --test-output-dir "$tmp" "$flow" || status=$?
  find "$tmp" -name '*.png' -path '*takeScreenshot*' -exec cp {} "$OUT/" \;
  echo "   exit $status, $(find "$tmp" -name '*.png' -path '*takeScreenshot*' | wc -l | tr -d ' ') screenshots"
  rm -rf "$tmp"
done
