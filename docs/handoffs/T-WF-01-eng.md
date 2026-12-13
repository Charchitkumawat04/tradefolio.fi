# Handoff T-WF-01 stage 2 (EL): Copy button size in "verify your download"

Agent EL · branch `agent/eng` · base `8ed9858` (DL's stage 1 commit) · 2026-12-13 05:25 UTC.
Commit: see `git log -1 agent/eng` (this handoff and the change are in one commit). Not merged, not deployed.
Next: UXR stage 3 and QAS stage 4.

## Summary

I implemented DL's spec in `docs/handoffs/T-WF-01-design.md` exactly as written: one line in `.copy-btn`. I made no other change.

```css
/* before */ flex: none; height: 34px; padding: 0 14px; border-radius: 100px; border: 0; cursor: pointer;
/* after  */ flex: none; height: 44px; min-width: 88px; padding: 0 14px; border-radius: 100px; border: 0; cursor: pointer;
```

## Changed files

| File | Change |
|---|---|
| `web/src/main.css` | line 806: `height: 34px` changed to `height: 44px`, and `min-width: 88px` added (1 insertion, 1 deletion) |
| `docs/handoffs/T-WF-01-eng.md` | this file |

I did not touch `web/index.html` or `web/src/main.js`.

## Commands

| Command (cwd) | Exit | Result |
|---|---|---|
| `npm ci` (`web/`) | 0 | `node_modules` was missing; installed, 0 vulnerabilities |
| `npm run build` (`web/`) | 0 | `✓ built in 259ms`; `dist/assets/index-CdSy5ko7.css` 50.24 kB |
| `npx vite preview --port 4330 --strictPort` (`web/`) | running | left running in the background for the reviewers at http://localhost:4330 |
| `git grep -nE "CG-[A-Za-z0-9]{16,}"` (repo root) | 1 | no match (empty) |
| `git diff --stat` | 0 | `web/src/main.css | 2 +-` |

## Measured evidence (my self-check; it is not the review)

Playwright Chromium against http://localhost:4330, device pixel ratio 1. I pressed the real buttons with `click()`; the label became "Copied" in this headless session.

| Width | State | Button w × h | `code` w × h | `scrollWidth` |
|---|---|---|---|---|
| 390 | Copy | 88 × 44 | 208 × 68.2 (3 lines) | 390 |
| 390 | Copied | 88 × 44 | 208 × 68.2 | 390 |
| 1440 | Copy | 88 × 44 | 494 × 33.4 (1 line) | 1440 |
| 1440 | Copied | 88 × 44 | 494 × 33.4 | 1440 |

- I set the label to "Selected" by script at 1440 px: the button stayed 88 × 44 and its `scrollWidth` was 88, so the label fits without overflow.
- `.verify` is 143.8 px tall at 1440 px, as DL predicted.
- The labels "APK SHA-256 (v0.1.3)" and "Signing certificate SHA-256" and both hashes (`ad80a110…6320dc8`, `fbad4bb1…55ad60ca`) render unchanged.

## Limitations

- At 390 px I compared the `code` box's width and height before and after the press, both unchanged. I did not compare the per-line character split directly. Same width and the same text mean the same breaks, but UXR should judge criterion 2 from the rendered page.
- I didn't take screenshots. UXR owns the visual evidence for this task.
- The preview logs one console error: a 404 for `/api/latest-signal`. `vite preview` has no backend route, and the error is unrelated to this change.
- Not checked on a phone.

## Blockers

None.
