// JPGO v41 Feature Module: #14 Flight-Time-Aware Scheduling, #16 Knee HP Stamina System & #17 Per-Day Pace Intensity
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
  // ✈️ #14 Flight-Time-Aware Scheduling
  // ============================================================
  function parseHHMM(str) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || "").trim());
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isInteger(h) || !Number.isInteger(mm) || h < 0 || h > 23 || mm < 0 || mm > 59) return null;
    return h * 60 + mm;
  }

  function formatHHMM(totalMin) {
    const m = Math.max(0, Math.min(1439, Math.round(totalMin)));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  function getPaceWindowSpec(basePace) {
    const base = Math.max(1, Number(basePace) || 10);
    if (base >= 24) return { dayStart: 5 * 60 + 45, dayEnd: 23 * 60 + 30 };
    if (base >= 18) return { dayStart: 6 * 60 + 45, dayEnd: 23 * 60 + 30 };
    if (base >= 12) return { dayStart: 7 * 60 + 30, dayEnd: 23 * 60 };
    return { dayStart: 8 * 60 + 30, dayEnd: 22 * 60 };
  }

  function computeDayStopCap(dayIdx, totalDays, basePace, arriveTimeStr, departTimeStr) {
    const base = Math.max(1, Number(basePace) || 10);
    const arr = parseHHMM(arriveTimeStr);
    const dep = parseHHMM(departTimeStr);
    const { dayStart, dayEnd } = getPaceWindowSpec(base);
    const minPerStop = Math.max(20, Math.min(75, Math.floor((dayEnd - dayStart) / base)));
    const minSingleStop = Math.min(55, minPerStop);
    let cap = base;
    if (totalDays === 1 && dayIdx === 0 && arr != null && dep != null) {
      const effStart = arr + 60;
      const airportBy = dep - 150;
      const availMin = Math.max(0, airportBy - effStart);
      const byTime = Math.floor(availMin / minPerStop);
      return Math.min(base, availMin >= minSingleStop ? Math.max(1, byTime) : 0);
    }
    if (dayIdx === 0 && arr != null) {
      const effStart = arr + 60;
      const availMin = Math.max(0, dayEnd - effStart);
      const byTime = Math.floor(availMin / minPerStop);
      cap = Math.min(cap, availMin >= minSingleStop ? Math.max(1, byTime) : 0);
    }
    if (dayIdx === totalDays - 1 && dep != null) {
      const airportBy = dep - 150;
      const availMin = Math.max(0, airportBy - dayStart);
      const byTime = Math.floor(availMin / minPerStop);
      cap = Math.min(cap, availMin >= minSingleStop ? Math.max(1, byTime) : 0);
    }
    return cap;
  }

  function applyFlightCapsToBuckets(buckets, arriveTimeStr, departTimeStr, opts = {}) {
    if (!Array.isArray(buckets) || buckets.length === 0) return buckets;
    const arr = parseHHMM(arriveTimeStr);
    const dep = parseHHMM(departTimeStr);
    if (arr == null && dep == null) return buckets;

    const out = buckets.map(b => b.slice());
    const n = out.length;
    const basePace = Math.max(1, Number(opts?.basePace) || Math.max(...out.map(b => b.length), 1));
    const preserveAll = Boolean(opts?.preserveAll);

    if (n === 1) {
      const cap0 = computeDayStopCap(0, 1, basePace, arriveTimeStr, departTimeStr);
      out[0] = out[0].slice(0, cap0);
      return out;
    }

    const overflow = [];
    const cap0 = arr != null ? computeDayStopCap(0, n, basePace, arriveTimeStr, departTimeStr) : basePace;
    const capLast = dep != null ? computeDayStopCap(n - 1, n, basePace, arriveTimeStr, departTimeStr) : basePace;

    if (arr != null && out[0].length > cap0) {
      overflow.push(...out[0].slice(cap0));
      out[0] = out[0].slice(0, cap0);
    }

    if (dep != null && out[n - 1].length > capLast) {
      overflow.push(...out[n - 1].slice(capLast));
      out[n - 1] = out[n - 1].slice(0, capLast);
    }

    if (overflow.length > 0) {
      if (n >= 3) {
        const targetDays = Array.from({ length: n - 2 }, (_, i) => i + 1);
        let ptr = 0;
        for (const item of overflow) {
          if (preserveAll) {
            out[targetDays[ptr % targetDays.length]].push(item);
            ptr++;
          } else {
            let placed = false;
            for (let t = 0; t < targetDays.length; t++) {
              const dIdx = targetDays[(ptr + t) % targetDays.length];
              if (out[dIdx].length < basePace) {
                out[dIdx].push(item);
                ptr = (ptr + t + 1) % targetDays.length;
                placed = true;
                break;
              }
            }
            if (!placed) break;
          }
        }
      } else {
        for (const item of overflow) {
          if (arr == null && out[0].length < cap0) out[0].push(item);
          else if (dep == null && out[1].length < capLast) out[1].push(item);
          else if (out[0].length < cap0) out[0].push(item);
          else if (out[1].length < capLast) out[1].push(item);
        }
      }
    }
    return out;
  }

  function adjustScheduleForFlights(dayIdx, totalDays, startAnchor, endAnchor, arriveTimeStr, departTimeStr) {
    const out = { arriveStartMin: null, arriveEndMin: null, departAirportByMin: null, departFlightMin: null, flightNote: "" };
    if (dayIdx === 0 && startAnchor?.kind === "airport") {
      const arr = parseHHMM(arriveTimeStr);
      if (arr != null) {
        out.arriveStartMin = Math.min(1438, arr);
        out.arriveEndMin = Math.min(1439, Math.max(out.arriveStartMin + 1, arr + 60));
        out.flightNote = sc(`✈️ 航班 ${formatHHMM(arr)} 落地（預留 60m 通關領行李，${formatHHMM(out.arriveEndMin)} 出發）`);
      }
    }
    if (dayIdx === totalDays - 1 && endAnchor?.kind === "airport") {
      const dep = parseHHMM(departTimeStr);
      if (dep != null) {
        out.departFlightMin = Math.min(1439, Math.max(1, dep));
        out.departAirportByMin = Math.max(0, Math.min(out.departFlightMin - 1, dep - 150));
        const note2 = sc(`🛫 航班 ${formatHHMM(dep)} 起飛（強制於 ${formatHHMM(out.departAirportByMin)} 前抵達機場報到）`);
        out.flightNote = out.flightNote ? `${out.flightNote} · ${note2}` : note2;
      }
    }
    return out;
  }

  // ============================================================
  // ❤️ #16 Knee HP Stamina System
  // ============================================================
  function computeTripKneeHp(plan) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days)) return { days: [], lowestDayIdx: -1 };
    const days = [];
    let prevCarryFatigue = 0;
    let lowestHp = 101;
    let lowestDayIdx = -1;

    plan.days.forEach((dayIds, idx) => {
      const stops = (dayIds || []).map(id => app.placeById?.get(id)).filter(Boolean);
      const metrics = app.planDayMetrics?.get(idx);
      let km = 0;
      if (metrics && Number.isFinite(metrics.totalKm)) {
        km = metrics.totalKm;
      } else {
        for (let i = 0; i < stops.length - 1; i++) {
          km += (app.haversineKm?.(stops[i].lat, stops[i].lng, stops[i + 1].lat, stops[i + 1].lng) || 0) * 1.25;
        }
      }

      const onsenCount = stops.filter(p => p.cat === "溫泉・住宿飯店").length;
      const cafeCount = stops.filter(p => p.cat === "咖啡・甜點・烘焙").length;
      const rawDrain = Math.round(stops.length * 6.5 + Math.min(45, km * 0.9) + prevCarryFatigue);
      const recovery = onsenCount * 28 + Math.min(16, cafeCount * 8);
      const hp = Math.max(0, Math.min(100, 100 - rawDrain + recovery));
      prevCarryFatigue = Math.max(0, Math.round((100 - hp) * 0.25));

      let status = "fresh";
      if (hp <= 15) status = "critical";
      else if (hp <= 40) status = "tired";
      else if (hp <= 70) status = "ok";

      if (hp < lowestHp) { lowestHp = hp; lowestDayIdx = idx; }
      days.push({ hp, drain: rawDrain, recovery, onsenCount, cafeCount, hasOnsen: onsenCount > 0, status, km: Math.round(km * 10) / 10 });
    });

    return { days, lowestDayIdx };
  }

  function renderDayHpHtml(dayIdx, hpInfo) {
    if (!hpInfo) return "";
    const color = hpInfo.status === "critical" ? "#e11d48" : (hpInfo.status === "tired" ? "#f59e0b" : (hpInfo.status === "ok" ? "#0ea5e9" : "#22c55e"));
    const rescueBtn = hpInfo.hp <= 15
      ? `<button class="mini-btn knee-rescue-btn" type="button" onclick="event.stopPropagation(); window.JpgoFlightHp.rescueKneeDay(${dayIdx})">${sc("♨️ 安插溫泉休養")}</button>`
      : "";
    const recPill = hpInfo.recovery > 0 ? `<span class="knee-rec-pill">♨️ +${hpInfo.recovery}</span>` : "";
    return `
      <div class="knee-hp-wrap">
        <div class="knee-hp-meta">
          <span>${sc("❤️ 膝蓋 HP")} <strong>${hpInfo.hp}</strong>/100 ${recPill}</span>
          ${rescueBtn}
        </div>
        <div class="knee-hp-bar"><div class="knee-hp-fill" style="width:${Math.max(4, hpInfo.hp)}%;background:${color};"></div></div>
      </div>
    `;
  }

  function rescueKneeDay(dayIdx) {
    const app = getApp();
    const dayIds = app.state?.plan?.days?.[dayIdx];
    if (!dayIds || !app.PLACES) return false;
    const stops = dayIds.map(id => app.placeById?.get(id)).filter(Boolean);
    const center = stops.length > 0
      ? { lat: stops.reduce((s, p) => s + p.lat, 0) / stops.length, lng: stops.reduce((s, p) => s + p.lng, 0) / stops.length }
      : { lat: 35.68, lng: 139.76 };
    const used = new Set((app.state.plan.days || []).flat());

    const findNearest = cat => app.PLACES
      .filter(p => p.cat === cat && !used.has(p.id))
      .map(p => ({ p, d: app.haversineKm?.(center.lat, center.lng, p.lat, p.lng) ?? 999 }))
      .sort((a, b) => a.d - b.d)[0];

    const pick = findNearest("溫泉・住宿飯店") || findNearest("咖啡・甜點・烘焙");
    if (!pick) {
      app.showToast?.(sc("附近找不到未排入的溫泉或咖啡休養點！"));
      return false;
    }

    // Trim excessive tail stops if day is overloaded so HP visibly improves
    let nextIds = dayIds.slice();
    if (nextIds.length > 6) nextIds = nextIds.slice(0, nextIds.length - 2);
    nextIds.push(pick.p.id);
    app.state.plan.days[dayIdx] = nextIds;
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    app.showToast?.(sc(`♨️ 已替 Day ${dayIdx + 1} 安插「${app.displayPlaceTitle?.(pick.p) || pick.p.title}」救回膝蓋！`));
    return true;
  }

  // ============================================================
  // 🔀 #17 Per-Day Different Pace Intensity Overrides
  // ============================================================
  const PACE_TIERS = [
    [1, "廢人(1)"],
    [2, "無障礙(2)"],
    [4, "ADHD(4)"],
    [6, "不負此行(6)"],
    [8, "時間大師(8)"],
    [10, "特種兵(10)"],
    [15, "調查兵團(15)"],
    [20, "甲亢哥(20)"],
    [30, "影分身(30)"],
  ];

  function getEffectivePace(dayIdx) {
    const app = getApp();
    const override = app.state?.planDayPaces?.[dayIdx];
    if (Number.isFinite(Number(override)) && Number(override) > 0) return Number(override);
    return Number(app.state?.planPace || 10);
  }

  function renderDayPaceSelectHtml(dayIdx) {
    const cur = getEffectivePace(dayIdx);
    const hasCustom = Boolean(getApp().state?.planDayPaces?.[dayIdx]);
    const opts = PACE_TIERS.map(([v, l]) => `<option value="${v}" ${cur === v ? "selected" : ""}>${sc(l)}</option>`).join("");
    return `<select class="plan-day-pace-sel ${hasCustom ? "is-custom" : ""}" title="${sc("切換此日專屬強度（單日瀏覽會連動主題與BGM）")}" onclick="event.stopPropagation()" onchange="window.JpgoFlightHp.setDayPace(${dayIdx}, Number(this.value))">${opts}</select>`;
  }

  function setDayPace(dayIdx, newPace) {
    const app = getApp();
    const state = app.state;
    if (!state?.plan?.days?.[dayIdx]) return false;
    const pace = Math.max(1, Math.min(30, Number(newPace) || 10));
    if (!state.planDayPaces) state.planDayPaces = {};
    state.planDayPaces[dayIdx] = pace;

    const currentIds = state.plan.days[dayIdx].slice();
    if (currentIds.length > pace) {
      state.plan.days[dayIdx] = currentIds.slice(0, pace);
    } else if (currentIds.length < pace && app.PLACES) {
      const used = new Set(state.plan.days.flat());
      const seed = app.placeById?.get(currentIds[0]);
      const pool = app.PLACES
        .filter(p => !used.has(p.id) && p.region !== "台灣（誤存）" && p.region !== "海外")
        .map(p => ({
          p,
          d: seed ? (app.haversineKm?.(seed.lat, seed.lng, p.lat, p.lng) ?? 999) : 999,
          samePref: seed && p.pref === seed.pref ? 0 : 1,
        }))
        .sort((a, b) => (a.samePref - b.samePref) || (a.d - b.d));
      const need = pace - currentIds.length;
      const added = pool.slice(0, need).map(x => x.p.id);
      const merged = [...currentIds, ...added].map(id => app.placeById?.get(id)).filter(Boolean);
      state.plan.days[dayIdx] = (typeof app.optimizeDayOrder === "function" ? app.optimizeDayOrder(merged) : merged).map(p => p.id);
    }

    if (pace === 10 || pace === 15) state.oliveThemeArmed = true;
    state.bgmMuted = false;
    state.bgmArmed = true;
    app.recomputePlanContinuity?.(state.plan);
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    if (state.planActiveDay === dayIdx) {
      app.syncPlanPaceStyle?.(true);
    }
    app.showToast?.(sc(`🎚️ Day ${dayIdx + 1} 專屬強度已設為 ${pace} 站（點「Day ${dayIdx + 1}」分頁切換主題與BGM）`));
    return true;
  }

  window.JpgoFlightHp = {
    parseHHMM,
    formatHHMM,
    computeDayStopCap,
    applyFlightCapsToBuckets,
    adjustScheduleForFlights,
    computeTripKneeHp,
    renderDayHpHtml,
    rescueKneeDay,
    getEffectivePace,
    renderDayPaceSelectHtml,
    setDayPace,
    PACE_TIERS,
  };
})();
