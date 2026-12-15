"""Draws the Trade Folio launcher icon (T-PD-31): a white rising zig-zag arrow on the brand green.

The arrow is our own drawing: four points and a two-arm head, in a 100-unit box. Nothing is traced from another icon
or taken from a font. This script writes the SVG masters and rasterises the same geometry to PNG itself (distance to
each stroke, anti-aliased), so it needs only Python: no image library and no browser.

Usage, from the repository root:

    python3 -I docs/design/brand-assets/make/build_icon.py

It writes the SVG masters to docs/design/brand-assets/source, 1024 px PNGs to docs/design/brand-assets, and the PNGs
at the sizes mobile/app.json already uses to mobile/assets/images. T-PD-34: the splash image is made here too.
"""

import struct
import zlib
from pathlib import Path

GREEN = (0x0E, 0x5C, 0x48)  # color.brand, mobile/src/theme/tokens.ts
WHITE = (0xFF, 0xFF, 0xFF)
BLACK = (0x00, 0x00, 0x00)

# The arrow, in a 100-unit box, y down. Up and to the right; the head is at the top right.
ZIG = [(18.0, 68.0), (40.0, 46.0), (53.0, 59.0), (81.0, 31.0)]
HEAD = [((61.0, 31.0), (81.0, 31.0)), ((81.0, 31.0), (81.0, 51.0))]
STROKE = 10.0
SEGMENTS = [(ZIG[i], ZIG[i + 1]) for i in range(len(ZIG) - 1)] + HEAD
# Its ink box, round ends included.
XS = [p[0] for s in SEGMENTS for p in s]
YS = [p[1] for s in SEGMENTS for p in s]
INK = (min(XS) - STROKE / 2, min(YS) - STROKE / 2, max(XS) + STROKE / 2, max(YS) + STROKE / 2)
INK_W, INK_H = INK[2] - INK[0], INK[3] - INK[1]
INK_CX, INK_CY = (INK[0] + INK[2]) / 2, (INK[1] + INK[3]) / 2


def placed(canvas: float, ink_share: float):
    """Scale and offset that centre the arrow's ink on a square canvas, its ink `ink_share` of the canvas wide."""
    k = canvas * ink_share / INK_W
    return k, canvas / 2 - INK_CX * k, canvas / 2 - INK_CY * k


def num(v: float) -> str:
    return f"{v:.3f}".rstrip("0").rstrip(".")


def hexa(c) -> str:
    return "#%02X%02X%02X" % c


def svg(canvas: int, ink_share, ink, background) -> str:
    parts = []
    if background:
        parts.append(f'<rect width="100%" height="100%" fill="{hexa(background)}"/>')
    if ink:
        k, tx, ty = placed(canvas, ink_share)
        zig = "M" + " L".join(f"{num(x)} {num(y)}" for x, y in ZIG)
        head = "".join(f"M{num(a[0])} {num(a[1])} L{num(b[0])} {num(b[1])}" for a, b in HEAD)
        parts.append(
            f'<g fill="none" stroke="{hexa(ink)}" stroke-width="{num(STROKE)}" stroke-linecap="round" '
            f'stroke-linejoin="round" transform="translate({num(tx)} {num(ty)}) scale({num(k)})">'
            f'<path d="{zig}"/><path d="{head}"/></g>'
        )
    body = "\n  ".join(parts)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {canvas} {canvas}" role="img" aria-label="Trade Folio">\n'
        f"  {body}\n</svg>\n"
    )


def seg_dist(px, py, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = 0.0 if t < 0 else 1.0 if t > 1 else t
    qx, qy = ax + t * dx - px, ay + t * dy - py
    return (qx * qx + qy * qy) ** 0.5


def png(path: Path, size: int, ink_share, ink, background) -> None:
    """RGBA, 8 bits. Coverage of a pixel is how far its centre is inside the stroke, over one pixel."""
    bg = bytes((*background, 255)) if background else bytes(4)
    rows = []
    if ink:
        k, tx, ty = placed(size, ink_share)
        segs = [((a[0] * k + tx, a[1] * k + ty), (b[0] * k + tx, b[1] * k + ty)) for a, b in SEGMENTS]
        half = STROKE * k / 2
        x0, y0 = int(INK[0] * k + tx) - 2, int(INK[1] * k + ty) - 2
        x1, y1 = int(INK[2] * k + tx) + 3, int(INK[3] * k + ty) + 3
    blank = b"\x00" + bg * size
    for y in range(size):
        if not ink or y < y0 or y > y1:
            rows.append(blank)
            continue
        row = bytearray(blank)
        cy = y + 0.5
        for x in range(max(0, x0), min(size, x1)):
            cx = x + 0.5
            d = min(seg_dist(cx, cy, a, b) for a, b in segs)
            cover = half - d + 0.5
            if cover <= 0:
                continue
            cover = 1.0 if cover > 1 else cover
            o = 1 + x * 4
            if background:
                for i in range(3):
                    row[o + i] = round(background[i] + (ink[i] - background[i]) * cover)
            else:
                row[o], row[o + 1], row[o + 2], row[o + 3] = ink[0], ink[1], ink[2], round(255 * cover)
        rows.append(bytes(row))

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    data = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(b"".join(rows), 9))
        + chunk(b"IEND", b"")
    )
    path.write_bytes(data)
    print("wrote", path, f"{size} px")


# name: (ink share of the canvas, ink colour, background). An adaptive layer is 108 units of which the launcher shows
# the central 72 and keeps a circle 66 across. Ink 0.44 of the canvas wide puts its furthest corner 28.4 units from
# the centre, inside the 33 the circle allows.
LAYERS = {
    "icon": (0.52, WHITE, GREEN),
    "android-icon-foreground": (0.44, WHITE, None),
    "android-icon-monochrome": (0.44, BLACK, None),
    "android-icon-background": (None, None, GREEN),
    "favicon": (0.6, WHITE, GREEN),
    # T-PD-34: the splash image is the same arrow alone, white on a transparent square; the splash background in
    # app.json is the same green. The ink is 0.8 of the image, so at an image width of 120 dp the arrow is 96 dp wide
    # and its furthest corner is 57 dp from the centre, inside the 96 dp circle Android 12 and later keep.
    "splash-icon": (0.8, WHITE, None),
}
SVG_NAMES = {
    "icon": ("icon.svg", 72),
    "android-icon-foreground": ("adaptive-foreground.svg", 108),
    "android-icon-monochrome": ("adaptive-monochrome.svg", 108),
    "android-icon-background": ("adaptive-background.svg", 108),
    "splash-icon": ("splash.svg", 72),
}
# The sizes mobile/assets/images already has.
APP_SIZES = {
    "icon": 1024,
    "android-icon-foreground": 512,
    "android-icon-background": 512,
    "android-icon-monochrome": 432,
    "favicon": 48,
    "splash-icon": 1024,
}


def main() -> None:
    root = Path(__file__).resolve().parents[4]
    brand = root / "docs" / "design" / "brand-assets"
    app = root / "mobile" / "assets" / "images"
    far = ((INK_W / 2) ** 2 + (INK_H / 2) ** 2) ** 0.5 * (108 * 0.44 / INK_W)
    print(f"ink box {num(INK_W)} x {num(INK_H)} units; adaptive layer: furthest ink corner {num(far)} of 33 allowed")
    for name, (share, ink, background) in LAYERS.items():
        if name in SVG_NAMES:
            file, canvas = SVG_NAMES[name]
            (brand / "source" / file).write_text(svg(canvas, share, ink, background), encoding="utf-8")
            print("wrote", brand / "source" / file)
        png(brand / f"{name}.png", 48 if name == "favicon" else 1024, share, ink, background)
        png(app / f"{name}.png", APP_SIZES[name], share, ink, background)


if __name__ == "__main__":
    main()
