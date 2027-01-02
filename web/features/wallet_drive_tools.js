// JPGO v61 Feature Module: Offline Ticket/QR Vault (IndexedDB), Official Coupon Sheet & Japan Self-Drive Car-Nav Survival Kit
(() => {
  "use strict";

  const DB_NAME = "jpgo_ticket_vault_v1";
  const DB_VERSION = 1;
  const STORE_NAME = "tickets";
  const META_KEY = "jpgo_wallet_meta_v1";
  const FALLBACK_KEY = "jpgo_wallet_fallback_v1";
  const SAFE_ID_RE = /^tkt_[a-z0-9_]+$/;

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

  function getLang() {
    return getApp().getCurrentLang?.() || "zh";
  }

  function sc(s) {
    return getLang() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
  }

  function pickLoc(obj, field = "name") {
    const lang = getLang();
    if (!obj) return "";
    if (lang === "en") return obj[`${field}En`] || obj[field] || "";
    if (lang === "ja") return obj[`${field}Ja`] || obj[field] || "";
    if (lang === "ko") return obj[`${field}Ko`] || obj[`${field}En`] || obj[field] || "";
    if (lang === "zh-CN") return obj[`${field}Cn`] || sc(obj[field] || "");
    return obj[field] || "";
  }

  function copyText(txt, toastMsg) {
    const s = String(txt || "");
    if (!s) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(s).catch(() => {});
      }
    } catch {}
    getApp().showToast?.(toastMsg || `✅ ${s}`);
  }

  function safeId(raw) {
    const s = String(raw || "");
    return SAFE_ID_RE.test(s) ? s : "";
  }

  function genTicketId() {
    return `tkt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ============================================================
  // 🎫 1. Offline Ticket / QR Vault (100% Local IndexedDB)
  // ============================================================
  const TICKET_CATS = [
    { id: "vjw", icon: "🛂", zh: "Visit Japan Web", en: "Visit Japan Web", ja: "Visit Japan Web", ko: "Visit Japan Web", "zh-CN": "Visit Japan Web" },
    { id: "rail", icon: "🚄", zh: "交通票券", en: "Rail / Transit", ja: "鉄道・乗車券", ko: "철도·교통권", "zh-CN": "交通票券" },
    { id: "park", icon: "🎢", zh: "樂園・展覽", en: "Park / Exhibit", ja: "パーク・展示", ko: "테마파크·전시", "zh-CN": "乐园・展览" },
    { id: "flight", icon: "✈️", zh: "登機證", en: "Flight / Boarding", ja: "搭乗券・予約", ko: "항공·탑승권", "zh-CN": "登机牌" },
    { id: "hotel", icon: "🏨", zh: "住宿憑證", en: "Hotel Voucher", ja: "宿泊予約", ko: "숙소 바우처", "zh-CN": "住宿凭证" },
    { id: "other", icon: "🎫", zh: "其他憑證", en: "Other Pass", ja: "その他チケット", ko: "기타 티켓", "zh-CN": "其他凭证" },
  ];

  const TICKET_PRESETS = [
    { title: "Visit Japan Web QR", category: "vjw", dayIdx: -1 },
    { title: "新幹線 SmartEX / JR 票", category: "rail", dayIdx: 0 },
    { title: "USJ / 迪士尼 / teamLab", category: "park", dayIdx: 0 },
    { title: "登機證 / 訂位代號", category: "flight", dayIdx: 0 },
    { title: "飯店訂房憑證", category: "hotel", dayIdx: 0 },
  ];

  let ticketsCache = [];
  let walletMeta = [];
  let walletDbPromise = null;
  let walletInitialized = false;
  let pendingImageDataUrl = "";
  let pendingFileName = "";
  let walletState = {
    tab: "vault",
    dayFilter: -2, // -2 = all, -1 = general, >=0 = specific dayIdx
    viewerId: "",
    formOpen: false,
    presetTitle: "",
    presetCat: "vjw",
    presetDay: -1,
  };
  let activeWakeLock = null;

  function loadMetaFromStorage() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(META_KEY) : null;
      const arr = JSON.parse(raw || "[]");
      if (Array.isArray(arr)) walletMeta = arr;
    } catch {
      walletMeta = [];
    }
  }

  function syncMeta() {
    walletMeta = ticketsCache.map(t => ({
      id: t.id,
      title: t.title,
      category: t.category,
      dayIdx: Number.isInteger(t.dayIdx) ? t.dayIdx : -1,
      stopId: t.stopId ?? null,
    }));
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(META_KEY, JSON.stringify(walletMeta));
      }
    } catch {}
  }

  function loadFallbackTextTickets() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(FALLBACK_KEY) : null;
      const arr = JSON.parse(raw || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveFallbackTextTickets(arr) {
    try {
      if (typeof localStorage !== "undefined") {
        const textOnly = arr.map(t => ({ ...t, imageDataUrl: "" }));
        localStorage.setItem(FALLBACK_KEY, JSON.stringify(textOnly));
      }
    } catch {}
  }

  function hasIndexedDb() {
    return typeof indexedDB !== "undefined" && indexedDB !== null && typeof indexedDB.open === "function";
  }

  function openDb() {
    if (!hasIndexedDb()) return Promise.resolve(null);
    if (walletDbPromise) return walletDbPromise;
    walletDbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: "id" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => { walletDbPromise = null; resolve(null); };
        req.onblocked = () => { walletDbPromise = null; resolve(null); };
      } catch {
        walletDbPromise = null;
        resolve(null);
      }
    });
    return walletDbPromise;
  }

  function normalizeTicket(raw) {
    const id = safeId(raw?.id) || genTicketId();
    const catOk = TICKET_CATS.some(c => c.id === raw?.category);
    const dRaw = Number(raw?.dayIdx);
    const dayIdx = Number.isInteger(dRaw) && dRaw >= -1 && dRaw <= 14 ? dRaw : -1;
    const imgRaw = String(raw?.imageDataUrl || "");
    const imageDataUrl = imgRaw.startsWith("data:image/") ? imgRaw : "";
    return {
      id,
      title: String(raw?.title || "Ticket").trim().slice(0, 80) || "Ticket",
      category: catOk ? raw.category : "other",
      dayIdx,
      stopId: raw?.stopId != null && Number.isFinite(Number(raw.stopId)) ? Number(raw.stopId) : null,
      codeText: String(raw?.codeText || "").trim().slice(0, 600),
      note: String(raw?.note || "").trim().slice(0, 400),
      imageDataUrl,
      createdAt: Number(raw?.createdAt) || Date.now(),
    };
  }

  async function loadTickets() {
    const db = await openDb();
    if (!db) {
      if (!walletInitialized) {
        ticketsCache = loadFallbackTextTickets().map(normalizeTicket);
        walletInitialized = true;
      }
      syncMeta();
      return ticketsCache.slice();
    }
    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result.map(normalizeTicket) : [];
          rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          ticketsCache = rows;
          walletInitialized = true;
          syncMeta();
          resolve(ticketsCache.slice());
        };
        req.onerror = () => resolve(ticketsCache.slice());
      } catch {
        resolve(ticketsCache.slice());
      }
    });
  }

  async function saveTicket(spec) {
    const rec = normalizeTicket({
      ...spec,
      id: safeId(spec?.id) || genTicketId(),
      createdAt: Date.now(),
    });
    const db = await openDb();
    if (db) {
      await new Promise(resolve => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).put(rec);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
    ticketsCache = [rec, ...ticketsCache.filter(t => t.id !== rec.id)];
    walletInitialized = true;
    syncMeta();
    if (!db) saveFallbackTextTickets(ticketsCache);
    refreshTodayBannerSafe();
    return rec;
  }

  async function deleteTicket(id) {
    const cleanId = safeId(id);
    if (!cleanId) return false;
    const db = await openDb();
    if (db) {
      await new Promise(resolve => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).delete(cleanId);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
    const before = ticketsCache.length;
    ticketsCache = ticketsCache.filter(t => t.id !== cleanId);
    syncMeta();
    if (!db) saveFallbackTextTickets(ticketsCache);
    if (walletState.viewerId === cleanId) closePassViewer();
    refreshTodayBannerSafe();
    getApp().showToast?.(tr("walletDeletedToast", "🗑️ 已刪除票券憑證"));
    renderModalIfOpen();
    return ticketsCache.length < before;
  }

  async function clearAll() {
    const db = await openDb();
    if (db) {
      await new Promise(resolve => {
        try {
          const tx = db.transaction(STORE_NAME, "readwrite");
          tx.objectStore(STORE_NAME).clear();
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
    ticketsCache = [];
    syncMeta();
    if (!db) saveFallbackTextTickets([]);
    closePassViewer();
    refreshTodayBannerSafe();
    renderModalIfOpen();
    return true;
  }

  function listTickets() {
    return ticketsCache.slice();
  }

  function getCount() {
    return walletInitialized ? ticketsCache.length : walletMeta.length;
  }

  function getTicketsForDay(dayIdx) {
    const d = Number(dayIdx);
    return ticketsCache.filter(t => t.dayIdx === -1 || t.dayIdx === d);
  }

  function getCountForDay(dayIdx) {
    const d = Number(dayIdx);
    const src = walletInitialized ? ticketsCache : walletMeta;
    return src.filter(t => t.dayIdx === -1 || t.dayIdx === d).length;
  }

  function refreshTodayBannerSafe() {
    try {
      const app = getApp();
      if (app.state?.plan) window.JpgoTodayMode?.renderBanner?.(app.state.plan);
    } catch {}
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (typeof FileReader === "undefined") { resolve(""); return; }
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => reject(fr.error || new Error("FileReader failed"));
      fr.readAsDataURL(file);
    });
  }

  async function compressTicketImage(file) {
    if (!file) return "";
    const rawDataUrl = await readFileAsDataUrl(file).catch(() => "");
    if (!rawDataUrl || !rawDataUrl.startsWith("data:image/")) return "";
    if (file.size <= 350 * 1024) return rawDataUrl;
    if (typeof document === "undefined" || typeof Image === "undefined") return rawDataUrl;
    return new Promise(resolve => {
      try {
        const img = new Image();
        img.onload = () => {
          try {
            const maxSide = 1400;
            let w = img.naturalWidth || img.width || 0;
            let h = img.naturalHeight || img.height || 0;
            if (!w || !h) { resolve(rawDataUrl); return; }
            if (Math.max(w, h) > maxSide) {
              const scale = maxSide / Math.max(w, h);
              w = Math.round(w * scale);
              h = Math.round(h * scale);
            }
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (!ctx) { resolve(rawDataUrl); return; }
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const out = canvas.toDataURL("image/jpeg", 0.86);
            resolve(out && out.length < rawDataUrl.length ? out : rawDataUrl);
          } catch {
            resolve(rawDataUrl);
          }
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      } catch {
        resolve(rawDataUrl);
      }
    });
  }

  async function handleFileSelect(inputEl) {
    const file = inputEl?.files?.[0];
    const hintEl = typeof document !== "undefined" ? document.getElementById("walletFileHint") : null;
    if (!file) {
      pendingImageDataUrl = "";
      pendingFileName = "";
      if (hintEl) hintEl.textContent = "";
      return "";
    }
    if (hintEl) hintEl.textContent = "⏳ ...";
    const dataUrl = await compressTicketImage(file);
    pendingImageDataUrl = dataUrl;
    pendingFileName = String(file.name || "ticket.png").slice(0, 40);
    if (hintEl) {
      hintEl.textContent = dataUrl ? `✅ ${pendingFileName}` : "⚠️";
    }
    return dataUrl;
  }

  function applyPreset(idx) {
    const p = TICKET_PRESETS[idx];
    if (!p) return;
    walletState.formOpen = true;
    walletState.presetTitle = p.title;
    walletState.presetCat = p.category;
    walletState.presetDay = p.dayIdx;
    const tEl = typeof document !== "undefined" ? document.getElementById("walletTitleInp") : null;
    const cEl = typeof document !== "undefined" ? document.getElementById("walletCatSel") : null;
    const dEl = typeof document !== "undefined" ? document.getElementById("walletDaySel") : null;
    if (tEl) tEl.value = p.title;
    if (cEl) cEl.value = p.category;
    if (dEl) dEl.value = String(p.dayIdx);
  }

  async function handleFormSubmit() {
    const titleEl = typeof document !== "undefined" ? document.getElementById("walletTitleInp") : null;
    const catEl = typeof document !== "undefined" ? document.getElementById("walletCatSel") : null;
    const dayEl = typeof document !== "undefined" ? document.getElementById("walletDaySel") : null;
    const codeEl = typeof document !== "undefined" ? document.getElementById("walletCodeInp") : null;
    const noteEl = typeof document !== "undefined" ? document.getElementById("walletNoteInp") : null;
    const title = String(titleEl?.value || "").trim();
    const codeText = String(codeEl?.value || "").trim();
    if (!title && !codeText && !pendingImageDataUrl) {
      getApp().showToast?.("⚠️ 請輸入票券名稱、代號或選擇 QR 截圖");
      return null;
    }
    const rec = await saveTicket({
      title: title || pendingFileName || "Ticket",
      category: catEl?.value || "other",
      dayIdx: Number(dayEl?.value ?? -1),
      codeText,
      note: String(noteEl?.value || "").trim(),
      imageDataUrl: pendingImageDataUrl,
    });
    pendingImageDataUrl = "";
    pendingFileName = "";
    walletState.formOpen = false;
    walletState.presetTitle = "";
    getApp().showToast?.(tr("walletSavedToast", "✅ 已安全存入本機離線保險箱！"));
    renderModalIfOpen();
    return rec;
  }

  function catLabel(catId) {
    const c = TICKET_CATS.find(x => x.id === catId) || TICKET_CATS[TICKET_CATS.length - 1];
    const lang = getLang();
    return `${c.icon} ${c[lang] || c.zh}`;
  }

  function dayBadgeLabel(dayIdx) {
    if (dayIdx < 0) {
      const lang = getLang();
      if (lang === "en") return "All Days";
      if (lang === "ja") return "全日程";
      if (lang === "ko") return "전 일정";
      if (lang === "zh-CN") return "全行程通用";
      return "全行程通用";
    }
    return `Day ${dayIdx + 1}`;
  }

  function getFilteredTickets() {
    if (walletState.dayFilter === -2) return ticketsCache.slice();
    if (walletState.dayFilter === -1) return ticketsCache.filter(t => t.dayIdx === -1);
    return ticketsCache.filter(t => t.dayIdx === -1 || t.dayIdx === walletState.dayFilter);
  }

  function buildQrSvgIfAvailable(text, sizePx = 180) {
    const mat = window.JpgoPoster?.generateQrMatrix?.(text);
    if (!mat) return "";
    const n = mat.length;
    const q = 2;
    const vb = n + q * 2;
    let rects = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) rects += `<rect x="${c + q}" y="${r + q}" width="1" height="1" fill="#0f172a"/>`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${vb} ${vb}" style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;max-width:100%;height:auto;">${rects}</svg>`;
  }

  function renderVaultTabHtml() {
    const app = getApp();
    const nDays = app.state?.plan?.days?.length || 0;
    const filtered = getFilteredTickets();
    const dayOpts = [`<option value="-1" ${walletState.presetDay === -1 ? "selected" : ""}>${esc(dayBadgeLabel(-1))}</option>`]
      .concat(Array.from({ length: Math.max(nDays, 7) }, (_, i) =>
        `<option value="${i}" ${walletState.presetDay === i ? "selected" : ""}>Day ${i + 1}</option>`
      )).join("");
    const catOpts = TICKET_CATS.map(c =>
      `<option value="${c.id}" ${walletState.presetCat === c.id ? "selected" : ""}>${esc(c.icon + " " + (c[getLang()] || c.zh))}</option>`
    ).join("");

    const filterPills = [
      `<button class="mini-btn ${walletState.dayFilter === -2 ? "on-starred" : ""}" type="button" onclick="window.JpgoWallet.setDayFilter(-2)">ALL (${ticketsCache.length})</button>`,
      `<button class="mini-btn ${walletState.dayFilter === -1 ? "on-starred" : ""}" type="button" onclick="window.JpgoWallet.setDayFilter(-1)">${esc(dayBadgeLabel(-1))}</button>`,
    ];
    for (let i = 0; i < nDays; i++) {
      const cnt = ticketsCache.filter(t => t.dayIdx === i || t.dayIdx === -1).length;
      filterPills.push(`<button class="mini-btn ${walletState.dayFilter === i ? "on-starred" : ""}" type="button" onclick="window.JpgoWallet.setDayFilter(${i})">D${i + 1}${cnt ? ` (${cnt})` : ""}</button>`);
    }

    const cardsHtml = filtered.length
      ? filtered.map(t => {
          const id = safeId(t.id);
          if (!id) return "";
          const thumbHtml = t.imageDataUrl
            ? `<img class="wallet-ticket-thumb" src="${esc(t.imageDataUrl)}" alt="${esc(t.title)}" onclick="window.JpgoWallet.openPassViewer('${id}')" />`
            : `<div class="wallet-ticket-thumb is-placeholder" onclick="window.JpgoWallet.openPassViewer('${id}')">${esc((TICKET_CATS.find(c => c.id === t.category)?.icon) || "🎫")}</div>`;
          const codeHtml = t.codeText
            ? `<div class="wallet-ticket-code"><code>${esc(t.codeText.slice(0, 32))}${t.codeText.length > 32 ? "…" : ""}</code><button class="mini-btn" type="button" onclick="window.JpgoWallet.copyCode('${id}')">📋</button></div>`
            : "";
          return `
            <div class="wallet-ticket-card">
              ${thumbHtml}
              <div class="wallet-ticket-info">
                <div class="wallet-ticket-badges">
                  <span class="season-chip">${esc(catLabel(t.category))}</span>
                  <span class="season-chip">${esc(dayBadgeLabel(t.dayIdx))}</span>
                </div>
                <div class="wallet-ticket-title">${esc(t.title)}</div>
                ${codeHtml}
                ${t.note ? `<div class="wallet-ticket-note">${esc(t.note)}</div>` : ""}
                <div class="wallet-ticket-actions">
                  <button class="btn btn-primary wallet-show-btn" type="button" onclick="window.JpgoWallet.openPassViewer('${id}')">${esc(tr("walletShowPassBtn", "🎫 亮出憑證"))}</button>
                  <button class="mini-btn" type="button" onclick="window.JpgoWallet.deleteTicket('${id}')" aria-label="Delete">🗑️</button>
                </div>
              </div>
            </div>
          `;
        }).join("")
      : `<div class="wallet-empty">${esc(tr("walletEmptyHint", "尚未儲存任何票券。可新增 Visit Japan Web、新幹線 QR、樂園門票或訂位代號，過海關／驗票免網路秒亮出！"))}</div>`;

    return `
      <div class="wallet-privacy-bar">${esc(tr("walletPrivacyNote", "🔒 100% 僅存於你的裝置本機（IndexedDB），絕不上傳伺服器，飛航模式也能秒開。"))}</div>
      <div class="wallet-presets-row">
        ${TICKET_PRESETS.map((p, i) => `<button class="mini-btn" type="button" onclick="window.JpgoWallet.applyPreset(${i})">＋ ${esc(sc(p.title))}</button>`).join("")}
      </div>
      <div class="wallet-add-card">
        <div class="wallet-add-head">＋ ${esc(tr("walletTabVault", "離線票券保險箱"))}</div>
        <div class="planner-grid">
          <div class="planner-field">
            <label for="walletTitleInp">${sc("名稱")}</label>
            <input id="walletTitleInp" type="text" maxlength="80" value="${esc(walletState.presetTitle)}" placeholder="Visit Japan Web QR" class="wallet-inp" />
          </div>
          <div class="planner-field">
            <label for="walletCatSel">${sc("類型")}</label>
            <select id="walletCatSel">${catOpts}</select>
          </div>
        </div>
        <div class="planner-grid">
          <div class="planner-field">
            <label for="walletDaySel">${sc("綁定日期")}</label>
            <select id="walletDaySel">${dayOpts}</select>
          </div>
          <div class="planner-field">
            <label for="walletCodeInp">${sc("訂位代號 / PNR（選填）")}</label>
            <input id="walletCodeInp" type="text" maxlength="600" placeholder="ABC123 / QR payload" class="wallet-inp" />
          </div>
        </div>
        <div class="planner-field">
          <label for="walletNoteInp">${sc("備註（月台／取票口／提醒）")}</label>
          <input id="walletNoteInp" type="text" maxlength="400" placeholder="${sc("EX: 入場時間 14:00")}" class="wallet-inp" />
        </div>
        <div class="wallet-file-row">
          <label class="btn" style="cursor:pointer;margin:0;">
            ${sc("🖼️ QR / 截圖")}
            <input id="walletFileInp" type="file" accept="image/*" style="display:none;" onchange="window.JpgoWallet.handleFileSelect(this)" />
          </label>
          <span id="walletFileHint" class="wallet-file-hint">${esc(pendingFileName ? `✅ ${pendingFileName}` : "")}</span>
          <button class="btn btn-primary" type="button" style="margin-left:auto;font-weight:900;" onclick="window.JpgoWallet.handleFormSubmit()">${sc("💾 儲存")}</button>
        </div>
      </div>
      <div class="wallet-filter-pills">${filterPills.join("")}</div>
      <div class="wallet-list">${cardsHtml}</div>
    `;
  }

  function renderModal() {
    const modal = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!modal) return;
    const isVault = walletState.tab === "vault";
    const bodyHtml = isVault ? renderVaultTabHtml() : window.JpgoCoupons.renderTabHtml();
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>${esc(tr("walletModalTitle", "🎫 離線票券保險箱 & 官方優惠券"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button class="btn ${isVault ? "btn-primary" : ""}" type="button" onclick="window.JpgoWallet.setTab('vault')">${esc(tr("walletTabVault", "🎫 離線票券保險箱"))}${getCount() ? ` (${getCount()})` : ""}</button>
          <button class="btn ${!isVault ? "btn-primary" : ""}" type="button" onclick="window.JpgoWallet.setTab('coupons')">${esc(tr("walletTabCoupons", "🏷️ 官方優惠券＆免稅"))}</button>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderModalIfOpen() {
    const back = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModal") : null;
    if (back && back.classList?.contains?.("open") && back.dataset?.kind === "wallet") {
      renderModal();
    }
  }

  function openWalletModal(initialTab = "vault", filterDayIdx = -2) {
    const app = getApp();
    walletState.tab = initialTab === "coupons" ? "coupons" : "vault";
    if (filterDayIdx !== -2 && Number.isInteger(Number(filterDayIdx))) {
      walletState.dayFilter = Number(filterDayIdx);
      walletState.presetDay = Number(filterDayIdx) >= 0 ? Number(filterDayIdx) : -1;
    } else if (filterDayIdx === -2) {
      walletState.dayFilter = -2;
    }
    const modal = app.openFeatureModal?.("wallet");
    if (!modal) return;
    renderModal();
    loadTickets().then(() => {
      renderModalIfOpen();
      refreshTodayBannerSafe();
    }).catch(() => {});
  }

  function setTab(tab) {
    walletState.tab = tab === "coupons" ? "coupons" : "vault";
    renderModal();
  }

  function setDayFilter(d) {
    walletState.dayFilter = Number.isInteger(Number(d)) ? Number(d) : -2;
    renderModal();
  }

  function copyCode(id) {
    const rec = ticketsCache.find(t => t.id === safeId(id));
    if (rec?.codeText) copyText(rec.codeText, `📋 ${rec.codeText.slice(0, 28)}`);
  }

  async function requestWakeLock() {
    try {
      if (typeof navigator !== "undefined" && navigator.wakeLock?.request) {
        activeWakeLock = await navigator.wakeLock.request("screen");
      }
    } catch {
      activeWakeLock = null;
    }
  }

  function releaseWakeLock() {
    try {
      if (activeWakeLock?.release) activeWakeLock.release().catch(() => {});
    } catch {}
    activeWakeLock = null;
  }

  function openPassViewer(ticketId) {
    const cleanId = safeId(ticketId);
    const rec = ticketsCache.find(t => t.id === cleanId);
    const overlay = typeof document !== "undefined" ? document.getElementById("jpgoPassFullscreen") : null;
    if (!rec || !overlay) return;
    walletState.viewerId = cleanId;
    const qrSvg = (!rec.imageDataUrl && rec.codeText) ? buildQrSvgIfAvailable(rec.codeText, 196) : "";
    const showNav = ticketsCache.length > 1;
    overlay.innerHTML = `
      <div class="wallet-pass-card">
        <div class="wallet-pass-top">
          <div class="wallet-pass-badges">
            <span>${esc(catLabel(rec.category))}</span>
            <span>${esc(dayBadgeLabel(rec.dayIdx))}</span>
          </div>
          <button class="wallet-pass-close" type="button" onclick="window.JpgoWallet.closePassViewer()" aria-label="Close">✕</button>
        </div>
        <div class="wallet-pass-title">${esc(rec.title)}</div>
        <div class="wallet-pass-tip">${esc(tr("walletBrightnessTip", "☀️ 建議將螢幕調至最亮，方便閘門／店員掃描"))}</div>
        ${rec.imageDataUrl ? `<div class="wallet-pass-img-wrap"><img src="${esc(rec.imageDataUrl)}" alt="${esc(rec.title)}" /></div>` : ""}
        ${qrSvg ? `<div class="wallet-pass-qr-wrap">${qrSvg}</div>` : ""}
        ${rec.codeText ? `<div class="wallet-pass-code-box"><code>${esc(rec.codeText)}</code><button class="btn" type="button" onclick="window.JpgoWallet.copyCode('${cleanId}')">📋</button></div>` : ""}
        ${rec.note ? `<div class="wallet-pass-note">${esc(rec.note)}</div>` : ""}
        ${showNav ? `
          <div class="wallet-pass-nav">
            <button class="btn" type="button" onclick="window.JpgoWallet.stepPassViewer(-1)">←</button>
            <span>${ticketsCache.findIndex(t => t.id === cleanId) + 1} / ${ticketsCache.length}</span>
            <button class="btn" type="button" onclick="window.JpgoWallet.stepPassViewer(1)">→</button>
          </div>
        ` : ""}
      </div>
    `;
    overlay.style.display = "flex";
    requestWakeLock();
  }

  function stepPassViewer(delta) {
    if (ticketsCache.length <= 1) return;
    const cur = ticketsCache.findIndex(t => t.id === walletState.viewerId);
    const next = (cur + Number(delta || 1) + ticketsCache.length) % ticketsCache.length;
    openPassViewer(ticketsCache[next].id);
  }

  function closePassViewer() {
    walletState.viewerId = "";
    const overlay = typeof document !== "undefined" ? document.getElementById("jpgoPassFullscreen") : null;
    if (overlay) {
      overlay.style.display = "none";
      overlay.innerHTML = "";
    }
    releaseWakeLock();
  }

  // Hydrate metadata synchronously and IndexedDB asynchronously on boot (zero network calls)
  loadMetaFromStorage();
  if (hasIndexedDb()) {
    loadTickets().then(() => refreshTodayBannerSafe()).catch(() => {});
  } else {
    ticketsCache = loadFallbackTextTickets().map(normalizeTicket);
    walletInitialized = true;
    syncMeta();
  }

  window.JpgoWallet = {
    openModal: openWalletModal,
    setTab,
    setDayFilter,
    loadTickets,
    listTickets,
    getCount,
    getTicketsForDay,
    getCountForDay,
    saveTicket,
    deleteTicket,
    clearAll,
    openPassViewer,
    closePassViewer,
    stepPassViewer,
    copyCode,
    applyPreset,
    handleFormSubmit,
    handleFileSelect,
    renderModal,
  };

  // ============================================================
  // 🏷️ 2. Official Japan Retail Coupon & Tax-Free Cheat Sheet
  // ============================================================
  const COUPON_CATS = [
    { id: "all", zh: "全部", en: "All", ja: "すべて", ko: "전체", "zh-CN": "全部" },
    { id: "drug", zh: "藥妝・雜貨", en: "Drugstore", ja: "ドラッグ・雑貨", ko: "드럭스토어", "zh-CN": "药妆・杂货" },
    { id: "elec", zh: "電器連鎖", en: "Electronics", ja: "家電量販", ko: "가전", "zh-CN": "电器连锁" },
    { id: "dept", zh: "百貨公司", en: "Dept. Store", ja: "百貨店", ko: "백화점", "zh-CN": "百货公司" },
    { id: "airport", zh: "機場免稅", en: "Airport", ja: "空港免税", ko: "공항 면세", "zh-CN": "机场免税" },
  ];

  const COUPON_STORES = [
    {
      id: "donki", cat: "drug",
      name: "唐吉訶德 Don Quijote", nameEn: "Don Quijote", nameJa: "ドン・キホーテ", nameKo: "돈키호테", nameCn: "唐吉诃德 Don Quijote",
      tier: "免稅 10% + 滿 ¥10,000 折 5% / 滿 ¥30,000 折 7%",
      tierEn: "10% Tax-Free + 5% off (≥¥10k) / 7% off (≥¥30k)",
      tierJa: "免税10% + ¥10,000で5%引 / ¥30,000で7%引",
      tierKo: "면세 10% + ¥10,000 5% / ¥30,000 7% 할인",
      tierCn: "免税 10% + 满 ¥10,000 折 5% / 满 ¥30,000 折 7%",
      note: "須於結帳時開啟官方動態電子券由店員操作，不可使用靜態截圖。",
      noteEn: "Must open the live official web coupon at checkout (no screenshots).",
      noteJa: "会計時に公式電子クーポンを店員に提示（スクショ不可）。",
      noteKo: "결제 시 공식 라이브 웹 쿠폰을 직원에게 제시(캡처 불가).",
      noteCn: "须于结账时打开官方动态电子券由店员操作，不可截图。",
      url: "https://www.donki.com/en/",
      searchQ: "Don Quijote official tourist coupon tax free",
    },
    {
      id: "bic", cat: "elec",
      name: "BicCamera", nameEn: "BicCamera", nameJa: "ビックカメラ", nameKo: "빅카메라", nameCn: "BicCamera",
      tier: "免稅 10% + 家電最高 7% / 藥妝食品 5% / 酒類 3%",
      tierEn: "10% Tax-Free + up to 7% electronics / 5% drugstore / 3% liquor",
      tierJa: "免税10% + 家電最大7% / 薬・食品5% / 酒類3%",
      tierKo: "면세 10% + 가전 최대 7% / 약·식품 5% / 주류 3%",
      tierCn: "免税 10% + 家电最高 7% / 药妆食品 5% / 酒类 3%",
      note: "Apple、任天堂等指定商品不適用額外折扣，仍可核對免稅資格。",
      noteEn: "Apple, Nintendo & select items excluded from extra % off.",
      noteJa: "Apple・ゲーム機本体など一部対象外商品あり。",
      noteKo: "Apple·게임기 등 일부 품목 추가 할인 제외.",
      noteCn: "Apple、任天堂等指定商品不适用额外折扣。",
      url: "https://www.biccamera.com/bc/c/info/taxfree/index.jsp",
      searchQ: "BicCamera official tax free coupon",
    },
    {
      id: "yodobashi", cat: "elec",
      name: "Yodobashi Camera", nameEn: "Yodobashi Camera", nameJa: "ヨドバシカメラ", nameKo: "요도바시 카메라", nameCn: "Yodobashi Camera",
      tier: "免稅 10% + Visa／指定卡常駐 5%（依門市公告）",
      tierEn: "10% Tax-Free + up to 5% with eligible cards (store terms apply)",
      tierJa: "免税10% + 対象カード優待最大5%（店舗条件あり）",
      tierKo: "면세 10% + Visa 등 제휴 카드 5% 우대(매장별 확인)",
      tierCn: "免税 10% + Visa／指定卡常驻 5%（依门店公告）",
      note: "建議結帳前確認當期國際信用卡優惠公告與排除品項。",
      noteEn: "Check current card-brand promo terms at each store counter.",
      noteJa: "会計前に店頭のカード優待案内をご確認ください。",
      noteKo: "결제 전 매장의 최신 카드 할인 조건을 확인하세요.",
      noteCn: "建议结账前确认当期国际信用卡优惠公告。",
      url: "https://www.yodobashi.com/",
      searchQ: "Yodobashi Camera tax free Visa discount official",
    },
    {
      id: "matsukiyo", cat: "drug",
      name: "松本清 Matsumoto Kiyoshi", nameEn: "Matsumoto Kiyoshi", nameJa: "マツモトキヨシ", nameKo: "마츠모토 키요시", nameCn: "松本清 Matsumoto Kiyoshi",
      tier: "免稅 10% + 滿 ¥10,000 折 3% / ¥30,000 折 5% / ¥50,000 折 7%",
      tierEn: "10% Tax-Free + 3% (≥¥10k) / 5% (≥¥30k) / 7% (≥¥50k)",
      tierJa: "免税10% + ¥1万3% / ¥3万5% / ¥5万7%引",
      tierKo: "면세 10% + ¥1만 3% / ¥3만 5% / ¥5만 7% 할인",
      tierCn: "免税 10% + 满 ¥10,000 折 3% / ¥30,000 折 5% / ¥50,000 折 7%",
      note: "與 Cocokara Fine 同集團，但部分門市優惠條碼不可混用。",
      noteEn: "Confirm store-specific barcode compatibility with Cocokara Fine.",
      noteJa: "ココカラファイン店舗は対象クーポンの確認を。",
      noteKo: "코코카라파인 매장은 적용 쿠폰 별도 확인 필요.",
      noteCn: "与 Cocokara Fine 同集团，部分门店条码不可混用。",
      url: "https://www.matsukiyococokara-online.com/",
      searchQ: "Matsumoto Kiyoshi official tourist tax free coupon",
    },
    {
      id: "satudora", cat: "drug",
      name: "札幌藥妝 SATUDORA", nameEn: "SATUDORA", nameJa: "サツドラ", nameKo: "삿포로 드럭스토어", nameCn: "札幌药妆 SATUDORA",
      tier: "免稅 10% + 官方觀光券最高 5%（北海道密集）",
      tierEn: "10% Tax-Free + up to 5% tourist coupon (Hokkaido focus)",
      tierJa: "免税10% + 公式観光クーポン最大5%（北海道中心）",
      tierKo: "면세 10% + 공식 관광 쿠폰 최대 5% (홋카이도 중심)",
      tierCn: "免税 10% + 官方观光券最高 5%（北海道密集）",
      note: "北海道旅遊首選藥妝，部分大型門市兼售北海道伴手禮。",
      noteEn: "Widely located across Hokkaido; larger shops also carry souvenirs.",
      noteJa: "北海道内に多数展開。大型店は土産品も充実。",
      noteKo: "홋카이도 전역에 밀집, 대형점은 기념품도 판매.",
      noteCn: "北海道旅游首选药妆，部分大型门店兼售伴手礼。",
      url: "https://satudora.jp/",
      searchQ: "SATUDORA official tourist tax free coupon",
    },
    {
      id: "sundrug", cat: "drug",
      name: "Sundrug 尚都樂客", nameEn: "Sundrug", nameJa: "サンドラッグ", nameKo: "선드러그", nameCn: "Sundrug 尚都乐客",
      tier: "免稅 10% + 滿額階梯 3%–7% 官方觀光券",
      tierEn: "10% Tax-Free + tiered 3%–7% tourist coupon",
      tierJa: "免税10% + 金額別3%〜7%公式クーポン",
      tierKo: "면세 10% + 금액별 3%~7% 공식 쿠폰",
      tierCn: "免税 10% + 满额阶梯 3%–7% 官方观光券",
      note: "市區分店密集，常見未稅門檻較親民之品項。",
      noteEn: "Frequent urban branches; confirm eligible spend tier before paying.",
      noteJa: "都心部に店舗多数。会計前に適用金額を確認。",
      noteKo: "도심 매장 다수, 결제 전 할인 구간 확인.",
      noteCn: "市区分店密集，结账前可核对满额门坎。",
      url: "https://sundrug-online.com/",
      searchQ: "Sundrug official tourist tax free coupon",
    },
    {
      id: "daimaru", cat: "dept",
      name: "大丸・松坂屋百貨", nameEn: "Daimaru Matsuzakaya", nameJa: "大丸・松坂屋", nameKo: "다이마루·마쓰자카야", nameCn: "大丸・松坂屋百货",
      tier: "免稅（手續費另計）+ 護照領 5% Guest Card",
      tierEn: "Tax-Free (handling fee applies) + 5% passport Guest Card",
      tierJa: "免税（手数料別）+ パスポートで5%優待カード",
      tierKo: "면세(수수료 별도) + 여권 제시 5% 게스트카드",
      tierCn: "免税（手续费另计）+ 护照领 5% Guest Card",
      note: "先至服務台／免稅櫃檯憑護照領取，部分精品專櫃不適用。",
      noteEn: "Claim at the tax-free counter; luxury brands excluded.",
      noteJa: "免税カウンターで要受取。一部ラグジュアリー除く。",
      noteKo: "면세 카운터 수령, 일부 명품 브랜드 제외.",
      noteCn: "先至服务台凭护照领取，部分精品专柜不适用。",
      url: "https://www.daimaru-matsuzakaya.jp/",
      searchQ: "Daimaru Matsuzakaya tourist 5% guest card tax free",
    },
    {
      id: "takashimaya", cat: "dept",
      name: "高島屋百貨", nameEn: "Takashimaya", nameJa: "髙島屋", nameKo: "다카시마야", nameCn: "高岛屋百货",
      tier: "免稅 + 護照領 5% Shopper's Card",
      tierEn: "Tax-Free + 5% Shopper's Card with passport",
      tierJa: "免税 + パスポート提示で5%優待カード",
      tierKo: "면세 + 여권 제시 5% 쇼퍼스 카드",
      tierCn: "免税 + 护照领 5% Shopper's Card",
      note: "單筆滿 ¥3,000（未稅）起適用，食品・精品專櫃依規定排除。",
      noteEn: "Applies from ¥3,000 pre-tax; excludes select luxury/food counters.",
      noteJa: "税抜¥3,000以上で利用可。一部対象外売場あり。",
      noteKo: "세전 ¥3,000 이상 적용(일부 매장 제외).",
      noteCn: "单笔满 ¥3,000（未税）起适用，精品专柜排除。",
      url: "https://www.takashimaya.co.jp/store/foreign/",
      searchQ: "Takashimaya official shoppers card 5% tourist",
    },
    {
      id: "mitsukoshi", cat: "dept",
      name: "三越・伊勢丹百貨", nameEn: "Mitsukoshi Isetan", nameJa: "三越・伊勢丹", nameKo: "미쓰코시·이세탄", nameCn: "三越・伊势丹百货",
      tier: "免稅 + 護照領 5% Guest Card",
      tierEn: "Tax-Free + 5% Guest Card with passport",
      tierJa: "免税 + パスポートで5%ゲストカード",
      tierKo: "면세 + 여권 제시 5% 게스트카드",
      tierCn: "免税 + 护照领 5% Guest Card",
      note: "新宿伊勢丹、銀座三越皆可領取，免稅手續費依百貨公告為準。",
      noteEn: "Available at Shinjuku Isetan & Ginza Mitsukoshi; fee terms apply.",
      noteJa: "新宿伊勢丹・銀座三越等で発行。手数料条件あり。",
      noteKo: "신주쿠 이세탄·긴자 미쓰코시 등 발급 가능.",
      noteCn: "新宿伊势丹、银座三越皆可领取。",
      url: "https://www.mistore.jp/",
      searchQ: "Mitsukoshi Isetan official guest card 5% tax free",
    },
    {
      id: "airport", cat: "airport",
      name: "成田／羽田／關西機場免稅店", nameEn: "NRT / HND / KIX Duty-Free", nameJa: "成田・羽田・関空免税店", nameKo: "나리타·하네다·간사이 면세점", nameCn: "成田／羽田／关西机场免税店",
      tier: "出發前官網線上預購享額外 5% 折扣免排隊",
      tierEn: "Pre-order online before departure for extra 5% off & skip lines",
      tierJa: "出発前の公式事前予約で5%割引＆並ばず受取",
      tierKo: "출국 전 공식 사전예약 시 5% 추가 할인·빠른 수령",
      tierCn: "出发前官网线上预购享额外 5% 折扣免排队",
      note: "東京香蕉、白色戀人、專櫃保養與免稅酒皆可預約，登機前領貨。",
      noteEn: "Reserve souvenirs, cosmetics & spirits online and pick up airside.",
      noteJa: "人気土産・コスメ・酒類を出国前に確保して受取。",
      noteKo: "기념품·화장품·주류 사전 예약 후 출국장 수령.",
      noteCn: "东京香蕉、白色恋人、保养品与免税酒皆可预约。",
      url: "https://www.narita-airport.jp/en/shop/",
      searchQ: "Japan airport duty free pre order 5% discount official",
    },
  ];

  let couponCat = "all";

  function setCouponCategory(cat) {
    couponCat = COUPON_CATS.some(c => c.id === cat) ? cat : "all";
    renderModal();
  }

  function renderTabHtml() {
    const lang = getLang();
    const filtered = couponCat === "all" ? COUPON_STORES : COUPON_STORES.filter(s => s.cat === couponCat);
    const rulesTitle = lang === "en" ? "Tax-Free Quick Rules" : (lang === "ja" ? "免税ルール早見" : (lang === "ko" ? "면세 핵심 체크" : sc("日本免稅核心規定")));
    const rulesBody = lang === "en"
      ? "¥5,500 tax-included threshold (same store/day) · Original passport required · Keep sealed consumable bags closed until departure · Liquids >100ml go in checked luggage."
      : (lang === "ja"
        ? "同一店舗・同日で税込¥5,500以上 · パスポート原本必須 · 消耗品の免税袋は出国まで開封不可 · 液体100ml超は預け荷物へ。"
        : (lang === "ko"
          ? "동일 매장·당일 세금 포함 ¥5,500 이상 · 여권 원본 필수 · 소모품 밀봉 봉투 출국 전 개봉 금지 · 액체류 100ml 초과 위탁 수하물."
          : sc("同一門市當日含稅滿 ¥5,500 · 必出示護照正本（不接受照片）· 消耗品密封袋出境前勿拆封 · 液體 >100ml 必放托運行李。")));
    const openBagLbl = lang === "en" ? "🛍️ Open Tax-Free Bag & Weight Calc →" : (lang === "ja" ? "🛍️ 免税合算・重量計算を開く →" : (lang === "ko" ? "🛍️ 면세 합산·무게 계산기 →" : sc("🛍️ 開啟免稅湊單／秤重計算機 →")));

    return `
      <div class="coupon-rules-box">
        <div style="font-weight:900;font-size:12px;">🧾 ${esc(rulesTitle)}</div>
        <div style="font-size:11.5px;color:var(--muted);line-height:1.45;">${esc(rulesBody)}</div>
        <button class="mini-btn" type="button" style="margin-top:6px;" onclick="window.JpgoTaxFx?.openModal?.('bag')">${esc(openBagLbl)}</button>
      </div>
      <div class="wallet-filter-pills">
        ${COUPON_CATS.map(c => `<button class="mini-btn ${couponCat === c.id ? "on-starred" : ""}" type="button" onclick="window.JpgoCoupons.setCategory('${c.id}')">${esc(c[lang] || c.zh)}</button>`).join("")}
      </div>
      <div class="coupon-list">
        ${filtered.map(s => {
          const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(s.searchQ)}`;
          return `
            <div class="coupon-card">
              <div class="coupon-card-head">
                <strong>${esc(pickLoc(s, "name"))}</strong>
                <span class="coupon-tier-pill">${esc(pickLoc(s, "tier"))}</span>
              </div>
              <div class="coupon-card-note">${esc(pickLoc(s, "note"))}</div>
              <div class="coupon-card-links">
                <a class="mini-btn" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">🌐 ${lang === "en" ? "Official Site" : (lang === "ja" ? "公式サイト" : (lang === "ko" ? "공식 사이트" : sc("官方網站")))} ↗</a>
                <a class="mini-btn" href="${esc(searchUrl)}" target="_blank" rel="noopener noreferrer">🔍 ${lang === "en" ? "Latest Coupon" : (lang === "ja" ? "最新クーポン" : (lang === "ko" ? "최신 쿠폰" : sc("官方最新券")))} ↗</a>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  window.JpgoCoupons = {
    COUPON_STORES,
    setCategory: setCouponCategory,
    renderTabHtml,
    openModal: () => openWalletModal("coupons"),
  };

  // ============================================================
  // 🚗 3. Japan Self-Drive Car-Nav Survival Kit (ZERO Fake MapCodes)
  // ============================================================
  const SNOW_TIRE_PREFS = new Set([
    "北海道", "青森縣", "岩手縣", "宮城縣", "秋田縣", "山形縣", "福島縣",
    "新潟縣", "富山縣", "石川縣", "福井縣", "長野縣", "岐阜縣",
    "山梨縣", "群馬縣", "栃木縣", "鳥取縣", "島根縣",
  ]);
  const SNOW_MONTHS = new Set([11, 12, 1, 2, 3, 4]);
  let driveModalDay = 0;

  function formatJpCarNavPhone(raw) {
    if (!raw) return "";
    const first = String(raw).split(/[;,/]/)[0].trim();
    if (!first) return "";
    let s = first.replace(/[()（）]/g, "").replace(/\s+/g, "-").replace(/[^0-9+\-]/g, "");
    s = s.replace(/-+/g, "-").replace(/^-|-$/g, "");
    // Handle OSM "+81-..." or malformed "-81-..." (including "-81- 0596-...")
    if (/^\+?81-?/.test(s)) {
      const rest = s.replace(/^\+?81-?/, "").replace(/^-/, "");
      s = rest.startsWith("0") ? rest : (rest ? `0${rest}` : "");
    }
    if (!s) return "";
    const digits = s.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 12) return "";
    if (!s.startsWith("0") && digits.length >= 9 && digits.length <= 10) {
      s = `0${s}`;
    }
    return s;
  }

  function buildMapionUrl(lat, lng) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return "";
    return `https://www.mapion.co.jp/m2/${Number(lat).toFixed(6)},${Number(lng).toFixed(6)},16`;
  }

  function buildParkingUrl(lat, lng) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return "";
    return `https://www.google.com/maps/search/${encodeURIComponent("駐車場")}/@${Number(lat).toFixed(6)},${Number(lng).toFixed(6)},16z`;
  }

  function buildPhoneSearchUrl(place) {
    const q = `${place?.ja || place?.title || ""} ${place?.pref || ""} 電話番号`.trim();
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }

  function checkWinterSnowAlert(stops, isoDate) {
    const m = /^\d{4}-(\d{2})-\d{2}$/.exec(String(isoDate || ""));
    const month = m ? Number(m[1]) : null;
    if (!month || !SNOW_MONTHS.has(month)) return { needed: false, month, prefs: [] };
    const hitPrefs = [...new Set((stops || []).map(p => p?.pref).filter(pr => SNOW_TIRE_PREFS.has(pr)))];
    return { needed: hitPrefs.length > 0, month, prefs: hitPrefs };
  }

  function copyPhone(phone) {
    const clean = formatJpCarNavPhone(phone) || String(phone || "").trim();
    if (!clean) return;
    copyText(clean, tr("driveKitCopyPhoneToast", `📞 已複製車機電話：${clean}`, { phone: clean }));
  }

  function copyCoord(lat, lng) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return;
    const txt = `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`;
    copyText(txt, tr("driveKitCopyCoordToast", `📍 已複製 GPS 座標：${txt}`, { coord: txt }));
  }

  function renderDayBannerHtml(dayIdx, stops, dayIso) {
    const app = getApp();
    const list = Array.isArray(stops) ? stops : [];
    const withPhone = list.filter(p => Boolean(formatJpCarNavPhone(p?.ph))).length;
    const snow = checkWinterSnowAlert(list, dayIso);
    const prefNames = snow.prefs.slice(0, 3).map(pr => app.displayPref?.(pr) || pr).join("・");
    const snowHtml = snow.needed
      ? `<div class="drive-snow-alert">${esc(tr("driveKitSnowAlert", `❄️ ${snow.month} 月 ${prefNames} 建議預約雪胎（スタッドレス）＋ 確認四驅車型`, { m: snow.month, prefs: prefNames }))}</div>`
      : "";
    return `
      <div class="drive-kit-day-banner">
        <div class="drive-kit-day-row">
          <span>${esc(tr("driveKitDaySummary", `🚗 車機電話 ${withPhone}/${list.length} 站`, { ok: withPhone, total: list.length }))}</span>
          <button class="mini-btn" type="button" onclick="window.JpgoDriveKit.openModal(${Number(dayIdx) || 0})">${esc(tr("driveKitOpenBtn", "📋 展開車機表"))}</button>
        </div>
        ${snowHtml}
      </div>
    `;
  }

  function renderStopDriveBarHtml(p) {
    if (!p || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) return "";
    const phone = formatJpCarNavPhone(p.ph);
    const coordShort = `${Number(p.lat).toFixed(4)},${Number(p.lng).toFixed(4)}`;
    const mapionUrl = buildMapionUrl(p.lat, p.lng);
    const parkUrl = buildParkingUrl(p.lat, p.lng);
    const phoneSearchUrl = buildPhoneSearchUrl(p);
    const phoneBtn = phone
      ? `<button class="drive-kit-pill is-phone" type="button" onclick="window.JpgoDriveKit.copyPhone('${esc(phone)}')">📞 ${esc(phone)}</button>`
      : `<a class="drive-kit-pill" href="${esc(phoneSearchUrl)}" target="_blank" rel="noopener noreferrer">📞 ${getLang() === "en" ? "Phone?" : (getLang() === "ja" ? "電話検索" : (getLang() === "ko" ? "전화 검색" : "查電話"))} ↗</a>`;
    return `
      <div class="plan-stop-drive-bar" onclick="event.stopPropagation()">
        ${phoneBtn}
        <button class="drive-kit-pill" type="button" onclick="window.JpgoDriveKit.copyCoord(${Number(p.lat).toFixed(6)}, ${Number(p.lng).toFixed(6)})">📍 ${esc(coordShort)}</button>
        <a class="drive-kit-pill is-mapcode" href="${esc(mapionUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("driveKitMapCodeBtn", "🔢 查MapCode ↗"))}</a>
        <a class="drive-kit-pill" href="${esc(parkUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("driveKitParkingBtn", "🅿️ 駐車場 ↗"))}</a>
      </div>
    `;
  }

  function renderDriveModal() {
    const app = getApp();
    const modal = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!modal) return;
    const plan = app.state?.plan;
    const lang = getLang();
    if (!plan?.days?.length) {
      modal.innerHTML = `
        <div class="jpgo-modal-head">
          <span>${esc(tr("driveKitModalTitle", "🚗 日本自駕車機求生組"))}</span>
          <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
        <div class="jpgo-modal-body" style="gap:10px;">
          <div class="wallet-empty">${esc(lang === "en" ? "Generate a trip plan first to view per-stop car-nav phone numbers, GPS & parking links." : sc("請先生成行程，系統就會自動整理每站日本車機電話、GPS 座標、官方 Mapion MapCode 與附近停車場！"))}</div>
        </div>
      `;
      return;
    }

    const safeDay = Math.max(0, Math.min(plan.days.length - 1, driveModalDay));
    driveModalDay = safeDay;
    const stops = (plan.days[safeDay] || []).map(id => app.placeById?.get(id)).filter(Boolean);
    const dayIso = app.addDaysToIsoDate?.(app.state?.planStartDate || "", safeDay)?.iso || "";
    const snow = checkWinterSnowAlert(stops, dayIso);
    const prefNames = snow.prefs.map(pr => app.displayPref?.(pr) || pr).join("・");

    const rowsHtml = stops.map((p, idx) => {
      const phone = formatJpCarNavPhone(p.ph);
      const mapionUrl = buildMapionUrl(p.lat, p.lng);
      const parkUrl = buildParkingUrl(p.lat, p.lng);
      const phoneCell = phone
        ? `<button class="drive-kit-pill is-phone" type="button" onclick="window.JpgoDriveKit.copyPhone('${esc(phone)}')">📞 ${esc(phone)}</button>`
        : `<a class="drive-kit-pill" href="${esc(buildPhoneSearchUrl(p))}" target="_blank" rel="noopener noreferrer">${sc("🔍 電話 ↗")}</a>`;
      return `
        <div class="drive-modal-row">
          <div class="drive-modal-row-title"><strong>${idx + 1}. ${esc(app.displayPlaceTitle?.(p) || p.title)}</strong><span>${esc(app.displayPref?.(p.pref) || p.pref)}</span></div>
          <div class="plan-stop-drive-bar">
            ${phoneCell}
            <button class="drive-kit-pill" type="button" onclick="window.JpgoDriveKit.copyCoord(${p.lat.toFixed(6)}, ${p.lng.toFixed(6)})">📍 ${p.lat.toFixed(4)},${p.lng.toFixed(4)}</button>
            <a class="drive-kit-pill is-mapcode" href="${esc(mapionUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("driveKitMapCodeBtn", "🔢 查MapCode ↗"))}</a>
            <a class="drive-kit-pill" href="${esc(parkUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("driveKitParkingBtn", "🅿️ 駐車場 ↗"))}</a>
          </div>
        </div>
      `;
    }).join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>${esc(tr("driveKitModalTitle", "🚗 日本自駕車機求生組"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="drive-tips-box">
          <div>${sc("⛽ ")}<strong>${sc("油種對色：")}</strong><span class="fuel-reg">レギュラー${sc("紅")}</span>${sc("（一般）／")}<span class="fuel-hi">ハイオク${sc("黃")}</span>${sc("（高級）／")}<span class="fuel-diesel">軽油${sc("綠")}</span>${sc("（柴油）")}</div>
          <div>${sc("🛣️ ")}<strong>${sc("必備：")}</strong>${sc("台灣駕照正本＋日文譯本＋護照正本・右駕靠左・高速公路建議租借 ")}<strong>${sc("ETC 卡")}</strong></div>
          <div>${sc("🔢 ")}<strong>${sc("正品 MapCode：")}</strong>${sc("DENSO 碼表屬專有資料（本站絕不亂編假碼），點「")}<strong>${sc("查MapCode ↗")}</strong>${sc("」開啟 Mapion → 右上「便利ツール」→「地図URL」即可取得真正車機碼；或參考 ")}<a href="https://japanmapcode.com/en/" target="_blank" rel="noopener noreferrer">japanmapcode.com ↗</a></div>
        </div>
        ${snow.needed ? `<div class="drive-snow-alert">${esc(tr("driveKitSnowAlert", `❄️ ${snow.month} 月 ${prefNames} 建議預約雪胎（スタッドレス）＋ 確認四驅車型`, { m: snow.month, prefs: prefNames }))}</div>` : ""}
        <div class="wallet-filter-pills">
          ${plan.days.map((d, i) => `<button class="mini-btn ${i === safeDay ? "on-starred" : ""}" type="button" onclick="window.JpgoDriveKit.setModalDay(${i})">Day ${i + 1} (${d.length})</button>`).join("")}
        </div>
        <div class="drive-modal-list">${rowsHtml}</div>
        <button class="btn btn-primary" type="button" style="min-height:42px;font-weight:800;" onclick="window.jpgoRunLazy(['poster_qr.js','packing_print_budget.js'], () => window.JpgoPrintOffline?.openModal?.())">${sc("🖨️ 列印／匯出 A4 自駕車機手冊")}</button>
      </div>
    `;
  }

  function setModalDay(d) {
    driveModalDay = Math.max(0, Number(d) || 0);
    renderDriveModal();
  }

  function openDriveModal(dayIdx = 0) {
    const app = getApp();
    driveModalDay = Math.max(0, Number(dayIdx) || 0);
    if (!app.openFeatureModal?.("drive-kit")) return;
    renderDriveModal();
    // Ensure regional detail shards (containing OSM p.ph) are hydrated for every stop in plan
    const plan = app.state?.plan;
    if (plan?.days && typeof app.ensureRegionDetails === "function") {
      const regs = new Set();
      plan.days.flat().forEach(id => {
        const p = app.placeById?.get(id);
        if (p?.region) regs.add(p.region);
      });
      if (regs.size > 0) {
        Promise.all([...regs].map(r => app.ensureRegionDetails(r))).then(() => {
          const back = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModal") : null;
          if (back?.classList?.contains?.("open") && back.dataset?.kind === "drive-kit") {
            renderDriveModal();
          }
        }).catch(() => {});
      }
    }
  }

  function buildPrintSectionHtml(plan) {
    const app = getApp();
    const activeMode = (plan && plan.travelMode) || app.state?.planTravelMode;
    if (activeMode !== "drive" || !plan?.days?.length) return "";
    const allStops = plan.days.flat().map(id => app.placeById?.get(id)).filter(Boolean);
    const startDate = app.state?.planStartDate || "";
    const snow = checkWinterSnowAlert(allStops, startDate);
    const rows = [];
    plan.days.forEach((dayIds, dIdx) => {
      dayIds.forEach((id, sIdx) => {
        const p = app.placeById?.get(id);
        if (!p) return;
        const phone = formatJpCarNavPhone(p.ph) || "—";
        const mapionUrl = buildMapionUrl(p.lat, p.lng);
        const parkUrl = buildParkingUrl(p.lat, p.lng);
        rows.push(`
          <tr>
            <td style="width:48px;text-align:center;font-weight:700;">D${dIdx + 1}-${sIdx + 1}</td>
            <td><strong>${esc(p.title)}</strong>${p.ja && p.ja !== p.title ? `<br/><span style="color:var(--muted);font-size:11px;">${esc(p.ja)}</span>` : ""}</td>
            <td style="width:128px;font-family:monospace;font-size:11.5px;">${esc(phone)}</td>
            <td style="width:136px;font-family:monospace;font-size:11px;">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</td>
            <td style="width:105px;font-size:11px;"><a href="${esc(mapionUrl)}" target="_blank" rel="noopener noreferrer">Mapion↗</a> · <a href="${esc(parkUrl)}" target="_blank" rel="noopener noreferrer">駐車場↗</a></td>
          </tr>
        `);
      });
    });
    return `
      <section class="book-day">
        <h2>🚗 日本自駕車機速查表（電話／GPS／MapCode／駐車場）</h2>
        ${snow.needed ? `<p style="font-size:12px;color:#0369a1;font-weight:700;">❄️ 冬季警示：${snow.month} 月行經 ${esc(snow.prefs.join("・"))} 建議預約雪胎（スタッドレス）與確認四驅車型。</p>` : ""}
        <p style="font-size:11.5px;color:#475569;margin:4px 0 8px;">⛽ レギュラー紅（一般）／ハイオク黃（高級）／軽油綠（柴油）｜右駕靠左・台灣駕照正本＋譯本＋護照・Mapion 點右上「便利ツール → 地図URL」查真正 DENSO MapCode。</p>
        <table>
          <thead><tr><th>站序</th><th>景點／餐廳</th><th>車機電話 (OSM)</th><th>GPS 座標</th><th>官方連結</th></tr></thead>
          <tbody>${rows.join("")}</tbody>
        </table>
      </section>
    `;
  }

  window.JpgoDriveKit = {
    SNOW_TIRE_PREFS,
    formatJpCarNavPhone,
    buildMapionUrl,
    buildParkingUrl,
    buildPhoneSearchUrl,
    checkWinterSnowAlert,
    renderDayBannerHtml,
    renderStopDriveBarHtml,
    buildPrintSectionHtml,
    copyPhone,
    copyCoord,
    setModalDay,
    openModal: openDriveModal,
  };
})();
