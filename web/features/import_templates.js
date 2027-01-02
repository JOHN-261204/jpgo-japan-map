// JPGO v41 Feature Module: #20 Google Takeout CSV, #21 IG/Threads Text AI Extractor, #22 PWA Share Target & #37 10 Master Templates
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
  // 📥 #20 Google Takeout CSV Parser (RFC-4180, Zero Dependencies)
  // ============================================================
  function parseCsv(rawText) {
    const text = String(rawText || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\n") {
          row.push(field);
          if (row.some(c => c.trim() !== "")) rows.push(row);
          row = [];
          field = "";
        } else if (ch !== "\r") {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      if (row.some(c => c.trim() !== "")) rows.push(row);
    }
    return rows;
  }

  function extractCoordsFromUrl(url) {
    const txt = String(url || "");
    const res = [
      /@(-?\d+\.\d+),(-?\d+\.\d+)/,
      /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
      /[?&](?:q|ll|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    ];
    for (const re of res) {
      const m = re.exec(txt);
      if (m) {
        const lat = Number(m[1]);
        const lng = Number(m[2]);
        if (lat >= 20 && lat <= 47 && lng >= 122 && lng <= 155) return { lat, lng };
      }
    }
    return null;
  }

  function normName(s) {
    return String(s || "").toLowerCase().replace(/[\s・·\-_「」『』()（）【】[\]]+/g, "").trim();
  }

  function matchPlaceInDb(name, coords = null) {
    const app = getApp();
    const places = app.PLACES || [];
    if (coords && app.haversineKm) {
      let best = null;
      let bestKm = 0.18; // 180m proximity match
      for (const p of places) {
        const km = app.haversineKm(coords.lat, coords.lng, p.lat, p.lng);
        if (km < bestKm) { bestKm = km; best = p; }
      }
      if (best) return best;
    }
    const nq = normName(name);
    if (!nq || nq.length < 2) return null;
    for (const p of places) {
      const pt = normName(p.title);
      const pj = normName(p.ja);
      if (pt === nq || (pj && pj === nq)) return p;
    }
    if (nq.length >= 3) {
      for (const p of places) {
        const pt = normName(p.title);
        const pj = normName(p.ja);
        if ((pt && (pt.includes(nq) || nq.includes(pt))) || (pj && (pj.includes(nq) || nq.includes(pj)))) {
          return p;
        }
      }
    }
    return null;
  }

  function importTakeoutCsvText(csvText) {
    const rows = parseCsv(csvText);
    if (rows.length < 2) return { matched: [], created: [], skipped: 0 };
    const header = rows[0].map(h => h.trim().toLowerCase());
    const idxTitle = header.findIndex(h => /title|name|名稱|標題|店名/.test(h));
    const idxUrl = header.findIndex(h => /url|link|連結/.test(h));
    const idxNote = header.findIndex(h => /note|comment|備註|說明/.test(h));
    const idxLat = header.findIndex(h => /^lat|latitude|緯度/.test(h));
    const idxLng = header.findIndex(h => /^lng|lon|longitude|經度/.test(h));

    const matched = [];
    const created = [];
    let skipped = 0;

    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const title = String(cols[idxTitle >= 0 ? idxTitle : 0] || "").trim();
      const url = idxUrl >= 0 ? String(cols[idxUrl] || "").trim() : "";
      const note = idxNote >= 0 ? String(cols[idxNote] || "").trim() : "";
      let coords = null;
      if (idxLat >= 0 && idxLng >= 0) {
        const la = Number(cols[idxLat]);
        const ln = Number(cols[idxLng]);
        if (Number.isFinite(la) && Number.isFinite(ln) && la >= 20 && la <= 47 && ln >= 122 && ln <= 155) {
          coords = { lat: la, lng: ln };
        }
      }
      if (!coords && url) coords = extractCoordsFromUrl(url);
      if (!title && !coords) { skipped++; continue; }

      const dbHit = matchPlaceInDb(title, coords);
      if (dbHit) {
        matched.push(dbHit);
      } else if (coords && window.JpgoCustomStops?.registerCustomPlace) {
        const custom = window.JpgoCustomStops.registerCustomPlace({
          title: title || `CSV 地標 (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
          lat: coords.lat,
          lng: coords.lng,
          url: url || `https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`,
          note,
          cat: "自然風景・公園・展望",
          pref: "自訂",
          region: "自訂",
        });
        created.push(custom);
      } else {
        skipped++;
      }
    }
    return { matched, created, skipped };
  }

  // ============================================================
  // 📋 #21 Paste IG / Threads Text → 3-Tier AI + Local DB Extractor
  // ============================================================
  function localExtractSpotsFromText(rawText) {
    const app = getApp();
    const text = String(rawText || "");
    const lines = text
      .split(/[\n\r→➔>｜|/、,，;；]+/)
      .map(s => s.replace(/^[\s\-*•・\d.()①②③④⑤⑥⑦⑧⑨⑩#]+/, "").trim())
      .filter(s => s.length >= 2 && s.length <= 36);

    const seen = new Set();
    const out = [];
    for (const seg of lines) {
      const hit = matchPlaceInDb(seg);
      if (hit && !seen.has(hit.id)) {
        seen.add(hit.id);
        out.push({ name: hit.title, place: hit, source: "db" });
      }
    }
    // Secondary substring scan across all JP places if few hits
    if (out.length < 3 && text.length >= 4 && app.PLACES) {
      const cleanTxt = normName(text);
      for (const p of app.PLACES) {
        if (seen.has(p.id)) continue;
        const pt = normName(p.title);
        const pj = normName(p.ja);
        if ((pt.length >= 3 && cleanTxt.includes(pt)) || (pj.length >= 3 && cleanTxt.includes(pj))) {
          seen.add(p.id);
          out.push({ name: p.title, place: p, source: "db-scan" });
          if (out.length >= 12) break;
        }
      }
    }
    return out;
  }

  async function extractSpotsFromText(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return [];
    const results = [];
    const usedIds = new Set();

    try {
      const res = await fetch("/api/extract-spots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text.slice(0, 3500), lang: document.documentElement.lang === "en" ? "en" : (document.documentElement.lang === "ja" ? "ja" : "zh") }),
      });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.spots)) {
        for (const item of data.spots) {
          const hit = matchPlaceInDb(item.name);
          if (hit && !usedIds.has(hit.id)) {
            usedIds.add(hit.id);
            results.push({ name: hit.title, place: hit, source: `ai-${data.provider || "ok"}` });
          } else if (item.name) {
            results.push({ name: item.name, area: item.area || "", cat: item.cat || "", place: null, source: "ai-unmatched" });
          }
        }
      }
    } catch {}

    if (results.length === 0) {
      return localExtractSpotsFromText(text);
    }
    return results;
  }

  let importState = { tab: "csv", pending: [] };

  function commitPlaces(places, asPlan = false) {
    const app = getApp();
    if (!places.length) return;
    places.forEach(p => app.userState?.starred?.add(p.id));
    app.saveUserState?.();
    if (asPlan) {
      const daysCount = Math.max(1, Math.min(7, Math.ceil(places.length / 5)));
      const buckets = typeof app.clusterSpotsIntoDays === "function" ? app.clusterSpotsIntoDays(places, daysCount) : [places];
      app.state.plan = {
        title: `📥 匯入專屬行程 (${places.length}站)`,
        days: buckets.filter(b => b.length > 0).map(b => (typeof app.optimizeDayOrder === "function" ? app.optimizeDayOrder(b) : b).map(p => p.id)),
        travelMode: "pass",
        passIds: [],
        resolvedPassIds: [],
        drivePreset: "",
      };
      app.state.planActiveDay = -1;
      app.state.tripSubTab = "planner";
      app.recomputePlanContinuity?.(app.state.plan);
      app.savePlanDraft?.();
      app.closeFeatureModal?.();
      app.switchTab?.("trip");
      app.renderTripList?.();
      app.renderPlanMapAndRoutes?.(true);
      app.showToast?.(`✨ 已把 ${places.length} 站排成 ${app.state.plan.days.length} 天順路行程！`);
    } else {
      app.closeFeatureModal?.();
      app.renderTripList?.();
      app.applyFilters?.(false);
      app.showToast?.(`⭐ 已將 ${places.length} 個地點加入收藏行程！`);
    }
  }

  function renderImportModal(prefillText = "") {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const isCsv = importState.tab === "csv";

    const listHtml = importState.pending.length > 0 ? `
      <div class="import-results-box">
        <div style="font-size:12px;font-weight:800;">偵測到 ${importState.pending.length} 個景點：</div>
        <div style="max-height:160px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">
          ${importState.pending.map((p, i) => `<div class="import-res-item">${i + 1}. <strong>${esc(p.title)}</strong> <span>${esc(p.pref)}</span></div>`).join("")}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn" id="btnImportStarAll" type="button">⭐ 全部加入行程</button>
          <button class="btn btn-primary" id="btnImportBuildPlan" type="button">✨ 直接排成順路行程</button>
        </div>
      </div>
    ` : "";

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>📥 ${esc(app.t?.("importModalTitle") || "匯入 Google CSV ／ 貼 IG・Threads 文字")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="import-tab-row">
          <button class="btn ${isCsv ? "btn-primary" : ""}" type="button" onclick="window.JpgoImport.setTab('csv')">📥 Google Takeout CSV</button>
          <button class="btn ${!isCsv ? "btn-primary" : ""}" type="button" onclick="window.JpgoImport.setTab('text')">${sc("📋 貼 IG／Threads 文字")}</button>
        </div>
        ${isCsv ? `
          <div style="font-size:12px;color:var(--muted);line-height:1.5;">
            ${sc("純前端解析 Google Takeout「已儲存地點」CSV（含 Title / URL / Note），100% 不上傳雲端。")}
          </div>
          <input type="file" id="importCsvFile" accept=".csv,text/csv" style="font-size:12px;" />
          <textarea id="importCsvText" rows="5" placeholder="${sc("或直接貼上 CSV 內容：Title,URL,Note...")}" style="width:100%;padding:8px;border-radius:10px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;"></textarea>
          <button class="btn btn-primary" id="btnParseTakeoutCsv" type="button">${sc("🔍 解析 CSV 地點")}</button>
        ` : `
          <div style="font-size:12px;color:var(--muted);line-height:1.5;">
            ${sc("直接複製 IG／Threads／部落格的攻略文字貼上（不抓網頁爬蟲），自動透過免費 AI＋本地資料庫抓出所有景點！")}
          </div>
          <textarea id="importSocialText" rows="6" placeholder="${sc("例：京都3天必去：清水寺 → 伏見稻荷大社 → 錦市場 → 藍瓶咖啡京都...")}" style="width:100%;padding:8px;border-radius:10px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;">${esc(prefillText)}</textarea>
          <button class="btn btn-primary" id="btnExtractSocialText" type="button">${sc("✨ AI 智慧抽取景點")}</button>
        `}
        <div id="importStatus" style="font-size:12px;color:var(--muted);"></div>
        ${listHtml}
      </div>
    `;

    const fileInp = document.getElementById("importCsvFile");
    if (fileInp) {
      fileInp.onchange = async e => {
        const f = e.target.files?.[0];
        if (!f) return;
        const txt = await f.text();
        const ta = document.getElementById("importCsvText");
        if (ta) ta.value = txt;
      };
    }

    const csvBtn = document.getElementById("btnParseTakeoutCsv");
    if (csvBtn) {
      csvBtn.onclick = () => {
        const txt = document.getElementById("importCsvText")?.value || "";
        const res = importTakeoutCsvText(txt);
        importState.pending = [...res.matched, ...res.created];
        renderImportModal();
        const st = document.getElementById("importStatus");
        if (st) st.textContent = `解析完成：匹配庫內 ${res.matched.length} 筆、新增座標 ${res.created.length} 筆、略過 ${res.skipped} 筆`;
      };
    }

    const socBtn = document.getElementById("btnExtractSocialText");
    if (socBtn) {
      socBtn.onclick = async () => {
        const txt = document.getElementById("importSocialText")?.value || "";
        const st = document.getElementById("importStatus");
        if (!txt.trim()) { if (st) st.textContent = "請先貼上一段文字！"; return; }
        socBtn.disabled = true;
        if (st) st.textContent = "⏳ 正在萃取景點並比對資料庫...";
        const hits = await extractSpotsFromText(txt);
        socBtn.disabled = false;
        importState.pending = hits.filter(h => h.place).map(h => h.place);
        renderImportModal(txt);
        const st2 = document.getElementById("importStatus");
        if (st2) st2.textContent = importState.pending.length > 0
          ? `✅ 成功找出 ${importState.pending.length} 個可用地點！`
          : "⚠️ 沒有比對到資料庫內的日本地標，試著簡化店名或加上城市名。";
      };
    }

    const starAll = document.getElementById("btnImportStarAll");
    if (starAll) starAll.onclick = () => commitPlaces(importState.pending, false);
    const buildAll = document.getElementById("btnImportBuildPlan");
    if (buildAll) buildAll.onclick = () => commitPlaces(importState.pending, true);
  }

  function openImportModal(tab = "csv", prefillText = "") {
    const modal = getApp().openFeatureModal?.("import");
    if (!modal) return;
    importState.tab = tab;
    importState.pending = [];
    renderImportModal(prefillText);
  }

  function setTab(t) {
    importState.tab = t;
    importState.pending = [];
    renderImportModal();
  }

  // ============================================================
  // 📲 #22 Android PWA Web Share Target Query Handler
  // ============================================================
  function handleIncomingShareParams(searchStr) {
    try {
      const params = new URLSearchParams(searchStr ?? (typeof location !== "undefined" ? location.search : ""));
      const shareTitle = (params.get("share_title") || "").trim();
      const shareText = (params.get("share_text") || "").trim();
      const shareUrl = (params.get("share_url") || "").trim();
      if (!shareTitle && !shareText && !shareUrl) return false;

      const combined = `${shareUrl} ${shareText}`.trim();
      const urlMatch = /https?:\/\/[^\s]+/i.exec(combined);
      const coordMatch = /-?\d{1,2}\.\d+\s*,\s*-?\d{1,3}\.\d+/.exec(combined);

      try {
        if (typeof location !== "undefined" && location.protocol !== "file:" && typeof history !== "undefined" && history.replaceState) {
          history.replaceState(null, "", location.pathname);
        }
      } catch {}

      if (urlMatch && /google\.|goo\.gl|maps\.app/i.test(urlMatch[0])) {
        window.JpgoCustomStops?.openModal?.(0);
        const uInp = document.getElementById("csInputUrl");
        const tInp = document.getElementById("csInputTitle");
        if (uInp) uInp.value = urlMatch[0];
        if (tInp) tInp.value = shareTitle;
        return "custom-stop";
      }
      if (coordMatch) {
        window.JpgoCustomStops?.openModal?.(0);
        const uInp = document.getElementById("csInputUrl");
        const tInp = document.getElementById("csInputTitle");
        if (uInp) uInp.value = coordMatch[0];
        if (tInp) tInp.value = shareTitle;
        return "custom-stop";
      }
      openImportModal("text", [shareTitle, shareText, shareUrl].filter(Boolean).join("\n"));
      return "import-text";
    } catch {
      return false;
    }
  }

  window.JpgoImport = {
    parseCsv,
    extractCoordsFromUrl,
    matchPlaceInDb,
    importTakeoutCsvText,
    localExtractSpotsFromText,
    extractSpotsFromText,
    openModal: openImportModal,
    setTab,
    handleIncomingShareParams,
  };

  // ============================================================
  // 📚 #37 10 Curated Master Itinerary Templates
  // ============================================================
  const TEMPLATES = [
    { id: "kansai_classic_5", tag: "classic", badge: "🔥 經典首選", title: "關西京都×大阪 5 日黃金線", days: 5, pace: 6, mode: "pass", passIds: ["kansai_railway_pass"], prefs: ["京都府", "大阪府"], keywords: ["清水", "伏見", "嵐山", "道頓堀", "黑門", "拉麵", "神社"] },
    { id: "tokyo_fuji_5", tag: "classic", badge: "🗼 都會景觀", title: "東京×富士河口湖 5 日必玩", days: 5, pace: 6, mode: "pass", passIds: ["tokyo_subway"], prefs: ["東京都", "山梨縣", "神奈川縣"], keywords: ["淺草", "澀谷", "新宿", "河口湖", "富士", "鎌倉", "拉麵"] },
    { id: "kyushu_ramen_onsen_5", tag: "foodie", badge: "🍜 美食溫泉", title: "北九州福岡×由布院 5 日拉麵溫泉", days: 5, pace: 5, mode: "pass", passIds: ["jr_north_kyushu"], prefs: ["福岡縣", "大分縣", "熊本縣"], keywords: ["博多", "天神", "拉麵", "由布院", "溫泉", "熊本", "太宰府"] },
    { id: "hokkaido_6", tag: "nature", badge: "❄️ 北國絕景", title: "北海道札幌×小樽×函館 6 日", days: 6, pace: 5, mode: "drive", passIds: [], prefs: ["北海道"], keywords: ["札幌", "小樽", "函館", "海鮮", "拉麵", "展望", "公園"] },
    { id: "okinawa_drive_4", tag: "drive", badge: "🌺 海島自駕", title: "沖繩那霸×北部海景 4 日自駕", days: 4, pace: 5, mode: "drive", passIds: [], prefs: ["沖繩縣"], keywords: ["那霸", "美之海", "國際通", "海", "咖啡", "展望"] },
    { id: "chubu_alps_5", tag: "nature", badge: "🏔️ 合掌村", title: "名古屋×高山×金澤 5 日昇龍道", days: 5, pace: 5, mode: "pass", passIds: ["takayama_hokuriku"], prefs: ["愛知縣", "岐阜縣", "石川縣"], keywords: ["名古屋", "高山", "白川", "金澤", "兼六園", "市場"] },
    { id: "hiroshima_seto_4", tag: "classic", badge: "⛩️ 瀨戶內", title: "廣島×宮島×岡山 4 日鐵道慢旅", days: 4, pace: 5, mode: "pass", passIds: ["kansai_hiroshima"], prefs: ["廣島縣", "岡山縣"], keywords: ["宮島", "嚴島", "原爆", "廣島燒", "倉敷", "尾道"] },
    { id: "tohoku_onsen_5", tag: "nature", badge: "♨️ 秘湯楓雪", title: "東北仙台×山形×青森 5 日溫泉紀行", days: 5, pace: 4, mode: "pass", passIds: ["jr_east_tohoku"], prefs: ["宮城縣", "山形縣", "青森縣", "岩手縣"], keywords: ["仙台", "松島", "銀山", "溫泉", "青森", "牛舌"] },
    { id: "tokyo_anime_3", tag: "anime", badge: "🎬 次元巡禮", title: "東京秋葉原×鎌倉 3 日聖地巡禮", days: 3, pace: 6, mode: "pass", passIds: ["tokyo_subway"], prefs: ["東京都", "神奈川縣"], keywords: ["秋葉原", "澀谷", "新宿", "鎌倉", "江之島", "須賀", "咖啡"] },
    { id: "kansai_march_3", tag: "hardcore", badge: "🥾 特種兵", title: "關西 3 天 30 站特種兵行軍", days: 3, pace: 10, mode: "pass", passIds: ["kyoto_bus_subway"], prefs: ["京都府", "大阪府"], keywords: ["寺", "神社", "拉麵", "咖啡", "市場", "城", "塔"] },
  ];

  function buildPlanFromTemplate(tpl) {
    const app = getApp();
    const prefSet = new Set(tpl.prefs || []);
    const pool = (app.PLACES || []).filter(p => prefSet.has(p.pref));
    const targetCount = Math.min(pool.length, tpl.days * tpl.pace);

    const scored = pool.map(p => {
      const hay = `${p.title || ""} ${p.ja || ""} ${p.note || ""} ${p.cat || ""}`;
      let sc = (p.hasOsm ? 2.0 : 0) + (p.note ? 1.0 : 0) - (p.dup ? 3.0 : 0);
      (tpl.keywords || []).forEach(kw => { if (hay.includes(kw)) sc += 3.2; });
      if (tpl.tag === "foodie" && /拉麵|壽司|燒肉|咖啡/.test(p.cat)) sc += 2.2;
      if (tpl.tag === "nature" && /自然|溫泉/.test(p.cat)) sc += 2.0;
      return { p, sc };
    }).sort((a, b) => b.sc - a.sc);

    const picked = scored.slice(0, targetCount).map(x => x.p);
    if (picked.length === 0) return null;

    const buckets = typeof app.clusterSpotsIntoDays === "function"
      ? app.clusterSpotsIntoDays(picked, tpl.days)
      : [picked];
    const days = buckets
      .filter(b => b.length > 0)
      .map(b => (typeof app.optimizeDayOrder === "function" ? app.optimizeDayOrder(b) : b).map(p => p.id));

    return {
      title: tpl.title,
      days,
      travelMode: tpl.mode,
      passIds: tpl.passIds.slice(),
      resolvedPassIds: tpl.passIds.slice(),
      drivePreset: "",
    };
  }

  function applyTemplate(tplId) {
    const app = getApp();
    const tpl = TEMPLATES.find(x => x.id === tplId);
    if (!tpl) return false;
    const plan = buildPlanFromTemplate(tpl);
    if (!plan) {
      app.showToast?.("此模板暫時無法建立行程");
      return false;
    }
    app.state.plan = plan;
    app.state.planDays = plan.days.length;
    app.state.planPace = tpl.pace;
    app.state.planTravelMode = tpl.mode;
    app.state.planPassIds = tpl.passIds.slice();
    app.state.planDayPaces = {};
    app.state.planActiveDay = -1;
    app.state.planCustomTimes = {};
    app.state.tripSubTab = "planner";
    if (tpl.pace === 10 || tpl.pace === 15) app.state.oliveThemeArmed = true;

    const pSel = document.getElementById("planPaceSelect");
    if (pSel) pSel.value = String(tpl.pace);
    const dSel = document.getElementById("planDaysSelect");
    if (dSel) dSel.value = String(plan.days.length);

    app.recomputePlanContinuity?.(plan);
    app.savePlanDraft?.();
    app.closeFeatureModal?.();
    app.switchTab?.("trip");
    app.renderTripList?.();
    app.renderPlanMapAndRoutes?.(true);
    app.showToast?.(`📚 已套用「${tpl.title}」(${plan.days.length} 天 ${plan.days.flat().length} 站)！`);
    return true;
  }

  let tplTag = "all";

  function renderTemplatesModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const tags = [["all", "全部"], ["classic", "經典"], ["foodie", "美食"], ["nature", "風景溫泉"], ["drive", "自駕"], ["anime", "聖地"], ["hardcore", "特種兵"]];
    const visible = tplTag === "all" ? TEMPLATES : TEMPLATES.filter(t => t.tag === tplTag);
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>📚 ${esc(app.t?.("templatesModalTitle") || "達人精選行程模板庫（10 款）")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${tags.map(([k, l]) => `<button class="mini-btn ${tplTag === k ? "on-starred" : ""}" type="button" onclick="window.JpgoTemplates.setTag('${k}')">${esc(sc(l))}</button>`).join("")}
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${visible.map(tpl => `
            <div class="template-card">
              <div style="min-width:0;flex:1;">
                <div style="font-size:11px;font-weight:800;color:var(--accent);">${esc(sc(tpl.badge))} · ${tpl.days} ${sc("天")} · ${sc("每日")} ${tpl.pace} ${sc("站")}</div>
                <div style="font-size:13.5px;font-weight:900;margin:2px 0;">${esc(sc(tpl.title))}</div>
                <div style="font-size:11px;color:var(--muted);">${sc(tpl.mode === "drive" ? "🚗 自駕推薦" : "🎫 套票優先")} · ${esc(tpl.prefs.map(pr => app.displayPref?.(pr) || sc(pr)).join("／"))}</div>
              </div>
              <button class="btn btn-primary" type="button" style="flex-shrink:0;font-size:12px;padding:7px 11px;" onclick="window.JpgoTemplates.applyTemplate('${tpl.id}')">${sc("⚡ 套用")}</button>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function openTemplatesModal() {
    const modal = getApp().openFeatureModal?.("templates");
    if (!modal) return;
    tplTag = "all";
    renderTemplatesModal();
  }

  function setTag(tag) { tplTag = tag; renderTemplatesModal(); }

  window.JpgoTemplates = {
    TEMPLATES,
    buildPlanFromTemplate,
    applyTemplate,
    openModal: openTemplatesModal,
    setTag,
  };
})();
