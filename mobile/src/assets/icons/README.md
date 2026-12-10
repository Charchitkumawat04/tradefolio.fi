# Vendored icons

## `lucide/` — UI icons
- Source: `lucide-static@1.80.0` (published 2026-11-25), fetched file by file from https://unpkg.com/lucide-static@1.80.0/icons/<name>.svg on 2026-12-10 UTC.
- Licence: ISC, copied verbatim in `lucide/LICENSE` (from the same package version).
- Only the icons the app uses are vendored (ADR 0004 §5). Files are unmodified.
- `src/ui/icons.generated.ts` is generated from these files by `scripts/gen-icons.js`; rerun it after adding an SVG.

## `coins/` — coin marks
See `coins/README.md`.
