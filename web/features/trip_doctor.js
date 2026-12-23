// JPGO v50 Feature Module: Client Error Beacon, Trip Health Check, Smart Nearby Swap & Luggage Gap Tips
(() => {
  "use strict";

  const APP_VERSION = "v56";

  function getApp() {
    return window.JPGO_APP || {};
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

  function distKm(a, b) {
    const app = getApp();
    if (typeof app.haversineKm === "function") return app.haversineKm(a.lat, a.lng, b.lat, b.lng);
    const toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR;
    const dLng = (b.lng - a.lng) * toR;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function calcRouteKm(stops, startAnchor, endAnchor, costFn = distKm) {
    let total = 0;
    if (stops.length === 0) {
      if (startAnchor && endAnchor && Number.isFinite(startAnchor.lat) && Number.isFinite(endAnchor.lat)) {
        total += distKm(startAnchor, endAnchor);
      }
      return total;
    }
    if (startAnchor && Number.isFinite(startAnchor.lat) && Number.isFinite(startAnchor.lng)) {
      total += distKm(startAnchor, stops[0]);
    }
    for (let i = 1; i < stops.length; i++) {
      total += costFn(stops[i - 1], stops[i]);
    }
    if (endAnchor && Number.isFinite(endAnchor.lat) && Number.isFinite(endAnchor.lng)) {
      total += distKm(stops[stops.length - 1], endAnchor);
    }
    return total;
  }

  function parseHHMM(str) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || "").trim());
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isInteger(h) || !Number.isInteger(mm) || h < 0 || h > 23 || mm < 0 || mm > 59) return null;
    return h * 60 + mm;
  }

  function fmtHHMM(min) {
    const m = Math.max(0, Math.min(1439, Math.round(min)));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  function basename(p) {
    const s = String(p || "");
    const parts = s.split(/[\\/]/);
    return (parts[parts.length - 1] || s).split("?")[0].slice(0, 80);
  }

  function findLeastCrowdedOtherDay(plan, excludeIdx) {
    let bestDay = -1;
    let bestLen = Infinity;
    for (let i = 0; i < plan.days.length; i++) {
      if (i === excludeIdx) continue;
      const len = (plan.days[i] || []).length;
      if (len < bestLen) {
        bestLen = len;
        bestDay = i;
      }
    }
    return bestDay;
  }

  // ============================================================
  // 📡 1. Client Error Beacon (Zero-cost self-hosted observability)
  // ============================================================
  const beaconSeen = new Set();
  let beaconCount = 0;
  const BEACON_MAX = 3;

  function sendBeacon(kind, msg, src, line, col) {
    try {
      const proto = typeof location !== "undefined" ? String(location.protocol || "") : "";
      if (proto !== "http:" && proto !== "https:") return;
      if (beaconCount >= BEACON_MAX) return;
      const cleanMsg = String(msg || "unknown").slice(0, 200);
      const cleanLine = Number.isFinite(Number(line)) ? Number(line) : 0;
      const dedupKey = `${cleanMsg}:${cleanLine}`;
      if (beaconSeen.has(dedupKey)) return;
      beaconSeen.add(dedupKey);
      beaconCount++;

      const app = getApp();
      const payload = {
        v: APP_VERSION,
        kind: String(kind || "error").slice(0, 16),
        msg: cleanMsg,
        src: basename(src),
        line: cleanLine,
        col: Number.isFinite(Number(col)) ? Number(col) : 0,
        lang: String(app.getCurrentLang?.() || "zh").slice(0, 8),
        path: String(location.pathname || "/").slice(0, 80),
        ua: String(typeof navigator !== "undefined" ? navigator.userAgent || "" : "").slice(0, 120),
      };
      if (typeof fetch === "function") {
        fetch("/api/client-error", {
          method: "POST",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      }
    } catch {}
  }

  try {
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("error", ev => {
        try {
          if (!ev) return;
          const msg = ev.message || ev.error?.message || "";
          if (!msg) return;
          sendBeacon("error", msg, ev.filename || "", ev.lineno || 0, ev.colno || 0);
        } catch {}
      });
      window.addEventListener("unhandledrejection", ev => {
        try {
          const reason = ev?.reason;
          const msg = typeof reason === "string" ? reason : (reason?.message || "");
          if (!msg || msg.includes("offline-test") || msg.includes("Failed to fetch")) return;
          sendBeacon("rejection", msg, "", 0, 0);
        } catch {}
      });
    }
  } catch {}

  window.JpgoErrorBeacon = {
    report: sendBeacon,
    getSentCount: () => beaconCount,
  };

  // ============================================================
  // 🩺 2. Trip Health Check (6 Rules + 1-Tap Fixes)
  // ============================================================
  const PENALTIES = { high: 15, med: 8, low: 4 };

  function getEffectivePace(state, dayIdx) {
    const ov = Number(state?.planDayPaces?.[dayIdx]);
    if (ov > 0) return ov;
    const pSel = typeof document !== "undefined" ? document.getElementById("planPaceSelect") : null;
    return Number((pSel && pSel.value) || state?.planPace || 10);
  }

  function analyze() {
    const app = getApp();
    const state = app.state;
    const plan = state?.plan;
    if (!plan || !Array.isArray(plan.days) || plan.days.length === 0) {
      return { score: 100, grade: "green", issues: [] };
    }
    const issues = [];
    const usedIds = new Set(plan.days.flat());
    const nDays = plan.days.length;
    const foodCats = app.FOOD_CATS || new Set(["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "咖啡・甜點・烘焙"]);
    const activeMode = plan.travelMode || state.planTravelMode;

    for (let d = 0; d < nDays; d++) {
      const stopIds = plan.days[d] || [];
      const stops = stopIds.map(id => app.placeById?.get(id)).filter(Boolean);
      if (stops.length === 0) continue;
      const { startAnchor, endAnchor } = app.getDayStartEndAnchors?.(plan, d) || { startAnchor: null, endAnchor: null };
      const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, d) : { stopEvents: [], dateInfo: { iso: "" } };
      const stopEvents = sched.stopEvents || [];
      const iso = sched.dateInfo?.iso || "";

      // Rule 1: Opening hours conflicts
      if (window.JpgoHours?.checkStopScheduleConflict) {
        for (let s = 0; s < stops.length; s++) {
          const p = stops[s];
          if (!p?.oh) continue;
          const ev = stopEvents[s];
          const conflict = window.JpgoHours.checkStopScheduleConflict(p.oh, iso, ev?.startMin, ev?.endMin);
          if (conflict && conflict.conflict) {
            const name = app.displayPlaceTitle ? app.displayPlaceTitle(p) : p.title;
            if (conflict.reason === "closed_day") {
              issues.push({
                id: `closed:${d}:${p.id}`,
                dayIdx: d,
                severity: "high",
                text: tr("healthIssueClosedDay", `Day ${d + 1}「${name}」當天公休`, { d: d + 1, name }),
                fixable: nDays > 1,
                fix: { type: "swapDay", placeId: p.id },
              });
            } else {
              issues.push({
                id: `outside:${d}:${p.id}`,
                dayIdx: d,
                severity: "high",
                text: tr("healthIssueOutsideHours", `Day ${d + 1}「${name}」排在非營業時間`, { d: d + 1, name }),
                fixable: true,
                fix: { type: "editTime", placeId: p.id },
              });
            }
          }
        }
      }

      // Rule 2: No lunch scheduled (11:00–14:30 overlap when stops >= 4)
      if (stops.length >= 4 && stopEvents.length === stops.length) {
        const hasLunch = stops.some((p, i) => {
          if (!foodCats.has(p.cat)) return false;
          const ev = stopEvents[i];
          return ev && Math.min(ev.endMin, 14 * 60 + 30) - Math.max(ev.startMin, 11 * 60) > 0;
        });
        if (!hasLunch) {
          let bestIdx = 0;
          let bestDiff = Infinity;
          stopEvents.forEach((ev, i) => {
            const diff = Math.abs((ev?.startMin ?? 0) - 12 * 60 - 30);
            if (diff < bestDiff) { bestDiff = diff; bestIdx = i; }
          });
          const anchor = stops[bestIdx];
          let foodCand = null;
          let foodDist = Infinity;
          for (const p of (app.PLACES || [])) {
            if (usedIds.has(p.id) || !foodCats.has(p.cat)) continue;
            if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
            const km = distKm(anchor, p);
            if (km <= 2.5 && km < foodDist) {
              foodDist = km;
              foodCand = p;
            }
          }
          issues.push({
            id: `nolunch:${d}`,
            dayIdx: d,
            severity: "med",
            text: tr("healthIssueNoLunch", `Day ${d + 1} 午餐時段（11:00–14:30）沒有排餐廳`, { d: d + 1 }),
            fixable: Boolean(foodCand),
            fix: foodCand ? { type: "insertLunch", afterIdx: bestIdx, placeId: foodCand.id } : null,
          });
        }
      }

      // Rule 3: Route zigzag (> 1.25× optimized AND > 3 km extra)
      if (stops.length >= 3 && typeof app.optimizeDayOrder === "function") {
        const subwayAware = Boolean(window.JpgoSubway?.isSubwayContext?.(stops, { travelMode: activeMode, passIds: plan.passIds }));
        const legCost = (subwayAware && window.JpgoSubway?.transitCostKm) ? window.JpgoSubway.transitCostKm : distKm;
        const curKm = calcRouteKm(stops, startAnchor, endAnchor, legCost);
        const optStops = app.optimizeDayOrder(stops.slice(), startAnchor, endAnchor, { subwayAware });
        const optKm = calcRouteKm(optStops, startAnchor, endAnchor, legCost);
        const extraKm = curKm - optKm;
        if (optKm > 0 && curKm > optKm * 1.25 && extraKm > 3) {
          issues.push({
            id: `zigzag:${d}`,
            dayIdx: d,
            severity: "med",
            text: tr("healthIssueZigzag", `Day ${d + 1} 路線折返明顯，重排可省約 ${extraKm.toFixed(1)} km`, { d: d + 1, km: extraKm.toFixed(1) }),
            fixable: true,
            fix: { type: "reorder", orderIds: optStops.map(p => p.id) },
          });
        }
      }

      // Rule 4: Day overload (endMin >= 21:30 & effective pace <= 10)
      const lastEv = stopEvents[stopEvents.length - 1];
      const effPace = getEffectivePace(state, d);
      if (lastEv && lastEv.endMin >= 21 * 60 + 30 && effPace <= 10) {
        const targetDay = nDays > 1 ? findLeastCrowdedOtherDay(plan, d) : -1;
        const canRebalance = targetDay >= 0 && stops.length > 1 && (plan.days[targetDay].length + 1) < stops.length && plan.days[targetDay].length < effPace;
        issues.push({
          id: `overload:${d}`,
          dayIdx: d,
          severity: "med",
          text: tr("healthIssueOverload", `Day ${d + 1} 排到 ${fmtHHMM(lastEv.endMin)}，強度偏滿`, { d: d + 1, time: fmtHHMM(lastEv.endMin) }),
          fixable: canRebalance,
          fix: canRebalance ? { type: "moveLast", toDay: targetDay } : null,
        });
      }

      // Rule 5: Day 1 late arrival (>= 15:00 & > 4 stops)
      if (d === 0 && stops.length > 4) {
        const arrMin = parseHHMM(state.planArriveTime);
        if (arrMin != null && arrMin >= 15 * 60) {
          const targetDay = nDays > 1 ? findLeastCrowdedOtherDay(plan, 0) : -1;
          issues.push({
            id: `latearr:${d}`,
            dayIdx: d,
            severity: "med",
            text: tr("healthIssueLateArrival", `Day ${d + 1} 傍晚後才抵達，建議減少至 4 站內（目前 ${stops.length} 站）`, { d: d + 1, n: stops.length }),
            fixable: targetDay >= 0,
            fix: targetDay >= 0 ? { type: "moveLast", toDay: targetDay } : null,
          });
        }
      }

      // Rule 6: Late return / last-train risk (non-drive, endAnchor > 20 km, endMin >= 20:30)
      if (activeMode !== "drive" && endAnchor && lastEv && lastEv.endMin >= 20 * 60 + 30) {
        const lastStop = stops[stops.length - 1];
        if (lastStop && Number.isFinite(endAnchor.lat) && Number.isFinite(endAnchor.lng)) {
          const backKm = distKm(lastStop, endAnchor);
          if (backKm > 20) {
            issues.push({
              id: `lateret:${d}`,
              dayIdx: d,
              severity: "low",
              text: tr("healthIssueLateReturn", `Day ${d + 1} 末站距住宿/機場 ${backKm.toFixed(1)} km，請留意末班車`, { d: d + 1, km: backKm.toFixed(1) }),
              fixable: false,
              fix: null,
            });
          }
        }
      }
    }

    const totalPenalty = issues.reduce((s, it) => s + (PENALTIES[it.severity] || 4), 0);
    const score = Math.max(0, Math.min(100, 100 - totalPenalty));
    const grade = score >= 85 ? "green" : (score >= 65 ? "yellow" : "red");
    return { score, grade, issues };
  }

  function applyOneFix(issue) {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !issue?.fixable || !issue.fix) return false;
    const d = issue.dayIdx;
    const f = issue.fix;
    if (f.type === "swapDay") {
      return Boolean(window.JpgoHours?.autoSwapConflictDay?.(d, f.placeId));
    }
    if (f.type === "editTime") {
      app.closeFeatureModal?.();
      window.toggleStopTimeEditor?.(d, f.placeId);
      return true;
    }
    if (f.type === "insertLunch") {
      if (!plan.days[d] || !app.placeById?.get(f.placeId)) return false;
      plan.days[d].splice(f.afterIdx + 1, 0, f.placeId);
      window.planCommitEdit?.(tr("healthFixedToast", "已完成一鍵健檢修復"));
      return true;
    }
    if (f.type === "reorder") {
      if (!plan.days[d] || !Array.isArray(f.orderIds)) return false;
      plan.days[d] = f.orderIds.slice();
      window.planCommitEdit?.(tr("healthFixedToast", "已完成一鍵健檢修復"));
      return true;
    }
    if (f.type === "moveLast") {
      const len = (plan.days[d] || []).length;
      if (len < 2 || !plan.days[f.toDay]) return false;
      if (typeof window.planMoveStopToDay === "function") {
        window.planMoveStopToDay(d, len - 1, f.toDay);
      } else {
        const [moved] = plan.days[d].splice(len - 1, 1);
        plan.days[f.toDay].push(moved);
      }
      window.planCommitEdit?.(tr("healthFixedToast", "已完成一鍵健檢修復"));
      return true;
    }
    return false;
  }

  function fix(index) {
    const rep = analyze();
    const issue = rep.issues[index];
    if (!issue) return false;
    const ok = applyOneFix(issue);
    if (issue.fix?.type !== "editTime") renderHealthModal();
    return ok;
  }

  function fixAll() {
    let fixedCount = 0;
    for (let round = 0; round < 10; round++) {
      const rep = analyze();
      const target = rep.issues.find(x => x.fixable && x.fix && x.fix.type !== "editTime");
      if (!target) break;
      const ok = applyOneFix(target);
      if (!ok) break;
      fixedCount++;
    }
    renderHealthModal();
    if (fixedCount > 0) getApp().showToast?.(tr("healthFixedToast", "已完成一鍵健檢修復"));
    return fixedCount;
  }

  function renderHealthModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("health");
    if (!modal) return;
    const rep = analyze();
    const colorMap = { green: "#10b981", yellow: "#f59e0b", red: "#ef4444" };
    const badgeColor = colorMap[rep.grade] || "#10b981";
    const autoFixableCount = rep.issues.filter(x => x.fixable && x.fix?.type !== "editTime").length;

    const grouped = new Map();
    rep.issues.forEach((it, idx) => {
      if (!grouped.has(it.dayIdx)) grouped.set(it.dayIdx, []);
      grouped.get(it.dayIdx).push({ it, idx });
    });

    const listHtml = rep.issues.length === 0
      ? `<div class="health-empty-ok">✅ ${esc(tr("healthAllGood", "行程結構非常健康，沒有發現明顯地雷！"))}</div>`
      : Array.from(grouped.entries()).sort((a, b) => a[0] - b[0]).map(([d, items]) => `
          <div class="health-day-group">
            <div class="health-day-title">Day ${d + 1}</div>
            ${items.map(({ it, idx }) => `
              <div class="health-issue-row sev-${it.severity}">
                <div class="health-issue-text">${it.severity === "high" ? "🔴" : (it.severity === "med" ? "🟡" : "🔵")} ${esc(it.text)}</div>
                ${it.fixable ? `<button class="mini-btn health-fix-btn" type="button" onclick="window.JpgoHealth.fix(${idx})">${esc(tr("healthFixBtn", "一鍵修復"))}</button>` : ""}
              </div>
            `).join("")}
          </div>
        `).join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>${esc(tr("healthModalTitle", "🩺 行程健檢報告"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="health-score-card" style="border-color:${badgeColor};">
          <div class="health-score-num" style="color:${badgeColor};">${rep.score}</div>
          <div class="health-score-meta">
            <div class="health-score-lbl">${esc(tr("healthScoreLabel", "健檢分數"))}</div>
            <div class="health-score-sub">${rep.issues.length === 0 ? "🟢 OK" : (rep.grade === "green" ? "🟢" : (rep.grade === "yellow" ? "🟡" : "🔴"))} · ${rep.issues.length}</div>
          </div>
          ${autoFixableCount > 0 ? `<button class="btn btn-primary" type="button" onclick="window.JpgoHealth.fixAll()">${esc(tr("healthFixAllBtn", "全部可修復一鍵修好"))}</button>` : ""}
        </div>
        ${listHtml}
      </div>
    `;
  }

  function openModal() {
    const app = getApp();
    if (!app.state?.plan || !app.state.plan.days?.length) {
      app.showToast?.(tr("healthNoPlanToast", "請先自動生成行程再進行健檢！"));
      return;
    }
    renderHealthModal();
  }

  window.JpgoHealth = { analyze, fix, fixAll, openModal };

  // ============================================================
  // 🔀 3. Smart Nearby Swap Picker
  // ============================================================
  function getCandidates(dayIdx, stopIdx) {
    const app = getApp();
    const plan = app.state?.plan;
    const curId = plan?.days?.[dayIdx]?.[stopIdx];
    const cur = curId != null ? app.placeById?.get(curId) : null;
    if (!cur || !Number.isFinite(cur.lat) || !Number.isFinite(cur.lng)) return [];

    const used = new Set((plan.days || []).flat());
    used.add(cur.id);
    const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, dayIdx) : null;
    const slotEv = sched?.stopEvents?.[stopIdx] || null;
    const iso = sched?.dateInfo?.iso || "";

    const basePool = (app.PLACES || []).filter(p => p && !used.has(p.id) && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    const rings = [1.5, 3, 6, Infinity];
    let picked = [];

    for (const radius of rings) {
      const candidates = [];
      for (const p of basePool) {
        if (radius === Infinity) {
          if (!cur.pref || p.pref !== cur.pref) continue;
        }
        const km = distKm(cur, p);
        if (radius !== Infinity && km > radius) continue;
        let isOpenOk = null;
        let hoursText = "";
        if (p.oh && window.JpgoHours?.checkStopScheduleConflict && slotEv && iso) {
          const chk = window.JpgoHours.checkStopScheduleConflict(p.oh, iso, slotEv.startMin, slotEv.endMin);
          if (chk && chk.conflict) continue;
          isOpenOk = true;
          hoursText = chk?.openText || "";
        }
        const sameCat = p.cat === cur.cat;
        const score = km + (sameCat ? 0 : 1.2);
        candidates.push({
          place: p,
          km,
          walkMin: Math.max(1, Math.round((km * 1000) / 80)),
          hoursText,
          isOpenOk,
          score,
        });
      }
      if (candidates.length >= 5 || radius === Infinity) {
        picked = candidates.sort((a, b) => a.score - b.score).slice(0, 5);
        break;
      }
    }

    return picked.map(({ place, km, walkMin, hoursText, isOpenOk }) => ({ place, km, walkMin, hoursText, isOpenOk }));
  }

  function openSwapModal(dayIdx, stopIdx) {
    const app = getApp();
    const curId = app.state?.plan?.days?.[dayIdx]?.[stopIdx];
    const cur = curId != null ? app.placeById?.get(curId) : null;
    if (!cur) return;
    const modal = app.openFeatureModal?.("smart-swap");
    if (!modal) return;
    const name = app.displayPlaceTitle ? app.displayPlaceTitle(cur) : cur.title;
    const cands = getCandidates(dayIdx, stopIdx);
    const icons = app.CAT_ICONS || {};

    const bodyHtml = cands.length === 0
      ? `<div class="health-empty-ok">${esc(tr("swapNoneNearby", "附近暫無其他合適備胎景點，可試試隨機換一個。"))}</div>`
      : cands.map(c => {
          const p = c.place;
          const pName = app.displayPlaceTitle ? app.displayPlaceTitle(p) : p.title;
          const pCat = app.displayCat ? app.displayCat(p.cat) : p.cat;
          const kmTxt = c.km < 1 ? `${Math.round(c.km * 1000)}m` : `${c.km.toFixed(1)}km`;
          const hrsBadge = c.isOpenOk
            ? `<span class="swap-hrs-ok">🟢 ${esc(tr("swapOpenOk", "此時段營業"))}</span>`
            : `<span class="swap-hrs-unk">${esc(tr("swapHoursUnknown", "營業時間未登錄"))}</span>`;
          return `
            <div class="swap-cand-row">
              <div class="swap-cand-main">
                <div class="swap-cand-name">${icons[p.cat] || "📍"} ${esc(pName)}</div>
                <div class="swap-cand-sub">${esc(pCat)} · ${kmTxt} · ${esc(tr("swapWalkMin", `步行約 ${c.walkMin} 分`, { m: c.walkMin }))} · ${hrsBadge}</div>
              </div>
              <button class="btn btn-primary" type="button" onclick="window.planReplaceStop(${dayIdx}, ${stopIdx}, ${p.id})">${esc(tr("swapReplaceBtn", "替換"))}</button>
            </div>
          `;
        }).join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>${esc(tr("swapModalTitle", `附近備胎挑選：${name}`, { name }))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:8px;">
        ${bodyHtml}
        <button class="btn" type="button" style="width:100%;margin-top:4px;" onclick="window.JPGO_APP.closeFeatureModal(); window.planSwapStop(${dayIdx}, ${stopIdx}, true)">${esc(tr("swapRandomBtn", "🎲 隨機換一個"))}</button>
      </div>
    `;
  }

  window.JpgoSmartSwap = { getCandidates, open: openSwapModal };

  // ============================================================
  // 🧳 4. Arrival / Departure Luggage Gap Cards
  // ============================================================
  function buildLockerUrl(lat, lng) {
    return `https://www.google.com/maps/search/${encodeURIComponent("コインロッカー")}/@${lat.toFixed(5)},${lng.toFixed(5)},16z`;
  }

  function buildDayLuggageHtml({ dayIdx, nDays, stops, startAnchor, endAnchor }) {
    const showArrive = dayIdx === 0 && startAnchor?.kind === "airport";
    const showDepart = dayIdx === nDays - 1 && endAnchor?.kind === "airport";
    if (!showArrive && !showDepart) return "";

    const sections = [];
    if (showArrive) {
      const ref = (stops && stops[0]) || startAnchor;
      const lockerUrl = (ref && Number.isFinite(ref.lat) && Number.isFinite(ref.lng)) ? buildLockerUrl(ref.lat, ref.lng) : "";
      sections.push(`
        <div class="luggage-gap-sec">
          <div class="luggage-gap-text">${esc(tr("luggageArriveTip", "飯店多半 15:00 後才能入住，建議用機場宅急便寄到當晚飯店，或使用首站附近大型置物櫃（約 ¥700–1,000）。"))}</div>
          <div class="luggage-gap-links">
            ${lockerUrl ? `<a class="mini-btn" href="${esc(lockerUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("luggageLockerLink", "🔒 搜附近置物櫃"))} ↗</a>` : ""}
            <a class="mini-btn" href="https://cloak.ecbo.io/" target="_blank" rel="noopener noreferrer">${esc(tr("luggageEcboLink", "🧳 ecbo cloak 寄放"))} ↗</a>
          </div>
        </div>
      `);
    }
    if (showDepart) {
      const ref = (stops && stops[stops.length - 1]) || endAnchor;
      const lockerUrl = (ref && Number.isFinite(ref.lat) && Number.isFinite(ref.lng)) ? buildLockerUrl(ref.lat, ref.lng) : "";
      sections.push(`
        <div class="luggage-gap-sec">
          <div class="luggage-gap-text">${esc(tr("luggageDepartTip", "退房後通常可免費寄放飯店櫃台，或改用往機場路線上的車站置物櫃，輕鬆玩到去機場前！"))}</div>
          <div class="luggage-gap-links">
            ${lockerUrl ? `<a class="mini-btn" href="${esc(lockerUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("luggageLockerLink", "🔒 搜附近置物櫃"))} ↗</a>` : ""}
            <a class="mini-btn" href="https://cloak.ecbo.io/" target="_blank" rel="noopener noreferrer">${esc(tr("luggageEcboLink", "🧳 ecbo cloak 寄放"))} ↗</a>
          </div>
        </div>
      `);
    }

    return `
      <div class="luggage-gap-card">
        <div class="luggage-gap-title">${esc(tr("luggageGapTitle", "🧳 行李空窗建議"))}</div>
        ${sections.join("")}
      </div>
    `;
  }

  window.JpgoLuggage = { buildDayLuggageHtml };
})();
