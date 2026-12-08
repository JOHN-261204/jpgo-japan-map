import json
import math
import struct
import zlib
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
GEOJSON_PATH = ROOT_DIR / "data" / "japan_prefectures.geojson"
OUT_DIR = ROOT_DIR / "web"

COS_REF = math.cos(math.radians(37.5))


def poly_area_deg2(ring: list[list[float]]) -> float:
    area = 0.0
    n = len(ring)
    for i in range(n - 1):
        x1, y1 = ring[i][0], ring[i][1]
        x2, y2 = ring[i + 1][0], ring[i + 1][1]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


def point_seg_dist(px: float, py: float, ax: float, ay: float, bx: float, by: float) -> float:
    dx, dy = bx - ax, by - ay
    denom = dx * dx + dy * dy
    if denom <= 1e-12:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / denom))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def douglas_peucker(pts: list[tuple[float, float]], eps: float) -> list[tuple[float, float]]:
    if len(pts) <= 3:
        return pts
    ax, ay = pts[0]
    bx, by = pts[-1]
    max_d = -1.0
    idx = 0
    for i in range(1, len(pts) - 1):
        d = point_seg_dist(pts[i][0], pts[i][1], ax, ay, bx, by)
        if d > max_d:
            max_d = d
            idx = i
    if max_d > eps:
        left = douglas_peucker(pts[: idx + 1], eps)
        right = douglas_peucker(pts[idx:], eps)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def simplify_ring(ring: list[list[float]], eps: float) -> list[tuple[float, float]]:
    pts = [(float(p[0]), float(p[1])) for p in ring]
    if len(pts) > 2 and pts[0] == pts[-1]:
        pts = pts[:-1]
    if len(pts) < 3:
        return []
    # Find farthest pair to split closed ring cleanly
    mid = len(pts) // 2
    part1 = douglas_peucker(pts[: mid + 1], eps)
    part2 = douglas_peucker(pts[mid:] + [pts[0]], eps)
    out = part1[:-1] + part2[:-1]
    return out if len(out) >= 3 else pts[:3]


def load_projected_polygons() -> tuple[list[list[tuple[float, float]]], list[list[tuple[float, float]]]]:
    data = json.loads(GEOJSON_PATH.read_text(encoding="utf-8"))
    main_raw: list[list[tuple[float, float]]] = []
    okinawa_raw: list[list[tuple[float, float]]] = []

    for feat in data.get("features", []):
        geom = feat.get("geometry") or {}
        gtype = geom.get("type")
        coords = geom.get("coordinates") or []
        polys = coords if gtype == "MultiPolygon" else ([coords] if gtype == "Polygon" else [])
        for poly in polys:
            if not poly:
                continue
            outer = poly[0]
            if len(outer) < 4:
                continue
            area = poly_area_deg2(outer)
            lons = [p[0] for p in outer]
            lats = [p[1] for p in outer]
            avg_lon = sum(lons) / len(lons)
            avg_lat = sum(lats) / len(lats)

            # Main archipelago (Kyushu, Shikoku, Honshu, Hokkaido & major nearby islands)
            if 129.0 <= avg_lon <= 146.2 and 30.8 <= avg_lat <= 45.8 and area >= 0.015:
                simp = simplify_ring(outer, 0.038)
                if len(simp) >= 3:
                    main_raw.append(simp)
            # Okinawa main island for bottom-right inset
            elif 127.4 <= avg_lon <= 128.6 and 25.8 <= avg_lat <= 27.1 and area >= 0.008:
                simp = simplify_ring(outer, 0.014)
                if len(simp) >= 3:
                    okinawa_raw.append(simp)

    # Project using equirectangular scaling around 37.5N
    def project_group(
        groups: list[list[tuple[float, float]]],
        x0: float,
        y0: float,
        x1: float,
        y1: float,
    ) -> list[list[tuple[float, float]]]:
        if not groups:
            return []
        raw_xy = [[(lon * COS_REF, -lat) for lon, lat in poly] for poly in groups]
        all_x = [x for poly in raw_xy for x, _ in poly]
        all_y = [y for poly in raw_xy for _, y in poly]
        min_x, max_x = min(all_x), max(all_x)
        min_y, max_y = min(all_y), max(all_y)
        span_x = max(1e-6, max_x - min_x)
        span_y = max(1e-6, max_y - min_y)
        box_w = x1 - x0
        box_h = y1 - y0
        scale = min(box_w / span_x, box_h / span_y)
        off_x = x0 + (box_w - span_x * scale) * 0.5
        off_y = y0 + (box_h - span_y * scale) * 0.5
        return [
            [(off_x + (x - min_x) * scale, off_y + (y - min_y) * scale) for x, y in poly]
            for poly in raw_xy
        ]

    main_proj = project_group(main_raw, 62.0, 50.0, 448.0, 456.0)
    oki_proj = project_group(okinawa_raw, 366.0, 368.0, 444.0, 444.0)
    return main_proj, oki_proj


def write_svg(main_polys: list[list[tuple[float, float]]], oki_polys: list[list[tuple[float, float]]]) -> None:
    def poly_to_d(pts: list[tuple[float, float]]) -> str:
        segs = [f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"]
        segs.extend(f"L{x:.1f},{y:.1f}" for x, y in pts[1:])
        segs.append("Z")
        return "".join(segs)

    main_d = " ".join(poly_to_d(p) for p in main_polys)
    oki_d = " ".join(poly_to_d(p) for p in oki_polys)

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b2545"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
    <linearGradient id="land" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#86efac"/>
      <stop offset="100%" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="192" fill="none" stroke="#bae6fd" stroke-opacity="0.16" stroke-width="6"/>
  <circle cx="152" cy="148" r="56" fill="#f43f5e" fill-opacity="0.88"/>
  <path d="{main_d}" fill="url(#land)" stroke="#ecfeff" stroke-width="4.5" stroke-linejoin="round"/>
  <rect x="348" y="352" width="112" height="110" rx="16" fill="#0b2545" fill-opacity="0.45" stroke="#bae6fd" stroke-opacity="0.45" stroke-width="3"/>
  <path d="{oki_d}" fill="url(#land)" stroke="#ecfeff" stroke-width="3.5" stroke-linejoin="round"/>
</svg>
"""
    svg_path = OUT_DIR / "icon.svg"
    svg_path.write_text(svg, encoding="utf-8")
    print(f"Generated {svg_path} ({svg_path.stat().st_size} bytes)")


def point_in_poly(x: float, y: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) if (yj != yi) else 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def min_edge_dist(x: float, y: float, poly: list[tuple[float, float]]) -> float:
    best = 1e9
    n = len(poly)
    for i in range(n):
        ax, ay = poly[i]
        bx, by = poly[(i + 1) % n]
        d = point_seg_dist(x, y, ax, ay, bx, by)
        if d < best:
            best = d
    return best


def blend(dst: tuple[float, float, float, float], src: tuple[float, float, float, float]) -> tuple[float, float, float, float]:
    sr, sg, sb, sa = src
    if sa <= 0.0:
        return dst
    dr, dg, db, da = dst
    out_a = sa + da * (1.0 - sa)
    if out_a <= 1e-6:
        return (0.0, 0.0, 0.0, 0.0)
    inv = 1.0 - sa
    return (
        (sr * sa + dr * da * inv) / out_a,
        (sg * sa + dg * da * inv) / out_a,
        (sb * sa + db * da * inv) / out_a,
        out_a,
    )


def sd_rounded_box(px: float, py: float, bx: float, by: float, r: float) -> float:
    qx = abs(px) - bx + r
    qy = abs(py) - by + r
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)


def render_png(
    size: int,
    out_path: Path,
    main_polys: list[list[tuple[float, float]]],
    oki_polys: list[list[tuple[float, float]]],
) -> None:
    # Precompute bounding boxes in 512x512 coordinates for fast culling
    all_shapes = [
        (p, 4.5, (min(pt[0] for pt in p) - 6.0, min(pt[1] for pt in p) - 6.0, max(pt[0] for pt in p) + 6.0, max(pt[1] for pt in p) + 6.0))
        for p in main_polys
    ] + [
        (p, 3.5, (min(pt[0] for pt in p) - 5.0, min(pt[1] for pt in p) - 5.0, max(pt[0] for pt in p) + 5.0, max(pt[1] for pt in p) + 5.0))
        for p in oki_polys
    ]

    scale = 512.0 / size
    rows = bytearray()

    for y in range(size):
        rows.append(0)
        v = (y + 0.5) * scale
        for x in range(size):
            u = (x + 0.5) * scale
            px, py = u - 256.0, v - 256.0
            d_box = sd_rounded_box(px, py, 256.0, 256.0, 112.0)
            if d_box > 1.5:
                rows.extend((0, 0, 0, 0))
                continue

            t_bg = max(0.0, min(1.0, (u + v) / 1024.0))
            box_alpha = max(0.0, min(1.0, 0.5 - d_box))
            col = (
                11.0 + (2.0 - 11.0) * t_bg,
                37.0 + (132.0 - 37.0) * t_bg,
                69.0 + (199.0 - 69.0) * t_bg,
                box_alpha,
            )

            # Subtle outer radar ring
            d_ring = abs(math.hypot(px, py) - 192.0) - 3.0
            ring_a = max(0.0, min(1.0, 0.5 - d_ring))
            if ring_a > 0.0:
                col = blend(col, (186.0, 230.0, 253.0, 0.16 * ring_a * box_alpha))

            # Coral rising sun disc
            d_sun = math.hypot(u - 152.0, v - 148.0) - 56.0
            sun_a = max(0.0, min(1.0, 0.5 - d_sun))
            if sun_a > 0.0:
                col = blend(col, (244.0, 63.0, 94.0, 0.88 * sun_a * box_alpha))

            # Okinawa inset box background & frame (center at 404, 407, half 56x55)
            d_ins = sd_rounded_box(u - 404.0, v - 407.0, 56.0, 55.0, 16.0)
            if d_ins <= 1.5:
                ins_a = max(0.0, min(1.0, 0.5 - d_ins))
                col = blend(col, (11.0, 37.0, 69.0, 0.45 * ins_a * box_alpha))
            d_ins_border = abs(d_ins) - 1.5
            if d_ins_border <= 1.0:
                brd_a = max(0.0, min(1.0, 0.5 - d_ins_border))
                col = blend(col, (186.0, 230.0, 253.0, 0.45 * brd_a * box_alpha))

            # Japan polygons (stroke + fill)
            for poly, stroke_w, (bx0, by0, bx1, by1) in all_shapes:
                if u < bx0 or u > bx1 or v < by0 or v > by1:
                    continue
                inside = point_in_poly(u, v, poly)
                ed = min_edge_dist(u, v, poly)
                sd = -ed if inside else ed
                half_sw = stroke_w * 0.5
                outer_a = max(0.0, min(1.0, 0.5 - (sd - half_sw)))
                if outer_a <= 0.0:
                    continue
                fill_a = max(0.0, min(1.0, 0.5 - sd))
                # Land gradient (#86efac -> #10b981)
                land_r = 134.0 + (16.0 - 134.0) * t_bg
                land_g = 239.0 + (185.0 - 239.0) * t_bg
                land_b = 172.0 + (129.0 - 172.0) * t_bg
                # Blend stroke (#ecfeff) then interior fill
                stroke_only = max(0.0, outer_a - fill_a)
                if stroke_only > 0.0:
                    col = blend(col, (236.0, 254.0, 255.0, stroke_only * box_alpha))
                if fill_a > 0.0:
                    col = blend(col, (land_r, land_g, land_b, fill_a * box_alpha))

            a_out = col[3]
            if a_out > 1e-6:
                rows.extend((
                    int(max(0, min(255, round(col[0])))),
                    int(max(0, min(255, round(col[1])))),
                    int(max(0, min(255, round(col[2])))),
                    int(max(0, min(255, round(a_out * 255.0)))),
                ))
            else:
                rows.extend((0, 0, 0, 0))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(rows), level=9)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", idat)
        + png_chunk(b"IEND", b"")
    )
    out_path.write_bytes(png_bytes)
    print(f"Generated {out_path} ({out_path.stat().st_size} bytes)")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    main_polys, oki_polys = load_projected_polygons()
    print(f"Projected polygons: {len(main_polys)} main islands, {len(oki_polys)} Okinawa islands")
    write_svg(main_polys, oki_polys)
    render_png(192, OUT_DIR / "icon-192.png", main_polys, oki_polys)
    render_png(512, OUT_DIR / "icon-512.png", main_polys, oki_polys)


if __name__ == "__main__":
    main()
