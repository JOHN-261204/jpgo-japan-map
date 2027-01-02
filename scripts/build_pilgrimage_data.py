import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
OUT_JS = BASE_DIR / "web" / "pilgrimage_data.js"
CACHE_JSON = BASE_DIR / "data" / "pilgrimage_commons_cache.json"

UA = "JPGOJapanMap/1.0 (https://github.com/JOHN-261204/jpgo-japan-map; open-source-travel-map)"

# 100% Open-Source real-world public landmark / confirmed operating shop coordinates (ODbL / CC0)
# paired with Wikimedia Commons API photo lookup (CC BY / CC BY-SA / Public Domain).
# Zero private residences, zero copyrighted anime stills or meme originals.
WORKS = [
    # ============================================================
    # 🎌 kind: "anime" (16 existing + 5 v72 + 14 v73 = 35)
    # ============================================================
    {
        "id": 328609,
        "kind": "anime",
        "title": "孤獨搖滾！",
        "jp": "ぼっち・ざ・ろっく！",
        "area": "下北澤・江之島",
        "color": "#f472b6",
        "alias": "孤独摇滚 bocchi the rock ぼっち 結束樂團",
        "points": [
            {"id": "btr-shelter", "cn": "下北澤 SHELTER（STARRY 原型）", "name": "下北沢SHELTER", "ep": "EP 1", "scene": "結束樂團駐唱 Live House 原型", "tip": "於對街低角度拍地下室樓梯入口，勿擋門口與進場動線。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.66126, "lng": 139.66838, "q": "Shimokitazawa"},
            {"id": "btr-station", "cn": "下北澤車站東口", "name": "下北沢駅", "ep": "EP 1", "scene": "小孤獨與虹夏初次相遇與集合地", "tip": "站前廣場仰拍出入口標誌，平日上午人潮較少好取景。", "syncMain": False, "lat": 35.66155, "lng": 139.66698, "q": "Shimo-Kitazawa Station"},
            {"id": "btr-honda", "cn": "本多劇場前廣場", "name": "本多劇場", "ep": "EP 2", "scene": "下北澤街頭日常場景", "tip": "傍晚點燈後斜拍劇場招牌與斜巷，復古氛圍最對味。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.66163, "lng": 139.66810, "q": "Honda Gekijo"},
            {"id": "btr-viillage", "cn": "Village Vanguard 下北澤店", "name": "ヴィレッジヴァンガード下北沢店", "ep": "EP 4", "scene": "樂團成員逛街拍照熱點", "tip": "站在店面斜前方收進黃黑招牌與雜貨陳列，注意行人。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.66182, "lng": 139.66801, "q": "Shimokitazawa street"},
            {"id": "btr-katase", "cn": "片瀨江之島車站", "name": "片瀬江ノ島駅", "ep": "EP 9", "scene": "結束樂團暑假江之島出遊抵達站", "tip": "退到車站前廣場廣角置中拍龍宮城紅屋頂與水母水槽。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.30878, "lng": 139.48367, "q": "Katase-Enoshima Station"},
            {"id": "btr-benzaiten", "cn": "江之島弁財天仲見世通", "name": "江の島弁財天仲見世通り", "ep": "EP 9", "scene": "吃章魚仙貝與參道散步", "tip": "由青銅鳥居向內拍商店街景深，拿仙貝邊吃防老鷹撲搶。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.30106, "lng": 139.48042, "q": "Enoshima Benzaiten Nakamise"},
            {"id": "btr-escar", "cn": "江島神社・江之島電扶梯", "name": "江島神社", "ep": "EP 9", "scene": "小孤獨體力透支搭乘電扶梯與參拜", "tip": "在朱紅瑞心門階梯下仰拍鳥居，黃昏順光色彩最飽滿。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.30028, "lng": 139.47989, "q": "Enoshima Shrine"},
            {"id": "btr-seacandle", "cn": "江之島展望燈塔 Sea Candle", "name": "江の島シーキャンドル", "ep": "EP 9", "scene": "老鷹叼走仙貝與眺望湘南海景", "tip": "日落前 30 分上頂層，順手拍富士山剪影與湘南海岸線。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.29972, "lng": 139.47858, "q": "Enoshima Sea Candle"},
        ],
    },
    {
        "id": 160209,
        "kind": "anime",
        "title": "你的名字。",
        "jp": "君の名は。",
        "area": "新宿・飛驒高山",
        "color": "#38bdf8",
        "alias": "君の名は your name 新海誠",
        "points": [
            {"id": "yn-suga", "cn": "須賀神社男坂階梯", "name": "須賀神社 男坂", "ep": "電影終幕", "scene": "瀧與三葉擦身回眸的經典紅色欄杆階梯", "tip": "清晨 7 點前從階梯頂端往下拍，避免人流並請保持安靜。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.68524, "lng": 139.72245, "q": "Suga Shrine Shinjuku"},
            {"id": "yn-shinanomachi", "cn": "信濃町站前步陸橋", "name": "信濃町駅前歩道橋", "ep": "電影中段", "scene": "瀧打電話給三葉與眺望夕陽的天橋", "tip": "黃昏從天橋面向新宿高樓群逆光取景，還原逢魔之刻色調。", "syncMain": False, "lat": 35.67984, "lng": 139.72041, "q": "Shinanomachi Station"},
            {"id": "yn-nac", "cn": "國立新美術館", "name": "国立新美術館", "ep": "電影前段", "scene": "瀧與奧寺前輩約會的圓形空中餐廳", "tip": "一樓中庭仰拍波浪玻璃帷幕與倒錐咖啡廳，上午採光極佳。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.66529, "lng": 139.72637, "q": "National Art Center Tokyo"},
            {"id": "yn-furukawa", "cn": "飛驒古川車站", "name": "飛騨古川駅", "ep": "電影中段", "scene": "瀧前往飛驒尋找三葉抵達的車站跨線橋", "tip": "從站內跨線橋玻璃窗往下拍特急列車停靠月台的經典角度。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 36.23675, "lng": 137.18956, "q": "Hida-Furukawa Station"},
            {"id": "yn-ketawakamiya", "cn": "氣多若宮神社", "name": "気多若宮神社", "ep": "電影中段", "scene": "尋找糸守線索時的參道階梯原型之一", "tip": "站在鳥居正下方對稱拍筆直石階與古杉，陰天更顯靜謐。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.24286, "lng": 137.19652, "q": "Keta Wakamiya Shrine"},
            {"id": "yn-suwa", "cn": "諏訪湖立石公園", "name": "立石公園（諏訪湖）", "ep": "電影高潮", "scene": "俯瞰糸守湖黃昏美景的靈感地", "tip": "日落前用廣角俯瞰諏訪湖環形湖岸，帶上腳架拍藍調夜景。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 36.05396, "lng": 138.12867, "q": "Lake Suwa Tateishi Park"},
        ],
    },
    {
        "id": 362577,
        "kind": "anime",
        "title": "鈴芽之旅",
        "jp": "すずめの戸締まり",
        "area": "九州・神戶・東京",
        "color": "#60a5fa",
        "alias": "铃芽之旅 すずめ suzume 新海誠",
        "points": [
            {"id": "sz-oita", "cn": "舊豐後森機關庫", "name": "旧豊後森機関庫", "ep": "開篇印象", "scene": "九州廢墟扇形車庫巡禮名所", "tip": "從公園廣場斜拍圓形轉車盤與扇形車庫弧面，氣勢滿分。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.28095, "lng": 131.15742, "q": "Bungo-Mori Roundhouse"},
            {"id": "sz-yawatahama", "cn": "八幡濱港渡輪碼頭", "name": "八幡浜港フェリーターミナル", "ep": "電影前段", "scene": "鈴芽與椅子搭渡輪登陸四國", "tip": "傍晚從碼頭堤防拍攝橙白渡輪入港，橘色反光最像劇中。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 33.45736, "lng": 132.41925, "q": "Yawatahama Port"},
            {"id": "sz-shin-kobe", "cn": "新神戶車站", "name": "新神戸駅", "ep": "電影中段", "scene": "神戶夜晚停靠與前往露美酒館", "tip": "在站前廣場回頭仰拍山坡上的站體與新幹線軌道夜色。", "syncMain": False, "lat": 34.70655, "lng": 135.19594, "q": "Shin-Kobe Station"},
            {"id": "sz-hijiribashi", "cn": "御茶之水・聖橋", "name": "聖橋（御茶ノ水）", "ep": "電影中後段", "scene": "東京上空蚯蚓現身、鈴芽縱身躍下的拱橋", "tip": "橋東側等候丸之內線、中央線與總武線三線交會瞬間按快門。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.69978, "lng": 139.76547, "q": "Hijiribashi"},
            {"id": "sz-orikasa", "cn": "織笠車站", "name": "織笠駅", "ep": "電影後段", "scene": "三陸鐵道沿海小站與故鄉記憶", "tip": "於月台端點拍攝三陸鐵道單節列車駛入背景海灣與防波堤。", "syncMain": False, "lat": 39.44914, "lng": 141.96472, "q": "Orikasa Station"},
        ],
    },
    {
        "id": 269235,
        "kind": "anime",
        "title": "天氣之子",
        "jp": "天気の子",
        "area": "新宿・代代木",
        "color": "#22d3ee",
        "alias": "天气之子 天気の子 weathering with you",
        "points": [
            {"id": "wwy-yoyogi", "cn": "代代木會館舊址（代代木車站前）", "name": "代々木駅前", "ep": "電影主舞台", "scene": "屋頂廢棄鳥居與陽菜祈禱放晴之地", "tip": "舊建築已改建，於站前路口仰拍新宿天際線與雲層致敬即可。", "syncMain": False, "lat": 35.68306, "lng": 139.70204, "q": "Yoyogi Station"},
            {"id": "wwy-koenji", "cn": "高圓寺・氣象神社（冰川神社）", "name": "気象神社（高円寺氷川神社）", "ep": "電影中段", "scene": "全日本唯一氣象神社與晴天娃娃繪馬", "tip": "微距斜拍整面木屐形狀繪馬牆與晴天娃娃御守，避開人臉。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.70422, "lng": 139.65083, "q": "Koenji Hikawa Shrine"},
            {"id": "wwy-nozakizaka", "cn": "田端車站南口坂道", "name": "田端駅南口", "ep": "電影後段", "scene": "帆高與陽菜重逢的經典斜坡", "tip": "從南口改札走出即達坡頂，壓低視角順斜坡向下拍鐵道街景。", "syncMain": False, "lat": 35.73715, "lng": 139.76186, "q": "Tabata Station"},
            {"id": "wwy-odaiba", "cn": "台場海濱公園", "name": "お台場海浜公園", "ep": "電影前段", "scene": "晴女委託讓跳蚤市場放晴的海濱", "tip": "傍晚站上木棧道把彩虹大橋、東京鐵塔與沙灘水面倒影同框。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.62972, "lng": 139.77608, "q": "Odaiba Marine Park"},
            {"id": "wwy-roppongi", "cn": "六本木之丘展望台 Sky Deck", "name": "六本木ヒルズ展望台", "ep": "電影中段", "scene": "煙火大會放晴委託的高空屋頂", "tip": "黃昏進場貼近玻璃避反光，拍攝東京鐵塔亮燈與金色雲隙光。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.66046, "lng": 139.72925, "q": "Roppongi Hills Mori Tower"},
        ],
    },
    {
        "id": 115908,
        "kind": "anime",
        "title": "吹響吧！上低音號",
        "jp": "響け！ユーフォニアム",
        "area": "京都・宇治",
        "color": "#06b6d4",
        "alias": "吹响吧 上低音号 ユーフォニアム euphonium 京阿尼",
        "points": [
            {"id": "eu-ujibridge", "cn": "宇治橋西詰", "name": "宇治橋", "ep": "EP 1 / 全劇", "scene": "久美子奔跑吶喊「想吹得更好！」的名場面", "tip": "於橋西側人行道低角度沿欄杆拍透視，晨光灑落橋面最清透。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.89265, "lng": 135.80586, "q": "Uji Bridge"},
            {"id": "eu-bench", "cn": "宇治川畔・久美子長椅", "name": "あじろぎの道（久美子ベンチ）", "ep": "全劇常駐", "scene": "久美子與麗奈、秀一談心的河畔長椅", "tip": "由側後方斜拍長椅與宇治川水面，若有人休憩請靜候再拍。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.88954, "lng": 135.80823, "q": "Byodoin"},
            {"id": "eu-daikichiyama", "cn": "大吉山展望台（佛德山）", "name": "大吉山展望台", "ep": "EP 8", "scene": "久美子與麗奈夜登大吉山合奏的絕美夜景", "tip": "建議傍晚前上山帶頭燈，長曝俯拍宇治川彎道與平等院燈影。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.89275, "lng": 135.81525, "q": "Mount Daikichi Uji"},
            {"id": "eu-ujishrine", "cn": "宇治神社與朝霧橋", "name": "宇治神社・朝霧橋", "ep": "OP / EP 8", "scene": "縣祭夜晚與朱紅朝霧橋", "tip": "站中洲砂岸遠拍整座朱紅朝霧橋與後方青山形成紅綠對比。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.89114, "lng": 135.81124, "q": "Asagiri Bridge Uji"},
            {"id": "eu-keihan-uji", "cn": "京阪宇治車站", "name": "京阪宇治駅", "ep": "EP 1", "scene": "通學日常與圓弧水泥建築車站", "tip": "從站前廣場拍經典混凝土圓拱牆面與圓窗光影幾何線條。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 34.89428, "lng": 135.80694, "q": "Keihan Uji Station"},
            {"id": "eu-rokujizo", "cn": "京阪六地藏車站", "name": "六地蔵駅", "ep": "EP 1", "scene": "北宇治高中通學轉乘站", "tip": "於月台側拍轉乘動線與車廂標示，避開通勤尖峰時刻。", "syncMain": False, "lat": 34.93242, "lng": 135.79372, "q": "Rokujizo Station"},
        ],
    },
    {
        "id": 207195,
        "kind": "anime",
        "title": "搖曳露營△",
        "jp": "ゆるキャン△",
        "area": "山梨・富士山",
        "color": "#f59e0b",
        "alias": "摇曳露营 ゆるキャン yuru camp laid-back camp",
        "points": [
            {"id": "yc-koan", "cn": "浩庵露營場（本栖湖）", "name": "浩庵キャンプ場", "ep": "EP 1", "scene": "撫子與凜初遇、日圓千圓鈔富士山倒影地", "tip": "清晨無風時在本栖湖畔低機位拍倒影，並手持千圓鈔對位。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 35.47306, "lng": 138.57461, "q": "Lake Motosu Mount Fuji"},
            {"id": "yc-fumotoppara", "cn": "ふもとっぱら露營場", "name": "ふもとっぱら", "ep": "EP 2-3", "scene": "富士山正對面超遼闊草原露營與坦坦鍋", "tip": "日出時分在場內水池倒影區拍赤富士，記得先預約入場。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 35.39975, "lng": 138.56242, "q": "Fumotoppara"},
            {"id": "yc-hottarakashi", "cn": "ほったらかし溫泉", "name": "ほったらかし温泉", "ep": "EP 4-5", "scene": "野活社泡日出露天溫泉吃炸溫泉蛋", "tip": "浴池嚴禁拍照，只在外部展望廣場拿溫玉炸蛋配甲府盆地拍。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 35.70261, "lng": 138.66017, "q": "Fuefuki Yamanashi"},
            {"id": "yc-minobu", "cn": "身延車站與站前商店街", "name": "身延駅", "ep": "EP 1 / 全劇", "scene": "買榮昇堂炸饅頭的溫暖小鎮車站", "tip": "站前拍古樸木造屋簷與商店街，順買身延饅頭特寫打卡。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.36703, "lng": 138.44961, "q": "Minobu Station"},
            {"id": "yc-shibireko", "cn": "四尾連湖（水明莊）", "name": "四尾連湖", "ep": "EP 6-7", "scene": "紅葉環繞的神秘山中湖泊烤肉露營", "tip": "秋天環湖步道中段拍攝紅葉倒映湖面，傍晚霧氣最具秘境感。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.53056, "lng": 138.51861, "q": "Lake Shibire"},
        ],
    },
    {
        "id": 464376,
        "kind": "anime",
        "title": "敗北女角太多了！",
        "jp": "負けヒロインが多すぎる！",
        "area": "愛知・豐橋",
        "color": "#fb7185",
        "alias": "败犬女主太多了 負けヒロイン makeine マケイン",
        "points": [
            {"id": "mk-toyohashi", "cn": "豐橋車站（東西自由通路）", "name": "豊橋駅", "ep": "EP 1 / 全劇", "scene": "八奈見與溫水放學常經過的核心舞台", "tip": "可順拍路面電車駛進站前與寬闊的東西自由通路拱頂。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 34.76292, "lng": 137.38194, "q": "Toyohashi Station"},
            {"id": "mk-seibundo", "cn": "精文館書店 豐橋本店", "name": "精文館書店 本店", "ep": "EP 1", "scene": "溫水逛輕小說的百年老字號大書店", "tip": "僅拍店外觀與招牌即可，店內書架與讀者請避免入鏡。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 34.76468, "lng": 137.38552, "q": "Toyohashi tram"},
            {"id": "mk-suijo", "cn": "豐橋水上大樓商店街", "name": "水上ビル", "ep": "OP / EP 2", "scene": "蓋在暗渠上的復古昭和商店街", "tip": "用中長焦壓縮整排昭和看板與狹長騎樓透視感最出片。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 34.76064, "lng": 137.38522, "q": "Toyohashi"},
            {"id": "mk-nonhoi", "cn": "豐橋綜合動植物公園（Nonhoi Park）", "name": "のんほいパーク", "ep": "EP 9", "scene": "社團出遊與植物園溫室場景", "tip": "大溫室玻璃圓頂與噴水池同框取景，晴天光影層次鮮明。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.72194, "lng": 137.43250, "q": "Toyohashi Zoo and Botanical Park"},
            {"id": "mk-michinoeki", "cn": "道之驛 Toyohashi", "name": "道の駅とよはし", "ep": "EP 6", "scene": "品嚐豐橋在地美食與伴手禮", "tip": "買齊在地咖哩烏龍或農產伴手禮於戶外木牌前合照紀念。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 34.69611, "lng": 137.41972, "q": "Toyohashi"},
        ],
    },
    {
        "id": 240038,
        "kind": "anime",
        "title": "青春豬頭少年",
        "jp": "青春ブタ野郎シリーズ",
        "area": "江之島・藤澤",
        "color": "#818cf8",
        "alias": "青春猪头少年 青ブタ aobuta bunny girl senpai",
        "points": [
            {"id": "ab-shichirigahama", "cn": "七里濱車站與海灘", "name": "七里ヶ浜駅・七里ヶ浜海岸", "ep": "OP / 全劇", "scene": "峰原高中通學站與麻衣學姊海邊散步", "tip": "退到海堤斜拍江之電與海岸弧線，黃昏餘暉拍剪影超浪漫。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.30633, "lng": 139.51019, "q": "Shichirigahama Station"},
            {"id": "ab-fujisawa", "cn": "藤澤車站北口天橋", "name": "藤沢駅", "ep": "EP 1", "scene": "咲太與麻衣日常搭車轉乘地", "tip": "由北口高架步道俯拍公車圓環與街景，留意通行人流。", "syncMain": False, "lat": 35.33883, "lng": 139.48739, "q": "Fujisawa Station"},
            {"id": "ab-gosho", "cn": "御所見公園（雙葉理央公園）", "name": "御所ヶ谷公園", "ep": "EP 2", "scene": "踢屁股與促膝長談的街角公園區域", "tip": "從角落長椅方向輕拍綠蔭，尊重當地住民與休憩兒童隱私。", "syncMain": False, "lat": 35.34361, "lng": 139.48417, "q": "Fujisawa Kanagawa"},
            {"id": "ab-enosui", "cn": "新江之島水族館", "name": "新江ノ島水族館", "ep": "EP 6 / 劇場版", "scene": "水母水槽前浪漫約會場景", "tip": "水母廳關閉閃光燈，採低 ISO 側拍藍光剪影即可拍出氛圍。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.30956, "lng": 139.48019, "q": "Enoshima Aquarium"},
            {"id": "ab-enoshima-shrine", "cn": "江島神社邊津宮", "name": "江島神社 辺津宮", "ep": "EP 6", "scene": "江之島約會參拜場景", "tip": "在八臂弁財天前廣場仰拍拜殿屋瓦與茅輪，參拜後再拍照。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.30056, "lng": 139.48011, "q": "Enoshima Shrine"},
        ],
    },
    {
        "id": 1608,
        "kind": "anime",
        "title": "灌籃高手",
        "jp": "SLAM DUNK",
        "area": "鎌倉・湘南",
        "color": "#ef4444",
        "alias": "灌篮高手 スラムダンク slam dunk 櫻木花道",
        "points": [
            {"id": "sd-crossing", "cn": "鎌倉高校前駅 1號平交道", "name": "鎌倉高校前駅1号踏切", "ep": "OP 經典", "scene": "櫻木花道與晴子隔著江之電揮手的傳奇平交道", "tip": "務必站人行道內側拍電車與大海同框，切勿站馬路中央阻擋車輛。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.30672, "lng": 139.50205, "q": "Kamakurakokomae Station"},
            {"id": "sd-station", "cn": "江之電 鎌倉高校前車站", "name": "鎌倉高校前駅", "ep": "OP / 陵南戰", "scene": "緊鄰相模灣海景的陵南高校最近站", "tip": "站在月台邊緣安全線內拍站名牌與後方蔚藍海面水平線。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.30669, "lng": 139.50053, "q": "Kamakurakokomae Station"},
            {"id": "sd-kugenuma", "cn": "鵠沼海岸（湘南海灘）", "name": "鵠沼海岸", "ep": "全劇終幕", "scene": "流川楓騎單車與櫻木復健讀信的海灘", "tip": "往江之島方向低機位拍沙灘與夕陽反光，冬季晴日可見富士山。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.31444, "lng": 139.47139, "q": "Kugenuma Coast"},
            {"id": "sd-akiba", "cn": "平塚綜合體育館", "name": "トッケイセキュリティ平塚総合体育館", "ep": "縣大賽", "scene": "神奈川縣大賽激戰場館原型", "tip": "在公園步道遠拍圓頂體育館正立面，遇賽事期間配合動線管制。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.33972, "lng": 139.34917, "q": "Hiratsuka"},
        ],
    },
    {
        "id": 27364,
        "kind": "anime",
        "title": "冰菓",
        "jp": "氷菓",
        "area": "岐阜・飛驒高山",
        "color": "#34d399",
        "alias": "氷菓 hyouka 折木奉太郎 千反田愛瑠 京阿尼",
        "points": [
            {"id": "hk-hidakoko", "cn": "斐太高校（神山高校原型）", "name": "岐阜県立斐太高等学校", "ep": "全劇主舞台", "scene": "古典部所在的神山高校外觀原型（校外遠眺）", "tip": "嚴禁入校拍攝，僅於橋對岸公共步道遠眺紅磚校門與圍牆。", "syncMain": False, "lat": 36.15361, "lng": 137.25889, "q": "Takayama Gifu"},
            {"id": "hk-kajibashi", "cn": "宮川・鍛冶橋", "name": "鍛冶橋（宮川）", "ep": "OP / 全劇", "scene": "宮川朝市旁古典部常走過的朱欄橋樑", "tip": "站在橋頭收進手長足長雕像與宮川兩岸町家，清晨朝市超熱鬧。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 36.14264, "lng": 137.25772, "q": "Kajibashi Takayama"},
            {"id": "hk-bagpipe", "cn": "喫茶 Bagpipe（パイナップルサンド原型）", "name": "バグパイプ", "ep": "EP 2", "scene": "奉太郎與愛瑠推理談話的復古咖啡廳", "tip": "先點飲品入座再禮貌詢問店員能否拍桌面與窗邊木格。", "syncMain": True, "cat": "咖啡・甜點・烘焙", "lat": 36.14197, "lng": 137.25836, "q": "Sanmachi Suji Takayama"},
            {"id": "hk-hiejinja", "cn": "飛驒山王宮 日枝神社", "name": "日枝神社（高山市）", "ep": "EP 20", "scene": "荒楠神社新年初詣原型地", "tip": "站在朱紅大鳥居前拍進杉林參道，秋日楓葉層次最豐富。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.13389, "lng": 137.26083, "q": "Hie Shrine Takayama"},
            {"id": "hk-minashi", "cn": "飛驒一宮水無神社", "name": "飛騨一宮水無神社", "ep": "EP 22 最終話", "scene": "雛祭活人偶遊行與櫻花飄落名場面", "tip": "於大鳥居外側緩慢構圖拍靜謐社殿，春季配合臥龍櫻花期最美。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.08889, "lng": 137.24861, "q": "Minashi Shrine"},
        ],
    },
    {
        "id": 364450,
        "kind": "anime",
        "title": "莉可麗絲",
        "jp": "リコリス・リコイル",
        "area": "東京・墨田押上",
        "color": "#e11d48",
        "alias": "莉可丽丝 lycoris recoil リコリス 千束 瀧奈",
        "points": [
            {"id": "lr-kinshicho", "cn": "錦糸公園", "name": "錦糸公園", "ep": "OP / EP 3", "scene": "千束與瀧奈互踢屁股與眺望晴空塔的公園", "tip": "由噴水池低角度把晴空塔整座直立倒映收進畫面，花期更美。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.69944, "lng": 139.81528, "q": "Kinshi Park"},
            {"id": "lr-sumida-aq", "cn": "墨田水族館（晴空塔內）", "name": "すみだ水族館", "ep": "EP 4", "scene": "經典「花園鰻～（チンアナゴ〜）」名場面", "tip": "花園鰻缸貼近玻璃關閃光燈，用慢速連拍捕抓同時探頭瞬間。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.71006, "lng": 139.81070, "q": "Tokyo Skytree"},
            {"id": "lr-sumidapark", "cn": "隅田公園・水上巴士棧橋", "name": "隅田公園", "ep": "EP 1 / ED", "scene": "淺草河岸散步與晴空塔夜景", "tip": "在吾妻橋北側堤防取景，把墨田川水面、晴空塔與金火焰同框。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.71289, "lng": 139.80217, "q": "Sumida Park"},
            {"id": "lr-oshiage", "cn": "押上車站周邊下町街道", "name": "押上駅周辺", "ep": "全劇", "scene": "喫茶 LycoReco 所在的墨田下町日常街區", "tip": "漫步老街巷弄往晴空塔方向仰拍反差構圖，勿拍民宅窗內。", "syncMain": False, "lat": 35.71056, "lng": 139.81333, "q": "Oshiage Station"},
        ],
    },
    {
        "id": 294993,
        "kind": "anime",
        "title": "咒術迴戰",
        "jp": "呪術廻戦",
        "area": "澀谷・新宿・京都",
        "color": "#a855f7",
        "alias": "咒术回战 呪術廻戦 jujutsu kaisen 澀谷事變",
        "points": [
            {"id": "jjk-scramble", "cn": "澀谷站前十字路口", "name": "渋谷スクランブル交差点", "ep": "澀谷事變篇", "scene": "帳降臨澀谷的核心舞台", "tip": "推薦從 SHIBUYA SKY 或百貨高樓俯拍，夜晚霓虹最有張力。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.65950, "lng": 139.70050, "q": "Shibuya Crossing"},
            {"id": "jjk-hikarie", "cn": "澀谷 Hikarie 與副都心線月台", "name": "渋谷ヒカリエ・渋谷駅", "ep": "澀谷事變篇", "scene": "五條悟激戰與獄門疆封印地下月台", "tip": "B5 月台層請避免阻擋乘車排隊與使用閃光燈，拍標誌即可。", "syncMain": False, "lat": 35.65903, "lng": 139.70364, "q": "Shibuya Hikarie"},
            {"id": "jjk-harajuku", "cn": "原宿竹下通入口", "name": "原宿駅・竹下通り", "ep": "EP 3", "scene": "釘崎野薔薇初次登場逛街處", "tip": "平日 10 點前站入口對街拍彩虹拱門，避開正午擁擠人潮。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.67156, "lng": 139.70311, "q": "Takeshita Street"},
            {"id": "jjk-shinjuku", "cn": "新宿歌舞伎町一番街", "name": "歌舞伎町一番街", "ep": "劇場版 0", "scene": "百鬼夜行新宿決戰舞台", "tip": "夜幕降臨在對街人行道拍紅色霓虹拱門，留意周邊招攬與車流。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69397, "lng": 139.70153, "q": "Kabukicho"},
            {"id": "jjk-yasaka", "cn": "京都・八坂塔（法觀寺）", "name": "法観寺（八坂の塔）", "ep": "懷玉・玉折 / 劇場版", "scene": "京都咒術高專周邊古都街景", "tip": "清晨 7 點前由八坂通石板斜坡向上拍五重塔，避開和服人潮。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.99858, "lng": 135.77933, "q": "Hokan-ji Kyoto"},
        ],
    },
    {
        "id": 386809,
        "kind": "anime",
        "title": "我推的孩子",
        "jp": "【推しの子】",
        "area": "東京・高千穗",
        "color": "#ec4899",
        "alias": "推しの子 oshi no ko 高千穗",
        "points": [
            {"id": "onk-takachiho-gorge", "cn": "高千穗峽・真名井瀑布", "name": "高千穂峡・真名井の滝", "ep": "第2季 宮崎篇", "scene": "阿奎亞與露比故鄉重返宮崎 MV 拍攝地", "tip": "在御橋中央往下俯拍玄武岩柱與手划船，晴天正午水面最透藍。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 32.70167, "lng": 131.30056, "q": "Takachiho Gorge"},
            {"id": "onk-amanoiwato", "cn": "天岩戶神社・天安河原", "name": "天岩戸神社・天安河原", "ep": "第2季 宮崎篇", "scene": "神秘洞窟堆石祈願與前世因緣舞台", "tip": "洞內光線偏暗建議靠岩壁穩定手持，尊重祈願石塔勿任意觸碰。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 32.73361, "lng": 131.35028, "q": "Amano Iwato Shrine"},
            {"id": "onk-takachiho-shrine", "cn": "高千穗神社", "name": "高千穂神社", "ep": "第2季 宮崎篇", "scene": "杉木參道與夜神樂聖地", "tip": "從杉木夾道的參道由下仰拍拜殿木雕，上午逆光葉隙超仙。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 32.70667, "lng": 131.30222, "q": "Takachiho Shrine"},
            {"id": "onk-kunimigaoka", "cn": "國見之丘展望台", "name": "国見ヶ丘", "ep": "第2季 宮崎篇", "scene": "雲海與神話山巒全景展望台", "tip": "秋冬清晨日出前抵達最有機會拍到層疊雲海與金色朝霞。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 32.72889, "lng": 131.27222, "q": "Takachiho Miyazaki"},
            {"id": "onk-nakameguro", "cn": "中目黑・目黑川櫻並木鄉乃橋", "name": "目黒川（中目黒）", "ep": "第1季", "scene": "演藝圈日常與河畔步道取景地", "tip": "站橋中央沿河道拍對稱兩岸步道，春季夜櫻燈籠倒影最夢幻。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.64431, "lng": 139.69914, "q": "Meguro River Nakameguro"},
        ],
    },
    {
        "id": 252655,
        "kind": "anime",
        "title": "佐賀偶像是傳奇",
        "jp": "ゾンビランドサガ",
        "area": "佐賀・唐津",
        "color": "#f97316",
        "alias": "佐贺偶像是传奇 ゾンビランドサガ zombieland saga 法蘭秀秀",
        "points": [
            {"id": "zls-rekimin", "cn": "唐津市歷史民俗資料館（洋館原型）", "name": "旧三菱合資会社唐津支店本館", "ep": "全劇基地", "scene": "法蘭秀秀居住練習的濱海紅磚洋館", "tip": "館外目前多為整修遠眺狀態，請依現場公告圍籬外拍攝外觀。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.45722, "lng": 129.97889, "q": "Karatsu Castle"},
            {"id": "zls-karatsu-castle", "cn": "唐津城", "name": "唐津城", "ep": "OP / EP 2", "scene": "俯瞰唐津灣與松原的地標天守閣", "tip": "在舞鶴橋遠拍整座臨海天守，登上天守可俯瞰虹之松原弧線。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.45361, "lng": 129.97806, "q": "Karatsu Castle"},
            {"id": "zls-karatsu-sta", "cn": "JR 唐津車站與站前廣場", "name": "唐津駅", "ep": "EP 3", "scene": "法蘭秀秀快閃街頭游擊演唱會舞台", "tip": "順便把站前廣場曳山雕像與唐津站大字招牌一同收進畫面。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 33.44639, "lng": 129.96833, "q": "Karatsu Station"},
            {"id": "zls-arpino", "cn": "唐津市ふるさと會館 アルピノ", "name": "ふるさと会館アルピノ", "ep": "EP 12 最終話", "scene": "暴風雪中重返舞台的感動演唱會會場", "tip": "館內常有法蘭秀秀展示角落，可搭配站前廣場一併巡禮。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 33.44694, "lng": 129.96944, "q": "Karatsu Station"},
            {"id": "zls-ureshino", "cn": "嬉野溫泉・公眾浴場 シーボルトの湯", "name": "シーボルトの湯（嬉野温泉）", "ep": "EP 4", "scene": "溫泉保養與足湯巡禮名所", "tip": "從嬉野川對岸斜拍橘紅屋瓦西洋復古湯屋，傍晚點燈超上鏡。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 33.09667, "lng": 129.98528, "q": "Ureshino Onsen"},
            {"id": "zls-yutoku", "cn": "祐德稻荷神社", "name": "祐徳稲荷神社", "ep": "第2季", "scene": "日本三大稻荷之一的壯觀懸造朱紅本殿", "tip": "在廣場仰拍懸空木造朱紅舞台，也可順走奧之院鳥居隧道。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.07361, "lng": 130.10778, "q": "Yutoku Inari Shrine"},
        ],
    },
    {
        "id": 1424,
        "kind": "anime",
        "title": "輕音少女 K-ON!",
        "jp": "けいおん！",
        "area": "京都・滋賀豐鄉",
        "color": "#fbbf24",
        "alias": "轻音少女 けいおん k-on 放學後Tea Time 京阿尼",
        "points": [
            {"id": "kon-toyosato", "cn": "豐鄉小學校舊校舍群（櫻丘高中原型）", "name": "豊郷小学校旧校舎群", "ep": "全劇主舞台", "scene": "兔龜欄杆階梯與三樓輕音部社辦下午茶聖地", "tip": "一進門先登記參觀，由下往上斜拍銅製龜兔扶手樓梯最經典。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.20361, "lng": 136.23250, "q": "Toyosato Elementary School"},
            {"id": "kon-kamogawa", "cn": "鴨川三角洲（出町柳跳烏龜）", "name": "鴨川デルタ（飛び石）", "ep": "OP 經典", "scene": "四人在鴨川跳石頭跑過河面的經典畫面", "tip": "貼近水面低機位拍烏龜石與比叡山遠景，石頭濕滑請小心踩踏。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.02972, "lng": 135.77194, "q": "Kamogawa Delta"},
            {"id": "kon-nanzenji", "cn": "南禪寺・水路閣", "name": "南禅寺 水路閣", "ep": "OP", "scene": "紅磚羅馬拱橋水道下拍照名場面", "tip": "站在第二座拱柱側拍無盡迴廊透視，清晨光束穿透拱洞極美。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.01106, "lng": 135.79450, "q": "Nanzen-ji Suirokaku"},
            {"id": "kon-shugakuin", "cn": "叡山電鐵 修學院車站", "name": "修学院駅", "ep": "全劇通學", "scene": "小唯上學搭乘的復古電車站", "tip": "平交道旁拍攝叡山電鐵綠皮列車進站與遠方山嵐。", "syncMain": False, "lat": 35.05014, "lng": 135.79053, "q": "Shugakuin Station"},
            {"id": "kon-kitano", "cn": "北野天滿宮", "name": "北野天満宮", "ep": "第2季 修學旅行", "scene": "祈求考試合格撫摸御神牛", "tip": "輕撫銅牛後再拍正面樓門與燈籠，梅花季與紅葉期景色最盛。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.03028, "lng": 135.73500, "q": "Kitano Tenmangu"},
        ],
    },
    {
        "id": 49294,
        "kind": "anime",
        "title": "Love Live!",
        "jp": "ラブライブ！",
        "area": "秋葉原・神田",
        "color": "#f43f5e",
        "alias": "ラブライブ lovelive μ's 繆斯",
        "points": [
            {"id": "ll-kanda", "cn": "神田明神（神田神社）", "name": "神田明神", "ep": "全劇核心", "scene": "東條希擔任巫女與 μ's 參拜祈願聖地", "tip": "站在朱紅隨神門正前方對稱取景，繪馬區勿近距離拍他人隱私。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.70197, "lng": 139.76792, "q": "Kanda Shrine"},
            {"id": "ll-otokozaka", "cn": "神田明神 男坂階梯", "name": "神田明神 男坂", "ep": "EP 1 / 全劇", "scene": "μ's 每天晨跑鍛鍊體力的陡峭石階", "tip": "從坡頂向下俯拍整條陡峭階梯與街景縱深，務必站穩再按快門。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.70136, "lng": 139.76867, "q": "Kanda Myojin"},
            {"id": "ll-udx", "cn": "秋葉原 UDX 大樓（A-RISE 舞台）", "name": "秋葉原UDX", "ep": "EP 1", "scene": "穗乃果在巨型螢幕前立志成為學園偶像之地", "tip": "從電器街出口方向廣角拍巨大螢幕與銀灰玻璃帷幕，夜晚最炫。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.70056, "lng": 139.77250, "q": "Akihabara UDX"},
            {"id": "ll-takemura", "cn": "竹むら（穗乃果家和菓子店原型）", "name": "竹むら", "ep": "全劇", "scene": "昭和木造老舖「穗むら」外觀原型", "tip": "在對街拍木造三層歷史建築外觀，店內享用炸饅頭請保持安靜。", "syncMain": True, "cat": "咖啡・甜點・烘焙", "lat": 35.69794, "lng": 139.76853, "q": "Takemura Kanda"},
            {"id": "ll-shibakoen", "cn": "東京鐵塔與增上寺前", "name": "東京タワー・芝公園", "ep": "第2季 Snow halation", "scene": "冬季燈海經典舞台意象", "tip": "從增上寺大殿右側切角同框古寺屋瓦與紅色東京鐵塔，反差絕佳。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.65858, "lng": 139.74543, "q": "Tokyo Tower"},
        ],
    },
    # --- 5 NEW ANIME WORKS ---
    {
        "id": 900101,
        "kind": "anime",
        "title": "機動戰士鋼彈（UC096 獨角獸×閃光的哈薩威）",
        "jp": "機動戦士ガンダムUC・閃光のハサウェイ",
        "area": "台場・福岡・靜岡・東京",
        "color": "#0ea5e9",
        "alias": "钢弹 独角兽 哈萨威 gundam unicorn nu gundam hathaway gunpla 鋼普拉",
        "points": [
            {"id": "gd-unicorn", "cn": "台場 1:1 獨角獸鋼彈＆Gundam Base", "name": "実物大ユニコーンガンダム立像", "ep": "UC 0096", "scene": "毀滅模式變形聲光秀與鋼普拉旗艦總店", "tip": "整點變形前 10 分卡正面微斜角，夜間亮起精神感應框架最震撼。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.62444, "lng": 139.77549, "q": "Unicorn Gundam Odaiba"},
            {"id": "gd-fukuoka-nu", "cn": "福岡 LaLaport 1:1 ν鋼彈＆SIDE-F", "name": "実物大νガンダム立像（ららぽーと福岡）", "ep": "逆襲的夏亞", "scene": "裝備長程浮游砲的實物大 RX-93ff ν鋼彈", "tip": "從廣場階梯低角度仰拍盾牌與浮游砲，背面推進器也別錯過。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 33.56477, "lng": 130.44032, "q": "RX-93ff Nu Gundam Fukuoka"},
            {"id": "gd-shizuoka-bhc", "cn": "靜岡 Bandai Hobby Center", "name": "バンダイホビーセンター", "ep": "鋼普拉聖地", "scene": "全球鋼普拉誕生工廠與經典外觀地標", "tip": "從廠外道路拍標誌與建築即可，內部參觀需依官方預約開放。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.98936, "lng": 138.41160, "q": "Bandai Hobby Center Shizuoka"},
            {"id": "gd-kamiigusa", "cn": "上井草車站鋼彈銅像", "name": "上井草駅 ガンダムモニュメント", "ep": "Sunrise 聖地", "scene": "動畫製作總部附近站前元祖鋼彈銅像", "tip": "站在銅像右前方仰拍盾牌朝向藍天，進站可順聽發車鈴聲。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.72512, "lng": 139.60386, "q": "Kami-Igusa Station"},
            {"id": "gd-tamashii", "cn": "秋葉原 TAMASHII NATIONS STORE TOKYO", "name": "TAMASHII NATIONS STORE TOKYO", "ep": "UC / 哈薩威展區", "scene": "萬代高階合金與 Robot 魂直營旗艦館", "tip": "於高架下廣場先拍巨大櫥窗全景，館內部分展品限禁拍請看標示。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69898, "lng": 139.77292, "q": "Akihabara Station"},
        ],
    },
    {
        "id": 900102,
        "kind": "anime",
        "title": "BanG Dream! MyGO!!!!! // Ave Mujica",
        "jp": "BanG Dream! It's MyGO!!!!! / Ave Mujica",
        "area": "池袋・都電荒川線・新宿",
        "color": "#3388bb",
        "alias": "mygo ave mujica bang dream 池袋 陽光水族館 春日影",
        "points": [
            {"id": "mg-sunshine", "cn": "池袋 Sunshine City 噴水廣場", "name": "サンシャインシティ 噴水広場", "ep": "MyGO / Live", "scene": "團員聚集與充滿戲劇張力的室內中庭廣場", "tip": "上 2 樓或 3 樓欄杆垂直俯拍對稱噴水舞池與挑高天井。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.72897, "lng": 139.71674, "q": "Sunshine City Ikebukuro"},
            {"id": "mg-aquarium", "cn": "池袋陽光水族館", "name": "サンシャイン水族館", "ep": "MyGO EP 1-3", "scene": "愛音與燈看企鵝與水母的空中水族館", "tip": "室外天空企鵝池等逆光抬頭拍企鵝剪影游過池袋高樓。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.72914, "lng": 139.72027, "q": "Sunshine Aquarium"},
            {"id": "mg-omokage", "cn": "都電荒川線 面影橋", "name": "面影橋停留場", "ep": "MyGO 日常", "scene": "神田川畔與復古路面電車日常通勤景", "tip": "在橋邊等待單節電車駛過神田川，春季櫻花夾岸倒影極美。", "syncMain": False, "lat": 35.71301, "lng": 139.71426, "q": "Omokagebashi Station"},
            {"id": "mg-asukayama", "cn": "飛鳥山公園", "name": "飛鳥山公園", "ep": "MyGO / Ave Mujica", "scene": "鄰近鐵道的天橋與四季花海公園", "tip": "跨線天橋拍攝路面電車與新幹線同場奔馳，傍晚光線柔和。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.75034, "lng": 139.73909, "q": "Asukayama Park"},
            {"id": "mg-otsuka", "cn": "都電荒川線 大塚站前", "name": "大塚駅前停留場", "ep": "MyGO 通學", "scene": "JR 與都電交會的懷舊弧形月台場景", "tip": "於月台護欄外側拍電車彎入高架橋下的東京懷舊弧線。", "syncMain": False, "lat": 35.73143, "lng": 139.72927, "q": "Otsuka Station Tokyo"},
            {"id": "mg-shinjuku-south", "cn": "新宿南口天橋（Busta 新宿）", "name": "バスタ新宿・新宿南口", "ep": "Ave Mujica", "scene": "夜晚霓虹交錯的都會奔走與重逢天橋", "tip": "傍晚從高架步道向甲州街道拍車軌燈海，留意人流勿久停中央。", "syncMain": False, "lat": 35.68814, "lng": 139.70079, "q": "Shinjuku Station South"},
        ],
    },
    {
        "id": 900103,
        "kind": "anime",
        "title": "Girls Band Cry（少女樂團吶喊吧）",
        "jp": "ガールズバンドクライ",
        "area": "神奈川・川崎",
        "color": "#e60033",
        "alias": "girls band cry gbc 少女乐团呐喊吧 川崎 トゲナシトゲアリ",
        "points": [
            {"id": "gbc-kawasaki-sta", "cn": "JR 川崎站東口廣場", "name": "川崎駅東口", "ep": "EP 1 / 全劇", "scene": "仁菜抵達川崎、與桃香街頭開唱的核心廣場", "tip": "傍晚從天橋斜拍站前廣場人群與燈牌，重現街頭 Live 氛圍。", "syncMain": False, "lat": 35.53005, "lng": 139.69854, "q": "Kawasaki Station"},
            {"id": "gbc-lacittadella", "cn": "LA CITTADELLA 川崎", "name": "ラ チッタデッラ", "ep": "EP 3 / OP", "scene": "南歐風紅牆巷弄與音樂中庭舞台", "tip": "走到中庭仰拍義大利橘紅立面與噴泉，夜燈下最具異國感。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.52849, "lng": 139.69815, "q": "La Cittadella Kawasaki"},
            {"id": "gbc-nakamise", "cn": "川崎仲見世通", "name": "川崎仲見世通商店街", "ep": "EP 2-5", "scene": "樂團成員夜歸與聚餐的熱鬧商店街", "tip": "站在拱門招牌下拍透視延伸燈光，避免近距離正對行人。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.53050, "lng": 139.70100, "q": "Kawasaki Kanagawa"},
            {"id": "gbc-tamagawa", "cn": "多摩川河岸（六鄉橋側）", "name": "多摩川河川敷（六郷橋）", "ep": "OP / 高潮", "scene": "團員夕陽吶喊奔跑與眺望鐵橋的河畔", "tip": "日落前 40 分到河堤拍電車駛過鋼構鐵橋與金橙色倒影。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.53639, "lng": 139.70833, "q": "Rokugo Bridge Tama River"},
        ],
    },
    {
        "id": 900104,
        "kind": "anime",
        "title": "聲之形",
        "jp": "聲の形",
        "area": "岐阜・大垣",
        "color": "#38a3a5",
        "alias": "声之形 聲の形 a silent voice 京阿尼 大垣 養老",
        "points": [
            {"id": "asv-midori", "cn": "岐阜大垣 美登鯉橋", "name": "美登鯉橋", "ep": "全劇靈魂", "scene": "將也與硝子重逢與餵魚的經典木棧鐵橋", "tip": "從橋西岸低角度斜拍橋面與水門川倒影，春日垂櫻最催淚。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.35777, "lng": 136.61180, "q": "Ogaki Gifu"},
            {"id": "asv-ogaki-park", "cn": "大垣公園＆大垣城", "name": "大垣公園", "ep": "童年／高中", "scene": "夥伴放學常聚集的廣場與天守公園", "tip": "由公園草坪回拍白壁天守閣與樹蔭，晴天上午順光乾淨。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.36126, "lng": 136.61550, "q": "Ogaki Castle"},
            {"id": "asv-shiki", "cn": "四季之廣場", "name": "四季の広場（大垣）", "ep": "電影中段", "scene": "水門川畔大瀑布牆與散步廣場", "tip": "貼近水池拍人工瀑布水霧與背後紅橋，留意午後強光反差。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.35771, "lng": 136.61238, "q": "Ogaki Gifu"},
            {"id": "asv-yoro", "cn": "養老天命反轉地", "name": "養老天命反転地", "ep": "電影經典", "scene": "硝子與將也約會的奇幻傾角地景公園", "tip": "站傾角入口故意歪斜手機構圖拍失重錯覺，務必穿防滑球鞋。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.28262, "lng": 136.55075, "q": "Site of Reversible Destiny Yoro"},
            {"id": "asv-ogaki-sta", "cn": "JR 大垣車站", "name": "大垣駅", "ep": "日常通學", "scene": "串連全劇與 Aqua Walk 的核心玄關車站", "tip": "於南口廣場拍站體與水都大垣石碑，方便當作大垣巡禮起點。", "syncMain": False, "lat": 35.36696, "lng": 136.61798, "q": "Ogaki Station"},
        ],
    },
    {
        "id": 900105,
        "kind": "anime",
        "title": "進擊的巨人（大分日田朝聖線）",
        "jp": "進撃の巨人 日田聖地",
        "area": "大分・日田",
        "color": "#606c38",
        "alias": "进击的巨人 進擊の巨人 attack on titan 里維 日田 大山ダム",
        "points": [
            {"id": "aot-oyama-dam", "cn": "大山大壩少年三人銅像", "name": "大山ダム 進撃の巨人像", "ep": "瑪利亞之牆", "scene": "艾連・米卡莎・阿爾敏仰望高牆的 1:1 場景", "tip": "由三人背側低角度仰拍巨大灰白壩體，完美還原巨人破牆壓迫感。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.24301, "lng": 130.95664, "q": "Oyama Dam Hita"},
            {"id": "aot-hita-sta", "cn": "JR 日田站前里維兵長銅像", "name": "リヴァイ兵士長像（日田駅）", "ep": "人類最強", "scene": "調查兵團團粉必訪的日田站前兵長雕像", "tip": "蹲低仰拍兵長披風與站前廣場招牌，晴天下午光線立體。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.31711, "lng": 130.93872, "q": "Hita Station"},
            {"id": "aot-museum", "cn": "進擊的巨人 in HITA 博物館", "name": "進撃の巨人 in HITA ミュージアム", "ep": "原畫展館", "scene": "諫山創老師故鄉原畫稿與童年手稿常設館", "tip": "先在道之驛入口牌打卡；館內原畫區依規定禁止錄影與閃光燈。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.24817, "lng": 130.97198, "q": "Hita Oita"},
            {"id": "aot-annex", "cn": "進擊的巨人 in HITA 博物館 ANNEX", "name": "進撃の巨人 in HITA ミュージアム ANNEX", "ep": "大型展示館", "scene": "啤酒工廠園區內的等身大震撼回顧展館", "tip": "善用館外紅磚酒廠背景與巨型視覺牆合影，注意閉館時間。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.29866, "lng": 130.94362, "q": "Sapporo Beer Kyushu Hita"},
        ],
    },
    # --- 14 NEW ANIME WORKS (v73) ---
    {
        "id": 900106,
        "kind": "anime",
        "title": "吉卜力靈感實景原型（神隱少女×龍貓）",
        "jp": "ジブリ作品のモデル地（千と千尋×トトロ）",
        "area": "愛媛・山形・群馬・埼玉・東京・愛知",
        "color": "#16a34a",
        "alias": "吉卜力 神隐少女 千与千寻 龙猫 龍貓 ghibli spirited away totoro 道後溫泉 銀山溫泉 積善館 三鷹 吉卜力公園",
        "points": [
            {"id": "gb-dogo", "cn": "愛媛 道後溫泉本館", "name": "道後温泉本館", "ep": "油屋原型", "scene": "傳說中啟發《神隱少女》湯屋建築的百年木造公眾浴場", "tip": "黃昏亮燈時從對街斜角仰拍本館木造三層屋瓦與飛簷全貌。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 33.85206, "lng": 132.78640, "q": "Dogo Onsen Main Building"},
            {"id": "gb-ginzan", "cn": "山形 銀山溫泉（能登屋旅館街景）", "name": "銀山温泉", "ep": "溫泉街景", "scene": "大正木造旅館沿銀山川並立的夢幻雪夜溫泉街", "tip": "藍調時刻從川邊石橋對稱拍兩側煤氣燈與木造旅館倒影，注意防滑。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 38.56909, "lng": 140.53147, "q": "Ginzan Onsen"},
            {"id": "gb-sekizenkan", "cn": "群馬 四萬溫泉 積善館", "name": "四万温泉 積善館", "ep": "紅橋湯屋", "scene": "橫跨清流的朱紅拱橋與日本最古老木造湯宿建築", "tip": "從紅橋斜後方連同四萬川與本館正門一起入鏡，避免阻擋住客通道。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 36.68631, "lng": 138.77340, "q": "Sekizenkan Shima Onsen"},
            {"id": "gb-totoro", "cn": "埼玉 狹山丘陵 龍貓之森 1 號地", "name": "トトロの森1号地", "ep": "龍貓舞台", "scene": "保育雜木林與里山生態的龍貓森林原點", "tip": "沿泥土步道低角度拍森林光束與木牌即可，請勿離徑踩踏草木。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.77949, "lng": 139.42225, "q": "Sayama Hills Totoro Forest"},
            {"id": "gb-mitaka", "cn": "三鷹之森吉卜力美術館", "name": "三鷹の森ジブリ美術館", "ep": "官方殿堂", "scene": "宮崎駿親自設計的童話建築與空中巨神兵露台", "tip": "館內全面禁拍；僅在館外彩繪入口與屋頂機器人兵露台留影紀念。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.69625, "lng": 139.57045, "q": "Ghibli Museum Mitaka"},
            {"id": "gb-park", "cn": "愛知 吉卜力公園（愛・地球博紀念公園）", "name": "ジブリパーク", "ep": "實景園區", "scene": "還原吉卜力經典建築群與青春之丘的大型主題公園", "tip": "務必提前預約指定場次門票，於免費開放區域也可遠拍電梯塔外觀。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.17512, "lng": 137.08877, "q": "Ghibli Park Nagakute"},
        ],
    },
    {
        "id": 900107,
        "kind": "anime",
        "title": "青春之箱",
        "jp": "アオのハコ",
        "area": "埼玉川越・江之島・千葉幕張",
        "color": "#0284c7",
        "alias": "青春之箱 蓝箱 アオのハコ blue box 豬股大喜 鹿野千夏 川越冰川神社 新江之島水族館 幕張",
        "points": [
            {"id": "bb-hikawa", "cn": "埼玉 川越冰川神社", "name": "川越氷川神社", "ep": "夏祭參拜", "scene": "祈求緣分與夏季風鈴迴廊聞名的小江戶神社", "tip": "上午順光仰拍巨大木製鳥居與風鈴廊道，釣鯛魚籤特寫也很上鏡。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.92714, "lng": 139.48878, "q": "Kawagoe Hikawa Shrine"},
            {"id": "bb-kurazukuri", "cn": "川越 藏造老街＆時之鐘", "name": "川越 蔵造りの町並み・時の鐘", "ep": "約會散步", "scene": "江戶黑瓦倉庫建築林立的經典小江戶老街地標", "tip": "在鐘つき通中央退後用長焦壓縮時之鐘與町家屋簷，留意來往車輛。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.92348, "lng": 139.48334, "q": "Toki no Kane Kawagoe"},
            {"id": "bb-enosui", "cn": "新江之島水族館", "name": "新江ノ島水族館", "ep": "水族館約會", "scene": "湘南海岸旁的大水槽與夢幻水母空間", "tip": "水母展示區請關閉閃光燈，站側面利用藍光拍剪影營造青春透明感。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.31007, "lng": 139.47944, "q": "Enoshima Aquarium"},
            {"id": "bb-makuhari", "cn": "千葉 海濱幕張海岸（幕張之濱）", "name": "幕張の浜", "ep": "海邊談心", "scene": "面向東京灣的寬闊防波堤與夕陽海濱", "tip": "傍晚從海岸步道側拍海面夕陽餘暉與遠方都會輪廓，海風較大備外套。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.63961, "lng": 140.03485, "q": "Makuhari Beach Chiba"},
        ],
    },
    {
        "id": 900108,
        "kind": "anime",
        "title": "愛在雨過天晴時（戀如雨止）",
        "jp": "恋は雨上がりのように",
        "area": "橫濱新杉田・磯子・港未來・鎌倉",
        "color": "#2563eb",
        "alias": "爱在雨过天晴时 恋如雨止 恋は雨上がりのように after the rain 新杉田 磯子 橫濱港未來 長谷",
        "points": [
            {"id": "atr-shinsugita", "cn": "JR 新杉田車站周邊", "name": "新杉田駅", "ep": "日常通勤", "scene": "橘晶與店長通勤往返與雨中街角背景", "tip": "雨後傍晚於天橋拍霓虹倒映柏油路與站前巴士圓環，色調超還原。", "syncMain": False, "lat": 35.38660, "lng": 139.61961, "q": "Shin-Sugita Station"},
            {"id": "atr-isogo", "cn": "橫濱 磯子海濱（磯子海釣設施・海岸步道）", "name": "磯子海づり施設", "ep": "海濱放空", "scene": "眺望東京灣對岸工廠與波光的寧靜港灣", "tip": "晴天午後沿海岸步道拍藍色欄杆與寬闊海面，帶點微陰天更有劇情感。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.40239, "lng": 139.64280, "q": "Isogo Yokohama waterfront"},
            {"id": "atr-minatomirai", "cn": "橫濱港未來 臨港公園", "name": "臨港パーク（みなとみらい）", "ep": "橫濱約會", "scene": "面海大片草坪與拱橋港灣夜景開闊視野", "tip": "在臨海階梯側拍橫濱灣大橋與水面倒影，帶傘雨天拍攝更有韻味。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.46088, "lng": 139.63693, "q": "Rinko Park Yokohama"},
            {"id": "atr-hase", "cn": "鎌倉 長谷寺＆長谷車站周邊", "name": "長谷寺（鎌倉）", "ep": "雨季繡球花", "scene": "雨中盛開的紫陽花階梯與眺望由比濱的古寺", "tip": "梅雨季建議一早入山，沿石階仰拍各色繡球花與古木屋簷。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.31227, "lng": 139.53331, "q": "Hase-dera Kamakura"},
        ],
    },
    {
        "id": 900109,
        "kind": "anime",
        "title": "命運石之門（本篇＋0＋劇場版）",
        "jp": "STEINS;GATE",
        "area": "秋葉原・神田・御茶之水",
        "color": "#0f766e",
        "alias": "命运石之门 シュタインズゲート steins gate 岡部倫太郎 牧瀨紅莉栖 秋葉原 radio會館 柳森神社 神田明神 御茶之水",
        "points": [
            {"id": "sg-radio", "cn": "秋葉原 Radio 會館（衛星墜落處）", "name": "秋葉原ラジオ会館", "ep": "EP 1 / 劇場版", "scene": "人工衛星墜落貫穿大樓屋頂的命運起點", "tip": "從電器街廣場廣角仰拍大樓轉角立面，傍晚燈牌全亮最有科幻感。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69811, "lng": 139.77199, "q": "Akihabara Radio Kaikan"},
            {"id": "sg-yanagimori", "cn": "神田 柳森神社（柳林神社原型）", "name": "柳森神社", "ep": "漆原琉華線", "scene": "神田川畔充滿下町靜謐感的狸貓神社", "tip": "由鳥居下往內部拍石板參道與おたぬき様石像，參拜時請保持安靜。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.69677, "lng": 139.77346, "q": "Yanagimori Shrine"},
            {"id": "sg-chuodori", "cn": "秋葉原中央通＆電器街口", "name": "秋葉原 中央通り", "ep": "全劇核心", "scene": "岡部倫太郎與 Labmem 們奔走無數世界線的主幹道", "tip": "週日步行者天國時從安全島中央長焦拍招牌叢林，平日請走人行道。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69917, "lng": 139.77263, "q": "Akihabara Chuo-dori"},
            {"id": "sg-kanda", "cn": "神田明神", "name": "神田明神", "ep": "本篇 / 0", "scene": "秋葉原守護神社與菲利斯相關區域高點", "tip": "在朱紅隨神門前取對稱構圖，順路買個 IT 情報安全御守紀念。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.70194, "lng": 139.76774, "q": "Kanda Shrine"},
            {"id": "sg-ochanomizu", "cn": "JR 御茶之水車站＆聖橋周邊", "name": "御茶ノ水駅", "ep": "本篇 / 劇場版", "scene": "神田川河谷多線電車交會與鄰近實驗室周邊", "tip": "從聖橋人行道拍丸之內線出隧道瞬間，午後順光河水反光清晰。", "syncMain": False, "lat": 35.70040, "lng": 139.76424, "q": "Ochanomizu Station"},
        ],
    },
    {
        "id": 900110,
        "kind": "anime",
        "title": "夏日重現（夏日時光）",
        "jp": "サマータイムレンダ",
        "area": "和歌山・友之島・加太",
        "color": "#0891b2",
        "alias": "夏日重现 夏日时光 サマータイムレンダ summer time rendering 友之島 友ヶ島 淡嶋神社 加太 和歌山",
        "points": [
            {"id": "str-battery3", "cn": "友之島 第 3 砲台跡", "name": "友ヶ島 第3砲台跡", "ep": "日都島原型", "scene": "長滿青苔的紅磚地下隧道與神祕要塞遺址", "tip": "備手電筒！走進拱門內往出口逆光拍攝苔痕磚牆，務必留意濕滑階梯。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.28005, "lng": 135.00666, "q": "Tomogashima Third Battery"},
            {"id": "str-lighthouse", "cn": "友之島燈塔", "name": "友ヶ島灯台", "ep": "離島地標", "scene": "白色明治洋式燈塔與俯瞰紀淡海峽的壯闊崖頂", "tip": "站在草坡低機位將白塔與藍天白雲同框，注意回程渡輪末班時間。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.28091, "lng": 135.00046, "q": "Tomogashima Lighthouse"},
            {"id": "str-awashima", "cn": "加太 淡嶋神社", "name": "淡嶋神社", "ep": "日都神社原型", "scene": "奉納滿廊人偶與充滿神秘氛圍的海邊古社", "tip": "本殿人偶區充滿靈性敬意，建議以拜殿與朱紅鳥居外觀為主避免冒犯。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.27360, "lng": 135.06671, "q": "Awashima Shrine Wakayama"},
            {"id": "str-kada-sta", "cn": "南海電鐵 加太車站", "name": "加太駅", "ep": "離島起點", "scene": "搭乘渡輪前往友之島前必經的加太漁港小站", "tip": "站前拍彩繪鯛魚觀光列車與懷舊木造站牌，當作一日巡禮起始打卡。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 34.27513, "lng": 135.08108, "q": "Kada Station Wakayama"},
        ],
    },
    {
        "id": 900111,
        "kind": "anime",
        "title": "我內心的糟糕念頭",
        "jp": "僕の心のヤバイやつ",
        "area": "東京洗足池・澀谷・自由之丘・鎌倉",
        "color": "#7c3aed",
        "alias": "我内心的糟糕念头 僕ヤバ bokuyaba dangers in my heart 市川京太郎 山田杏奈 洗足池 自由之丘 鎌倉",
        "points": [
            {"id": "bk-senzokuike", "cn": "洗足池公園（大田區・鄰近目黑線）", "name": "洗足池公園", "ep": "目黑日常", "scene": "櫻花季池畔步道與天鵝船約會氛圍公園", "tip": "從紅漆池月橋拍攝湖面與櫻樹倒影，建議上午前往光線柔和人少。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.60230, "lng": 139.69061, "q": "Senzokuike Park"},
            {"id": "bk-shibuya", "cn": "澀谷站周邊（十字路口與商業區）", "name": "渋谷駅周辺", "ep": "假日逛街", "scene": "山田與市川假日逛街與買點心的都會商圈", "tip": "站前廣場取景避開正中人潮，傍晚點燈後街頭氛圍最有青春感。", "syncMain": False, "lat": 35.65953, "lng": 139.70095, "q": "Shibuya Station"},
            {"id": "bk-jiyugaoka", "cn": "目黑 自由之丘商圈步道", "name": "自由が丘", "ep": "甜點巡禮", "scene": "歐風石板巷與精緻甜點店林立的約會街區", "tip": "在女神通與咖啡巷弄拍攝街道透視，入店拍攝甜點先詢問店員。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.60783, "lng": 139.66855, "q": "Jiyugaoka Tokyo"},
            {"id": "bk-enoden", "cn": "鎌倉 江之電沿線（稻村崎公園）", "name": "稲村ヶ崎公園", "ep": "湘南篇", "scene": "夕陽海岬、江之島剪影與江之電沿岸風光", "tip": "黃昏站展望台面向西南拍富士山與江之島同框剪影，冬季晴朗機率高。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.30266, "lng": 139.52449, "q": "Inamuragasaki Kamakura"},
        ],
    },
    {
        "id": 900112,
        "kind": "anime",
        "title": "四月是你的謊言",
        "jp": "四月は君の嘘",
        "area": "東京・練馬・石神井",
        "color": "#f472b6",
        "alias": "四月是你的谎言 四月は君の嘘 your lie in april 有馬公生 宮園薰 石神井公園 練馬文化中心 大泉學園 富士見台",
        "points": [
            {"id": "ylia-shakujii", "cn": "東京練馬 石神井公園", "name": "石神井公園", "ep": "EP 1 / 全劇", "scene": "宮園薰與有馬公生初次相遇及散步的公園池畔", "tip": "春櫻季清晨走進池畔木棧道低角度拍倒影，感受溫柔的櫻花季氛圍。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.74385, "lng": 139.60617, "q": "Shakujii Park"},
            {"id": "ylia-nerima-hall", "cn": "練馬文化中心", "name": "練馬文化センター", "ep": "演奏會舞台", "scene": "小提琴與鋼琴競賽演出的藤和音樂廳原型", "tip": "於站前廣場拍攝白色幾何外牆全景，遇有演出時請勿喧嘩干擾觀眾。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.73941, "lng": 139.65375, "q": "Nerima Culture Center"},
            {"id": "ylia-oizumi", "cn": "西武池袋線 大泉學園車站", "name": "大泉学園駅", "ep": "通學日常", "scene": "故事日常往返與西武線列車進站的起點車站", "tip": "在北口廣場與動畫之街雕像合影，再順道拍高架月台視角。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.74950, "lng": 139.58652, "q": "Oizumi-gakuen Station"},
            {"id": "ylia-fujimidai", "cn": "西武池袋線 富士見台車站周邊", "name": "富士見台駅", "ep": "經典平交道", "scene": "鄰近櫻花夾道鐵道與劇中日常通勤生活圈", "tip": "於平交道護欄外遠拍列車駛過綠蔭街區，絕對不可闖入鐵軌或擋車。", "syncMain": False, "lat": 35.73594, "lng": 139.62998, "q": "Fujimidai Station"},
        ],
    },
    {
        "id": 900113,
        "kind": "anime",
        "title": "來自風平浪靜的明天",
        "jp": "凪のあすから",
        "area": "三重・熊野",
        "color": "#0ea5e9",
        "alias": "来自风平浪静的明天 凪のあすから nagi no asukara 波田須 鬼之城 新鹿 熊野 三重",
        "points": [
            {"id": "nagi-hatasu", "cn": "JR 波田須車站（海景秘境小站）", "name": "波田須駅", "ep": "全劇核心", "scene": "無人海景月台俯瞰熊野灘湛藍大海與梯田", "tip": "站在月台邊緣安全線內拍舊站牌配碧海背景，列車班次少先查時刻。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 33.90995, "lng": 136.13762, "q": "Hatasu Station"},
            {"id": "nagi-onigajo", "cn": "熊野 鬼之城（世界遺產奇岩海岸）", "name": "鬼ヶ城", "ep": "海岸背景", "scene": "海浪侵蝕形成的壯觀千層洞窟岩壁與海岸步道", "tip": "貼近海蝕洞口框景拍熊野灘波浪，風浪大時部分步道會封閉請留意。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 33.89029, "lng": 136.11636, "q": "Onigajo Kumano"},
            {"id": "nagi-atashika", "cn": "熊野 新鹿海岸（新鹿海水浴場）", "name": "新鹿海水浴場", "ep": "夏季海濱", "scene": "清澈如琉璃的弓形白沙灣與透明浪花", "tip": "正午前後順光拍攝漸層藍海灣弧線，建議從灣邊公路觀景處遠眺全景。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 33.92956, "lng": 136.14778, "q": "Atashika Beach Kumano"},
        ],
    },
    {
        "id": 900114,
        "kind": "anime",
        "title": "暮蟬悲鳴時",
        "jp": "ひぐらしのなく頃に",
        "area": "岐阜・白川鄉",
        "color": "#dc2626",
        "alias": "暮蝉悲鸣时 寒蝉鸣泣之时 ひぐらしのなく頃に higurashi 白川鄉 合掌村 雛見澤 城山展望台 白川八幡神社 和田家 相逢橋",
        "points": [
            {"id": "hg-shiroyama", "cn": "白川鄉 城山天守閣展望台", "name": "荻町城跡展望台・城山天守閣", "ep": "雛見澤全景", "scene": "俯瞰整座雛見澤合掌聚落與山谷四季景色的經典視角", "tip": "冬季點燈或晨霧時刻用中焦段壓縮整片合掌屋頂，夏季綠意亦極具張力。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 36.26305, "lng": 136.90853, "q": "Shirakawa-go viewpoint"},
            {"id": "hg-hachiman", "cn": "白川八幡神社（古手神社原型）", "name": "白川八幡神社", "ep": "綿流祭舞台", "scene": "古手梨花侍奉的古手神社原型與綿流祭會場", "tip": "在杉木鳥居前拍石階與古社木樑，可禮貌觀賞粉絲奉納繪馬但不亂翻。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.25486, "lng": 136.90570, "q": "Shirakawa Hachiman Shrine"},
            {"id": "hg-wada", "cn": "白川鄉 和田家（重要文化財）", "name": "和田家住宅", "ep": "聚落建築", "scene": "村內規模最大的江戶合掌造建築，重現經典聚落氣息", "tip": "由田埂步道邊遠拍合掌屋頂倒映水田，切勿踩入私人農田或住宅庭院。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.25992, "lng": 136.90763, "q": "Wada House Shirakawa"},
            {"id": "hg-deai", "cn": "白川鄉 相逢橋（であい橋）", "name": "であい橋", "ep": "入村玄關", "scene": "橫跨庄川連接停車場與合掌村落的大型吊橋", "tip": "早晨 8 點半前從橋中央往山嵐溪谷拍攝，避開團客逆行擁擠。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 36.25735, "lng": 136.90683, "q": "Deaibashi Shirakawa"},
        ],
    },
    {
        "id": 900115,
        "kind": "anime",
        "title": "戀上換裝娃娃",
        "jp": "その着せ替え人形は恋をする",
        "area": "埼玉岩槻・池袋・鎌倉",
        "color": "#ec4899",
        "alias": "恋上换装娃娃 更衣人偶坠入爱河 着せ恋 my dress-up darling 喜多川海夢 岩槻 岩槻人形博物館 池袋 鎌倉",
        "points": [
            {"id": "mdd-iwatsuki-sta", "cn": "東武 岩槻車站", "name": "岩槻駅", "ep": "日常舞台", "scene": "五條新菜與喜多川海夢往返的雛人形之街玄關", "tip": "在東口廣場拍攝站名牌與人偶街道標誌，順步探索老字號職人街道。", "syncMain": False, "lat": 35.95013, "lng": 139.69341, "q": "Iwatsuki Station"},
            {"id": "mdd-iwatsuki-museum", "cn": "埼玉市 岩槻人形博物館", "name": "さいたま市岩槻人形博物館", "ep": "職人文化", "scene": "日本首座公立人偶專館，理解五條家工藝精神", "tip": "僅拍簡約現代建築外觀與館徽，館內展品拍攝規範請依現場告示。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.95089, "lng": 139.70001, "q": "Iwatsuki Ningyo Museum"},
            {"id": "mdd-sunshine", "cn": "池袋 Sunshine City（Cosplay 聖地）", "name": "サンシャインシティ", "ep": "Cosplay 會場", "scene": "大型 Cosplay 活動舉辦與宅文化逛街必訪地標", "tip": "於乙女路轉角或廣場拍攝大樓立面，想拍 Coser 務必先取得本人同意。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.72885, "lng": 139.71955, "q": "Sunshine City Ikebukuro"},
            {"id": "mdd-kamakura", "cn": "鎌倉 由比濱海岸", "name": "由比ヶ浜海岸", "ep": "夏季海邊", "scene": "兩人夏末看海與電車散步的湘南海灘", "tip": "傍晚往稻村崎方向低角度拍攝長長浪花線與晚霞倒影，防風沙入鏡。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.30912, "lng": 139.54221, "q": "Yuigahama Beach Kamakura"},
        ],
    },
    {
        "id": 900116,
        "kind": "anime",
        "title": "未聞花名",
        "jp": "あの日見た花の名前を僕達はまだ知らない。",
        "area": "埼玉・秩父",
        "color": "#60a5fa",
        "alias": "未闻花名 我们仍未知道那天所看见的花的名字 あの花 anohana 面麻 秩父 舊秩父橋 定林寺 秩父神社 西武秩父",
        "points": [
            {"id": "ano-bridge", "cn": "秩父 舊秩父橋", "name": "旧秩父橋", "ep": "OP / 全劇", "scene": "超和平 Busters 橫越溪谷的象徵性水泥拱橋", "tip": "從新秩父橋人行道側拍整座舊橋拱弧與荒川溪谷，清晨光影最清朗。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 36.01868, "lng": 139.08644, "q": "Old Chichibu Bridge"},
            {"id": "ano-jorinji", "cn": "秩父 定林寺（十七番札所）", "name": "定林寺（秩父）", "ep": "童年聚集地", "scene": "眾人長大後重聚與對話的靜謐古寺境內", "tip": "輕聲參拜後於入口拍攝本堂與木質繪馬牆，勿打擾巡禮香客。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.00578, "lng": 139.08432, "q": "Jorinji Chichibu"},
            {"id": "ano-shrine", "cn": "秩父神社", "name": "秩父神社", "ep": "秘密基地周邊", "scene": "龍勢祭祈願與色彩斑斕雕刻聞名的千年古社", "tip": "抬頭仰拍社殿彩色木雕「元氣三猿」與朱紅拜殿，避開正午頂光。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.99758, "lng": 139.08424, "q": "Chichibu Shrine"},
            {"id": "ano-sta", "cn": "西武秩父車站＆祭之湯", "name": "西武秩父駅", "ep": "朝聖起點", "scene": "秩父旅遊起點與溫泉伴手禮聚集的核心車站", "tip": "站前拍紅灰招牌與後方武甲山稜線，走完一日聖地還可泡站旁溫泉。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.99021, "lng": 139.08312, "q": "Seibu-Chichibu Station"},
        ],
    },
    {
        "id": 900117,
        "kind": "anime",
        "title": "碧藍之海（Grand Blue）",
        "jp": "ぐらんぶる",
        "area": "靜岡・伊豆伊東",
        "color": "#0284c7",
        "alias": "碧蓝之海 ぐらんぶる grand blue 伊豆 伊東 城崎海岸 門脇吊橋 大室山 伊豆海洋公園 潛水",
        "points": [
            {"id": "gbl-ito-sta", "cn": "JR 伊東車站", "name": "伊東駅", "ep": "伊豆玄關", "scene": "北原伊織開啟瘋狂大學潛水生活的伊豆起點", "tip": "在站前廣場拍攝復古站牌與棕櫚樹，展開伊豆海岸自駕或巴士之旅。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 34.97469, "lng": 139.09222, "q": "Ito Station Shizuoka"},
            {"id": "gbl-jogasaki", "cn": "城崎海岸 門脇吊橋", "name": "城ヶ崎海岸 門脇つり橋", "ep": "海岸絕景", "scene": "懸掛在火山岩斷崖間俯瞰驚濤駭浪的刺激吊橋", "tip": "從吊橋旁岩石步道斜拍整座吊橋與黑色玄武岩崖壁，留意強風安全。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.89063, "lng": 139.13878, "q": "Kadowaki Suspension Bridge"},
            {"id": "gbl-omuro", "cn": "伊豆 大室山", "name": "大室山", "ep": "全景高點", "scene": "搭乘雙人纜車直上 360 度火山口環繞步道", "tip": "天氣好時繞頂部一圈拍攝富士山與相模灣大海，下午順光草坡更綠。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.90314, "lng": 139.09476, "q": "Mount Omuro Izu"},
            {"id": "gbl-iop", "cn": "伊豆海洋公園（IOP 潛水海岸）", "name": "伊豆海洋公園", "ep": "潛水聖地", "scene": "關東最具代表性的火山地形水肺潛水名點", "tip": "可在展望步道遠拍湛藍潛水海灣與燈塔，下水體驗須找合格潛店。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.88476, "lng": 139.13251, "q": "Izu Ocean Park"},
        ],
    },
    {
        "id": 900118,
        "kind": "anime",
        "title": "膽大黨（DAN DA DAN）",
        "jp": "ダンダダン",
        "area": "東京東村山・埼玉川越・澀谷",
        "color": "#f97316",
        "alias": "胆大党 超自然武装当哒当 ダンダダン dandadan dan da dan 厄卡倫 綾瀨桃 東村山 北山公園 川越 澀谷",
        "points": [
            {"id": "ddd-higashimurayama", "cn": "東京 東村山車站東口廣場", "name": "東村山駅", "ep": "日常街道", "scene": "綾瀨桃與厄卡倫通學及街頭奔跑的東京近郊背景", "tip": "在東口廣場拍攝站名標誌與志村健銅像，記得避開尖峰通勤人潮。", "syncMain": False, "lat": 35.75989, "lng": 139.46595, "q": "Higashimurayama Station"},
            {"id": "ddd-kitayama", "cn": "東村山 北山公園", "name": "北山公園（東村山）", "ep": "自然背景", "scene": "菖蒲花田與寧靜水池構成的東京近郊郊野公園", "tip": "六月花菖蒲祭沿木棧道低角度拍攝花海與背後狹山丘陵綠意。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.76703, "lng": 139.45921, "q": "Kitayama Park Higashimurayama"},
            {"id": "ddd-kawagoe", "cn": "埼玉 川越菓子屋橫丁＆一番街", "name": "川越 菓子屋横丁", "ep": "街道靈感", "scene": "懷舊鋪石巷與復古駄菓子招牌的熱鬧老街", "tip": "拍彩石巷道與傳統點心老店門面，邊吃地瓜甜點注意勿邊走邊滴。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.92509, "lng": 139.48080, "q": "Kashiya Yokocho Kawagoe"},
            {"id": "ddd-shibuya", "cn": "澀谷中心街＆站前", "name": "渋谷センター街", "ep": "都會怪異", "scene": "霓虹招牌密度爆表的都會交會街口氛圍", "tip": "傍晚退到拱門招牌對角人行道以高角度或廣角取景，留意四周行人。", "syncMain": False, "lat": 35.66011, "lng": 139.69953, "q": "Shibuya Center-gai"},
        ],
    },
    {
        "id": 900119,
        "kind": "anime",
        "title": "鬼滅之刃（真實原型秘境）",
        "jp": "鬼滅の刃 モデル聖地",
        "area": "福島・福岡・大分・栃木",
        "color": "#059669",
        "alias": "鬼灭之刃 鬼滅の刃 demon slayer kimetsu 無限城 蘆之牧溫泉 大川莊 寶滿宮竈門神社 八幡竈門神社 足利花卉公園 紫藤",
        "points": [
            {"id": "kny-okawaso", "cn": "福島 蘆之牧溫泉 大川莊（無限城原型）", "name": "芦ノ牧温泉 大川荘", "ep": "無限城", "scene": "挑高浮台與三味線演奏激似無限城構造的溫泉旅館", "tip": "僅限住客或官方開放日歸時段進入拍攝浮舞台，勿擅闖客房樓層。", "syncMain": True, "cat": "溫泉・住宿飯店", "lat": 37.36697, "lng": 139.91342, "q": "Ashinomaki Onsen Fukushima"},
            {"id": "kny-homan-kamado", "cn": "福岡 寶滿宮竈門神社", "name": "宝満宮竈門神社", "ep": "同名聖地", "scene": "與主角炭治郎同姓的太宰府絕美紅葉結緣古社", "tip": "秋日紅葉期從石階兩側仰拍參道拱棚，繪馬牆勿近拍他人願望文字。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.52883, "lng": 130.55244, "q": "Kamado Shrine Dazaifu"},
            {"id": "kny-hachiman-kamado", "cn": "大分 別府 八幡竈門神社", "name": "八幡竈門神社", "ep": "九十九石階", "scene": "流傳鬼連夜搬石階傳說與九十九階古石梯的神社", "tip": "在石階底部低角度仰拍筆直梯道與鳥居，感受傳說中鬼神築階氣勢。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 33.33240, "lng": 131.48327, "q": "Hachiman Kamado Shrine Beppu"},
            {"id": "kny-ashikaga", "cn": "栃木 足利花卉公園（藤襲山紫藤原型）", "name": "あしかがフラワーパーク", "ep": "藤襲山", "scene": "夢幻百年大紫藤花架與夜間點燈宛如最終選拔現場", "tip": "4 月底至 5 月初夜間點燈最佳，以低角度仰拍紫色花簾倒映水池。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 36.31511, "lng": 139.51835, "q": "Ashikaga Flower Park"},
        ],
    },
    # ============================================================
    # 📺 kind: "drama" (6 new)
    # ============================================================
    {
        "id": 900201,
        "kind": "drama",
        "title": "First Love 初戀",
        "jp": "First Love 初恋",
        "area": "北海道・旭川・小樽・札幌",
        "color": "#60a5fa",
        "alias": "first love 初恋 初戀 滿島光 佐藤健 宇多田光 札幌 旭川 小樽",
        "points": [
            {"id": "fl-tokiwa", "cn": "旭川常盤圓環", "name": "常盤ロータリー（旭川）", "ep": "全劇核心", "scene": "劇中反复出現的白色雪景環狀交叉路口", "tip": "從高樓公設或安全人行道斜拍圓環雪痕，嚴禁站車道中央拍攝。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 43.77495, "lng": 142.36248, "q": "Asahikawa Hokkaido"},
            {"id": "fl-tenguyama", "cn": "小樽天狗山展望台", "name": "天狗山展望台（小樽）", "ep": "經典夜景", "scene": "男女主角重溫心動的北海道三大夜景高地", "tip": "黃昏前搭纜車上山，一次拍藍調港口燈海與展望木平台剪影。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 43.17196, "lng": 140.97210, "q": "Mount Tengu Otaru"},
            {"id": "fl-nakajima", "cn": "札幌中島公園＆天文台", "name": "中島公園・札幌市天文台", "ep": "重逢名景", "scene": "銀杏雪景步道與白色圓頂天文台", "tip": "沿公園池畔拍白圓頂建築倒影，秋季金黃銀杏與冬季積雪皆絕美。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 43.04529, "lng": 141.35245, "q": "Nakajima Park Sapporo"},
            {"id": "fl-soseigawa", "cn": "札幌創成川公園", "name": "創成川公園", "ep": "日常散步", "scene": "札幌市中心運河綠帶與電視塔遠景", "tip": "從狸小路側橋頭低角度往北拍，把水岸欄杆與札幌電視塔同框。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 43.06026, "lng": 141.35730, "q": "Soseigawa Park Sapporo"},
        ],
    },
    {
        "id": 900202,
        "kind": "drama",
        "title": "孤獨的美食家（東京實存老店篇）",
        "jp": "孤独のグルメ 東京名店",
        "area": "東京下町・吉祥寺・中野",
        "color": "#d97706",
        "alias": "孤独的美食家 孤独のグルメ 井之頭五郎 松重豐 庄助 カヤシマ 平和苑 鳥椿 しゃぶ辰",
        "points": [
            {"id": "kg-shosuke", "cn": "庄助（門前仲町燒鳥・第1季第1話）", "name": "やきとり 庄助", "ep": "S1 EP 1", "scene": "全系列開山名店！必點生青椒配雞肉丸與炒飯", "tip": "拍店門口暖簾勿拍排隊臉孔；座位少建議開店前抵達且別點太久。", "syncMain": True, "cat": "燒肉・肉料理・炸物", "lat": 35.67115, "lng": 139.79646, "q": "Monzennakacho"},
            {"id": "kg-kayashima", "cn": "カヤシマ（吉祥寺復古洋食・第1季第7話）", "name": "カヤシマ", "ep": "S1 EP 7", "scene": "招牌昭和風那不勒斯義大利麵與漢堡排套餐", "tip": "餐點上桌俯拍懷舊鐵盤與復古杯具，勿擋住其他用餐顧客走道。", "syncMain": True, "cat": "咖啡・甜點・烘焙", "lat": 35.70600, "lng": 139.57893, "q": "Kichijoji"},
            {"id": "kg-heiwaen", "cn": "平和苑（沼袋燒肉・第2季第3話）", "name": "平和苑", "ep": "S2 EP 3", "scene": "山葵牛五花配生蛋拌飯的下町人氣燒肉", "tip": "烤網特寫開柔和光拍肉片油花即可，並建議事前確認是否需訂位。", "syncMain": True, "cat": "燒肉・肉料理・炸物", "lat": 35.71865, "lng": 139.66020, "q": "Numabukuro"},
            {"id": "kg-toritsubaki", "cn": "鳥椿 鶯谷朝顔通り店（第3季第8話）", "name": "鳥椿 鶯谷朝顔通り店", "ep": "S3 EP 8", "scene": "鬱金香炸雞翅、厚切炸火腿排與雞鍋飯", "tip": "斜拍炸物拼盤與店外燈籠招牌，傍晚尖峰時段建議先點飲品。", "syncMain": True, "cat": "壽司・海鮮・和食・餐酒", "lat": 35.72067, "lng": 139.78050, "q": "Uguisudani Station"},
            {"id": "kg-pao", "cn": "キャラバンサライ包（東中野阿富汗料理）", "name": "キャラヴァンサライ包", "ep": "S3 EP 5", "scene": "羊肉鐵鍋料理與手拉麵的異國風情寶藏店", "tip": "微低角度拍冒煙鐵鍋與地毯裝飾，先禮貌確認能否拍攝店內擺設。", "syncMain": True, "cat": "壽司・海鮮・和食・餐酒", "lat": 35.70581, "lng": 139.68233, "q": "Higashi-Nakano Station"},
            {"id": "kg-shabutatsu", "cn": "しゃぶ辰 西巣鴨店（單人壽喜燒・第5季）", "name": "しゃぶ辰 西巣鴨店", "ep": "S5 EP 12", "scene": "一人一鍋國產牛里脊壽喜燒，獨旅巡禮首選", "tip": "吧檯前拍銅鍋肉片沸騰與蛋液碗特寫，避免將鏡頭朝向鄰座。", "syncMain": True, "cat": "燒肉・肉料理・炸物", "lat": 35.74418, "lng": 139.72869, "q": "Nishi-Sugamo Station"},
        ],
    },
    {
        "id": 900203,
        "kind": "drama",
        "title": "今際之國的闖關者",
        "jp": "今際の国のアリス",
        "area": "澀谷・台場・新宿",
        "color": "#dc2626",
        "alias": "今际之国的闯关者 今際の国のアリス alice in borderland netflix 澀谷",
        "points": [
            {"id": "aib-crossing", "cn": "澀谷十字路口（無人大逃殺場景）", "name": "渋谷スクランブル交差点", "ep": "S1 EP 1", "scene": "有栖等人逃進公廁後瞬間空無一人的名場面", "tip": "清晨 5 點半人潮最少，可拍出近乎劇中空曠感的十字路口。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.65950, "lng": 139.70050, "q": "Shibuya Crossing"},
            {"id": "aib-hachiko", "cn": "澀谷站前八公廣場", "name": "忠犬ハチ公像・渋谷駅", "ep": "S1 EP 1", "scene": "三人衝出後在車站前環視空城的震撼畫面", "tip": "微蹲仰拍八公與背後大樓螢幕，排隊合照時請快速輪流。", "syncMain": False, "lat": 35.65906, "lng": 139.70063, "q": "Hachiko statue Shibuya"},
            {"id": "aib-odaiba", "cn": "台場海濱公園（海濱基地氛圍）", "name": "お台場海浜公園", "ep": "S1 後段", "scene": "東京灣夜色與空曠港灣的末世視角", "tip": "藍調時分對準彩虹大橋長曝拉平海面，增添孤寂冷冽電影感。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.63108, "lng": 139.77735, "q": "Odaiba Marine Park"},
            {"id": "aib-shinjuku", "cn": "新宿西口＆歌舞伎町", "name": "新宿駅西口・歌舞伎町", "ep": "S1 / S2", "scene": "霓虹高樓交錯的東京生存遊戲街區", "tip": "從西口人行道拍高樓叢林對稱峽谷，色溫調冷藍更有 Netflix 感。", "syncMain": False, "lat": 35.69257, "lng": 139.69799, "q": "Shinjuku West Exit"},
        ],
    },
    {
        "id": 900204,
        "kind": "drama",
        "title": "半澤直樹（東京金融巡禮）",
        "jp": "半沢直樹 東京金融街",
        "area": "日本橋・東京車站・丸之內",
        "color": "#1e3a8a",
        "alias": "半泽直树 半澤直樹 hanzawa naoki 倍返 加倍奉還 三井本館 丸之內",
        "points": [
            {"id": "hz-mitsui", "cn": "日本橋三井本館（東京中央銀行原型）", "name": "三井本館", "ep": "全劇核心", "scene": "東京中央銀行本店氣勢磅礴的科林斯柱外觀", "tip": "從對街角落廣角低拍花崗岩列柱與金字銘牌，晴天上午超氣派。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.68631, "lng": 139.77315, "q": "Mitsui Main Building Nihombashi"},
            {"id": "hz-tokyosta", "cn": "東京車站丸之內赤磚站舍", "name": "東京駅丸の内駅舎", "ep": "S1 / S2", "scene": "銀行員早晨疾步奔赴總部的象徵性地標", "tip": "站行幸通中央廣場廣角對稱拍紅磚站舍與後方摩天大樓群。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.68115, "lng": 139.76598, "q": "Tokyo Station Marunouchi"},
            {"id": "hz-nihombashi", "cn": "日本橋（麒麟雕像與道路元標）", "name": "日本橋", "ep": "金融核心", "scene": "東京金融發源地與象徵展翅的青銅麒麟像", "tip": "貼近橋欄杆仰拍青銅麒麟翅膀細節，與後方百年百貨同框。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.68126, "lng": 139.77309, "q": "Nihombashi Bridge"},
            {"id": "hz-marunouchi", "cn": "丸之內仲通", "name": "丸の内仲通り", "ep": "通勤名景", "scene": "高級西裝菁英談判擦肩的筆直林蔭大道", "tip": "秋季或冬季燈飾期間站街角拍縱深透視，週末下午常改步行街。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.67517, "lng": 139.76124, "q": "Marunouchi Nakadori"},
        ],
    },
    {
        "id": 900205,
        "kind": "drama",
        "title": "月薪嬌妻（橫濱約會線）",
        "jp": "逃げるは恥だが役に立つ 横浜",
        "area": "神奈川・橫濱港未來",
        "color": "#f472b6",
        "alias": "月薪娇妻 逃避虽可耻但有用 逃げるは恥だが役に立つ nigehaji 新垣結衣 星野源 橫濱",
        "points": [
            {"id": "nh-osanbashi", "cn": "橫濱港大棧橋國際客船航廈", "name": "大さん橋", "ep": "經典海景", "scene": "木棧波浪甲板與眺望港未來摩天輪的約會地", "tip": "黃昏走上木質屋頂草坪拍船隻入港與整排港未來燈火倒影。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.45168, "lng": 139.64776, "q": "Osanbashi Pier"},
            {"id": "nh-akarenga", "cn": "橫濱紅磚倉庫", "name": "横浜赤レンガ倉庫", "ep": "約會散步", "scene": "津崎與美栗海風散步與市集約會名所", "tip": "由廣場對角線把兩棟紅磚建築與海灣大橋拉進同一個畫面。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.45240, "lng": 139.64292, "q": "Yokohama Red Brick Warehouse"},
            {"id": "nh-zohana", "cn": "象鼻公園", "name": "象の鼻パーク", "ep": "外景經典", "scene": "橫濱開港堤岸與浪漫白色小象冰淇淋咖啡", "tip": "傍晚拍堤防光雕燈箱倒映水面，買小象霜淇淋當前景打卡。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.44944, "lng": 139.64333, "q": "Zou-no-hana Park"},
            {"id": "nh-minatomirai", "cn": "橫濱港未來 21", "name": "みなとみらい21", "ep": "片尾印象", "scene": "地標大廈與摩天輪交織的橫濱浪漫夜景", "tip": "於萬國橋上長曝拍攝摩天輪倒影與雙塔天際線，三腳架穩定更佳。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.45316, "lng": 139.63007, "q": "Minato Mirai 21"},
        ],
    },
    {
        "id": 900206,
        "kind": "drama",
        "title": "哥吉拉（東京破壞路線巡禮）",
        "jp": "ゴジラ 東京上陸・破壊ルート",
        "area": "銀座・日比谷・新宿・蒲田・東京",
        "color": "#475569",
        "alias": "哥斯拉 哥吉拉 godzilla ゴジラ シン・ゴジラ 正宗哥吉拉 蒲田君 和光 東寶",
        "points": [
            {"id": "gz-wako", "cn": "銀座和光鐘樓（初代毀滅地標）", "name": "和光本館（銀座）", "ep": "1954 / -1.0", "scene": "初代哥吉拉與哥吉拉 -1.0 必摧毀的銀座鐘樓", "tip": "在銀座四丁目對角安全島仰拍鐘樓尖頂與十字路口霓虹。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.67141, "lng": 139.76501, "q": "Wako Ginza"},
            {"id": "gz-toho", "cn": "新宿東寶哥吉拉頭", "name": "ゴジラヘッド（新宿東宝ビル）", "ep": "等身大巨頭", "scene": "探出歌舞伎町大樓 8 樓咆哮的巨型哥吉拉頭", "tip": "由歌舞伎町一番街直直仰拍巨頭與紅色招牌，整點會有咆哮噴煙。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.69536, "lng": 139.70203, "q": "Shinjuku Toho Building Godzilla"},
            {"id": "gz-hibiya", "cn": "日比谷哥吉拉廣場", "name": "日比谷ゴジラスクエア", "ep": "正宗哥吉拉", "scene": "座落日比谷シャンテ前的新哥吉拉青銅像", "tip": "低角度由銅像腳下往上仰拍，把後方日比谷高樓收進巨獸背影。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.67367, "lng": 139.76032, "q": "Hibiya Chanter Godzilla"},
            {"id": "gz-kamata", "cn": "JR 蒲田車站（「蒲田君」上陸點）", "name": "蒲田駅", "ep": "シン・ゴジラ", "scene": "第二形態蒲田君沿吞川登陸並橫掃的起點", "tip": "於東口廣場拍站牌與鐵道街區，致敬電影中最初登陸東京的經典。", "syncMain": False, "lat": 35.56260, "lng": 139.71673, "q": "Kamata Station"},
            {"id": "gz-tokyosta", "cn": "東京車站丸之內站前廣場", "name": "東京駅丸の内駅前広場", "ep": "ヤシオリ作戰", "scene": "無人在來線爆彈決戰與終極冰凍的決戰現場", "tip": "夜間退到行幸通拍紅磚站舍燈火與周圍玻璃高樓，重現決戰張力。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.68153, "lng": 139.76625, "q": "Tokyo Station Marunouchi Plaza"},
        ],
    },
    # ============================================================
    # 🎮 kind: "subculture" (3 new)
    # ============================================================
    {
        "id": 900301,
        "kind": "subculture",
        "title": "人中之龍（神室町×蒼天堀×異人町）",
        "jp": "龍が如く 神室町・蒼天堀・異人町",
        "area": "新宿・大阪・橫濱",
        "color": "#b91c1c",
        "alias": "人中之龙 龍が如く yakuza like a dragon 桐生一馬 真島吾朗 歌舞伎町 道頓堀 伊勢佐木町",
        "points": [
            {"id": "yk-kabukicho", "cn": "新宿歌舞伎町一番街（神室町原型）", "name": "歌舞伎町一番街", "ep": "神室町", "scene": "桐生一馬主戰場、紅色天龍門原型霓虹牌樓", "tip": "夜幕站在對街用 35mm 廣角置中拍紅門牌樓，留意四周與個人財物。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69397, "lng": 139.70153, "q": "Kabukicho Ichibangai"},
            {"id": "yk-dotonbori", "cn": "大阪道頓堀戎橋（蒼天堀原型）", "name": "戎橋（道頓堀）", "ep": "蒼天堀", "scene": "真島吾朗主場與無數支線亂鬥的運河橋樑", "tip": "退到トンボリ河畔步道斜拍橋身與倒影，避開正中推擠人潮。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.66907, "lng": 135.50130, "q": "Ebisubashi Dotonbori"},
            {"id": "yk-isezaki", "cn": "橫濱伊勢佐木町商店街（異人町原型）", "name": "伊勢佐木町商店街", "ep": "橫濱伊勢佐木異人町", "scene": "春日一番冒險據點的懷舊商店街原型", "tip": "傍晚拍入口霓虹拱門與筆直步行街，順路品嚐橫濱下町老店。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.44320, "lng": 139.63049, "q": "Isezakicho Yokohama"},
        ],
    },
    {
        "id": 900302,
        "kind": "subculture",
        "title": "女神異聞錄 5 (P5) 東京怪盜團路線",
        "jp": "ペルソナ5 東京怪盗団ルート",
        "area": "三軒茶屋・澀谷・吉祥寺",
        "color": "#e11d48",
        "alias": "女神异闻录 persona 5 p5 p5r ペルソナ5 三軒茶屋 四軒茶屋 澀谷 吉祥寺 井之頭公園",
        "points": [
            {"id": "p5-carrot", "cn": "三軒茶屋胡蘿蔔塔＆茶澤通", "name": "キャロットタワー（三軒茶屋）", "ep": "四軒茶屋據點", "scene": "主角寄住咖哩喫茶的巷弄區域與免費展望樓", "tip": "上 26 樓免費展望台俯拍世田谷夜景，下樓拍橘紅塔身與巷弄氛圍。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.64375, "lng": 139.66922, "q": "Carrot Tower Sangenjaya"},
            {"id": "p5-shibuya", "cn": "澀谷站前廣場（怪盜團基地）", "name": "渋谷駅 ハチ公前広場", "ep": "核心集結點", "scene": "日常打工、買書與轉乘銀座線的據點", "tip": "紅黑高對比濾鏡拍站前大樓螢幕，還原 P5 介面時尚視覺張力。", "syncMain": False, "lat": 35.65906, "lng": 139.70063, "q": "Shibuya Station"},
            {"id": "p5-inokashira", "cn": "井之頭恩賜公園", "name": "井の頭恩賜公園", "ep": "P5R 吉祥寺", "scene": "散步談心、踩天鵝船提升羈絆的綠蔭湖畔", "tip": "從七井橋俯拍池面天鵝船與兩岸紅葉或櫻花，午後逆光波光極美。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.69891, "lng": 139.57870, "q": "Inokashira Park"},
            {"id": "p5-kichijoji", "cn": "吉祥寺 Sunroad 商店街", "name": "吉祥寺サンロード商店街", "ep": "P5R 新地圖", "scene": "逛雜貨、飛鏢酒吧與吃牛肉丸的熱鬧商店街", "tip": "從站北口拱廊入口往內長焦壓縮招牌林立感，避開週六午後擁擠。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.70504, "lng": 139.58051, "q": "Kichijoji Sunroad"},
        ],
    },
    {
        "id": 900303,
        "kind": "subculture",
        "title": "Hololive／VSinger／BLUE GIANT 東京音樂朝聖線",
        "jp": "ホロライブ・VTuber・BLUE GIANT 東京音楽",
        "area": "東京・秋葉原・澀谷・青山・新宿",
        "color": "#7c3aed",
        "alias": "hololive vtuber vsinger blue giant 藍色巨星 東京車站 radio會館 tower records 武道館 blue note pit inn",
        "points": [
            {"id": "mu-hololive", "cn": "東京車站一番街 Hololive Official Shop", "name": "東京駅一番街 キャラクターストリート", "ep": "VTuber 官方店", "scene": "地下一樓動漫街內的官方常設周邊據點", "tip": "在外部通道拍看板與視覺牆，店內陳列請遵守店家拍攝規範。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.68239, "lng": 139.76874, "q": "Tokyo Character Street"},
            {"id": "mu-radio", "cn": "秋葉原 Radio 會館", "name": "秋葉原ラジオ会館", "ep": "次文化殿堂", "scene": "集結周邊、唱片與合作快閃的黃標大樓", "tip": "從 JR 電器街口廣場廣角仰拍整棟建築與經典黃色看板。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69811, "lng": 139.77199, "q": "Akihabara Radio Kaikan"},
            {"id": "mu-tower", "cn": "澀谷 TOWER RECORDS", "name": "タワーレコード渋谷店", "ep": "NO MUSIC NO LIFE", "scene": "9 層樓音樂殿堂與各大樂團簽名展牆", "tip": "在斜對角拍黃底紅字巨幅招牌，館內活動簽名板注意禁拍標示。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.66189, "lng": 139.70110, "q": "Tower Records Shibuya"},
            {"id": "mu-budokan", "cn": "日本武道館", "name": "日本武道館", "ep": "演唱會頂點", "scene": "無數歌手、樂團與 VTuber 夢寐以求的八角屋頂聖地", "tip": "由田安門往內正對屋頂黃金蔥花寶珠拍照，櫻花季護城河最壯觀。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.69336, "lng": 139.74987, "q": "Nippon Budokan"},
            {"id": "mu-bluenote", "cn": "南青山 Blue Note Tokyo", "name": "ブルーノート東京", "ep": "爵士殿堂", "scene": "《BLUE GIANT》等無數樂手嚮往的傳奇爵士俱樂部", "tip": "入夜拍門口藍光霓虹招牌與階梯入口，演出進行中嚴禁攝影。", "syncMain": True, "cat": "壽司・海鮮・和食・餐酒", "lat": 35.66280, "lng": 139.71800, "q": "Minami-Aoyama Tokyo"},
            {"id": "mu-pitinn", "cn": "新宿 Pit Inn", "name": "新宿ピットイン", "ep": "傳奇爵士 Live", "scene": "從地下空間孕育日本爵士靈魂的經典據點", "tip": "僅在地面層門口招牌合影紀念，地下演出廳開演時嚴禁錄音錄影。", "syncMain": True, "cat": "壽司・海鮮・和食・餐酒", "lat": 35.69065, "lng": 139.70733, "q": "Shinjuku Ni-chome"},
        ],
    },
    # ============================================================
    # ⚓ kind: "niche" (3 new — NO Oarai!)
    # ============================================================
    {
        "id": 900401,
        "kind": "niche",
        "title": "日本軍艦×軍武×生存遊戲聖地",
        "jp": "軍艦・航空・ミリタリー聖地",
        "area": "吳市・橫須賀・舞鶴・各務原・秋葉原",
        "color": "#4d7c0f",
        "alias": "军舰 军武 生存游戏 軍艦 軍武 生存遊戲 大和博物館 鐵鯨館 三笠公園 舞鶴 航空宇宙博物館 秋葉原軍品",
        "points": [
            {"id": "ml-yamato", "cn": "廣島吳市 大和博物館", "name": "呉市海事歴史科学館（大和ミュージアム）", "ep": "戰艦大和", "scene": "1/10 比例戰艦大和模型與海軍造船史重鎮", "tip": "從館內二樓迴廊斜俯拍 26.3 公尺大和全艦，搭配暗調更有金屬感。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.24118, "lng": 132.55588, "q": "Yamato Museum Kure"},
            {"id": "ml-tetsu", "cn": "吳市 鐵鯨館（海上自衛隊史料館）", "name": "てつのくじら館", "ep": "退役潛艦", "scene": "真實除役大型潛艦「秋潮」矗立街頭的免費展館", "tip": "於人行道遠退廣角低角度仰拍黑鋼艦身，壓迫感直逼巨獸。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.24216, "lng": 132.55532, "q": "JMSDF Kure Museum"},
            {"id": "ml-mikasa", "cn": "橫須賀 三笠公園（紀念艦三笠）", "name": "三笠公園・記念艦三笠", "ep": "日俄戰爭名艦", "scene": "世界僅存前無畏艦保存艦與東鄉平八郎像", "tip": "在廣場正面側斜拍主砲與艦橋，晴天搭配藍天海風線條銳利。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.28538, "lng": 139.67405, "q": "Mikasa Park Yokosuka"},
            {"id": "ml-yokosuka-port", "cn": "橫須賀軍港巡禮船碼頭", "name": "YOKOSUKA 軍港めぐり 汐入桟橋", "ep": "現役護衛艦", "scene": "唯一能近距離出海巡覽美日軍艦的航線", "tip": "登船搶二樓右側露天座位，用長焦穩拍停泊艦影與港灣天際。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.28224, "lng": 139.66195, "q": "Yokosuka naval base"},
            {"id": "ml-dobuita", "cn": "橫須賀 どぶ板通り", "name": "どぶ板通り", "ep": "橫須賀夾克", "scene": "美軍文化、刺繡夾克與海軍咖哩聚集的老街", "tip": "傍晚霓虹亮起後拍夾克店櫥窗與漢堡招牌，避開酒醉人群。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.28189, "lng": 139.66575, "q": "Dobuita Street Yokosuka"},
            {"id": "ml-maizuru", "cn": "京都舞鶴 紅磚公園", "name": "舞鶴赤れんがパーク", "ep": "海軍倉庫群", "scene": "明治大正舊海軍彈藥魚雷紅磚倉庫群", "tip": "走進磚造倉庫間巷道拍對稱延伸透視，雨後反光拍軍服感極帥。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.47556, "lng": 135.38285, "q": "Maizuru Red Brick Park"},
            {"id": "ml-kakamigahara", "cn": "岐阜各務原 航空宇宙博物館", "name": "岐阜かかみがはら航空宇宙博物館", "ep": "名機實物", "scene": "收錄飛燕戰鬥機與火箭實物的頂尖航太館", "tip": "從挑高機庫二樓俯拍整排戰機機翼陣列，館內建議調大光圈。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.38775, "lng": 136.86271, "q": "Gifu-Kakamigahara Air and Space Museum"},
            {"id": "ml-akiba-mil", "cn": "秋葉原軍品街（S&Graf 周邊）", "name": "秋葉原ミリタリーショップ街", "ep": "生存遊戲", "scene": "集結裝備、迷彩復刻與模型槍械的末廣町商圈", "tip": "僅拍街道大樓與看板，購買裝備與配件須嚴守日本槍刀法規及海關。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.70320, "lng": 139.77150, "q": "Suehirocho Station Tokyo"},
        ],
    },
    {
        "id": 900402,
        "kind": "niche",
        "title": "日系古著＆岡山丹寧朝聖線",
        "jp": "古着・岡山デニム聖地",
        "area": "岡山兒島・東京・大阪",
        "color": "#1d4ed8",
        "alias": "古着 古著 丹宁 丹寧 牛仔裤 兒島 高圓寺 下北澤 貓街 中目黑 美國村 南堀江",
        "points": [
            {"id": "vt-kojima", "cn": "岡山兒島 牛仔褲街", "name": "児島ジーンズストリート", "ep": "丹寧發源地", "scene": "垂掛整排丹寧布與手工單寧工房林立的傳奇街道", "tip": "抬頭廣角拍頭頂高掛的丹寧牛仔褲與藍染路面，晴天色彩最亮。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 34.46905, "lng": 133.80244, "q": "Kojima Jeans Street"},
            {"id": "vt-koenji", "cn": "高圓寺古著街（PAL 商店街周邊）", "name": "高円寺パル商店街・古着屋街", "ep": "古著一級戰區", "scene": "上百家日美歐古著與黑膠咖啡交織的次文化街", "tip": "在拱廊與小巷拍招牌與牛仔布櫥窗，試衣或店內陳列先詢問。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.70459, "lng": 139.64906, "q": "Koenji Tokyo"},
            {"id": "vt-shimokita", "cn": "下北澤古著區", "name": "下北沢 古着街", "ep": "年輕古著聚落", "scene": "密度超高、步行可逛一整天的寶藏二手服飾區", "tip": "找塗鴉牆與木屋店面拍街頭穿搭，假日午後記得避開狹巷逆行。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.66157, "lng": 139.66706, "q": "Shimokitazawa"},
            {"id": "vt-catstreet", "cn": "原宿貓街（Cat Street）", "name": "キャットストリート（原宿）", "ep": "潮流選物", "scene": "串連原宿與澀谷的精品古著、戶外與選物大道", "tip": "站在曲折步道角落拍層次感建築玻璃與行道樹，晴天午後光影美。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.66680, "lng": 139.70522, "q": "Cat Street Harajuku"},
            {"id": "vt-nakame", "cn": "中目黑選物古著區", "name": "中目黒 セレクト・古着エリア", "ep": "職人丹寧", "scene": "目黑川畔高質感古著店、職人品牌與烘焙咖啡", "tip": "沿河畔步道拍紅磚低層店舖倒影，建議平日上午輕鬆慢逛。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.64390, "lng": 139.69990, "q": "Nakameguro"},
            {"id": "vt-amemura", "cn": "大阪美國村＆南堀江（Orange Street）", "name": "アメリカ村・南堀江オレンジストリート", "ep": "關西古著聖地", "scene": "三角公園周邊與橘街選物匯聚的關西潮流心臟", "tip": "先拍街角塗鴉牆與三角公園氛圍，往西拐入南堀江拍簡約木門店。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 34.67102, "lng": 135.49550, "q": "Amerikamura Osaka"},
        ],
    },
    {
        "id": 900403,
        "kind": "niche",
        "title": "安藤忠雄建築＆瀨戶內海藝術巡禮",
        "jp": "安藤忠雄建築・瀬戸内アート巡礼",
        "area": "大阪・北海道・神戶・直島・淡路",
        "color": "#52525b",
        "alias": "安藤忠雄 濑户内海 瀨戶內海 光之教堂 水之教堂 風之教堂 地中美術館 倍樂生 淡路夢舞台 直島",
        "points": [
            {"id": "aa-hikari", "cn": "大阪 光之教堂（茨木春日丘教會）", "name": "光の教会（茨木春日丘教会）", "ep": "建築三部曲", "scene": "清水模裂開的十字架光束，安藤忠雄代表傑作", "tip": "開放參觀需官方事前預約；靜音拍照禁用閃光燈並以橫幅收光十字。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.81852, "lng": 135.53711, "q": "Church of the Light Ibaraki"},
            {"id": "aa-mizu", "cn": "北海道 水之教堂（占冠 Tomamu）", "name": "水の教会", "ep": "建築三部曲", "scene": "白樺林水池中央矗立的靜謐鋼骨十字架", "tip": "通常晚間開放限時參觀，建議放穩相機拍倒映水池的冷藍微光。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 43.06373, "lng": 142.62624, "q": "Church on the Water Tomamu"},
            {"id": "aa-kaze", "cn": "神戶 風之教堂（六甲之教會）", "name": "風の教会（六甲の教会）", "ep": "建築三部曲", "scene": "六甲山毛玻璃長廊引導視線直望海景的教堂", "tip": "請先確認開放檔期；由玻璃迴廊尾端回拍對稱光影幾何線條。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.75639, "lng": 135.24556, "q": "Church of the Wind Kobe"},
            {"id": "aa-chichu", "cn": "直島 地中美術館", "name": "地中美術館", "ep": "瀨戶內藝術", "scene": "埋入山腹完全利用自然採光的莫內與光影殿堂", "tip": "館內全面禁拍，只在入口售票亭外與往港口的瀨戶內海景坡道取景。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.44780, "lng": 133.98476, "q": "Chichu Art Museum Naoshima"},
            {"id": "aa-benesse", "cn": "直島 倍樂生之家美術館", "name": "ベネッセハウス ミュージアム", "ep": "瀨戶內藝術", "scene": "結合海崖美術館與旅宿的開放式清水模建築", "tip": "由戶外草坪廣場拍清水模長牆與蔚藍瀨戶內海，黃昏光影柔和。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.44530, "lng": 133.99070, "q": "Benesse House Naoshima"},
            {"id": "aa-awaji", "cn": "兵庫 淡路夢舞台（百段苑）", "name": "淡路夢舞台・百段苑", "ep": "大型地景", "scene": "100 座階梯花壇俯瞰大阪灣的宏偉紀念建築群", "tip": "站百段苑最高層往海平線對稱俯拍幾何方格花壇，晴天層次超強。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 34.56098, "lng": 135.00688, "q": "Awaji Yumebutai"},
        ],
    },
    # ============================================================
    # 🤡 kind: "meme" (3 new)
    # ============================================================
    {
        "id": 900501,
        "kind": "meme",
        "title": "爆紅打卡迷因組",
        "jp": "バズり写真・定番ミームスポット",
        "area": "山梨・新宿・大阪・東京・京都",
        "color": "#ec4899",
        "alias": "爆红 迷因 打卡 富士山 lawson 3d 巨貓 固力果 赤羽橋 朝日 金火焰 鴨川 等間隔",
        "points": [
            {"id": "mm-lawson", "cn": "河口湖富士山 LAWSON", "name": "ローソン 河口湖駅前店", "ep": "全網爆紅", "scene": "藍白招牌屋頂直接長出整座雪白富士山的奇景", "tip": "清晨逆光少且人少；請守在對面人行道安全線內，嚴禁闖紅燈橫跨。", "syncMain": False, "lat": 35.49860, "lng": 138.76710, "q": "Kawaguchiko Station Mount Fuji"},
            {"id": "mm-3dcat", "cn": "新宿東口 3D 巨貓（Cross Shinjuku）", "name": "クロス新宿ビジョン", "ep": "裸視 3D", "scene": "不時睡著打呼、探頭俯瞰行人路口的三花巨貓", "tip": "由東口廣場斜下方仰拍，等待整點前 3D 動作出現時用錄影模式。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 35.69268, "lng": 139.70082, "q": "Shinjuku East Exit"},
            {"id": "mm-glico", "cn": "道頓堀固力果跑跑人", "name": "道頓堀グリコサイン", "ep": "關西迷因", "scene": "大阪必舉雙手比姿勢合影的傳奇巨型看板", "tip": "走下河畔木棧道低角度拍避免橋上人海，也能用招牌背影做剪影。", "syncMain": True, "cat": "購物・古著・選物・商圈", "lat": 34.66893, "lng": 135.50105, "q": "Dotonbori Glico sign"},
            {"id": "mm-akabane", "cn": "東京鐵塔 赤羽橋仰拍點", "name": "赤羽橋交差点", "ep": "經典神角", "scene": "街道兩側大樓夾出無遮蔽巨型東京鐵塔的點位", "tip": "入夜點燈後站安全人行道退幾步使用中焦段壓縮，切勿站斑馬線拍。", "syncMain": False, "lat": 35.65577, "lng": 139.74485, "q": "Akabanebashi Tokyo Tower"},
            {"id": "mm-asahi", "cn": "淺草 朝日金火焰（啤酒總部）", "name": "スーパードライホール（吾妻橋）", "ep": "經典吐槽", "scene": "遠看像黃金筋斗雲又被戲稱黃金大便的建築", "tip": "於吾妻橋欄杆邊側拍金色流線火焰，晴空塔同框會更有對比幽默。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.70983, "lng": 139.80032, "q": "Asahi Beer Hall Asakusa"},
            {"id": "mm-kamogawa", "cn": "京都鴨川等間隔＆出町柳跳烏龜", "name": "鴨川デルタ・鴨川等間隔", "ep": "等間隔法則", "scene": "情侶總會神奇維持相同距離並排坐河岸的名梗", "tip": "黃昏從橋上遠拍河岸情侶等距陣列剪影，記得不要貼臉打擾路人。", "syncMain": True, "cat": "自然風景・公園・展望", "lat": 35.03012, "lng": 135.77174, "q": "Kamogawa Delta"},
        ],
    },
    {
        "id": 900502,
        "kind": "meme",
        "title": "奇葩站名＆巨物恐懼症組",
        "jp": "珍駅名・巨大像スポット",
        "area": "全日本跨縣市（大分・北海道・高知・鳥取・仙台・茨城・大阪）",
        "color": "#f59e0b",
        "alias": "奇葩站名 巨物恐惧症 宇佐 USA 增毛 半家 戀山形 我孫子 仙台大觀音 牛久大佛 頭大佛 太陽之塔",
        "points": [
            {"id": "qm-usa", "cn": "大分 JR 宇佐（USA）站", "name": "宇佐駅", "ep": "最強錯覺", "scene": "紅白星條配色站牌寫著「USA」的九州話題小站", "tip": "置中拍白底黑字大大的「USA」站牌，假裝秒飛美國西岸打卡。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 33.53219, "lng": 131.41200, "q": "Usa Station Oita"},
            {"id": "qm-mashike", "cn": "北海道 舊增毛站", "name": "旧増毛駅", "ep": "生髮許願", "scene": "諧音「增加毛量」的廢線保存木造海邊終點站", "tip": "摸完月台木樁再與「増毛」站牌正面合照，冬季海風大注意保暖。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 43.85721, "lng": 141.52711, "q": "Mashike Station"},
            {"id": "qm-hage", "cn": "高知 JR 半家站", "name": "半家駅", "ep": "禿頭神站", "scene": "日文讀音「Hage（禿頭）」常與增毛站成對朝聖", "tip": "在高架簡陋月台合拍「半家」綠標站牌，買對組紀念車票更完整。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 33.20154, "lng": 132.79153, "q": "Hage Station"},
            {"id": "qm-koiyamagata", "cn": "鳥取 戀山形站", "name": "恋山形駅", "ep": "粉紅暴擊", "scene": "全站從候車亭到垃圾桶都漆成桃粉紅的秘境小站", "tip": "利用廣角拍整座粉紅月台配山林綠意，情侶可掛愛心繪馬紀念。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 35.25600, "lng": 134.27898, "q": "Koi-Yamagata Station"},
            {"id": "qm-abiko", "cn": "大阪 我孫子站", "name": "我孫子駅（大阪）", "ep": "漢字驚喜", "scene": "中文旅人總忍不住一笑拍照的關西熱門漢字站名", "tip": "於月台柱或站口拍「我孫子」招牌，勿擋閘門與上下車動線。", "syncMain": True, "cat": "交通・車站・機場・港", "lat": 34.60021, "lng": 135.51275, "q": "Abiko Station Osaka"},
            {"id": "qm-sendai-kannon", "cn": "仙台大觀音（百米巨像壓迫感）", "name": "仙台大観音", "ep": "巨物震撼", "scene": "高 100 公尺白色觀音像矗立住宅區背後的超現實感", "tip": "從山下馬路用長焦壓縮視角拍攝民宅屋頂後方聳立的巨白背影。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 38.30050, "lng": 140.82363, "q": "Sendai Daikannon"},
            {"id": "qm-ushiku", "cn": "茨城 牛久大佛（120m 金氏巨像）", "name": "牛久大仏", "ep": "巨物頂點", "scene": "高度 120 公尺世界最高等級青銅大佛，體感震撼", "tip": "沿筆直參道置中廣角取景，放入行人作為比例尺最能展現巨大。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.98265, "lng": 140.22025, "q": "Ushiku Daibutsu"},
            {"id": "qm-atama", "cn": "北海道 真駒內頭大佛（安藤忠雄）", "name": "真駒内滝野霊園 頭大仏", "ep": "薰衣草佛首", "scene": "僅露出大佛頂端的震撼丘陵建築，夏季紫花海包圍", "tip": "夏天先由水庭遠拍只露頭頂的構圖，再走隧道內仰望天井天光。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 42.92532, "lng": 141.37767, "q": "Hill of the Buddha Sapporo"},
            {"id": "qm-taiyo", "cn": "大阪 太陽之塔（萬博紀念公園）", "name": "太陽の塔", "ep": "岡本太郎", "scene": "1970 大阪萬博傳奇地標，背面還有神秘黑色太陽", "tip": "先在正面廣場低拍金色巨臉與雙臂，繞到背面必補拍黑色太陽。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 34.80951, "lng": 135.53240, "q": "Tower of the Sun"},
        ],
    },
    {
        "id": 900503,
        "kind": "meme",
        "title": "獵奇博物館＆廢墟奇觀組",
        "jp": "珍スポット・巨大地下空間・廃墟遺産",
        "area": "東京・金澤・埼玉・栃木・長崎",
        "color": "#10b981",
        "alias": "猎奇 废墟 奇观 目黑寄生蟲館 金澤21世紀美術館 泳池 首都圈外郭放水路 地下神殿 大谷資料館 軍艦島 端島",
        "points": [
            {"id": "bm-parasite", "cn": "目黑寄生蟲館（免費獵奇名所）", "name": "目黒寄生虫館", "ep": "超冷門無料", "scene": "全球少見寄生蟲專館，8.8 公尺裂頭絛蟲標本鎮館", "tip": "僅拍標本展示櫃勿開閃光燈；二樓商店徽章與 T 恤相當有話題性。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.63170, "lng": 139.70667, "q": "Meguro Parasitological Museum"},
            {"id": "bm-kanazawa21", "cn": "金澤 21 世紀美術館泳池", "name": "金沢21世紀美術館（スイミング・プール）", "ep": "視覺錯覺", "scene": "站在池底彷彿潛入深藍水下的超現實裝置藝術", "tip": "水下區需當日預約限時進入，可由池上往下拍朋友「水底揮手」。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.56084, "lng": 136.65821, "q": "21st Century Museum of Contemporary Art Kanazawa"},
            {"id": "bm-gcan", "cn": "埼玉 首都圈外郭放水路（地下神殿）", "name": "首都圏外郭放水路 龍Q館", "ep": "59根巨柱", "scene": "防洪調壓水槽矗立 59 根 18 公尺高巨型混凝土柱", "tip": "務必事前官網預約導覽；廣角拍柱列對稱並在人旁凸顯宏偉比例。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 35.99110, "lng": 139.78057, "q": "Metropolitan Area Outer Underground Discharge Channel"},
            {"id": "bm-oya", "cn": "栃木 大谷資料館（地下採石場）", "name": "大谷資料館", "ep": "地下迷宮", "scene": "廣達兩萬平方公尺且常年僅約 8 度的神秘地下石窟", "tip": "多帶薄外套！利用彩色投射燈柱側逆光拍粗獷岩壁紋理與剪影。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 36.59996, "lng": 139.82475, "q": "Oya History Museum"},
            {"id": "bm-gunkanjima", "cn": "長崎 軍艦島（端島）", "name": "端島（軍艦島）", "ep": "世界遺產廢墟", "scene": "曾經人口密度世界最高的海上炭礦水泥廢墟島", "tip": "僅可跟隨登島遊船團活動，備長焦拍船側遠眺完整戰艦輪廓全景。", "syncMain": True, "cat": "神社・寺廟・城堡・文化", "lat": 32.62769, "lng": 129.73826, "q": "Hashima Island"},
        ],
    },
]

BAD_TITLE_TOKENS = (
    ".svg", ".pdf", ".ogg", ".webm", ".tif", ".tiff",
    "map", "icon", "logo", "flag", "coat_of_arms", "chart", "diagram",
    "emblem", "locator", "location_dot", "blank", "stub",
)

# Verified Wikimedia Commons File titles for precision overrides & missing-photo backfill
CURATED_COMMONS_FILES = {
    "btr-shelter": "File:SHELTER.jpg",
    "gb-ginzan": "File:Evening twilight in Ginzan Onsen town January 2022 A.jpg",
    "sd-kugenuma": "File:Kugenuma Beach, viewing Mt. Fuji.jpg",
    "mg-omokage": "File:Toden-SA29-Omokagebashi-station-platform-20181214-143646.jpg",
    "gbc-kawasaki-sta": "File:川崎アゼリア入口(JR川崎駅東口).jpg",
    "atr-minatomirai": "File:20250101 Rinko Park 130211.jpg",
    "sg-ochanomizu": "File:JRE-Chuo-Line-Ochanomizu-Sta-Hijiribashi 2025.jpg",
    "bk-shibuya": "File:Tokyo Shibuya Scramble Crossing 2018-10-09.jpg",
    "nagi-hatasu": "File:JR Central Hadasu Station Platform, Mie Pref.jpg",
    "hg-wada": "File:Ogi Shirakawa21s3s3999.jpg",
    "hg-deai": "File:Deai-bashi Bridge in Winter, Shirakawa-go 2015.jpg",
    "mdd-kamakura": "File:230128 Yuigahama Kamakura Kanagawa pref Japan02s3.jpg",
    "ano-bridge": "File:Chichibu Kyu-titibubasi 1.jpg",
    "ano-jorinji": "File:Jorin-ji (Chichibu, Saitama) 04.jpg",
    "ddd-higashimurayama": "File:Higashi-Murayama Station 202011-2.jpg",
    "aa-hikari": "File:Ibaraki Kasugaoka Church light cross.jpg",
    "qm-hage": "File:Hage station 01.jpg",
    "qm-koiyamagata": "File:恋山形駅(2017年).jpg",
    "qm-atama": "File:Hill of the Buddha, Makomanai Takino Cemetery 1 - Jul 11, 2020.jpg",
    "bm-gcan": "File:Kasukabe2006 06 07.JPG",
}


def fetch_commons_thumb(query: str, lat: float, lng: float, cache: dict, jp_name: str = "", curated_file: str = "") -> tuple[dict, bool]:
    key = f"{query}|{lat:.4f},{lng:.4f}"
    if curated_file:
        expected = curated_file.replace(" ", "_")
        existing = cache.get(key)
        if existing and existing.get("image"):
            orig_unq = urllib.parse.unquote(existing.get("originURL", "")).replace(" ", "_")
            if expected in orig_unq:
                return existing, True
    elif key in cache and cache[key].get("image"):
        return cache[key], True

    result = {
        "image": "",
        "origin": "OpenStreetMap",
        "originURL": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=17/{lat}/{lng}",
    }

    def pick_best(pages_dict, allow_curated: bool = False):
        for p in pages_dict.values():
            title = p.get("title", "").lower()
            if not allow_curated and any(tok in title for tok in BAD_TITLE_TOKENS):
                continue
            ii_list = p.get("imageinfo") or []
            if not ii_list:
                continue
            ii = ii_list[0]
            mime = (ii.get("mime") or "").lower()
            if mime and not (mime.startswith("image/jpeg") or mime.startswith("image/png") or mime.startswith("image/webp")):
                continue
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

    def get_json(url: str, max_attempts: int = 2):
        for attempt in range(max_attempts):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=10) as r:
                    return json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                if e.code == 429 and attempt + 1 < max_attempts:
                    time.sleep(1.5 * (attempt + 1))
                    continue
                return None
            except Exception:
                return None
        return None

    # 0. Exact curated Commons file lookup (used for precision fixes & verified backfill)
    if curated_file:
        params0 = urllib.parse.urlencode({
            "action": "query",
            "titles": curated_file,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 480,
            "format": "json",
        })
        data0 = get_json(f"https://commons.wikimedia.org/w/api.php?{params0}", max_attempts=3)
        if data0:
            picked0 = pick_best((data0.get("query") or {}).get("pages") or {}, allow_curated=True)
            if picked0:
                cache[key] = picked0
                return picked0, False

    # 1. Try geosearch within 350m first for genuine on-spot photography
    params = urllib.parse.urlencode({
        "action": "query",
        "generator": "geosearch",
        "ggsprimary": "all",
        "ggsnamespace": 6,
        "ggsradius": 350,
        "ggscoord": f"{lat}|{lng}",
        "ggslimit": 8,
        "prop": "imageinfo",
        "iiprop": "url|mime|extmetadata",
        "iiurlwidth": 480,
        "format": "json",
    })
    data = get_json(f"https://commons.wikimedia.org/w/api.php?{params}")
    if data:
        picked = pick_best((data.get("query") or {}).get("pages") or {})
        if picked:
            cache[key] = picked
            return picked, False

    # 2. Fallback: text search on Wikimedia Commons File namespace
    if query:
        params2 = urllib.parse.urlencode({
            "action": "query",
            "generator": "search",
            "gsrsearch": f"{query} Japan",
            "gsrnamespace": 6,
            "gsrlimit": 8,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 480,
            "format": "json",
        })
        data2 = get_json(f"https://commons.wikimedia.org/w/api.php?{params2}")
        if data2:
            picked2 = pick_best((data2.get("query") or {}).get("pages") or {})
            if picked2:
                cache[key] = picked2
                return picked2, False

    # 3. Fallback: Japanese landmark name search on Wikimedia Commons File namespace
    if jp_name:
        params3 = urllib.parse.urlencode({
            "action": "query",
            "generator": "search",
            "gsrsearch": jp_name,
            "gsrnamespace": 6,
            "gsrlimit": 8,
            "prop": "imageinfo",
            "iiprop": "url|mime|extmetadata",
            "iiurlwidth": 480,
            "format": "json",
        })
        data3 = get_json(f"https://commons.wikimedia.org/w/api.php?{params3}")
        if data3:
            picked3 = pick_best((data3.get("query") or {}).get("pages") or {})
            if picked3:
                cache[key] = picked3
                return picked3, False

    cache[key] = result
    return result, False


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
    missing_img = []
    by_kind = {}

    for w in WORKS:
        kind = w.get("kind", "anime")
        by_kind[kind] = by_kind.get(kind, 0) + 1
        pts_out = []
        for pt in w["points"]:
            info, was_cached = fetch_commons_thumb(
                pt.get("q", ""),
                pt["lat"],
                pt["lng"],
                cache,
                pt.get("name", ""),
                curated_file=CURATED_COMMONS_FILES.get(pt["id"], ""),
            )
            if not was_cached:
                time.sleep(0.35)
            total_pts += 1
            if info["image"]:
                with_img += 1
            else:
                missing_img.append(pt["id"])
            if total_pts % 20 == 0:
                print(f"Progress: {total_pts} pts ({with_img} w/ photo)", flush=True)
                CACHE_JSON.parent.mkdir(parents=True, exist_ok=True)
                CACHE_JSON.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
            item = {
                "id": pt["id"],
                "cn": pt["cn"],
                "name": pt["name"],
                "ep": pt["ep"],
                "scene": pt.get("scene", ""),
                "tip": pt.get("tip", ""),
                "syncMain": bool(pt.get("syncMain", False)),
                "lat": pt["lat"],
                "lng": pt["lng"],
                "image": info["image"],
                "origin": info["origin"],
                "originURL": info["originURL"],
            }
            if pt.get("cat"):
                item["cat"] = pt["cat"]
            pts_out.append(item)
        out_works.append({
            "id": w["id"],
            "kind": kind,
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

    print(f"Built {len(out_works)} works {by_kind}, {total_pts} points ({with_img}/{total_pts} = {100.0*with_img/total_pts:.1f}% with Wikimedia Commons photos) -> {OUT_JS}")
    if missing_img:
        print(f"Missing photos ({len(missing_img)}): {missing_img}")


if __name__ == "__main__":
    main()
