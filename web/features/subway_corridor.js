(() => {
  "use strict";

  const SUBWAY_PASS_IDS = new Set([
    "tokyo_subway",
    "kyoto_bus_subway",
    "kansai_railway_pass",
    "fukuoka_tourist_pass",
    "sendai_marugoto",
    "okinawa_bus_pass",
  ]);

  const LINE_DEFS = [
    {
      id: "tokyo_ginza", pref: "東京都", color: "#f39700",
      zh: "東京 Metro 銀座線", en: "Ginza Line", ja: "銀座線", ko: "긴자선",
      stations: [
        ["澀谷", "Shibuya", "渋谷", 35.6580, 139.7016],
        ["表參道", "Omotesando", "表参道", 35.6652, 139.7124],
        ["青山一丁目", "Aoyama-itchome", "青山一丁目", 35.6728, 139.7242],
        ["赤坂見附", "Akasaka-mitsuke", "赤坂見附", 35.6768, 139.7370],
        ["虎之門", "Toranomon", "虎ノ門", 35.6702, 139.7499],
        ["新橋", "Shimbashi", "新橋", 35.6664, 139.7583],
        ["銀座", "Ginza", "銀座", 35.6717, 139.7650],
        ["日本橋", "Nihombashi", "日本橋", 35.6825, 139.7745],
        ["神田", "Kanda", "神田", 35.6918, 139.7709],
        ["上野", "Ueno", "上野", 35.7138, 139.7773],
        ["淺草", "Asakusa", "浅草", 35.7119, 139.7984],
      ],
    },
    {
      id: "tokyo_marunouchi", pref: "東京都", color: "#e60012",
      zh: "東京 Metro 丸之內線", en: "Marunouchi Line", ja: "丸ノ内線", ko: "마루노우치선",
      stations: [
        ["新宿", "Shinjuku", "新宿", 35.6909, 139.7003],
        ["新宿御苑前", "Shinjuku-gyoemmae", "新宿御苑前", 35.6885, 139.7107],
        ["四谷", "Yotsuya", "四ツ谷", 35.6860, 139.7302],
        ["赤坂見附", "Akasaka-mitsuke", "赤坂見附", 35.6768, 139.7370],
        ["霞關", "Kasumigaseki", "霞ケ関", 35.6736, 139.7510],
        ["銀座", "Ginza", "銀座", 35.6717, 139.7650],
        ["東京", "Tokyo", "東京", 35.6812, 139.7671],
        ["大手町", "Otemachi", "大手町", 35.6867, 139.7639],
        ["御茶之水", "Ochanomizu", "御茶ノ水", 35.7005, 139.7640],
        ["後樂園", "Korakuen", "後楽園", 35.7079, 139.7519],
        ["池袋", "Ikebukuro", "池袋", 35.7295, 139.7109],
      ],
    },
    {
      id: "tokyo_hibiya", pref: "東京都", color: "#9caeb7",
      zh: "東京 Metro 日比谷線", en: "Hibiya Line", ja: "日比谷線", ko: "히비야선",
      stations: [
        ["中目黑", "Naka-meguro", "中目黒", 35.6443, 139.6991],
        ["惠比壽", "Ebisu", "恵比寿", 35.6467, 139.7101],
        ["六本木", "Roppongi", "六本木", 35.6628, 139.7314],
        ["虎之門之丘", "Toranomon Hills", "虎ノ門ヒルズ", 35.6673, 139.7495],
        ["日比谷", "Hibiya", "日比谷", 35.6749, 139.7596],
        ["銀座", "Ginza", "銀座", 35.6717, 139.7650],
        ["築地", "Tsukiji", "築地", 35.6681, 139.7726],
        ["人形町", "Ningyocho", "人形町", 35.6863, 139.7822],
        ["秋葉原", "Akihabara", "秋葉原", 35.6984, 139.7731],
        ["上野", "Ueno", "上野", 35.7138, 139.7773],
        ["北千住", "Kita-senju", "北千住", 35.7496, 139.8049],
      ],
    },
    {
      id: "tokyo_chiyoda", pref: "東京都", color: "#009944",
      zh: "東京 Metro 千代田線", en: "Chiyoda Line", ja: "千代田線", ko: "치요다선",
      stations: [
        ["代代木公園", "Yoyogi-koen", "代々木公園", 35.6691, 139.6901],
        ["明治神宮前", "Meiji-jingumae", "明治神宮前", 35.6688, 139.7026],
        ["表參道", "Omotesando", "表参道", 35.6652, 139.7124],
        ["乃木坂", "Nogizaka", "乃木坂", 35.6669, 139.7263],
        ["赤坂", "Akasaka", "赤坂", 35.6721, 139.7365],
        ["日比谷", "Hibiya", "日比谷", 35.6749, 139.7596],
        ["大手町", "Otemachi", "大手町", 35.6867, 139.7639],
        ["新御茶之水", "Shin-ochanomizu", "新御茶ノ水", 35.6970, 139.7652],
        ["根津", "Nezu", "根津", 35.7176, 139.7658],
        ["千駄木", "Sendagi", "千駄木", 35.7254, 139.7633],
      ],
    },
    {
      id: "tokyo_hanzomon", pref: "東京都", color: "#8f76d6",
      zh: "東京 Metro 半藏門線", en: "Hanzomon Line", ja: "半蔵門線", ko: "한조몬선",
      stations: [
        ["澀谷", "Shibuya", "渋谷", 35.6580, 139.7016],
        ["表參道", "Omotesando", "表参道", 35.6652, 139.7124],
        ["永田町", "Nagatacho", "永田町", 35.6788, 139.7405],
        ["九段下", "Kudanshita", "九段下", 35.6955, 139.7511],
        ["神保町", "Jimbocho", "神保町", 35.6959, 139.7576],
        ["大手町", "Otemachi", "大手町", 35.6867, 139.7639],
        ["三越前", "Mitsukoshimae", "三越前", 35.6868, 139.7732],
        ["清澄白河", "Kiyosumi-shirakawa", "清澄白河", 35.6821, 139.7988],
        ["錦糸町", "Kinshicho", "錦糸町", 35.6967, 139.8141],
        ["押上", "Oshiage", "押上", 35.7103, 139.8133],
      ],
    },
    {
      id: "tokyo_fukutoshin", pref: "東京都", color: "#bb641d",
      zh: "東京 Metro 副都心線", en: "Fukutoshin Line", ja: "副都心線", ko: "후쿠토신선",
      stations: [
        ["池袋", "Ikebukuro", "池袋", 35.7295, 139.7109],
        ["新宿三丁目", "Shinjuku-sanchome", "新宿三丁目", 35.6907, 139.7048],
        ["明治神宮前", "Meiji-jingumae", "明治神宮前", 35.6688, 139.7026],
        ["澀谷", "Shibuya", "渋谷", 35.6580, 139.7016],
        ["代官山", "Daikanyama", "代官山", 35.6481, 139.7032],
        ["中目黑", "Naka-meguro", "中目黒", 35.6443, 139.6991],
      ],
    },
    {
      id: "tokyo_oedo", pref: "東京都", color: "#b6007a",
      zh: "都營大江戶線", en: "Toei Oedo Line", ja: "都営大江戸線", ko: "도에이 오에도선",
      stations: [
        ["新宿西口", "Shinjuku-nishiguchi", "新宿西口", 35.6934, 139.6990],
        ["都廳前", "Tochomae", "都庁前", 35.6906, 139.6924],
        ["六本木", "Roppongi", "六本木", 35.6628, 139.7314],
        ["赤羽橋", "Akabanebashi", "赤羽橋", 35.6550, 139.7438],
        ["大門", "Daimon", "大門", 35.6567, 139.7547],
        ["築地市場", "Tsukijishijo", "築地市場", 35.6648, 139.7669],
        ["月島", "Tsukishima", "月島", 35.6644, 139.7848],
        ["清澄白河", "Kiyosumi-shirakawa", "清澄白河", 35.6821, 139.7988],
        ["兩國", "Ryogoku", "両国", 35.6966, 139.7977],
        ["藏前", "Kuramae", "蔵前", 35.7034, 139.7913],
        ["上野御徒町", "Ueno-okachimachi", "上野御徒町", 35.7077, 139.7745],
        ["飯田橋", "Iidabashi", "飯田橋", 35.7019, 139.7450],
      ],
    },
    {
      id: "tokyo_asakusa", pref: "東京都", color: "#e85298",
      zh: "都營淺草線", en: "Toei Asakusa Line", ja: "都営浅草線", ko: "도에이 아사쿠사선",
      stations: [
        ["泉岳寺", "Sengakuji", "泉岳寺", 35.6386, 139.7401],
        ["大門", "Daimon", "大門", 35.6567, 139.7547],
        ["新橋", "Shimbashi", "新橋", 35.6664, 139.7583],
        ["東銀座", "Higashi-ginza", "東銀座", 35.6695, 139.7673],
        ["日本橋", "Nihombashi", "日本橋", 35.6825, 139.7745],
        ["人形町", "Ningyocho", "人形町", 35.6863, 139.7822],
        ["藏前", "Kuramae", "蔵前", 35.7034, 139.7913],
        ["淺草", "Asakusa", "浅草", 35.7119, 139.7984],
        ["押上", "Oshiage", "押上", 35.7103, 139.8133],
      ],
    },
    {
      id: "osaka_midosuji", pref: "大阪府", color: "#e5171f",
      zh: "大阪 Metro 御堂筋線", en: "Midosuji Line", ja: "御堂筋線", ko: "미도스지선",
      stations: [
        ["新大阪", "Shin-Osaka", "新大阪", 34.7335, 135.5002],
        ["梅田", "Umeda", "梅田", 34.7025, 135.4960],
        ["淀屋橋", "Yodoyabashi", "淀屋橋", 34.6924, 135.5009],
        ["本町", "Hommachi", "本町", 34.6824, 135.5004],
        ["心齋橋", "Shinsaibashi", "心斎橋", 34.6751, 135.5004],
        ["難波", "Namba", "なんば", 34.6660, 135.5002],
        ["動物園前", "Dobutsuen-mae", "動物園前", 34.6484, 135.5037],
        ["天王寺", "Tennoji", "天王寺", 34.6470, 135.5133],
      ],
    },
    {
      id: "osaka_chuo", pref: "大阪府", color: "#009944",
      zh: "大阪 Metro 中央線", en: "Chuo Line", ja: "中央線", ko: "추오선",
      stations: [
        ["大阪港", "Osakako", "大阪港", 34.6542, 135.4342],
        ["弁天町", "Bentencho", "弁天町", 34.6693, 135.4614],
        ["阿波座", "Awaza", "阿波座", 34.6815, 135.4856],
        ["本町", "Hommachi", "本町", 34.6824, 135.5004],
        ["堺筋本町", "Sakaisuji-Hommachi", "堺筋本町", 34.6822, 135.5068],
        ["谷町四丁目", "Tanimachi 4-chome", "谷町四丁目", 34.6819, 135.5171],
        ["森之宮", "Morinomiya", "森ノ宮", 34.6815, 135.5335],
      ],
    },
    {
      id: "osaka_tanimachi", pref: "大阪府", color: "#522886",
      zh: "大阪 Metro 谷町線", en: "Tanimachi Line", ja: "谷町線", ko: "다니마치선",
      stations: [
        ["天神橋筋六丁目", "Tenjimbashisuji 6-chome", "天神橋筋六丁目", 34.7115, 135.5108],
        ["中崎町", "Nakazakicho", "中崎町", 34.7069, 135.5055],
        ["東梅田", "Higashi-Umeda", "東梅田", 34.7003, 135.5002],
        ["天滿橋", "Temmabashi", "天満橋", 34.6897, 135.5165],
        ["谷町四丁目", "Tanimachi 4-chome", "谷町四丁目", 34.6819, 135.5171],
        ["谷町九丁目", "Tanimachi 9-chome", "谷町九丁目", 34.6660, 135.5160],
        ["四天王寺前夕陽丘", "Shitennoji-mae Yuhigaoka", "四天王寺前夕陽ヶ丘", 34.6566, 135.5138],
        ["天王寺", "Tennoji", "天王寺", 34.6470, 135.5133],
      ],
    },
    {
      id: "osaka_sakaisuji", pref: "大阪府", color: "#814721",
      zh: "大阪 Metro 堺筋線", en: "Sakaisuji Line", ja: "堺筋線", ko: "사카이스지선",
      stations: [
        ["天神橋筋六丁目", "Tenjimbashisuji 6-chome", "天神橋筋六丁目", 34.7115, 135.5108],
        ["扇町", "Ogimachi", "扇町", 34.7035, 135.5105],
        ["北濱", "Kitahama", "北浜", 34.6914, 135.5067],
        ["堺筋本町", "Sakaisuji-Hommachi", "堺筋本町", 34.6822, 135.5068],
        ["日本橋", "Nippombashi", "日本橋", 34.6668, 135.5065],
        ["惠美須町", "Ebisucho", "恵美須町", 34.6548, 135.5056],
        ["動物園前", "Dobutsuen-mae", "動物園前", 34.6484, 135.5037],
      ],
    },
    {
      id: "kyoto_karasuma", pref: "京都府", color: "#009944",
      zh: "京都地下鐵烏丸線", en: "Karasuma Line", ja: "烏丸線", ko: "가라스마선",
      stations: [
        ["國際會館", "Kokusaikaikan", "国際会館", 35.0616, 135.7836],
        ["北山", "Kitayama", "北山", 35.0510, 135.7662],
        ["北大路", "Kitaoji", "北大路", 35.0445, 135.7586],
        ["今出川", "Imadegawa", "今出川", 35.0303, 135.7592],
        ["丸太町", "Marutamachi", "丸太町", 35.0169, 135.7594],
        ["烏丸御池", "Karasuma Oike", "烏丸御池", 35.0103, 135.7596],
        ["四條", "Shijo", "四条", 35.0038, 135.7596],
        ["五條", "Gojo", "五条", 34.9960, 135.7596],
        ["京都車站", "Kyoto", "京都", 34.9858, 135.7588],
        ["九條", "Kujo", "九条", 34.9794, 135.7596],
      ],
    },
    {
      id: "kyoto_tozai", pref: "京都府", color: "#e85298",
      zh: "京都地下鐵東西線", en: "Tozai Line", ja: "東西線", ko: "도자이선",
      stations: [
        ["太秦天神川", "Uzumasa Tenjingawa", "太秦天神川", 35.0113, 135.7145],
        ["二條", "Nijo", "二条", 35.0106, 135.7418],
        ["烏丸御池", "Karasuma Oike", "烏丸御池", 35.0103, 135.7596],
        ["京都市役所前", "Kyoto Shiyakusho-mae", "京都市役所前", 35.0110, 135.7689],
        ["三條京阪", "Sanjo Keihan", "三条京阪", 35.0091, 135.7729],
        ["東山", "Higashiyama", "東山", 35.0093, 135.7796],
        ["蹴上", "Keage", "蹴上", 35.0094, 135.7897],
        ["山科", "Yamashina", "山科", 34.9924, 135.8170],
      ],
    },
    {
      id: "kyoto_keihan", pref: "京都府", color: "#008040",
      zh: "京阪本線（京都市區段）", en: "Keihan Line (Kyoto)", ja: "京阪本線（京都市内）", ko: "게이한 본선(교토)",
      stations: [
        ["伏見稻荷", "Fushimi-Inari", "伏見稲荷", 34.9669, 135.7695],
        ["七條", "Shichijo", "七条", 34.9896, 135.7677],
        ["清水五條", "Kiyomizu-Gojo", "清水五条", 34.9963, 135.7688],
        ["祇園四條", "Gion-Shijo", "祇園四条", 35.0038, 135.7720],
        ["三條", "Sanjo", "三条", 35.0091, 135.7724],
        ["出町柳", "Demachiyanagi", "出町柳", 35.0297, 135.7725],
      ],
    },
    {
      id: "nagoya_higashiyama", pref: "愛知縣", color: "#f2b705",
      zh: "名古屋地下鐵東山線", en: "Higashiyama Line", ja: "東山線", ko: "히가시야마선",
      stations: [
        ["名古屋", "Nagoya", "名古屋", 35.1709, 136.8815],
        ["伏見", "Fushimi", "伏見", 35.1691, 136.8975],
        ["榮", "Sakae", "栄", 35.1699, 136.9085],
        ["新榮町", "Shinsakae-machi", "新栄町", 35.1709, 136.9200],
        ["千種", "Chikusa", "千種", 35.1703, 136.9310],
        ["今池", "Imaike", "今池", 35.1695, 136.9372],
        ["覺王山", "Kakuozan", "覚王山", 35.1665, 136.9535],
        ["本山", "Motoyama", "本山", 35.1636, 136.9642],
        ["東山公園", "Higashiyama Koen", "東山公園", 35.1594, 136.9765],
        ["星丘", "Hoshigaoka", "星ヶ丘", 35.1623, 136.9854],
      ],
    },
    {
      id: "nagoya_meijo", pref: "愛知縣", color: "#8f76d6",
      zh: "名古屋地下鐵名城線", en: "Meijo Line", ja: "名城線", ko: "메이조선",
      stations: [
        ["金山", "Kanayama", "金山", 35.1430, 136.9009],
        ["上前津", "Kamimaezu", "上前津", 35.1566, 136.9069],
        ["矢場町", "Yabacho", "矢場町", 35.1636, 136.9087],
        ["榮", "Sakae", "栄", 35.1699, 136.9085],
        ["久屋大通", "Hisaya-odori", "久屋大通", 35.1743, 136.9085],
        ["名古屋城", "Nagoyajo", "名古屋城", 35.1820, 136.9056],
        ["大曾根", "Ozone", "大曽根", 35.1912, 136.9370],
        ["本山", "Motoyama", "本山", 35.1636, 136.9642],
        ["熱田神宮傳馬町", "Atsuta Jingu Temmacho", "熱田神宮伝馬町", 35.1213, 136.9096],
      ],
    },
    {
      id: "fukuoka_kuko", pref: "福岡縣", color: "#e85298",
      zh: "福岡地下鐵機場線", en: "Kuko Line", ja: "空港線", ko: "공항선",
      stations: [
        ["姪濱", "Meinohama", "姪浜", 33.5836, 130.3256],
        ["西新", "Nishijin", "西新", 33.5836, 130.3591],
        ["唐人町", "Tojinmachi", "唐人町", 33.5898, 130.3712],
        ["大濠公園", "Ohorikoen", "大濠公園", 33.5902, 130.3794],
        ["赤坂", "Akasaka", "赤坂", 33.5898, 130.3894],
        ["天神", "Tenjin", "天神", 33.5897, 130.3990],
        ["中洲川端", "Nakasu-Kawabata", "中洲川端", 33.5949, 130.4059],
        ["祇園", "Gion", "祇園", 33.5941, 130.4139],
        ["博多", "Hakata", "博多", 33.5902, 130.4207],
        ["福岡機場", "Fukuoka Airport", "福岡空港", 33.5971, 130.4486],
      ],
    },
    {
      id: "fukuoka_nanakuma", pref: "福岡縣", color: "#009944",
      zh: "福岡地下鐵七隈線", en: "Nanakuma Line", ja: "七隈線", ko: "나나쿠마선",
      stations: [
        ["六本松", "Ropponmatsu", "六本松", 33.5772, 130.3768],
        ["藥院大通", "Yakuin-odori", "薬院大通", 33.5800, 130.3932],
        ["藥院", "Yakuin", "薬院", 33.5820, 130.4017],
        ["渡邊通", "Watanabe-dori", "渡辺通", 33.5844, 130.4056],
        ["天神南", "Tenjin-minami", "天神南", 33.5890, 130.4021],
        ["櫛田神社前", "Kushida Shrine", "櫛田神社前", 33.5916, 130.4106],
        ["博多", "Hakata", "博多", 33.5902, 130.4207],
      ],
    },
    {
      id: "sapporo_namboku", pref: "北海道", color: "#009944",
      zh: "札幌地下鐵南北線", en: "Namboku Line", ja: "南北線", ko: "난보쿠선",
      stations: [
        ["麻生", "Asabu", "麻生", 43.1095, 141.3385],
        ["北18條", "Kita-18-Jo", "北18条", 43.0816, 141.3469],
        ["札幌", "Sapporo", "さっぽろ", 43.0687, 141.3508],
        ["大通", "Odori", "大通", 43.0603, 141.3534],
        ["薄野", "Susukino", "すすきの", 43.0556, 141.3536],
        ["中島公園", "Nakajima-Koen", "中島公園", 43.0488, 141.3545],
        ["幌平橋", "Horohirabashi", "幌平橋", 43.0414, 141.3547],
        ["真駒內", "Makomanai", "真駒内", 42.9906, 141.3586],
      ],
    },
    {
      id: "sapporo_tozai", pref: "北海道", color: "#f39700",
      zh: "札幌地下鐵東西線", en: "Tozai Line (Sapporo)", ja: "東西線（札幌）", ko: "도자이선(삿포로)",
      stations: [
        ["宮之澤", "Miyanosawa", "宮の沢", 43.0902, 141.2775],
        ["琴似", "Kotoni", "琴似", 43.0764, 141.3046],
        ["圓山公園", "Maruyama-Koen", "円山公園", 43.0556, 141.3189],
        ["西11丁目", "Nishi-11-Chome", "西11丁目", 43.0585, 141.3413],
        ["大通", "Odori", "大通", 43.0603, 141.3534],
        ["巴士中心前", "Bus Center-mae", "バスセンター前", 43.0617, 141.3612],
        ["新札幌", "Shin-Sapporo", "新さっぽろ", 43.0389, 141.4727],
      ],
    },
    {
      id: "yokohama_mm", pref: "神奈川縣", color: "#0072bc",
      zh: "港未來線・藍線", en: "Minatomirai / Blue Line", ja: "みなとみらい線・ブルーライン", ko: "미나토미라이선",
      stations: [
        ["新橫濱", "Shin-Yokohama", "新横浜", 35.5074, 139.6176],
        ["橫濱", "Yokohama", "横浜", 35.4658, 139.6223],
        ["新高島", "Shin-Takashima", "新高島", 35.4622, 139.6267],
        ["港未來", "Minatomirai", "みなとみらい", 35.4576, 139.6327],
        ["馬車道", "Bashamichi", "馬車道", 35.4501, 139.6362],
        ["日本大通", "Nihon-odori", "日本大通り", 35.4470, 139.6427],
        ["元町・中華街", "Motomachi-Chukagai", "元町・中華街", 35.4426, 139.6502],
        ["櫻木町", "Sakuragicho", "桜木町", 35.4510, 139.6313],
        ["關內", "Kannai", "関内", 35.4437, 139.6366],
      ],
    },
    {
      id: "kobe_subway", pref: "兵庫縣", color: "#009944",
      zh: "神戶市營地下鐵", en: "Kobe Subway", ja: "神戸市営地下鉄", ko: "고베 지하철",
      stations: [
        ["新神戶", "Shin-Kobe", "新神戸", 34.7061, 135.1955],
        ["三宮", "Sannomiya", "三宮", 34.6937, 135.1955],
        ["縣廳前", "Kenchomae", "県庁前", 34.6912, 135.1835],
        ["元町", "Motomachi", "元町", 34.6895, 135.1875],
        ["舊居留地・大丸前", "Kyukyoryuchi-Daimarumae", "旧居留地・大丸前", 34.6889, 135.1904],
        ["港灣樂園", "Harborland", "ハーバーランド", 34.6797, 135.1782],
        ["新長田", "Shin-Nagata", "新長田", 34.6579, 135.1449],
      ],
    },
    {
      id: "sendai_subway", pref: "宮城縣", color: "#00a0e9",
      zh: "仙台市營地下鐵", en: "Sendai Subway", ja: "仙台市地下鉄", ko: "센다이 지하철",
      stations: [
        ["八木山動物公園", "Yagiyama Zoo", "八木山動物公園", 38.2435, 140.8442],
        ["國際中心", "International Center", "国際センター", 38.2602, 140.8559],
        ["大町西公園", "Omachi Nishi-koen", "大町西公園", 38.2601, 140.8639],
        ["青葉通一番町", "Aoba-dori Ichibancho", "青葉通一番町", 38.2602, 140.8712],
        ["仙台", "Sendai", "仙台", 38.2601, 140.8824],
        ["勾當台公園", "Kotodai-Koen", "勾当台公園", 38.2685, 140.8712],
        ["廣瀨通", "Hirose-dori", "広瀬通", 38.2633, 140.8749],
      ],
    },
    {
      id: "okinawa_yui", pref: "沖繩縣", color: "#e60012",
      zh: "沖繩單軌 Yui Rail", en: "Yui Rail", ja: "ゆいレール", ko: "유이레일",
      stations: [
        ["那霸機場", "Naha Airport", "那覇空港", 26.2065, 127.6522],
        ["赤嶺", "Akamine", "赤嶺", 26.1932, 127.6606],
        ["小祿", "Oroku", "小禄", 26.1965, 127.6669],
        ["縣廳前", "Kenchomae", "県庁前", 26.2145, 127.6793],
        ["美榮橋", "Miebashi", "美栄橋", 26.2192, 127.6844],
        ["牧志", "Makishi", "牧志", 26.2173, 127.6924],
        ["歌町", "Omoromachi", "おもろまち", 26.2225, 127.6986],
        ["首里", "Shuri", "首里", 26.2192, 127.7254],
      ],
    },
  ];

  function calcKm(lat1, lng1, lat2, lng2) {
    const app = window.JPGO_APP;
    if (app && typeof app.haversineKm === "function") return app.haversineKm(lat1, lng1, lat2, lng2);
    const toR = Math.PI / 180;
    const dLat = (lat2 - lat1) * toR;
    const dLng = (lng2 - lng1) * toR;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  const LINES = LINE_DEFS.map(def => {
    const stations = def.stations.map((s, idx) => ({
      idx,
      zh: s[0],
      en: s[1],
      ja: s[2],
      lat: s[3],
      lng: s[4],
    }));
    const prefixKm = [0];
    for (let i = 1; i < stations.length; i++) {
      prefixKm.push(prefixKm[i - 1] + calcKm(stations[i - 1].lat, stations[i - 1].lng, stations[i].lat, stations[i].lng));
    }
    return { ...def, stations, prefixKm };
  });

  const LINE_BY_ID = new Map(LINES.map(l => [l.id, l]));
  const SUBWAY_PREFS = new Set(LINES.map(l => l.pref));
  const INTERCHANGE_PAIRS = new Set();

  for (let i = 0; i < LINES.length; i++) {
    for (let j = i + 1; j < LINES.length; j++) {
      if (LINES[i].pref !== LINES[j].pref) continue;
      let shared = false;
      for (const sa of LINES[i].stations) {
        for (const sb of LINES[j].stations) {
          if (sa.ja === sb.ja || calcKm(sa.lat, sa.lng, sb.lat, sb.lng) <= 0.45) {
            shared = true;
            break;
          }
        }
        if (shared) break;
      }
      if (shared) {
        INTERCHANGE_PAIRS.add(`${LINES[i].id}|${LINES[j].id}`);
        INTERCHANGE_PAIRS.add(`${LINES[j].id}|${LINES[i].id}`);
      }
    }
  }

  const SNAP_CACHE = new Map();

  // ============================================================
  // #7 Weighted Station-Graph Dijkstra (Rail + Interchange Penalty)
  // ============================================================
  const GRAPH_NODES = [];
  const GRAPH_ADJ = [];
  const NODE_ID_BY_KEY = new Map();

  for (const line of LINES) {
    for (let i = 0; i < line.stations.length; i++) {
      const st = line.stations[i];
      const key = `${line.id}:${i}`;
      const nid = GRAPH_NODES.length;
      NODE_ID_BY_KEY.set(key, nid);
      GRAPH_NODES.push({ nid, line, lineId: line.id, pref: line.pref, stationIdx: i, station: st });
      GRAPH_ADJ.push([]);
    }
  }
  for (const line of LINES) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const a = NODE_ID_BY_KEY.get(`${line.id}:${i}`);
      const b = NODE_ID_BY_KEY.get(`${line.id}:${i + 1}`);
      const segKm = calcKm(line.stations[i].lat, line.stations[i].lng, line.stations[i + 1].lat, line.stations[i + 1].lng);
      const kmCost = 0.52 * segKm;
      const minCost = Math.max(1.5, segKm / 0.55);
      GRAPH_ADJ[a].push({ to: b, kmCost, minCost, isTransfer: false });
      GRAPH_ADJ[b].push({ to: a, kmCost, minCost, isTransfer: false });
    }
  }
  for (let i = 0; i < LINES.length; i++) {
    for (let j = i + 1; j < LINES.length; j++) {
      if (LINES[i].pref !== LINES[j].pref) continue;
      for (const sa of LINES[i].stations) {
        for (const sb of LINES[j].stations) {
          if (sa.ja === sb.ja || calcKm(sa.lat, sa.lng, sb.lat, sb.lng) <= 0.45) {
            const na = NODE_ID_BY_KEY.get(`${LINES[i].id}:${sa.idx}`);
            const nb = NODE_ID_BY_KEY.get(`${LINES[j].id}:${sb.idx}`);
            GRAPH_ADJ[na].push({ to: nb, kmCost: 1.65, minCost: 6.0, isTransfer: true });
            GRAPH_ADJ[nb].push({ to: na, kmCost: 1.65, minCost: 6.0, isTransfer: true });
          }
        }
      }
    }
  }

  const DIJKSTRA_CACHE = new Map();

  function dijkstraFrom(srcId) {
    if (DIJKSTRA_CACHE.has(srcId)) return DIJKSTRA_CACHE.get(srcId);
    const N = GRAPH_NODES.length;
    const dist = new Float64Array(N);
    const mins = new Float64Array(N);
    const prev = new Int32Array(N);
    const prevXfer = new Uint8Array(N);
    const visited = new Uint8Array(N);
    dist.fill(Infinity);
    mins.fill(Infinity);
    prev.fill(-1);
    dist[srcId] = 0;
    mins[srcId] = 0;

    for (let iter = 0; iter < N; iter++) {
      let u = -1;
      let best = Infinity;
      for (let i = 0; i < N; i++) {
        if (!visited[i] && dist[i] < best) {
          best = dist[i];
          u = i;
        }
      }
      if (u < 0 || !Number.isFinite(best)) break;
      visited[u] = 1;
      const edges = GRAPH_ADJ[u];
      for (let e = 0; e < edges.length; e++) {
        const edge = edges[e];
        const v = edge.to;
        if (visited[v]) continue;
        const nd = best + edge.kmCost;
        if (nd + 1e-12 < dist[v]) {
          dist[v] = nd;
          mins[v] = mins[u] + edge.minCost;
          prev[v] = u;
          prevXfer[v] = edge.isTransfer ? 1 : 0;
        }
      }
    }
    const res = { dist, mins, prev, prevXfer };
    if (DIJKSTRA_CACHE.size > 240) DIJKSTRA_CACHE.clear();
    DIJKSTRA_CACHE.set(srcId, res);
    return res;
  }

  function stationName(st, lang) {
    if (!st) return "";
    if (lang === "en") return st.en;
    if (lang === "ja") return st.ja;
    return st.zh;
  }

  function lineName(line, lang) {
    if (!line) return "";
    if (lang === "en") return line.en;
    if (lang === "ja") return line.ja;
    if (lang === "ko") return line.ko;
    if (lang === "zh-CN") return window.JPGO_I18N_EXTRA?.toZhCn?.(line.zh) || line.zh;
    return line.zh;
  }

  function snapPlace(place) {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
    const key = place.id != null ? `${place.id}:${place.lat.toFixed(4)},${place.lng.toFixed(4)}` : `${place.lat.toFixed(4)},${place.lng.toFixed(4)}`;
    if (SNAP_CACHE.has(key)) return SNAP_CACHE.get(key);

    let best = null;
    const lines = {};
    for (const line of LINES) {
      if (place.pref && line.pref !== place.pref) continue;
      let lineBest = null;
      for (const st of line.stations) {
        const d = calcKm(place.lat, place.lng, st.lat, st.lng);
        if (d <= 1.4 && (!best || d < best.distKm)) {
          best = { line, stationIdx: st.idx, station: st, distKm: d };
        }
        if (d <= 1.1 && (!lineBest || d < lineBest.distKm)) {
          lineBest = { line, stationIdx: st.idx, station: st, distKm: d };
        }
      }
      if (lineBest) lines[line.id] = lineBest;
    }
    const result = best ? { best, lines } : null;
    if (SNAP_CACHE.size > 6000) SNAP_CACHE.clear();
    SNAP_CACHE.set(key, result);
    return result;
  }

  function extractPassIds(opts) {
    if (Array.isArray(opts?.passIds) && opts.passIds.length) return opts.passIds.filter(Boolean);
    if (Array.isArray(opts?.passObjs) && opts.passObjs.length) return opts.passObjs.map(p => p && p.id).filter(Boolean);
    return [];
  }

  function isSubwayContext(places, opts = {}) {
    if (opts?.travelMode === "drive") return false;
    if (!Array.isArray(places) || places.length === 0) return false;
    const passIds = extractPassIds(opts);
    const hasSubwayPass = passIds.some(id => SUBWAY_PASS_IDS.has(id));
    let snapped = 0;
    for (const p of places) {
      if (snapPlace(p)) snapped++;
    }
    const ratio = snapped / places.length;
    if (hasSubwayPass && ratio >= 0.35) return true;
    return places.length >= 2 && ratio >= 0.5;
  }

  function spotSelectionBonus(place, opts = {}) {
    if (opts?.travelMode !== "pass") return 0;
    const passIds = extractPassIds(opts);
    const hasSubwayPass = passIds.some(id => SUBWAY_PASS_IDS.has(id));
    const areaPref = String(opts?.areaKey || "").startsWith("pref:") ? String(opts.areaKey).slice(5) : "";
    const isSubwayArea = hasSubwayPass || SUBWAY_PREFS.has(areaPref) || SUBWAY_PREFS.has(place?.pref);
    if (!isSubwayArea) return 0;
    const snap = snapPlace(place);
    if (snap) {
      if (snap.best.distKm <= 0.6) return 2.8;
      if (snap.best.distKm <= 1.2) return 1.4;
      return 0.4;
    }
    if (hasSubwayPass) return -2.2;
    return 0;
  }

  function findSubwayPath(a, b, lang = "zh") {
    const d = calcKm(a.lat, a.lng, b.lat, b.lng);
    if (!Number.isFinite(d) || d <= 0.55) {
      return { walkOnly: true, costKm: Math.max(0, d || 0), estMin: Math.max(1, Math.round((d || 0) / 0.08)), transfers: 0, segments: [] };
    }
    const sa = snapPlace(a);
    const sb = snapPlace(b);
    if (!sa || !sb) {
      return { walkOnly: true, costKm: d, estMin: Math.max(2, Math.round(d / 0.35)), transfers: 0, segments: [] };
    }

    let bestCost = Infinity;
    let bestSrc = -1;
    let bestDst = -1;
    let bestEntry = null;
    let bestExit = null;
    const entries = Object.values(sa.lines);
    const exits = Object.values(sb.lines);

    for (const infoA of entries) {
      const nidA = NODE_ID_BY_KEY.get(`${infoA.line.id}:${infoA.stationIdx}`);
      if (nidA === undefined) continue;
      const dj = dijkstraFrom(nidA);
      for (const infoB of exits) {
        const nidB = NODE_ID_BY_KEY.get(`${infoB.line.id}:${infoB.stationIdx}`);
        if (nidB === undefined) continue;
        const gDist = dj.dist[nidB];
        if (!Number.isFinite(gDist)) continue;
        const total = infoA.distKm + gDist + infoB.distKm;
        const tieBetter = Math.abs(total - bestCost) <= 1e-9 && (
          Math.min(nidA, nidB) < Math.min(bestSrc, bestDst)
        );
        if (total + 1e-9 < bestCost || tieBetter) {
          bestCost = total;
          bestSrc = nidA;
          bestDst = nidB;
          bestEntry = infoA;
          bestExit = infoB;
        }
      }
    }

    if (!Number.isFinite(bestCost) || bestSrc < 0 || bestDst < 0) {
      const isDirectTransfer = INTERCHANGE_PAIRS.has(`${sa.best.line.id}|${sb.best.line.id}`);
      const fallbackCost = d + (isDirectTransfer ? 1.8 : 3.2);
      return { walkOnly: false, costKm: fallbackCost, estMin: Math.max(4, Math.round(fallbackCost / 0.32)), transfers: isDirectTransfer ? 1 : 2, segments: [] };
    }

    const dj = dijkstraFrom(bestSrc);
    const nodeSeq = [];
    let transfers = 0;
    let cur = bestDst;
    let guard = 0;
    while (cur !== -1 && guard++ < GRAPH_NODES.length + 5) {
      nodeSeq.push(cur);
      if (cur === bestSrc) break;
      if (dj.prevXfer[cur]) transfers++;
      cur = dj.prev[cur];
    }
    nodeSeq.reverse();

    const segments = [];
    for (const nid of nodeSeq) {
      const node = GRAPH_NODES[nid];
      const lastSeg = segments[segments.length - 1];
      if (lastSeg && lastSeg.lineId === node.lineId) {
        lastSeg.stations.push(node.station);
      } else {
        segments.push({
          lineId: node.lineId,
          name: lineName(node.line, lang),
          color: node.line.color,
          stations: [node.station],
        });
      }
    }
    const walkMin = Math.round(((bestEntry?.distKm || 0) + (bestExit?.distKm || 0)) / 0.08);
    const estMin = Math.max(2, Math.round(walkMin + dj.mins[bestDst]));
    return { walkOnly: false, costKm: bestCost, estMin, transfers, segments };
  }

  function transitCostKm(a, b) {
    const d = calcKm(a.lat, a.lng, b.lat, b.lng);
    if (!Number.isFinite(d)) return 0;
    if (d <= 0.55) return d;
    const sa = snapPlace(a);
    const sb = snapPlace(b);
    if (!sa || !sb) return d;
    const path = findSubwayPath(a, b);
    const rawCost = Number.isFinite(path.costKm) ? path.costKm : d;
    return Math.max(0, Math.min(rawCost, d * 1.85 + 3.5));
  }

  function clusterByCorridors(places, reqDays) {
    const n = Array.isArray(places) ? places.length : 0;
    if (n === 0 || reqDays <= 1 || n <= reqDays) return null;
    const snaps = places.map(p => ({ p, snap: snapPlace(p) }));
    const snappedCount = snaps.filter(x => x.snap).length;
    if (snappedCount / n < 0.5) return null;

    const lineFreq = new Map();
    for (const { snap } of snaps) {
      if (!snap) continue;
      for (const lid of Object.keys(snap.lines)) {
        lineFreq.set(lid, (lineFreq.get(lid) || 0) + 1);
      }
    }

    const lineBuckets = new Map();
    const unsnapped = [];
    for (const item of snaps) {
      if (!item.snap) {
        unsnapped.push(item.p);
        continue;
      }
      const candidates = Object.values(item.snap.lines);
      let chosen = item.snap.best;
      let bestRank = -Infinity;
      for (const c of candidates) {
        const score = (lineFreq.get(c.line.id) || 0) * 0.45 - c.distKm * 2.2;
        if (score > bestRank) {
          bestRank = score;
          chosen = c;
        }
      }
      const lid = chosen.line.id;
      if (!lineBuckets.has(lid)) lineBuckets.set(lid, []);
      lineBuckets.get(lid).push({ p: item.p, stationIdx: chosen.stationIdx, line: chosen.line });
    }

    for (const p of unsnapped) {
      let bestLid = "";
      let bestIdx = 0;
      let minD = Infinity;
      for (const [lid, arr] of lineBuckets.entries()) {
        for (const it of arr) {
          const d = calcKm(p.lat, p.lng, it.p.lat, it.p.lng);
          if (d < minD) {
            minD = d;
            bestLid = lid;
            bestIdx = it.stationIdx;
          }
        }
      }
      if (!bestLid) return null;
      lineBuckets.get(bestLid).push({ p, stationIdx: bestIdx, line: LINE_BY_ID.get(bestLid) });
    }

    for (const arr of lineBuckets.values()) {
      arr.sort((a, b) => a.stationIdx - b.stationIdx || a.p.lat - b.p.lat || a.p.lng - b.p.lng);
    }

    const remaining = new Set(lineBuckets.keys());
    const orderedSeq = [];
    while (remaining.size > 0) {
      let pick = null;
      if (orderedSeq.length === 0) {
        let bestSize = -1;
        for (const lid of remaining) {
          if (lineBuckets.get(lid).length > bestSize) {
            bestSize = lineBuckets.get(lid).length;
            pick = lid;
          }
        }
      } else {
        const last = orderedSeq[orderedSeq.length - 1];
        let bestScore = Infinity;
        for (const lid of remaining) {
          const arr = lineBuckets.get(lid);
          const head = arr[0].p;
          const tail = arr[arr.length - 1].p;
          const dHead = calcKm(last.p.lat, last.p.lng, head.lat, head.lng);
          const dTail = calcKm(last.p.lat, last.p.lng, tail.lat, tail.lng);
          const bonus = INTERCHANGE_PAIRS.has(`${last.line.id}|${lid}`) ? -2.0 : 0;
          const score = Math.min(dHead, dTail) + bonus;
          if (score < bestScore) {
            bestScore = score;
            pick = lid;
          }
        }
      }
      remaining.delete(pick);
      const arr = lineBuckets.get(pick);
      if (orderedSeq.length > 0 && arr.length > 1) {
        const last = orderedSeq[orderedSeq.length - 1].p;
        const dHead = calcKm(last.lat, last.lng, arr[0].p.lat, arr[0].p.lng);
        const dTail = calcKm(last.lat, last.lng, arr[arr.length - 1].p.lat, arr[arr.length - 1].p.lng);
        if (dTail < dHead) arr.reverse();
      }
      for (const item of arr) orderedSeq.push(item);
    }

    const k = Math.min(reqDays, n);
    const minCap = Math.floor(n / k);
    const maxCap = Math.ceil(n / k);
    const extra = n % k;
    const buckets = [];
    let cursor = 0;
    for (let i = 0; i < k; i++) {
      const sz = minCap + (i < extra ? 1 : 0);
      buckets.push(orderedSeq.slice(cursor, cursor + sz));
      cursor += sz;
    }

    const dominantLine = bucket => {
      const counts = new Map();
      for (const it of bucket) counts.set(it.line.id, (counts.get(it.line.id) || 0) + 1);
      let top = "";
      let max = 0;
      for (const [lid, c] of counts.entries()) {
        if (c > max) { max = c; top = lid; }
      }
      return top;
    };

    for (let i = 0; i < buckets.length - 1; i++) {
      const cur = buckets[i];
      const nxt = buckets[i + 1];
      if (!cur.length || !nxt.length) continue;
      const curDom = dominantLine(cur);
      const nxtDom = dominantLine(nxt);
      if (curDom === nxtDom) continue;
      const tail = cur[cur.length - 1];
      if (tail.line.id === nxtDom && cur.length > minCap && nxt.length < maxCap) {
        cur.pop();
        nxt.unshift(tail);
        continue;
      }
      const head = nxt[0];
      if (head.line.id === curDom && nxt.length > minCap && cur.length < maxCap) {
        nxt.shift();
        cur.push(head);
      }
    }

    return buckets.map(b => b.map(it => it.p));
  }

  function summarizeDayCorridor(stops, lang = "zh") {
    if (!Array.isArray(stops) || stops.length < 2) return null;
    const snappedStops = [];
    const lineCounts = new Map();
    for (const p of stops) {
      const s = snapPlace(p);
      if (!s || s.best.distKm > 1.2) continue;
      snappedStops.push({ p, s });
      for (const info of Object.values(s.lines)) {
        lineCounts.set(info.line.id, (lineCounts.get(info.line.id) || 0) + 1);
      }
    }
    if (snappedStops.length < 2) return null;

    const stationSeq = [];
    let transfers = 0;
    let estRailMin = 0;
    const usedLineWeights = new Map();
    for (let i = 0; i < snappedStops.length; i++) {
      const { p, s } = snappedStops[i];
      const stNm = stationName(s.best.station, lang);
      if (stNm && stationSeq[stationSeq.length - 1] !== stNm) stationSeq.push(stNm);
      if (i > 0) {
        const prev = snappedStops[i - 1].p;
        const path = findSubwayPath(prev, p, lang);
        transfers += path.transfers || 0;
        estRailMin += path.estMin || 0;
        for (const seg of (path.segments || [])) {
          if (seg.stations.length >= 2) {
            usedLineWeights.set(seg.lineId, (usedLineWeights.get(seg.lineId) || 0) + seg.stations.length);
          }
        }
      }
    }

    const rankSource = usedLineWeights.size ? usedLineWeights : lineCounts;
    const topLineIds = [...rankSource.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([lid]) => lid);
    const lines = topLineIds.map(lid => LINE_BY_ID.get(lid)).filter(Boolean).map(l => ({
      id: l.id,
      name: lineName(l, lang),
      color: l.color,
    }));

    return {
      lines,
      stationSeq,
      transfers,
      estRailMin,
      snappedCount: snappedStops.length,
      totalCount: stops.length,
    };
  }

  function getDayOverlayPolylines(stops, lang = "zh") {
    if (!Array.isArray(stops) || stops.length < 2) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (!a || !b) continue;
      const path = findSubwayPath(a, b, lang);
      for (const seg of (path.segments || [])) {
        if (!seg.stations || seg.stations.length < 2) continue;
        const aKey = `${seg.stations[0].idx}`;
        const bKey = `${seg.stations[seg.stations.length - 1].idx}`;
        const canon = aKey < bKey ? `${seg.lineId}:${aKey}-${bKey}` : `${seg.lineId}:${bKey}-${aKey}`;
        if (seen.has(canon)) continue;
        seen.add(canon);
        out.push({
          lineId: seg.lineId,
          name: seg.name,
          color: seg.color,
          coords: seg.stations.map(st => [st.lat, st.lng]),
        });
      }
    }
    return out;
  }

  function esc(s) {
    const app = window.JPGO_APP;
    return app?.escapeHtml
      ? app.escapeHtml(s)
      : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function tr(key, fallback, vars) {
    const app = window.JPGO_APP;
    const safeVars = vars && typeof vars === "object" ? vars : undefined;
    const val = typeof app?.t === "function" ? app.t(key, safeVars) : "";
    if (val && val !== key) return val;
    let out = String(fallback ?? key);
    if (safeVars) {
      for (const [k, v] of Object.entries(safeVars)) out = out.replaceAll(`{${k}}`, String(v ?? ""));
    }
    return out;
  }

  function renderDayCorridorHtml(stops) {
    const lang = window.JPGO_APP?.getCurrentLang?.() || "zh";
    const info = summarizeDayCorridor(stops, lang);
    if (!info || !info.lines.length) return "";
    const dotsHtml = info.lines
      .map(l => `<span class="subway-line-chip"><span class="subway-line-dot" style="background:${esc(l.color)};"></span>${esc(l.name)}</span>`)
      .join("");
    const seqText = info.stationSeq.slice(0, 7).join(" → ") + (info.stationSeq.length > 7 ? " → …" : "");
    const xferText = tr("subwayTransferCount", "{n} 次轉乘", { n: info.transfers });
    const badge = tr("subwayCorridorBadge", "🚇 順線規劃");
    return `<div class="plan-subway-pill"><div class="plan-subway-head"><span class="plan-subway-label">${esc(badge)}</span>${dotsHtml}<span class="plan-subway-xfer">${esc(xferText)}</span></div><div class="plan-subway-seq">${esc(seqText)}</div></div>`;
  }

  function renderStopStationTagHtml(place) {
    const snap = snapPlace(place);
    if (!snap || snap.best.distKm > 0.95) return "";
    const lang = window.JPGO_APP?.getCurrentLang?.() || "zh";
    const stNm = stationName(snap.best.station, lang);
    const mins = Math.max(1, Math.round(snap.best.distKm / 0.08));
    const walkText = tr("subwayWalkMin", "步行約 {m} 分", { m: mins });
    return `<span class="plan-stop-station-tag"><span class="subway-line-dot" style="background:${esc(snap.best.line.color)};"></span>${esc(stNm)} · ${esc(walkText)}</span>`;
  }

  window.JpgoSubway = {
    SUBWAY_PASS_IDS,
    LINES,
    GRAPH_NODE_COUNT: GRAPH_NODES.length,
    snapPlace,
    isSubwayContext,
    spotSelectionBonus,
    clusterByCorridors,
    findSubwayPath,
    getDayOverlayPolylines,
    transitCostKm,
    summarizeDayCorridor,
    renderDayCorridorHtml,
    renderStopStationTagHtml,
  };
})();
