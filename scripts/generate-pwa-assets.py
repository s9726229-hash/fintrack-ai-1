#!/usr/bin/env python3
"""
Generate FinTrack PWA icons and iOS apple-touch-startup-image splash screens.
Design: Muted gold (#C8A96A -> #E4CC96) coin ring + ascending wealth curve on deep dark (#090B10).
Supersampled 4x rendering with Pillow for crisp anti-aliased edges.
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SPLASH_DIR = PUBLIC / "splash"

BG_HEX = (9, 11, 16)          # #090B10 (matches manifest background_color & dark canvas)
GOLD_LIGHT = (228, 204, 150)  # #E4CC96
GOLD_MID = (200, 169, 106)    # #C8A96A (--accent)
GOLD_DEEP = (164, 132, 74)    # #A4844A


def lerp_color(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        int(round(c1[0] + (c2[0] - c1[0]) * t)),
        int(round(c1[1] + (c2[1] - c1[1]) * t)),
        int(round(c1[2] + (c2[2] - c1[2]) * t)),
    )


def create_gold_gradient(size: int) -> Image.Image:
    """Create a smooth diagonal muted-gold gradient image (bottom-left deep to top-right bright)."""
    small = 64
    grad = Image.new("RGBA", (small, small))
    px = grad.load()
    denom = max(1, (small - 1) * 2)
    for y in range(small):
        for x in range(small):
            t = (x + (small - 1 - y)) / denom
            if t < 0.5:
                rgb = lerp_color(GOLD_DEEP, GOLD_MID, t * 2.0)
            else:
                rgb = lerp_color(GOLD_MID, GOLD_LIGHT, (t - 0.5) * 2.0)
            px[x, y] = (*rgb, 255)
    return grad.resize((size, size), Image.Resampling.BILINEAR)


def sample_cubic(p0, p1, p2, p3, steps=80):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        mt = 1.0 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        pts.append((x, y))
    return pts


def draw_thick_polyline(draw: ImageDraw.ImageDraw, points: list[tuple[float, float]], width: float, fill: int):
    r = width / 2.0
    for i in range(len(points) - 1):
        x0, y0 = points[i]
        x1, y1 = points[i + 1]
        draw.line([(x0, y0), (x1, y1)], fill=fill, width=int(round(width)))
        draw.ellipse((x0 - r, y0 - r, x0 + r, y0 + r), fill=fill)
    if points:
        x_end, y_end = points[-1]
        draw.ellipse((x_end - r, y_end - r, x_end + r, y_end + r), fill=fill)


def draw_arc_polyline(
    draw: ImageDraw.ImageDraw,
    cx: float,
    cy: float,
    radius: float,
    start_deg: float,
    end_deg: float,
    width: float,
    fill: int,
    steps: int = 180,
):
    pts = []
    for i in range(steps + 1):
        deg = start_deg + (end_deg - start_deg) * (i / steps)
        rad = math.radians(deg)
        pts.append((cx + radius * math.cos(rad), cy + radius * math.sin(rad)))
    draw_thick_polyline(draw, pts, width, fill)


def render_emblem_layer(canvas_size: int, mark_scale: float = 0.68) -> Image.Image:
    """
    Render the FinTrack emblem (coin ring + bold rising wealth curve + apex dot)
    on a transparent RGBA canvas of size (canvas_size x canvas_size) using 4x supersampling.
    Matches the 64x64 SVG viewBox used in FinTrackLogo.tsx.
    """
    ss = 4
    s = canvas_size * ss

    # Map normalized 64x64 SVG coords centered on (32, 32) into the supersampled canvas
    # In 64x64 viewBox, the emblem spans roughly [10..54] (width ~44 of 64 = 0.6875)
    # Scaling so mark_scale controls how much of canvas_size the 44-unit emblem occupies
    unit = (s * mark_scale) / 44.0
    offset = s / 2.0 - 32.0 * unit

    def pt(x: float, y: float) -> tuple[float, float]:
        return (offset + x * unit, offset + y * unit)

    # 1. Subtle ambient gold glow behind the emblem
    glow_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow_layer)
    gx, gy = pt(35.0, 29.0)
    gr = 25.0 * unit
    glow_draw.ellipse((gx - gr, gy - gr, gx + gr, gy + gr), fill=(*GOLD_MID, 38))
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=11.0 * unit))

    # 2. Alpha mask for crisp gold foreground shapes
    mask = Image.new("L", (s, s), 0)
    mdraw = ImageDraw.Draw(mask)

    # Coin ring: centered at (32, 33), radius 19.5, open at top-right (-62 deg to -12 deg)
    # Pillow/math angles: 0 deg = right (+x), 90 deg = down (+y), -90 deg = up (-y)
    # So clockwise from -10 deg around bottom/left/top to 296 deg (-64 deg)
    cx, cy = pt(32.0, 33.0)
    ring_r = 19.2 * unit
    ring_w = 4.4 * unit
    draw_arc_polyline(mdraw, cx, cy, ring_r, start_deg=-8.0, end_deg=294.0, width=ring_w, fill=255)

    # Bold ascending wealth curve breaking through the coin opening (clean negative space inside ring)
    curve_w = 4.8 * unit
    seg1 = sample_cubic(pt(21.0, 40.5), pt(24.0, 37.0), pt(26.5, 32.5), pt(29.5, 32.5), steps=40)
    seg2 = sample_cubic(pt(29.5, 32.5), pt(32.5, 32.5), pt(33.5, 36.0), pt(36.5, 35.5), steps=40)
    seg3 = sample_cubic(pt(36.5, 35.5), pt(40.0, 35.0), pt(44.5, 26.5), pt(49.0, 18.5), steps=45)
    draw_thick_polyline(mdraw, seg1 + seg2[1:] + seg3[1:], curve_w, fill=255)

    # Solid golden coin/apex orb at top-right peak (49.5, 18.0)
    ax, ay = pt(49.5, 18.0)
    ar = 4.1 * unit
    mdraw.ellipse((ax - ar, ay - ar, ax + ar, ay + ar), fill=255)

    # Fill mask with diagonal muted-gold gradient
    gold_grad = create_gold_gradient(s)
    fg = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    fg.paste(gold_grad, (0, 0), mask)

    combined = Image.alpha_composite(glow_layer, fg)
    return combined.resize((canvas_size, canvas_size), Image.Resampling.LANCZOS)


def generate_icon(out_path: Path, size: int, mark_scale: float):
    base = Image.new("RGBA", (size, size), (*BG_HEX, 255))
    emblem = render_emblem_layer(size, mark_scale=mark_scale)
    out = Image.alpha_composite(base, emblem).convert("RGB")
    out.save(out_path, format="PNG", optimize=True)
    print(f"Generated {out_path.relative_to(ROOT)} ({size}x{size}, {out_path.stat().st_size:,} bytes)")


def generate_splash(out_path: Path, width: int, height: int):
    base = Image.new("RGBA", (width, height), (*BG_HEX, 255))
    # Emblem sized proportionally to shorter screen dimension (~28% of width, matching native splash)
    icon_box = int(round(min(width, height) * 0.36))
    emblem = render_emblem_layer(icon_box, mark_scale=0.72)
    x = (width - icon_box) // 2
    y = (height - icon_box) // 2
    base.alpha_composite(emblem, dest=(x, y))
    out = base.convert("RGB")
    out.save(out_path, format="PNG", optimize=True)
    print(f"Generated {out_path.relative_to(ROOT)} ({width}x{height}, {out_path.stat().st_size:,} bytes)")


def main():
    PUBLIC.mkdir(parents=True, exist_ok=True)
    SPLASH_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Standard & maskable PWA icons + Apple Touch Icon
    generate_icon(PUBLIC / "icon-192.png", 192, mark_scale=0.68)
    generate_icon(PUBLIC / "icon-512.png", 512, mark_scale=0.68)
    # Maskable safe zone: inner 80% circle -> keep mark within ~54% so zero clipping on any mask shape
    generate_icon(PUBLIC / "icon-maskable-192.png", 192, mark_scale=0.54)
    generate_icon(PUBLIC / "icon-maskable-512.png", 512, mark_scale=0.54)
    generate_icon(PUBLIC / "apple-touch-icon.png", 180, mark_scale=0.66)

    # 2. Mainstream iOS portrait apple-touch-startup-image sizes
    ios_splashes = [
        (750, 1334),    # iPhone SE (2nd/3rd gen), 8
        (828, 1792),    # iPhone 11, XR
        (1125, 2436),   # iPhone 12/13 mini, X, XS, 11 Pro
        (1170, 2532),   # iPhone 12, 13, 14
        (1179, 2556),   # iPhone 14 Pro, 15, 15 Pro, 16
        (1206, 2622),   # iPhone 16 Pro
        (1284, 2778),   # iPhone 12/13 Pro Max, 14 Plus
        (1290, 2796),   # iPhone 14/15 Pro Max, 15/16 Plus
        (1320, 2868),   # iPhone 16 Pro Max
    ]
    for w, h in ios_splashes:
        generate_splash(SPLASH_DIR / f"apple-splash-{w}x{h}.png", w, h)


if __name__ == "__main__":
    main()
