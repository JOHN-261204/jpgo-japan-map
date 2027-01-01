// JPGO v68 Feature Module: Last-Train Guardian (Pass/Transit Only), Free-Time Gap Filler & Weather Cross-Day Auto Re-Scheduler
(() => {
  "use strict";

  const INDOOR_CAT_FALLBACK = new Set([
    "咖啡・甜點・烘焙",
    "購物・古著・選物・商圈",
    "拉麵・麵類",
    "壽司・海鮮・和食・餐酒",
    "燒肉・肉料理・炸物",
    "溫泉・住宿飯店",
  ]);
  const FOOD_CAT_FALLBACK = new Set([
    "拉麵・麵類",
    "壽司・海鮮・和食・餐酒",
    "燒肉・肉料理・炸物",
    "咖啡・甜點・烘焙",
  ]);
  const CAFE_CAT = "咖啡・甜點・烘焙";

  const METRO_CORE_PREFS = new Set(["東京都", "神奈川縣"]);
  const SUBWAY_MAJOR_PREFS = new Set([
    "大阪府", "京都府", "兵庫縣", "愛知縣", "福岡縣", "北海道", "宮城縣", "沖繩縣",
  ]);

  function getApp() {
    return window.JPGO_APP || {};
  }

  function esc(s) {
    const app = getApp();
    return app.escapeHtml
      ? app.escapeHtml(s)
      : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function tr(key, fallback, vars) {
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

  function distKm(aLat, aLng, bLat, bLng) {
    const app = getApp();
    if (typeof app.haversineKm === "function") return app.haversineKm(aLat, aLng, bLat, bLng);
    const toR = Math.PI / 180;
    const dLat = (bLat - aLat) * toR;
    const dLng = (bLng - aLng) * toR;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toR) * Math.cos(bLat * toR) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function fmtHHMM(min) {
    const m = Math.max(0, Math.min(1439, Math.round(Number(min) || 0)));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  function getActiveMode(plan) {
    return (plan?.travelMode || getApp().state?.planTravelMode || "pass") === "drive" ? "drive" : "pass";
  }

  function getIndoorSet() {
    return getApp().INDOOR_CATS || INDOOR_CAT_FALLBACK;
  }

  function getFoodSet() {
    return getApp().FOOD_CATS || FOOD_CAT_FALLBACK;
  }

  function cloneSnapshot(plan) {
    const app = getApp();
    return {
      days: Array.isArray(plan?.days) ? plan.days.map(d => (Array.isArray(d) ? d.slice() : [])) : [],
      customTimes: JSON.parse(JSON.stringify(app.state?.planCustomTimes || {})),
      nightStays: plan?.nightStays ? JSON.parse(JSON.stringify(plan.nightStays)) : null,
      stay: plan?.stay ? JSON.parse(JSON.stringify(plan.stay)) : null,
    };
  }

  function restoreSnapshot(snap) {
    const app = getApp();
    if (!snap || !app.state?.plan) return false;
    app.state.plan.days = snap.days.map(d => d.slice());
    app.state.planCustomTimes = JSON.parse(JSON.stringify(snap.customTimes || {}));
    if (snap.nightStays !== null && snap.nightStays !== undefined) {
      app.state.plan.nightStays = JSON.parse(JSON.stringify(snap.nightStays));
    }
    if (snap.stay !== null && snap.stay !== undefined) {
      app.state.plan.stay = JSON.parse(JSON.stringify(snap.stay));
    }
    return true;
  }

  function commitEdit(toastMsg) {
    const app = getApp();
    if (typeof window.planCommitEdit === "function") {
      window.planCommitEdit(toastMsg);
    } else {
      try { app.recomputePlanContinuity?.(app.state?.plan); } catch {}
      app.savePlanDraft?.();
      app.renderPlanUI?.();
      app.renderPlanMapAndRoutes?.(false);
      if (toastMsg) app.showToast?.(toastMsg);
    }
  }

  function commitExactUndo(toastMsg) {
    const app = getApp();
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    if (toastMsg) app.showToast?.(toastMsg);
  }

  function getCentroid(stops) {
    const valid = (stops || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (!valid.length) return null;
    return {
      lat: valid.reduce((s, p) => s + p.lat, 0) / valid.length,
      lng: valid.reduce((s, p) => s + p.lng, 0) / valid.length,
    };
  }

  function getDayIso(dayIdx, sched) {
    if (sched?.dateInfo?.iso) return sched.dateInfo.iso;
    const app = getApp();
    return app.addDaysToIsoDate?.(app.state?.planStartDate, dayIdx)?.iso || "";
  }

  // ============================================================
  // 🌙 1. Last-Train Guardian (window.JpgoLastTrain — Pass/Transit Only)
  // ============================================================
  let lastTrainUndo = null;

  function resolveCutoffMin(pref, hasSubwaySnap, returnKm, endAnchor) {
    if (endAnchor?.kind === "airport") return 22 * 60 + 30;
    if (hasSubwaySnap && METRO_CORE_PREFS.has(pref)) {
      if (returnKm <= 10) return 23 * 60 + 45;
      if (returnKm <= 25) return 23 * 60 + 25;
      return 22 * 60 + 45;
    }
    if (hasSubwaySnap && SUBWAY_MAJOR_PREFS.has(pref)) {
      if (returnKm <= 10) return 23 * 60 + 30;
      if (returnKm <= 25) return 23 * 60 + 5;
      return 22 * 60 + 30;
    }
    if (returnKm <= 12) return 22 * 60 + 15;
    if (returnKm <= 35) return 21 * 60 + 30;
    return 20 * 60 + 45;
  }

  function stationDisplayName(st, lang) {
    if (!st) return "";
    if (lang === "en") return st.en || st.zh || st.ja || "";
    if (lang === "ja") return st.ja || st.zh || st.en || "";
    return st.zh || st.ja || st.en || "";
  }

  function lineDisplayName(line, lang) {
    if (!line) return "";
    if (lang === "en") return line.en || line.zh || line.ja || "";
    if (lang === "ja") return line.ja || line.zh || line.en || "";
    if (lang === "ko") return line.ko || line.en || line.ja || line.zh || "";
    if (lang === "zh-CN") return window.JPGO_I18N_EXTRA?.toZhCn?.(line.zh) || line.zh;
    return line.zh || line.ja || line.en || "";
  }

  function analyzeDay(plan, dayIdx, opts = {}) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days?.[dayIdx])) {
      return { enabled: false, reason: "no_plan", dayIdx, level: "none" };
    }
    if (getActiveMode(plan) === "drive") {
      return { enabled: false, reason: "drive_mode", dayIdx, level: "none" };
    }
    const dayIds = plan.days[dayIdx] || [];
    const stops = dayIds.map(id => app.placeById?.get?.(id)).filter(Boolean);
    if (!stops.length) {
      return { enabled: false, reason: "empty_day", dayIdx, level: "none" };
    }

    const sched = typeof app.scheduleDayEvents === "function"
      ? app.scheduleDayEvents(plan, dayIdx)
      : { stopEvents: [], endAnchor: null, dateInfo: { iso: "" } };
    const stopEvents = sched.stopEvents || [];
    const lastStopIdx = stops.length - 1;
    const lastStop = stops[lastStopIdx];
    const lastEv = stopEvents[lastStopIdx] || { startMin: 18 * 60, endMin: 19 * 60 };
    const iso = getDayIso(dayIdx, sched);
    const hasStayAnchor = Boolean(sched.endAnchor);
    const returnTarget = sched.endAnchor || stops[0];
    const refPt = (opts.userCoord && Number.isFinite(Number(opts.userCoord.lat)) && Number.isFinite(Number(opts.userCoord.lng)))
      ? { lat: Number(opts.userCoord.lat), lng: Number(opts.userCoord.lng), pref: lastStop.pref, title: tr("lastTrainCurrentPos", "目前位置") }
      : lastStop;
    const returnKm = Math.round(distKm(refPt.lat, refPt.lng, returnTarget.lat, returnTarget.lng) * 10) / 10;
    const lang = app.getCurrentLang?.() || "zh";

    let snap = null;
    let targetSnap = null;
    try {
      snap = window.JpgoSubway?.snapPlace?.(refPt) || null;
      targetSnap = window.JpgoSubway?.snapPlace?.(returnTarget) || null;
    } catch {}

    const hasSubwaySnap = Boolean(snap?.best);
    const stationInfo = hasSubwaySnap
      ? {
          name: stationDisplayName(snap.best.station, lang),
          jaName: snap.best.station.ja || "",
          lineName: lineDisplayName(snap.best.line, lang),
          lineColor: snap.best.line.color || "#0284c7",
          distKm: Math.round(snap.best.distKm * 100) / 100,
          walkMin: Math.max(1, Math.round((snap.best.distKm * 1000) / 80)),
        }
      : null;

    let returnMin = Math.max(10, Math.round(returnKm / 0.42 + 8));
    let transfers = 0;
    if (hasSubwaySnap && targetSnap?.best && window.JpgoSubway?.findSubwayPath) {
      try {
        const path = window.JpgoSubway.findSubwayPath(refPt, returnTarget, lang);
        if (path && Number.isFinite(path.estMin)) {
          returnMin = Math.max(8, Math.round(path.estMin));
          transfers = Number(path.transfers || 0);
        }
      } catch {}
    }

    const cutoffMin = resolveCutoffMin(refPt.pref || lastStop.pref, hasSubwaySnap, returnKm, sched.endAnchor);
    const leaveByMin = Math.max(19 * 60, cutoffMin - returnMin - 10 - transfers * 5);
    const marginMin = Math.round(leaveByMin - lastEv.endMin);

    let level = "ok";
    if (marginMin < 15) level = "danger";
    else if (marginMin <= 50 || (lastEv.endMin >= 21 * 60 + 30 && returnKm > 15)) level = "warn";

    const jstNow = window.JpgoTodayMode?.getJapanNowIso?.() || { iso: "", nowMin: 12 * 60 };
    const nowJstMin = opts.nowJstMin !== undefined && Number.isFinite(Number(opts.nowJstMin))
      ? Number(opts.nowJstMin)
      : jstNow.nowMin;
    const isToday = Boolean(opts.forceLiveCheck || (iso && jstNow.iso && iso === jstNow.iso));
    let liveMarginMin = null;
    let liveUrgency = "none";
    if (isToday && nowJstMin >= 19 * 60) {
      liveMarginMin = Math.round(leaveByMin - nowJstMin);
      if (liveMarginMin <= 90) {
        liveUrgency = liveMarginMin <= 25 ? "danger" : "warn";
      }
    }

    const checkDepartMin = Math.max(0, Math.min(1439, Math.min(leaveByMin, lastEv.endMin)));
    const yahooUrl = window.JpgoTransitIntel?.buildYahooTransitUrl?.(refPt, returnTarget, iso, checkDepartMin) || "";
    const gmapsUrl = window.JpgoTransitIntel?.buildGmapsTransitUrl?.(refPt, returnTarget, iso, checkDepartMin) || "";
    const targetName = sched.endAnchor
      ? (sched.endAnchor.name || (sched.endAnchor.kind === "airport" ? (app.displayAirportName?.(sched.endAnchor.code) || sched.endAnchor.code) : tr("lastTrainStayAnchor", "住宿飯店")))
      : (app.displayPlaceTitle?.(returnTarget) || returnTarget.title || tr("lastTrainFirstStop", "首站集合點"));

    return {
      enabled: true,
      dayIdx,
      iso,
      level,
      stopCount: stops.length,
      lastStopId: lastStop.id,
      lastStopTitle: app.displayPlaceTitle?.(lastStop) || lastStop.title,
      lastEndMin: lastEv.endMin,
      lastEndStr: fmtHHMM(lastEv.endMin),
      hasStayAnchor,
      targetName,
      returnKm,
      returnMin,
      transfers,
      cutoffMin,
      cutoffStr: fmtHHMM(cutoffMin),
      leaveByMin,
      leaveByStr: fmtHHMM(leaveByMin),
      marginMin,
      station: stationInfo,
      isToday,
      nowJstMin,
      liveMarginMin,
      liveUrgency,
      yahooUrl,
      gmapsUrl,
    };
  }

  function analyzePlan(plan, opts = {}) {
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) {
      return { enabled: false, reason: "no_plan", level: "none", days: [], riskyDays: [] };
    }
    if (getActiveMode(plan) === "drive") {
      return { enabled: false, reason: "drive_mode", level: "none", days: [], riskyDays: [] };
    }
    const days = plan.days.map((_, idx) => analyzeDay(plan, idx, opts)).filter(r => r.enabled);
    const riskyDays = days.filter(r => r.level === "danger" || r.level === "warn" || r.liveUrgency !== "none");
    let level = "ok";
    if (days.some(r => r.level === "danger" || r.liveUrgency === "danger")) level = "danger";
    else if (riskyDays.length > 0) level = "warn";
    return { enabled: true, reason: "ok", level, days, riskyDays };
  }

  function ltCanUndo() {
    return Boolean(lastTrainUndo);
  }

  function shiftDayEarlier(dayIdx, deltaMin = -30) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days?.[dayIdx]) || !plan.days[dayIdx].length) return false;
    const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, dayIdx) : { stopEvents: [] };
    const stops = plan.days[dayIdx].map(id => app.placeById?.get?.(id)).filter(Boolean);
    const evs = sched.stopEvents || [];
    if (!stops.length || !evs.length) return false;

    lastTrainUndo = cloneSnapshot(plan);
    if (!app.state.planCustomTimes || typeof app.state.planCustomTimes !== "object") {
      app.state.planCustomTimes = {};
    }
    const minFloor = 7 * 60 + 30;
    const shiftAmt = Math.min(-10, Math.round(Number(deltaMin) || -30));
    const maxShiftPossible = Math.max(shiftAmt, minFloor - (evs[0]?.startMin ?? minFloor));
    const actualDelta = maxShiftPossible < 0 ? maxShiftPossible : shiftAmt;

    let prevEnd = minFloor - 5;
    stops.forEach((p, idx) => {
      const ev = evs[idx];
      if (!ev) return;
      const dur = Math.max(15, ev.endMin - ev.startMin);
      const ns = Math.max(minFloor, prevEnd + 5, ev.startMin + actualDelta);
      const ne = Math.min(1439, ns + dur);
      app.state.planCustomTimes[`${dayIdx}:${p.id}`] = { startMin: ns, endMin: ne };
      prevEnd = ne;
    });

    commitEdit(tr("lastTrainShiftedToast", "🌙 已將 Day {d} 整日提早 30 分鐘，拉開末班車緩衝！", { d: dayIdx + 1 }));
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "last-train") {
      ltOpenModal();
    }
    return true;
  }

  function trimLastStop(dayIdx) {
    const app = getApp();
    const plan = app.state?.plan;
    const dayIds = plan?.days?.[dayIdx];
    if (!dayIds || dayIds.length < 2) return false;

    lastTrainUndo = cloneSnapshot(plan);
    const movedId = dayIds.pop();
    if (app.state.planCustomTimes) delete app.state.planCustomTimes[`${dayIdx}:${movedId}`];
    if (plan.days.length > 1) {
      let targetIdx = -1;
      let minLen = Infinity;
      for (let i = 0; i < plan.days.length; i++) {
        if (i !== dayIdx && plan.days[i].length < minLen) {
          minLen = plan.days[i].length;
          targetIdx = i;
        }
      }
      if (targetIdx >= 0) {
        plan.days[targetIdx].push(movedId);
        commitEdit(tr("lastTrainMovedToast", "🌙 已將 Day {d} 末站移至 Day {t}，確保安心搭末班車！", { d: dayIdx + 1, t: targetIdx + 1 }));
      } else {
        commitEdit(tr("lastTrainTrimmedToast", "🌙 已移除 Day {d} 最後一站，確保安心搭末班車！", { d: dayIdx + 1 }));
      }
    } else {
      commitEdit(tr("lastTrainTrimmedToast", "🌙 已移除 Day {d} 最後一站，確保安心搭末班車！", { d: dayIdx + 1 }));
    }
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "last-train") {
      ltOpenModal();
    }
    return true;
  }

  function undoMitigation() {
    if (!lastTrainUndo) return false;
    restoreSnapshot(lastTrainUndo);
    lastTrainUndo = null;
    commitExactUndo(tr("lastTrainUndoneToast", "↩️ 已復原末班車調整前的行程！"));
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "last-train") {
      ltOpenModal();
    }
    return true;
  }

  function renderDayBannerHtml(dayIdx, sched, plan, activeMode) {
    if (activeMode === "drive" || getActiveMode(plan) === "drive") return "";
    const rep = analyzeDay(plan, dayIdx);
    if (!rep.enabled || (rep.level === "ok" && rep.liveUrgency === "none")) return "";
    const cls = (rep.level === "danger" || rep.liveUrgency === "danger") ? "is-danger" : "is-warn";
    const ico = cls === "is-danger" ? "🚨" : "🌙";
    const stationTxt = rep.station
      ? ` · ${esc(rep.station.name)} (${rep.station.walkMin}m)`
      : "";
    const liveTxt = rep.liveMarginMin !== null
      ? (rep.liveMarginMin <= 0
          ? ` · ${esc(tr("lastTrainLiveOverdue", "已逾建議離站！"))}`
          : ` · ${esc(tr("lastTrainLiveLeft", "距建議離站 {m} 分", { m: rep.liveMarginMin }))}`)
      : "";
    return `
      <div class="last-train-banner ${cls}" data-last-train-day="${dayIdx}">
        <div class="last-train-banner-main">
          <strong>${ico} ${esc(tr("lastTrainBannerTitle", "建議 {leave} 前離站回程", { leave: rep.leaveByStr }))}</strong>
          <span>${esc(tr("lastTrainBannerSub", "參考末班 ~{cutoff} · 末站結束 {end}", { cutoff: rep.cutoffStr, end: rep.lastEndStr }))}${stationTxt}${liveTxt}</span>
        </div>
        <div class="last-train-banner-acts">
          ${rep.yahooUrl ? `<a class="mini-btn" href="${esc(rep.yahooUrl)}" target="_blank" rel="noopener noreferrer">Yahoo ↗</a>` : ""}
          <button class="mini-btn" type="button" onclick="window.JpgoLastTrain.openModal(${dayIdx})">${esc(tr("lastTrainDetailBtn", "詳情"))}</button>
        </div>
      </div>
    `;
  }

  function renderLiveBannerHtml(plan, dayIdx) {
    if (getActiveMode(plan) === "drive") return "";
    const rep = analyzeDay(plan, dayIdx);
    if (!rep.enabled) return "";
    const isUrgent = rep.level === "danger" || rep.level === "warn" || rep.liveUrgency !== "none";
    const cls = (rep.level === "danger" || rep.liveUrgency === "danger") ? "is-danger" : (isUrgent ? "is-warn" : "is-ok");
    const msg = rep.liveMarginMin !== null
      ? (rep.liveMarginMin <= 0
          ? tr("lastTrainLiveOverdue", "已逾建議離站！")
          : tr("lastTrainLiveCountdown", "距建議離站 {m} 分（{leave}）", { m: rep.liveMarginMin, leave: rep.leaveByStr }))
      : tr("lastTrainOkShort", "建議 {leave} 前離站 · 參考末班 ~{cutoff}", { leave: rep.leaveByStr, cutoff: rep.cutoffStr });
    return `
      <div class="today-last-train-strip ${cls}" onclick="window.JpgoLastTrain.openModal(${dayIdx})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.JpgoLastTrain.openModal(${dayIdx});}" role="button" tabindex="0">
        <span>🌙 ${esc(msg)}</span>
        <span class="today-last-train-link">${esc(tr("lastTrainCheckBtn", "查末班 ↗"))}</span>
      </div>
    `;
  }

  function ltOpenModal(focusDayIdx = -1) {
    const app = getApp();
    const box = app.openFeatureModal?.("last-train");
    if (!box) return;
    const plan = app.state?.plan;
    if (!plan?.days?.length) {
      box.innerHTML = `
        <div class="jpgo-modal-head">
          <span id="jpgoFeatureModalTitle">${esc(tr("lastTrainModalTitle", "🌙 末班車守護"))}</span>
          <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
        <div class="jpgo-modal-body"><div class="health-empty-ok">${esc(tr("planNeedPlanErr", "請先產生行程"))}</div></div>
      `;
      return;
    }

    if (getActiveMode(plan) === "drive") {
      box.innerHTML = `
        <div class="jpgo-modal-head">
          <span id="jpgoFeatureModalTitle">${esc(tr("lastTrainModalTitle", "🌙 末班車守護"))}</span>
          <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
        <div class="jpgo-modal-body" style="gap:10px;">
          <div class="health-empty-ok">${esc(tr("lastTrainDriveIsolated", "🚗 目前為自駕模式，末班車守護專供大眾運輸／套票行程使用（避免誤提醒）。"))}</div>
          <button class="btn btn-primary" type="button" onclick="window.JpgoDriveKit?.openModal?.()">${esc(tr("btnOpenDriveKit", "🚗 自駕車機組"))}</button>
        </div>
      `;
      return;
    }

    const rep = analyzePlan(plan);
    const cardsHtml = rep.days.map(r => {
      const cls = r.level === "danger" ? "is-danger" : (r.level === "warn" ? "is-warn" : "is-ok");
      const statusLabel = r.level === "danger"
        ? tr("lastTrainStatusDanger", "🔴 緩衝極緊")
        : (r.level === "warn" ? tr("lastTrainStatusWarn", "🟡 留意時間") : tr("lastTrainStatusOk", "🟢 充裕"));
      const focused = Number(focusDayIdx) === r.dayIdx ? "is-focused" : "";
      const stHtml = r.station
        ? `<div class="lt-station-pill"><span class="lt-dot" style="background:${esc(r.station.lineColor)};"></span>${esc(r.station.lineName)} · ${esc(r.station.name)} (${esc(tr("lastTrainWalkMin", "步行約 {m} 分", { m: r.station.walkMin }))})</div>`
        : `<div class="lt-station-sub">${esc(tr("lastTrainNoSubway", "非主要地鐵圈，已採地方線保守估算"))}</div>`;

      return `
        <div class="lt-day-card ${cls} ${focused}">
          <div class="lt-day-head">
            <strong>Day ${r.dayIdx + 1} · ${esc(r.iso || "")}</strong>
            <span class="lt-status-badge">${esc(statusLabel)}</span>
          </div>
          <div class="lt-metrics-row">
            <div><span class="lt-lbl">${esc(tr("lastTrainLeaveLbl", "建議離站"))}</span><strong>${r.leaveByStr}</strong></div>
            <div><span class="lt-lbl">${esc(tr("lastTrainCutoffLbl", "參考末班"))}</span><strong>~${r.cutoffStr}</strong></div>
            <div><span class="lt-lbl">${esc(tr("lastTrainLastEndLbl", "末站結束"))}</span><strong>${r.lastEndStr}</strong></div>
            <div><span class="lt-lbl">${esc(tr("lastTrainReturnLbl", "回程估時"))}</span><strong>${r.returnMin}m</strong></div>
          </div>
          <div class="lt-detail-line">📍 ${esc(r.lastStopTitle)} → ${esc(r.targetName)}（${r.returnKm} km${r.transfers > 0 ? ` · ${esc(tr("lastTrainTransfers", "轉乘 {n} 次", { n: r.transfers }))}` : ""}）</div>
          ${stHtml}
          <div class="lt-actions-row">
            ${r.yahooUrl ? `<a class="mini-btn" href="${esc(r.yahooUrl)}" target="_blank" rel="noopener noreferrer">🚃 Yahoo!乗換 ↗</a>` : ""}
            ${r.gmapsUrl ? `<a class="mini-btn" href="${esc(r.gmapsUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("lastTrainGmapsBtn", "🗺️ GMap 末班 ↗"))}</a>` : ""}
            ${(r.level === "danger" || r.level === "warn") ? `<button class="mini-btn" type="button" onclick="window.JpgoLastTrain.shiftDayEarlier(${r.dayIdx}, -30)">${esc(tr("lastTrainEarlierBtn", "⏪ 提早 30 分"))}</button>` : ""}
            ${(r.level === "danger" || r.level === "warn") && r.stopCount >= 2 ? `<button class="mini-btn" type="button" onclick="window.JpgoLastTrain.trimLastStop(${r.dayIdx})">${esc(tr("lastTrainTrimBtn", "✂️ 移出末站"))}</button>` : ""}
          </div>
        </div>
      `;
    }).join("");

    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("lastTrainModalTitle", "🌙 末班車守護"))}</span>
        <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div class="wallet-privacy-bar">${esc(tr("lastTrainDisclaimer", "ℹ️ 以下為各城市典型參考末班車區間（非精準即時時刻表），實際末班請點擊 Yahoo!乗換案内／Google Maps 確認。"))}</div>
        ${ltCanUndo() ? `<button class="btn" type="button" style="align-self:flex-start;" onclick="window.JpgoLastTrain.undoMitigation()">${esc(tr("lastTrainUndoBtn", "↩️ 復原剛才調整"))}</button>` : ""}
        <div class="lt-list">${cardsHtml}</div>
      </div>
    `;
  }

  window.JpgoLastTrain = {
    analyzeDay,
    analyzePlan,
    renderDayBannerHtml,
    renderLiveBannerHtml,
    shiftDayEarlier,
    trimLastStop,
    undoMitigation,
    canUndo: ltCanUndo,
    openModal: ltOpenModal,
  };

  // ============================================================
  // ⏳ 2. Free-Time Gap Filler (window.JpgoGapFiller)
  // ============================================================
  const gapUndoStack = [];
  let gfModalState = { dayIdx: -1, catGroup: "all" };

  function detectDayGaps(plan, dayIdx, opts = {}) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days?.[dayIdx]) || !plan.days[dayIdx].length) return [];
    const minGapMin = Math.max(25, Number(opts.minGapMin) || 45);
    const sched = typeof app.scheduleDayEvents === "function"
      ? app.scheduleDayEvents(plan, dayIdx)
      : { stopEvents: [], metrics: { legs: [] }, startAnchor: null, dateInfo: { iso: "" } };
    const stops = plan.days[dayIdx].map(id => app.placeById?.get?.(id)).filter(Boolean);
    const stopEvents = sched.stopEvents || [];
    const isoDate = getDayIso(dayIdx, sched);
    const legs = sched.metrics?.legs || [];
    const hasStart = Boolean(sched.startAnchor);
    const gaps = [];

    for (let i = 0; i < stops.length - 1; i++) {
      const prevEv = stopEvents[i];
      const nextEv = stopEvents[i + 1];
      if (!prevEv || !nextEv) continue;
      const a = stops[i];
      const b = stops[i + 1];
      const legObj = legs[hasStart ? i + 1 : i];
      const legMin = legObj && Number.isFinite(legObj.min)
        ? Math.max(5, Math.round(legObj.min))
        : Math.max(6, Math.round(distKm(a.lat, a.lng, b.lat, b.lng) / 0.35 + 5));
      const idleMin = Math.round(nextEv.startMin - prevEv.endMin - legMin);
      if (idleMin >= minGapMin) {
        gaps.push({
          id: `between:${dayIdx}:${i}`,
          kind: "between",
          dayIdx,
          insertIdx: i + 1,
          startMin: Math.round(prevEv.endMin + Math.min(20, Math.round(legMin / 2))),
          endMin: Math.round(nextEv.startMin - Math.min(20, Math.round(legMin / 2))),
          idleMin,
          isoDate,
          anchorLat: (a.lat + b.lat) / 2,
          anchorLng: (a.lng + b.lng) / 2,
          prevStop: a,
          nextStop: b,
        });
      }
    }

    let flightAdj = null;
    try {
      flightAdj = window.JpgoFlightHp?.adjustScheduleForFlights?.(
        dayIdx, plan.days.length, sched.startAnchor, sched.endAnchor, app.state?.planArriveTime, app.state?.planDepartTime
      ) || null;
    } catch {}
    const dayEndCap = flightAdj?.dayEnd ? Math.min(20 * 60 + 30, flightAdj.dayEnd - 30) : (20 * 60 + 30);
    const lastIdx = stops.length - 1;
    const lastEv = stopEvents[lastIdx];
    const lastStop = stops[lastIdx];
    if (lastEv && lastStop && lastEv.endMin <= dayEndCap - 75) {
      const idleMin = Math.round(dayEndCap - lastEv.endMin);
      gaps.push({
        id: `early:${dayIdx}:${lastIdx}`,
        kind: "early_end",
        dayIdx,
        insertIdx: stops.length,
        startMin: Math.round(lastEv.endMin + 15),
        endMin: Math.round(Math.min(dayEndCap, lastEv.endMin + 105)),
        idleMin,
        isoDate,
        anchorLat: lastStop.lat,
        anchorLng: lastStop.lng,
        prevStop: lastStop,
        nextStop: null,
      });
    }

    return gaps;
  }

  function detectAllGaps(plan, opts = {}) {
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) {
      return { totalGaps: 0, byDay: [], gaps: [] };
    }
    const byDay = plan.days.map((_, idx) => detectDayGaps(plan, idx, opts));
    const gaps = byDay.flat();
    return { totalGaps: gaps.length, byDay, gaps };
  }

  function matchesCatGroup(place, catGroup) {
    if (!place) return false;
    if (!catGroup || catGroup === "all") return true;
    const foodSet = getFoodSet();
    if (catGroup === "cafe") return place.cat === CAFE_CAT;
    if (catGroup === "food") return foodSet.has(place.cat);
    if (catGroup === "sight") return !foodSet.has(place.cat);
    return true;
  }

  function recommendForGap(gap, opts = {}) {
    const app = getApp();
    if (!gap || !Array.isArray(app.PLACES)) return [];
    const catGroup = opts.catGroup || "all";
    const limit = Math.max(1, Math.min(8, Number(opts.limit) || 5));
    const plan = opts.plan || app.state?.plan;
    const usedIds = new Set((plan?.days || []).flat());
    const activeMode = getActiveMode(plan);
    const foodSet = getFoodSet();

    const rings = [1.8, 4.0, 8.0];
    let bestPool = [];

    for (const radius of rings) {
      const scored = [];
      for (const p of app.PLACES) {
        if (!p || usedIds.has(p.id) || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
        if (!matchesCatGroup(p, catGroup)) continue;
        const km = distKm(gap.anchorLat, gap.anchorLng, p.lat, p.lng);
        if (km > radius) continue;

        let openStatus = "unlisted";
        let openText = "";
        if (p.oh && gap.isoDate && window.JpgoHours?.checkStopScheduleConflict) {
          const chk = window.JpgoHours.checkStopScheduleConflict(p.oh, gap.isoDate, gap.startMin, gap.endMin);
          if (chk?.conflict) continue;
          openStatus = "verified_open";
          openText = chk?.openText || "";
        }

        let score = -km * 3.2;
        if (openStatus === "verified_open") score += 4.0;
        if (p.note) score += 1.8;
        if (p.oh || p.hasOsm) score += 1.0;
        if (p.im) score += 0.8;
        if (p.ws) score += 0.5;

        const midMin = (gap.startMin + gap.endMin) / 2;
        if (midMin >= 14 * 60 && midMin < 17 * 60 && p.cat === CAFE_CAT) score += 2.2;
        else if (((midMin >= 11 * 60 && midMin < 14 * 60) || (midMin >= 17 * 60 && midMin < 20 * 60 + 30)) && foodSet.has(p.cat)) score += 2.0;
        else if (!foodSet.has(p.cat)) score += 1.2;

        if (activeMode === "pass") {
          try {
            if (window.JpgoSubway?.snapPlace?.(p)?.best?.distKm <= 0.8) score += 1.0;
          } catch {}
        }

        scored.push({
          place: p,
          km: Math.round(km * 100) / 100,
          walkMin: Math.max(1, Math.round((km * 1000) / 80)),
          openStatus,
          openText,
          score,
        });
      }
      bestPool = scored;
      if (scored.length >= limit) break;
    }

    bestPool.sort((a, b) => b.score - a.score || a.km - b.km);
    return bestPool.slice(0, limit);
  }

  function gfCanUndo() {
    return gapUndoStack.length > 0;
  }

  function insertIntoGap(dayIdx, insertIdx, placeId, gapMeta = null) {
    const app = getApp();
    const plan = app.state?.plan;
    const place = app.placeById?.get?.(Number(placeId));
    if (!plan || !Array.isArray(plan.days?.[dayIdx]) || !place) return false;
    if (plan.days[dayIdx].includes(place.id)) return false;

    gapUndoStack.push(cloneSnapshot(plan));
    if (gapUndoStack.length > 8) gapUndoStack.shift();

    const arr = plan.days[dayIdx];
    const safeIdx = Math.max(0, Math.min(arr.length, Number.isFinite(Number(insertIdx)) ? Number(insertIdx) : arr.length));
    arr.splice(safeIdx, 0, place.id);

    if (gapMeta && gapMeta.kind === "between" && Number.isFinite(gapMeta.startMin) && Number.isFinite(gapMeta.endMin)) {
      if (!app.state.planCustomTimes || typeof app.state.planCustomTimes !== "object") {
        app.state.planCustomTimes = {};
      }
      const dur = Math.min(Math.max(30, gapMeta.endMin - gapMeta.startMin), 60);
      const ns = Math.max(0, Math.min(1400, Math.round(gapMeta.startMin)));
      const ne = Math.min(1439, ns + dur);
      if (ne > ns + 10) app.state.planCustomTimes[`${dayIdx}:${place.id}`] = { startMin: ns, endMin: ne };
    }

    const name = app.displayPlaceTitle?.(place) || place.title;
    commitEdit(tr("gapFillerInsertedToast", "⏳ 已將「{name}」插入 Day {d} 空檔！（可復原）", { name, d: dayIdx + 1 }));
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "gap-filler") {
      gfRenderModal();
    }
    return true;
  }

  function undoLastInsert() {
    if (!gapUndoStack.length) return false;
    const snap = gapUndoStack.pop();
    restoreSnapshot(snap);
    commitExactUndo(tr("gapFillerUndoneToast", "↩️ 已復原剛才插入的空檔景點！"));
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "gap-filler") {
      gfRenderModal();
    }
    return true;
  }

  function renderDayGapPillHtml(plan, dayIdx) {
    const gaps = detectDayGaps(plan, dayIdx);
    if (!gaps.length) return "";
    const topGap = gaps[0];
    const lbl = gaps.length === 1
      ? (topGap.kind === "early_end"
          ? tr("gapPillEarlyEnd", "⏳ {t} 後提早結束（約 {m} 分空檔）· 填補推薦", { t: fmtHHMM(topGap.startMin - 15), m: topGap.idleMin })
          : tr("gapPillBetween", "⏳ {s}–{e} 有 {m} 分空檔 · 填補推薦", { s: fmtHHMM(topGap.startMin), e: fmtHHMM(topGap.endMin), m: topGap.idleMin }))
      : tr("gapPillMulti", "⏳ 偵測到 {n} 段空檔（最多 {m} 分）· 一鍵補點", { n: gaps.length, m: Math.max(...gaps.map(g => g.idleMin)) });
    return `
      <button class="gap-filler-day-pill" type="button" onclick="window.JpgoGapFiller.openModal(${dayIdx})">
        <span>${esc(lbl)}</span>
        <span class="gap-filler-cta">${esc(tr("gapPillCta", "挑選 ▸"))}</span>
      </button>
    `;
  }

  function gfRenderModal() {
    const app = getApp();
    const box = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!box) return;
    const plan = app.state?.plan;
    if (!plan?.days?.length) {
      box.innerHTML = `
        <div class="jpgo-modal-head">
          <span id="jpgoFeatureModalTitle">${esc(tr("gapFillerModalTitle", "⏳ 空檔填補器"))}</span>
          <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
        <div class="jpgo-modal-body"><div class="health-empty-ok">${esc(tr("planNeedPlanErr", "請先產生行程"))}</div></div>
      `;
      return;
    }

    const dayTabsHtml = `
      <div class="wallet-filter-pills">
        <button class="mini-btn ${gfModalState.dayIdx === -1 ? "on-starred" : ""}" type="button" onclick="window.JpgoGapFiller.setModalFilter(-1, '${gfModalState.catGroup}')">${esc(tr("gapFilterAllDays", "全部天數"))}</button>
        ${plan.days.map((_, idx) => `<button class="mini-btn ${gfModalState.dayIdx === idx ? "on-starred" : ""}" type="button" onclick="window.JpgoGapFiller.setModalFilter(${idx}, '${gfModalState.catGroup}')">D${idx + 1}</button>`).join("")}
      </div>
    `;

    const catPillsHtml = `
      <div class="wallet-filter-pills">
        ${[
          ["all", tr("gapCatAll", "✨ 全部")],
          ["cafe", tr("gapCatCafe", "☕ 咖啡甜點")],
          ["food", tr("gapCatFood", "🍜 美食")],
          ["sight", tr("gapCatSight", "⛩️ 景點")],
        ].map(([k, lbl]) => `<button class="mini-btn ${gfModalState.catGroup === k ? "on-starred" : ""}" type="button" onclick="window.JpgoGapFiller.setModalFilter(${gfModalState.dayIdx}, '${k}')">${esc(lbl)}</button>`).join("")}
      </div>
    `;

    const targetDays = gfModalState.dayIdx >= 0 && gfModalState.dayIdx < plan.days.length
      ? [gfModalState.dayIdx]
      : plan.days.map((_, i) => i);
    const gaps = targetDays.flatMap(d => detectDayGaps(plan, d));

    const icons = app.CAT_ICONS || {};
    const bodyHtml = !gaps.length
      ? `<div class="health-empty-ok">${esc(tr("gapFillerNone", "✅ 目前所選天數節奏非常充實，沒有明顯空檔！"))}</div>`
      : gaps.map(gap => {
          const recs = recommendForGap(gap, { catGroup: gfModalState.catGroup, limit: 4, plan });
          const headerTxt = gap.kind === "early_end"
            ? tr("gapSlotEarlyHead", "Day {d} · {t} 後提早結束（約 {m} 分）", { d: gap.dayIdx + 1, t: fmtHHMM(gap.startMin - 15), m: gap.idleMin })
            : tr("gapSlotBetweenHead", "Day {d} · {s}–{e} 站間空檔（{m} 分）", { d: gap.dayIdx + 1, s: fmtHHMM(gap.startMin), e: fmtHHMM(gap.endMin), m: gap.idleMin });
          const recsHtml = recs.length
            ? recs.map(r => {
                const p = r.place;
                const pName = app.displayPlaceTitle?.(p) || p.title;
                const pCat = app.displayCat?.(p.cat) || p.cat;
                const kmTxt = r.km < 1 ? `${Math.round(r.km * 1000)}m` : `${r.km.toFixed(1)}km`;
                const openBadge = r.openStatus === "verified_open"
                  ? `<span class="swap-hrs-ok">🟢 ${esc(tr("swapOpenOk", "此時段營業"))}</span>`
                  : `<span class="swap-hrs-unk">${esc(tr("swapHoursUnknown", "營業時間未登錄"))}</span>`;
                return `
                  <div class="swap-cand-row">
                    <div class="swap-cand-main">
                      <div class="swap-cand-name">${icons[p.cat] || "📍"} ${esc(pName)}</div>
                      <div class="swap-cand-sub">${esc(pCat)} · ${kmTxt} (${esc(tr("swapWalkMin", "步行約 {m} 分", { m: r.walkMin }))}) · ${openBadge}</div>
                    </div>
                    <button class="btn btn-primary" type="button" onclick="window.JpgoGapFiller.insertIntoGap(${gap.dayIdx}, ${gap.insertIdx}, ${p.id})">${esc(tr("gapInsertBtn", "＋ 插入"))}</button>
                  </div>
                `;
              }).join("")
            : `<div class="lt-station-sub">${esc(tr("gapNoRecInCat", "此空檔附近暫無符合條件且營業中的未排入地點，可切換「全部」分類試試。"))}</div>`;
          return `
            <div class="gap-slot-card">
              <div class="gap-slot-head">${esc(headerTxt)}</div>
              <div class="gap-slot-list">${recsHtml}</div>
            </div>
          `;
        }).join("");

    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("gapFillerModalTitle", "⏳ 空檔填補器"))}</span>
        <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div class="wallet-privacy-bar">${esc(tr("gapFillerHint", "💡 僅推薦尚未排入、靠近動線且通過營業時間防雷檢查的精選地點（依距離與資料完整度排序）。"))}</div>
        ${dayTabsHtml}
        ${catPillsHtml}
        ${gfCanUndo() ? `<button class="btn" type="button" style="align-self:flex-start;" onclick="window.JpgoGapFiller.undoLastInsert()">${esc(tr("gapFillerUndoBtn", "↩️ 復原剛才插入"))}</button>` : ""}
        <div class="gap-slot-wrap">${bodyHtml}</div>
      </div>
    `;
  }

  function setModalFilter(dayIdx, catGroup) {
    gfModalState.dayIdx = Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : -1;
    gfModalState.catGroup = ["all", "cafe", "food", "sight"].includes(catGroup) ? catGroup : "all";
    gfRenderModal();
  }

  function gfOpenModal(dayIdx = -1, catGroup = "all") {
    const app = getApp();
    if (!app.openFeatureModal?.("gap-filler")) return;
    gfModalState = {
      dayIdx: Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : -1,
      catGroup: ["all", "cafe", "food", "sight"].includes(catGroup) ? catGroup : "all",
    };
    gfRenderModal();
  }

  window.JpgoGapFiller = {
    detectDayGaps,
    detectAllGaps,
    recommendForGap,
    insertIntoGap,
    undoLastInsert,
    canUndo: gfCanUndo,
    renderDayGapPillHtml,
    openModal: gfOpenModal,
    setModalFilter,
  };

  // ============================================================
  // ☀️ 3. Weather-Driven Cross-Day Auto Re-Scheduler (window.JpgoWeatherReschedule)
  // ============================================================
  const rescheduleUndoStack = [];
  let lastPreviewObj = null;

  function wxCanUndo() {
    return rescheduleUndoStack.length > 0;
  }

  function isClosedOnDay(place, isoDate) {
    if (!place?.oh || !isoDate || !window.JpgoHours?.checkStopScheduleConflict) return false;
    const chk = window.JpgoHours.checkStopScheduleConflict(place.oh, isoDate, 720, 780);
    return Boolean(chk?.conflict && chk.reason === "closed_day");
  }

  function countRainyOutdoor(daysArr, dayWeather) {
    const app = getApp();
    const indoorSet = getIndoorSet();
    let cnt = 0;
    for (let d = 0; d < daysArr.length; d++) {
      if (!dayWeather[d]?.isRainy) continue;
      for (const id of (daysArr[d] || [])) {
        const p = app.placeById?.get?.(id);
        if (p && !indoorSet.has(p.cat)) cnt++;
      }
    }
    return cnt;
  }

  function planCrossDayReschedule(plan, opts = {}) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days) || plan.days.length < 2) {
      return { ok: false, reason: "single_day", swaps: [], dayWeather: [], beforeRainyOutdoor: 0, afterRainyOutdoor: 0, savedOutdoorCount: 0 };
    }
    const nDays = plan.days.length;
    const indoorSet = getIndoorSet();
    const startDate = opts.startDate || app.state?.planStartDate || "";
    const dayWeather = [];
    const dayIsos = [];

    for (let d = 0; d < nDays; d++) {
      const iso = app.addDaysToIsoDate?.(startDate, d)?.iso || "";
      dayIsos.push(iso);
      const wx = opts.forecastByDay?.[d]
        || opts.forecastByDay?.[iso]
        || window.JpgoWeather?.getDayWeather?.(d, iso)
        || null;
      dayWeather.push(wx);
    }

    const hasAnyForecast = dayWeather.some(Boolean);
    if (!hasAnyForecast) {
      return { ok: false, reason: "no_forecast", swaps: [], dayWeather, dayIsos, beforeRainyOutdoor: 0, afterRainyOutdoor: 0, savedOutdoorCount: 0 };
    }

    const rainyDays = [];
    const dryDays = [];
    for (let d = 0; d < nDays; d++) {
      if (!dayWeather[d]) continue;
      if (dayWeather[d].isRainy) rainyDays.push(d);
      else dryDays.push(d);
    }

    const beforeRainyOutdoor = countRainyOutdoor(plan.days, dayWeather);
    if (!rainyDays.length) {
      return { ok: true, reason: "no_rain", swaps: [], dayWeather, dayIsos, beforeRainyOutdoor, afterRainyOutdoor: beforeRainyOutdoor, savedOutdoorCount: 0 };
    }
    if (!dryDays.length) {
      return { ok: true, reason: "all_rainy", swaps: [], dayWeather, dayIsos, beforeRainyOutdoor, afterRainyOutdoor: beforeRainyOutdoor, savedOutdoorCount: 0 };
    }

    // Dry-run clone — NEVER mutate the live plan object
    const previewDays = plan.days.map(d => d.slice());
    const usedOutdoor = new Set();
    const usedIndoor = new Set();
    const swaps = [];

    const sortedDryDays = dryDays.slice().sort((a, b) => Number(dayWeather[a]?.pop ?? 10) - Number(dayWeather[b]?.pop ?? 10));

    for (const rDay of rainyDays) {
      const rIds = previewDays[rDay];
      for (let ri = 0; ri < rIds.length; ri++) {
        const oId = rIds[ri];
        if (usedOutdoor.has(oId)) continue;
        const oPlace = app.placeById?.get?.(oId);
        if (!oPlace || indoorSet.has(oPlace.cat)) continue;

        let bestCand = null;
        let bestScore = Infinity;
        for (const dDay of sortedDryDays) {
          if (isClosedOnDay(oPlace, dayIsos[dDay])) continue;
          const dIds = previewDays[dDay];
          for (let di = 0; di < dIds.length; di++) {
            const iId = dIds[di];
            if (usedIndoor.has(iId)) continue;
            const iPlace = app.placeById?.get?.(iId);
            if (!iPlace || !indoorSet.has(iPlace.cat)) continue;
            if (isClosedOnDay(iPlace, dayIsos[rDay])) continue;

            const km = distKm(oPlace.lat, oPlace.lng, iPlace.lat, iPlace.lng);
            const samePref = Boolean(oPlace.pref && iPlace.pref && oPlace.pref === iPlace.pref);
            if (!samePref && km > 35) continue;

            const score = km + Number(dayWeather[dDay]?.pop ?? 10) * 0.15 + (samePref ? 0 : 8);
            if (score < bestScore) {
              bestScore = score;
              bestCand = { dDay, di, iPlace, km };
            }
          }
        }

        if (bestCand) {
          usedOutdoor.add(oId);
          usedIndoor.add(bestCand.iPlace.id);
          const { dDay, di, iPlace, km } = bestCand;
          previewDays[rDay][ri] = iPlace.id;
          previewDays[dDay][di] = oPlace.id;
          swaps.push({
            kind: "stop_swap",
            rainDayIdx: rDay,
            dryDayIdx: dDay,
            rainIso: dayIsos[rDay],
            dryIso: dayIsos[dDay],
            rainWeather: dayWeather[rDay],
            dryWeather: dayWeather[dDay],
            outdoorStop: oPlace,
            indoorStop: iPlace,
            distKm: Math.round(km * 10) / 10,
          });
        }
      }
    }

    // Fallback: whole-day swap when stop-level pairs yielded 0 and two nearby non-flight days differ sharply
    if (!swaps.length) {
      const hasFlights = Boolean(app.state?.planArriveTime || app.state?.planDepartTime);
      for (const rDay of rainyDays) {
        if (hasFlights && (rDay === 0 || rDay === nDays - 1)) continue;
        const rStops = previewDays[rDay].map(id => app.placeById?.get?.(id)).filter(Boolean);
        const rOutCnt = rStops.filter(p => !indoorSet.has(p.cat)).length;
        const rCenter = getCentroid(rStops);
        if (!rCenter || rOutCnt === 0) continue;

        for (const dDay of sortedDryDays) {
          if (hasFlights && (dDay === 0 || dDay === nDays - 1)) continue;
          const dStops = previewDays[dDay].map(id => app.placeById?.get?.(id)).filter(Boolean);
          const dOutCnt = dStops.filter(p => !indoorSet.has(p.cat)).length;
          const dCenter = getCentroid(dStops);
          if (!dCenter || rOutCnt <= dOutCnt) continue;
          if (distKm(rCenter.lat, rCenter.lng, dCenter.lat, dCenter.lng) > 25) continue;

          const tmp = previewDays[rDay];
          previewDays[rDay] = previewDays[dDay];
          previewDays[dDay] = tmp;
          swaps.push({
            kind: "day_swap",
            rainDayIdx: rDay,
            dryDayIdx: dDay,
            rainIso: dayIsos[rDay],
            dryIso: dayIsos[dDay],
            rainWeather: dayWeather[rDay],
            dryWeather: dayWeather[dDay],
            rainOutdoorBefore: rOutCnt,
            dryOutdoorBefore: dOutCnt,
          });
          break;
        }
        if (swaps.length) break;
      }
    }

    const touchedDays = new Set();
    swaps.forEach(s => { touchedDays.add(s.rainDayIdx); touchedDays.add(s.dryDayIdx); });
    if (typeof app.optimizeDayOrder === "function" && swaps.some(s => s.kind === "stop_swap")) {
      const activeMode = getActiveMode(plan);
      touchedDays.forEach(d => {
        const stops = previewDays[d].map(id => app.placeById?.get?.(id)).filter(Boolean);
        if (stops.length < 3) return;
        const anchors = app.getDayStartEndAnchors?.(plan, d) || {};
        const subwayAware = Boolean(window.JpgoSubway?.isSubwayContext?.(stops, { travelMode: activeMode, passIds: plan.resolvedPassIds || plan.passIds || [] }));
        const opt = app.optimizeDayOrder(stops, anchors.startAnchor, anchors.endAnchor, { subwayAware });
        if (Array.isArray(opt) && opt.length === stops.length) previewDays[d] = opt.map(p => p.id);
      });
    }

    const afterRainyOutdoor = countRainyOutdoor(previewDays, dayWeather);
    const savedOutdoorCount = Math.max(0, beforeRainyOutdoor - afterRainyOutdoor);
    return {
      ok: true,
      reason: swaps.length ? "ready" : "no_safe_pair",
      swaps,
      previewDays,
      dayWeather,
      dayIsos,
      beforeRainyOutdoor,
      afterRainyOutdoor,
      savedOutdoorCount,
    };
  }

  function applyReschedule(previewArg) {
    const app = getApp();
    const plan = app.state?.plan;
    const preview = previewArg || lastPreviewObj || planCrossDayReschedule(plan);
    if (!plan || !preview?.ok || !Array.isArray(preview.swaps) || !preview.swaps.length || !Array.isArray(preview.previewDays)) {
      return { applied: false, swapCount: 0 };
    }

    rescheduleUndoStack.push(cloneSnapshot(plan));
    if (rescheduleUndoStack.length > 5) rescheduleUndoStack.shift();

    plan.days = preview.previewDays.map(d => d.slice());
    if (app.state.planCustomTimes && typeof app.state.planCustomTimes === "object") {
      preview.swaps.forEach(s => {
        if (s.kind === "stop_swap") {
          delete app.state.planCustomTimes[`${s.rainDayIdx}:${s.outdoorStop.id}`];
          delete app.state.planCustomTimes[`${s.dryDayIdx}:${s.indoorStop.id}`];
        } else if (s.kind === "day_swap") {
          for (const k of Object.keys(app.state.planCustomTimes)) {
            if (k.startsWith(`${s.rainDayIdx}:`) || k.startsWith(`${s.dryDayIdx}:`)) {
              delete app.state.planCustomTimes[k];
            }
          }
        }
      });
    }

    lastPreviewObj = null;
    commitEdit(tr("wxReschedAppliedToast", "☀️ 已完成天氣跨天對調（減少 {n} 個雨天戶外站）！可一鍵復原", { n: preview.savedOutdoorCount }));
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "weather-reschedule") {
      wxRenderModal();
    }
    return { applied: true, swapCount: preview.swaps.length };
  }

  function undoReschedule() {
    if (!rescheduleUndoStack.length) return false;
    const snap = rescheduleUndoStack.pop();
    restoreSnapshot(snap);
    commitExactUndo(tr("wxReschedUndoneToast", "↩️ 已復原天氣跨天重排前的行程！"));
    if (typeof document !== "undefined" && document.getElementById("jpgoFeatureModal")?.dataset?.kind === "weather-reschedule") {
      wxRenderModal();
    }
    return true;
  }

  async function refreshForecastAndRender() {
    const app = getApp();
    const plan = app.state?.plan;
    if (plan && window.JpgoWeather?.fetchPlanWeather) {
      await window.JpgoWeather.fetchPlanWeather(plan, app.state?.planStartDate || "");
    }
    wxRenderModal();
  }

  function wxRenderModal() {
    const app = getApp();
    const box = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!box) return;
    const plan = app.state?.plan;
    if (!plan?.days?.length) {
      box.innerHTML = `
        <div class="jpgo-modal-head">
          <span id="jpgoFeatureModalTitle">${esc(tr("wxReschedModalTitle", "☀️ 天氣跨天自動重排"))}</span>
          <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
        <div class="jpgo-modal-body"><div class="health-empty-ok">${esc(tr("planNeedPlanErr", "請先產生行程"))}</div></div>
      `;
      return;
    }

    const preview = planCrossDayReschedule(plan);
    lastPreviewObj = preview;
    const simActive = Boolean(window.JpgoWeather?.isMockForecastActive?.());
    const simBannerHtml = simActive
      ? `<div class="wx-sim-banner"><span>${esc(tr("wxReschedSimBanner", "🧪 目前為雨天模擬預覽（非即時預報），可安全測試室內備案與跨天對調"))}</span><button class="mini-btn" id="btnWxClearSim" type="button" onclick="window.JpgoWeather?.clearRainSimulation?.(); window.JpgoWeatherReschedule?.refreshModal?.()">${esc(tr("wxReschedClearSimBtn", "✕ 結束模擬"))}</button></div>`
      : "";

    const forecastStrip = preview.dayWeather?.length
      ? `<div class="wx-day-strip">${preview.dayWeather.map((w, idx) => `
          <div class="wx-day-chip ${w?.isRainy ? "is-rainy" : (w ? "is-dry" : "is-unk")}">
            <strong>D${idx + 1}</strong>
            <span>${esc(w ? `${w.icon} ${w.pop != null ? `${w.pop}%` : w.label}` : "--")}</span>
          </div>
        `).join("")}</div>`
      : "";

    let mainHtml = "";
    if (preview.reason === "single_day") {
      mainHtml = `<div class="health-empty-ok">${esc(tr("wxReschedSingleDay", "目前僅有 1 天行程，無法跨天對調；若有雨可改用單日「☔ 換室內備案」。"))}</div>`;
    } else if (preview.reason === "no_forecast") {
      mainHtml = `
        <div class="health-empty-ok">${esc(tr("wxReschedNoForecast", "目前尚未取得 Open-Meteo 天氣預報（僅支援未來 16 天內出發的日期）。"))}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" type="button" onclick="window.JpgoWeatherReschedule.refreshForecastAndRender()">${esc(tr("wxReschedFetchBtn", "🔄 重新抓取預報"))}</button>
          <button class="btn" id="btnWxSimRain" type="button" onclick="window.JpgoWeather?.enableRainSimulation?.(); window.JpgoWeatherReschedule?.refreshModal?.()">${esc(tr("wxReschedSimRainBtn", "🌧️ 模擬 Day 1 有雨預演"))}</button>
        </div>
      `;
    } else if (preview.reason === "no_rain") {
      mainHtml = `
        <div class="health-empty-ok">${esc(tr("wxReschedNoRain", "☀️ 預報天數皆無明顯降雨，目前行程無需跨天調整！"))}</div>
        <button class="btn" id="btnWxSimRain" type="button" style="align-self:flex-start;" onclick="window.JpgoWeather?.enableRainSimulation?.(); window.JpgoWeatherReschedule?.refreshModal?.()">${esc(tr("wxReschedSimRainBtn", "🌧️ 模擬 Day 1 有雨預演"))}</button>
      `;
    } else if (preview.reason === "all_rainy") {
      const firstRainIdx = preview.dayWeather.findIndex(w => w?.isRainy);
      mainHtml = `
        <div class="health-empty-ok">${esc(tr("wxReschedAllRainy", "🌧️ 預報期間多日皆有雨，無晴天可對調，建議直接啟用單日室內備案。"))}</div>
        ${firstRainIdx >= 0 ? `<button class="btn btn-primary" type="button" onclick="window.JpgoWeather?.swapRainyDayToIndoor?.(${firstRainIdx}); window.JPGO_APP?.closeFeatureModal?.();">${esc(tr("smartCardRainCta", "換室內備案"))}</button>` : ""}
      `;
    } else if (preview.reason === "no_safe_pair") {
      mainHtml = `<div class="health-empty-ok">${esc(tr("wxReschedNoSafePair", "找不到同區且不撞公休的跨天對調組合（避免跨城市繞路），建議改用單日室內備案。"))}</div>`;
    } else {
      const diffRows = preview.swaps.map(s => {
        if (s.kind === "day_swap") {
          return `
            <div class="wx-swap-row">
              <div class="wx-swap-head">🔄 ${esc(tr("wxReschedDaySwapHead", "整天對調：Day {r} ⇄ Day {d}", { r: s.rainDayIdx + 1, d: s.dryDayIdx + 1 }))}</div>
              <div class="wx-swap-meta">${esc(s.rainWeather?.text || "")} (${esc(tr("wxReschedOutdoorCount", "{n} 個戶外", { n: s.rainOutdoorBefore }))}) ⇄ ${esc(s.dryWeather?.text || "")} (${esc(tr("wxReschedOutdoorCount", "{n} 個戶外", { n: s.dryOutdoorBefore }))})</div>
            </div>
          `;
        }
        const oTitle = app.displayPlaceTitle?.(s.outdoorStop) || s.outdoorStop.title;
        const iTitle = app.displayPlaceTitle?.(s.indoorStop) || s.indoorStop.title;
        return `
          <div class="wx-swap-row">
            <div class="wx-swap-side is-rain">
              <span>Day ${s.rainDayIdx + 1} ${esc(s.rainWeather?.icon || "🌧️")}</span>
              <strong>${esc(oTitle)}</strong>
              <small>${esc(tr("wxReschedOutdoorMove", "戶外 → 移去晴天 Day {d}", { d: s.dryDayIdx + 1 }))}</small>
            </div>
            <div class="wx-swap-arrow">⇄</div>
            <div class="wx-swap-side is-dry">
              <span>Day ${s.dryDayIdx + 1} ${esc(s.dryWeather?.icon || "☀️")}</span>
              <strong>${esc(iTitle)}</strong>
              <small>${esc(tr("wxReschedIndoorMove", "室內 → 移去雨天 Day {d}", { d: s.rainDayIdx + 1 }))}</small>
            </div>
          </div>
        `;
      }).join("");
      mainHtml = `
        <div class="wx-summary-bar">
          ${esc(tr("wxReschedSummary", "雨天戶外站：{before} → {after}（減少 {saved} 站）", {
            before: preview.beforeRainyOutdoor,
            after: preview.afterRainyOutdoor,
            saved: preview.savedOutdoorCount,
          }))}
        </div>
        <div class="wx-swap-list">${diffRows}</div>
        <button class="btn btn-primary" type="button" style="min-height:42px;font-weight:800;" onclick="window.JpgoWeatherReschedule.applyReschedule()">
          ${esc(tr("wxReschedApplyBtn", "✅ 套用跨天對調（可一鍵復原）"))}
        </button>
      `;
    }

    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("wxReschedModalTitle", "☀️ 天氣跨天自動重排"))}</span>
        <button class="mini-btn" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        ${simBannerHtml}
        <div class="wallet-privacy-bar">${esc(tr("wxReschedHint", "🌤️ 此處僅顯示乾跑預覽，不會直接改動行程；確認後才套用並自動重排順路順序。"))}</div>
        ${forecastStrip}
        ${wxCanUndo() ? `<button class="btn" type="button" style="align-self:flex-start;" onclick="window.JpgoWeatherReschedule.undoReschedule()">${esc(tr("wxReschedUndoBtn", "↩️ 復原跨天重排"))}</button>` : ""}
        ${mainHtml}
      </div>
    `;
  }

  function wxOpenModal() {
    const app = getApp();
    if (!app.openFeatureModal?.("weather-reschedule")) return;
    wxRenderModal();
    const plan = app.state?.plan;
    if (plan?.days?.length && !planCrossDayReschedule(plan).dayWeather?.some(Boolean)) {
      refreshForecastAndRender().catch(() => {});
    }
  }

  window.JpgoWeatherReschedule = {
    planCrossDayReschedule,
    applyReschedule,
    undoReschedule,
    canUndo: wxCanUndo,
    openModal: wxOpenModal,
    refreshModal: wxRenderModal,
    refreshForecastAndRender,
  };
})();
