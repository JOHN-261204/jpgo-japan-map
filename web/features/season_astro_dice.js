// JPGO v40 Feature Module: #12 JP Holiday Alerts, #11 Seasonal Weighting, #15 Astronomical Sunset & #13 Dice Mystery Box
(() => {
  "use strict";

  function getApp() {
    return window.JPGO_APP || {};
  }

  function sc(s) {
    return getApp().getCurrentLang?.() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
  }

  // ============================================================
  // 🚨 #12 Japan Public Holidays & Peak Crowd / Price Alert
  // ============================================================
  function nthWeekdayOfMonth(year, month1, dow, nth) {
    const first = new Date(Date.UTC(year, month1 - 1, 1));
    const offset = (dow - first.getUTCDay() + 7) % 7;
    return 1 + offset + (nth - 1) * 7;
  }

  function fmtIso(y, m, d) {
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  function getJapanHolidaysForYear(year) {
    const y = Number(year);
    const map = {};
    const add = (m, d, name, surge) => {
      map[fmtIso(y, m, d)] = { name, surge };
    };

    // Fixed national holidays
    add(1, 1, "元日 (New Year)", "peak");
    add(2, 11, "建國紀念日", "warn");
    add(2, 23, "天皇誕生日", "warn");
    add(4, 29, "昭和之日（黃金週）", "peak");
    add(5, 3, "憲法紀念日（黃金週）", "peak");
    add(5, 4, "綠之日（黃金週）", "peak");
    add(5, 5, "兒童節（黃金週）", "peak");
    add(8, 11, "山之日（連假）", "peak");
    add(11, 3, "文化之日", "warn");
    add(11, 23, "勤勞感謝日", "warn");

    // Happy Monday holidays (Monday = 1)
    add(1, nthWeekdayOfMonth(y, 1, 1, 2), "成人之日（3連休）", "warn");
    add(7, nthWeekdayOfMonth(y, 7, 1, 3), "海之日（3連休）", "warn");
    add(9, nthWeekdayOfMonth(y, 9, 1, 3), "敬老之日（銀週）", "peak");
    add(10, nthWeekdayOfMonth(y, 10, 1, 2), "體育之日（3連休）", "warn");

    // Vernal & Autumnal Equinox astronomical approximation (valid 1980-2099)
    const vernal = Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    const autumn = Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    add(3, vernal, "春分之日", "warn");
    add(9, autumn, "秋分之日（銀週）", "peak");

    // Super-peak travel windows (Golden Week, Obon, Nenmatsu-Nenshi)
    for (let d = 29; d <= 30; d++) map[fmtIso(y, 4, d)] = map[fmtIso(y, 4, d)] || { name: "黃金週人潮期", surge: "peak" };
    for (let d = 1; d <= 6; d++) map[fmtIso(y, 5, d)] = map[fmtIso(y, 5, d)] || { name: "黃金週人潮期", surge: "peak" };
    for (let d = 13; d <= 16; d++) map[fmtIso(y, 8, d)] = map[fmtIso(y, 8, d)] || { name: "盂蘭盆節 Obon", surge: "peak" };
    for (let d = 29; d <= 31; d++) map[fmtIso(y, 12, d)] = { name: "年末年始連假", surge: "peak" };
    for (let d = 2; d <= 3; d++) map[fmtIso(y, 1, d)] = { name: "年末年始連假", surge: "peak" };

    return map;
  }

  function addDaysIso(iso, delta) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    const base = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.now();
    const d = new Date(base + delta * 86400000);
    return fmtIso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  function checkTripHolidayAlerts(startDateIso, numDays = 1) {
    const n = Math.max(1, Math.min(20, Number(numDays) || 1));
    const yearCache = {};
    const hits = [];
    let peakCount = 0;

    for (let i = 0; i < n; i++) {
      const iso = addDaysIso(startDateIso, i);
      const y = Number(iso.slice(0, 4));
      if (!yearCache[y]) yearCache[y] = getJapanHolidaysForYear(y);
      const hit = yearCache[y][iso];
      if (hit) {
        hits.push({ iso, name: hit.name, surge: hit.surge });
        if (hit.surge === "peak") peakCount++;
      }
    }

    if (hits.length === 0) {
      return { level: "none", hits: [], headline: "", advice: "", lodgingMult: 1.0 };
    }
    if (peakCount > 0) {
      return {
        level: "peak",
        hits,
        headline: `🚨 撞到日本超級連假（${hits[0].name}，共 ${hits.length} 天）`,
        advice: "住宿價格預估 +40%～+100%，JR 指定席／熱門餐廳務必提早預約，並建議避開 10:00–15:00 塞爆時段。",
        lodgingMult: 1.45,
      };
    }
    return {
      level: "warn",
      hits,
      headline: `⚠️ 行程遇到日本國定連假（${hits[0].name}，共 ${hits.length} 天）`,
      advice: "日本國內旅遊人潮增加，住宿微幅漲價約 +15%～+30%，部分餐廳假日提早打烊或排隊。",
      lodgingMult: 1.2,
    };
  }

  // ============================================================
  // 🌸 #11 Season & Festival Prefecture × Month Weighting
  // ============================================================
  const SNOW_PREFS = new Set(["北海道", "青森縣", "岩手縣", "宮城縣", "秋田縣", "山形縣", "福島縣", "新潟縣", "長野縣", "富山縣", "石川縣", "福井縣", "岐阜縣"]);
  const NORTH_PREFS = new Set(["北海道", "青森縣", "岩手縣", "秋田縣", "山形縣", "宮城縣", "福島縣"]);

  function getSeasonContext(startDateIso, pref) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startDateIso || ""));
    const month = m ? Number(m[2]) : (new Date().getMonth() + 1);
    const pf = String(pref || "");

    // Okinawa beach/tropical window
    if (pf === "沖繩縣" && month >= 4 && month <= 10) {
      return { seasonKey: "beach", label: "🌺 沖繩海島旺季", keywords: /海|濱|ビーチ|港|島|展望|水族|大橋/ };
    }
    // Sakura wave shifted by latitude
    if ((NORTH_PREFS.has(pf) && (month === 4 || month === 5)) || (!NORTH_PREFS.has(pf) && (month === 3 || month === 4))) {
      return { seasonKey: "sakura", label: "🌸 櫻花前線季", keywords: /櫻|桜|さくら|公園|城|神社|寺|川|堀|庭園/ };
    }
    // Summer matsuri, fireworks, lavender in Hokkaido
    if (month === 7 || month === 8) {
      return {
        seasonKey: "summer",
        label: pf === "北海道" ? "💜 北海道薰衣草花季" : "🎆 夏日祭典／花火季",
        keywords: pf === "北海道" ? /花|丘|牧場|公園|湖|展望/ : /祭|花火|海|港|神社|高原|湖|山/,
      };
    }
    // Autumn foliage shifted slightly earlier up north
    if ((NORTH_PREFS.has(pf) && (month === 9 || month === 10 || month === 11)) || (!NORTH_PREFS.has(pf) && (month === 10 || month === 11 || month === 12))) {
      return { seasonKey: "autumn", label: "🍁 紅葉賞楓季", keywords: /楓|紅葉|もみじ|寺|神社|庭園|公園|溪|谷|山|湖|溫泉/ };
    }
    // Winter snow & onsen
    if (month === 12 || month === 1 || month === 2) {
      return {
        seasonKey: "winter",
        label: SNOW_PREFS.has(pf) ? "❄️ 雪景／粉雪溫泉季" : "✨ 冬季燈飾／溫泉季",
        keywords: /雪|スキー|溫泉|温泉|湯|燈|イルミ|夜景|展望|湖/,
      };
    }
    return { seasonKey: "mild", label: "🍃 舒服旅遊淡季", keywords: /公園|神社|寺|展望|庭園/ };
  }

  function computeSeasonalSpotBonus(place, startDateIso) {
    if (!place) return 0;
    const ctx = getSeasonContext(startDateIso, place.pref);
    let bonus = 0;
    if (ctx.seasonKey === "sakura" || ctx.seasonKey === "autumn") {
      if (place.cat === "自然風景・公園・展望" || place.cat === "神社・寺廟・城堡・文化") bonus += 1.4;
    } else if (ctx.seasonKey === "winter") {
      if (place.cat === "溫泉・住宿飯店") bonus += 1.8;
      if (SNOW_PREFS.has(place.pref) && place.cat === "自然風景・公園・展望") bonus += 1.2;
    } else if (ctx.seasonKey === "summer" || ctx.seasonKey === "beach") {
      if (place.cat === "自然風景・公園・展望") bonus += 1.3;
    }
    const hay = `${place.title || ""} ${place.ja || ""} ${place.note || ""}`;
    if (ctx.keywords.test(hay)) bonus += 1.4;
    return Math.min(3.2, bonus);
  }

  // ============================================================
  // 🌅 #15 Astronomical Sunset & Golden-Hour Auto-Scheduling (NOAA pure JS)
  // ============================================================
  function computeSunsetMinutesJst(lat, lng, isoDate) {
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln)) return 1050; // 17:30 fallback
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ""));
    const dObj = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date();
    const startOfYear = Date.UTC(dObj.getUTCFullYear(), 0, 0);
    const dayOfYear = Math.floor((dObj.getTime() - startOfYear) / 86400000);

    // NOAA solar approximation
    const gamma = (2 * Math.PI / 365) * (dayOfYear - 1);
    const eqtime = 229.18 * (
      0.000075
      + 0.001868 * Math.cos(gamma)
      - 0.032077 * Math.sin(gamma)
      - 0.014615 * Math.cos(2 * gamma)
      - 0.040849 * Math.sin(2 * gamma)
    );
    const decl = (
      0.006918
      - 0.399912 * Math.cos(gamma)
      + 0.070257 * Math.sin(gamma)
      - 0.006758 * Math.cos(2 * gamma)
      + 0.000907 * Math.sin(2 * gamma)
      - 0.002697 * Math.cos(3 * gamma)
      + 0.00148 * Math.sin(3 * gamma)
    );
    const latRad = la * Math.PI / 180;
    const zenithRad = 90.833 * Math.PI / 180;
    const cosHa = (Math.cos(zenithRad) / (Math.cos(latRad) * Math.cos(decl))) - Math.tan(latRad) * Math.tan(decl);
    const clamped = Math.max(-0.99, Math.min(0.99, cosHa));
    const haDeg = Math.acos(clamped) * 180 / Math.PI;
    const sunsetUtcMin = 720 - 4 * (ln - haDeg) - eqtime;
    const sunsetJstMin = Math.round(sunsetUtcMin + 540); // JST = UTC+9
    return Math.max(900, Math.min(1260, sunsetJstMin));
  }

  function formatMinHHMM(totalMin) {
    const mm = Math.max(0, Math.min(1439, Math.round(totalMin)));
    return `${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`;
  }

  function isSunsetCandidate(place) {
    if (!place) return 0;
    const hay = `${place.title || ""} ${place.ja || ""} ${place.note || ""}`.toLowerCase();
    if (/展望|タワー|塔|sky\s?tree|shibuya\s?sky|夜景|夕陽|落日|ropeway|ロープウェイ|觀景|摩天輪|港|大橋/.test(hay)) return 3;
    if (/海灘|海岸|ビーチ|湖|山頂|岬|燈塔/.test(hay)) return 2;
    if (place.cat === "自然風景・公園・展望") return 1;
    return 0;
  }

  function reorderStopsForGoldenHour(stopIds, isoDate) {
    const app = getApp();
    if (!Array.isArray(stopIds) || stopIds.length === 0) {
      return { daysOrder: stopIds || [], sunsetMin: 1050, goldenStopId: null };
    }
    const places = stopIds.map(id => app.placeById?.get(id)).filter(Boolean);
    if (places.length === 0) return { daysOrder: stopIds, sunsetMin: 1050, goldenStopId: null };

    const avgLat = places.reduce((s, p) => s + p.lat, 0) / places.length;
    const avgLng = places.reduce((s, p) => s + p.lng, 0) / places.length;
    const sunsetMin = computeSunsetMinutesJst(avgLat, avgLng, isoDate);

    if (places.length < 3) {
      return { daysOrder: stopIds.slice(), sunsetMin, goldenStopId: null };
    }

    // Pick strongest sunset/observatory stop
    let bestIdx = -1;
    let bestScore = 1; // require score >= 2 (explicit scenic/observatory)
    places.forEach((p, idx) => {
      const sc = isSunsetCandidate(p);
      if (sc > bestScore) { bestScore = sc; bestIdx = idx; }
    });
    if (bestIdx === -1) return { daysOrder: stopIds.slice(), sunsetMin, goldenStopId: null };

    // Map golden hour (~65 min before sunset) proportionally across 09:00..21:00 day window
    const goldenMin = sunsetMin - 65;
    const ratio = Math.max(0.42, Math.min(0.92, (goldenMin - 540) / (1260 - 540)));
    const targetIdx = Math.max(1, Math.min(places.length - 1, Math.round((places.length - 1) * ratio)));

    const reordered = stopIds.slice();
    const chosenId = reordered[bestIdx];
    if (bestIdx !== targetIdx) {
      reordered.splice(bestIdx, 1);
      reordered.splice(targetIdx, 0, chosenId);
    }
    return { daysOrder: reordered, sunsetMin, goldenStopId: chosenId };
  }

  function renderBannerHtml(plan, startDateIso) {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const nDays = plan?.days?.length || Number(app.state?.planDays || 3);
    const holiday = checkTripHolidayAlerts(startDateIso, nDays);

    let samplePref = "";
    const firstId = plan?.days?.[0]?.[0];
    if (firstId) samplePref = app.placeById?.get(firstId)?.pref || "";
    if (!samplePref && String(app.state?.planArea || "").startsWith("pref:")) {
      samplePref = String(app.state.planArea).slice(5);
    }
    const season = getSeasonContext(startDateIso, samplePref);
    const avgStops = (plan?.days || []).flat();
    let sunsetHint = "";
    if (avgStops.length > 0) {
      const p0 = app.placeById?.get(avgStops[0]);
      if (p0) {
        const ss = computeSunsetMinutesJst(p0.lat, p0.lng, startDateIso);
        sunsetHint = `🌅 Day 1 日落 ${formatMinHHMM(ss)}`;
      }
    }

    const parts = [];
    if (holiday.level !== "none") {
      parts.push(`
        <div class="season-banner-block ${holiday.level === "peak" ? "is-peak" : "is-warn"}">
          <div class="season-banner-title">${esc(holiday.headline)}</div>
          <div class="season-banner-desc">${esc(holiday.advice)}</div>
        </div>
      `);
    }
    parts.push(`
      <div class="season-banner-chips">
        <span class="season-chip">${esc(season.label)}</span>
        ${sunsetHint ? `<span class="season-chip is-astro">${esc(sunsetHint)}</span>` : ""}
        ${app.state?.planSeasonBoost !== false ? `<span class="season-chip is-ok">✓ 季節加權已開啟</span>` : ""}
      </div>
    `);
    return parts.join("");
  }

  window.JpgoSeasonAstro = {
    getJapanHolidaysForYear,
    checkTripHolidayAlerts,
    getSeasonContext,
    computeSeasonalSpotBonus,
    computeSunsetMinutesJst,
    formatMinHHMM,
    isSunsetCandidate,
    reorderStopsForGoldenHour,
    renderBannerHtml,
  };

  // ============================================================
  // 🎲 #13 Dice Mystery Box Mode (Random 3-Stop Instant Surprise)
  // ============================================================
  const diceState = {
    areaKey: "map",
    catFilter: "all",
    results: [],
  };

  const CAT_GROUPS = [
    { key: "all", label: "不限", match: () => true },
    { key: "food", label: "美食", match: p => ["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "咖啡・甜點・烘焙"].includes(p.cat) },
    { key: "ramen", label: "拉麵", match: p => p.cat === "拉麵・麵類" },
    { key: "cafe", label: "咖啡", match: p => p.cat === "咖啡・甜點・烘焙" },
    { key: "sight", label: "景點", match: p => ["神社・寺廟・城堡・文化", "自然風景・公園・展望"].includes(p.cat) },
    { key: "onsen", label: "溫泉", match: p => p.cat === "溫泉・住宿飯店" },
    { key: "shop", label: "購物", match: p => p.cat === "購物・古著・選物・商圈" },
  ];

  function getDiceCandidatePool(areaKey, catFilter, centerCoords) {
    const app = getApp();
    const all = (app.PLACES || []).filter(p => p && p.region !== "台灣（誤存）" && p.region !== "海外");
    const catObj = CAT_GROUPS.find(c => c.key === catFilter) || CAT_GROUPS[0];
    let scoped = all;

    if (areaKey && areaKey.startsWith("pref:")) {
      const pf = areaKey.slice(5);
      scoped = all.filter(p => p.pref === pf);
    } else if (areaKey === "near" && centerCoords && Number.isFinite(centerCoords.lat)) {
      scoped = all
        .map(p => ({ p, d: app.haversineKm?.(centerCoords.lat, centerCoords.lng, p.lat, p.lng) ?? 999 }))
        .filter(x => x.d <= 6)
        .map(x => x.p);
      if (scoped.length < 3) scoped = all;
    } else if (areaKey === "map" && app.map?.getCenter) {
      try {
        const c = app.map.getCenter();
        scoped = all
          .map(p => ({ p, d: app.haversineKm?.(c.lat, c.lng, p.lat, p.lng) ?? 999 }))
          .filter(x => x.d <= 15)
          .map(x => x.p);
      } catch {}
      if (scoped.length < 3) scoped = all;
    }

    const catFiltered = scoped.filter(catObj.match);
    return catFiltered.length >= 3 ? catFiltered : (scoped.length >= 3 ? scoped : all);
  }

  function rollMysteryBox(opts = {}) {
    const areaKey = opts.areaKey ?? diceState.areaKey;
    const catFilter = opts.catFilter ?? diceState.catFilter;
    const count = Math.max(1, Math.min(5, Number(opts.count) || 3));
    const app = getApp();
    const pool = getDiceCandidatePool(areaKey, catFilter, opts.centerCoords);
    if (pool.length === 0) return [];

    const seed = pool[Math.floor(Math.random() * pool.length)];
    const picked = [seed];
    const usedIds = new Set([seed.id]);

    const nearby = pool
      .filter(p => !usedIds.has(p.id))
      .map(p => ({ p, d: app.haversineKm?.(seed.lat, seed.lng, p.lat, p.lng) ?? 999 }))
      .filter(x => x.d <= 4.0)
      .sort(() => Math.random() - 0.5);

    const wider = pool
      .filter(p => !usedIds.has(p.id))
      .map(p => ({ p, d: app.haversineKm?.(seed.lat, seed.lng, p.lat, p.lng) ?? 999 }))
      .filter(x => x.d > 4.0 && x.d <= 15.0)
      .sort((a, b) => a.d - b.d);

    const cands = [...nearby, ...wider];
    // Prefer distinct categories first
    for (const { p } of cands) {
      if (picked.length >= count) break;
      if (catFilter === "all" && picked.some(x => x.cat === p.cat)) continue;
      picked.push(p);
      usedIds.add(p.id);
    }
    for (const { p } of cands) {
      if (picked.length >= count) break;
      if (!usedIds.has(p.id)) { picked.push(p); usedIds.add(p.id); }
    }
    while (picked.length < Math.min(count, pool.length)) {
      const r = pool[Math.floor(Math.random() * pool.length)];
      if (!usedIds.has(r.id)) { picked.push(r); usedIds.add(r.id); }
    }
    return picked;
  }

  function rerollSlot(slotIdx) {
    const app = getApp();
    if (!diceState.results[slotIdx]) return;
    const anchor = diceState.results[0];
    const pool = getDiceCandidatePool(diceState.areaKey, diceState.catFilter, anchor);
    const usedIds = new Set(diceState.results.map(p => p.id));
    const cands = pool
      .filter(p => !usedIds.has(p.id))
      .map(p => ({ p, d: app.haversineKm?.(anchor.lat, anchor.lng, p.lat, p.lng) ?? 999 }))
      .filter(x => x.d <= 12);
    const source = cands.length > 0 ? cands.map(x => x.p) : pool.filter(p => !usedIds.has(p.id));
    if (source.length > 0) {
      diceState.results[slotIdx] = source[Math.floor(Math.random() * source.length)];
      renderDiceModal();
    }
  }

  function turnDiceIntoPlan() {
    const app = getApp();
    if (!diceState.results.length) return;
    const ordered = typeof app.optimizeDayOrder === "function"
      ? app.optimizeDayOrder(diceState.results)
      : diceState.results;
    app.state.plan = {
      title: `🎲 今日盲盒驚喜 (${ordered.length}站)`,
      days: [ordered.map(p => p.id)],
      travelMode: "pass",
      passIds: [],
      resolvedPassIds: [],
      drivePreset: "",
    };
    app.state.planActiveDay = 0;
    app.state.planCustomTimes = {};
    app.state.tripSubTab = "planner";
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.closeFeatureModal?.();
    app.switchTab?.("trip");
    app.renderTripList?.();
    app.renderPlanMapAndRoutes?.(true);
    app.showToast?.(`🎲 已將 ${ordered.length} 站盲盒排成今日路線！`);
  }

  function renderDiceModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;

    const areaOptions = [
      ["map", "🗺️ 目前地圖中心"],
      ["pref:東京都", "🗼 東京都"],
      ["pref:京都府", "⛩️ 京都府"],
      ["pref:大阪府", "🐙 大阪府"],
      ["pref:福岡縣", "🍜 福岡縣"],
      ["pref:北海道", "❄️ 北海道"],
      ["pref:沖繩縣", "🌺 沖繩縣"],
    ];

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🎲 ${esc(app.t?.("diceModalTitle") || "骰子盲盒 · 隨機抽 3 站")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="planner-field">
          <label for="diceAreaSel">${sc("抽獎區域")}</label>
          <select id="diceAreaSel" onchange="window.JpgoDice.setArea(this.value)">
            ${areaOptions.map(([v, l]) => `<option value="${v}" ${diceState.areaKey === v ? "selected" : ""}>${esc(sc(l))}</option>`).join("")}
          </select>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${CAT_GROUPS.map(c => `<button class="mini-btn ${diceState.catFilter === c.key ? "on-starred" : ""}" type="button" onclick="window.JpgoDice.setCat('${c.key}')">${esc(sc(c.label))}</button>`).join("")}
        </div>
        <button class="btn btn-primary" type="button" style="min-height:44px;font-weight:900;font-size:15px;" onclick="window.JpgoDice.rollAndRender()">${sc("🎲 重新搖出 3 站盲盒")}</button>
        <div style="display:flex;flex-direction:column;gap:7px;">
          ${diceState.results.map((p, idx) => {
            const hrs = window.JpgoHours?.isOpenNowJapan?.(p.oh) || { open: false };
            return `
              <div class="dice-slot-card">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:13.5px;font-weight:800;">${idx + 1}. ${esc(app.displayPlaceTitle?.(p) || p.title)} ${hrs.open ? `<span class="hours-open-dot">${sc("🟢 營業中")}</span>` : ""}</div>
                  <div style="font-size:11.5px;color:var(--muted);">${esc(app.displayPref?.(p.pref) || p.pref)} · ${esc(app.CAT_ICONS?.[p.cat] || "📍")} ${esc(app.displayCat?.(p.cat) || p.cat)}</div>
                </div>
                <div style="display:flex;gap:5px;flex-shrink:0;">
                  <button class="mini-btn" type="button" title="${sc("單站重抽")}" onclick="window.JpgoDice.rerollSlot(${idx})">🔄</button>
                  <button class="mini-btn" type="button" title="${sc("看地圖")}" onclick="window.JPGO_APP.closeFeatureModal(); window.JPGO_APP.focusPlaceById?.(${p.id});">📍</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
        <button class="btn" type="button" style="min-height:42px;font-weight:800;border-color:var(--accent);color:var(--accent);" onclick="window.JpgoDice.turnDiceIntoPlan()">${sc("✨ 就決定去這 3 站！排成今日盲盒行程")}</button>
      </div>
    `;
  }

  function openDiceModal() {
    const modal = getApp().openFeatureModal?.("dice");
    if (!modal) return;
    diceState.results = rollMysteryBox();
    renderDiceModal();
  }

  function setArea(a) { diceState.areaKey = a; diceState.results = rollMysteryBox(); renderDiceModal(); }
  function setCat(c) { diceState.catFilter = c; diceState.results = rollMysteryBox(); renderDiceModal(); }
  function rollAndRender() { diceState.results = rollMysteryBox(); renderDiceModal(); }

  window.JpgoDice = {
    rollMysteryBox,
    rerollSlot,
    turnDiceIntoPlan,
    openModal: openDiceModal,
    setArea,
    setCat,
    rollAndRender,
  };
})();
