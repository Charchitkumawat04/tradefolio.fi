"""Draws the tradefolio.fi app icon masters as SVG, in the green look (T-DT-12).

The mark is the live website's own: a white rising line on green. Its two paths and its stroke are copied from
web/public/favicon.svg on main (a 64-unit drawing). Nothing is taken from a font, so this script needs only Python.
The green is #0D4F3E, the adaptive icon background mobile/app.json already has.

Usage, from the repository root:

    python3 -I docs/design/brand-assets/make/build_mark.py docs/design/brand-assets/source

The earlier mark (a blue tick and a "t", Checked direction) is this file at commit f01358b.
"""

import sys
from pathlib import Path

GREEN = "#0D4F3E"
WHITE = "#FFFFFF"

# From web/public/favicon.svg on main, in its 64-unit box.
PATHS = ("M14 43l11-11 8.5 8.5L50 24", "M38.5 24H50v11.5")
STROKE = 5.5
# The line's ink box in those units, stroke and round ends included: x 14..50 and y 24..43, each widened by half the stroke.
INK_X0, INK_X1 = 14 - STROKE / 2, 50 + STROKE / 2
INK_Y0, INK_Y1 = 24 - STROKE / 2, 43 + STROKE / 2
INK_W, INK_H = INK_X1 - INK_X0, INK_Y1 - INK_Y0


def num(v: float) -> str:
    return f"{v:.3f}".rstrip("0").rstrip(".")


def line(canvas: float, ink_width: float, colour: str) -> str:
    """The rising line, centred by its ink on a square canvas, scaled so that its ink is ink_width wide."""
    k = ink_width / INK_W
    tx = canvas / 2 - (INK_X0 + INK_W / 2) * k
    ty = canvas / 2 - (INK_Y0 + INK_H / 2) * k
    d = "".join(f'<path d="{p}"/>' for p in PATHS)
    far = ((INK_W * k / 2) ** 2 + (INK_H * k / 2) ** 2) ** 0.5
    print(f"  canvas {num(canvas)}: ink {num(INK_W * k)} x {num(INK_H * k)}, furthest ink corner {num(far)} from the centre")
    return (
        f'<g fill="none" stroke="{colour}" stroke-width="{num(STROKE)}" stroke-linecap="round" stroke-linejoin="round" '
        f'transform="translate({num(tx)} {num(ty)}) scale({num(k)})">{d}</g>'
    )


def svg(size: int, body: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" role="img" aria-label="tradefolio.fi">\n'
        f"  {body}\n</svg>\n"
    )


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    green = f'<rect width="100%" height="100%" fill="{GREEN}"/>'
    files = {
        # The whole square is visible: launcher icons before Android 8, store listings. Ink half as wide as the square.
        "icon.svg": svg(72, green + "\n  " + line(72, 36, WHITE)),
        # Android adaptive layers: a 108-unit canvas of which the central 72 are visible and the central 66 are safe
        # (a circle of radius 33). Ink 46 units wide keeps the furthest ink corner inside it.
        "adaptive-foreground.svg": svg(108, line(108, 46, WHITE)),
        "adaptive-monochrome.svg": svg(108, line(108, 46, "#000000")),
        "adaptive-background.svg": svg(108, green),
        # Splash: the line alone on a transparent square, for the dark green splash background app.json already has.
        "splash.svg": svg(72, line(72, 50, WHITE)),
    }
    for name, text in files.items():
        (out / name).write_text(text, encoding="utf-8")
        print("wrote", out / name)


if __name__ == "__main__":
    main()
