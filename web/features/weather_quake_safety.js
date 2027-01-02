// JPGO v42 Feature Module: #27 Open-Meteo Weather & Rain Swap, #28 P2P Quake Alert, #29 Emergency Help Card & #30 Tax-Free + FX Tool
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
  // 🌦️ #27 Open-Meteo Daily Weather Forecast + Rainy Day Indoor Swap
  // ============================================================
  const WEATHER_CACHE_KEY = "jpgo_weather_cache_v1";
  const WEATHER_TTL_MS = 3 * 3600 * 1000;
  const weatherMemCache = new Map();
  let mockWeatherByDay = null;

  function setMockForecast(map) {
    mockWeatherByDay = (map && typeof map === "object") ? { ...map } : null;
  }

  function clearMockForecast() {
    mockWeatherByDay = null;
  }

  function isMockForecastActive() {
    return Boolean(mockWeatherByDay);
  }

  function enableRainSimulation(plan, startDateIso) {
    const app = getApp();
    const targetPlan = plan || app.state?.plan;
    if (!targetPlan || !Array.isArray(targetPlan.days) || !targetPlan.days.length) return false;
    const startIso = startDateIso || app.state?.planStartDate || "";
    const sim = {};
    for (let i = 0; i < targetPlan.days.length; i++) {
      sim[i] = i === 0
        ? wmoToBadge(61, 85, 16, 11)
        : wmoToBadge(i % 2 === 1 ? 0 : 2, i % 2 === 1 ? 10 : 15, i % 2 === 1 ? 22 : 20, 13);
    }
    setMockForecast(sim);
    for (let i = 0; i < targetPlan.days.length; i++) {
      const iso = app.addDaysToIsoDate?.(startIso, i)?.iso || "";
      renderDayWeatherIntoDom(i, iso);
    }
    try { window.JpgoSmartCards?.renderInto?.("jpgoSmartCards", targetPlan); } catch {}
    return true;
  }

  function clearRainSimulation(plan, startDateIso) {
    const app = getApp();
    const targetPlan = plan || app.state?.plan;
    const startIso = startDateIso || app.state?.planStartDate || "";
    clearMockForecast();
    if (targetPlan && Array.isArray(targetPlan.days) && targetPlan.days.length) {
      for (let i = 0; i < targetPlan.days.length; i++) {
        const iso = app.addDaysToIsoDate?.(startIso, i)?.iso || "";
        renderDayWeatherIntoDom(i, iso);
      }
      try { fetchPlanWeather(targetPlan, startIso).catch?.(() => {}); } catch {}
      try { window.JpgoSmartCards?.renderInto?.("jpgoSmartCards", targetPlan); } catch {}
    }
    return true;
  }

  function loadWeatherCache() {
    try {
      const obj = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || "{}");
      if (obj && typeof obj === "object") {
        const now = Date.now();
        Object.entries(obj).forEach(([k, v]) => {
          if (v && now - Number(v.ts || 0) < WEATHER_TTL_MS) weatherMemCache.set(k, v);
        });
      }
    } catch {}
  }
  loadWeatherCache();

  function saveWeatherCache() {
    try {
      const out = {};
      weatherMemCache.forEach((v, k) => { out[k] = v; });
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(out));
    } catch {}
  }

  const WMO_LABEL_TO_KEY = {
    "晴": "wxCondClear",
    "晴朗": "wxCondClear",
    "多雲時晴": "wxCondPartlyCloudy",
    "多雲": "wxCondPartlyCloudy",
    "陰天": "wxCondCloudy",
    "霧": "wxCondFog",
    "有雨": "wxCondRain",
    "降雪": "wxCondSnow",
    "陣雨": "wxCondShower",
    "陣雪": "wxCondSnowShower",
    "雷雨": "wxCondThunder",
  };

  function trW(key, fallback, vars) {
    const app = getApp();
    const safeVars = (vars && typeof vars === "object") ? vars : undefined;
    const val = typeof app.t === "function" ? app.t(key, safeVars) : "";
    if (val && val !== key) return val;
    let out = String(fallback ?? key);
    if (safeVars) {
      for (const [k, v] of Object.entries(safeVars)) {
        out = out.replaceAll(`{${k}}`, String(v ?? ""));
      }
    }
    return out;
  }

  function localizeBadge(w) {
    if (!w || typeof w !== "object") return w;
    const condKey = w.condKey || WMO_LABEL_TO_KEY[w.label] || "";
    if (!condKey) return w;
    const label = trW(condKey, w.label);
    const tMin = Number.isFinite(Number(w.tMin)) ? Math.round(Number(w.tMin)) : null;
    const tMax = Number.isFinite(Number(w.tMax)) ? Math.round(Number(w.tMax)) : null;
    const tempTxt = (tMin !== null && tMax !== null) ? `${tMin}°–${tMax}°C` : "";
    const popTxt = (w.pop != null && Number.isFinite(Number(w.pop))) ? `${Math.round(Number(w.pop))}%` : "";
    return {
      ...w,
      condKey,
      label,
      text: [w.icon, label, tempTxt, popTxt ? `☔${popTxt}` : ""].filter(Boolean).join(" "),
    };
  }

  function wmoToBadge(code, pop, tMax, tMin) {
    const c = Number(code || 0);
    const p = Number.isFinite(Number(pop)) ? Math.round(Number(pop)) : null;
    let icon = "☀️";
    let condKey = "wxCondClear";
    let fallback = "晴";
    let isRainy = false;
    if (c === 0) { icon = "☀️"; condKey = "wxCondClear"; fallback = "晴朗"; }
    else if (c <= 2) { icon = "⛅"; condKey = "wxCondPartlyCloudy"; fallback = "多雲時晴"; }
    else if (c === 3) { icon = "☁️"; condKey = "wxCondCloudy"; fallback = "陰天"; }
    else if (c === 45 || c === 48) { icon = "🌫️"; condKey = "wxCondFog"; fallback = "霧"; }
    else if (c >= 51 && c <= 67) { icon = "🌧️"; condKey = "wxCondRain"; fallback = "有雨"; isRainy = true; }
    else if (c >= 71 && c <= 77) { icon = "❄️"; condKey = "wxCondSnow"; fallback = "降雪"; }
    else if (c >= 80 && c <= 82) { icon = "🌦️"; condKey = "wxCondShower"; fallback = "陣雨"; isRainy = true; }
    else if (c >= 85 && c <= 86) { icon = "🌨️"; condKey = "wxCondSnowShower"; fallback = "陣雪"; }
    else if (c >= 95) { icon = "⛈️"; condKey = "wxCondThunder"; fallback = "雷雨"; isRainy = true; }
    if (p != null && p >= 55) isRainy = true;

    const label = trW(condKey, fallback);
    const tMaxVal = Number.isFinite(Number(tMax)) ? Number(tMax) : null;
    const tMinVal = Number.isFinite(Number(tMin)) ? Number(tMin) : null;
    const tempTxt = (tMaxVal !== null && tMinVal !== null)
      ? `${Math.round(tMinVal)}°–${Math.round(tMaxVal)}°C`
      : "";
    const popTxt = p != null ? `${p}%` : "";
    return {
      icon,
      condKey,
      label,
      isRainy,
      pop: p,
      tMax: tMaxVal,
      tMin: tMinVal,
      text: [icon, label, tempTxt, popTxt ? `☔${popTxt}` : ""].filter(Boolean).join(" "),
    };
  }

  function getDayRepCoord(plan, dayIdx) {
    const app = getApp();
    const stops = (plan?.days?.[dayIdx] || []).map(id => app.placeById?.get(id)).filter(Boolean);
    if (!stops.length) return null;
    return {
      lat: stops.reduce((s, p) => s + p.lat, 0) / stops.length,
      lng: stops.reduce((s, p) => s + p.lng, 0) / stops.length,
    };
  }

  function coordCacheKey(lat, lng) {
    return `${lat.toFixed(1)},${lng.toFixed(1)}`;
  }

  function isWithinForecastWindow(isoDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ""));
    if (!m) return false;
    const targetMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const now = new Date();
    const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const diffDays = (targetMs - todayMs) / 86400000;
    return diffDays >= -1 && diffDays <= 15;
  }

  async function fetchPlanWeather(plan, startDateIso) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) return;
    const keysToFetch = [];
    const seenKeys = new Set();

    for (let i = 0; i < plan.days.length; i++) {
      const iso = app.addDaysToIsoDate?.(startDateIso, i)?.iso || "";
      if (!isWithinForecastWindow(iso)) continue;
      const coord = getDayRepCoord(plan, i);
      if (!coord) continue;
      const ck = coordCacheKey(coord.lat, coord.lng);
      if (!weatherMemCache.has(ck) && !seenKeys.has(ck)) {
        seenKeys.add(ck);
        keysToFetch.push({ ck, lat: coord.lat, lng: coord.lng });
      }
    }

    // Cap at 3 API calls to stay ultra-lightweight
    for (const item of keysToFetch.slice(0, 3)) {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${item.lat.toFixed(3)}&longitude=${item.lng.toFixed(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo&forecast_days=16`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const daily = data?.daily;
        if (!daily || !Array.isArray(daily.time)) continue;
        const byDate = {};
        daily.time.forEach((dt, idx) => {
          byDate[dt] = wmoToBadge(
            daily.weather_code?.[idx],
            daily.precipitation_probability_max?.[idx],
            daily.temperature_2m_max?.[idx],
            daily.temperature_2m_min?.[idx]
          );
        });
        weatherMemCache.set(item.ck, { ts: Date.now(), byDate });
      } catch {}
    }
    if (keysToFetch.length > 0) saveWeatherCache();

    // Update visible slots
    for (let i = 0; i < plan.days.length; i++) {
      const iso = app.addDaysToIsoDate?.(startDateIso, i)?.iso || "";
      renderDayWeatherIntoDom(i, iso);
    }
  }

  function getDayWeather(dayIdx, isoDate) {
    if (mockWeatherByDay) {
      if (mockWeatherByDay[dayIdx]) return localizeBadge(mockWeatherByDay[dayIdx]);
      if (isoDate && mockWeatherByDay[isoDate]) return localizeBadge(mockWeatherByDay[isoDate]);
    }
    const app = getApp();
    const coord = getDayRepCoord(app.state?.plan, dayIdx);
    if (!coord || !isoDate) return null;
    const hit = weatherMemCache.get(coordCacheKey(coord.lat, coord.lng));
    return hit?.byDate?.[isoDate] ? localizeBadge(hit.byDate[isoDate]) : null;
  }

  function renderDayWeatherIntoDom(dayIdx, isoDate) {
    const el = document.getElementById(`planDayWeather_${dayIdx}`);
    if (!el) return;
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const w = getDayWeather(dayIdx, isoDate);
    if (!w) {
      el.innerHTML = "";
      return;
    }
    const stops = (app.state?.plan?.days?.[dayIdx] || []).map(id => app.placeById?.get(id)).filter(Boolean);
    const indoorSet = app.INDOOR_CATS || new Set(["咖啡・甜點・烘焙", "購物・古著・選物・商圈", "拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "溫泉・住宿飯店"]);
    const hasOutdoor = stops.some(p => !indoorSet.has(p.cat));
    const swapBtn = (w.isRainy && hasOutdoor)
      ? `<button class="mini-btn weather-rain-swap-btn" type="button" onclick="event.stopPropagation(); window.JpgoWeather.swapRainyDayToIndoor(${dayIdx})">${esc(trW("wxRainSwapBtn", "☔ 一鍵換室內"))}</button>`
      : "";
    let crossDayBtn = "";
    if (w.isRainy && hasOutdoor && app.state?.plan?.days?.length >= 2 && window.JpgoWeatherReschedule?.planCrossDayReschedule) {
      try {
        const preview = window.JpgoWeatherReschedule.planCrossDayReschedule(app.state.plan);
        if (preview?.ok && preview.swaps?.length > 0) {
          const lbl = app.t?.("wxCrossDayBtn");
          crossDayBtn = `<button class="mini-btn weather-cross-day-btn" type="button" onclick="event.stopPropagation(); window.JpgoWeatherReschedule.openModal()">${esc(lbl && lbl !== "wxCrossDayBtn" ? lbl : "🔄 跨天避雨")}</button>`;
        }
      } catch {}
    }
    const simTag = mockWeatherByDay
      ? `<span class="wx-sim-tag">${esc(trW("wxSimTag", "模擬"))}</span>`
      : "";
    el.innerHTML = `<span class="day-weather-pill ${w.isRainy ? "is-rainy" : ""}">${esc(w.text)}</span>${simTag}${swapBtn}${crossDayBtn}`;
  }

  const rainSwapBackups = new Map();

  function hasRainUndo(dayIdx) {
    return rainSwapBackups.has(dayIdx);
  }

  function undoRainSwap(dayIdx) {
    const app = getApp();
    const prev = rainSwapBackups.get(dayIdx);
    if (!prev || !app.state?.plan?.days?.[dayIdx]) return false;
    const prevIds = Array.isArray(prev) ? prev : prev.ids;
    if (!Array.isArray(prevIds)) return false;
    app.state.plan.days[dayIdx] = prevIds.slice();
    if (!Array.isArray(prev)) {
      if (prev.nightStays) app.state.plan.nightStays = { ...prev.nightStays };
      if ("stay" in prev) app.state.plan.stay = prev.stay;
    }
    rainSwapBackups.delete(dayIdx);
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    app.showToast?.(trW("wxRainUndoToast", "↩️ 已復原 Day {d} 原本的戶外行程！", { d: dayIdx + 1 }));
    return true;
  }

  function swapRainyDayToIndoor(dayIdx) {
    const app = getApp();
    const dayIds = app.state?.plan?.days?.[dayIdx];
    if (!dayIds || !app.PLACES) return 0;
    const prevIds = dayIds.slice();
    const indoorSet = app.INDOOR_CATS || new Set(["咖啡・甜點・烘焙", "購物・古著・選物・商圈", "拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "溫泉・住宿飯店"]);
    const used = new Set((app.state.plan.days || []).flat());
    let swapped = 0;

    const nextIds = dayIds.map(id => {
      const p = app.placeById?.get(id);
      if (!p || indoorSet.has(p.cat)) return id;
      const alt = app.PLACES
        .filter(c => indoorSet.has(c.cat) && !used.has(c.id))
        .map(c => ({ c, d: app.haversineKm?.(p.lat, p.lng, c.lat, c.lng) ?? 999 }))
        .filter(x => x.d <= 8)
        .sort((a, b) => a.d - b.d)[0];
      if (!alt) return id;
      used.add(alt.c.id);
      swapped++;
      return alt.c.id;
    });

    if (swapped > 0) {
      rainSwapBackups.set(dayIdx, {
        ids: prevIds,
        nightStays: app.state.plan.nightStays ? { ...app.state.plan.nightStays } : null,
        stay: app.state.plan.stay || null,
      });
      app.state.plan.days[dayIdx] = nextIds;
      const msg = trW("wxRainSwappedToast", "☔ 已將 Day {d} 共 {n} 個戶外站替換為附近室內避雨點！（可點 ↩️ 復原）", { d: dayIdx + 1, n: swapped });
      if (typeof window.planCommitEdit === "function") {
        window.planCommitEdit(msg);
      } else {
        app.recomputePlanContinuity?.(app.state.plan);
        app.savePlanDraft?.();
        app.renderPlanUI?.();
        app.renderPlanMapAndRoutes?.(false);
        app.showToast?.(msg);
      }
    } else {
      app.showToast?.(trW("wxRainNoSwapToast", "Day {d} 已無需替換或附近暫無空餘室內點", { d: dayIdx + 1 }));
    }
    return swapped;
  }

  window.JpgoWeather = {
    wmoToBadge,
    fetchPlanWeather,
    getDayWeather,
    setMockForecast,
    clearMockForecast,
    isMockForecastActive,
    enableRainSimulation,
    clearRainSimulation,
    renderDayWeatherIntoDom,
    swapRainyDayToIndoor,
    undoRainSwap,
    hasRainUndo,
  };

  // ============================================================
  // 🚨 #28 Japan Earthquake / Tsunami Live Alert Banner (P2P Quake)
  // ============================================================
  const quakeState = { events: [], lastFetch: 0, dismissedId: "" };

  function scaleToLabel(scale) {
    const s = Number(scale || 0);
    if (s >= 70) return "震度7";
    if (s >= 60) return "震度6強";
    if (s >= 55) return "震度6弱";
    if (s >= 50) return "震度5強";
    if (s >= 45) return "震度5弱";
    if (s >= 40) return "震度4";
    if (s >= 30) return "震度3";
    if (s >= 20) return "震度2";
    if (s >= 10) return "震度1";
    return "資訊";
  }

  function parseQuakeItems(rawArr, nowMs = Date.now()) {
    if (!Array.isArray(rawArr)) return [];
    return rawArr.map(item => {
      const code = Number(item?.code);
      const isTsunami = code === 552;
      const eq = item?.earthquake || {};
      const hypo = eq?.hypocenter || {};
      const maxScale = Number(eq?.maxScale || 0);
      const timeStr = String(item?.time || eq?.time || "");
      const parsedMs = Date.parse(timeStr.replace(/\//g, "-").replace(" ", "T") + (timeStr.includes("+") || timeStr.includes("Z") ? "" : "+09:00"));
      const ageHours = Number.isFinite(parsedMs) ? (nowMs - parsedMs) / 3600000 : 999;
      return {
        id: String(item?.id || timeStr || Math.random()),
        isTsunami,
        cancelled: Boolean(item?.cancelled),
        maxScale,
        scaleLabel: isTsunami ? "海嘯警報" : scaleToLabel(maxScale),
        place: String(hypo?.name || (isTsunami ? "日本沿岸" : "日本近海")),
        magnitude: hypo?.magnitude != null && hypo.magnitude >= 0 ? `M${Number(hypo.magnitude).toFixed(1)}` : "",
        timeStr,
        ageHours,
        shouldAlert: (isTsunami && !item?.cancelled) || (maxScale >= 30 && ageHours <= 6),
      };
    });
  }

  function updateBanner() {
    const banner = document.getElementById("jpgoQuakeBanner");
    if (!banner) return;
    const esc = getApp().escapeHtml || (s => String(s ?? ""));
    const alertEvt = quakeState.events.find(e => e.shouldAlert && e.id !== quakeState.dismissedId);
    if (!alertEvt) {
      banner.style.display = "none";
      banner.innerHTML = "";
      return;
    }
    banner.style.display = "flex";
    banner.innerHTML = `
      <span>🚨 <strong>${esc(sc(alertEvt.scaleLabel))}</strong> ${esc(alertEvt.place)} ${esc(alertEvt.magnitude)} (${esc(alertEvt.timeStr.slice(5, 16))})</span>
      <button class="btn" type="button" onclick="window.JpgoLiveHud?.open?.(); window.JpgoLiveHud?.setTab?.('emergency');">${sc("🆘 救難卡")}</button>
      <button class="btn" type="button" onclick="window.JpgoQuake.dismiss('${esc(alertEvt.id)}')">✕</button>
    `;
  }

  async function fetchLatestQuakes(force = false) {
    if (!force && Date.now() - quakeState.lastFetch < 5 * 60 * 1000 && quakeState.events.length > 0) {
      return quakeState.events;
    }
    try {
      const res = await fetch("https://api.p2pquake.net/v2/history?codes=551&codes=552&limit=5");
      if (!res.ok) return quakeState.events;
      const arr = await res.json();
      quakeState.events = parseQuakeItems(arr);
      quakeState.lastFetch = Date.now();
      updateBanner();
    } catch {}
    return quakeState.events;
  }

  function initPoll() {
    fetchLatestQuakes(false);
  }

  function dismiss(id) {
    quakeState.dismissedId = String(id || "");
    updateBanner();
  }

  function renderRecentQuakesHtml() {
    const esc = getApp().escapeHtml || (s => String(s ?? ""));
    if (!quakeState.events.length) {
      return `<div style="font-size:11.5px;color:var(--muted);">${sc("目前無最新顯著地震／海嘯警報（資料源：P2PQuake）。")}</div>`;
    }
    return quakeState.events.slice(0, 4).map(e => `
      <div class="hud-alt-row" style="padding:6px 9px;">
        <div>
          <div style="font-size:12px;font-weight:800;color:${e.shouldAlert ? "var(--accent-2)" : "var(--text)"};">${esc(sc(e.scaleLabel))} · ${esc(e.place)} ${esc(e.magnitude)}</div>
          <div style="font-size:10.5px;color:var(--muted);">${esc(e.timeStr)}</div>
        </div>
      </div>
    `).join("");
  }

  window.JpgoQuake = {
    parseQuakeItems,
    scaleToLabel,
    fetchLatestQuakes,
    updateBanner,
    initPoll,
    dismiss,
    renderRecentQuakesHtml,
  };

  // ============================================================
  // 🆘 #29 Emergency Help Card (110/119/TECO + Nearest Hospital/Koban)
  // ============================================================
  const TECO_OFFICES = [
    { id: "tokyo", name: "駐日代表處（東京）", lat: 35.6502, lng: 139.7295, phone: "080-1009-7179", area: "關東／甲信越／靜岡" },
    { id: "osaka", name: "駐大阪辦事處", lat: 34.6873, lng: 135.4998, phone: "090-8794-4568", area: "關西／中國／四國／北陸" },
    { id: "fukuoka", name: "駐福岡辦事處", lat: 33.5917, lng: 130.3910, phone: "090-1922-9740", area: "九州／山口" },
    { id: "sapporo", name: "駐札幌辦事處", lat: 43.0628, lng: 141.3478, phone: "080-1460-2568", area: "北海道／東北" },
    { id: "naha", name: "駐那霸辦事處", lat: 26.2156, lng: 127.6806, phone: "090-1942-1107", area: "沖繩" },
    { id: "yokohama", name: "駐橫濱辦事處", lat: 35.4480, lng: 139.6396, phone: "090-3211-7576", area: "神奈川／靜岡" },
  ];

  const EMERGENCY_PHRASES = [
    { label: "叫救護車", ja: "救急車を呼んでください！具合が悪いです。", zh: "請幫我叫救護車！我身體很不舒服。" },
    { label: "遺失護照", ja: "パスポートをなくしました。交番はどこですか？", zh: "我的護照不見了，請問派出所在哪裡？" },
    { label: "需要警察", ja: "警察を呼んでください。助けてください！", zh: "請幫我報警，需要協助！" },
    { label: "藥物/食物過敏", ja: "アレルギーがあります。救急病院を探しています。", zh: "我有過敏症狀，正在找急診醫院。" },
    { label: "地震避難", ja: "一番近い避難所はどこですか？", zh: "請問最近的地震避難所在哪裡？" },
  ];

  function findNearestTeco(lat, lng) {
    const app = getApp();
    let best = TECO_OFFICES[0];
    let bestD = Infinity;
    TECO_OFFICES.forEach(o => {
      const d = app.haversineKm ? app.haversineKm(lat, lng, o.lat, o.lng) : Math.hypot(lat - o.lat, lng - o.lng);
      if (d < bestD) { bestD = d; best = o; }
    });
    return { ...best, distKm: Math.round(bestD) };
  }

  function renderHudTab(center) {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const teco = findNearestTeco(center.lat, center.lng);
    const hospitalUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("救急病院")}&center=${center.lat},${center.lng}`;
    const kobanUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent("交番")}&center=${center.lat},${center.lng}`;

    return `
      <div class="hud-card" style="border-color:rgba(225,29,72,0.45);">
        <div class="hud-card-kicker" style="color:var(--accent-2);">${sc("🆘 日本緊急救援直撥")}</div>
        <div class="hud-btn-row">
          <a class="btn" style="background:#b91c1c;color:#fff;font-weight:900;justify-content:center;" href="tel:110">${sc("🚓 警察 110")}</a>
          <a class="btn" style="background:#c2410c;color:#fff;font-weight:900;justify-content:center;" href="tel:119">${sc("🚑 救護/火警 119")}</a>
        </div>
        <a class="btn" style="justify-content:center;font-weight:800;" href="tel:${esc(teco.phone)}">🇹🇼 ${sc("最近辦事處：")}${esc(sc(teco.name))}<br/>${sc("急難")} ${esc(teco.phone)}</a>
        <div style="font-size:10.5px;color:var(--muted);text-align:center;">${sc("JNTO 24h 多語支援：")}<a href="tel:05038162787" style="color:var(--accent);font-weight:700;">050-3816-2787</a></div>
        <div class="hud-btn-row">
          <a class="btn" href="${esc(hospitalUrl)}" target="_blank" rel="noopener noreferrer" style="justify-content:center;">${sc("🏥 最近急診醫院")}</a>
          <a class="btn" href="${esc(kobanUrl)}" target="_blank" rel="noopener noreferrer" style="justify-content:center;">${sc("👮 最近交番")}</a>
        </div>
      </div>
      <div class="hud-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div class="hud-card-kicker">${sc("🌋 即時地震／海嘯監測")}</div>
          <button class="mini-btn" type="button" onclick="window.JpgoQuake.fetchLatestQuakes(true).then(() => window.JpgoLiveHud?.setTab?.('emergency'))">${sc("🔄 更新")}</button>
        </div>
        ${renderRecentQuakesHtml()}
      </div>
      <div class="hud-card">
        <div class="hud-card-kicker">${sc("🗣️ 緊急狀況指給日本人看（可發音）")}</div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${EMERGENCY_PHRASES.map(ph => `
            <div class="hud-alt-row" style="align-items:flex-start;">
              <div>
                <div style="font-size:11px;font-weight:800;color:var(--accent-2);">${esc(sc(ph.label))}</div>
                <div style="font-size:14px;font-weight:900;">${esc(ph.ja)}</div>
                <div style="font-size:11px;color:var(--muted);">${esc(sc(ph.zh))}</div>
              </div>
              <button class="mini-btn" type="button" onclick="window.JpgoLiveHud?.speakJa?.('${esc(ph.ja)}')">🔊</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  window.JpgoEmergency = {
    TECO_OFFICES,
    EMERGENCY_PHRASES,
    findNearestTeco,
    renderHudTab,
  };

  // ============================================================
  // 💴 #30 Tax-Free (¥5,500) & Live JPY/TWD/HKD/USD FX Mini-Tool
  // ============================================================
  const FX_CACHE_KEY = "jpgo_fx_cache_v1";
  const DEFAULT_RATES = { TWD: 0.215, HKD: 0.052, USD: 0.0067, KRW: 9.2, JPY: 1 };
  let fxRates = { ...DEFAULT_RATES };
  let fxUpdatedAt = "";

  async function loadRates() {
    try {
      const cached = JSON.parse(localStorage.getItem(FX_CACHE_KEY) || "null");
      if (cached && cached.rates && Date.now() - Number(cached.ts || 0) < 12 * 3600 * 1000) {
        fxRates = { ...DEFAULT_RATES, ...cached.rates, JPY: 1 };
        fxUpdatedAt = cached.date || "";
        return fxRates;
      }
    } catch {}
    try {
      const res = await fetch("https://open.er-api.com/v6/latest/JPY");
      if (res.ok) {
        const data = await res.json();
        if (data?.rates?.TWD) {
          fxRates = {
            JPY: 1,
            TWD: Number(data.rates.TWD),
            HKD: Number(data.rates.HKD || DEFAULT_RATES.HKD),
            USD: Number(data.rates.USD || DEFAULT_RATES.USD),
            KRW: Number(data.rates.KRW || DEFAULT_RATES.KRW),
          };
          fxUpdatedAt = String(data.time_last_update_utc || "").slice(0, 16);
          try {
            localStorage.setItem(FX_CACHE_KEY, JSON.stringify({ ts: Date.now(), rates: fxRates, date: fxUpdatedAt }));
          } catch {}
        }
      }
    } catch {}
    return fxRates;
  }

  function getRate(ccy = "TWD") {
    return Number(fxRates[ccy] || DEFAULT_RATES[ccy] || 1);
  }

  function convertFromJpy(jpy, ccy = "TWD") {
    const val = Number(jpy || 0) * getRate(ccy);
    return ccy === "USD" ? Math.round(val * 100) / 100 : Math.round(val);
  }

  function calcTaxFree(jpyAmount, taxRate = 0.10) {
    const amt = Math.max(0, Number(jpyAmount) || 0);
    const qualified = amt >= 5500;
    const gapTo5500 = qualified ? 0 : Math.max(0, 5500 - amt);
    const netJpy = qualified ? Math.round(amt / (1 + taxRate)) : amt;
    const taxSavedJpy = qualified ? Math.round(amt - netJpy) : 0;
    return { qualified, gapTo5500, taxSavedJpy, netJpy, taxRate };
  }

  function updateTaxFxOutput() {
    const jpy = Number(document.getElementById("fxJpyInput")?.value || 0);
    const rate = Number(document.getElementById("fxTaxRateSel")?.value || 0.10);
    const tf = calcTaxFree(jpy, rate);
    const out = document.getElementById("fxResultBox");
    if (!out) return;
    out.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12.5px;">
        <div class="hud-card" style="padding:8px;">🇹🇼 ${sc("台幣")} <strong>NT$ ${convertFromJpy(jpy, "TWD").toLocaleString()}</strong></div>
        <div class="hud-card" style="padding:8px;">🇭🇰 ${sc("港幣")} <strong>HK$ ${convertFromJpy(jpy, "HKD").toLocaleString()}</strong></div>
        <div class="hud-card" style="padding:8px;">🇺🇸 ${sc("美金")} <strong>US$ ${convertFromJpy(jpy, "USD").toLocaleString()}</strong></div>
        <div class="hud-card" style="padding:8px;">🇰🇷 ${sc("韓元")} <strong>₩ ${convertFromJpy(jpy, "KRW").toLocaleString()}</strong></div>
      </div>
      <div class="roi-meter-box ${tf.qualified ? "is-worth" : "is-skip"}" style="margin-top:8px;">
        <div class="roi-meter-verdict">
          ${tf.qualified
            ? `${sc("✅ 已達免稅門檻 ¥5,500！約省消費稅")} <strong>¥${tf.taxSavedJpy.toLocaleString()}</strong>（NT$ ${convertFromJpy(tf.taxSavedJpy, "TWD")}），${sc("實付約")} ¥${tf.netJpy.toLocaleString()}`
            : `${sc("⚠️ 未滿 ¥5,500（還差")} <strong>¥${tf.gapTo5500.toLocaleString()}</strong> ${sc("才能免稅，約")} NT$ ${convertFromJpy(tf.gapTo5500, "TWD")}）`}
        </div>
      </div>
    `;
  }

  let taxFxTab = "fx";

  function setTaxFxTab(tab) {
    taxFxTab = tab === "bag" ? "bag" : "fx";
    openTaxFxModal(taxFxTab);
  }

  function openTaxFxModal(initialTab) {
    if (initialTab === "bag" || initialTab === "fx") taxFxTab = initialTab;
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = app.openFeatureModal?.("tax-fx");
    if (!modal) return;
    const fxTabLbl = app.t?.("taxFxTabFx") && app.t("taxFxTabFx") !== "taxFxTabFx" ? app.t("taxFxTabFx") : "💴 退稅匯率";
    const bagTabLbl = app.t?.("taxFxTabBag") && app.t("taxFxTabBag") !== "taxFxTabBag" ? app.t("taxFxTabBag") : "🛍️ 採購湊單＆秤重";

    const tabsHtml = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
        <button class="btn ${taxFxTab === "fx" ? "btn-primary" : ""}" type="button" onclick="window.JpgoTaxFx.setTab('fx')">${esc(fxTabLbl)}</button>
        <button class="btn ${taxFxTab === "bag" ? "btn-primary" : ""}" type="button" onclick="window.JpgoTaxFx.setTab('bag')">${esc(bagTabLbl)}</button>
      </div>
    `;

    const contentHtml = taxFxTab === "bag"
      ? (window.JpgoShopBag?.renderTabHtml?.() || `<div style="font-size:12px;color:var(--muted);">Loading...</div>`)
      : `
        <div class="planner-grid">
          <div class="planner-field">
            <label for="fxJpyInput">${sc("日圓金額（含稅 JPY）")}</label>
            <input id="fxJpyInput" type="number" min="0" step="100" value="5500" style="width:100%;padding:8px 10px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:15px;font-weight:800;" oninput="window.JpgoTaxFx.updateTaxFxOutput()" />
          </div>
          <div class="planner-field">
            <label for="fxTaxRateSel">${sc("商品稅率")}</label>
            <select id="fxTaxRateSel" onchange="window.JpgoTaxFx.updateTaxFxOutput()">
              <option value="0.10" selected>${sc("一般商品／藥妝 (10%)")}</option>
              <option value="0.08">${sc("食品／飲料外帶 (8%)")}</option>
            </select>
          </div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${[1000, 3000, 5500, 11000, 30000].map(v => `<button class="mini-btn" type="button" onclick="document.getElementById('fxJpyInput').value=${v}; window.JpgoTaxFx.updateTaxFxOutput();">¥${v.toLocaleString()}</button>`).join("")}
        </div>
        <div id="fxResultBox"></div>
        <div style="font-size:11px;color:var(--muted);line-height:1.45;">
          ${sc("匯率基準：")}1 JPY ≈ ${getRate("TWD").toFixed(4)} TWD ${fxUpdatedAt ? `（${esc(fxUpdatedAt)}）` : sc("（內建備援參考值）")}。<br/>
          ${sc("💡 結帳請主動出示護照正本（不接受照片）；消耗品免稅密封袋出境前請勿拆封。")}
        </div>
      `;

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>💴 ${esc(app.t?.("taxFxModalTitle") || "日本退稅門檻 & 即時匯率小幫手")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        ${tabsHtml}
        ${contentHtml}
      </div>
    `;
    if (taxFxTab === "fx") {
      updateTaxFxOutput();
      loadRates().then(() => {
        if (taxFxTab === "fx") updateTaxFxOutput();
      });
    }
  }

  window.JpgoTaxFx = {
    loadRates,
    getRate,
    convertFromJpy,
    calcTaxFree,
    updateTaxFxOutput,
    setTab: setTaxFxTab,
    openModal: openTaxFxModal,
  };
})();
