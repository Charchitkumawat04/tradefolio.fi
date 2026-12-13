# T-DT-06: Landing page correction round 1 (T-DT-04 returned at 80/100)

| Field | Value |
|---|---|
| Task ID | T-DT-06 |
| Owner | EL |
| Objective | Clear every defect in `docs/reviews/ux/T-DT-04.md` (D01 to D16) and the two FAILs in `docs/reviews/qa/T-DT-04.md`, so the landing page can pass the gate: at least 90/100 and no P0 or P1 |
| Dependencies | T-DT-04 reviews; `DESIGN.md`, `docs/design/BRAND.md`, `docs/design/CONTENT_GUIDELINES.md` (T-DT-03 Part B, on main) |
| Acceptance criteria | 1. D01 and the QAS required fix: the full notice, ending "You decide and trade at your own risk in other apps.", on the hero signal and wherever a signal is shown. 2. D02: keyboard focus is never hidden under the open menu at any width (close the menu when focus leaves it, or trap focus while it is open). 3. D08: the whole page is in the Checked world as `DESIGN.md` specifies: no green gradient panels, pills or centred template sections left; one button treatment for the download action everywhere. 4. D09, D10, D11: fewer, distinct sections; app screenshots large enough to read at 390 px and not cropped; no claim the illustrated UI does not show. Target at most 10 phone screens at 390 px. 5. D03 to D07 and D12 to D16 each fixed or, with a reason, declined in the handoff. 6. No third-party request at runtime: self-host or drop the Fontshare font. 7. All T-DT-04 criteria still hold (no horizontal scroll at five widths, 44 px targets, focus, reduced motion, both SHA-256 values, FAQ, verify block, build exits 0, preview on 4330). 8. A table in the handoff: each D-number, what changed, the screenshot that shows it. |
| Status | RUNNING |
| Relevant files | `web/`, `docs/design/evidence/T-DT-06/`, `docs/handoffs/T-DT-06.md` |
| Evidence of completion | Handoff, screenshots at 390 and 1440 px, commit hash |
| Independent reviewer | UXR and QAS, same checks as T-DT-04 |
| Review outcome | pending |

## Notes

- Factual copy, disclosures and limits stay accurate; shortening must not remove a material disclosure. No new claims.
- Where `DESIGN.md` does not cover a section, follow the Checked hero you already built and note the gap for DL in the handoff.
- Do not deploy. Commit on `agent/eng`.
