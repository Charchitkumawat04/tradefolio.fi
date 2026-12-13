# Handoff T-WF-01 stage 1 (DL): the Copy buttons in "verify your download"

Agent DL · branch `agent/design` · base `84a00d8` · handoff and evidence in one commit (not merged) · 2026-12-13 05:24 UTC.
No file under `web/` was edited. Next: EL, stage 2.

## The defect

In the checksum block of the final call-to-action panel (`dl.verify`), each **Copy** button is 60.7 × 34 px and its width follows its label.

1. **Small touch target.** 34 px tall, against 45 px for the three buttons directly above it. That is under the 44 px target size of WCAG 2.5.5 and Android's 48 dp guidance. It does pass the WCAG 2.5.8 minimum of 24 px, so this is a usability defect on a phone-first page, not an AA failure.
2. **The hash re-wraps when you tap.** The script swaps the label to "Copied" (or "Selected" when the clipboard is refused). The button grows, the `code` box beside it shrinks, and at 390 px the 64-character hash breaks in new places while the reader is looking at it.

Both come from one cause: the button has no stable size. One change fixes both.

Measured on http://localhost:4320 (Playwright Chromium, device pixel ratio 1):

| Width | Label | Button w × h | `code` box width | Hash characters per line |
|---|---|---|---|---|
| 390 | Copy | 60.7 × 34 | 235.3 | 29 / 29 / 6 |
| 390 | Copied | 72.4 × 34 | 223.6 | 28 / 28 / 8 |
| 390 | Selected | 82.4 × 34 | 213.6 | 26 / 26 / 12 |
| 1440 | Copy | 60.7 × 34 | 521.3 | 64 (one line) |

## Evidence

- Defect, 390 px: `docs/design/evidence/T-WF-01/verify-390-before.png`
- Defect, 1440 px: `docs/design/evidence/T-WF-01/verify-1440-before.png`
- Proposed, 390 px and 1440 px: `docs/design/evidence/T-WF-01/verify-390-proposed.png`, `verify-1440-proposed.png`. These two show the rule below injected as a `<style>` tag in the browser on the `main` preview. They are a design reference, not a build.

## The change wanted

One line, `web/src/main.css` line 806, inside `.copy-btn`:

```css
/* now  */ flex: none; height: 34px; padding: 0 14px; border-radius: 100px; border: 0; cursor: pointer;
/* want */ flex: none; height: 44px; min-width: 88px; padding: 0 14px; border-radius: 100px; border: 0; cursor: pointer;
```

Nothing else: no change to `web/index.html`, `web/src/main.js`, the label text, the font, the colours or the `code` box. 88 px is the smallest round value that holds the widest label ("Selected", 82.4 px) with room for a wider fallback font.

## Acceptance criteria

Judge from the rendered page at 390 px and 1440 px wide.

1. Each Copy button's bounding box is at least 44 px tall and at least 88 px wide at both widths.
2. After pressing a Copy button, the button's width and the width of the `code` box beside it are the same as before the press (within 0.5 px) at both widths, and at 390 px the hash's line breaks do not move. Either label, "Copied" or "Selected", counts; a headless browser usually gets "Selected".
3. Each hash wraps to at most 3 lines at 390 px and stays on 1 line at 1440 px, and the page has no horizontal scroll at either width (`document.documentElement.scrollWidth` equals the viewport width).
4. Both SHA-256 values, both labels ("APK SHA-256 (v0.1.3)", "Signing certificate SHA-256") and the button label "Copy" are unchanged, character for character.

With the injected rule I measured: button 88 × 44 in all three label states at both widths; `code` box 208 px at 390 px (26 / 26 / 12 characters per line in every state) and 494 px at 1440 px (one line); `scrollWidth` 390 and 1440. The block grows 20 px taller at 1440 px (123.8 to 143.8) because each row is now as tall as its button; its height at 390 px is unchanged (192.2).

## What I did

| Action | Result |
|---|---|
| `curl -s -o /dev/null -w '%{http_code}' http://localhost:4320` | exit 0, `200` |
| Playwright: open the page at 390 × 844 and 1440 × 900, measure `#faq` and `dl.verify` with `getBoundingClientRect`, set the button label to each of its three states and re-measure | values in the table above |
| Playwright: focus a FAQ `summary` and open the last item | focus ring visible (2.5 px outline, 3 px offset); rows are 68.7 px tall |
| Playwright: inject `.copy-btn{height:44px;min-width:88px}` and re-measure | values under the criteria |
| `mkdir -p docs/design/evidence/T-WF-01` | exit 0 |

## Limitations

- Measured in desktop Chromium at device pixel ratio 1. Not checked on a phone. The characters-per-line counts depend on the monospace font the device supplies, so criterion 2 is written as "do not move", not as fixed counts.
- I changed the label by script to measure each state. I did not press the real button, so the clipboard path itself is untested by me.
- The FAQ section showed no defect of this size at either width; I did not audit it beyond layout, row height, focus ring and the copy of the six questions.

## Seen, not specified (outside this single fix)

For A0 to schedule or drop; EL should not act on these in this task.

- Both buttons have the accessible name "Copy", so a screen-reader user listing buttons cannot tell which checksum each copies.
- The block has no heading or instruction; only the last FAQ answer says what to compare the values with.
- At 1440 px the block's left edge (424 px) does not line up with the button row above it (369 px).

## Blockers

None.
