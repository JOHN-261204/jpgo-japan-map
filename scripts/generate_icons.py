import math
import struct
import zlib
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent.parent / "web"


def blend(dst: tuple[float, float, float, float], src: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    sr, sg, sb, sa = src
    dr, dg, db, da = dst
    out_a = sa + da * (1.0 - sa)
    if out_a <= 1e-6:
        return (0.0, 0.0, 0.0, 0.0)
    r = (sr * sa + dr * da * (1.0 - sa)) / out_a
    g = (sg * sa + dg * da * (1.0 - sa)) / out_a
    b = (sb * sa + db * da * (1.0 - sa)) / out_a
    return (r, g, b, out_a)


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def sd_pin(nx: float, ny: float) -> float:
    """Signed distance to a map pin in normalized 512x512 coordinates centered at (256, 256)."""
    # Upper head circle centered at (256, 224), radius 126
    cx, cy = 256.0, 224.0
    dx = nx - cx
    dy = ny - cy
    d_circle = math.hypot(dx, dy) - 126.0
    if ny <= cy + 44.0:
        return d_circle
    # Lower tapered teardrop cone down to tip at (256, 420)
    tip_y = 420.0
    t = (ny - (cy + 44.0)) / (tip_y - (cy + 44.0))
    t = max(0.0, min(1.0, t))
    half_w = 118.0 * (1.0 - t) ** 0.92 + 6.0 * (1.0 - t)
    d_cone = abs(dx) - half_w
    if ny > tip_y:
        d_cone = math.hypot(dx, ny - tip_y) - 6.0
    return min(d_circle, d_cone)


def sample_pixel(u: float, v: float) -> tuple[float, float, float, float]:
    # u, v in [0, 512]
    px, py = u - 256.0, v - 256.0
    d_box = sd_rounded_box(px, py, 256.0, 256.0, 112.0)
    if d_box > 1.5:
        return (0.0, 0.0, 0.0, 0.0)

    # Background navy gradient (#0f172a -> #1e3a5f)
    t_bg = max(0.0, min(1.0, (u + v) / 1024.0))
    bg_r = 15.0 + (30.0 - 15.0) * t_bg
    bg_g = 23.0 + (58.0 - 23.0) * t_bg
    bg_b = 42.0 + (95.0 - 42.0) * t_bg
    box_alpha = max(0.0, min(1.0, 0.5 - d_box))
    col = (bg_r, bg_g, bg_b, box_alpha)

    # Subtle cyan radar rings (#38bdf8)
    dist_center = math.hypot(px, py)
    ring1 = 1.0 - max(0.0, min(1.0, abs(dist_center - 180.0) - 4.0))
    if ring1 > 0.0:
        col = blend(col, (56.0, 189.0, 248.0, 0.22 * ring1 * box_alpha))
    ring2 = 1.0 - max(0.0, min(1.0, abs(dist_center - 130.0) - 2.5))
    if ring2 > 0.0:
        col = blend(col, (56.0, 189.0, 248.0, 0.14 * ring2 * box_alpha))

    # Map pin (#fb7185 -> #e11d48)
    d_p = sd_pin(u, v)
    pin_alpha = max(0.0, min(1.0, 0.5 - d_p))
    if pin_alpha > 0.0:
        tp = max(0.0, min(1.0, (v - 98.0) / 322.0))
        pr = 251.0 + (225.0 - 251.0) * tp
        pg = 113.0 + (29.0 - 113.0) * tp
        pb = 133.0 + (72.0 - 133.0) * tp
        col = blend(col, (pr, pg, pb, pin_alpha))

    # White inner ring
    d_inner = math.hypot(u - 256.0, v - 224.0) - 56.0
    in_alpha = max(0.0, min(1.0, 0.5 - d_inner))
    if in_alpha > 0.0:
        col = blend(col, (255.0, 255.0, 255.0, in_alpha))

    # Red center dot (#e11d48)
    d_dot = math.hypot(u - 256.0, v - 224.0) - 28.0
    dot_alpha = max(0.0, min(1.0, 0.5 - d_dot))
    if dot_alpha > 0.0:
        col = blend(col, (225.0, 29.0, 72.0, dot_alpha))

    return col


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)


def render_png(size: int, out_path: Path) -> None:
    scale = 512.0 / size
    rows = bytearray()
    offsets = (0.25, 0.75)

    for y in range(size):
        rows.append(0)  # filter type 0
        for x in range(size):
            ar = ag = ab = aa = 0.0
            for oy in offsets:
                for ox in offsets:
                    r, g, b, a = sample_pixel((x + ox) * scale, (y + oy) * scale)
                    ar += r * a
                    ag += g * a
                    ab += b * a
                    aa += a
            aa *= 0.25
            if aa > 1e-6:
                rr = int(max(0, min(255, round(ar * 0.25 / aa))))
                gg = int(max(0, min(255, round(ag * 0.25 / aa))))
                bb = int(max(0, min(255, round(ab * 0.25 / aa))))
                ia = int(max(0, min(255, round(aa * 255.0))))
            else:
                rr = gg = bb = ia = 0
            rows.extend((rr, gg, bb, ia))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(rows), level=9)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", idat)
        + png_chunk(b"IEND", b"")
    )
    out_path.write_bytes(png_bytes)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for sz in (192, 512):
        dst = OUT_DIR / f"icon-{sz}.png"
        render_png(sz, dst)
        print(f"Generated {dst} ({dst.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
