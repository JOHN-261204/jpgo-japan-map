import fs from "fs";
import path from "path";

const ROOT = "D:/Projects/japan-map";
const GEO_PATH = path.join(ROOT, "data/japan_prefectures.geojson");
const PLACES_PATH = path.join(ROOT, "web/places_data.js");
const OUT_PATH = path.join(ROOT, "web/features/jp_pref_svg.js");

const JA_TO_ZH = {
  "北海道": "北海道",
  "青森県": "青森縣",
  "岩手県": "岩手縣",
  "宮城県": "宮城縣",
  "秋田県": "秋田縣",
  "山形県": "山形縣",
  "福島県": "福島縣",
  "茨城県": "茨城縣",
  "栃木県": "栃木縣",
  "群馬県": "群馬縣",
  "埼玉県": "埼玉縣",
  "千葉県": "千葉縣",
  "東京都": "東京都",
  "神奈川県": "神奈川縣",
  "新潟県": "新潟縣",
  "富山県": "富山縣",
  "石川県": "石川縣",
  "福井県": "福井縣",
  "山梨県": "山梨縣",
  "長野県": "長野縣",
  "岐阜県": "岐阜縣",
  "静岡県": "靜岡縣",
  "愛知県": "愛知縣",
  "三重県": "三重縣",
  "滋賀県": "滋賀縣",
  "京都府": "京都府",
  "大阪府": "大阪府",
  "兵庫県": "兵庫縣",
  "奈良県": "奈良縣",
  "和歌山県": "和歌山縣",
  "鳥取県": "鳥取縣",
  "島根県": "島根縣",
  "岡山県": "岡山縣",
  "広島県": "廣島縣",
  "山口県": "山口縣",
  "徳島県": "德島縣",
  "香川県": "香川縣",
  "愛媛県": "愛媛縣",
  "高知県": "高知縣",
  "福岡県": "福岡縣",
  "佐賀県": "佐賀縣",
  "長崎県": "長崎縣",
  "熊本県": "熊本縣",
  "大分県": "大分縣",
  "宮崎県": "宮崎縣",
  "鹿児島県": "鹿兒島縣",
  "沖縄県": "沖繩縣",
};

function ringArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return Math.abs(a) * 0.5;
}

function perpDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function simplifyDP(pts, eps) {
  if (pts.length <= 4) return pts;
  let maxD = 0;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], first, last);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = simplifyDP(pts.slice(0, idx + 1), eps);
    const right = simplifyDP(pts.slice(idx), eps);
    return left.slice(0, -1).concat(right);
  }
  return [first, last];
}

function getPolygons(geom) {
  if (geom.type === "Polygon") return [geom.coordinates[0]];
  if (geom.type === "MultiPolygon") return geom.coordinates.map(poly => poly[0]);
  return [];
}

function main() {
  const gj = JSON.parse(fs.readFileSync(GEO_PATH, "utf8"));
  const pdSrc = fs.readFileSync(PLACES_PATH, "utf8");
  const places = JSON.parse(pdSrc.replace(/^window\.JAPAN_PLACES\s*=\s*/, "").replace(/;\s*$/, ""));
  const placePrefs = new Set(places.map(p => p.p));

  const features = gj.features;
  if (features.length !== 47) {
    throw new Error(`Expected 47 geojson features, got ${features.length}`);
  }

  // Filter out tiny far-away islands (e.g., Tokyo Ogasawara south of 34.5N, Kagoshima remote south islands)
  const COS_LAT = Math.cos((36 * Math.PI) / 180);
  const rawMain = [];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let okiMinX = Infinity, okiMaxX = -Infinity, okiMinY = Infinity, okiMaxY = -Infinity;

  const featurePolys = features.map(f => {
    const ja = f.properties.nam_ja;
    const pref = JA_TO_ZH[ja];
    if (!pref) throw new Error(`Missing JA->ZH mapping for ${ja}`);
    if (!placePrefs.has(pref)) throw new Error(`Pref ${pref} not in places_data.js`);

    const isOki = pref === "沖繩縣";
    const polys = getPolygons(f.geometry).map(ring => ({
      ring,
      area: ringArea(ring),
      cx: ring.reduce((s, pt) => s + pt[0], 0) / ring.length,
      cy: ring.reduce((s, pt) => s + pt[1], 0) / ring.length,
    })).sort((a, b) => b.area - a.area);

    let kept;
    if (isOki) {
      // Main Okinawa + Miyako/Ishigaki neighborhood inside reasonable box
      kept = polys.filter((p, i) => i === 0 || (p.area > 0.008 && p.cy > 24.0 && p.cy < 27.2 && p.cx > 123.5 && p.cx < 129.0));
      kept.forEach(p => p.ring.forEach(([lon, lat]) => {
        const x = lon * Math.cos((26 * Math.PI) / 180);
        const y = -lat;
        if (x < okiMinX) okiMinX = x;
        if (x > okiMaxX) okiMaxX = x;
        if (y < okiMinY) okiMinY = y;
        if (y > okiMaxY) okiMaxY = y;
      }));
    } else {
      // Keep main landmass + substantial islands within main Japan bbox (lon 128.5..146.5, lat 30.0..45.8)
      const inMain = polys.filter(p => p.cx >= 128.5 && p.cx <= 146.5 && p.cy >= 30.0 && p.cy <= 45.8);
      const base = inMain.length ? inMain : [polys[0]];
      const topArea = base[0].area;
      kept = base.filter((p, i) => i === 0 || (p.area > 0.012 && p.area >= topArea * 0.03));
      kept.forEach(p => p.ring.forEach(([lon, lat]) => {
        const x = lon * COS_LAT;
        const y = -lat;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }));
      rawMain.push(pref);
    }

    return { pref, ja, id: f.properties.id, isOki, kept };
  });

  // Projection onto 600x640 (padding 24px)
  const VW = 600, VH = 640, PAD = 22;
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = Math.min((VW - PAD * 2) / spanX, (VH - PAD * 2) / spanY);
  const offX = (VW - spanX * scale) / 2;
  const offY = (VH - spanY * scale) / 2;

  const insetBox = { x: 18, y: 495, w: 130, h: 125 };
  const iPad = 10;
  const oSpanX = okiMaxX - okiMinX;
  const oSpanY = okiMaxY - okiMinY;
  const oScale = Math.min((insetBox.w - iPad * 2) / oSpanX, (insetBox.h - iPad * 2) / oSpanY);
  const oOffX = insetBox.x + (insetBox.w - oSpanX * oScale) / 2;
  const oOffY = insetBox.y + (insetBox.h - oSpanY * oScale) / 2;

  const round1 = n => Math.round(n * 10) / 10;

  const outPrefs = featurePolys
    .sort((a, b) => a.id - b.id)
    .map(fp => {
      const cosL = fp.isOki ? Math.cos((26 * Math.PI) / 180) : COS_LAT;
      const proj = ([lon, lat]) => fp.isOki
        ? [round1((lon * cosL - okiMinX) * oScale + oOffX), round1((-lat - okiMinY) * oScale + oOffY)]
        : [round1((lon * cosL - minX) * scale + offX), round1((-lat - minY) * scale + offY)];

      const dParts = [];
      let sumX = 0, sumY = 0, cnt = 0;

      fp.kept.forEach((poly, pIdx) => {
        const projected = poly.ring.map(proj);
        const simp = simplifyDP(projected, fp.isOki ? 1.4 : 1.75);
        if (simp.length < 3) return;
        const cmds = simp.map((pt, i) => `${i === 0 ? "M" : "L"}${pt[0]},${pt[1]}`).join("") + "Z";
        dParts.push(cmds);
        if (pIdx === 0) {
          simp.forEach(pt => { sumX += pt[0]; sumY += pt[1]; cnt++; });
        }
      });

      return {
        pref: fp.pref,
        ja: fp.ja,
        id: fp.id,
        cx: round1(cnt ? sumX / cnt : 0),
        cy: round1(cnt ? sumY / cnt : 0),
        d: dParts.join(""),
      };
    });

  // Verify 100% 47-pref match
  const outSet = new Set(outPrefs.map(p => p.pref));
  for (const pp of placePrefs) {
    if (!outSet.has(pp)) throw new Error(`Missing place pref in output SVG: ${pp}`);
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const payload = {
    viewBox: `0 0 ${VW} ${VH}`,
    insetBox,
    prefs: outPrefs,
  };
  const js = `// Auto-generated from data/japan_prefectures.geojson by scripts/build_pref_svg.mjs\nwindow.JP_PREF_SVG = ${JSON.stringify(payload)};\n`;
  fs.writeFileSync(OUT_PATH, js, "utf8");
  console.log(`OK: Generated ${OUT_PATH} (${(Buffer.byteLength(js) / 1024).toFixed(1)} KB, ${outPrefs.length} prefs, 100% match with places_data.js)`);
}

main();
