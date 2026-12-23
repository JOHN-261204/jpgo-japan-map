// JPGO v57 Feature Module: #6 VRPTW-lite Joint Solver & #9 Japan Golden-Hour / Anti-Crowd Curves
(() => {
  "use strict";

  const MAIN_FOOD_CATS = new Set(["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物"]);
  const ALL_FOOD_CATS = new Set(["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "咖啡・甜點・烘焙"]);
  const IZAKAYA_RE = /居酒屋|酒場|バー|\bbar\b|izakaya|燒肉|焼肉|串燒|yakitori|ホルモン/i;

  function getApp() {
    return window.JPGO_APP || {};
  }

  function calcKm(a, b) {
    const app = getApp();
    if (typeof app.haversineKm === "function") return app.haversineKm(a.lat, a.lng, b.lat, b.lng);
    const toR = Math.PI / 180;
    const dLat = (b.lat - a.lat) * toR;
    const dLng = (b.lng - a.lng) * toR;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function stayMinutesFor(p) {
    const cat = p?.cat || "";
    if (cat === "溫泉・住宿飯店") return 90;
    if (cat === "自然風景・公園・展望") return 75;
    if (cat === "神社・寺廟・城堡・文化") return 65;
    if (cat === "購物・古著・選物・商圈") return 75;
    if (cat === "咖啡・甜點・烘焙") return 50;
    if (cat === "拉麵・麵類") return 45;
    if (cat === "交通・車站・機場・港") return 35;
    return 60;
  }

  function routeCost(stops, startAnchor, endAnchor, subwayAware) {
    const legFn = (subwayAware && window.JpgoSubway?.transitCostKm)
      ? window.JpgoSubway.transitCostKm
      : calcKm;
    let total = 0;
    if (startAnchor && Number.isFinite(startAnchor.lat) && stops.length) {
      total += calcKm(startAnchor, stops[0]);
    }
    for (let i = 1; i < stops.length; i++) {
      total += legFn(stops[i - 1], stops[i]);
    }
    if (endAnchor && Number.isFinite(endAnchor.lat) && stops.length) {
      total += calcKm(stops[stops.length - 1], endAnchor);
    }
    return total;
  }

  function estimateDaySlots(stops, startAnchor, endAnchor, flightAdj = {}) {
    const n = stops.length;
    if (n === 0) return [];
    const shadowClone = n >= 24;
    const hyperSpeed = n >= 18;
    const earlyHeavy = n >= 12;
    const estLegMin = (a, b) => Math.max(2, Math.round(((calcKm(a, b) * 1.25) / 32) * 60));

    let startEvEnd = null;
    if (startAnchor && Number.isFinite(startAnchor.lat)) {
      const isAp = startAnchor.kind === "airport";
      startEvEnd = shadowClone
        ? (5 * 60 + 45)
        : (hyperSpeed ? (isAp ? 6 * 60 + 35 : 6 * 60 + 40) : (earlyHeavy ? (isAp ? 7 * 60 + 25 : 7 * 60 + 30) : (isAp ? 8 * 60 + 35 : 8 * 60 + 40)));
      if (flightAdj.arriveEndMin != null) startEvEnd = flightAdj.arriveEndMin;
    }

    const tailGap = (endAnchor && Number.isFinite(endAnchor.lat))
      ? (shadowClone
        ? Math.max(4, Math.min(12, estLegMin(stops[n - 1], endAnchor) + 1))
        : Math.max(12, Math.min(55, estLegMin(stops[n - 1], endAnchor) + 5)))
      : 0;

    const baseStays = stops.map(p => n === 1 ? Math.max(90, stayMinutesFor(p)) : stayMinutesFor(p));
    const interGaps = [];
    for (let i = 0; i < n - 1; i++) {
      const rawMin = estLegMin(stops[i], stops[i + 1]);
      interGaps.push(shadowClone
        ? Math.max(4, Math.min(12, rawMin + 1))
        : (hyperSpeed
          ? Math.max(5, Math.min(20, rawMin + 2))
          : (earlyHeavy ? Math.max(8, Math.min(35, rawMin + 3)) : Math.max(10, Math.min(60, rawMin + 5)))));
    }
    let totalGap = interGaps.reduce((s, g) => s + g, 0);
    const totalBaseStay = baseStays.reduce((s, v) => s + v, 0);
    const budgetStay = shadowClone
      ? Math.max(360, 990 - totalGap)
      : (hyperSpeed ? Math.max(200, 960 - totalGap) : (earlyHeavy ? Math.max(150, 860 - totalGap) : Math.max(120, 750 - totalGap)));
    const scale = (n >= 2 && totalBaseStay > budgetStay) ? (budgetStay / totalBaseStay) : 1;
    const floorStay = shadowClone ? 12 : (hyperSpeed ? 15 : (earlyHeavy ? 20 : 25));
    let scaledStays = baseStays.map(v => Math.max(floorStay, Math.round(v * scale)));

    const hasDepCap = flightAdj.departAirportByMin != null && flightAdj.departAirportByMin >= 600;
    const hardEndMin = hasDepCap ? Math.max(0, flightAdj.departAirportByMin - tailGap) : (23 * 60 + 30);

    let firstGap = 0;
    let cursorMin = n === 1 ? 11 * 60 : (shadowClone ? 5 * 60 + 45 : (hyperSpeed ? 6 * 60 + 45 : (earlyHeavy ? 7 * 60 + 30 : 9 * 60)));
    if (startEvEnd != null) {
      const fRaw = estLegMin(startAnchor, stops[0]);
      firstGap = shadowClone
        ? Math.max(4, Math.min(12, fRaw + 1))
        : (hyperSpeed ? Math.max(6, Math.min(25, fRaw + 2)) : (earlyHeavy ? Math.max(8, Math.min(35, fRaw + 3)) : Math.max(10, Math.min(55, fRaw + 5))));
      cursorMin = Math.max(cursorMin, startEvEnd + firstGap);
    }

    const totalStay0 = scaledStays.reduce((s, v) => s + v, 0);
    if (cursorMin + totalStay0 + totalGap > hardEndMin) {
      const earliestStart = startEvEnd != null ? (startEvEnd + Math.min(firstGap, 5)) : (shadowClone ? 5 * 60 + 30 : 6 * 60);
      cursorMin = Math.max(earliestStart, Math.min(cursorMin, hardEndMin - (totalStay0 + totalGap)));
      if (startEvEnd != null && hardEndMin - cursorMin < n * 10) {
        cursorMin = Math.min(cursorMin, startEvEnd);
      }
      const effectiveEnd = Math.max(hardEndMin, Math.min(1439, cursorMin + n));
      const avail = Math.max(0, effectiveEnd - cursorMin);
      if (avail < totalStay0 + totalGap) {
        if (n > 1) {
          const minGap = avail >= n * 10 + (n - 1) * 5 ? 5 : (avail >= n * 10 + (n - 1) * 2 ? 2 : 0);
          const maxGapBudget = Math.max(0, avail - n * Math.max(1, avail >= n * 10 ? 10 : 1));
          const targetGap = Math.min(totalGap, Math.floor(maxGapBudget * 0.25));
          const gapScale = totalGap > 0 ? Math.min(1, targetGap / totalGap) : 0;
          for (let i = 0; i < interGaps.length; i++) interGaps[i] = Math.max(minGap, Math.floor(interGaps[i] * gapScale));
          totalGap = interGaps.reduce((s, g) => s + g, 0);
          while (totalGap > maxGapBudget && totalGap > 0) {
            let shrunk = false;
            for (let i = interGaps.length - 1; i >= 0 && totalGap > maxGapBudget; i--) {
              if (interGaps[i] > 0) { interGaps[i]--; totalGap--; shrunk = true; }
            }
            if (!shrunk) break;
          }
        }
        const stayBudget = Math.max(0, avail - totalGap);
        const minStay = stayBudget >= n * 10 ? 10 : (stayBudget >= n ? 1 : 0);
        const staySum = scaledStays.reduce((s, v) => s + v, 0) || 1;
        scaledStays = scaledStays.map(v => Math.max(minStay, Math.floor((v * stayBudget) / staySum)));
        let curSum = scaledStays.reduce((s, v) => s + v, 0);
        while (curSum > stayBudget) {
          let idxMax = -1;
          let maxVal = minStay;
          for (let i = 0; i < scaledStays.length; i++) {
            if (scaledStays[i] > maxVal) { maxVal = scaledStays[i]; idxMax = i; }
          }
          if (idxMax < 0) break;
          scaledStays[idxMax]--;
          curSum--;
        }
      }
    }

    const slots = new Array(n);
    for (let i = 0; i < n; i++) {
      let startMin = cursorMin;
      const maxStart = Math.max(0, 1439 - (n - i));
      if (startMin > maxStart) startMin = maxStart;
      if (i > 0 && startMin < slots[i - 1].endMin) startMin = slots[i - 1].endMin;
      const capEnd = hasDepCap ? Math.max(startMin + 1, hardEndMin) : Math.min(1439, 1439 - (n - i - 1));
      const endMin = Math.min(capEnd, Math.max(startMin + 1, startMin + Math.max(1, scaledStays[i])));
      slots[i] = { startMin, endMin };
      cursorMin = endMin + (i < n - 1 ? interGaps[i] : 0);
    }
    return slots;
  }

  function scoreDayOrder(stops, ctx = {}) {
    const n = stops.length;
    if (n === 0) return { total: 0, distCost: 0, hoursPenalty: 0, rhythmPenalty: 0, hoursConflicts: 0 };
    const distCost = routeCost(stops, ctx.startAnchor, ctx.endAnchor, ctx.subwayAware);
    const slots = estimateDaySlots(stops, ctx.startAnchor, ctx.endAnchor, ctx.flightAdj);
    const iso = ctx.isoDate || "";
    const hoursFn = window.JpgoHours?.checkStopScheduleConflict;
    const astroSunsetFn = window.JpgoSeasonAstro?.computeSunsetMinutesJst;
    const sunsetCandFn = window.JpgoSeasonAstro?.isSunsetCandidate;

    let sunsetMin = ctx.sunsetMin;
    if (sunsetMin == null && astroSunsetFn) {
      const avgLat = stops.reduce((s, p) => s + p.lat, 0) / n;
      const avgLng = stops.reduce((s, p) => s + p.lng, 0) / n;
      sunsetMin = astroSunsetFn(avgLat, avgLng, iso);
    }

    let hoursPenalty = 0;
    let hoursConflicts = 0;
    let rhythmPenalty = 0;
    let hasMainFood = false;
    let hasFoodInLunch = false;

    for (let i = 0; i < n; i++) {
      const p = stops[i];
      const sl = slots[i];
      if (!p || !sl) continue;
      if (p.oh && hoursFn && iso) {
        const chk = hoursFn(p.oh, iso, sl.startMin, sl.endMin);
        if (chk && chk.conflict) {
          hoursPenalty += 24.0;
          hoursConflicts++;
        }
      }
      if (MAIN_FOOD_CATS.has(p.cat)) hasMainFood = true;
      if (ALL_FOOD_CATS.has(p.cat) && Math.min(sl.endMin, 14 * 60 + 30) - Math.max(sl.startMin, 11 * 60) > 0) {
        hasFoodInLunch = true;
      }
      if (p.cat === "神社・寺廟・城堡・文化") {
        if (sl.startMin >= 16 * 60 + 30) rhythmPenalty += 1.2;
        else if (sl.startMin < 11 * 60 + 30) rhythmPenalty -= 0.35;
      }
      if (sunsetMin != null && sunsetCandFn && sunsetCandFn(p) >= 2) {
        if (sl.endMin < sunsetMin - 95 || sl.startMin > sunsetMin + 60) rhythmPenalty += 1.8;
        else if (Math.min(sl.endMin, sunsetMin + 25) - Math.max(sl.startMin, sunsetMin - 85) > 0) rhythmPenalty -= 0.6;
      }
      const hay = `${p.title || ""} ${p.ja || ""} ${p.note || ""}`;
      if (p.cat === "燒肉・肉料理・炸物" || IZAKAYA_RE.test(hay)) {
        if (sl.startMin < 10 * 60 + 45) rhythmPenalty += 2.4;
        else if (sl.startMin >= 17 * 60) rhythmPenalty -= 0.4;
      }
      if (p.cat === "咖啡・甜點・烘焙" && sl.startMin >= 20 * 60) {
        rhythmPenalty += 0.5;
      }
      if (p.cat === "溫泉・住宿飯店" && i === 0 && n >= 3) {
        rhythmPenalty += 1.0;
      }
    }

    if (n >= 4 && hasMainFood && !hasFoodInLunch) {
      rhythmPenalty += 5.0;
    }

    return {
      total: distCost + hoursPenalty + rhythmPenalty,
      distCost,
      hoursPenalty,
      rhythmPenalty,
      hoursConflicts,
    };
  }

  function isTimeSensitive(p, conflictNow) {
    if (!p) return false;
    if (conflictNow || p.oh) return true;
    if (ALL_FOOD_CATS.has(p.cat)) return true;
    if (p.cat === "神社・寺廟・城堡・文化" || p.cat === "溫泉・住宿飯店") return true;
    if (window.JpgoSeasonAstro?.isSunsetCandidate?.(p) >= 2) return true;
    return IZAKAYA_RE.test(`${p.title || ""} ${p.ja || ""}`);
  }

  function optimizeDayWithWindows(stops, opts = {}) {
    if (!Array.isArray(stops) || stops.length < 2) return stops ? stops.slice() : [];
    const n = stops.length;
    const baseOrder = stops.slice();
    const baseScore = scoreDayOrder(baseOrder, opts);
    const maxAllowedDist = baseScore.distCost * 1.22 + 2.5;

    let bestOrder = baseOrder;
    let bestScore = baseScore;
    const accept = (cand, sc) => {
      if (sc.distCost > maxAllowedDist) return false;
      if (sc.hoursConflicts > bestScore.hoursConflicts) return false;
      if (sc.total + 1e-6 < bestScore.total) return true;
      return false;
    };

    // Pass 1: full reversal check
    const rev = baseOrder.slice().reverse();
    const revScore = scoreDayOrder(rev, opts);
    if (accept(rev, revScore)) {
      bestOrder = rev;
      bestScore = revScore;
    }

    // Pass 2: bounded deterministic relocate + pairwise swap local search
    const maxRounds = n > 18 ? 6 : 10;
    for (let round = 0; round < maxRounds; round++) {
      let improved = false;
      let moveIndices;
      if (n > 18) {
        const slots = estimateDaySlots(bestOrder, opts.startAnchor, opts.endAnchor, opts.flightAdj);
        moveIndices = [];
        for (let i = 0; i < n; i++) {
          const p = bestOrder[i];
          const conflictNow = Boolean(p?.oh && opts.isoDate && window.JpgoHours?.checkStopScheduleConflict?.(p.oh, opts.isoDate, slots[i]?.startMin, slots[i]?.endMin)?.conflict);
          if (isTimeSensitive(p, conflictNow)) moveIndices.push(i);
        }
        if (moveIndices.length > 14) {
          // Prioritize conflicting stops + first/last food/sunset
          moveIndices = moveIndices.slice(0, 14);
        }
      } else {
        moveIndices = Array.from({ length: n }, (_, i) => i);
      }

      // 2a: single-stop relocations
      for (const i of moveIndices) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const cand = bestOrder.slice();
          const [item] = cand.splice(i, 1);
          cand.splice(j, 0, item);
          const sc = scoreDayOrder(cand, opts);
          if (accept(cand, sc)) {
            bestOrder = cand;
            bestScore = sc;
            improved = true;
            break;
          }
        }
        if (improved) break;
      }
      if (improved) continue;

      // 2b: pairwise swaps
      for (let ai = 0; ai < moveIndices.length; ai++) {
        const i = moveIndices[ai];
        for (let j = i + 1; j < n; j++) {
          const cand = bestOrder.slice();
          const tmp = cand[i];
          cand[i] = cand[j];
          cand[j] = tmp;
          const sc = scoreDayOrder(cand, opts);
          if (accept(cand, sc)) {
            bestOrder = cand;
            bestScore = sc;
            improved = true;
            break;
          }
        }
        if (improved) break;
      }
      if (!improved) break;
    }

    return bestOrder;
  }

  function centroidOf(stops) {
    if (!stops.length) return { lat: 0, lng: 0 };
    return {
      lat: stops.reduce((s, p) => s + p.lat, 0) / stops.length,
      lng: stops.reduce((s, p) => s + p.lng, 0) / stops.length,
    };
  }

  function resolveClosedDays(plan, startDateIso) {
    const app = getApp();
    const hoursFn = window.JpgoHours?.checkStopScheduleConflict;
    if (!plan?.days || plan.days.length < 2 || !hoursFn || !app.addDaysToIsoDate) return 0;

    const nDays = plan.days.length;
    const isos = Array.from({ length: nDays }, (_, d) => app.addDaysToIsoDate(startDateIso, d).iso);
    let swaps = 0;

    for (let d = 0; d < nDays; d++) {
      const ids = plan.days[d];
      for (let i = 0; i < ids.length; i++) {
        const p = app.placeById?.get(ids[i]);
        if (!p?.oh) continue;
        const chk = hoursFn(p.oh, isos[d], 720, 780);
        if (!chk?.conflict || chk.reason !== "closed_day") continue;

        const stopsD = ids.map(id => app.placeById?.get(id)).filter(Boolean);
        const cD = centroidOf(stopsD);
        let bestTarget = null;
        let bestDisp = Infinity;

        for (let d2 = 0; d2 < nDays; d2++) {
          if (d2 === d) continue;
          const chkP2 = hoursFn(p.oh, isos[d2], 720, 780);
          if (chkP2?.conflict && chkP2.reason === "closed_day") continue;
          const ids2 = plan.days[d2];
          const stopsD2 = ids2.map(id => app.placeById?.get(id)).filter(Boolean);
          const cD2 = centroidOf(stopsD2);

          for (let j = 0; j < ids2.length; j++) {
            const q = app.placeById?.get(ids2[j]);
            if (!q) continue;
            if (q.oh) {
              const chkQ = hoursFn(q.oh, isos[d], 720, 780);
              if (chkQ?.conflict && chkQ.reason === "closed_day") continue;
            }
            const disp = calcKm(p, cD2) + calcKm(q, cD);
            if (disp < bestDisp) {
              bestDisp = disp;
              bestTarget = { d2, j, qId: q.id };
            }
          }
        }
        if (bestTarget) {
          const tmp = plan.days[d][i];
          plan.days[d][i] = plan.days[bestTarget.d2][bestTarget.j];
          plan.days[bestTarget.d2][bestTarget.j] = tmp;
          swaps++;
        }
      }
    }
    return swaps;
  }

  function optimizePlan(plan, startDateIso, opts = {}) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days) || plan.days.length === 0) {
      return { swappedClosedDays: 0, conflictsBefore: 0, conflictsAfter: 0 };
    }
    const iso0 = startDateIso || app.state?.planStartDate || "";
    const activeMode = opts.travelMode || plan.travelMode || app.state?.planTravelMode || "pass";
    const allStops = plan.days.flat().map(id => app.placeById?.get(id)).filter(Boolean);
    const subwayAware = opts.subwayAware !== undefined
      ? Boolean(opts.subwayAware)
      : Boolean(window.JpgoSubway?.isSubwayContext?.(allStops, { travelMode: activeMode, passIds: opts.passIds || plan.resolvedPassIds || plan.passIds || [] }));

    let conflictsBefore = 0;
    for (let d = 0; d < plan.days.length; d++) {
      const stops = (plan.days[d] || []).map(id => app.placeById?.get(id)).filter(Boolean);
      const { startAnchor, endAnchor } = app.getDayStartEndAnchors?.(plan, d) || {};
      const flightAdj = window.JpgoFlightHp?.adjustScheduleForFlights?.(
        d, plan.days.length, startAnchor, endAnchor, app.state?.planArriveTime, app.state?.planDepartTime
      ) || {};
      const isoDate = app.addDaysToIsoDate?.(iso0, d)?.iso || "";
      conflictsBefore += scoreDayOrder(stops, { startAnchor, endAnchor, flightAdj, isoDate, subwayAware }).hoursConflicts;
    }

    const swappedClosedDays = resolveClosedDays(plan, iso0);
    let conflictsAfter = 0;

    for (let d = 0; d < plan.days.length; d++) {
      const stops = (plan.days[d] || []).map(id => app.placeById?.get(id)).filter(Boolean);
      if (stops.length < 2) {
        const { startAnchor, endAnchor } = app.getDayStartEndAnchors?.(plan, d) || {};
        const flightAdj = window.JpgoFlightHp?.adjustScheduleForFlights?.(
          d, plan.days.length, startAnchor, endAnchor, app.state?.planArriveTime, app.state?.planDepartTime
        ) || {};
        const isoDate = app.addDaysToIsoDate?.(iso0, d)?.iso || "";
        conflictsAfter += scoreDayOrder(stops, { startAnchor, endAnchor, flightAdj, isoDate, subwayAware }).hoursConflicts;
        continue;
      }
      const { startAnchor, endAnchor } = app.getDayStartEndAnchors?.(plan, d) || {};
      const flightAdj = window.JpgoFlightHp?.adjustScheduleForFlights?.(
        d, plan.days.length, startAnchor, endAnchor, app.state?.planArriveTime, app.state?.planDepartTime
      ) || {};
      const isoDate = app.addDaysToIsoDate?.(iso0, d)?.iso || "";
      const seeded = (swappedClosedDays > 0 && typeof app.optimizeDayOrder === "function")
        ? app.optimizeDayOrder(stops, startAnchor, endAnchor, { subwayAware })
        : stops;
      const opt = optimizeDayWithWindows(seeded, { startAnchor, endAnchor, flightAdj, isoDate, subwayAware });
      plan.days[d] = opt.map(p => p.id);
      conflictsAfter += scoreDayOrder(opt, { startAnchor, endAnchor, flightAdj, isoDate, subwayAware }).hoursConflicts;
    }

    return { swappedClosedDays, conflictsBefore, conflictsAfter };
  }

  window.JpgoVrptw = {
    estimateDaySlots,
    scoreDayOrder,
    optimizeDayWithWindows,
    resolveClosedDays,
    optimizePlan,
  };
})();
