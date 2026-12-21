// JPGO v39 Feature Module: #5 OSM Opening Hours Guard & #6 Honest 29-Pass ROI Calculator
(() => {
  "use strict";

  const DAY_MAP = { su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6 };
  const MONTH_MAP = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };

  function getApp() {
    return window.JPGO_APP || {};
  }

  function expandDayToken(tok) {
    const clean = tok.trim().toLowerCase();
    if (!clean || clean === "ph" || clean === "sh") return [];
    const mRange = /^([a-z]{2})\s*-\s*([a-z]{2})$/.exec(clean);
    if (mRange && mRange[1] in DAY_MAP && mRange[2] in DAY_MAP) {
      const a = DAY_MAP[mRange[1]];
      const b = DAY_MAP[mRange[2]];
      const out = [];
      let cur = a;
      for (let guard = 0; guard < 7; guard++) {
        out.push(cur);
        if (cur === b) break;
        cur = (cur + 1) % 7;
      }
      return out;
    }
    if (clean in DAY_MAP) return [DAY_MAP[clean]];
    return [];
  }

  function expandMonthToken(tok) {
    const clean = tok.trim().toLowerCase();
    const mRange = /^([a-z]{3})\s*-\s*([a-z]{3})$/.exec(clean);
    if (mRange && mRange[1] in MONTH_MAP && mRange[2] in MONTH_MAP) {
      const a = MONTH_MAP[mRange[1]];
      const b = MONTH_MAP[mRange[2]];
      const out = [];
      let cur = a;
      for (let guard = 0; guard < 12; guard++) {
        out.push(cur);
        if (cur === b) break;
        cur = (cur % 12) + 1;
      }
      return out;
    }
    if (clean in MONTH_MAP) return [MONTH_MAP[clean]];
    return [];
  }

  function parseTimeWindows(str) {
    const out = [];
    const re = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g;
    let m;
    while ((m = re.exec(str))) {
      const s = Number(m[1]) * 60 + Number(m[2]);
      let e = Number(m[3]) * 60 + Number(m[4]);
      if (e <= s) e += 1440; // overnight window e.g. 11:00-03:00
      if (Number.isFinite(s) && Number.isFinite(e)) out.push([s, e]);
    }
    return out;
  }

  const parsedCache = new Map();

  function parseOpeningHours(oh) {
    const raw = String(oh || "").trim();
    if (!raw) return null;
    if (parsedCache.has(raw)) return parsedCache.get(raw);

    const stripped = raw.replace(/"[^"]*"/g, "").trim();
    if (/^24\s*\/\s*7$/i.test(stripped)) {
      const res = { alwaysOpen: true, rules: [], raw };
      parsedCache.set(raw, res);
      return res;
    }

    const parts = stripped.split(";").map(s => s.trim()).filter(Boolean);
    const rules = [];
    for (const part of parts) {
      const lower = part.toLowerCase();
      const isClosed = /\b(closed|off)\b/.test(lower);

      // Extract month selectors if present
      let months = null;
      const monthRe = /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:\s*-\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))?(?:\s*,\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:\s*-\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))?)*)\b/gi;
      const mMatch = monthRe.exec(part);
      if (mMatch) {
        const mSet = new Set();
        mMatch[1].split(",").forEach(t => expandMonthToken(t).forEach(x => mSet.add(x)));
        if (mSet.size > 0) months = mSet;
      }

      // Extract weekday selectors if present
      let days = null;
      const dayRe = /\b((?:mo|tu|we|th|fr|sa|su|ph|sh)(?:\s*-\s*(?:mo|tu|we|th|fr|sa|su))?(?:\s*,\s*(?:mo|tu|we|th|fr|sa|su|ph|sh)(?:\s*-\s*(?:mo|tu|we|th|fr|sa|su))?)*)\b/gi;
      const dMatch = dayRe.exec(part);
      if (dMatch) {
        const dSet = new Set();
        dMatch[1].split(",").forEach(t => expandDayToken(t).forEach(x => dSet.add(x)));
        if (dSet.size > 0) days = dSet;
        else if (isClosed && !months && /\b(ph|sh)\b/i.test(dMatch[1])) continue; // PH-only rule
      }

      const windows = isClosed ? [] : parseTimeWindows(part);
      if (isClosed) {
        if (!days && !months) continue; // ignore trailing standalone "; closed"
        rules.push({ months, days, closed: true, windows: [] });
      } else if (windows.length > 0) {
        rules.push({ months, days, closed: false, windows });
      }
    }

    const res = rules.length > 0 ? { alwaysOpen: false, rules, raw } : null;
    parsedCache.set(raw, res);
    return res;
  }

  function evalDaySchedule(parsed, dow, month) {
    if (!parsed) return { known: false, closed: false, windows: [] };
    if (parsed.alwaysOpen) return { known: true, closed: false, windows: [[0, 1440]] };

    // Later matching rules override earlier ones in OSM spec
    let matched = false;
    let closed = false;
    let windows = [];
    for (const r of parsed.rules) {
      if (r.months && month != null && !r.months.has(month)) continue;
      if (r.days && !r.days.has(dow)) continue;
      matched = true;
      if (r.closed) {
        closed = true;
        windows = [];
      } else {
        closed = false;
        windows = r.windows;
      }
    }
    if (!matched) {
      // If rules exist with explicit weekdays but none matched this day, treat as closed
      const hasDayRules = parsed.rules.some(r => r.days);
      return hasDayRules ? { known: true, closed: true, windows: [] } : { known: false, closed: false, windows: [] };
    }
    return { known: true, closed, windows };
  }

  function getJapanNow(dateObj = new Date()) {
    const utcMs = dateObj.getTime();
    const jst = new Date(utcMs + 9 * 3600 * 1000);
    return {
      dow: jst.getUTCDay(),
      month: jst.getUTCMonth() + 1,
      min: jst.getUTCHours() * 60 + jst.getUTCMinutes(),
    };
  }

  function fmtMin(m) {
    const mm = ((m % 1440) + 1440) % 1440;
    return `${String(Math.floor(mm / 60)).padStart(2, "0")}:${String(mm % 60).padStart(2, "0")}`;
  }

  function formatWindows(windows) {
    return windows.map(([s, e]) => `${fmtMin(s)}–${e >= 1440 ? fmtMin(e - 1440) + "+1" : fmtMin(e)}`).join(", ");
  }

  function isOpenNowJapan(oh, dateObj = new Date()) {
    const parsed = parseOpeningHours(oh);
    if (!parsed) return { known: false, open: false, ruleText: "" };
    if (parsed.alwaysOpen) return { known: true, open: true, ruleText: "24/7" };

    const now = getJapanNow(dateObj);
    const today = evalDaySchedule(parsed, now.dow, now.month);
    if (today.known && !today.closed) {
      for (const [s, e] of today.windows) {
        if (now.min >= s && now.min <= e) {
          return { known: true, open: true, ruleText: formatWindows(today.windows) };
        }
      }
    }
    // Check yesterday's overnight spill (e.g. 11:00-03:00 checked at 01:30 JST)
    const prevDow = (now.dow + 6) % 7;
    const prev = evalDaySchedule(parsed, prevDow, now.month);
    if (prev.known && !prev.closed) {
      for (const [s, e] of prev.windows) {
        if (e > 1440 && now.min <= e - 1440) {
          return { known: true, open: true, ruleText: formatWindows(prev.windows) };
        }
      }
    }
    return {
      known: today.known || prev.known,
      open: false,
      ruleText: today.closed ? "Closed" : formatWindows(today.windows),
    };
  }

  function checkStopScheduleConflict(oh, isoDate, startMin, endMin) {
    const parsed = parseOpeningHours(oh);
    if (!parsed || parsed.alwaysOpen) return { conflict: false, reason: null, openText: parsed?.alwaysOpen ? "24/7" : "" };
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ""));
    if (!m) return { conflict: false, reason: null, openText: "" };
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const dow = d.getUTCDay();
    const month = Number(m[2]);
    const daySched = evalDaySchedule(parsed, dow, month);
    if (!daySched.known) return { conflict: false, reason: null, openText: "" };
    if (daySched.closed) {
      return { conflict: true, reason: "closed_day", openText: String(oh || "").slice(0, 60) };
    }
    if (!Number.isFinite(startMin) || !Number.isFinite(endMin)) {
      return { conflict: false, reason: null, openText: formatWindows(daySched.windows) };
    }
    // Check overlap with at least one open window (allow small 15-min grace)
    const hasOverlap = daySched.windows.some(([s, e]) => Math.min(endMin, e) - Math.max(startMin, s) >= 15);
    if (!hasOverlap) {
      return { conflict: true, reason: "outside_hours", openText: formatWindows(daySched.windows) };
    }
    return { conflict: false, reason: null, openText: formatWindows(daySched.windows) };
  }

  function autoSwapConflictDay(dayIdx, placeId) {
    const app = getApp();
    const state = app.state;
    const place = app.placeById?.get(placeId);
    if (!state?.plan?.days?.[dayIdx] || !place || !place.oh) return false;

    const totalDays = state.plan.days.length;
    if (totalDays < 2) {
      app.showToast?.(app.t?.("hoursNoAltDayToast") || "目前僅有 1 天行程，無法對調日期");
      return false;
    }

    let targetDay = -1;
    for (let cand = 0; cand < totalDays; cand++) {
      if (cand === dayIdx) continue;
      const dateInfo = app.addDaysToIsoDate?.(state.planStartDate, cand);
      const res = checkStopScheduleConflict(place.oh, dateInfo?.iso, 720, 780);
      if (!res.conflict) {
        targetDay = cand;
        break;
      }
    }
    if (targetDay === -1) {
      app.showToast?.(app.t?.("hoursNoAltDayToast") || "找不到其他有營業的日子，建議更換景點");
      return false;
    }

    state.plan.days[dayIdx] = state.plan.days[dayIdx].filter(id => id !== placeId);
    state.plan.days[targetDay].push(placeId);
    const d1Places = state.plan.days[dayIdx].map(id => app.placeById.get(id)).filter(Boolean);
    const d2Places = state.plan.days[targetDay].map(id => app.placeById.get(id)).filter(Boolean);
    if (typeof app.optimizeDayOrder === "function") {
      if (d1Places.length > 1) state.plan.days[dayIdx] = app.optimizeDayOrder(d1Places).map(p => p.id);
      if (d2Places.length > 1) state.plan.days[targetDay] = app.optimizeDayOrder(d2Places).map(p => p.id);
    }
    app.recomputePlanContinuity?.(state.plan);
    app.savePlanDraft?.();
    app.renderPlanMapAndRoutes?.(false);
    const msg = app.t?.("hoursSwappedToast", { title: app.displayPlaceTitle?.(place) || place.title, d: targetDay + 1 })
      || `已將「${place.title}」移至有營業的 Day ${targetDay + 1}`;
    app.showToast?.(msg);
    return true;
  }

  window.JpgoHours = {
    parseOpeningHours,
    getJapanNow,
    isOpenNowJapan,
    checkStopScheduleConflict,
    autoSwapConflictDay,
  };

  // ============================================================
  // 🎫 #6 Honest 29-Pass ROI Calculator (Adult Official JPY Tiers)
  // ============================================================
  const PASS_PRICES_JPY = {
    tokyo_subway: { 1: 800, 2: 1200, 3: 1500 },
    jr_tokyo_wide: { 3: 15000 },
    hakone_kamakura: { 3: 7520, 2: 6100 },
    fuji_hakone: { 3: 9340 },
    kyoto_bus_subway: { 1: 1100, 2: 2000 },
    kansai_railway_pass: { 2: 5600, 3: 7000 },
    kansai_wide: { 5: 12000 },
    kintetsu_pass: { 1: 1800, 2: 3000, 5: 4900 },
    kansai_hiroshima: { 5: 17000 },
    sanyo_sanin: { 7: 23000 },
    takayama_hokuriku: { 5: 19800 },
    shoryudo_bus: { 3: 14000, 5: 20000 },
    alpine_takayama: { 5: 23800 },
    jr_ise_kumano: { 5: 16500 },
    jr_mt_fuji_shizuoka: { 3: 6500 },
    jr_hokuriku_arch: { 7: 30000 },
    jr_east_nagano_niigata: { 5: 27000 },
    sunq_bus: { 2: 6000, 3: 11000, 4: 14000 },
    jr_north_kyushu: { 3: 12000, 5: 15000 },
    jr_all_kyushu: { 3: 20000, 5: 22500, 7: 25000 },
    jr_south_kyushu: { 3: 10000 },
    fukuoka_tourist_pass: { 1: 2000 },
    okinawa_bus_pass: { 1: 2500, 2: 4000, 3: 5000 },
    jr_east_tohoku: { 5: 30000 },
    jr_east_south_hokkaido: { 6: 35000 },
    jr_tohoku_south_hokkaido: { 6: 30000 },
    sendai_marugoto: { 2: 2720 },
    jr_hokkaido: { 5: 20000, 7: 26000, 10: 32000 },
    all_shikoku: { 3: 12000, 4: 15000, 5: 17000, 7: 20000 },
  };

  function pickPassPriceJpy(pass, tripDays) {
    const table = PASS_PRICES_JPY[pass.id];
    if (!table) return { price: 0, days: Math.max(1, tripDays), count: 1 };
    const tiers = Object.keys(table).map(Number).sort((a, b) => a - b);
    const hit = tiers.find(d => d >= tripDays);
    if (hit !== undefined) {
      return { price: table[hit], days: hit, count: 1 };
    }
    const maxD = tiers[tiers.length - 1];
    // For multi-day trips slightly longer than one pass, recommend 1 pass covering core days (do not blindly double unless >1.7x)
    const count = tripDays > maxD * 1.7 ? Math.ceil(tripDays / maxD) : 1;
    return { price: table[maxD] * count, days: maxD * count, count };
  }

  function estimateLegFareJpy(km, isRailPass, isAirportLeg) {
    if (km < 0.8) return 0; // walkable
    if (isAirportLeg) {
      if (km >= 30) return Math.round(Math.min(3400, 1200 + km * 28));
      return Math.round(Math.min(1800, 450 + km * 25));
    }
    if (km <= 8) return 230;
    if (km <= 25) return Math.round(280 + (km - 8) * 20);
    if (km <= 75) return Math.round(620 + (km - 25) * (isRailPass ? 26 : 18));
    // Long intercity leg (Shinkansen / Limited Express / Highway Bus)
    return isRailPass
      ? Math.round(2400 + km * 34)
      : Math.round(1400 + km * 16);
  }

  function estimatePassRoi(activePasses, plan) {
    const app = getApp();
    if (!Array.isArray(activePasses) || activePasses.length === 0 || !plan?.days?.length) return null;

    const tripDays = plan.days.length;
    const priceBreakdown = activePasses.map(ps => ({ pass: ps, ...pickPassPriceJpy(ps, tripDays) }));
    const passCostJpy = priceBreakdown.reduce((s, x) => s + x.price, 0);
    if (passCostJpy <= 0) return null;

    const isAnyRail = activePasses.some(ps => ps.kind === "rail");
    let estSingleFareJpy = 0;
    let coveredLegs = 0;

    for (let dayIdx = 0; dayIdx < tripDays; dayIdx++) {
      const stops = (plan.days[dayIdx] || []).map(id => app.placeById?.get(id)).filter(Boolean);
      const anchors = app.getDayStartEndAnchors?.(plan, dayIdx) || { startAnchor: null, endAnchor: null };
      const pts = app.getDayRoutePoints?.(stops, anchors.startAnchor, anchors.endAnchor) || stops;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const km = app.haversineKm ? app.haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.25 : 0;
        const isAp = a.kind === "airport" || b.kind === "airport";
        const aReal = !a.isAnchor && !a.isStay ? a : null;
        const bReal = !b.isAnchor && !b.isStay ? b : null;
        const covA = aReal ? app.isSpotCoveredByAnyPass?.(aReal, activePasses) : true;
        const covB = bReal ? app.isSpotCoveredByAnyPass?.(bReal, activePasses) : true;
        if (covA || covB) {
          estSingleFareJpy += estimateLegFareJpy(km, isAnyRail, isAp);
          coveredLegs++;
        }
      }
      // Realistic daily intra-city return / branch rides buffer when pass covers ≥2 stops
      const dayCovered = stops.filter(p => app.isSpotCoveredByAnyPass?.(p, activePasses)).length;
      if (dayCovered >= 2) {
        estSingleFareJpy += isAnyRail ? 280 : 460;
      }
    }

    const deltaJpy = estSingleFareJpy - passCostJpy;
    const roiPct = Math.round((estSingleFareJpy / passCostJpy) * 100);
    const verdict = roiPct >= 108 ? "worth" : (roiPct >= 88 ? "close" : "skip");
    const passDaysNote = priceBreakdown.map(x => `${x.days}d${x.count > 1 ? `×${x.count}` : ""}`).join(" + ");
    return { passCostJpy, estSingleFareJpy, deltaJpy, roiPct, verdict, passDaysNote, coveredLegs };
  }

  function renderBannerRoiHtml(activePasses, plan) {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const roi = estimatePassRoi(activePasses, plan);
    if (!roi) return "";

    const barPct = Math.max(6, Math.min(100, roi.roiPct));
    const verdictCls = roi.verdict === "worth" ? "is-worth" : (roi.verdict === "close" ? "is-close" : "is-skip");
    const verdictIcon = roi.verdict === "worth" ? "✅" : (roi.verdict === "close" ? "⚖️" : "⚠️");
    const absDelta = Math.abs(roi.deltaJpy).toLocaleString();
    const verdictMsg = roi.verdict === "worth"
      ? (app.t?.("passRoiWorth", { save: absDelta, pct: roi.roiPct }) || `倒賺約 ¥${absDelta}（回本率 ${roi.roiPct}%）！這張票超值必買`)
      : (roi.verdict === "close"
        ? (app.t?.("passRoiClose", { diff: absDelta, pct: roi.roiPct }) || `接近打平（差約 ¥${absDelta} / ${roi.roiPct}%），看你當天會不會多繞一站`)
        : (app.t?.("passRoiSkip", { lose: absDelta, pct: roi.roiPct }) || `誠實勸退：直接刷 Suica/ICOCA 反而省約 ¥${absDelta}（回本率僅 ${roi.roiPct}%），別浪費錢！`));

    const head = app.t?.("passRoiHead", {
      cost: roi.passCostJpy.toLocaleString(),
      est: roi.estSingleFareJpy.toLocaleString(),
      days: roi.passDaysNote,
    }) || `券價 ¥${roi.passCostJpy.toLocaleString()}（${roi.passDaysNote}）vs 預估單買 ¥${roi.estSingleFareJpy.toLocaleString()}`;

    const affHtml = (activePasses[0] && window.JpgoAffiliates?.buildPassActionHtml)
      ? window.JpgoAffiliates.buildPassActionHtml(activePasses[0], roi.verdict)
      : "";

    return `
      <div class="roi-meter-box ${verdictCls}">
        <div class="roi-meter-head">
          <span>${esc(head)}</span>
          <strong>${roi.roiPct}%</strong>
        </div>
        <div class="roi-meter-track"><div class="roi-meter-fill" style="width:${barPct}%;"></div></div>
        <div class="roi-meter-verdict">${verdictIcon} ${esc(verdictMsg)}</div>
        ${affHtml}
      </div>
    `;
  }

  window.JpgoPassRoi = {
    PASS_PRICES_JPY,
    pickPassPriceJpy,
    estimatePassRoi,
    renderBannerRoiHtml,
  };
})();
