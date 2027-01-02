#!/usr/bin/env python3
"""
Sync curated public pilgrimage landmarks (syncMain: true) from web/pilgrimage_data.js
into data/extra_lists/pilgrimage_sync.csv so scripts/process_places.py merges them
into the main explore map, 47-prefecture stats, and itinerary planner with 0 duplicates.

Idempotent: ignores previously synced "🎬 聖地：" entries in data/places_master.json.
Deduplication rule: distance <= 120m AND (name_similar OR distance <= 35m).
"""
import csv
import json
import math
import re
import unicodedata
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path

from process_places import classify_place

BASE_DIR = Path(__file__).resolve().parent.parent
PILGRIMAGE_JS = BASE_DIR / "web" / "pilgrimage_data.js"
MASTER_JSON = BASE_DIR / "data" / "places_master.json"
OUT_CSV = BASE_DIR / "data" / "extra_lists" / "pilgrimage_sync.csv"

SYNC_NOTE_PREFIX = "🎬 聖地："

VALID_CATS = {
    "拉麵・麵類",
    "燒肉・肉料理・炸物",
    "壽司・海鮮・和食・餐酒",
    "咖啡・甜點・烘焙",
    "溫泉・住宿飯店",
    "神社・寺廟・城堡・文化",
    "自然風景・公園・展望",
    "購物・古著・選物・商圈",
    "交通・車站・機場・港",
    "其他待分類",
}

CHAR_NORM_MAP = str.maketrans({
    "駅": "站",
    "沢": "澤",
    "浅": "淺",
    "渋": "澀",
    "鉄": "鐵",
    "広": "廣",
    "県": "縣",
    "館": "館",
    "馆": "館",
    "橋": "橋",
    "桥": "橋",
    "島": "島",
    "岛": "島",
    "浜": "濱",
    "濱": "濱",
    "関": "關",
    "関": "關",
    "滝": "瀧",
    "楽": "樂",
    "観": "觀",
    "観": "觀",
    "黒": "黑",
    "恵": "惠",
    "辺": "邊",
    "斉": "齊",
    "斎": "齋",
    "気": "氣",
    "稲": "稻",
    "亀": "龜",
    "鴨": "鴨",
    "鳥": "鳥",
    "豊": "豐",
    "蔵": "藏",
    "桜": "櫻",
    "塚": "塚",
    "戸": "戶",
    "竜": "龍",
    "国": "國",
    "広": "廣",
    "園": "園",
    "場": "場",
    "売": "賣",
    "変": "變",
    "実": "實",
    "伝": "傳",
    "芸": "藝",
    "仏": "佛",
    "発": "發",
    "総": "總",
    "図": "圖",
    "・": "",
    "·": "",
    "・": "",
    "／": "",
    "/": "",
    "＆": "",
    "&": "",
    "　": "",
})

STRIP_TOKENS_RE = re.compile(
    r"[\s\(\)（）「」『』【】\[\]・·\-_:,，。!！?？'\"“”]|(?:車站|駅前|站前|駅|駅舎|出口|東口|西口|南口|北口|本店|本社|公園前|通り|通)"
)


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(a))


def norm_name(s: str) -> str:
    if not s:
        return ""
    s = unicodedata.normalize("NFKC", str(s)).lower()
    s = s.translate(CHAR_NORM_MAP)
    s = STRIP_TOKENS_RE.sub("", s)
    return s


def name_similar(a_names: list[str], b_names: list[str]) -> bool:
    na_list = [norm_name(x) for x in a_names if x]
    nb_list = [norm_name(x) for x in b_names if x]
    for a in na_list:
        if not a:
            continue
        for b in nb_list:
            if not b:
                continue
            if a == b:
                return True
            short, long_ = (a, b) if len(a) <= len(b) else (b, a)
            if len(short) >= 2 and short in long_:
                return True
            if SequenceMatcher(None, a, b).ratio() >= 0.45:
                return True
    return False


def load_pilgrimage_works() -> list[dict]:
    src = PILGRIMAGE_JS.read_text(encoding="utf-8").strip()
    prefix = "window.OPEN_PILGRIMAGE_WORKS ="
    if not src.startswith(prefix):
        raise ValueError(f"Unexpected header in {PILGRIMAGE_JS}")
    body = src[len(prefix):].strip()
    if body.endswith(";"):
        body = body[:-1].strip()
    works = json.loads(body)
    if not isinstance(works, list):
        raise ValueError("OPEN_PILGRIMAGE_WORKS is not a list")
    return works


def sanitize_cell(s: str) -> str:
    return re.sub(r"[\r\n\t]+", " ", str(s or "")).strip()


def resolve_category(pt: dict, title: str, note: str) -> str:
    cat = sanitize_cell(pt.get("cat") or "")
    if cat in VALID_CATS:
        return cat
    return classify_place(title, note)


def main():
    works = load_pilgrimage_works()
    master = json.loads(MASTER_JSON.read_text(encoding="utf-8"))

    # Filter out previously synced pilgrimage rows for 100% idempotency
    existing = [p for p in master if not str(p.get("n") or "").startswith(SYNC_NOTE_PREFIX)]

    total_points = 0
    sync_candidates = 0
    skipped_existing = 0
    skipped_intra_dup = 0
    exported_rows = []
    accepted_pts = []
    by_cat = Counter()
    by_kind = Counter()

    # Process v72 wave-1 works before v73+ additions so existing synced IDs stay 100% invariant
    ordered_works = [
        w for _, w in sorted(
            enumerate(works),
            key=lambda pair: (0 if (int(pair[1].get("id", 0)) < 900106 or int(pair[1].get("id", 0)) >= 900200) else 1, pair[0]),
        )
    ]

    for w in ordered_works:
        w_title = sanitize_cell(w.get("title") or "")
        w_kind = sanitize_cell(w.get("kind") or "anime")
        for pt in w.get("points") or []:
            total_points += 1
            if not pt.get("syncMain"):
                continue
            sync_candidates += 1
            lat = float(pt["lat"])
            lng = float(pt["lng"])
            cn = sanitize_cell(pt.get("cn") or pt.get("name") or "")
            jp = sanitize_cell(pt.get("name") or "")
            scene = sanitize_cell(pt.get("scene") or "")
            cand_names = [cn, jp]

            # Check against existing main-map places (120m + name similarity, or <= 35m exact same spot)
            dup_of_existing = False
            for ex in existing:
                dist = haversine_m(lat, lng, float(ex["la"]), float(ex["ln"]))
                if dist <= 35.0:
                    dup_of_existing = True
                    break
                if dist <= 120.0 and name_similar(cand_names, [ex.get("t", ""), ex.get("ja", "")]):
                    dup_of_existing = True
                    break
            if dup_of_existing:
                skipped_existing += 1
                continue

            # Check against earlier accepted pilgrimage candidates across works
            dup_intra = False
            for prev in accepted_pts:
                dist = haversine_m(lat, lng, prev["lat"], prev["lng"])
                if dist <= 35.0:
                    dup_intra = True
                    break
                if dist <= 120.0 and name_similar(cand_names, prev["names"]):
                    dup_intra = True
                    break
            if dup_intra:
                skipped_intra_dup += 1
                continue

            note = f"{SYNC_NOTE_PREFIX}《{w_title}》— {scene}" if scene else f"{SYNC_NOTE_PREFIX}《{w_title}》"
            cat = resolve_category(pt, cn, note)
            url = f"https://www.google.com/maps/search/?api=1&query={lat:.6f},{lng:.6f}"
            exported_rows.append([cn, url, f"{lat:.6f}", f"{lng:.6f}", cat, note])
            accepted_pts.append({"lat": lat, "lng": lng, "names": cand_names})
            by_cat[cat] += 1
            by_kind[w_kind] += 1

    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_CSV, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["地點名稱", "Google Maps 連結", "緯度", "經度", "自訂分類", "筆記"])
        writer.writerows(exported_rows)

    report = {
        "works": len(works),
        "baseline_existing": len(existing),
        "total_points": total_points,
        "sync_candidates": sync_candidates,
        "skipped_existing": skipped_existing,
        "skipped_intra_dup": skipped_intra_dup,
        "exported": len(exported_rows),
        "by_kind": dict(by_kind),
        "by_category": dict(by_cat),
        "output": str(OUT_CSV),
    }
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
