import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
OUT_JS = BASE_DIR / "web" / "pilgrimage_data.js"
CACHE_JSON = BASE_DIR / "data" / "pilgrimage_commons_cache.json"

UA = "JPGOJapanMap/1.0 (https://github.com/JOHN-261204/jpgo-japan-map; open-source-travel-map)"

# 100% Open-Source real-world landmark coordinates (ODbL / CC0 factual geography)
# paired with Wikimedia Commons API photo lookup (CC BY / CC BY-SA / Public Domain).
WORKS = [
    {
        "id": 328609,
        "title": "孤獨搖滾！",
        "jp": "ぼっち・ざ・ろっく！",
        "area": "下北澤・江之島",
        "color": "#f472b6",
        "alias": "孤独摇滚 bocchi the rock ぼっち 結束樂團",
        "points": [
            {"id": "btr-shelter", "cn": "下北澤 SHELTER（STARRY 原型）", "name": "下北沢SHELTER", "ep": "EP 1", "scene": "結束樂團駐唱 Live House 原型", "lat": 35.66126, "lng": 139.66838, "q": "Shimokitazawa"},
            {"id": "btr-station", "cn": "下北澤車站東口", "name": "下北沢駅", "ep": "EP 1", "scene": "小孤獨與虹夏初次相遇與集合地", "lat": 35.66155, "lng": 139.66698, "q": "Shimo-Kitazawa Station"},
            {"id": "btr-honda", "cn": "本多劇場前廣場", "name": "本多劇場", "ep": "EP 2", "scene": "下北澤街頭日常場景", "lat": 35.66163, "lng": 139.66810, "q": "Honda Gekijo"},
            {"id": "btr-viillage", "cn": "Village Vanguard 下北澤店", "name": "ヴィレッジヴァンガード下北沢店", "ep": "EP 4", "scene": "樂團成員逛街拍照熱點", "lat": 35.66182, "lng": 139.66801, "q": "Shimokitazawa street"},
            {"id": "btr-katase", "cn": "片瀨江之島車站", "name": "片瀬江ノ島駅", "ep": "EP 9", "scene": "結束樂團暑假江之島出遊抵達站", "lat": 35.30878, "lng": 139.48367, "q": "Katase-Enoshima Station"},
            {"id": "btr-benzaiten", "cn": "江之島弁財天仲見世通", "name": "江の島弁財天仲見世通り", "ep": "EP 9", "scene": "吃章魚仙貝與參道散步", "lat": 35.30106, "lng": 139.48042, "q": "Enoshima Benzaiten Nakamise"},
            {"id": "btr-escar", "cn": "江島神社・江之島電扶梯", "name": "江島神社", "ep": "EP 9", "scene": "小孤獨體力透支搭乘電扶梯與參拜", "lat": 35.30028, "lng": 139.47989, "q": "Enoshima Shrine"},
            {"id": "btr-seacandle", "cn": "江之島展望燈塔 Sea Candle", "name": "江の島シーキャンドル", "ep": "EP 9", "scene": "老鷹叼走仙貝與眺望湘南海景", "lat": 35.29972, "lng": 139.47858, "q": "Enoshima Sea Candle"},
        ],
    },
    {
        "id": 160209,
        "title": "你的名字。",
        "jp": "君の名は。",
        "area": "新宿・飛驒高山",
        "color": "#38bdf8",
        "alias": "君の名は your name 新海誠",
        "points": [
            {"id": "yn-suga", "cn": "須賀神社男坂階梯", "name": "須賀神社 男坂", "ep": "電影終幕", "scene": "瀧與三葉擦身回眸的經典紅色欄杆階梯", "lat": 35.68524, "lng": 139.72245, "q": "Suga Shrine Shinjuku"},
            {"id": "yn-shinanomachi", "cn": "信濃町站前步陸橋", "name": "信濃町駅前歩道橋", "ep": "電影中段", "scene": "瀧打電話給三葉與眺望夕陽的天橋", "lat": 35.67984, "lng": 139.72041, "q": "Shinanomachi Station"},
            {"id": "yn-nac", "cn": "國立新美術館", "name": "国立新美術館", "ep": "電影前段", "scene": "瀧與奧寺前輩約會的圓形空中餐廳", "lat": 35.66529, "lng": 139.72637, "q": "National Art Center Tokyo"},
            {"id": "yn-furukawa", "cn": "飛驒古川車站", "name": "飛騨古川駅", "ep": "電影中段", "scene": "瀧前往飛驒尋找三葉抵達的車站跨線橋", "lat": 36.23675, "lng": 137.18956, "q": "Hida-Furukawa Station"},
            {"id": "yn-ketawakamiya", "cn": "氣多若宮神社", "name": "気多若宮神社", "ep": "電影中段", "scene": "尋找糸守線索時的參道階梯原型之一", "lat": 36.24286, "lng": 137.19652, "q": "Keta Wakamiya Shrine"},
            {"id": "yn-suwa", "cn": "諏訪湖立石公園", "name": "立石公園（諏訪湖）", "ep": "電影高潮", "scene": "俯瞰糸守湖黃昏美景的靈感地", "lat": 36.05396, "lng": 138.12867, "q": "Lake Suwa Tateishi Park"},
        ],
    },
    {
        "id": 362577,
        "title": "鈴芽之旅",
        "jp": "すずめの戸締まり",
        "area": "九州・神戶・東京",
        "color": "#60a5fa",
        "alias": "铃芽之旅 すずめ suzume 新海誠",
        "points": [
            {"id": "sz-oita", "cn": "舊豐後森機關庫", "name": "旧豊後森機関庫", "ep": "開篇印象", "scene": "九州廢墟扇形車庫巡禮名所", "lat": 33.28095, "lng": 131.15742, "q": "Bungo-Mori Roundhouse"},
            {"id": "sz-yawatahama", "cn": "八幡濱港渡輪碼頭", "name": "八幡浜港フェリーターミナル", "ep": "電影前段", "scene": "鈴芽與椅子搭渡輪登陸四國", "lat": 33.45736, "lng": 132.41925, "q": "Yawatahama Port"},
            {"id": "sz-shin-kobe", "cn": "新神戶車站", "name": "新神戸駅", "ep": "電影中段", "scene": "神戶夜晚停靠與前往露美酒館", "lat": 34.70655, "lng": 135.19594, "q": "Shin-Kobe Station"},
            {"id": "sz-hijiribashi", "cn": "御茶之水・聖橋", "name": "聖橋（御茶ノ水）", "ep": "電影中後段", "scene": "東京上空蚯蚓現身、鈴芽縱身躍下的拱橋", "lat": 35.69978, "lng": 139.76547, "q": "Hijiribashi"},
            {"id": "sz-orikasa", "cn": "織笠車站", "name": "織笠駅", "ep": "電影後段", "scene": "三陸鐵道沿海小站與故鄉記憶", "lat": 39.44914, "lng": 141.96472, "q": "Orikasa Station"},
        ],
    },
    {
        "id": 269235,
        "title": "天氣之子",
        "jp": "天気の子",
        "area": "新宿・代代木",
        "color": "#22d3ee",
        "alias": "天气之子 天気の子 weathering with you",
        "points": [
            {"id": "wwy-yoyogi", "cn": "代代木會館舊址（代代木車站前）", "name": "代々木駅前", "ep": "電影主舞台", "scene": "屋頂廢棄鳥居與陽菜祈禱放晴之地", "lat": 35.68306, "lng": 139.70204, "q": "Yoyogi Station"},
            {"id": "wwy-koenji", "cn": "高圓寺・氣象神社（冰川神社）", "name": "気象神社（高円寺氷川神社）", "ep": "電影中段", "scene": "全日本唯一氣象神社與晴天娃娃繪馬", "lat": 35.70422, "lng": 139.65083, "q": "Koenji Hikawa Shrine"},
            {"id": "wwy-nozakizaka", "cn": "田端車站南口坂道", "name": "田端駅南口", "ep": "電影後段", "scene": "帆高與陽菜重逢的經典斜坡", "lat": 35.73715, "lng": 139.76186, "q": "Tabata Station"},
            {"id": "wwy-odaiba", "cn": "台場海濱公園", "name": "お台場海浜公園", "ep": "電影前段", "scene": "晴女委託讓跳蚤市場放晴的海濱", "lat": 35.62972, "lng": 139.77608, "q": "Odaiba Marine Park"},
            {"id": "wwy-roppongi", "cn": "六本木之丘展望台 Sky Deck", "name": "六本木ヒルズ展望台", "ep": "電影中段", "scene": "煙火大會放晴委託的高空屋頂", "lat": 35.66046, "lng": 139.72925, "q": "Roppongi Hills Mori Tower"},
        ],
    },
    {
        "id": 115908,
        "title": "吹響吧！上低音號",
        "jp": "響け！ユーフォニアム",
        "area": "京都・宇治",
        "color": "#06b6d4",
        "alias": "吹响吧 上低音号 ユーフォニアム euphonium 京阿尼",
        "points": [
            {"id": "eu-ujibridge", "cn": "宇治橋西詰", "name": "宇治橋", "ep": "EP 1 / 全劇", "scene": "久美子奔跑吶喊「想吹得更好！」的名場面", "lat": 34.89265, "lng": 135.80586, "q": "Uji Bridge"},
            {"id": "eu-bench", "cn": "宇治川畔・久美子長椅", "name": "あじろぎの道（久美子ベンチ）", "ep": "全劇常駐", "scene": "久美子與麗奈、秀一談心的河畔長椅", "lat": 34.88954, "lng": 135.80823, "q": "Byodoin"},
            {"id": "eu-daikichiyama", "cn": "大吉山展望台（佛德山）", "name": "大吉山展望台", "ep": "EP 8", "scene": "久美子與麗奈夜登大吉山合奏的絕美夜景", "lat": 34.89275, "lng": 135.81525, "q": "Mount Daikichi Uji"},
            {"id": "eu-ujishrine", "cn": "宇治神社與朝霧橋", "name": "宇治神社・朝霧橋", "ep": "OP / EP 8", "scene": "縣祭夜晚與朱紅朝霧橋", "lat": 34.89114, "lng": 135.81124, "q": "Asagiri Bridge Uji"},
            {"id": "eu-keihan-uji", "cn": "京阪宇治車站", "name": "京阪宇治駅", "ep": "EP 1", "scene": "通學日常與圓弧水泥建築車站", "lat": 34.89428, "lng": 135.80694, "q": "Keihan Uji Station"},
            {"id": "eu-rokujizo", "cn": "京阪六地藏車站", "name": "六地蔵駅", "ep": "EP 1", "scene": "北宇治高中通學轉乘站", "lat": 34.93242, "lng": 135.79372, "q": "Rokujizo Station"},
        ],
    },
    {
        "id": 207195,
        "title": "搖曳露營△",
        "jp": "ゆるキャン△",
        "area": "山梨・富士山",
        "color": "#f59e0b",
        "alias": "摇曳露营 ゆるキャン yuru camp laid-back camp",
        "points": [
            {"id": "yc-koan", "cn": "浩庵露營場（本栖湖）", "name": "浩庵キャンプ場", "ep": "EP 1", "scene": "撫子與凜初遇、日圓千圓鈔富士山倒影地", "lat": 35.47306, "lng": 138.57461, "q": "Lake Motosu Mount Fuji"},
            {"id": "yc-fumotoppara", "cn": "ふもとっぱら露營場", "name": "ふもとっぱら", "ep": "EP 2-3", "scene": "富士山正對面超遼闊草原露營與坦坦鍋", "lat": 35.39975, "lng": 138.56242, "q": "Fumotoppara"},
            {"id": "yc-hottarakashi", "cn": "ほったらかし溫泉", "name": "ほったらかし温泉", "ep": "EP 4-5", "scene": "野活社泡日出露天溫泉吃炸溫泉蛋", "lat": 35.70261, "lng": 138.66017, "q": "Fuefuki Yamanashi"},
            {"id": "yc-minobu", "cn": "身延車站與站前商店街", "name": "身延駅", "ep": "EP 1 / 全劇", "scene": "買榮昇堂炸饅頭的溫暖小鎮車站", "lat": 35.36703, "lng": 138.44961, "q": "Minobu Station"},
            {"id": "yc-shibireko", "cn": "四尾連湖（水明莊）", "name": "四尾連湖", "ep": "EP 6-7", "scene": "紅葉環繞的神秘山中湖泊烤肉露營", "lat": 35.53056, "lng": 138.51861, "q": "Lake Shibire"},
        ],
    },
    {
        "id": 464376,
        "title": "敗北女角太多了！",
        "jp": "負けヒロインが多すぎる！",
        "area": "愛知・豐橋",
        "color": "#fb7185",
        "alias": "败犬女主太多了 負けヒロイン makeine マケイン",
        "points": [
            {"id": "mk-toyohashi", "cn": "豐橋車站（東西自由通路）", "name": "豊橋駅", "ep": "EP 1 / 全劇", "scene": "八奈見與溫水放學常經過的核心舞台", "lat": 34.76292, "lng": 137.38194, "q": "Toyohashi Station"},
            {"id": "mk-seibundo", "cn": "精文館書店 豐橋本店", "name": "精文館書店 本店", "ep": "EP 1", "scene": "溫水逛輕小說的百年老字號大書店", "lat": 34.76468, "lng": 137.38552, "q": "Toyohashi tram"},
            {"id": "mk-suijo", "cn": "豐橋水上大樓商店街", "name": "水上ビル", "ep": "OP / EP 2", "scene": "蓋在暗渠上的復古昭和商店街", "lat": 34.76064, "lng": 137.38522, "q": "Toyohashi"},
            {"id": "mk-nonhoi", "cn": "豐橋綜合動植物公園（Nonhoi Park）", "name": "のんほいパーク", "ep": "EP 9", "scene": "社團出遊與植物園溫室場景", "lat": 34.72194, "lng": 137.43250, "q": "Toyohashi Zoo and Botanical Park"},
            {"id": "mk-michinoeki", "cn": "道之驛 Toyohashi", "name": "道の駅とよはし", "ep": "EP 6", "scene": "品嚐豐橋在地美食與伴手禮", "lat": 34.69611, "lng": 137.41972, "q": "Toyohashi"},
        ],
    },
    {
        "id": 240038,
        "title": "青春豬頭少年",
        "jp": "青春ブタ野郎シリーズ",
        "area": "江之島・藤澤",
        "color": "#818cf8",
        "alias": "青春猪头少年 青ブタ aobuta bunny girl senpai",
        "points": [
            {"id": "ab-shichirigahama", "cn": "七里濱車站與海灘", "name": "七里ヶ浜駅・七里ヶ浜海岸", "ep": "OP / 全劇", "scene": "峰原高中通學站與麻衣學姊海邊散步", "lat": 35.30633, "lng": 139.51019, "q": "Shichirigahama Station"},
            {"id": "ab-fujisawa", "cn": "藤澤車站北口天橋", "name": "藤沢駅", "ep": "EP 1", "scene": "咲太與麻衣日常搭車轉乘地", "lat": 35.33883, "lng": 139.48739, "q": "Fujisawa Station"},
            {"id": "ab-gosho", "cn": "御所見公園（雙葉理央公園）", "name": "御所ヶ谷公園", "ep": "EP 2", "scene": "踢屁股與促膝長談的街角公園區域", "lat": 35.34361, "lng": 139.48417, "q": "Fujisawa Kanagawa"},
            {"id": "ab-enosui", "cn": "新江之島水族館", "name": "新江ノ島水族館", "ep": "EP 6 / 劇場版", "scene": "水母水槽前浪漫約會場景", "lat": 35.30956, "lng": 139.48019, "q": "Enoshima Aquarium"},
            {"id": "ab-enoshima-shrine", "cn": "江島神社邊津宮", "name": "江島神社 辺津宮", "ep": "EP 6", "scene": "江之島約會參拜場景", "lat": 35.30056, "lng": 139.48011, "q": "Enoshima Shrine"},
        ],
    },
    {
        "id": 1608,
        "title": "灌籃高手",
        "jp": "SLAM DUNK",
        "area": "鎌倉・湘南",
        "color": "#ef4444",
        "alias": "灌篮高手 スラムダンク slam dunk 櫻木花道",
        "points": [
            {"id": "sd-crossing", "cn": "鎌倉高校前駅 1號平交道", "name": "鎌倉高校前駅1号踏切", "ep": "OP 經典", "scene": "櫻木花道與晴子隔著江之電揮手的傳奇平交道", "lat": 35.30672, "lng": 139.50205, "q": "Kamakurakokomae Station"},
            {"id": "sd-station", "cn": "江之電 鎌倉高校前車站", "name": "鎌倉高校前駅", "ep": "OP / 陵南戰", "scene": "緊鄰相模灣海景的陵南高校最近站", "lat": 35.30669, "lng": 139.50053, "q": "Kamakurakokomae Station"},
            {"id": "sd-kugenuma", "cn": "鵠沼海岸（湘南海灘）", "name": "鵠沼海岸", "ep": "全劇終幕", "scene": "流川楓騎單車與櫻木復健讀信的海灘", "lat": 35.31444, "lng": 139.47139, "q": "Kugenuma Coast"},
            {"id": "sd-akiba", "cn": "平塚綜合體育館", "name": "トッケイセキュリティ平塚総合体育館", "ep": "縣大賽", "scene": "神奈川縣大賽激戰場館原型", "lat": 35.33972, "lng": 139.34917, "q": "Hiratsuka"},
        ],
    },
    {
        "id": 27364,
        "title": "冰菓",
        "jp": "氷菓",
        "area": "岐阜・飛驒高山",
        "color": "#34d399",
        "alias": "氷菓 hyouka 折木奉太郎 千反田愛瑠 京阿尼",
        "points": [
            {"id": "hk-hidakoko", "cn": "斐太高校（神山高校原型）", "name": "岐阜県立斐太高等学校", "ep": "全劇主舞台", "scene": "古典部所在的神山高校外觀原型（校外遠眺）", "lat": 36.15361, "lng": 137.25889, "q": "Takayama Gifu"},
            {"id": "hk-kajibashi", "cn": "宮川・鍛冶橋", "name": "鍛冶橋（宮川）", "ep": "OP / 全劇", "scene": "宮川朝市旁古典部常走過的朱欄橋樑", "lat": 36.14264, "lng": 137.25772, "q": "Kajibashi Takayama"},
            {"id": "hk-bagpipe", "cn": "喫茶 Bagpipe（パイナップルサンド原型）", "name": "バグパイプ", "ep": "EP 2", "scene": "奉太郎與愛瑠推理談話的復古咖啡廳", "lat": 36.14197, "lng": 137.25836, "q": "Sanmachi Suji Takayama"},
            {"id": "hk-hiejinja", "cn": "飛驒山王宮 日枝神社", "name": "日枝神社（高山市）", "ep": "EP 20", "scene": "荒楠神社新年初詣原型地", "lat": 36.13389, "lng": 137.26083, "q": "Hie Shrine Takayama"},
            {"id": "hk-minashi", "cn": "飛驒一宮水無神社", "name": "飛騨一宮水無神社", "ep": "EP 22 最終話", "scene": "雛祭活人偶遊行與櫻花飄落名場面", "lat": 36.08889, "lng": 137.24861, "q": "Minashi Shrine"},
        ],
    },
    {
        "id": 364450,
        "title": "莉可麗絲",
        "jp": "リコリス・リコイル",
        "area": "東京・墨田押上",
        "color": "#e11d48",
        "alias": "莉可丽丝 lycoris recoil リコリス 千束 瀧奈",
        "points": [
            {"id": "lr-kinshicho", "cn": "錦糸公園", "name": "錦糸公園", "ep": "OP / EP 3", "scene": "千束與瀧奈互踢屁股與眺望晴空塔的公園", "lat": 35.69944, "lng": 139.81528, "q": "Kinshi Park"},
            {"id": "lr-sumida-aq", "cn": "墨田水族館（晴空塔內）", "name": "すみだ水族館", "ep": "EP 4", "scene": "經典「花園鰻～（チンアナゴ〜）」名場面", "lat": 35.71006, "lng": 139.81070, "q": "Tokyo Skytree"},
            {"id": "lr-sumidapark", "cn": "隅田公園・水上巴士棧橋", "name": "隅田公園", "ep": "EP 1 / ED", "scene": "淺草河岸散步與晴空塔夜景", "lat": 35.71289, "lng": 139.80217, "q": "Sumida Park"},
            {"id": "lr-oshiage", "cn": "押上車站周邊下町街道", "name": "押上駅周辺", "ep": "全劇", "scene": "喫茶 LycoReco 所在的墨田下町日常街區", "lat": 35.71056, "lng": 139.81333, "q": "Oshiage Station"},
        ],
    },
    {
        "id": 294993,
        "title": "咒術迴戰",
        "jp": "呪術廻戦",
        "area": "澀谷・新宿・京都",
        "color": "#a855f7",
        "alias": "咒术回战 呪術廻戦 jujutsu kaisen 澀谷事變",
        "points": [
            {"id": "jjk-scramble", "cn": "澀谷站前十字路口", "name": "渋谷スクランブル交差点", "ep": "澀谷事變篇", "scene": "帳降臨澀谷的核心舞台", "lat": 35.65950, "lng": 139.70050, "q": "Shibuya Crossing"},
            {"id": "jjk-hikarie", "cn": "澀谷 Hikarie 與副都心線月台", "name": "渋谷ヒカリエ・渋谷駅", "ep": "澀谷事變篇", "scene": "五條悟激戰與獄門疆封印地下月台", "lat": 35.65903, "lng": 139.70364, "q": "Shibuya Hikarie"},
            {"id": "jjk-harajuku", "cn": "原宿竹下通入口", "name": "原宿駅・竹下通り", "ep": "EP 3", "scene": "釘崎野薔薇初次登場逛街處", "lat": 35.67156, "lng": 139.70311, "q": "Takeshita Street"},
            {"id": "jjk-shinjuku", "cn": "新宿歌舞伎町一番街", "name": "歌舞伎町一番街", "ep": "劇場版 0", "scene": "百鬼夜行新宿決戰舞台", "lat": 35.69397, "lng": 139.70153, "q": "Kabukicho"},
            {"id": "jjk-yasaka", "cn": "京都・八坂塔（法觀寺）", "name": "法観寺（八坂の塔）", "ep": "懷玉・玉折 / 劇場版", "scene": "京都咒術高專周邊古都街景", "lat": 34.99858, "lng": 135.77933, "q": "Hokan-ji Kyoto"},
        ],
    },
    {
        "id": 386809,
        "title": "我推的孩子",
        "jp": "【推しの子】",
        "area": "東京・高千穗",
        "color": "#ec4899",
        "alias": "推しの子 oshi no ko 高千穗",
        "points": [
            {"id": "onk-takachiho-gorge", "cn": "高千穗峽・真名井瀑布", "name": "高千穂峡・真名井の滝", "ep": "第2季 宮崎篇", "scene": "阿奎亞與露比故鄉重返宮崎 MV 拍攝地", "lat": 32.70167, "lng": 131.30056, "q": "Takachiho Gorge"},
            {"id": "onk-amanoiwato", "cn": "天岩戶神社・天安河原", "name": "天岩戸神社・天安河原", "ep": "第2季 宮崎篇", "scene": "神秘洞窟堆石祈願與前世因緣舞台", "lat": 32.73361, "lng": 131.35028, "q": "Amano Iwato Shrine"},
            {"id": "onk-takachiho-shrine", "cn": "高千穗神社", "name": "高千穂神社", "ep": "第2季 宮崎篇", "scene": "杉木參道與夜神樂聖地", "lat": 32.70667, "lng": 131.30222, "q": "Takachiho Shrine"},
            {"id": "onk-kunimigaoka", "cn": "國見之丘展望台", "name": "国見ヶ丘", "ep": "第2季 宮崎篇", "scene": "雲海與神話山巒全景展望台", "lat": 32.72889, "lng": 131.27222, "q": "Takachiho Miyazaki"},
            {"id": "onk-nakameguro", "cn": "中目黑・目黑川櫻並木鄉乃橋", "name": "目黒川（中目黒）", "ep": "第1季", "scene": "演藝圈日常與河畔步道取景地", "lat": 35.64431, "lng": 139.69914, "q": "Meguro River Nakameguro"},
        ],
    },
    {
        "id": 252655,
        "title": "佐賀偶像是傳奇",
        "jp": "ゾンビランドサガ",
        "area": "佐賀・唐津",
        "color": "#f97316",
        "alias": "佐贺偶像是传奇 ゾンビランドサガ zombieland saga 法蘭秀秀",
        "points": [
            {"id": "zls-rekimin", "cn": "唐津市歷史民俗資料館（洋館原型）", "name": "旧三菱合資会社唐津支店本館", "ep": "全劇基地", "scene": "法蘭秀秀居住練習的濱海紅磚洋館", "lat": 33.45722, "lng": 129.97889, "q": "Karatsu Castle"},
            {"id": "zls-karatsu-castle", "cn": "唐津城", "name": "唐津城", "ep": "OP / EP 2", "scene": "俯瞰唐津灣與松原的地標天守閣", "lat": 33.45361, "lng": 129.97806, "q": "Karatsu Castle"},
            {"id": "zls-karatsu-sta", "cn": "JR 唐津車站與站前廣場", "name": "唐津駅", "ep": "EP 3", "scene": "法蘭秀秀快閃街頭游擊演唱會舞台", "lat": 33.44639, "lng": 129.96833, "q": "Karatsu Station"},
            {"id": "zls-arpino", "cn": "唐津市ふるさと會館 アルピノ", "name": "ふるさと会館アルピノ", "ep": "EP 12 最終話", "scene": "暴風雪中重返舞台的感動演唱會會場", "lat": 33.44694, "lng": 129.96944, "q": "Karatsu Station"},
            {"id": "zls-ureshino", "cn": "嬉野溫泉・公眾浴場 シーボルトの湯", "name": "シーボルトの湯（嬉野温泉）", "ep": "EP 4", "scene": "溫泉保養與足湯巡禮名所", "lat": 33.09667, "lng": 129.98528, "q": "Ureshino Onsen"},
            {"id": "zls-yutoku", "cn": "祐德稻荷神社", "name": "祐徳稲荷神社", "ep": "第2季", "scene": "日本三大稻荷之一的壯觀懸造朱紅本殿", "lat": 33.07361, "lng": 130.10778, "q": "Yutoku Inari Shrine"},
        ],
    },
    {
        "id": 1424,
        "title": "輕音少女 K-ON!",
        "jp": "けいおん！",
        "area": "京都・滋賀豐鄉",
        "color": "#fbbf24",
        "alias": "轻音少女 けいおん k-on 放學後Tea Time 京阿尼",
        "points": [
            {"id": "kon-toyosato", "cn": "豐鄉小學校舊校舍群（櫻丘高中原型）", "name": "豊郷小学校旧校舎群", "ep": "全劇主舞台", "scene": "兔龜欄杆階梯與三樓輕音部社辦下午茶聖地", "lat": 35.20361, "lng": 136.23250, "q": "Toyosato Elementary School"},
            {"id": "kon-kamogawa", "cn": "鴨川三角洲（出町柳跳烏龜）", "name": "鴨川デルタ（飛び石）", "ep": "OP 經典", "scene": "四人在鴨川跳石頭跑過河面的經典畫面", "lat": 35.02972, "lng": 135.77194, "q": "Kamogawa Delta"},
            {"id": "kon-nanzenji", "cn": "南禪寺・水路閣", "name": "南禅寺 水路閣", "ep": "OP", "scene": "紅磚羅馬拱橋水道下拍照名場面", "lat": 35.01106, "lng": 135.79450, "q": "Nanzen-ji Suirokaku"},
            {"id": "kon-shugakuin", "cn": "叡山電鐵 修學院車站", "name": "修学院駅", "ep": "全劇通學", "scene": "小唯上學搭乘的復古電車站", "lat": 35.05014, "lng": 135.79053, "q": "Shugakuin Station"},
            {"id": "kon-kitano", "cn": "北野天滿宮", "name": "北野天満宮", "ep": "第2季 修學旅行", "scene": "祈求考試合格撫摸御神牛", "lat": 35.03028, "lng": 135.73500, "q": "Kitano Tenmangu"},
        ],
    },
    {
        "id": 49294,
        "title": "Love Live!",
        "jp": "ラブライブ！",
        "area": "秋葉原・神田",
        "color": "#f43f5e",
        "alias": "ラブライブ lovelive μ's 繆斯",
        "points": [
            {"id": "ll-kanda", "cn": "神田明神（神田神社）", "name": "神田明神", "ep": "全劇核心", "scene": "東條希擔任巫女與 μ's 參拜祈願聖地", "lat": 35.70197, "lng": 139.76792, "q": "Kanda Shrine"},
            {"id": "ll-otokozaka", "cn": "神田明神 男坂階梯", "name": "神田明神 男坂", "ep": "EP 1 / 全劇", "scene": "μ's 每天晨跑鍛鍊體力的陡峭石階", "lat": 35.70136, "lng": 139.76867, "q": "Kanda Myojin"},
            {"id": "ll-udx", "cn": "秋葉原 UDX 大樓（A-RISE 舞台）", "name": "秋葉原UDX", "ep": "EP 1", "scene": "穗乃果在巨型螢幕前立志成為學園偶像之地", "lat": 35.70056, "lng": 139.77250, "q": "Akihabara UDX"},
            {"id": "ll-takemura", "cn": "竹むら（穗乃果家和菓子店原型）", "name": "竹むら", "ep": "全劇", "scene": "昭和木造老舖「穗むら」外觀原型", "lat": 35.69794, "lng": 139.76853, "q": "Takemura Kanda"},
            {"id": "ll-shibakoen", "cn": "東京鐵塔與增上寺前", "name": "東京タワー・芝公園", "ep": "第2季 Snow halation", "scene": "冬季燈海經典舞台意象", "lat": 35.65858, "lng": 139.74543, "q": "Tokyo Tower"},
        ],
    },
]


def fetch_commons_thumb(query: str, lat: float, lng: float, cache: dict) -> dict:
    key = f"{query}|{lat:.4f},{lng:.4f}"
    if key in cache:
        return cache[key]

    # 1. Try geosearch within 350m first for genuine on-spot photography
    params = urllib.parse.urlencode({
        "action": "query",
        "generator": "geosearch",
        "ggsprimary": "all",
        "ggsnamespace": 6,
        "ggsradius": 350,
        "ggscoord": f"{lat}|{lng}",
        "ggslimit": 5,
        "prop": "imageinfo",
        "iiprop": "url|extmetadata",
        "iiurlwidth": 480,
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    result = {"image": "", "origin": "OpenStreetMap", "originURL": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=17/{lat}/{lng}"}

    def pick_best(pages_dict):
        for p in pages_dict.values():
            title = p.get("title", "").lower()
            if any(ext in title for ext in (".svg", ".pdf", ".ogg", ".webm", "map", "icon", "logo")):
                continue
            ii_list = p.get("imageinfo") or []
            if not ii_list:
                continue
            ii = ii_list[0]
            thumb = ii.get("thumburl") or ii.get("url") or ""
            desc_url = ii.get("descriptionurl") or ""
            meta = ii.get("extmetadata") or {}
            lic = (meta.get("LicenseShortName") or {}).get("value", "Wikimedia Commons")
            if thumb:
                return {
                    "image": thumb,
                    "origin": f"Wikimedia ({lic})",
                    "originURL": desc_url or result["originURL"],
                }
        return None

    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=10) as r:
            data = json.loads(r.read().decode("utf-8"))
            pages = (data.get("query") or {}).get("pages") or {}
            picked = pick_best(pages)
            if picked:
                cache[key] = picked
                return picked
    except Exception:
        pass

    # 2. Fallback: text search on Wikimedia Commons File namespace
    if query:
        params2 = urllib.parse.urlencode({
            "action": "query",
            "generator": "search",
            "gsrsearch": f"{query} Japan",
            "gsrnamespace": 6,
            "gsrlimit": 5,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata",
            "iiurlwidth": 480,
            "format": "json",
        })
        try:
            req2 = urllib.request.Request(f"https://commons.wikimedia.org/w/api.php?{params2}", headers={"User-Agent": UA})
            with urllib.request.urlopen(req2, timeout=10) as r2:
                data2 = json.loads(r2.read().decode("utf-8"))
                pages2 = (data2.get("query") or {}).get("pages") or {}
                picked2 = pick_best(pages2)
                if picked2:
                    cache[key] = picked2
                    return picked2
        except Exception:
            pass

    cache[key] = result
    return result


def main():
    cache = {}
    if CACHE_JSON.exists():
        try:
            cache = json.loads(CACHE_JSON.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    out_works = []
    total_pts = 0
    with_img = 0

    for w in WORKS:
        pts_out = []
        for pt in w["points"]:
            info = fetch_commons_thumb(pt.get("q", ""), pt["lat"], pt["lng"], cache)
            time.sleep(0.12)
            total_pts += 1
            if info["image"]:
                with_img += 1
            pts_out.append({
                "id": pt["id"],
                "cn": pt["cn"],
                "name": pt["name"],
                "ep": pt["ep"],
                "scene": pt.get("scene", ""),
                "lat": pt["lat"],
                "lng": pt["lng"],
                "image": info["image"],
                "origin": info["origin"],
                "originURL": info["originURL"],
            })
        out_works.append({
            "id": w["id"],
            "title": w["title"],
            "jp": w["jp"],
            "area": w["area"],
            "color": w["color"],
            "alias": w["alias"],
            "points": pts_out,
        })

    CACHE_JSON.parent.mkdir(parents=True, exist_ok=True)
    CACHE_JSON.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")

    OUT_JS.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("window.OPEN_PILGRIMAGE_WORKS = ")
        json.dump(out_works, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")

    print(f"Built {len(out_works)} works, {total_pts} points ({with_img} with Wikimedia Commons photos) -> {OUT_JS}")


if __name__ == "__main__":
    main()
