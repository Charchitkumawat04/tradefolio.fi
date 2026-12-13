"""Draws the tradefolio.fi brand mark (BRAND.md section 5) as SVG masters.

The mark is a pencil-blue tick, then a lower-case "t" converted to an outline. Since T-DT-12 the "t" is from
Libre Franklin at weight 700, the product's one typeface. It was from Literata at weight 500 (commit 4714875).
Both are under the SIL Open Font License 1.1, which permits this. The tick is the Lucide "check" path (ISC).

Usage (from the repository root, with fontTools and brotli installed). The third argument is the weight:

    python3 -I docs/design/brand-assets/make/build_mark.py \
        docs/design/mocks/fonts/libre-franklin-latin.woff2 docs/design/brand-assets/source 700

The earlier mark: the same command with docs/design/mocks/fonts/literata-latin.woff2 and 500.

Geometry is given in "s" units, where s is the side of the square a user sees:
the whole icon for icon.svg, and the central 72 of 108 units for an Android adaptive layer.
"""

import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

PENCIL = "#1D3FD0"
INK = "#15181C"
PAPER = "#FFFFFF"

# Proportions, as fractions of s. Taken from docs/design/mocks/checked-brand.html, then centred by measurement.
# With the weight-700 "t" (T-DT-12) the tick is a little larger and heavier than it was beside the serif
# (it was 0.30, 0.425 and 3.6), so that the two strokes look like one hand.
TICK_BOX = 0.33  # side of the tick's 24-unit drawing box
TICK_TOP = 0.41  # top of that box; puts the tick's middle on the middle of the "t"'s x-height
TICK_STROKE = 4.2  # in the tick's own 24-unit grid
T_EM = 0.74  # font size of the "t"
T_BASELINE = 0.76  # baseline of the "t"
GAP = 0.055  # clear space between the tick's ink and the "t"'s ink


def num(v: float) -> str:
    return ("%.3f" % v).rstrip("0").rstrip(".")


def load_t(font_path: str):
    font = TTFont(font_path)
    if "fvar" in font:
        font = instancer.instantiateVariableFont(font, {"wght": WEIGHT})
    glyphs = font.getGlyphSet()
    name = font.getBestCmap()[ord("t")]
    bounds = BoundsPen(glyphs)
    glyphs[name].draw(bounds)
    return glyphs, name, font["head"].unitsPerEm, bounds.bounds


def mark(font_path: str, s: float, ox: float, oy: float, tick_colour: str, t_colour: str) -> str:
    """The two shapes, for a visible square of side s whose top-left corner is at (ox, oy)."""
    glyphs, name, upm, (gx0, gy0, gx1, gy1) = load_t(font_path)
    k = T_EM * s / upm  # font units to canvas units

    # Ink extents, in s units, before centring.
    tick_unit = TICK_BOX / 24
    tick_half = TICK_STROKE * tick_unit / 2
    tick_ink_left = 4 * tick_unit - tick_half
    tick_ink_right = 20 * tick_unit + tick_half
    t_ink_width = (gx1 - gx0) * T_EM / upm

    total = (tick_ink_right - tick_ink_left) + GAP + t_ink_width
    left = (1 - total) / 2  # the pair is centred on the square by its ink, not by its boxes

    tick_x = left - tick_ink_left  # x of the tick's drawing box
    t_ink_x = left + (tick_ink_right - tick_ink_left) + GAP
    t_x = t_ink_x - gx0 * T_EM / upm  # x of the glyph's origin

    # The tick, as a stroked path in its own 24-unit grid.
    tick_scale = TICK_BOX * s / 24
    tick = (
        f'<path d="M20 6 9 17l-5-5" fill="none" stroke="{tick_colour}" stroke-width="{num(TICK_STROKE)}" '
        f'stroke-linecap="round" stroke-linejoin="round" '
        f'transform="translate({num(ox + tick_x * s)} {num(oy + TICK_TOP * s)}) scale({num(tick_scale)})"/>'
    )

    # The "t", as an outline. Font y runs up, SVG y runs down.
    pen = SVGPathPen(glyphs, ntos=num)
    glyphs[name].draw(TransformPen(pen, (k, 0, 0, -k, ox + t_x * s, oy + T_BASELINE * s)))
    t = f'<path d="{pen.getCommands()}" fill="{t_colour}"/>'

    top = T_BASELINE - gy1 * T_EM / upm
    bottom = T_BASELINE - gy0 * T_EM / upm
    print(
        f"  s={s:g}: ink x {left:.3f}..{left + total:.3f}, t ink y {top:.3f}..{bottom:.3f} (fractions of s); "
        f"furthest ink corner from centre {max_corner(left, total, top, bottom):.3f} s"
    )
    return tick + "\n  " + t


def max_corner(left: float, total: float, top: float, bottom: float) -> float:
    dx = max(abs(left - 0.5), abs(left + total - 0.5))
    dy = max(abs(top - 0.5), abs(bottom - 0.5))
    return (dx * dx + dy * dy) ** 0.5


def svg(size: int, body: str, title: str) -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}" '
        f'role="img" aria-label="{title}">\n  {body}\n</svg>\n'
    )


def tick_only(s: float, colour: str) -> str:
    """Below 24 px the tick stands alone (BRAND.md section 5)."""
    box = 0.70 * s
    scale = box / 24
    # The path's ink is centred on x = 12 and y = 11.5 in its grid.
    return (
        f'<path d="M20 6 9 17l-5-5" fill="none" stroke="{colour}" stroke-width="3.2" stroke-linecap="round" '
        f'stroke-linejoin="round" transform="translate({num(s / 2 - 12 * scale)} {num(s / 2 - 11.5 * scale)}) '
        f'scale({num(scale)})"/>'
    )


WEIGHT = 500  # set from the third argument in main()


def main() -> None:
    global WEIGHT
    font_path, out = sys.argv[1], Path(sys.argv[2])
    if len(sys.argv) > 3:
        WEIGHT = int(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    white = f'<rect width="100%" height="100%" fill="{PAPER}"/>'

    files = {
        # The whole square is visible: launcher icons before Android 8, store listings, the website.
        "icon.svg": svg(72, white + "\n  " + mark(font_path, 72, 0, 0, PENCIL, INK), "tradefolio.fi"),
        # Android adaptive layers: a 108-unit canvas of which the central 72 are visible and the central 66 are safe.
        # The mark is drawn 10% larger here (s = 79.2, centred) so that it holds up at 24 to 36 px. Its furthest ink
        # corner is then 31.4 units from the centre, inside the safe zone's radius of 33.
        "adaptive-foreground.svg": svg(108, mark(font_path, 79.2, 14.4, 14.4, PENCIL, INK), "tradefolio.fi"),
        "adaptive-monochrome.svg": svg(108, mark(font_path, 79.2, 14.4, 14.4, "#000000", "#000000"), "tradefolio.fi"),
        "adaptive-background.svg": svg(108, white, ""),
        # Splash: the mark alone on a transparent square. Expo centres it, at "imageWidth" dp, on a 288 dp canvas.
        "splash.svg": svg(72, mark(font_path, 72, 0, 0, PENCIL, INK), "tradefolio.fi"),
        # One colour, for use on ink.
        "mark-on-ink.svg": svg(
            72, f'<rect width="100%" height="100%" fill="{INK}"/>\n  ' + mark(font_path, 72, 0, 0, PAPER, PAPER),
            "tradefolio.fi",
        ),
        # Under 24 px.
        "tick.svg": svg(24, white + "\n  " + tick_only(24, PENCIL), "tradefolio.fi"),
    }
    for name, text in files.items():
        (out / name).write_text(text, encoding="utf-8")
        print("wrote", out / name)


if __name__ == "__main__":
    main()
