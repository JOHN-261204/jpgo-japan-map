import json
import math
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MASTER_JSON = BASE_DIR / "data" / "places_master.json"
PLACES_JS = BASE_DIR / "web" / "places_data.js"
OUT_JSON = BASE_DIR / "data" / "osm_enrichment.json"

UA = "JPGOJapanMap/1.0 (https://github.com/JOHN-261204/jpgo-japan-map; personal-open-source-map)"

OVERPASS_ENDPOINTS = [
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

NOISE_AMENITIES = {
    "vending_machine", "bench", "waste_basket", "toilets", "bicycle_parking",
    "atm", "post_box", "telephone", "drinking_water", "recycling",
    "parking", "parking_entrance", "Parking", "motorcycle_parking",
    "clock", "smoking_area", "shelter", "public_bookcase", "Charging_station",
    "charging_station", "taxi", "luggage_locker", "locker", "photo_booth",
}

CUISINE_ZH = {
    "ramen": "拉麵",
    "noodle": "麵類",
    "noodles": "麵類",
    "soba": "蕎麥麵",
    "udon": "烏龍麵",
    "sushi": "壽司",
    "seafood": "海鮮",
    "fish": "鮮魚料理",
    "yakiniku": "燒肉",
    "steak_house": "牛排",
    "steak": "牛排",
    "yakitori": "串燒・燒鳥",
    "tonkatsu": "炸豬排",
    "tempura": "天婦羅",
    "unagi": "鰻魚",
    "curry": "咖哩",
    "izakaya": "居酒屋",
    "japanese": "日本料理",
    "regional": "鄉土料理",
    "okonomiyaki": "大阪燒",
    "takoyaki": "章魚燒",
    "gyoza": "餃子",
    "shabu-shabu": "涮涮鍋",
    "sukiyaki": "壽喜燒",
    "hotpot": "鍋物",
    "coffee_shop": "咖啡",
    "coffee": "咖啡",
    "cafe": "咖啡輕食",
    "tea": "茶飲",
    "cake": "蛋糕甜點",
    "dessert": "甜點",
    "ice_cream": "冰淇淋",
    "crepe": "可麗餅",
    "pancake": "鬆餅",
    "bakery": "烘焙麵包",
    "bread": "麵包",
    "sandwich": "三明治",
    "burger": "漢堡",
    "pizza": "披薩",
    "italian": "義式料理",
    "french": "法式料理",
    "chinese": "中華料理",
    "korean": "韓式料理",
    "thai": "泰式料理",
    "indian": "印度料理",
    "western": "洋食",
    "teppanyaki": "鐵板燒",
    "kebab": "烤肉捲",
    "barbecue": "燒烤",
    "bento": "便當",
}


def kata_to_hira(s: str) -> str:
    out = []
    for ch in s:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:
            out.append(chr(code - 0x60))
        else:
            out.append(ch)
    return "".join(out)


def norm_name(s: str) -> str:
    if not s:
        return ""
    s = unicodedata.normalize("NFKC", s).lower()
    s = kata_to_hira(s)
    s = re.sub(r"(本店|支店|総本店|總本店|駅前店|站前店|店|store|shop|branch)$", "", s.strip())
    s = re.sub(r"[\s\-_・·'\"’`()（）【】\[\]「」『』/／,，.。!！?？&＆+＋]", "", s)
    return s


def name_similarity(a: str, b: str) -> float:
    na, nb = norm_name(a), norm_name(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    if len(na) >= 2 and len(nb) >= 2 and (na in nb or nb in na):
        return 0.88
    if len(na) < 2 or len(nb) < 2:
        return 0.0
    ba = {na[i : i + 2] for i in range(len(na) - 1)}
    bb = {nb[i : i + 2] for i in range(len(nb) - 1)}
    if not ba or not bb:
        return 0.0
    return 2.0 * len(ba & bb) / (len(ba) + len(bb))


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def osm_tags_to_category(tags: dict) -> str | None:
    amenity = (tags.get("amenity") or "").lower()
    shop = (tags.get("shop") or "").lower()
    tourism = (tags.get("tourism") or "").lower()
    leisure = (tags.get("leisure") or "").lower()
    historic = (tags.get("historic") or "").lower()
    railway = (tags.get("railway") or "").lower()
    aeroway = (tags.get("aeroway") or "").lower()
    craft = (tags.get("craft") or "").lower()
    cuisine = (tags.get("cuisine") or "").lower()

    # Check specific cuisines first
    if any(k in cuisine for k in ("ramen", "soba", "udon", "noodle", "tsukemen")):
        return "拉麵・麵類"
    if any(k in cuisine for k in ("coffee", "tea", "cake", "dessert", "ice_cream", "crepe", "pancake", "bakery", "donut", "waffle")):
        return "咖啡・甜點・烘焙"
    if any(k in cuisine for k in ("yakiniku", "steak", "tonkatsu", "yakitori", "burger", "sukiyaki", "shabu", "barbecue", "bbq", "teppanyaki", "meat", "chicken", "pork", "beef")):
        return "燒肉・肉料理・炸物"

    # Amenity
    if amenity in ("cafe", "ice_cream"):
        return "咖啡・甜點・烘焙"
    if amenity in ("restaurant", "fast_food", "bar", "pub", "biergarten", "food_court", "izakaya"):
        return "壽司・海鮮・和食・餐酒"
    if amenity in ("place_of_worship", "monastery", "arts_centre", "theatre", "cinema", "library", "Planetarium", "planetarium"):
        return "神社・寺廟・城堡・文化"
    if amenity in ("public_bath", "onsen", "sauna"):
        return "溫泉・住宿飯店"
    if amenity in ("ferry_terminal", "bus_station"):
        return "交通・車站・機場・港"
    if amenity == "marketplace":
        return "購物・古著・選物・商圈"

    # Shop
    if shop in ("bakery", "pastry", "confectionery", "chocolate", "tea", "coffee", "cheese", "ice_cream", "cake"):
        return "咖啡・甜點・烘焙"
    if shop in ("butcher",):
        return "燒肉・肉料理・炸物"
    if shop in ("seafood", "alcohol", "wine", "beverages", "deli", "greengrocer", "farm"):
        return "壽司・海鮮・和食・餐酒"
    if shop and shop not in ("vacant",):
        return "購物・古著・選物・商圈"
    if craft:
        return "購物・古著・選物・商圈"

    # Tourism / Historic / Leisure
    if tourism in ("hotel", "ryokan", "guest_house", "hostel", "motel", "chalet", "apartment", "camp_site", "caravan_site", "alpine_hut"):
        return "溫泉・住宿飯店"
    if tourism in ("museum", "gallery", "artwork", "aquarium", "zoo"):
        return "神社・寺廟・城堡・文化"
    if historic:
        return "神社・寺廟・城堡・文化"
    if tourism in ("viewpoint", "attraction", "theme_park", "picnic_site"):
        return "自然風景・公園・展望"
    if leisure in ("park", "garden", "nature_reserve", "beach_resort", "marina", "resort", "hot_spring"):
        return "溫泉・住宿飯店" if leisure == "hot_spring" else "自然風景・公園・展望"

    # Transport
    if railway in ("station", "halt", "tram_stop", "subway_entrance") or aeroway in ("aerodrome", "terminal"):
        return "交通・車站・機場・港"

    return None


def translate_cuisine(raw: str) -> str:
    if not raw:
        return ""
    parts = re.split(r"[;,/]", raw.lower())
    out = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        zh = CUISINE_ZH.get(p)
        if zh and zh not in out:
            out.append(zh)
    return "・".join(out[:3])


def clean_url(u: str) -> str:
    u = (u or "").strip()
    if u.startswith("http://") or u.startswith("https://"):
        return u
    return ""


def build_spatial_boxes(places: list[dict], max_dlat: float = 0.008, max_dlng: float = 0.010) -> list[tuple[float, float, float, float, list[dict]]]:
    rem = sorted(places, key=lambda p: (p["la"], p["ln"]))
    used = [False] * len(rem)
    boxes = []
    for i, p in enumerate(rem):
        if used[i]:
            continue
        used[i] = True
        s = n = p["la"]
        w = e = p["ln"]
        members = [p]
        for j in range(i + 1, len(rem)):
            if used[j]:
                continue
            q = rem[j]
            if q["la"] - s > max_dlat:
                break
            ns, nn = min(s, q["la"]), max(n, q["la"])
            nw_, ne = min(w, q["ln"]), max(e, q["ln"])
            if (nn - ns) <= max_dlat and (ne - nw_) <= max_dlng:
                s, n, w, e = ns, nn, nw_, ne
                used[j] = True
                members.append(q)
        boxes.append((round(s - 0.0005, 5), round(w - 0.0006, 5), round(n + 0.0005, 5), round(e + 0.0006, 5), members))
    return boxes


def fetch_overpass_boxes(box_batch: list[tuple], ep_idx: int, access_only: bool = False) -> list[dict] | None:
    if access_only:
        clauses = []
        for b in box_batch:
            bb = f"({b[0]},{b[1]},{b[2]},{b[3]})"
            clauses.append(
                f'nw{bb}["wheelchair"];nw{bb}["diet:vegetarian"];nw{bb}["diet:vegan"];'
                f'nw{bb}["diet:halal"];nw{bb}["changing_table"];nw{bb}["diaper"];'
            )
    else:
        clauses = [f"nw({b[0]},{b[1]},{b[2]},{b[3]})[name];" for b in box_batch]
    query = f'[out:json][timeout:35];({"".join(clauses)});out tags center;'
    body = urllib.parse.urlencode({"data": query}).encode("utf-8")

    for attempt in range(4):
        ep = OVERPASS_ENDPOINTS[(ep_idx + attempt) % len(OVERPASS_ENDPOINTS)]
        try:
            req = urllib.request.Request(ep, data=body, headers={"User-Agent": UA}, method="POST")
            with urllib.request.urlopen(req, timeout=45) as r:
                raw = r.read().decode("utf-8", errors="replace").strip()
                if not raw.startswith("{"):
                    raise ValueError(f"Non-JSON ({raw[:60]})")
                data = json.loads(raw)
                return data.get("elements") or []
        except Exception as e:
            wait = 2.0 * (attempt + 1)
            print(f"  [Overpass retry {attempt+1}] {ep} -> {e} (sleep {wait}s)", flush=True)
            time.sleep(wait)
    return None


def resolve_wikidata_images(qids: list[str]) -> dict[str, str]:
    out = {}
    unique = [q for q in sorted(set(qids)) if re.match(r"^Q\d+$", q)]
    for i in range(0, len(unique), 50):
        chunk = unique[i : i + 50]
        params = urllib.parse.urlencode({
            "action": "wbgetentities",
            "ids": "|".join(chunk),
            "props": "claims",
            "format": "json",
        })
        url = f"https://www.wikidata.org/w/api.php?{params}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=15) as r:
                data = json.loads(r.read().decode("utf-8"))
                entities = data.get("entities") or {}
                for qid, ent in entities.items():
                    claims = ent.get("claims") or {}
                    p18 = claims.get("P18") or []
                    if p18:
                        mainsnak = p18[0].get("mainsnak") or {}
                        dv = (mainsnak.get("datavalue") or {}).get("value")
                        if isinstance(dv, str) and dv.strip():
                            fname = urllib.parse.quote(dv.strip().replace(" ", "_"))
                            out[qid] = f"https://commons.wikimedia.org/wiki/Special:FilePath/{fname}?width=480"
        except Exception as e:
            print(f"  [Wikidata warn] {e}", flush=True)
        time.sleep(0.2)
    return out


def commons_tag_to_thumb(val: str) -> str:
    val = (val or "").strip()
    if not val:
        return ""
    if val.startswith("http://") or val.startswith("https://"):
        if "Special:FilePath" in val or "wikimedia.org" in val:
            return val
        return ""
    if val.lower().startswith("file:"):
        fname = urllib.parse.quote(val[5:].strip().replace(" ", "_"))
        return f"https://commons.wikimedia.org/wiki/Special:FilePath/{fname}?width=480"
    return ""


def refresh_access_tags(places: list[dict], enriched: dict):
    boxes = build_spatial_boxes(places, max_dlat=0.006, max_dlng=0.008)
    print(f"[--refresh-access] Total places: {len(places)}, cached: {len(enriched)}, spatial boxes: {len(boxes)}", flush=True)
    BOX_BATCH = 20
    batches_total = math.ceil(len(boxes) / BOX_BATCH)
    batches_failed = 0
    updated_places = 0

    for b_idx in range(0, len(boxes), BOX_BATCH):
        box_slice = boxes[b_idx : b_idx + BOX_BATCH]
        batch = [p for b in box_slice for p in b[4]]
        elements = fetch_overpass_boxes(box_slice, 0, access_only=True)
        if elements is None:
            batches_failed += 1
            print(f"  [Access batch {b_idx // BOX_BATCH + 1}/{batches_total} skipped due to server error]", flush=True)
            continue

        parsed_els = []
        for el in elements:
            tags = el.get("tags") or {}
            amenity = (tags.get("amenity") or "").lower()
            if amenity in NOISE_AMENITIES:
                continue
            elat = el.get("lat") or (el.get("center") or {}).get("lat")
            elng = el.get("lon") or (el.get("center") or {}).get("lon")
            if elat is None or elng is None:
                continue
            cand_names = [
                tags.get(k)
                for k in ("name", "name:zh-Hant", "name:zh", "name:ja", "name:en", "brand", "brand:ja", "brand:en", "alt_name", "official_name")
                if tags.get(k)
            ]
            parsed_els.append((float(elat), float(elng), tags, cand_names))

        for p in batch:
            plat, plng = p["la"], p["ln"]
            ptitle = p["t"]
            best_named = None
            best_close = None
            for elat, elng, tags, cand_names in parsed_els:
                if abs(elat - plat) > 0.0006 or abs(elng - plng) > 0.0007:
                    continue
                dist = haversine_m(plat, plng, elat, elng)
                if dist > 52.0:
                    continue
                sim = max((name_similarity(ptitle, cn) for cn in cand_names), default=0.0)
                is_conv = (tags.get("shop") or "").lower() == "convenience"
                if sim >= 0.45:
                    rank = sim - (dist / 250.0)
                    if best_named is None or rank > best_named[0]:
                        best_named = (rank, dist, tags)
                if not is_conv and dist <= 16.0:
                    if best_close is None or dist < best_close[0]:
                        best_close = (dist, tags)

            chosen_tags = best_named[2] if best_named is not None else (best_close[1] if best_close is not None else None)
            if chosen_tags is None:
                continue
            rec = enriched.setdefault(str(p["id"]), {})
            changed = False
            wc = (chosen_tags.get("wheelchair") or "").strip().lower()
            if wc == "designated":
                wc = "yes"
            if wc in ("yes", "limited", "no"):
                if rec.get("wc") != wc:
                    rec["wc"] = wc
                    changed = True
            dvg = (chosen_tags.get("diet:vegan") or "").strip().lower()
            dvt = (chosen_tags.get("diet:vegetarian") or "").strip().lower()
            if dvg in ("yes", "only"):
                if rec.get("vg") != "vegan":
                    rec["vg"] = "vegan"
                    changed = True
            elif dvt in ("yes", "only"):
                if rec.get("vg") != dvt:
                    rec["vg"] = dvt
                    changed = True
            hl = (chosen_tags.get("diet:halal") or "").strip().lower()
            if hl in ("yes", "only"):
                if rec.get("hl") != "yes":
                    rec["hl"] = "yes"
                    changed = True
            ch = (chosen_tags.get("changing_table") or chosen_tags.get("diaper") or "").strip().lower()
            if ch in ("yes", "limited"):
                if rec.get("ch") != "yes":
                    rec["ch"] = "yes"
                    changed = True
            if changed:
                updated_places += 1

        done_boxes = min(b_idx + BOX_BATCH, len(boxes))
        if (b_idx // BOX_BATCH + 1) % 3 == 0 or done_boxes == len(boxes):
            OUT_JSON.write_text(json.dumps(enriched, ensure_ascii=False, indent=2), encoding="utf-8")
            wc_c = sum(1 for v in enriched.values() if v.get("wc"))
            vg_c = sum(1 for v in enriched.values() if v.get("vg"))
            hl_c = sum(1 for v in enriched.values() if v.get("hl"))
            ch_c = sum(1 for v in enriched.values() if v.get("ch"))
            print(f"Access progress: {done_boxes}/{len(boxes)} boxes (failed={batches_failed}, wc={wc_c}, vg={vg_c}, hl={hl_c}, ch={ch_c})", flush=True)

        time.sleep(0.35)

    wc_c = sum(1 for v in enriched.values() if v.get("wc"))
    vg_c = sum(1 for v in enriched.values() if v.get("vg"))
    hl_c = sum(1 for v in enriched.values() if v.get("hl"))
    ch_c = sum(1 for v in enriched.values() if v.get("ch"))
    print(
        f"ACCESS_DONE batches={batches_total} failed={batches_failed} updated={updated_places} wc={wc_c} vg={vg_c} hl={hl_c} ch={ch_c}",
        flush=True,
    )


def main():
    if MASTER_JSON.exists():
        places = json.loads(MASTER_JSON.read_text(encoding="utf-8"))
    else:
        raw_js = PLACES_JS.read_text(encoding="utf-8")
        json_str = re.sub(r"^window\.JAPAN_PLACES\s*=\s*", "", raw_js).rstrip().rstrip(";")
        places = json.loads(json_str)

    enriched = {}
    if OUT_JSON.exists():
        try:
            enriched = json.loads(OUT_JSON.read_text(encoding="utf-8"))
        except Exception:
            enriched = {}

    if "--refresh-access" in sys.argv:
        refresh_access_tags(places, enriched)
        return

    todo = [p for p in places if str(p["id"]) not in enriched]
    boxes = build_spatial_boxes(todo)
    print(f"Total places: {len(places)}, cached: {len(enriched)}, remaining: {len(todo)} in {len(boxes)} spatial boxes", flush=True)

    BOX_BATCH = 12
    for b_idx in range(0, len(boxes), BOX_BATCH):
        box_slice = boxes[b_idx : b_idx + BOX_BATCH]
        batch = [p for b in box_slice for p in b[4]]
        elements = fetch_overpass_boxes(box_slice, 0)
        if elements is None:
            print(f"  [Box batch {b_idx} skipped due to server error]", flush=True)
            continue

        # Pre-extract element coordinates & names
        parsed_els = []
        for el in elements:
            tags = el.get("tags") or {}
            amenity = (tags.get("amenity") or "").lower()
            if amenity in NOISE_AMENITIES:
                continue
            if (tags.get("tourism") or "").lower() == "information" and (tags.get("information") or "") in ("board", "guidepost", "map", "tactile_map"):
                continue
            elat = el.get("lat") or (el.get("center") or {}).get("lat")
            elng = el.get("lon") or (el.get("center") or {}).get("lon")
            if elat is None or elng is None:
                continue
            cand_names = [
                tags.get(k)
                for k in ("name", "name:zh-Hant", "name:zh", "name:ja", "name:en", "brand", "brand:ja", "brand:en", "alt_name", "official_name")
                if tags.get(k)
            ]
            parsed_els.append((float(elat), float(elng), tags, cand_names))

        for p in batch:
            plat, plng = p["la"], p["ln"]
            ptitle = p["t"]
            best_named = None  # (score, dist, tags)
            best_close = None  # (dist, tags)

            for elat, elng, tags, cand_names in parsed_els:
                if abs(elat - plat) > 0.0006 or abs(elng - plng) > 0.0007:
                    continue
                dist = haversine_m(plat, plng, elat, elng)
                if dist > 52.0:
                    continue

                sim = max((name_similarity(ptitle, cn) for cn in cand_names), default=0.0)
                is_conv = (tags.get("shop") or "").lower() == "convenience"

                if sim >= 0.45:
                    # Combine similarity and proximity
                    rank = sim - (dist / 250.0)
                    if best_named is None or rank > best_named[0]:
                        best_named = (rank, dist, tags, sim)

                if not is_conv and dist <= 16.0:
                    if best_close is None or dist < best_close[0]:
                        best_close = (dist, tags)

            rec_out = {}
            chosen_tags = None
            allow_contact = False

            if best_named is not None:
                _, dist, chosen_tags, sim = best_named
                allow_contact = True
            elif best_close is not None:
                dist, chosen_tags = best_close
                # Only attach contact/hours if ultra-close (<= 8.5m) to avoid neighbor confusion
                allow_contact = dist <= 8.5 and bool(chosen_tags.get("name"))

            if chosen_tags is not None:
                osm_cat = osm_tags_to_category(chosen_tags)
                if osm_cat:
                    rec_out["osm_cat"] = osm_cat
                cu = translate_cuisine(chosen_tags.get("cuisine") or "")
                if cu:
                    rec_out["cu"] = cu
                wc = (chosen_tags.get("wheelchair") or "").strip().lower()
                if wc == "designated":
                    wc = "yes"
                if wc in ("yes", "limited", "no"):
                    rec_out["wc"] = wc
                dvg = (chosen_tags.get("diet:vegan") or "").strip().lower()
                dvt = (chosen_tags.get("diet:vegetarian") or "").strip().lower()
                if dvg in ("yes", "only"):
                    rec_out["vg"] = "vegan"
                elif dvt in ("yes", "only"):
                    rec_out["vg"] = dvt
                hl = (chosen_tags.get("diet:halal") or "").strip().lower()
                if hl in ("yes", "only"):
                    rec_out["hl"] = "yes"
                ch = (chosen_tags.get("changing_table") or chosen_tags.get("diaper") or "").strip().lower()
                if ch in ("yes", "limited"):
                    rec_out["ch"] = "yes"
                if allow_contact:
                    oh = (chosen_tags.get("opening_hours") or "").strip()
                    ph = (chosen_tags.get("phone") or chosen_tags.get("contact:phone") or "").strip()
                    ws = clean_url(chosen_tags.get("website") or chosen_tags.get("contact:website") or chosen_tags.get("url") or "")
                    wd = (chosen_tags.get("wikidata") or "").strip()
                    im = commons_tag_to_thumb(chosen_tags.get("wikimedia_commons") or chosen_tags.get("image") or "")
                    ja_name = (chosen_tags.get("name:ja") or chosen_tags.get("name") or "").strip()
                    if oh:
                        rec_out["oh"] = oh
                    if ph:
                        rec_out["ph"] = ph
                    if ws:
                        rec_out["ws"] = ws
                    if wd:
                        rec_out["wd"] = wd
                    if im:
                        rec_out["im"] = im
                    if ja_name and ja_name != ptitle:
                        rec_out["ja"] = ja_name

            enriched[str(p["id"])] = rec_out

        done_boxes = min(b_idx + BOX_BATCH, len(boxes))
        if (b_idx // BOX_BATCH + 1) % 3 == 0 or done_boxes == len(boxes):
            OUT_JSON.write_text(json.dumps(enriched, ensure_ascii=False, indent=2), encoding="utf-8")
            matched_cnt = sum(1 for v in enriched.values() if v)
            print(f"Progress: {len(enriched)}/{len(places)} places ({done_boxes}/{len(boxes)} boxes, {matched_cnt} matched OSM)", flush=True)

        time.sleep(0.5)

    # Resolve Wikidata P18 images for any matched Wikidata IDs lacking direct image
    qids = [v["wd"] for v in enriched.values() if v.get("wd") and not v.get("im")]
    if qids:
        print(f"Resolving {len(set(qids))} Wikidata items for Wikimedia Commons photos...", flush=True)
        wd_imgs = resolve_wikidata_images(qids)
        for v in enriched.values():
            wd = v.get("wd")
            if wd and wd in wd_imgs and not v.get("im"):
                v["im"] = wd_imgs[wd]
        OUT_JSON.write_text(json.dumps(enriched, ensure_ascii=False, indent=2), encoding="utf-8")

    # Summary stats
    matched_any = sum(1 for v in enriched.values() if v)
    with_oh = sum(1 for v in enriched.values() if v.get("oh"))
    with_ws = sum(1 for v in enriched.values() if v.get("ws"))
    with_ph = sum(1 for v in enriched.values() if v.get("ph"))
    with_cu = sum(1 for v in enriched.values() if v.get("cu"))
    with_im = sum(1 for v in enriched.values() if v.get("im"))
    with_cat = sum(1 for v in enriched.values() if v.get("osm_cat"))
    print(
        f"DONE! Matched={matched_any}, osm_cat={with_cat}, hours={with_oh}, website={with_ws}, phone={with_ph}, cuisine={with_cu}, photo={with_im}",
        flush=True,
    )


if __name__ == "__main__":
    main()
