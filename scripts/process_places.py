import csv
import json
import math
import os
import re
import zlib
from collections import Counter
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
_DEFAULT_NEW_TAKEOUT = Path(r"D:\ATGV\Takeout\已儲存\日本玩爆.exe")
_DEFAULT_OLD_TAKEOUT = Path(r"D:\下載\261204 MAP\Takeout\已儲存\日本玩爆.exe")
INPUT_CSV = Path(
    os.environ.get("JAPAN_MAP_INPUT")
    or (_DEFAULT_NEW_TAKEOUT if _DEFAULT_NEW_TAKEOUT.exists() else _DEFAULT_OLD_TAKEOUT)
)
REGIONAL_LIST_NAMES = [
    "關東.zip",
    "近畿.zip",
    "NAGOYA.zip",
    "九州.zip",
    "SENDAI.zip",
    "SETONAIKAI.zip",
    "HOKKAIDO.zip",
    "沖繩.zip",
    "世界遺產-熊野古道.zip",
]
CUSTOM_CSV = BASE_DIR / "data" / "custom_places.csv"
EXTRA_LISTS_DIR = BASE_DIR / "data" / "extra_lists"
GEOJSON_PATH = BASE_DIR / "data" / "japan_prefectures.geojson"
OSM_ENRICH_PATH = BASE_DIR / "data" / "osm_enrichment.json"
OUT_CSV = BASE_DIR / "data" / "japan_places.csv"
OUT_MASTER = BASE_DIR / "data" / "places_master.json"
OUT_JS = BASE_DIR / "web" / "places_data.js"
OUT_SUMMARY = BASE_DIR / "data" / "summary.json"
EXCLUDED_REGIONS = {"台灣（誤存）", "海外"}

# Verified coordinates for non-standard 0x152... Google Maps feature IDs
MANUAL_COORDS = {
    # ViVO,VA (Sakaemachi-dori, Chuo-ku, Kobe, Hyogo)
    "0x15201b34d8a728ff:0x46b9628e58535c02": (34.686819, 135.187644),
    # Kansui Park Boarding Dock of Fugan Suijo Line (Toyama)
    "0x152fa51cda5e2ad3:0xd637bbc744f60f58": (36.709700, 137.211500),
    # Kobe-KIX Bay Shuttle pier (Kobe Airport Marine Access Terminal, Hyogo)
    "0x152002553e16632d:0xc6b7df63ddc882e8": (34.639720, 135.228830),
}

# JIS X 0401 prefecture id (1..47) -> (繁體中文名稱, 大區域)
PREF_MAP = {
    1: ("北海道", "北海道"),
    2: ("青森縣", "東北"),
    3: ("岩手縣", "東北"),
    4: ("宮城縣", "東北"),
    5: ("秋田縣", "東北"),
    6: ("山形縣", "東北"),
    7: ("福島縣", "東北"),
    8: ("茨城縣", "關東"),
    9: ("栃木縣", "關東"),
    10: ("群馬縣", "關東"),
    11: ("埼玉縣", "關東"),
    12: ("千葉縣", "關東"),
    13: ("東京都", "關東"),
    14: ("神奈川縣", "關東"),
    15: ("新潟縣", "中部"),
    16: ("富山縣", "中部"),
    17: ("石川縣", "中部"),
    18: ("福井縣", "中部"),
    19: ("山梨縣", "中部"),
    20: ("長野縣", "中部"),
    21: ("岐阜縣", "中部"),
    22: ("靜岡縣", "中部"),
    23: ("愛知縣", "中部"),
    24: ("三重縣", "關西"),
    25: ("滋賀縣", "關西"),
    26: ("京都府", "關西"),
    27: ("大阪府", "關西"),
    28: ("兵庫縣", "關西"),
    29: ("奈良縣", "關西"),
    30: ("和歌山縣", "關西"),
    31: ("鳥取縣", "中國"),
    32: ("島根縣", "中國"),
    33: ("岡山縣", "中國"),
    34: ("廣島縣", "中國"),
    35: ("山口縣", "中國"),
    36: ("德島縣", "四國"),
    37: ("香川縣", "四國"),
    38: ("愛媛縣", "四國"),
    39: ("高知縣", "四國"),
    40: ("福岡縣", "九州・沖繩"),
    41: ("佐賀縣", "九州・沖繩"),
    42: ("長崎縣", "九州・沖繩"),
    43: ("熊本縣", "九州・沖繩"),
    44: ("大分縣", "九州・沖繩"),
    45: ("宮崎縣", "九州・沖繩"),
    46: ("鹿兒島縣", "九州・沖繩"),
    47: ("沖繩縣", "九州・沖繩"),
}

POS_TO_IJ = [
    [0, 1, 3, 2],
    [0, 2, 3, 1],
    [3, 2, 0, 1],
    [3, 1, 0, 2],
]
POS_TO_ORIENTATION = [1, 0, 0, 3]


def s2_cell_to_latlng(cell_id: int) -> tuple[float, float]:
    face = cell_id >> 61
    orientation = face & 1
    i = 0
    j = 0
    for k in range(29, -1, -1):
        pos = (cell_id >> (2 * k + 1)) & 3
        ij = POS_TO_IJ[orientation][pos]
        i = (i << 1) | ((ij >> 1) & 1)
        j = (j << 1) | (ij & 1)
        orientation ^= POS_TO_ORIENTATION[pos]
    s = (i + 0.5) / (1 << 30)
    t = (j + 0.5) / (1 << 30)

    def st_to_uv(x: float) -> float:
        if x >= 0.5:
            return (1.0 / 3.0) * (4.0 * x * x - 1.0)
        return (1.0 / 3.0) * (1.0 - 4.0 * (1.0 - x) * (1.0 - x))

    u, v = st_to_uv(s), st_to_uv(t)
    if face == 0:
        x, y, z = 1.0, u, v
    elif face == 1:
        x, y, z = -u, 1.0, v
    elif face == 2:
        x, y, z = -u, -v, 1.0
    elif face == 3:
        x, y, z = -1.0, -v, -u
    elif face == 4:
        x, y, z = v, -1.0, -u
    else:
        x, y, z = v, u, -1.0
    lat = math.degrees(math.atan2(z, math.hypot(x, y)))
    lng = math.degrees(math.atan2(y, x))
    return lat, lng


def extract_coords(url: str) -> tuple[float | None, float | None, str]:
    m = re.search(r"1s0x([0-9a-fA-F]+):0x([0-9a-fA-F]+)", url)
    if m:
        hex_cell = m.group(1).lower()
        ftid = f"0x{m.group(1)}:0x{m.group(2)}"
        manual = MANUAL_COORDS.get(ftid.lower())
        if manual is not None:
            return manual[0], manual[1], ftid
        # Non-standard 0x152... synthetic feature IDs are not East Asia S2 cells
        if hex_cell.startswith("152"):
            return None, None, ftid
        cell_id = int(hex_cell, 16)
        lat, lng = s2_cell_to_latlng(cell_id)
        if not (-90 <= lat <= 90 and -180 <= lng <= 180) or abs(lat - lng) < 1e-4:
            return None, None, ftid
        return round(lat, 6), round(lng, 6), ftid
    for pat in (
        r"/maps/search/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)",
        r"@(-?\d+\.\d+),(-?\d+\.\d+)",
        r"[?&](?:q|query)=(-?\d+\.\d+),(-?\d+\.\d+)",
    ):
        m2 = re.search(pat, url)
        if m2:
            return round(float(m2.group(1)), 6), round(float(m2.group(2)), 6), ""
    return None, None, ""


def make_stable_id(
    ftid: str, url: str, title: str, lat: float | None, lng: float | None
) -> tuple[int, str]:
    if ftid:
        key = f"ftid:{ftid.lower()}"
    elif url.strip():
        key = f"url:{url.strip()}"
    else:
        la = lat if lat is not None else 0.0
        ln = lng if lng is not None else 0.0
        key = f"custom:{title.strip()}|{la:.5f},{ln:.5f}"
    stable_id = (zlib.crc32(key.encode("utf-8")) & 0x3FFFFFFF) or 1
    return stable_id, key


def point_in_ring(lng: float, lat: float, ring: list[list[float]]) -> bool:
    inside = False
    n = len(ring)
    if n < 3:
        return False
    x1, y1 = ring[0]
    for k in range(1, n + 1):
        x2, y2 = ring[k % n]
        if ((y1 > lat) != (y2 > lat)) and (
            lng < (x2 - x1) * (lat - y1) / (y2 - y1 + 1e-15) + x1
        ):
            inside = not inside
        x1, y1 = x2, y2
    return inside


def load_prefecture_polygons():
    with open(GEOJSON_PATH, encoding="utf-8") as f:
        gj = json.load(f)
    prefs = []
    for feat in gj["features"]:
        pid = int(feat["properties"]["id"])
        zh_name, region = PREF_MAP[pid]
        geom = feat["geometry"]
        raw_polys = (
            [geom["coordinates"]]
            if geom["type"] == "Polygon"
            else geom["coordinates"]
        )
        polys = []
        p_min_x, p_min_y, p_max_x, p_max_y = 999.0, 999.0, -999.0, -999.0
        sample_pts = []
        for poly in raw_polys:
            outer = poly[0]
            xs = [pt[0] for pt in outer]
            ys = [pt[1] for pt in outer]
            bbox = (min(xs), min(ys), max(xs), max(ys))
            p_min_x = min(p_min_x, bbox[0])
            p_min_y = min(p_min_y, bbox[1])
            p_max_x = max(p_max_x, bbox[2])
            p_max_y = max(p_max_y, bbox[3])
            polys.append((bbox, outer, poly[1:]))
            step = max(1, len(outer) // 40)
            sample_pts.extend(outer[::step])
        prefs.append(
            {
                "id": pid,
                "name": zh_name,
                "region": region,
                "bbox": (p_min_x, p_min_y, p_max_x, p_max_y),
                "polys": polys,
                "sample_pts": sample_pts,
            }
        )
    return prefs


def locate_prefecture(lat: float, lng: float, prefs: list[dict], title: str = "") -> tuple[str, str]:
    # Taiwan check (some places accidentally saved in Japan list)
    if 21.5 <= lat <= 26.5 and 119.0 <= lng <= 122.3:
        return "台灣", "台灣（誤存）"
    # Tokyo Metropolis centroid (includes Izu/Ogasawara Islands)
    if title == "東京都" or (24.0 <= lat <= 34.5 and 138.5 <= lng <= 154.5):
        return "東京都", "關東"

    # Check exact point-in-polygon first
    for p in prefs:
        bx0, by0, bx1, by1 = p["bbox"]
        if not (bx0 <= lng <= bx1 and by0 <= lat <= by1):
            continue
        for (px0, py0, px1, py1), outer, holes in p["polys"]:
            if not (px0 <= lng <= px1 and py0 <= lat <= py1):
                continue
            if point_in_ring(lng, lat, outer):
                in_hole = any(point_in_ring(lng, lat, h) for h in holes)
                if not in_hole:
                    return p["name"], p["region"]

    # Fallback for coastal / pier / bridge / island points within Japan bounds
    if 20.0 <= lat <= 46.5 and 122.0 <= lng <= 154.5:
        best_d2 = 999.0
        best_pref = ("其他地區", "其他")
        for p in prefs:
            bx0, by0, bx1, by1 = p["bbox"]
            if not (bx0 - 0.8 <= lng <= bx1 + 0.8 and by0 - 0.8 <= lat <= by1 + 0.8):
                continue
            for sx, sy in p["sample_pts"]:
                d2 = (sx - lng) ** 2 + (sy - lat) ** 2
                if d2 < best_d2:
                    best_d2 = d2
                    best_pref = (p["name"], p["region"])
        if best_d2 < 0.35 ** 2:
            return best_pref
    return "日本以外", "海外"


# Ordered category rules (more specific first)
CATEGORY_RULES = [
    (
        "拉麵・麵類",
        r"拉麵|拉面|麵店|麺店|ラーメン|らーめん|らあめん|らぁ麺|らぁめん|麺屋|麵屋|麺家|麵家|麺や|麵や|製麺|製麵|中華そば|中華蕎麥|中華麺|蕎麥|そば|蕎麦|烏龍|うどん|沾麵|つけ麺|つけめん|油そば|油組|まぜそば|担々麺|擔擔麵|辛麺|辛麵|味噌麵|醬油麵|豚骨|雞白湯|肉汁麵|肉汁麺|良麵|良麺|和麺|和麵|炒麵|炒麺|拌麵|拌麺|麵處|麺処|麵場|麺場|麵匠|麺匠|麵創|麵鬪|麺助|麺堂|麵堂|\b麺\s|\b麵\s|天下一品|一蘭|一風堂|山岡家|天天有|大勝軒|豚山|元祖長濱屋|春日亭|鯱輪|大聖家|駄目な隣人|武藏野Abura|uchitate家|ramen|soba|udon|noodle|tsukemen|menya|aburatei|abura\b|tonkotsu|seimen|menjiro|kirimen|nikujirumen|yamaokaya|butayama|mokkosu|yamamotoya|iruca|mugi no yoake|\bmen\s|teuchi\b",
    ),
    (
        "咖啡・甜點・烘焙",
        r"咖啡|珈琲|喫茶|カフェ|かふぇ|紅茶|抹茶|煎茶|焙茶|茶寮|茶房|茶屋|茶苑|茶舗|茶舖|甜點|甜品|甘味|蛋糕|糕點|烘焙|可麗餅|可麗露|カヌレ|泡芙|シュークリーム|舒芙蕾|スフレ|起司塔|起司蛋糕|チーズ|冰淇淋|霜淇淋|聖代|パフェ|布丁|鬆餅|甜甜圈|麵包|ベーカリー|パン|吐司|三明治|サンド|可頌|クロワッサン|貝果|ベーグル|和菓子|菓子|羊羹|大福|豆沙|團子|糰子|だんご|団子|鯛魚燒|鯛燒|鯛焼|たい焼き|銅鑼燒|今川燒|車輪餅|紅豆餅|五平餅|麻糬|饅頭|まんじゅう|最中|蕨餅|わらび餅|煎餅|仙貝|せんべい|餅乾|クッキー|蜂蜜蛋糕|カステラ|長崎蛋糕|蘋果派|アップルパイ|巧克力|ショコラ|草莓|果昔|冰店|刨冰|かき氷|ジェラート|ジェラテリア|アイスクリーム|ソフトクリーム|たまご|星巴克|藍瓶|羅多倫|丸久小山園|中村藤吉|八十八良葉舎|伊藤園|赤福|箔一|烏雞庵|木村家|鳴門鯛|神戶花式可麗露|觀音屋|黒玉子|kurotamago|coffee|cafe|café|caffe|roast|espresso|kissaten|kissa\b|fuglen|pompadour|okashi|imonne|filter supply|tea|matcha|bakery|boulangerie|boul'ange|bread|cake|sweets|dessert|patisserie|pâtisserie|patissier|pâtissier|dolce|gelato|gelateria|ice cream|ice de night|ice at|soft serve|donut|doughnut|pancake|crepe|waffle|pudding|chocolate|scone|bagel|croissant|canele|canelé|souffle|soufflé|parlor|chaya|taiyaki|manju|cheese|butter|brunch|starbucks|blue bottle|arabica|komeda|doutor|godipan|paul |harbs|konparu|pain stock|full full|amam dacotan|rikuro|takano|manneken|châteraisé|chaterais|gin no an|frantz|nanaya|flipper's|la collina|beurre|itoen|noto milk|es koyama|momi&toy|ça marche|ca marche|eggstand|paquet mont",
    ),
    (
        "燒肉・肉料理・炸物",
        r"燒肉|焼肉|烤肉|炭火焼|炭火燒|炭焼|炭燒|牛舌|牛たん|牛タン|利久|牛恋|牛排|鐵板燒|鉄板焼|ステーキ|炸牛排|牛かつ|牛カツ|豬排|とんかつ|トンカツ|豚かつ|豚丼|豚八堂|燒鳥|焼鳥|焼き鳥|串燒|串焼|やきとり|串炸|串カツ|クシアゲ|串家|串揚|一揚|壽喜燒|すき焼き|涮涮鍋|しゃぶしゃぶ|漢堡排|ハンバーグ|漢堡|バーガー|炸物|炸豆腐|炸雞|雞排|雞腿|燒臘|唐揚|からあげ|から揚げ|可樂餅|コロッケ|炸蛋|成吉思汗|ジンギスカン|和牛|飛驒牛|飛騨牛|神戶牛|神戶肉|松阪牛|松阪丸吉|近江牛|米澤牛|米沢牛|仙台牛|肉料理|肉屋|肉店|精肉|畜産|畜產|ホルモン|內臟|チャーシュー|ぶたや|味藏天國|敘敘苑|叙々苑|鳥喜|鳥貴族|鳥人|ブリスクスタンド|yakiniku|steak|tonkatsu|gyukatsu|katuretu|katsu|burger|yakitori|sukiyaki|shabu|bbq|grill|pork|beef|chicken|hamburg|teppanyaki|croquette|frites|ushikoi|gyumasa|goodmeat|meat deli|butadon|briskstand|brisk stand|bikkuri donkey|kushiya|toribee|torikiku|toriya|yamatora|shake shack|shake tree|teraokafusha|kawaya|kachiteba",
    ),
    (
        "壽司・海鮮・和食・餐酒",
        r"壽司|寿司|すし|鮨|海鮮|刺身|生魚片|海膽|鮪魚|螃蟹|蟹|牡蠣|蠔|魚市場|海女小屋|漁師|丼|天婦羅|天ぷら|天丼|鰻魚|うなぎ|鰻|居酒屋|酒場|立飲|立ち飲み|關東煮|おでん|咖哩|伽哩|カレー|カリー|湯咖哩|蛋包飯|オムライス|大阪燒|お好み焼き|文字燒|もんじゃ|章魚燒|たこ焼き|明石燒|餃子|鍋|もつ鍋|水炊き|釜飯|定食|食堂|めし処|熱炒|餐館|餐廳|餐厅|料理|廚房|キッチン|洋食|懷石|割烹|料亭|御膳|飯糰|おにぎり|おむすび|便當|弁当|松屋|披薩|ピザ|義大利麵|意大利|肉醬|パスタ|トラットリア|ダイニング|ビストロ|義式|法式|中華料理|琉球中華|酒造|酒廠|清酒|日本酒|地酒|精釀|啤酒|酒吧|餐酒|屋台|橫丁|橫町|横丁|爐端|炉端|B級美食|sushi|seafood|izakaya|curry|medicineman|spice|aashirwad|katchar|motsunabe|tuna and rice|unazen|omisoshiru|\bbal\b|-tei\b|tempura|unagi|gyoza|okonomiyaki|takoyaki|tonjiru|donburi|kaisen|bistro|trattoria|osteria|pizzeria|pizza|spontini|pasta|restaurant|kitchen|dining|diner|eatery|deli\b|bar|pub|lounge|brewery|starbrew|sake|beer|wine|tapas|tacos|taco bell|mexican|thai|indian|korean|shokudo|yokocho|omuraisu|omurice|omusubi|onigiri|hanten|ryoshi|mala tang|denny's|joyfull|olive hill|breakfast|lunch|la bettola|potto|good munchies",
    ),
    (
        "溫泉・住宿飯店",
        r"溫泉|温泉|秘湯|名湯|錢湯|銭湯|湯屋|乃湯|の湯|之湯|湯元|足湯|湯宿|スパ|桑拿|サウナ|飯店|酒店|旅館|民宿|旅舍|青旅|度假村|渡假村|露營|營地|山莊|山荘|山小屋|ヒュッテ|ペンション|ホテル|ホステル|別墅|館$|莊$|荘$|屋宿|お宿|宿$|虹夕諾雅|寶生苑|マウントビュー|onsen|hot spring|sento|sauna|spa|hotel|hoteru|inn|ryokan|hostel|poshtel|guesthouse|guest house|pension|resort|villa|lodge|cabin|hutte|camp|glamping|foot bath|yumoto|no-yu|noyu|yado|tabisou|dormy|toyoko|apa |hoshino|星野|東橫|三井花園|王子大飯店|希爾頓|萬豪|凱悅|taoya|la suite|the b |k['’]s house|ubuya|kaike yugetsu|\bstay\b",
    ),
    (
        "神社・寺廟・城堡・文化",
        r"神社|神宮|大社|天滿宮|天満宮|稻荷|稲荷|八幡宮|八幡|護國|東照宮|元宮|寺$|寺院|禪寺|本堂|觀音|観音|五重塔|大佛|佛像|地藏|地蔵|鳥居|御朱印|院$|城$|城堡|城跡|城址|天守|御殿|御苑$|京都御苑|御所|陣屋|遺跡|遺址|古蹟|史跡|史料館|資料館|紀念館|記念館|博物館|美術館|藝術館|展覽館|畫廊|藝廊|劇場|會館|文化|科學館|水族館|シーワールド|動物園|動物王國|植物園|老街|宿場|武家屋敷|古民家|合掌|茅草屋|舟屋|赤磚|紅磚|燈塔|燈台|鐵道館|(?<!表)參道|(?<!表)参道|世界遺產|世界遺産|世界自然遺產|妖怪|水木茂|雕像|オブジェ|アート|瑠璃光院|永觀堂|無鄰菴|大學$|大学$|shrine|temple|jinja|jingu|taisha|kannon|jizoson|dera\b|-ji\b|castle|museum|gallery|art|memorial|heritage|historic|ruins|tower|aquarium|zoo|botanical|intermediatheque|samurai|-juku\b|atoa|átoa|entsuin|yamadera",
    ),
    (
        "自然風景・公園・展望",
        r"公園|庭園|花園|花海|花畑|ひまわり畑|鬱金香|櫻花|賞櫻|桜|楓葉|紅葉|銀杏|展望台|展望|見晴台|見晴臺|天覧台|天覽台|觀景台|觀景|景觀|絕景|纜車|登山|步道|健行|探勝路|竹林|小徑|細道|山$|岳$|峰$|嶺$|峠$|高原|濕原|湿原|峽$|峡$|溪$|渓$|溪谷|峽谷|(?<!渋|澀)谷$|瀑布|滝|湖$|沼$|池$|川$|河$|海灘|沙灘|海岸|海濱|沙丘|砂丘|火山口|岬$|半島|島$|岩$|大橋|吊橋|橋$|棧橋|桟橋|堤$|並木|白樺|森林|森$|牧場|放牧場|農場|果園|千枚田|樹冰|滑雪|雪場|鍾乳洞|洞窟|溫泉街|賽馬場|競馬|樂園|主題樂園|遊樂園|ハイランド|富士急|港未來|日光|大涌谷|忍野八海|上高地|天橋立|別府地獄|名花之里|兼六園|好古園|白龍園|山麓園|鴨川|納涼床|跳石|飛石|三角洲|五色沼|白神山地|之丘|三年坂|地獄坂|坂$|坂口|之路|テラス|屋上|park|koen|kōen|garden|viewpoint|observatory|miharashidai|deck|terrace|veranda|ropeway|gondola|mountain|mt\.|mount|peak|shiudeyama|nyudogadake|nishihotakadake|ashino-sora|gorge|valley|canyon|abyss|falls|waterfall|lake|pond|river|beach|coast|cape|island|rock formations|bridge|forest|ranch|farm|field|ski|snow|nature|scenic|botanic|tulip|flower|adventure|kawadoko|skate rink|racecourse|flight area|gate in the sky|be kobe|\bhill\b|\bhills\b",
    ),
    (
        "購物・古著・選物・商圈",
        r"商店街|地下街|市場|朝市|夜市|百貨|デパート|三越|大丸|伊勢丹|高島屋|阪急|阪神|松坂屋|西武|東武|近鐵|マルイ|商場|購物|暢貨|免稅|藥妝|電器|書店|書局|蔦屋|文具|雜貨|選物|セレクトショップ|古著|古着|二手|買取|倉庫|服飾|服裝|時裝|球鞋|鞋店|包|眼鏡|手錶|相機|底片|唱片|黑膠|樂器|玩具|模型|扭蛋|ガシャポン|シープラ|#c-pla|＃c-pla|公仔|動漫|漫畫|寶可夢|任天堂|吉卜力|橡子共和國|無印|優衣庫|唐吉訶德|驚安|大創|百圓|超商|超市|賣店|売店|商店|伴手禮|土產|名產|物產|香舗|アロマ|器音|ららぽーと|アウトレット|アリオ|ario|キャナルシティ|モザイク|エスカ|スノーピーク|ビームス|櫻町|索拉利亞|札幌工廠|中日大樓|硬幣戒指|コインリング|体験|體驗|廣場|広場|大廈|大樓|gateway city|humanmade|human made|coverchord|arc'teryx|nanamica|moonstar|f\.i\.l\.|outlet|mall|parco|lumine|loft|hands|coredo|gransta|alpen|beams|freak|united arrows|journal standard|ships|urban research|stussy|supreme|bape|nike|adidas|abc-mart|uniqlo|muji|don quijote|komehyo|2nd street|book off|hard off|store|shop|market|boutique|vintage|antique|collectibles|select|apparel|fashion|books|records|pokemon|nintendo|ghibli|animate|mandarake|street|dori|arcade|plaza|プラザ|building|ビル|堂$|furugiya|loweco|caka\b|north face|diesel|studious|keen\b|fullmarks|lhp\b|nubian|beaver\b|kinetics|schott|donoban|newoman|sakura machi|umie|minaka|mina |sunshine|rinku|7-eleven|lawson|familymart|maxvalu|okuwa|super center|\blife\b|apfr|glänta|glanta|coin luck|vivo,va|sanbangai|namba-walk|mio\b",
    ),
    (
        "交通・車站・機場・港",
        r"駅$|車站|站$|空港|機場|港$|碼頭|埠頭|高速船|遊覽船|渡輪|郵輪|乘船|休息站|道の駅|道之驛|服務區|轉運站|巴士站|巴士中心|バスターミナル|纜車站|索道|電車|新幹線|鐵道|レンタサイクル|crosta|海芝浦|下灘|大三東|鐮倉高校前|新富士（靜岡）|日吉（京都）|榮町（愛知）|station|ステーション|airport|port|pier|dock|ferry|terminal|bus|jr |metro|subway|train|roundhouse|cable|hotaluna|expressway|rest area|sta\.$",
    ),
    (
        "自然風景・公園・展望",
        r"(市|町|村|區|区)$|^東京都$|^北海道$|自由之丘|神樂坂|巢鴨|藏前|丸之內|有楽町|北浜|谷町|龜有|沼津|大船|朝里|穴水",
    ),
]

COMPILED_RULES = [(cat, re.compile(pat, re.IGNORECASE)) for cat, pat in CATEGORY_RULES]


def classify_place(title: str, note: str) -> str:
    text = f"{title} {note}".strip()
    for cat, regex in COMPILED_RULES:
        if regex.search(text):
            return cat
    return "其他待分類"


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _row_has_text(r: dict) -> bool:
    return any(isinstance(v, str) and v.strip() for k, v in r.items() if k is not None)


def _is_pkzip(path: Path) -> bool:
    try:
        with open(path, "rb") as f:
            return f.read(2) == b"PK"
    except OSError:
        return False


def _read_takeout_rows(path: Path, source: str, use_alt_cols: bool = False) -> list[dict]:
    out = []
    if not path.exists() or _is_pkzip(path):
        return out
    with open(path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if not _row_has_text(r):
                continue
            if use_alt_cols:
                title = (r.get("標題") or r.get("地點名稱") or "").strip() if source == "extra" else (r.get("地點名稱") or r.get("標題") or "").strip()
                url = (r.get("網址") or r.get("Google Maps 連結") or "").strip() if source == "extra" else (r.get("Google Maps 連結") or r.get("網址") or "").strip()
                lat_raw = (r.get("緯度") or "").strip()
                lng_raw = (r.get("經度") or "").strip()
                custom_cat = (r.get("自訂分類") or "").strip()
            else:
                title = (r.get("標題") or "").strip()
                url = (r.get("網址") or "").strip()
                lat_raw = ""
                lng_raw = ""
                custom_cat = ""
            if not title and not url and not (lat_raw and lng_raw):
                continue
            out.append({
                "source": source,
                "title": title,
                "note": (r.get("筆記") or "").strip(),
                "url": url,
                "lat_raw": lat_raw,
                "lng_raw": lng_raw,
                "custom_cat": custom_cat,
            })
    return out


def load_source_entries() -> list[dict]:
    entries = []
    # 1. Primary Takeout CSV
    entries.extend(_read_takeout_rows(INPUT_CSV, "takeout", use_alt_cols=False))

    # 1b. Regional Takeout lists beside INPUT_CSV (pseudo-.zip CSV exports)
    if os.environ.get("JAPAN_MAP_INCLUDE_REGIONAL", "1") != "0" and INPUT_CSV.parent.exists():
        for name in REGIONAL_LIST_NAMES:
            reg_path = INPUT_CSV.parent / name
            if reg_path.exists() and reg_path.resolve() != INPUT_CSV.resolve():
                entries.extend(_read_takeout_rows(reg_path, "extra", use_alt_cols=False))

    # 2. Optional extra Takeout CSVs/pseudo-zips in data/extra_lists/
    if EXTRA_LISTS_DIR.exists():
        extra_paths = sorted(
            [p for p in EXTRA_LISTS_DIR.iterdir() if p.is_file() and p.suffix.lower() in (".csv", ".zip")],
            key=lambda p: p.name,
        )
        for csv_path in extra_paths:
            entries.extend(_read_takeout_rows(csv_path, "extra", use_alt_cols=True))

    # 3. Optional manual / community places in data/custom_places.csv
    entries.extend(_read_takeout_rows(CUSTOM_CSV, "custom", use_alt_cols=True))
    return entries


def main():
    prefs = load_prefecture_polygons()
    osm_data = {}
    if OSM_ENRICH_PATH.exists():
        try:
            osm_data = json.loads(OSM_ENRICH_PATH.read_text(encoding="utf-8"))
        except Exception:
            osm_data = {}

    raw_entries = load_source_entries()

    records = []
    excluded_counts = Counter()
    seen_keys = set()
    used_ids = set()
    dup_skipped = 0
    custom_added = 0
    extra_added = 0
    osm_reclassified = 0

    for item in raw_entries:
        title = item["title"]
        note = item["note"]
        url = item["url"]
        lat, lng, ftid = extract_coords(url)
        if item["lat_raw"] and item["lng_raw"]:
            try:
                lat = round(float(item["lat_raw"]), 6)
                lng = round(float(item["lng_raw"]), 6)
            except ValueError:
                pass
        if not url and lat is not None and lng is not None:
            url = f"https://www.google.com/maps/search/?api=1&query={lat},{lng}"

        stable_id, canon_key = make_stable_id(ftid, url, title, lat, lng)
        if canon_key in seen_keys:
            dup_skipped += 1
            continue
        seen_keys.add(canon_key)
        while stable_id in used_ids:
            stable_id += 1
        used_ids.add(stable_id)

        if lat is not None and lng is not None:
            pref, region = locate_prefecture(lat, lng, prefs, title)
        else:
            pref, region = "待補座標", "待補座標"
        if region in EXCLUDED_REGIONS:
            excluded_counts[region] += 1
            continue

        osm_rec = osm_data.get(str(stable_id)) or {}
        if item["custom_cat"]:
            cat = item["custom_cat"]
        else:
            cat = classify_place(title, note)
            if cat == "其他待分類" and osm_rec.get("osm_cat"):
                cat = osm_rec["osm_cat"]
                osm_reclassified += 1

        if item["source"] == "custom":
            custom_added += 1
        elif item["source"] == "extra":
            extra_added += 1

        raw_wc = str(osm_rec.get("wc", "")).strip().lower()
        norm_wc = "yes" if raw_wc == "designated" else (raw_wc if raw_wc in ("yes", "limited", "no") else "")
        raw_vg = str(osm_rec.get("vg", "")).strip().lower()
        norm_vg = raw_vg if raw_vg in ("yes", "vegan", "only") else ""
        raw_hl = str(osm_rec.get("hl", "")).strip().lower()
        norm_hl = "yes" if raw_hl in ("yes", "only") else ""
        raw_ch = str(osm_rec.get("ch", "")).strip().lower()
        norm_ch = "yes" if raw_ch == "yes" else ""

        records.append(
            {
                "id": stable_id,
                "title": title,
                "region": region,
                "prefecture": pref,
                "category": cat,
                "lat": lat,
                "lng": lng,
                "note": note,
                "url": url,
                "ftid": ftid,
                "dup_title": False,
                "near_dup": False,
                "ja": osm_rec.get("ja", ""),
                "cu": osm_rec.get("cu", ""),
                "oh": osm_rec.get("oh", ""),
                "ph": osm_rec.get("ph", ""),
                "ws": osm_rec.get("ws", ""),
                "im": osm_rec.get("im", ""),
                "wc": norm_wc,
                "vg": norm_vg,
                "hl": norm_hl,
                "ch": norm_ch,
            }
        )

    title_counts = Counter(rec["title"].lower() for rec in records if rec["title"])
    for rec in records:
        rec["dup_title"] = bool(rec["title"] and title_counts[rec["title"].lower()] > 1)

    # Detect spatial near-duplicates (< 20m) using grid buckets
    grid = {}
    for rec in records:
        if rec["lat"] is None:
            continue
        gx = int(rec["lat"] * 1000)
        gy = int(rec["lng"] * 1000)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for other in grid.get((gx + dx, gy + dy), ()):
                    if haversine_m(rec["lat"], rec["lng"], other["lat"], other["lng"]) < 20.0:
                        rec["near_dup"] = True
                        other["near_dup"] = True
        grid.setdefault((gx, gy), []).append(rec)

    # Write UTF-8-SIG CSV for Excel / Google Sheets / Notion
    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_CSV, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "編號",
                "地點名稱",
                "日文原名(OSM)",
                "區域",
                "都道府縣",
                "自動分類",
                "料理細項(OSM)",
                "營業時間(OSM)",
                "電話(OSM)",
                "官方網站(OSM)",
                "開源照片(Wikimedia)",
                "緯度",
                "經度",
                "筆記",
                "疑似重複",
                "Google Maps 連結",
            ]
        )
        for rec in records:
            dup_flag = "同名" if rec["dup_title"] else ("極近重複" if rec["near_dup"] else "")
            if rec["dup_title"] and rec["near_dup"]:
                dup_flag = "同名+極近"
            writer.writerow(
                [
                    rec["id"],
                    rec["title"],
                    rec["ja"],
                    rec["region"],
                    rec["prefecture"],
                    rec["category"],
                    rec["cu"],
                    rec["oh"],
                    rec["ph"],
                    rec["ws"],
                    rec["im"],
                    rec["lat"],
                    rec["lng"],
                    rec["note"],
                    dup_flag,
                    rec["url"],
                ]
            )

    # Write compact JS dataset for Web App
    web_records = []
    for rec in records:
        if rec["lat"] is None:
            continue
        item = {
            "id": rec["id"],
            "t": rec["title"],
            "r": rec["region"],
            "p": rec["prefecture"],
            "c": rec["category"],
            "la": rec["lat"],
            "ln": rec["lng"],
            "n": rec["note"],
            "u": rec["url"],
            "d": (1 if rec["dup_title"] else 0) | (2 if rec["near_dup"] else 0),
        }
        for k in ("ja", "cu", "oh", "ph", "ws", "im", "wc", "vg", "hl", "ch"):
            if rec.get(k):
                item[k] = rec[k]
        web_records.append(item)

    OUT_MASTER.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_MASTER, "w", encoding="utf-8") as f:
        json.dump(web_records, f, ensure_ascii=False, separators=(",", ":"))

    if "--legacy-js" in os.sys.argv:
        OUT_JS.parent.mkdir(parents=True, exist_ok=True)
        with open(OUT_JS, "w", encoding="utf-8") as f:
            f.write("window.JAPAN_PLACES = ")
            json.dump(web_records, f, ensure_ascii=False, separators=(",", ":"))
            f.write(";\n")
    else:
        print("Wrote data/places_master.json (run `node scripts/pack_places_shards.mjs` to emit sharded web/places_data.js).", flush=True)

    summary = {
        "raw_total": len(raw_entries),
        "dedup_skipped": dup_skipped,
        "custom_places_added": custom_added,
        "extra_lists_added": extra_added,
        "excluded_non_japan": sum(excluded_counts.values()),
        "excluded_by_region": excluded_counts.most_common(),
        "total": len(records),
        "geocoded": sum(1 for r in records if r["lat"] is not None),
        "prefectures_covered": len({r["prefecture"] for r in records if r["lat"] is not None}),
        "osm_reclassified": osm_reclassified,
        "osm_with_hours": sum(1 for r in records if r["oh"]),
        "osm_with_website": sum(1 for r in records if r["ws"]),
        "osm_with_phone": sum(1 for r in records if r["ph"]),
        "osm_with_cuisine": sum(1 for r in records if r["cu"]),
        "osm_with_photo": sum(1 for r in records if r["im"]),
        "osm_with_wc": sum(1 for r in records if r["wc"]),
        "osm_with_vg": sum(1 for r in records if r["vg"]),
        "osm_with_hl": sum(1 for r in records if r["hl"]),
        "osm_with_ch": sum(1 for r in records if r["ch"]),
        "osm_any_detail": sum(1 for r in records if any(r[k] for k in ("oh", "ws", "ph", "cu", "im"))),
        "by_region": Counter(r["region"] for r in records).most_common(),
        "by_prefecture": Counter(r["prefecture"] for r in records).most_common(),
        "by_category": Counter(r["category"] for r in records).most_common(),
        "dup_title_rows": sum(1 for r in records if r["dup_title"]),
        "near_dup_rows": sum(1 for r in records if r["near_dup"]),
        "with_notes": sum(1 for r in records if r["note"]),
    }
    with open(OUT_SUMMARY, "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
