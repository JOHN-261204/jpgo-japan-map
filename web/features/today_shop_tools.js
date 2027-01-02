// JPGO v51 Feature Module: Today Mode, Tax-Free Shopping & Luggage Weight Bag,
// 150m GPS Auto Check-in, Itinerary Snapshots A/B & Meme Decision Wheel
(() => {
  "use strict";

  const BAG_STORAGE_KEY = "jpgo_shop_bag_v1";
  const BAG_LIMIT_KEY = "jpgo_shop_limit_kg_v1";
  const SNAP_STORAGE_KEY = "jpgo_plan_snapshots_v1";
  const MAX_SNAPSHOTS = 5;

  function getApp() {
    return window.JPGO_APP || {};
  }

  function sc(s) {
    return getApp().getCurrentLang?.() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
  }

  function esc(s) {
    return getApp().escapeHtml
      ? getApp().escapeHtml(s)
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
    const m = Math.max(0, Math.min(1439, Math.round(min)));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  function copyText(txt, toastMsg) {
    try {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).catch(() => {});
    } catch {}
    getApp().showToast?.(toastMsg || "已複製");
  }

  function readJson(key, fallback) {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function getJapanNowIso() {
    const jst = new Date(Date.now() + 9 * 3600 * 1000);
    const y = jst.getUTCFullYear();
    const mo = String(jst.getUTCMonth() + 1).padStart(2, "0");
    const d = String(jst.getUTCDate()).padStart(2, "0");
    return { iso: `${y}-${mo}-${d}`, nowMin: jst.getUTCHours() * 60 + jst.getUTCMinutes() };
  }

  function diffIsoDays(isoA, isoB) {
    const ma = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoA || ""));
    const mb = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoB || ""));
    if (!ma || !mb) return null;
    const ua = Date.UTC(Number(ma[1]), Number(ma[2]) - 1, Number(ma[3]));
    const ub = Date.UTC(Number(mb[1]), Number(mb[2]) - 1, Number(mb[3]));
    return Math.round((ua - ub) / 86400000);
  }

  // ============================================================
  // 📍 1. Today Mode (Auto-focus today + next stop countdown)
  // ============================================================
  let previewDayIdx = -1;
  const reoptUndoByDay = new Map();
  const reoptAlertByDay = new Map();

  function clonePlanSnapshot(app) {
    const plan = app.state?.plan;
    return {
      days: plan?.days ? plan.days.map(d => d.slice()) : [],
      customTimes: JSON.parse(JSON.stringify(app.state?.planCustomTimes || {})),
    };
  }

  function shiftRemainingDay(dayIdx, deltaMin = 30) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days?.[dayIdx]) || !plan.days[dayIdx].length) {
      return { shiftedCount: 0, atRisk: [] };
    }
    if (!reoptUndoByDay.has(dayIdx)) {
      reoptUndoByDay.set(dayIdx, clonePlanSnapshot(app));
    }
    const delta = Math.max(-180, Math.min(240, Math.round(Number(deltaMin) || 30)));
    const stops = plan.days[dayIdx].map(id => app.placeById?.get(id)).filter(Boolean);
    const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, dayIdx) : { stopEvents: [], dateInfo: { iso: "" } };
    const stopEvents = sched.stopEvents || [];
    const iso = sched.dateInfo?.iso || app.addDaysToIsoDate?.(app.state?.planStartDate, dayIdx)?.iso || "";
    const visited = app.userState?.visited || new Set();

    let nextIdx = -1;
    for (let i = 0; i < stops.length; i++) {
      if (!visited.has(stops[i].id)) { nextIdx = i; break; }
    }
    if (nextIdx === -1) return { shiftedCount: 0, atRisk: [] };

    if (!app.state.planCustomTimes || typeof app.state.planCustomTimes !== "object") {
      app.state.planCustomTimes = {};
    }

    const atRisk = [];
    let prevEnd = nextIdx > 0 && stopEvents[nextIdx - 1] ? stopEvents[nextIdx - 1].endMin : 0;
    let shiftedCount = 0;

    for (let i = nextIdx; i < stops.length; i++) {
      const p = stops[i];
      const ev = stopEvents[i] || { startMin: prevEnd + 10, endMin: prevEnd + 55 };
      const origDur = Math.max(10, ev.endMin - ev.startMin);
      const minStart = i > nextIdx ? (prevEnd + 5) : (nextIdx > 0 ? prevEnd + 5 : 0);
      const maxStart = Math.max(0, 1439 - (stops.length - i));
      let newStart = Math.max(minStart, Math.min(maxStart, ev.startMin + delta));
      const maxEnd = Math.min(1439, 1439 - (stops.length - i - 1));
      let newEnd = Math.min(maxEnd, Math.max(newStart + 1, newStart + origDur));
      if (newEnd <= newStart) {
        newStart = Math.max(0, newEnd - 1);
      }
      prevEnd = newEnd;
      app.state.planCustomTimes[`${dayIdx}:${p.id}`] = { startMin: newStart, endMin: newEnd };
      shiftedCount++;

      let conflictReason = "";
      let openText = "";
      if (p.oh && iso && window.JpgoHours?.checkStopScheduleConflict) {
        const chk = window.JpgoHours.checkStopScheduleConflict(p.oh, iso, newStart, newEnd);
        if (chk?.conflict) {
          conflictReason = chk.reason === "closed_day" ? "closed_day" : "outside_hours";
          openText = chk.openText || "";
        }
      }
      if (!conflictReason && newEnd >= 22 * 60 + 30) {
        conflictReason = "late_closing";
      }
      if (conflictReason) {
        const backups = (window.JpgoSmartSwap?.getCandidates?.(dayIdx, i) || [])
          .filter(c => {
            if (!c?.place?.oh || !iso || !window.JpgoHours?.checkStopScheduleConflict) return true;
            return !window.JpgoHours.checkStopScheduleConflict(c.place.oh, iso, newStart, newEnd)?.conflict;
          })
          .slice(0, 2)
          .map(c => ({
            id: c.place.id,
            title: app.displayPlaceTitle ? app.displayPlaceTitle(c.place) : c.place.title,
            walkMin: c.walkMin,
          }));
        atRisk.push({
          stopIdx: i,
          placeId: p.id,
          title: app.displayPlaceTitle ? app.displayPlaceTitle(p) : p.title,
          startMin: newStart,
          endMin: newEnd,
          reason: conflictReason,
          openText,
          backups,
        });
      }
    }

    reoptAlertByDay.set(dayIdx, { deltaMin: delta, atRisk });
    app.savePlanDraft?.();
    if (typeof app.renderPlanUI === "function") app.renderPlanUI();
    renderBanner(plan);
    const sign = delta >= 0 ? `+${delta}` : `${delta}`;
    const msg = atRisk.length > 0
      ? tr("todayReoptRiskToast", `⏱️ 已順延剩餘 ${shiftedCount} 站（${sign}分），發現 ${atRisk.length} 站恐打烊`, { n: shiftedCount, d: sign, r: atRisk.length })
      : tr("todayReoptOkToast", `✅ 已順延剩餘 ${shiftedCount} 站（${sign}分），全部仍在營業時間內`, { n: shiftedCount, d: sign });
    app.showToast?.(msg);
    return { shiftedCount, atRisk };
  }

  function skipAndReopt(dayIdx) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days?.[dayIdx]) || !plan.days[dayIdx].length) {
      return { skippedId: null, remainingCount: 0 };
    }
    const dayIds = plan.days[dayIdx];
    const visited = app.userState?.visited || new Set();
    let nextIdx = -1;
    for (let i = 0; i < dayIds.length; i++) {
      if (!visited.has(dayIds[i])) { nextIdx = i; break; }
    }
    if (nextIdx === -1) return { skippedId: null, remainingCount: 0 };

    if (!reoptUndoByDay.has(dayIdx)) {
      reoptUndoByDay.set(dayIdx, clonePlanSnapshot(app));
    }
    const skippedId = dayIds[nextIdx];
    const skippedPlace = app.placeById?.get(skippedId);
    const keptHead = dayIds.slice(0, nextIdx);
    const tailIds = dayIds.slice(nextIdx + 1);
    const tailStops = tailIds.map(id => app.placeById?.get(id)).filter(Boolean);

    if (tailStops.length >= 2) {
      const anchors = app.getDayStartEndAnchors?.(plan, dayIdx) || {};
      const lastVisited = keptHead.length ? app.placeById?.get(keptHead[keptHead.length - 1]) : null;
      const startAnchor = lastVisited || anchors.startAnchor || null;
      const activeMode = plan.travelMode || app.state?.planTravelMode || "pass";
      const subwayAware = Boolean(window.JpgoSubway?.isSubwayContext?.(tailStops, { travelMode: activeMode, passIds: plan.resolvedPassIds || plan.passIds || [] }));
      let optTail = typeof app.optimizeDayOrder === "function"
        ? app.optimizeDayOrder(tailStops, startAnchor, anchors.endAnchor, { subwayAware })
        : tailStops;
      if (window.JpgoVrptw?.optimizeDayWithWindows) {
        const isoDate = app.addDaysToIsoDate?.(app.state?.planStartDate, dayIdx)?.iso || "";
        const flightAdj = window.JpgoFlightHp?.adjustScheduleForFlights?.(
          dayIdx, plan.days.length, startAnchor, anchors.endAnchor, app.state?.planArriveTime, app.state?.planDepartTime
        ) || {};
        optTail = window.JpgoVrptw.optimizeDayWithWindows(optTail, {
          startAnchor, endAnchor: anchors.endAnchor, flightAdj, isoDate, subwayAware,
        });
      }
      plan.days[dayIdx] = [...keptHead, ...optTail.map(p => p.id)];
    } else {
      plan.days[dayIdx] = [...keptHead, ...tailIds];
    }

    if (app.state.planCustomTimes) delete app.state.planCustomTimes[`${dayIdx}:${skippedId}`];
    reoptAlertByDay.delete(dayIdx);
    if (typeof window.planCommitEdit === "function") {
      window.planCommitEdit(tr("todaySkipReoptToast", `⏭️ 已跳過「${app.displayPlaceTitle?.(skippedPlace) || skippedPlace?.title || ""}」，重算剩餘 ${tailIds.length} 站`, {
        name: app.displayPlaceTitle?.(skippedPlace) || skippedPlace?.title || "",
        n: tailIds.length,
      }));
    } else {
      app.recomputePlanContinuity?.(plan);
      app.savePlanDraft?.();
      app.renderPlanUI?.();
      app.renderPlanMapAndRoutes?.(false);
    }
    renderBanner(plan);
    return { skippedId, remainingCount: tailIds.length };
  }

  function swapAtRiskStop(dayIdx, stopIdx, newPlaceId) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan?.days?.[dayIdx]?.[stopIdx] || !app.placeById?.get(newPlaceId)) return false;
    if (!reoptUndoByDay.has(dayIdx)) {
      reoptUndoByDay.set(dayIdx, clonePlanSnapshot(app));
    }
    const oldId = plan.days[dayIdx][stopIdx];
    const oldCustom = app.state?.planCustomTimes?.[`${dayIdx}:${oldId}`];
    plan.days[dayIdx][stopIdx] = newPlaceId;
    if (oldCustom && app.state.planCustomTimes) {
      delete app.state.planCustomTimes[`${dayIdx}:${oldId}`];
      app.state.planCustomTimes[`${dayIdx}:${newPlaceId}`] = oldCustom;
    }
    const alert = reoptAlertByDay.get(dayIdx);
    if (alert) {
      alert.atRisk = alert.atRisk.filter(r => r.placeId !== oldId);
      if (!alert.atRisk.length) reoptAlertByDay.delete(dayIdx);
    }
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    renderBanner(plan);
    app.showToast?.(tr("todaySwappedBackupToast", "🔄 已即時換成附近仍在營業的備胎！"));
    return true;
  }

  function deferStopToTomorrow(dayIdx, stopIdx) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan?.days?.[dayIdx] || dayIdx + 1 >= plan.days.length) return false;
    if (!reoptUndoByDay.has(dayIdx)) {
      reoptUndoByDay.set(dayIdx, clonePlanSnapshot(app));
    }
    const [movedId] = plan.days[dayIdx].splice(stopIdx, 1);
    if (!movedId) return false;
    plan.days[dayIdx + 1].unshift(movedId);
    if (app.state.planCustomTimes) delete app.state.planCustomTimes[`${dayIdx}:${movedId}`];
    const alert = reoptAlertByDay.get(dayIdx);
    if (alert) {
      alert.atRisk = alert.atRisk.filter(r => r.placeId !== movedId);
      if (!alert.atRisk.length) reoptAlertByDay.delete(dayIdx);
    }
    app.recomputePlanContinuity?.(plan);
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    renderBanner(plan);
    app.showToast?.(tr("todayDeferredToast", `➡️ 已移至 Day ${dayIdx + 2}`, { d: dayIdx + 2 }));
    return true;
  }

  function undoReopt(dayIdx) {
    const app = getApp();
    const snap = reoptUndoByDay.get(dayIdx);
    if (!snap || !app.state?.plan) return false;
    app.state.plan.days = snap.days.map(d => d.slice());
    app.state.planCustomTimes = JSON.parse(JSON.stringify(snap.customTimes || {}));
    reoptUndoByDay.delete(dayIdx);
    reoptAlertByDay.delete(dayIdx);
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    renderBanner(app.state.plan);
    app.showToast?.(tr("todayUndoReoptToast", "↩️ 已復原重算前的行程"));
    return true;
  }

  function getReoptAlerts(dayIdx) {
    return reoptAlertByDay.get(dayIdx) || null;
  }

  function renderBanner(plan) {
    const el = typeof document !== "undefined" ? document.getElementById("planTodayBanner") : null;
    if (!el) return;
    const app = getApp();
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) {
      el.style.display = "none";
      el.innerHTML = "";
      return;
    }
    const nDays = plan.days.length;
    const startDate = app.state?.planStartDate || "";
    const jst = getJapanNowIso();
    const dayOffset = diffIsoDays(jst.iso, startDate);
    const isLive = dayOffset !== null && dayOffset >= 0 && dayOffset < nDays;
    const isPreview = !isLive && previewDayIdx >= 0 && previewDayIdx < nDays;

    if (isLive || isPreview) {
      const activeIdx = isLive ? dayOffset : previewDayIdx;
      const stops = (plan.days[activeIdx] || []).map(id => app.placeById?.get(id)).filter(Boolean);
      const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, activeIdx) : { stopEvents: [] };
      const visited = app.userState?.visited || new Set();
      let nextIdx = -1;
      for (let i = 0; i < stops.length; i++) {
        if (!visited.has(stops[i].id)) { nextIdx = i; break; }
      }
      const remaining = stops.filter(p => !visited.has(p.id)).length;
      const badgeText = isLive
        ? tr("todayModeLiveBadge", `📍 今日行程進行中 · Day ${activeIdx + 1}`, { d: activeIdx + 1 })
        : tr("todayModePreviewBadge", `👁️ 預覽今日模式 · Day ${activeIdx + 1}`, { d: activeIdx + 1 });

      let bodyHtml = "";
      if (nextIdx === -1) {
        bodyHtml = `<div class="today-mode-done">${esc(tr("todayModeAllDone", "🎉 今日全部站點已制霸！"))}</div>`;
      } else {
        const nextStop = stops[nextIdx];
        const nextEv = sched.stopEvents?.[nextIdx] || null;
        const nextTitle = app.displayPlaceTitle ? app.displayPlaceTitle(nextStop) : nextStop.title;
        const navUrl = nextStop.url || `https://www.google.com/maps/search/?api=1&query=${nextStop.lat},${nextStop.lng}`;
        let timeTxt = "";
        if (nextEv) {
          timeTxt = `🕒 ${fmtHHMM(nextEv.startMin)}–${fmtHHMM(nextEv.endMin)}`;
          if (isLive && jst.nowMin < nextEv.startMin) {
            const diff = nextEv.startMin - jst.nowMin;
            timeTxt += diff >= 60 ? ` (T-${Math.floor(diff / 60)}h${diff % 60}m)` : ` (T-${diff}m)`;
          }
        }
        const hasUndo = reoptUndoByDay.has(activeIdx);
        const alertObj = reoptAlertByDay.get(activeIdx);
        const alertHtml = (alertObj && alertObj.atRisk?.length)
          ? `<div class="today-reopt-alerts">
              <div class="today-reopt-alert-head">${esc(tr("todayReoptAlertTitle", "⚠️ 順延後有打烊風險的站點"))}</div>
              ${alertObj.atRisk.map(r => `
                <div class="today-reopt-risk-row">
                  <div class="today-reopt-risk-main">
                    <strong>${esc(r.title)}</strong>
                    <span>${fmtHHMM(r.startMin)}–${fmtHHMM(r.endMin)}${r.openText ? ` · ${esc(r.openText)}` : ""}</span>
                  </div>
                  <div class="today-reopt-risk-btns">
                    ${r.backups?.[0] ? `<button class="mini-btn" type="button" onclick="window.JpgoTodayMode.swapAtRiskStop(${activeIdx}, ${r.stopIdx}, ${r.backups[0].id})">🔄 ${esc(r.backups[0].title.slice(0, 8))}</button>` : ""}
                    ${activeIdx + 1 < nDays ? `<button class="mini-btn" type="button" onclick="window.JpgoTodayMode.deferStopToTomorrow(${activeIdx}, ${r.stopIdx})">➡️ D${activeIdx + 2}</button>` : ""}
                  </div>
                </div>
              `).join("")}
            </div>`
          : "";
        bodyHtml = `
          <div class="today-mode-next">
            <div class="today-mode-next-lbl">${esc(tr("todayModeNextLabel", "下一站"))} · ${esc(tr("todayModeRemaining", `剩 ${remaining} 站`, { n: remaining }))}</div>
            <div class="today-mode-next-title">${esc(nextTitle)}</div>
            ${timeTxt ? `<div class="today-mode-next-time">${esc(timeTxt)}</div>` : ""}
          </div>
          <div class="today-mode-actions">
            <a class="btn btn-primary" href="${esc(navUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("todayModeNavBtn", "🧭 導航下一站"))} ↗</a>
            <button class="btn" type="button" onclick="window.JpgoTodayMode.checkInStop(${nextStop.id})">${esc(tr("todayModeCheckinBtn", "✅ 打卡這站"))}</button>
            <button class="btn" type="button" onclick="window.JpgoTodayMode.focusDay(${activeIdx})">${esc(tr("todayModeFocusBtn", "👁️ 只看今天"))}</button>
            <button class="btn" type="button" onclick="window.JpgoWallet?.openModal?.('vault', ${activeIdx})">${esc(tr("walletTodayBtn", "🎫 票券"))}${(() => { const c = window.JpgoWallet?.getCountForDay?.(activeIdx) || 0; return c > 0 ? ` (${c})` : ""; })()}</button>
          </div>
          <div class="today-mode-reopt-row">
            <button class="mini-btn" type="button" onclick="window.JpgoTodayMode.delayToday(${activeIdx}, 30)">${esc(tr("todayDelay30Btn", "⏱️ 我晚了 30 分"))}</button>
            <button class="mini-btn" type="button" onclick="window.JpgoTodayMode.skipAndReopt(${activeIdx})">${esc(tr("todaySkipReoptBtn", "⏭️ 跳過這站重算"))}</button>
            ${hasUndo ? `<button class="mini-btn" type="button" onclick="window.JpgoTodayMode.undoReopt(${activeIdx})">${esc(tr("todayUndoReoptBtn", "↩️ 復原重算"))}</button>` : ""}
          </div>
          ${alertHtml}
          ${(plan.travelMode || app.state?.planTravelMode || "pass") !== "drive" ? (window.JpgoLastTrain?.renderLiveBannerHtml?.(plan, activeIdx) || "") : ""}
        `;
      }

      el.style.display = "block";
      el.innerHTML = `
        <div class="today-mode-card ${isLive ? "is-live" : "is-preview"}">
          <div class="today-mode-head">
            <span class="today-mode-badge">${esc(badgeText)}</span>
            ${isPreview ? `<button class="mini-btn" type="button" onclick="window.JpgoTodayMode.exitPreview()">${esc(tr("todayModeExitPreview", "✕ 結束預覽"))}</button>` : ""}
          </div>
          ${bodyHtml}
        </div>
      `;
      return;
    }

    if (dayOffset !== null && dayOffset < 0) {
      const daysLeft = -dayOffset;
      el.style.display = "block";
      el.innerHTML = `
        <div class="today-mode-card is-countdown">
          <div class="today-mode-head">
            <span class="today-mode-badge">${esc(tr("todayModeCountdown", `✈️ 距離出發還有 ${daysLeft} 天`, { n: daysLeft }))} · ${esc(startDate)}</span>
            <button class="mini-btn" type="button" onclick="window.JpgoTodayMode.setPreview(0)">${esc(tr("todayModePreviewBtn", "📍 預覽今日模式"))}</button>
          </div>
        </div>
      `;
      return;
    }

    // Trip ended
    el.style.display = "block";
    el.innerHTML = `
      <div class="today-mode-card is-ended">
        <div class="today-mode-head">
          <span class="today-mode-badge">${esc(tr("todayModeEnded", "📸 旅程已結束，用照片整理回憶吧！"))}</span>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="mini-btn" type="button" onclick="window.JpgoTodayMode.setPreview(0)">${esc(tr("todayModePreviewBtn", "📍 預覽今日模式"))}</button>
            <button class="mini-btn" type="button" onclick="window.jpgoRunLazy?.('photo_replay_badges.js', () => window.JpgoPhotoExif?.openModal?.())">📷</button>
          </div>
        </div>
      </div>
    `;
  }

  function setPreview(dayIdx) {
    previewDayIdx = Number(dayIdx) >= 0 ? Number(dayIdx) : 0;
    renderBanner(getApp().state?.plan);
  }

  function exitPreview() {
    previewDayIdx = -1;
    renderBanner(getApp().state?.plan);
  }

  function checkInStop(placeId) {
    const app = getApp();
    if (typeof app.toggleVisit === "function") app.toggleVisit(placeId);
    renderBanner(app.state?.plan);
  }

  function focusDay(dayIdx) {
    const app = getApp();
    if (!app.state?.plan?.days?.[dayIdx]) return;
    if (typeof app.setPlanActiveDay === "function") {
      app.setPlanActiveDay(dayIdx);
    } else {
      app.state.planActiveDay = dayIdx;
    }
    app.state.collapsedPlanDays?.delete?.(dayIdx);
    app.renderPlanMapAndRoutes?.(true);
    renderBanner(app.state.plan);
  }

  function autoFocusTodayOnRestore() {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) return false;
    const jst = getJapanNowIso();
    const dayOffset = diffIsoDays(jst.iso, app.state?.planStartDate || "");
    if (dayOffset !== null && dayOffset >= 0 && dayOffset < plan.days.length) {
      if (typeof app.setPlanActiveDay === "function") app.setPlanActiveDay(dayOffset);
      else app.state.planActiveDay = dayOffset;
      app.state.collapsedPlanDays?.delete?.(dayOffset);
      return true;
    }
    return false;
  }

  window.JpgoTodayMode = {
    renderBanner,
    setPreview,
    exitPreview,
    checkInStop,
    focusDay,
    autoFocusTodayOnRestore,
    shiftRemainingDay,
    delayToday: shiftRemainingDay,
    skipAndReopt,
    swapAtRiskStop,
    deferStopToTomorrow,
    undoReopt,
    getReoptAlerts,
    getJapanNowIso,
    diffIsoDays,
  };

  // ============================================================
  // 🛍️ 2. Tax-Free Shopping Bag & LCC Luggage Weight Calculator
  // ============================================================
  const STORE_OPTIONS = ["松本清", "唐吉訶德", "大國藥妝", "BicCamera", "超商／機場伴手禮", "其他"];
  const BAG_PRESETS = [
    { name: "合利他命 EX+ 270錠", jpy: 5980, grams: 320, store: "松本清", taxRate: 0.10 },
    { name: "龍角散清喉顆粒", jpy: 780, grams: 80, store: "松本清", taxRate: 0.10 },
    { name: "大正百保能黃金A", jpy: 1680, grams: 160, store: "大國藥妝", taxRate: 0.10 },
    { name: "休足時間 18枚", jpy: 698, grams: 220, store: "唐吉訶德", taxRate: 0.10 },
    { name: "DHC 藥用護唇膏", jpy: 550, grams: 30, store: "唐吉訶德", taxRate: 0.10 },
    { name: "東京香蕉 8入", jpy: 1198, grams: 420, store: "超商／機場伴手禮", taxRate: 0.08 },
    { name: "一蘭拉麵 5入禮盒", jpy: 2200, grams: 650, store: "唐吉訶德", taxRate: 0.08 },
    { name: "白色戀人 18枚", jpy: 1555, grams: 360, store: "超商／機場伴手禮", taxRate: 0.08 },
  ];

  let bagItems = readJson(BAG_STORAGE_KEY, []);
  if (!Array.isArray(bagItems)) bagItems = [];
  let bagLimitKg = Number(readJson(BAG_LIMIT_KEY, 20)) || 20;

  function persistBag() {
    writeJson(BAG_STORAGE_KEY, bagItems);
    writeJson(BAG_LIMIT_KEY, bagLimitKg);
  }

  function addItem(item) {
    const name = String(item?.name || "").trim().slice(0, 60);
    if (!name) return null;
    const jpy = Math.max(0, Math.round(Number(item?.jpy) || 0));
    const qty = Math.max(1, Math.min(99, Math.round(Number(item?.qty) || 1)));
    const grams = Math.max(0, Math.round(Number(item?.grams) || 0));
    const store = STORE_OPTIONS.includes(item?.store) ? item.store : "其他";
    const taxRate = Number(item?.taxRate) === 0.08 ? 0.08 : 0.10;
    const compareNote = String(item?.compareNote || "").trim().slice(0, 60);
    const entry = {
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name, jpy, qty, grams, store, taxRate, compareNote,
    };
    bagItems.push(entry);
    persistBag();
    return entry;
  }

  function addPreset(idx) {
    const p = BAG_PRESETS[idx];
    if (!p) return null;
    const existing = bagItems.find(x => x.name === p.name && x.store === p.store);
    if (existing) {
      existing.qty = Math.min(99, (existing.qty || 1) + 1);
      persistBag();
      refreshBagUi();
      return existing;
    }
    const added = addItem({ ...p, qty: 1 });
    refreshBagUi();
    return added;
  }

  function updateQty(id, delta) {
    const idx = bagItems.findIndex(x => x.id === id);
    if (idx < 0) return;
    bagItems[idx].qty = (Number(bagItems[idx].qty) || 1) + delta;
    if (bagItems[idx].qty <= 0) bagItems.splice(idx, 1);
    persistBag();
    refreshBagUi();
  }

  function removeItem(id) {
    bagItems = bagItems.filter(x => x.id !== id);
    persistBag();
    refreshBagUi();
  }

  function clearAll() {
    bagItems = [];
    persistBag();
    refreshBagUi();
  }

  function setLimitKg(kg) {
    const n = Number(kg);
    if (Number.isFinite(n) && n > 0 && n <= 50) {
      bagLimitKg = n;
      persistBag();
      refreshBagUi();
    }
  }

  function getSummary() {
    let totalJpy = 0;
    let totalGrams = 0;
    const byStore = {};
    for (const it of bagItems) {
      const qty = Math.max(1, Number(it.qty) || 1);
      const lineJpy = (Number(it.jpy) || 0) * qty;
      const lineGrams = (Number(it.grams) || 0) * qty;
      const rate = Number(it.taxRate) === 0.08 ? 0.08 : 0.10;
      totalJpy += lineJpy;
      totalGrams += lineGrams;
      if (!byStore[it.store]) byStore[it.store] = { store: it.store, jpy: 0, grams: 0, savedJpy: 0 };
      byStore[it.store].jpy += lineJpy;
      byStore[it.store].grams += lineGrams;
      byStore[it.store].savedJpy += Math.round(lineJpy - lineJpy / (1 + rate));
    }
    const storeRows = Object.values(byStore).map(s => {
      const qualified = s.jpy >= 5500;
      return {
        ...s,
        qualified,
        gapJpy: qualified ? 0 : Math.max(0, 5500 - s.jpy),
        taxSavedJpy: qualified ? s.savedJpy : 0,
      };
    });
    const totalKg = totalGrams / 1000;
    const weightPct = bagLimitKg > 0 ? Math.min(130, (totalKg / bagLimitKg) * 100) : 0;
    const weightStatus = totalKg >= bagLimitKg ? "over" : (totalKg >= bagLimitKg * 0.8 ? "warn" : "ok");
    const twd = window.JpgoTaxFx?.convertFromJpy ? window.JpgoTaxFx.convertFromJpy(totalJpy, "TWD") : Math.round(totalJpy * 0.215);
    return {
      totalJpy,
      totalTwd: twd,
      totalGrams,
      totalKg,
      limitKg: bagLimitKg,
      weightPct,
      weightStatus,
      storeRows,
    };
  }

  function handleFormAdd() {
    const name = document.getElementById("bagNameInp")?.value || "";
    const jpy = Number(document.getElementById("bagJpyInp")?.value || 0);
    const grams = Number(document.getElementById("bagGramsInp")?.value || 0);
    const store = document.getElementById("bagStoreSel")?.value || "松本清";
    const taxRate = Number(document.getElementById("bagTaxSel")?.value || 0.10);
    const compareNote = document.getElementById("bagNoteInp")?.value || "";
    if (!name.trim()) {
      getApp().showToast?.("請輸入商品名稱");
      return;
    }
    addItem({ name, jpy, qty: 1, grams, store, taxRate, compareNote });
    refreshBagUi();
  }

  function refreshBagUi() {
    if (window.JpgoTaxFx?.setTab) {
      window.JpgoTaxFx.setTab("bag");
    }
  }

  function renderTabHtml() {
    const s = getSummary();
    const weightColor = s.weightStatus === "over" ? "#ef4444" : (s.weightStatus === "warn" ? "#f59e0b" : "#10b981");
    const storeHtml = s.storeRows.length
      ? s.storeRows.map(r => `
          <div class="shop-bag-store-row ${r.qualified ? "is-ok" : "is-gap"}">
            <div><strong>${esc(r.store)}</strong> · ¥${r.jpy.toLocaleString()}</div>
            <div>${r.qualified ? `✅ 約省 ¥${r.taxSavedJpy.toLocaleString()}` : `還差 ¥${r.gapJpy.toLocaleString()} 湊免稅`}</div>
          </div>
        `).join("")
      : `<div style="font-size:11.5px;color:var(--muted);">${esc(tr("shopBagEmpty", "尚未加入商品，可點上方藥妝／伴手禮一鍵加入！"))}</div>`;

    const listHtml = bagItems.map(it => `
      <div class="shop-bag-item">
        <div class="shop-bag-item-main">
          <div class="shop-bag-item-name">${esc(it.name)}</div>
          <div class="shop-bag-item-sub">${esc(it.store)} · ¥${(Number(it.jpy) || 0).toLocaleString()} · ${it.grams || 0}g${it.compareNote ? ` · ${esc(it.compareNote)}` : ""}</div>
        </div>
        <div class="shop-bag-item-qty">
          <button class="mini-btn" type="button" onclick="window.JpgoShopBag.updateQty('${esc(it.id)}', -1)">−</button>
          <span>${it.qty || 1}</span>
          <button class="mini-btn" type="button" onclick="window.JpgoShopBag.updateQty('${esc(it.id)}', 1)">＋</button>
          <button class="mini-btn" type="button" onclick="window.JpgoShopBag.removeItem('${esc(it.id)}')">✕</button>
        </div>
      </div>
    `).join("");

    return `
      <div class="shop-bag-wrap">
        <div class="shop-bag-sec-title">${esc(tr("shopBagPresetTitle", "🔥 熱門藥妝／伴手禮一鍵加入"))}</div>
        <div class="shop-bag-presets">
          ${BAG_PRESETS.map((p, idx) => `<button class="mini-btn" type="button" onclick="window.JpgoShopBag.addPreset(${idx})">＋ ${esc(sc(p.name))} (¥${p.jpy.toLocaleString()})</button>`).join("")}
        </div>
        <div class="shop-bag-form">
          <input id="bagNameInp" type="text" placeholder="${sc("商品名稱（如：合力他命）")}" />
          <div class="shop-bag-form-row">
            <input id="bagJpyInp" type="number" min="0" step="50" placeholder="${sc("含稅 ¥")}" />
            <input id="bagGramsInp" type="number" min="0" step="10" placeholder="${sc("重量 g")}" />
            <select id="bagStoreSel">${STORE_OPTIONS.map(st => `<option value="${esc(st)}">${esc(sc(st))}</option>`).join("")}</select>
            <select id="bagTaxSel"><option value="0.10">10%</option><option value="0.08">8%</option></select>
          </div>
          <div class="shop-bag-form-row">
            <input id="bagNoteInp" type="text" placeholder="${sc("比價備註（選填，如：大國便宜¥200）")}" style="flex:1;" />
            <button class="btn btn-primary" type="button" onclick="window.JpgoShopBag.handleFormAdd()">${esc(tr("shopBagAddBtn", "＋ 加入"))}</button>
          </div>
        </div>
        <div class="shop-bag-meter">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong>${esc(tr("shopBagWeightTitle", "⚖️ 行李預估重量"))}：${s.totalKg.toFixed(2)} / ${s.limitKg} kg</strong>
            <select onchange="window.JpgoShopBag.setLimitKg(Number(this.value))" style="padding:3px 6px;border-radius:7px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:11.5px;">
              ${[7, 15, 20, 23].map(kg => `<option value="${kg}" ${kg === s.limitKg ? "selected" : ""}>${sc(`限重 ${kg}kg`)}</option>`).join("")}
            </select>
          </div>
          <div class="shop-bag-bar"><div class="shop-bag-bar-fill" style="width:${Math.min(100, s.weightPct).toFixed(1)}%;background:${weightColor};"></div></div>
          ${s.weightStatus === "over" ? `<div style="font-size:11.5px;color:var(--accent-2);font-weight:800;">${esc(tr("shopBagOverweight", `⚠️ 已超重 ${(s.totalKg - s.limitKg).toFixed(2)} kg，小心廉航罰金！`, { kg: (s.totalKg - s.limitKg).toFixed(2) }))}</div>` : ""}
          <div style="font-size:12px;margin-top:4px;">${sc("總金額：")}<strong>¥${s.totalJpy.toLocaleString()}</strong>${sc(`（約 NT$ ${s.totalTwd.toLocaleString()}）`)}</div>
        </div>
        <div class="shop-bag-stores">${storeHtml}</div>
        ${listHtml ? `<div class="shop-bag-list">${listHtml}</div><button class="btn" type="button" style="width:100%;" onclick="window.JpgoShopBag.clearAll()">${esc(tr("shopBagClearBtn", "🗑️ 清空採購清單"))}</button>` : ""}
      </div>
    `;
  }

  function openModal() {
    window.JpgoTaxFx?.openModal?.("bag");
  }

  window.JpgoShopBag = {
    addItem,
    addPreset,
    updateQty,
    removeItem,
    clearAll,
    setLimitKg,
    getSummary,
    renderTabHtml,
    handleFormAdd,
    openModal,
  };

  // ============================================================
  // 📍 3. Live GPS 150m Auto Check-in
  // ============================================================
  let watchId = null;
  let lastHit = null;
  const dismissedIds = new Set();

  function checkProximity(lat, lng, radiusMeters = 150) {
    const app = getApp();
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return null;
    const visited = app.userState?.visited || new Set();

    let pool = [];
    if (app.state?.plan?.days?.length) {
      const ids = new Set(app.state.plan.days.flat());
      pool = [...ids].map(id => app.placeById?.get(id)).filter(Boolean);
    } else {
      pool = app.PLACES || [];
    }

    let best = null;
    let bestM = Infinity;
    for (const p of pool) {
      if (!p || visited.has(p.id) || dismissedIds.has(p.id)) continue;
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const m = distKm(nLat, nLng, p.lat, p.lng) * 1000;
      if (m <= radiusMeters && m < bestM) {
        bestM = m;
        best = p;
      }
    }
    return best ? { place: best, meters: Math.round(bestM) } : null;
  }

  function isWatching() {
    return watchId !== null;
  }

  function startWatch() {
    if (watchId !== null) return true;
    if (typeof navigator === "undefined" || !navigator.geolocation?.watchPosition) {
      getApp().showToast?.("此裝置不支援 GPS 即時追蹤");
      return false;
    }
    watchId = navigator.geolocation.watchPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (lat < 20 || lat > 47 || lng < 122 || lng > 155) return;
        const hit = checkProximity(lat, lng, 150);
        if (hit && (!lastHit || lastHit.place.id !== hit.place.id)) {
          lastHit = hit;
          const pName = getApp().displayPlaceTitle?.(hit.place) || hit.place.title;
          getApp().showToast?.(tr("gpsCheckinNearTitle", `📍 你就在「${pName}」旁邊（約 ${hit.meters} m）！`, { name: pName, m: hit.meters }));
          window.JpgoLiveHud?.renderHudContent?.();
        }
      },
      () => {},
      { enableHighAccuracy: false, maximumAge: 15000, timeout: 10000 }
    );
    window.JpgoLiveHud?.renderHudContent?.();
    return true;
  }

  function stopWatch() {
    if (watchId !== null && typeof navigator !== "undefined" && navigator.geolocation?.clearWatch) {
      navigator.geolocation.clearWatch(watchId);
    }
    watchId = null;
    lastHit = null;
    window.JpgoLiveHud?.renderHudContent?.();
  }

  function toggleWatch() {
    if (watchId !== null) {
      stopWatch();
      getApp().showToast?.("已關閉 150m 自動打卡雷達");
      return false;
    }
    const ok = startWatch();
    if (ok) getApp().showToast?.("已開啟 150m GPS 自動打卡雷達");
    return ok;
  }

  function confirmCheckin(placeId) {
    const app = getApp();
    app.toggleVisit?.(placeId);
    lastHit = null;
    try { window.JpgoBadges?.checkAndNotify?.(); } catch {}
    window.JpgoLiveHud?.renderHudContent?.();
    renderBanner(app.state?.plan);
  }

  function dismissHit(placeId) {
    dismissedIds.add(Number(placeId));
    lastHit = null;
    window.JpgoLiveHud?.renderHudContent?.();
  }

  function renderHudBannerHtml(center) {
    const hit = (center && !center.isSimulated) ? checkProximity(center.lat, center.lng, 150) : lastHit;
    if (!hit) return "";
    const app = getApp();
    const pName = app.displayPlaceTitle ? app.displayPlaceTitle(hit.place) : hit.place.title;
    return `
      <div class="gps-checkin-banner">
        <div class="gps-checkin-text">${esc(tr("gpsCheckinNearTitle", `📍 你就在「${pName}」旁邊（約 ${hit.meters} m）！`, { name: pName, m: hit.meters }))}</div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button class="btn btn-primary" type="button" onclick="window.JpgoGpsCheckin.confirmCheckin(${hit.place.id})">${esc(tr("gpsCheckinConfirmBtn", "✅ 標記去過"))}</button>
          <button class="mini-btn" type="button" onclick="window.JpgoGpsCheckin.dismissHit(${hit.place.id})">${esc(tr("gpsCheckinDismissBtn", "略過"))}</button>
        </div>
      </div>
    `;
  }

  window.JpgoGpsCheckin = {
    checkProximity,
    isWatching,
    toggleWatch,
    startWatch,
    stopWatch,
    confirmCheckin,
    dismissHit,
    renderHudBannerHtml,
  };

  // ============================================================
  // 🗂️ 4. Itinerary Version Snapshots & A/B Comparison
  // ============================================================
  function loadSnapshots() {
    const arr = readJson(SNAP_STORAGE_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }

  function calcPlanStraightKm(plan) {
    const app = getApp();
    let total = 0;
    for (const dayIds of (plan?.days || [])) {
      const stops = dayIds.map(id => app.placeById?.get(id)).filter(Boolean);
      for (let i = 1; i < stops.length; i++) {
        total += distKm(stops[i - 1].lat, stops[i - 1].lng, stops[i].lat, stops[i].lng);
      }
    }
    return Math.round(total * 10) / 10;
  }

  function saveCurrent(customLabel) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) {
      app.showToast?.("請先生成行程再儲存快照");
      return null;
    }
    const label = String(customLabel || "").trim().slice(0, 40) || `${plan.title || "Trip"} (${new Date().toLocaleTimeString("zh-TW", { hour12: false, hour: "2-digit", minute: "2-digit" })})`;
    const dayCount = plan.days.length;
    const stopCount = plan.days.reduce((s, d) => s + d.length, 0);
    const totalKm = calcPlanStraightKm(plan);
    const knee = window.JpgoFlightHp?.computeTripKneeHp?.(plan);
    const minHp = knee?.days?.length ? Math.min(...knee.days.map(d => Number(d?.hp ?? 100))) : 100;
    const estBudgetJpy = dayCount * 16500;
    const snap = {
      id: `snap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      label,
      createdAt: new Date().toISOString(),
      startDate: app.state?.planStartDate || "",
      pace: Number(app.state?.planPace || 10),
      dayCount,
      stopCount,
      totalKm,
      minHp,
      estBudgetJpy,
      plan: JSON.parse(JSON.stringify({
        title: plan.title || "",
        days: plan.days,
        travelMode: plan.travelMode || app.state?.planTravelMode || "pass",
        passIds: plan.passIds || [],
        resolvedPassIds: plan.resolvedPassIds || [],
        drivePreset: plan.drivePreset || "",
      })),
    };
    const list = [snap, ...loadSnapshots()].slice(0, MAX_SNAPSHOTS);
    writeJson(SNAP_STORAGE_KEY, list);
    app.showToast?.(tr("snapSavedToast", "已儲存行程版本快照！"));
    return snap;
  }

  function restore(id) {
    const app = getApp();
    const list = loadSnapshots();
    const found = list.find(s => s.id === id);
    if (!found || !found.plan) return false;
    app.state.plan = JSON.parse(JSON.stringify(found.plan));
    if (found.startDate) app.state.planStartDate = found.startDate;
    app.state.planActiveDay = -1;
    app.closeFeatureModal?.();
    if (typeof window.planCommitEdit === "function") {
      window.planCommitEdit(tr("snapRestoredToast", `已還原快照：${found.label}`));
    } else {
      app.recomputePlanContinuity?.(app.state.plan);
      app.savePlanDraft?.();
      app.renderPlanUI?.();
      app.renderPlanMapAndRoutes?.(false);
    }
    return true;
  }

  function remove(id) {
    const next = loadSnapshots().filter(s => s.id !== id);
    writeJson(SNAP_STORAGE_KEY, next);
    openSnapshotsModal();
  }

  function saveFromModal() {
    const inp = document.getElementById("snapLabelInp");
    const snap = saveCurrent(inp?.value || "");
    if (snap) openSnapshotsModal();
  }

  function openSnapshotsModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("snapshots");
    if (!modal) return;
    const list = loadSnapshots();
    const minDist = list.length >= 2 ? Math.min(...list.map(s => s.totalKm)) : -1;
    const bestHp = list.length >= 2 ? Math.max(...list.map(s => s.minHp)) : -1;

    const cardsHtml = list.length === 0
      ? `<div class="health-empty-ok">${esc(tr("snapEmpty", "尚無版本快照，先存下目前的規劃做 A/B 比較吧！"))}</div>`
      : list.map(s => `
          <div class="snap-card">
            <div class="snap-card-head">
              <strong>${esc(s.label)}</strong>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                ${minDist >= 0 && s.totalKm === minDist ? `<span class="snap-badge best-dist">${esc(tr("snapBestDist", "🏆 最短里程"))}</span>` : ""}
                ${bestHp >= 0 && s.minHp === bestHp ? `<span class="snap-badge best-hp">${esc(tr("snapBestHp", "❤️ 最護膝"))}</span>` : ""}
              </div>
            </div>
            <div class="snap-card-meta">${s.dayCount} 天 · ${s.stopCount} 站 · ${s.totalKm.toFixed(1)} km · 最低 HP ${s.minHp} · 約 ¥${(s.estBudgetJpy || 0).toLocaleString()}</div>
            <div class="snap-card-actions">
              <button class="btn btn-primary" type="button" onclick="window.JpgoSnapshots.restore('${esc(s.id)}')">${esc(tr("snapRestoreBtn", "♻️ 還原此版本"))}</button>
              <button class="mini-btn" type="button" onclick="window.JpgoSnapshots.remove('${esc(s.id)}')">🗑️</button>
            </div>
          </div>
        `).join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>${esc(tr("snapModalTitle", "🗂️ 行程版本快照 & A/B 比較"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="display:flex;gap:6px;">
          <input id="snapLabelInp" type="text" placeholder="版本名稱（例如：京都輕鬆版 B）" style="flex:1;padding:7px 10px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12.5px;" />
          <button class="btn btn-primary" type="button" onclick="window.JpgoSnapshots.saveFromModal()">${esc(tr("snapSaveBtn", "💾 存快照"))}</button>
        </div>
        <div class="snap-grid">${cardsHtml}</div>
      </div>
    `;
  }

  window.JpgoSnapshots = {
    loadSnapshots,
    saveCurrent,
    saveFromModal,
    restore,
    remove,
    openModal: openSnapshotsModal,
  };

  // ============================================================
  // 🎰 5. Meme Decision Wheel
  // ============================================================
  const WHEEL_COLORS = ["#0284c7", "#f59e0b", "#10b981", "#ec4899", "#8b5cf6", "#ef4444", "#14b8a6", "#f97316"];
  const QUEUE_DEFAULTS = [
    "猜拳輸的去排隊",
    "昨天走最少步的去",
    "今天最想吃的那位去",
    "買門票順便排隊先鋒",
    "全部一起排，順便拍限動",
    "放棄排隊改吃附近備胎",
  ];
  const MEME_COMMENTS = [
    "命運之神已下旨，不准上訴。",
    "旅伴若反對，請直接請客一杯星巴克。",
    "科學證明：轉盤決定的拉麵特別好吃。",
    "已通過日本觀光局（幻覺）認證！",
    "這是你這趟自由行最明智的決定（大概）。",
  ];

  let wheelItems = [];
  let wheelAngle = 0;
  let wheelSpinning = false;
  let wheelLastWinner = "";

  function collectFoodOptions() {
    const app = getApp();
    const foodCats = app.FOOD_CATS || new Set(["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "咖啡・甜點・烘焙"]);
    const out = [];
    const seen = new Set();
    const pushPlace = p => {
      if (!p || seen.has(p.id) || !foodCats.has(p.cat)) return;
      seen.add(p.id);
      out.push(app.displayPlaceTitle ? app.displayPlaceTitle(p) : p.title);
    };
    (app.state?.plan?.days?.flat() || []).forEach(id => pushPlace(app.placeById?.get(id)));
    if (out.length < 6) (app.userState?.starred ? [...app.userState.starred] : []).forEach(id => pushPlace(app.placeById?.get(id)));
    if (out.length < 3) {
      for (const p of (app.PLACES || [])) {
        pushPlace(p);
        if (out.length >= 6) break;
      }
    }
    return out.slice(0, 8);
  }

  function drawWheelCanvas(angleRad) {
    const canvas = typeof document !== "undefined" ? document.getElementById("jpgoWheelCanvas") : null;
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    const size = 260;
    const r = size / 2 - 8;
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);
    const items = wheelItems.length ? wheelItems : ["A", "B"];
    const step = (Math.PI * 2) / items.length;
    for (let i = 0; i < items.length; i++) {
      const start = angleRad + i * step;
      const end = start + step;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, end);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
      ctx.fill();
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start + step / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px sans-serif";
      const label = String(items[i]).slice(0, 9);
      ctx.fillText(label, r - 12, 4);
      ctx.restore();
    }
    // Center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#0f172a";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function parseTextareaItems() {
    const ta = typeof document !== "undefined" ? document.getElementById("wheelItemsInput") : null;
    const lines = String(ta?.value || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (lines.length >= 2) {
      wheelItems = lines.slice(0, 12);
    }
    return wheelItems;
  }

  function setPreset(kind) {
    if (kind === "food") wheelItems = collectFoodOptions();
    else if (kind === "queue") wheelItems = QUEUE_DEFAULTS.slice();
    const ta = typeof document !== "undefined" ? document.getElementById("wheelItemsInput") : null;
    if (ta && kind !== "custom") ta.value = wheelItems.join("\n");
    drawWheelCanvas(wheelAngle);
  }

  function finalizeWinner(finalAngle) {
    wheelSpinning = false;
    wheelAngle = finalAngle;
    drawWheelCanvas(wheelAngle);
    const items = wheelItems.length ? wheelItems : ["A", "B"];
    const step = (Math.PI * 2) / items.length;
    // Pointer sits at top (-PI/2)
    const norm = ((-Math.PI / 2 - wheelAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const winIdx = Math.floor(norm / step) % items.length;
    wheelLastWinner = items[winIdx];
    const comment = MEME_COMMENTS[Math.floor(Math.random() * MEME_COMMENTS.length)];
    const resEl = typeof document !== "undefined" ? document.getElementById("wheelResultBox") : null;
    if (resEl) {
      resEl.innerHTML = `
        <div class="wheel-result-card">
          <div style="font-size:11.5px;opacity:.8;">${esc(tr("wheelWinnerLabel", "🎉 命運的選擇"))}</div>
          <div style="font-size:18px;font-weight:900;margin:3px 0;">${esc(wheelLastWinner)}</div>
          <div style="font-size:11.5px;">${esc(comment)}</div>
          <button class="mini-btn" type="button" style="margin-top:6px;" onclick="window.JpgoWheel.copyResult()">${esc(tr("wheelCopyBtn", "📋 複製結果"))}</button>
        </div>
      `;
    }
    return wheelLastWinner;
  }

  function spin() {
    if (wheelSpinning) return wheelLastWinner;
    parseTextareaItems();
    if (wheelItems.length < 2) wheelItems = QUEUE_DEFAULTS.slice();
    const targetDelta = Math.PI * 2 * (4 + Math.random() * 2) + Math.random() * Math.PI * 2;
    const startAngle = wheelAngle;
    const endAngle = startAngle + targetDelta;

    const canAnimate = typeof requestAnimationFrame === "function" && typeof location !== "undefined" && (location.protocol === "http:" || location.protocol === "https:");
    if (!canAnimate) {
      return finalizeWinner(endAngle);
    }

    wheelSpinning = true;
    const startTs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const dur = 2400;
    const tick = now => {
      const tNow = now || Date.now();
      const p = Math.min(1, (tNow - startTs) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      drawWheelCanvas(startAngle + targetDelta * eased);
      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        finalizeWinner(endAngle);
      }
    };
    requestAnimationFrame(tick);
    return "";
  }

  function copyResult() {
    if (!wheelLastWinner) return;
    copyText(`🎰 JPGO 轉盤結果：${wheelLastWinner}`, "已複製轉盤結果！");
  }

  function openWheelModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("wheel");
    if (!modal) return;
    if (!wheelItems.length) wheelItems = collectFoodOptions();
    wheelLastWinner = "";
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>${esc(tr("wheelModalTitle", "🎰 日本旅伴迷因決策轉盤"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="mini-btn" type="button" onclick="window.JpgoWheel.setPreset('food')">${esc(tr("wheelPresetFood", "🍜 吃什麼"))}</button>
          <button class="mini-btn" type="button" onclick="window.JpgoWheel.setPreset('queue')">${esc(tr("wheelPresetQueue", "🙋 誰去排隊"))}</button>
          <button class="mini-btn" type="button" onclick="window.JpgoWheel.setPreset('custom')">${esc(tr("wheelPresetCustom", "🎯 自訂選項"))}</button>
        </div>
        <div class="wheel-canvas-wrap">
          <div class="wheel-pointer">▼</div>
          <canvas id="jpgoWheelCanvas" width="260" height="260"></canvas>
        </div>
        <button class="btn btn-primary" type="button" style="width:100%;font-size:14.5px;font-weight:900;" onclick="window.JpgoWheel.spin()">${esc(tr("wheelSpinBtn", "🎰 開始轉！"))}</button>
        <div id="wheelResultBox"></div>
        <textarea id="wheelItemsInput" rows="4" style="width:100%;padding:8px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;" onchange="window.JpgoWheel.setPreset('custom')">${esc(wheelItems.join("\n"))}</textarea>
      </div>
    `;
    drawWheelCanvas(wheelAngle);
  }

  window.JpgoWheel = {
    setPreset,
    spin,
    copyResult,
    openModal: openWheelModal,
  };
})();
