// JPGO v43 Feature Module: #18 Multi-Traveler Taste Merger & Split/Meetup Mode + #26 Accessible/Family/Veg-Halal Filter & Allergy Card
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

  function distKm(lat1, lng1, lat2, lng2) {
    const app = getApp();
    if (app.haversineKm) return app.haversineKm(lat1, lng1, lat2, lng2);
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  // ============================================================
  // 👥 #18 Multi-Traveler Taste Merger & Split-Up / Meetup Mode
  // ============================================================
  const TRAVELER_STYLES = [
    { id: "sights_food", label: "🗾 景點＋美食" },
    { id: "food", label: "🍜 美食吃爆" },
    { id: "culture", label: "⛩️ 神社文化" },
    { id: "cafe_shop", label: "☕ 咖啡逛街" },
    { id: "onsen", label: "♨️ 溫泉慢活" },
    { id: "balanced", label: "✨ 綜合精選" },
  ];

  const FALLBACK_WEIGHTS = {
    sights_food: { "拉麵・麵類": 4, "壽司・海鮮・和食・餐酒": 4, "燒肉・肉料理・炸物": 4, "咖啡・甜點・烘焙": 3.3, "神社・寺廟・城堡・文化": 4, "自然風景・公園・展望": 3.8, "購物・古著・選物・商圈": 1.3, "溫泉・住宿飯店": 1.4 },
    food: { "拉麵・麵類": 4.2, "壽司・海鮮・和食・餐酒": 4.2, "燒肉・肉料理・炸物": 4, "咖啡・甜點・烘焙": 3.4, "購物・古著・選物・商圈": 1, "神社・寺廟・城堡・文化": 0.9, "自然風景・公園・展望": 0.8 },
    culture: { "神社・寺廟・城堡・文化": 4.5, "自然風景・公園・展望": 4.2, "咖啡・甜點・烘焙": 2.1, "壽司・海鮮・和食・餐酒": 2, "溫泉・住宿飯店": 1.4 },
    cafe_shop: { "咖啡・甜點・烘焙": 4.4, "購物・古著・選物・商圈": 4.4, "自然風景・公園・展望": 1.9, "壽司・海鮮・和食・餐酒": 1.7 },
    onsen: { "溫泉・住宿飯店": 4.6, "自然風景・公園・展望": 4, "神社・寺廟・城堡・文化": 2.8, "壽司・海鮮・和食・餐酒": 2.3, "咖啡・甜點・烘焙": 2.2 },
    balanced: { "拉麵・麵類": 2.5, "壽司・海鮮・和食・餐酒": 2.8, "燒肉・肉料理・炸物": 2.4, "咖啡・甜點・烘焙": 2.2, "神社・寺廟・城堡・文化": 2.8, "自然風景・公園・展望": 2.8, "購物・古著・選物・商圈": 2 },
  };

  function getWeights(style) {
    const app = getApp();
    return app.STYLE_CAT_WEIGHTS?.[style] || FALLBACK_WEIGHTS[style] || FALLBACK_WEIGHTS.sights_food;
  }

  function resolveAreaPool(areaKey) {
    const app = getApp();
    const list = app.PLACES || [];
    const [kind, val] = String(areaKey || app.state?.planArea || "pref:京都府").split(":");
    const pool = list.filter(p => (kind === "region" ? p.region === val : p.pref === val));
    return pool.length ? pool : list.filter(p => p.pref === "東京都");
  }

  function computeGroupFairness(planOrStops, travelers) {
    const app = getApp();
    const pMap = app.placeById || new Map();
    const trList = Array.isArray(travelers) && travelers.length ? travelers : [{ name: "旅伴 A", style: "sights_food" }];
    let stops = [];
    if (Array.isArray(planOrStops)) {
      stops = planOrStops.map(x => (typeof x === "object" ? x : pMap.get(x))).filter(Boolean);
    } else if (planOrStops && Array.isArray(planOrStops.days)) {
      stops = planOrStops.days.flat().map(id => pMap.get(id)).filter(Boolean);
    }
    if (!stops.length) {
      return { fairness: 0, scores: trList.map(t => ({ name: t.name, style: t.style, pct: 0 })) };
    }

    const scores = trList.map(tr => {
      const wMap = getWeights(tr.style);
      const maxW = Math.max(...Object.values(wMap), 1);
      const avg = stops.reduce((s, p) => s + (wMap[p.cat] || 0.8), 0) / stops.length;
      const pct = Math.max(0, Math.min(100, Math.round((avg / maxW) * 100)));
      return { name: tr.name, style: tr.style, pct };
    });

    const mean = scores.reduce((s, x) => s + x.pct, 0) / scores.length;
    const variance = scores.reduce((s, x) => s + (x.pct - mean) ** 2, 0) / scores.length;
    const stdDev = Math.sqrt(variance);
    const fairness = Math.max(0, Math.min(100, Math.round(mean - stdDev * 0.8)));
    return { fairness, scores };
  }

  function buildMergedGroupPlan(areaKey, daysCount, pace, travelers) {
    const app = getApp();
    const pool = resolveAreaPool(areaKey);
    const trs = Array.isArray(travelers) && travelers.length ? travelers : [
      { name: "旅伴 A", style: "cafe_shop" },
      { name: "旅伴 B", style: "culture" },
    ];
    const target = Math.min(pool.length, Math.max(2, Number(daysCount || 3) * Number(pace || 6)));
    const rankedByTraveler = trs.map(tr => {
      const wm = getWeights(tr.style);
      return pool.slice().sort((a, b) => ((wm[b.cat] || 0.5) + (b.hasOsm ? 0.8 : 0)) - ((wm[a.cat] || 0.5) + (a.hasOsm ? 0.8 : 0)));
    });

    const picked = [];
    const used = new Set();
    let round = 0;
    while (picked.length < target && round < pool.length) {
      for (let ti = 0; ti < rankedByTraveler.length && picked.length < target; ti++) {
        const list = rankedByTraveler[ti];
        while (round < list.length && used.has(list[round].id)) round++;
        const cand = list[round];
        if (!cand || used.has(cand.id)) continue;
        used.add(cand.id);
        picked.push(cand);
      }
      round++;
    }

    const numDays = Math.max(1, Math.min(15, Number(daysCount || 3)));
    const buckets = typeof app.clusterSpotsIntoDays === "function"
      ? app.clusterSpotsIntoDays(picked, numDays)
      : [picked];
    const days = buckets.filter(b => b.length > 0).map(b => (app.optimizeDayOrder ? app.optimizeDayOrder(b) : b).map(p => p.id));
    return {
      days,
      fairness: computeGroupFairness({ days }, trs),
    };
  }

  function buildRouteUrl(stops) {
    if (!stops.length) return "https://www.google.com/maps";
    const coords = stops.map(p => `${p.lat},${p.lng}`);
    if (coords.length === 1) return `https://www.google.com/maps/search/?api=1&query=${coords[0]}`;
    const origin = coords[0];
    const dest = coords[coords.length - 1];
    const wp = coords.slice(1, -1).join("|");
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}${wp ? `&waypoints=${encodeURIComponent(wp)}` : ""}`;
  }

  function buildSplitMeetupDay(areaKey, travelerA, travelerB) {
    const app = getApp();
    const pool = resolveAreaPool(areaKey);
    const tA = travelerA || { name: "旅伴 A", style: "cafe_shop" };
    const tB = travelerB || { name: "旅伴 B", style: "culture" };
    const foodCats = app.FOOD_CATS || new Set(["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "咖啡・甜點・烘焙"]);
    const sightCats = app.SIGHT_CATS || new Set(["神社・寺廟・城堡・文化", "自然風景・公園・展望"]);

    // Pick a central dinner/evening meetup spot
    const dinnerCands = pool.filter(p => p.cat === "壽司・海鮮・和食・餐酒" || p.cat === "燒肉・肉料理・炸物" || p.cat === "拉麵・麵類" || foodCats.has(p.cat));
    const meetup = (dinnerCands.length ? dinnerCands : pool).slice().sort((a, b) => (b.hasOsm ? 1 : 0) - (a.hasOsm ? 1 : 0))[0] || pool[0];

    const used = new Set(meetup ? [meetup.id] : []);
    const nearby = pool.filter(p => !used.has(p.id) && (!meetup || distKm(p.lat, p.lng, meetup.lat, meetup.lng) <= 6.0));
    const workPool = nearby.length >= 6 ? nearby : pool.filter(p => !used.has(p.id));

    const morningCand = workPool.filter(p => sightCats.has(p.cat))[0] || workPool[0] || null;
    if (morningCand) used.add(morningCand.id);

    const pickBranch = (tr, count = 3) => {
      const wm = getWeights(tr.style);
      const out = [];
      const ranked = workPool
        .filter(p => !used.has(p.id))
        .map(p => ({ p, score: (wm[p.cat] || 0.8) + (p.hasOsm ? 0.9 : 0) - (meetup ? distKm(p.lat, p.lng, meetup.lat, meetup.lng) * 0.15 : 0) }))
        .sort((a, b) => b.score - a.score);
      for (const { p } of ranked) {
        if (out.length >= count) break;
        used.add(p.id);
        out.push(p);
      }
      return out;
    };

    const branchA = pickBranch(tA, 3);
    const branchB = pickBranch(tB, 3);
    const lineLines = [
      `🔀 ${tA.name} × ${tB.name} 日本分頭行動計畫`,
      morningCand ? `🌅 上午合體：${app.displayPlaceTitle?.(morningCand) || morningCand.title}` : "",
      `🅰️ ${tA.name} 下午：${branchA.map(p => app.displayPlaceTitle?.(p) || p.title).join(" → ")}`,
      `   路線：${buildRouteUrl(branchA.concat(meetup ? [meetup] : []))}`,
      `🅱️ ${tB.name} 下午：${branchB.map(p => app.displayPlaceTitle?.(p) || p.title).join(" → ")}`,
      `   路線：${buildRouteUrl(branchB.concat(meetup ? [meetup] : []))}`,
      meetup ? `🍽️ 傍晚會合：${app.displayPlaceTitle?.(meetup) || meetup.title} (${meetup.url})` : "",
    ].filter(Boolean);

    return {
      morning: morningCand,
      branchA,
      branchB,
      meetup,
      travelerA: tA,
      travelerB: tB,
      routeA: buildRouteUrl(branchA.concat(meetup ? [meetup] : [])),
      routeB: buildRouteUrl(branchB.concat(meetup ? [meetup] : [])),
      lineText: lineLines.join("\n"),
    };
  }

  const groupState = {
    tab: "merge",
    travelers: [
      { name: "我（逛街咖啡）", style: "cafe_shop" },
      { name: "旅伴（神社古蹟）", style: "culture" },
    ],
    splitResult: null,
  };

  function applyMergedToPlan() {
    const app = getApp();
    const res = buildMergedGroupPlan(app.state?.planArea, app.state?.planDays || 3, app.state?.planPace || 6, groupState.travelers);
    if (!res.days.length) return;
    app.state.plan = {
      title: `👥 ${groupState.travelers.map(t => t.name.slice(0, 6)).join("×")} 公平混排`,
      days: res.days,
      travelMode: app.state.planTravelMode || "pass",
      passIds: [],
      resolvedPassIds: [],
      drivePreset: "",
    };
    app.state.planActiveDay = -1;
    app.state.planCustomTimes = {};
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.closeFeatureModal?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(true);
    app.showToast?.(`🤝 已套用多人公平混排（公平指數 ${res.fairness.fairness}/100）`);
  }

  function applySplitToPlan() {
    const app = getApp();
    if (!groupState.splitResult) return;
    const sp = groupState.splitResult;
    const ids = [sp.morning, ...sp.branchA, sp.meetup].filter(Boolean).map(p => p.id);
    if (!ids.length) return;
    app.state.plan = {
      title: `🔀 ${sp.travelerA.name.slice(0, 6)}×${sp.travelerB.name.slice(0, 6)} 會合日`,
      days: [ids],
      travelMode: app.state.planTravelMode || "pass",
      passIds: [],
      resolvedPassIds: [],
      drivePreset: "",
    };
    app.state.planActiveDay = 0;
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.closeFeatureModal?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(true);
    app.showToast?.("🔀 已將上午合體＋A路線＋會合晚餐匯入排程！");
  }

  function renderGroupModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const planFair = app.state?.plan ? computeGroupFairness(app.state.plan, groupState.travelers) : null;

    let bodyHtml = "";
    if (groupState.tab === "merge") {
      bodyHtml = `
        ${planFair ? `
          <div class="hud-card">
            <div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:800;">
              <span>目前行程公平指數</span>
              <span style="color:var(--accent);">${planFair.fairness} / 100</span>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
              ${planFair.scores.map(sc => `<span class="jpgo-badge-pill info">${esc(sc.name)}：${sc.pct}%</span>`).join("")}
            </div>
          </div>` : ""}
        <button class="btn btn-primary" type="button" style="width:100%;min-height:42px;font-weight:800;" onclick="window.JpgoGroupMode.applyMergedToPlan()">🤝 依全部旅伴口味公平混排新行程</button>
      `;
    } else {
      const sp = groupState.splitResult || (groupState.splitResult = buildSplitMeetupDay(app.state?.planArea, groupState.travelers[0], groupState.travelers[1]));
      bodyHtml = `
        <div class="group-split-grid">
          <div class="hud-card">
            <div style="font-size:12px;font-weight:800;color:#0284c7;">🅰️ ${esc(sp.travelerA.name)}</div>
            ${sp.branchA.map(p => `<div style="font-size:11.5px;margin-top:3px;">• ${esc(app.displayPlaceTitle?.(p) || p.title)}</div>`).join("")}
            <a class="mini-btn" href="${esc(sp.routeA)}" target="_blank" rel="noopener noreferrer" style="margin-top:6px;display:inline-flex;">🧭 A路線導航</a>
          </div>
          <div class="hud-card">
            <div style="font-size:12px;font-weight:800;color:#e11d48;">🅱️ ${esc(sp.travelerB.name)}</div>
            ${sp.branchB.map(p => `<div style="font-size:11.5px;margin-top:3px;">• ${esc(app.displayPlaceTitle?.(p) || p.title)}</div>`).join("")}
            <a class="mini-btn" href="${esc(sp.routeB)}" target="_blank" rel="noopener noreferrer" style="margin-top:6px;display:inline-flex;">🧭 B路線導航</a>
          </div>
        </div>
        ${sp.meetup ? `<div class="hud-gps-pill" style="font-size:12px;">🍽️ 傍晚會合晚餐：<strong>${esc(app.displayPlaceTitle?.(sp.meetup) || sp.meetup.title)}</strong></div>` : ""}
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn" type="button" style="flex:1;" onclick="window.JpgoGroupMode.rerollSplit()">🔄 重排分頭</button>
          <button class="btn" type="button" style="flex:1;" onclick="window.JpgoGroupMode.copySplit()">📋 複製 LINE</button>
          <button class="btn btn-primary" type="button" style="flex:1.2;" onclick="window.JpgoGroupMode.applySplitToPlan()">套用至排程</button>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>👥 ${esc(app.t?.("groupModalTitle") || "多人口味分歧與分頭行動模式")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${groupState.travelers.map((tr, idx) => `
            <div style="display:flex;gap:6px;align-items:center;">
              <input type="text" value="${esc(tr.name)}" data-tr-idx="${idx}" class="grp-name-inp" style="flex:1;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;" />
              <select data-tr-idx="${idx}" class="grp-style-sel" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;">
                ${TRAVELER_STYLES.map(st => `<option value="${st.id}" ${tr.style === st.id ? "selected" : ""}>${esc(st.label)}</option>`).join("")}
              </select>
              ${groupState.travelers.length > 2 ? `<button class="mini-btn" type="button" onclick="window.JpgoGroupMode.removeTraveler(${idx})">✕</button>` : ""}
            </div>
          `).join("")}
          ${groupState.travelers.length < 4 ? `<button class="mini-btn" type="button" style="width:fit-content;" onclick="window.JpgoGroupMode.addTraveler()">＋ 新增旅伴（上限 4 人）</button>` : ""}
        </div>
        <div class="hud-tab-grid">
          <button class="btn ${groupState.tab === "merge" ? "btn-primary" : ""}" type="button" onclick="window.JpgoGroupMode.setTab('merge')">🤝 全程公平混排</button>
          <button class="btn ${groupState.tab === "split" ? "btn-primary" : ""}" type="button" onclick="window.JpgoGroupMode.setTab('split')">🔀 下午分頭＋晚會合</button>
        </div>
        ${bodyHtml}
      </div>
    `;

    modal.querySelectorAll(".grp-name-inp").forEach(el => {
      el.onchange = e => { const i = Number(e.target.dataset.trIdx); if (groupState.travelers[i]) groupState.travelers[i].name = String(e.target.value || `旅伴 ${i + 1}`).slice(0, 18); };
    });
    modal.querySelectorAll(".grp-style-sel").forEach(el => {
      el.onchange = e => { const i = Number(e.target.dataset.trIdx); if (groupState.travelers[i]) { groupState.travelers[i].style = e.target.value; groupState.splitResult = null; renderGroupModal(); } };
    });
  }

  function openModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("group-mode");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    groupState.splitResult = null;
    renderGroupModal();
  }

  window.JpgoGroupMode = {
    TRAVELER_STYLES,
    computeGroupFairness,
    buildMergedGroupPlan,
    buildSplitMeetupDay,
    applyMergedToPlan,
    applySplitToPlan,
    openModal,
    setTab: t => { groupState.tab = t; renderGroupModal(); },
    addTraveler: () => { if (groupState.travelers.length < 4) { groupState.travelers.push({ name: `旅伴 ${groupState.travelers.length + 1}`, style: "food" }); renderGroupModal(); } },
    removeTraveler: i => { if (groupState.travelers.length > 2) { groupState.travelers.splice(i, 1); groupState.splitResult = null; renderGroupModal(); } },
    rerollSplit: () => { groupState.splitResult = buildSplitMeetupDay(getApp().state?.planArea, groupState.travelers[0], groupState.travelers[1]); renderGroupModal(); },
    copySplit: () => {
      const txt = groupState.splitResult?.lineText || "";
      if (txt && navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).catch(() => {});
      getApp().showToast?.("📋 已複製分頭行動＋會合點 LINE 訊息！");
    },
  };

  // ============================================================
  // ♿🥗 #26 Accessible / Family / Veg-Halal Filter + Allergy Phrase Card
  // ============================================================
  const RE_VEG = /素食|蔬食|精進|vegan|vegetarian|veggie|plant[\s-]?based|豆腐|湯葉|ゆば|ヴィーガン|ベジ|沙拉|salad/i;
  const RE_HALAL = /halal|ハラル|ハラール|清真|回教|indian|印度|kebab|烤肉捲|海鮮|鮮魚|壽司|刺身|天婦羅|蕎麥|soba|素食|蔬食/i;
  const RE_FAMILY = /公園|動物園|水族館|樂園|遊樂園|牧場|博物館|科學館|美術館|花園|植物園|寶可夢|任天堂|吉卜力|麵包超人|アンパンマン|disney|usj|lego|kids|family|親子|兒童/i;
  const RE_WHEELCHAIR = /百貨|商場|購物|地下街|博物館|美術館|科學館|水族館|公園|花園|展望台|大廈|大樓|廣場|車站|機場|三越|大丸|伊勢丹|高島屋|parco|lumine|coredo|gransta|mall|outlet|museum|aquarium|airport|station/i;

  const ALLERGY_ITEMS = [
    { key: "vegetarian", label: "🥗 素食（含柴魚高湯提醒）", ja: "ベジタリアンです。肉・魚・かつお出汁・コンソメを使わない料理はありますか？", romaji: "Bejitarian desu. Niku, sakana, katsuo-dashi o tsukawanai ryōri wa arimasu ka?", zh: "我吃素，請問有不含肉、魚、柴魚高湯或肉湯的餐點嗎？" },
    { key: "halal", label: "🕌 清真無豬無酒", ja: "豚肉・ラード・アルコール（みりん・料理酒を含む）は食べられません。", romaji: "Butaniku, rādo, arukōru wa taberaremasen.", zh: "我不吃豬肉、豬油及任何含酒精調味料（味醂／料理酒）。" },
    { key: "shellfish", label: "🦐 甲殼類／蝦蟹過敏", ja: "エビ・カニなどの甲殻類アレルギーがあります。", romaji: "Ebi, kani nado no kōkakurui arerugī ga arimasu.", zh: "我對蝦、蟹等甲殼類嚴重過敏。" },
    { key: "nuts", label: "🥜 花生堅果過敏", ja: "ピーナッツ・ナッツ類のアレルギーがあります。", romaji: "Pīnattsu, nattsu-rui no arerugī ga arimasu.", zh: "我對花生與堅果類過敏。" },
    { key: "dairy_egg", label: "🥚 蛋／乳製品過敏", ja: "卵・乳製品が使われていないものをお願いします。", romaji: "Tamago, nyūseihin ga tsukawarete inai mono o onegaishimasu.", zh: "請提供不含雞蛋與乳製品的餐點。" },
    { key: "gluten", label: "🌾 小麥／麩質過敏", ja: "小麦アレルギーがあります。グルテンフリーの対応はできますか？", romaji: "Komugi arerugī ga arimasu. Guruten-furī wa dekimasu ka?", zh: "我對小麥過敏，請問有無麩質選擇嗎？" },
    { key: "wheelchair", label: "♿ 輪椅／嬰兒車無障礙", ja: "車椅子（ベビーカー）で入れますか？エレベーターの場所を教えてください。", romaji: "Kurumaisu de hairemasu ka? Erebētā no basho o oshiete kudasai.", zh: "請問輪椅／嬰兒車可以進入嗎？可以指引電梯位置嗎？" },
  ];

  const accessState = { tab: "filter", selectedAllergies: new Set(["vegetarian"]) };

  function classifyPlace(p) {
    if (!p) return { wheelchair: false, family: false, vegetarian: false, halal: false, isOsmVerified: {} };
    const blob = `${p.title || p.t || ""} ${p.ja || ""} ${p.cat || p.c || ""} ${p.cu || ""} ${p.note || p.n || ""}`;

    const osmWc = String(p.wc || "").toLowerCase();
    const osmVg = String(p.vg || "").toLowerCase();
    const osmHl = String(p.hl || "").toLowerCase();
    const osmCh = String(p.ch || "").toLowerCase();

    const wheelchair = osmWc ? (osmWc === "yes" || osmWc === "designated") : RE_WHEELCHAIR.test(blob);
    const vegetarian = osmVg ? (osmVg === "yes" || osmVg === "only" || osmVg === "vegan") : RE_VEG.test(blob);
    const halal = osmHl ? (osmHl === "yes" || osmHl === "only") : RE_HALAL.test(blob);
    const family = osmCh ? (osmCh === "yes") : RE_FAMILY.test(blob);

    return {
      wheelchair,
      family,
      vegetarian,
      halal,
      isOsmVerified: {
        wheelchair: Boolean(osmWc),
        family: Boolean(osmCh),
        vegetarian: Boolean(osmVg),
        halal: Boolean(osmHl),
      },
    };
  }

  function matchesMode(p, mode) {
    if (!mode) return true;
    const cls = classifyPlace(p);
    return Boolean(cls[mode]);
  }

  function plannerBonus(p, mode) {
    if (!mode) return 0;
    return matchesMode(p, mode) ? 4.2 : -5.5;
  }

  function getBadgesHtml(p) {
    const cls = classifyPlace(p);
    const pills = [];
    if (cls.wheelchair) pills.push(`<span class="jpgo-badge-pill info" title="${cls.isOsmVerified.wheelchair ? "OSM 實測無障礙" : "設施類型推定"}">♿ ${cls.isOsmVerified.wheelchair ? "OSM無障礙" : "平緩友善"}</span>`);
    if (cls.family) pills.push(`<span class="jpgo-badge-pill ok" title="${cls.isOsmVerified.family ? "OSM 尿布台標記" : "親子關鍵字推定"}">👨‍👩‍👧 親子適合</span>`);
    if (cls.vegetarian) pills.push(`<span class="jpgo-badge-pill ok" title="${cls.isOsmVerified.vegetarian ? "OSM 素食標記" : "素食關鍵字推定"}">🥗 蔬食友善</span>`);
    if (cls.halal) pills.push(`<span class="jpgo-badge-pill warn" title="${cls.isOsmVerified.halal ? "OSM Halal 標記" : "海鮮/無豬推定"}">🕌 無豬/清真參考</span>`);
    return pills.join("");
  }

  function buildAllergyCard(selectedKeys) {
    const keys = Array.isArray(selectedKeys) ? selectedKeys : Array.from(selectedKeys || []);
    const items = ALLERGY_ITEMS.filter(x => keys.includes(x.key));
    const list = items.length ? items : [ALLERGY_ITEMS[0]];
    return {
      ja: `すみません、確認させてください。\n${list.map(x => `・${x.ja}`).join("\n")}\nよろしくお願いします。`,
      romaji: list.map(x => x.romaji).join(" / "),
      zh: list.map(x => x.zh).join("；"),
      items: list,
    };
  }

  function renderAccessModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const activeMode = app.state?.dietAccessMode || "";
    const countFor = m => (app.PLACES || []).filter(p => matchesMode(p, m)).length;

    let bodyHtml = "";
    if (accessState.tab === "filter") {
      const modes = [
        ["", "✨ 全部不限", (app.PLACES || []).length],
        ["wheelchair", "♿ 輪椅／無障礙推估", countFor("wheelchair")],
        ["family", "👨‍👩‍👧 親子／小孩放電", countFor("family")],
        ["vegetarian", "🥗 蔬食／素食關鍵字", countFor("vegetarian")],
        ["halal", "🕌 清真／海鮮無豬參考", countFor("halal")],
      ];
      bodyHtml = `
        <div style="font-size:12px;color:var(--muted);line-height:1.5;">${sc("優先採用 OpenStreetMap 實測標籤（")}<code>wheelchair</code> / <code>diet:*</code>${sc("），未標註點則依場館類型與關鍵字誠實標示「推定參考」，建議出發前再向店家確認。")}</div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${modes.map(([m, label, cnt]) => `
            <button class="btn ${activeMode === m ? "btn-primary" : ""}" type="button" style="justify-content:space-between;min-height:40px;" onclick="window.JpgoAccessDiet.setMode('${m}')">
              <span>${esc(sc(label))}</span>
              <span style="font-size:11.5px;opacity:0.85;">${cnt} ${sc("處")}</span>
            </button>
          `).join("")}
        </div>
        <a class="mini-btn" href="https://maps.app.goo.gl/1yn521PYnZmiYK7z8" target="_blank" rel="noopener noreferrer" style="width:fit-content;">${sc("🥗 開啟官方「素食獨立區」Google 地圖清單 ↗")}</a>
        <div style="display:flex;gap:6px;">
          <button class="btn" type="button" style="flex:1;" onclick="window.JpgoAccessDiet.applyToExplore()">${sc("🗺️ 套用至探索地圖")}</button>
          <button class="btn btn-primary" type="button" style="flex:1;" onclick="window.JpgoAccessDiet.applyToPlanner()">${sc("✨ 以此條件排程")}</button>
        </div>
      `;
    } else {
      const card = buildAllergyCard(Array.from(accessState.selectedAllergies));
      bodyHtml = `
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          ${ALLERGY_ITEMS.map(x => `
            <button class="allergy-chip ${accessState.selectedAllergies.has(x.key) ? "active" : ""}" type="button" onclick="window.JpgoAccessDiet.toggleAllergy('${x.key}')">${esc(sc(x.label))}</button>
          `).join("")}
        </div>
        <div class="phrase-giant-card">
          <div class="phrase-giant-ja" style="white-space:pre-line;font-size:16px;line-height:1.6;">${esc(card.ja)}</div>
          <div class="phrase-giant-romaji">${esc(card.romaji)}</div>
          <div class="phrase-giant-zh">${esc(sc(card.zh))}</div>
          <button class="btn btn-primary" type="button" style="width:100%;min-height:44px;font-weight:900;margin-top:10px;" onclick="window.JpgoAccessDiet.speakCard()">${sc("🔊 日語朗讀給店員聽")}</button>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>♿🥗 ${esc(app.t?.("accessDietModalTitle") || "友善篩選 & 過敏／飲食日文指認卡")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="hud-tab-grid">
          <button class="btn ${accessState.tab === "filter" ? "btn-primary" : ""}" type="button" onclick="window.JpgoAccessDiet.setTab('filter')">${sc("♿🥗 友善篩選")}</button>
          <button class="btn ${accessState.tab === "card" ? "btn-primary" : ""}" type="button" onclick="window.JpgoAccessDiet.setTab('card')">${sc("🗣️ 過敏／飲食日文卡")}</button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function setMode(m) {
    const app = getApp();
    if (app.state) app.state.dietAccessMode = m;
    const btn = document.getElementById("btnAccessDietFilter");
    if (btn) btn.classList.toggle("active", Boolean(m));
    renderAccessModal();
  }

  function openModal(initialTab = "filter") {
    const app = getApp();
    accessState.tab = initialTab === "card" ? "card" : "filter";
    const modal = app.openFeatureModal?.("access-diet");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    renderAccessModal();
  }

  window.JpgoAccessDiet = {
    ALLERGY_ITEMS,
    classifyPlace,
    matchesMode,
    plannerBonus,
    getBadgesHtml,
    buildAllergyCard,
    setMode,
    openModal,
    setTab: t => { accessState.tab = t; renderAccessModal(); },
    toggleAllergy: k => {
      if (accessState.selectedAllergies.has(k) && accessState.selectedAllergies.size > 1) accessState.selectedAllergies.delete(k);
      else accessState.selectedAllergies.add(k);
      renderAccessModal();
    },
    speakCard: () => {
      const card = buildAllergyCard(Array.from(accessState.selectedAllergies));
      window.JpgoLiveHud?.speakJa?.(card.ja);
    },
    applyToExplore: () => {
      const app = getApp();
      app.closeFeatureModal?.();
      app.switchTab?.("explore");
      app.applyFilters?.(true);
      app.showToast?.(app.state?.dietAccessMode ? `已套用友善篩選模式：${app.state.dietAccessMode}` : "已顯示全部景點");
    },
    applyToPlanner: () => {
      const app = getApp();
      app.closeFeatureModal?.();
      app.switchTab?.("trip");
      if (app.state) app.state.tripSubTab = "planner";
      app.generateTripPlan?.();
    },
  };
})();
