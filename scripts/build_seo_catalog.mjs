import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const MASTER_JSON = path.resolve("D:/Projects/japan-map/data/places_master.json");
const PLACES_JS = path.resolve("D:/Projects/japan-map/web/places_data.js");
const SHARDS_DIR = path.resolve("D:/Projects/japan-map/web/data");
const PILGRIMAGE_JS = path.resolve("D:/Projects/japan-map/web/pilgrimage_data.js");
const INDEX_HTML = path.resolve("D:/Projects/japan-map/web/index.html");
const PASS_ROI_JS = path.resolve("D:/Projects/japan-map/web/features/osm_hours_pass_roi.js");
const OUT_JS = path.resolve("D:/Projects/japan-map/src/seo_catalog.js");

let places;
if (fs.existsSync(MASTER_JSON)) {
  places = JSON.parse(fs.readFileSync(MASTER_JSON, "utf8"));
} else {
  const ctx = { window: {}, encodeURIComponent, BigInt };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(PLACES_JS, "utf8"), ctx, { filename: "web/places_data.js" });
  const regions = ctx.window.JPGO_SHARD_META?.regions || [];
  for (let i = 0; i < regions.length; i++) {
    const sp = path.join(SHARDS_DIR, `shard_${i}.js`);
    if (fs.existsSync(sp)) vm.runInContext(fs.readFileSync(sp, "utf8"), ctx, { filename: `web/data/shard_${i}.js` });
  }
  const meta = ctx.window.JPGO_SHARD_META;
  const sd = ctx.window.__JPGO_SHARD_DATA || {};
  places = (ctx.window.JAPAN_PLACES || []).map(u => {
    const rawEnt = sd[u._ri]?.[u.id];
    const ent = typeof rawEnt === "string" ? [rawEnt] : (Array.isArray(rawEnt) ? rawEnt : []);
    return {
      ...u,
      u: meta ? meta.unpackUrl(u.t, ent[0] || "") : u.u,
      n: ent[1] || u.n || "",
      im: meta ? meta.unpackIm(ent[2] || "") : (u.im || ""),
      cu: ent[3] || u.cu || "",
      ph: ent[4] || u.ph || "",
      ws: ent[5] || u.ws || "",
      by: ent[6] || u.by || "",
    };
  });
}

const PREF_META = [
  ["tokyo", "東京都", "Tokyo", "東京都", "도쿄도", "东京都", "關東"],
  ["kyoto", "京都府", "Kyoto", "京都府", "교토부", "京都府", "關西"],
  ["osaka", "大阪府", "Osaka", "大阪府", "오사카부", "大阪府", "關西"],
  ["hokkaido", "北海道", "Hokkaido", "北海道", "홋카이도", "北海道", "北海道"],
  ["fukuoka", "福岡縣", "Fukuoka", "福岡県", "후쿠오카현", "福冈县", "九州・沖繩"],
  ["okinawa", "沖繩縣", "Okinawa", "沖縄県", "오키나와현", "冲绳县", "九州・沖繩"],
  ["aichi", "愛知縣", "Aichi", "愛知県", "아이치현", "爱知县", "中部"],
  ["kanagawa", "神奈川縣", "Kanagawa", "神奈川県", "가나가와현", "神奈川县", "關東"],
  ["ishikawa", "石川縣", "Ishikawa", "石川県", "이시카와현", "石川县", "中部"],
  ["hiroshima", "廣島縣", "Hiroshima", "広島県", "히로시마현", "广岛县", "中國"],
  ["miyagi", "宮城縣", "Miyagi", "宮城県", "미야기현", "宫城县", "東北"],
  ["hyogo", "兵庫縣", "Hyogo", "兵庫県", "효고현", "兵库县", "關西"],
  ["nara", "奈良縣", "Nara", "奈良県", "나라현", "奈良县", "關西"],
  ["nagano", "長野縣", "Nagano", "長野県", "나가노현", "长野县", "中部"],
  ["shizuoka", "靜岡縣", "Shizuoka", "静岡県", "시즈오카현", "静冈县", "中部"],
  ["gifu", "岐阜縣", "Gifu", "岐阜県", "기후현", "岐阜县", "中部"],
  ["chiba", "千葉縣", "Chiba", "千葉県", "지바현", "千叶县", "關東"],
  ["saitama", "埼玉縣", "Saitama", "埼玉県", "사이타마현", "埼玉县", "關東"],
  ["kumamoto", "熊本縣", "Kumamoto", "熊本県", "구마모토현", "熊本县", "九州・沖繩"],
  ["oita", "大分縣", "Oita", "大分県", "오이타현", "大分县", "九州・沖繩"],
  ["nagasaki", "長崎縣", "Nagasaki", "長崎県", "나가사키현", "长崎县", "九州・沖繩"],
  ["kagoshima", "鹿兒島縣", "Kagoshima", "鹿児島県", "가고시마현", "鹿儿岛县", "九州・沖繩"],
  ["toyama", "富山縣", "Toyama", "富山県", "도야마현", "富山县", "中部"],
  ["fukui", "福井縣", "Fukui", "福井県", "후쿠이현", "福井县", "中部"],
  ["yamanashi", "山梨縣", "Yamanashi", "山梨県", "야마나시현", "山梨县", "中部"],
  ["mie", "三重縣", "Mie", "三重県", "미에현", "三重县", "關西"],
  ["shiga", "滋賀縣", "Shiga", "滋賀県", "시가현", "滋贺县", "關西"],
  ["wakayama", "和歌山縣", "Wakayama", "和歌山県", "와카야마현", "和歌山县", "關西"],
  ["okayama", "岡山縣", "Okayama", "岡山県", "오카야마현", "冈山县", "中國"],
  ["tottori", "鳥取縣", "Tottori", "鳥取県", "돗토리현", "鸟取县", "中國"],
  ["shimane", "島根縣", "Shimane", "島根県", "시마네현", "岛根县", "中國"],
  ["yamaguchi", "山口縣", "Yamaguchi", "山口県", "야마구치현", "山口县", "中國"],
  ["kagawa", "香川縣", "Kagawa", "香川県", "가가와현", "香川县", "四國"],
  ["ehime", "愛媛縣", "Ehime", "愛媛県", "에히메현", "爱媛县", "四國"],
  ["kochi", "高知縣", "Kochi", "高知県", "고치현", "高知县", "四國"],
  ["tokushima", "德島縣", "Tokushima", "徳島県", "도쿠시마현", "德岛县", "四國"],
  ["aomori", "青森縣", "Aomori", "青森県", "아오모리현", "青森县", "東北"],
  ["iwate", "岩手縣", "Iwate", "岩手県", "이와테현", "岩手县", "東北"],
  ["akita", "秋田縣", "Akita", "秋田県", "아키타현", "秋田县", "東北"],
  ["yamagata", "山形縣", "Yamagata", "山形県", "야마가타현", "山形县", "東北"],
  ["fukushima", "福島縣", "Fukushima", "福島県", "후쿠시마현", "福岛县", "東北"],
  ["ibaraki", "茨城縣", "Ibaraki", "茨城県", "이바라키현", "茨城县", "關東"],
  ["tochigi", "栃木縣", "Tochigi", "栃木県", "도치기현", "栃木县", "關東"],
  ["gunma", "群馬縣", "Gunma", "群馬県", "군마현", "群马县", "關東"],
  ["niigata", "新潟縣", "Niigata", "新潟県", "니가타현", "新潟县", "中部"],
  ["saga", "佐賀縣", "Saga", "佐賀県", "사가현", "佐贺县", "九州・沖繩"],
  ["miyazaki", "宮崎縣", "Miyazaki", "宮崎県", "미야자키현", "宫崎县", "九州・沖繩"],
];

const CAT_META = [
  ["ramen", "拉麵・麵類", "拉麵與麵類", "Ramen & Noodles", "ラーメン・麺類", "라멘·면류", "拉面与面类", "🍜"],
  ["yakiniku", "燒肉・肉料理・炸物", "燒肉與肉料理", "Yakiniku & Meat", "焼肉・肉料理", "야키니쿠·고기", "烧肉与肉料理", "🍖"],
  ["sushi", "壽司・海鮮・和食・餐酒", "壽司海鮮與和食", "Sushi, Seafood & Izakaya", "寿司・海鮮・和食", "스시·해산물·일식", "寿司海鲜与和食", "🍣"],
  ["cafe", "咖啡・甜點・烘焙", "咖啡甜點與烘焙", "Cafe, Sweets & Bakery", "カフェ・スイーツ", "카페·디저트·베이커리", "咖啡甜点与烘焙", "☕"],
  ["onsen", "溫泉・住宿飯店", "溫泉與住宿", "Onsen & Stays", "温泉・ホテル", "온천·숙소", "温泉与住宿", "♨️"],
  ["temple", "神社・寺廟・城堡・文化", "神社寺廟與文化", "Shrines, Temples & Culture", "神社・寺社・城", "신사·사찰·문화", "神社寺庙与文化", "⛩️"],
  ["nature", "自然風景・公園・展望", "自然風景與展望", "Nature, Parks & Views", "自然・公園・展望", "자연·공원·전망대", "自然风景与展望", "🏔️"],
  ["shopping", "購物・古著・選物・商圈", "購物古著與商圈", "Shopping & Vintage", "ショッピング・古着", "쇼핑·빈티지·상권", "购物古着与商圈", "🛍️"],
];

function scoreSpot(p) {
  let s = 0;
  if (p.oh) s += 4;
  if (p.im) s += 3;
  if (p.ws) s += 2;
  if (p.cu) s += 2;
  if (p.n) s += 2;
  if (p.ja) s += 1;
  if (p.d) s -= 3;
  return s;
}

function slimSpot(p) {
  const o = { id: p.id, t: p.t, la: p.la, ln: p.ln };
  if (p.ja) o.ja = p.ja;
  if (p.cu) o.cu = p.cu;
  if (p.oh) o.oh = p.oh;
  if (p.u) o.u = p.u;
  return o;
}

const SEO_PREFS = {};
const SEO_CATS = {};
const SEO_COMBOS = {};

for (const [slug, rawCat, zh, en, ja, ko, zhCN, icon] of CAT_META) {
  SEO_CATS[slug] = { slug, rawCat, zh, en, ja, ko, zhCN, icon };
}

for (const [slug, zh, en, ja, ko, zhCN, region] of PREF_META) {
  const pSpots = places
    .filter(p => p.p === zh)
    .sort((a, b) => scoreSpot(b) - scoreSpot(a));
  SEO_PREFS[slug] = {
    slug, zh, en, ja, ko, zhCN, region,
    count: pSpots.length,
    topSpots: pSpots.slice(0, 12).map(slimSpot),
  };
  for (const [cSlug, rawCat] of CAT_META) {
    const cSpots = pSpots.filter(p => p.c === rawCat);
    if (cSpots.length >= 3) {
      SEO_COMBOS[`${slug}/${cSlug}`] = {
        count: cSpots.length,
        spots: cSpots.slice(0, 10).map(slimSpot),
      };
    }
  }
}

const ANIME_SLUGS = {
  328609: "bocchi-the-rock",
  160209: "your-name",
  362577: "suzume",
  269235: "weathering-with-you",
  115908: "sound-euphonium",
  207195: "laid-back-camp",
  464376: "makeine",
  240038: "bunny-girl-senpai",
  1608: "slam-dunk",
  27364: "hyouka",
  364450: "lycoris-recoil",
  294993: "jujutsu-kaisen",
  386809: "oshi-no-ko",
  252655: "zombie-land-saga",
  1424: "k-on",
  49294: "love-live",
  900101: "gundam-uc",
  900102: "bang-dream-mygo-avemujica",
  900103: "girls-band-cry",
  900104: "a-silent-voice",
  900105: "attack-on-titan-hita",
  900106: "ghibli-inspiration",
  900107: "blue-box",
  900108: "after-the-rain",
  900109: "steins-gate",
  900110: "summer-time-rendering",
  900111: "dangers-in-my-heart",
  900112: "your-lie-in-april",
  900113: "nagi-no-asukara",
  900114: "higurashi-shirakawago",
  900115: "my-dress-up-darling",
  900116: "anohana-chichibu",
  900117: "grand-blue-izu",
  900118: "dandadan",
  900119: "demon-slayer-real",
  900201: "first-love",
  900202: "solitary-gourmet-tokyo",
  900203: "alice-in-borderland",
  900204: "hanzawa-naoki",
  900205: "nigehaji-yokohama",
  900206: "godzilla-tokyo",
  900301: "yakuza-like-a-dragon",
  900302: "persona-5",
  900303: "tokyo-music-vtuber-jazz",
  900401: "japan-military-naval",
  900402: "japan-vintage-denim",
  900403: "tadao-ando-setouchi-art",
  900501: "viral-japan-photo-spots",
  900502: "quirky-stations-megalophobia",
  900503: "bizarre-museums-ruins",
};

const SEO_ANIME = {};
const pilgCtx = { window: {} };
vm.runInNewContext(fs.readFileSync(PILGRIMAGE_JS, "utf8"), pilgCtx);
const pilgWorks = Array.isArray(pilgCtx.window.OPEN_PILGRIMAGE_WORKS) ? pilgCtx.window.OPEN_PILGRIMAGE_WORKS : [];
for (const w of pilgWorks) {
  const slug = ANIME_SLUGS[w.id] || `anime-${w.id}`;
  SEO_ANIME[slug] = {
    id: w.id,
    kind: w.kind || "anime",
    slug,
    title: w.title,
    jp: w.jp || "",
    area: w.area || "",
    color: w.color || "#0284c7",
    points: (w.points || []).map(pt => ({
      cn: pt.cn || pt.name || "",
      name: pt.name || pt.cn || "",
      ep: pt.ep || "",
      scene: pt.scene || "",
      tip: pt.tip || "",
      la: pt.lat,
      ln: pt.lng,
    })),
  };
}

const SEO_PASSES = {};
const idxSrc = fs.readFileSync(INDEX_HTML, "utf8");
const passMatch = /const JAPAN_PASSES = (\[[\s\S]*?\n\s*\]);/.exec(idxSrc);
const roiSrc = fs.readFileSync(PASS_ROI_JS, "utf8");
const priceMatch = /const PASS_PRICES_JPY = (\{[\s\S]*?\n\s*\});/.exec(roiSrc);
if (!passMatch || !priceMatch) {
  throw new Error("Could not extract JAPAN_PASSES or PASS_PRICES_JPY");
}
const passesArr = vm.runInNewContext(`(${passMatch[1]})`);
const pricesMap = vm.runInNewContext(`(${priceMatch[1]})`);
const prefSlugByZh = Object.fromEntries(PREF_META.map(row => [row[1], row[0]]));

for (const ps of passesArr) {
  const prefSet = new Set(ps.prefs || []);
  const matchedSpots = places
    .filter(p => prefSet.has(p.p))
    .sort((a, b) => scoreSpot(b) - scoreSpot(a))
    .slice(0, 8)
    .map(slimSpot);
  SEO_PASSES[ps.id] = {
    id: ps.id,
    kind: ps.kind || "rail",
    days: Array.isArray(ps.days) ? ps.days : [],
    prefs: (ps.prefs || []).map(zh => ({ zh, slug: prefSlugByZh[zh] || "" })),
    nameZh: ps.nameZh || ps.id,
    nameEn: ps.nameEn || ps.nameZh || ps.id,
    nameJa: ps.nameJa || ps.nameZh || ps.id,
    noteZh: ps.noteZh || "",
    noteEn: ps.noteEn || "",
    url: ps.url || "",
    prices: pricesMap[ps.id] || {},
    spots: matchedSpots,
  };
}

const out = `// Auto-generated by scripts/build_seo_catalog.mjs — DO NOT EDIT BY HAND
export const SEO_TOTAL_PLACES = ${places.length};
export const SEO_PREFS = ${JSON.stringify(SEO_PREFS)};
export const SEO_CATS = ${JSON.stringify(SEO_CATS)};
export const SEO_COMBOS = ${JSON.stringify(SEO_COMBOS)};
export const SEO_ANIME = ${JSON.stringify(SEO_ANIME)};
export const SEO_PASSES = ${JSON.stringify(SEO_PASSES)};
`;
fs.writeFileSync(OUT_JS, out, "utf8");
console.log(`Generated seo_catalog.js: ${Object.keys(SEO_PREFS).length} prefs, ${Object.keys(SEO_CATS).length} cats, ${Object.keys(SEO_COMBOS).length} combos, ${Object.keys(SEO_ANIME).length} anime, ${Object.keys(SEO_PASSES).length} passes, ${Buffer.byteLength(out)} bytes`);
