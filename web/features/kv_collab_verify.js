// JPGO v66 Feature Module: Shared Turnstile Helper, 5-Char Short Links (/s/xxxxx),
// Zero-Login Companion Voting/Co-Editing Room, and Field-Walked Gold Shield Badge
(() => {
  "use strict";

  const SHORT_CACHE_KEY = "jpgo_short_cache_v1";
  const ACTIVE_ROOM_KEY = "jpgo_active_room_v1";
  const ROOM_VOTED_KEY = "jpgo_room_voted_v1";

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
    const safeVars = (vars && typeof vars === "object") ? vars : undefined;
    const val = getApp().t?.(key, safeVars);
    let out = (val && val !== key) ? val : String(fallback ?? key);
    if (safeVars && out === String(fallback ?? key)) {
      for (const [k, v] of Object.entries(safeVars)) {
        out = out.replaceAll(`{${k}}`, String(v ?? ""));
      }
    }
    return out;
  }

  function isHttpProto() {
    const proto = typeof location !== "undefined" ? String(location.protocol || "") : "";
    return proto === "http:" || proto === "https:";
  }

  function copyText(txt, toastMsg) {
    let copiedAsync = false;
    try {
      if (navigator.clipboard?.writeText) {
        copiedAsync = true;
        navigator.clipboard.writeText(txt).catch(() => {});
      }
    } catch {}
    if (!copiedAsync && typeof document !== "undefined" && document.createElement) {
      try {
        const ta = document.createElement("textarea");
        ta.value = String(txt ?? "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild?.(ta);
        ta.select?.();
        document.execCommand?.("copy");
        document.body.removeChild?.(ta);
      } catch {}
    }
    getApp().showToast?.(toastMsg || "已複製到剪貼簿");
  }

  // ============================================================
  // 1. Shared Explicit-Render Turnstile Helper
  // ============================================================
  let tsLoadPromise = null;
  let activeTsWidgetId = null;

  function getSiteKey() {
    return String(getApp().SITE_CONFIG?.turnstileSiteKey || "").trim();
  }

  function cleanupTurnstile() {
    if (activeTsWidgetId !== null) {
      const id = activeTsWidgetId;
      activeTsWidgetId = null;
      try { window.turnstile?.remove?.(id); } catch {}
    }
  }

  function ensureTsScript() {
    if (typeof window === "undefined" || typeof document === "undefined") return Promise.resolve(false);
    if (!isHttpProto()) return Promise.resolve(false);
    if (window.turnstile && typeof window.turnstile.render === "function") return Promise.resolve(true);
    if (tsLoadPromise) return tsLoadPromise;
    tsLoadPromise = new Promise(resolve => {
      let settled = false;
      const done = ok => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (!ok) tsLoadPromise = null;
        resolve(Boolean(ok && window.turnstile && typeof window.turnstile.render === "function"));
      };
      const timer = setTimeout(() => done(false), 12000);
      const existing = document.querySelector?.('script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]');
      if (existing) {
        existing.addEventListener("load", () => done(true), { once: true });
        existing.addEventListener("error", () => done(false), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      s.defer = true;
      s.onload = () => done(true);
      s.onerror = () => done(false);
      document.head.appendChild(s);
    });
    return tsLoadPromise;
  }

  function mountTurnstile(containerEl, statusEl, action) {
    cleanupTurnstile();
    try { window.JpgoSpotSubmit?.cleanupTurnstile?.(); } catch {}
    const sitekey = getSiteKey();
    if (!sitekey || !containerEl) {
      return {
        isEnabled: () => false,
        getToken: () => "",
        reset: () => {},
        destroy: () => {},
      };
    }
    let token = "";
    let widgetId = null;
    let destroyed = false;

    const setStatus = (msg, isErr) => {
      if (!statusEl) return;
      statusEl.textContent = msg || "";
      statusEl.classList?.toggle?.("is-err", Boolean(isErr && msg));
    };

    setStatus(tr("turnstileLoading", "⏳ 載入人機驗證中..."), false);

    ensureTsScript().then(ready => {
      if (destroyed || containerEl.isConnected === false) return;
      if (!ready || !window.turnstile || typeof window.turnstile.render !== "function") {
        setStatus(tr("turnstileFailed", "⚠️ 人機驗證載入失敗，請檢查網路或暫時關閉阻擋器後重試"), true);
        return;
      }
      try {
        const theme = document.documentElement?.getAttribute?.("data-theme") === "dark" ? "dark" : "light";
        const curLang = getApp().getCurrentLang?.() || "zh";
        const tsLang = { zh: "zh-tw", "zh-CN": "zh-cn", en: "en", ja: "ja", ko: "ko" }[curLang] || "auto";
        widgetId = window.turnstile.render(containerEl, {
          sitekey,
          action,
          theme,
          language: tsLang,
          size: "flexible",
          callback(tok) {
            token = String(tok || "");
            setStatus("", false);
          },
          "expired-callback"() {
            token = "";
            setStatus(tr("turnstileExpired", "⏳ 人機驗證已逾時，請重新驗證"), true);
          },
          "timeout-callback"() {
            token = "";
            setStatus(tr("turnstileExpired", "⏳ 人機驗證已逾時，請重新驗證"), true);
          },
          "error-callback"() {
            token = "";
            setStatus(tr("turnstileFailed", "⚠️ 人機驗證載入失敗，請檢查網路或暫時關閉阻擋器後重試"), true);
          },
        });
        activeTsWidgetId = widgetId;
        setStatus("", false);
      } catch {
        setStatus(tr("turnstileFailed", "⚠️ 人機驗證載入失敗，請檢查網路或暫時關閉阻擋器後重試"), true);
      }
    });

    return {
      isEnabled: () => Boolean(sitekey),
      getToken: () => {
        if (token) return token;
        if (widgetId !== null && window.turnstile?.getResponse) {
          try { return String(window.turnstile.getResponse(widgetId) || ""); } catch {}
        }
        return "";
      },
      reset: () => {
        token = "";
        if (widgetId !== null && window.turnstile?.reset) {
          try { window.turnstile.reset(widgetId); } catch {}
        }
      },
      destroy: () => {
        destroyed = true;
        token = "";
        if (widgetId !== null) {
          const id = widgetId;
          widgetId = null;
          if (activeTsWidgetId === id) activeTsWidgetId = null;
          try { window.turnstile?.remove?.(id); } catch {}
        }
      },
    };
  }

  // ============================================================
  // 2. 5-Char Ultra-Short Share Links (/s/xxxxx)
  // ============================================================
  function readShortCache() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(SHORT_CACHE_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function writeShortCache(cache) {
    try {
      sessionStorage.setItem(SHORT_CACHE_KEY, JSON.stringify(cache));
    } catch {}
  }

  function renderShortLinkResult(box, shortUrl, fullUrl) {
    if (!box) return;
    box.innerHTML = `
      <div class="short-url-box">
        <div class="short-url-val">${esc(shortUrl)}</div>
        <div style="font-size:11px;color:var(--muted);">${esc(shortUrl.length)} 字元（原長連結 ${esc(fullUrl.length)} 字元）</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;">
          <button class="btn btn-primary" type="button" id="btnCopyShortUrl">${esc(tr("shortLinkCopyBtn", "📋 複製短網址"))}</button>
          <a class="btn" href="https://line.me/R/share?text=${encodeURIComponent(`🇯🇵 JPGO 行程\n${shortUrl}`)}" target="_blank" rel="noopener noreferrer">💬 LINE</a>
        </div>
      </div>
    `;
    const copyBtn = document.getElementById("btnCopyShortUrl");
    if (copyBtn) copyBtn.onclick = () => copyText(shortUrl, tr("shortLinkCopiedToast", "⚡ 已複製 5 碼短網址！"));
  }

  async function openShortLinkModal() {
    cleanupTurnstile();
    const app = getApp();
    const modal = app.openFeatureModal?.("short_link");
    if (!modal) return;
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days) || !plan.days.length) {
      modal.innerHTML = `
        <div class="jpgo-modal-head">
          <span>⚡ ${esc(tr("shortLinkModalTitle", "5 碼超短分享網址 (/s/xxxxx)"))}</span>
          <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
        </div>
        <div class="jpgo-modal-body" style="font-size:12.5px;color:var(--muted);">請先生成或載入一趟行程，再產生超短分享連結。</div>
      `;
      return;
    }

    let fullUrl = "";
    try {
      fullUrl = typeof app.buildPlanShareUrlAsync === "function"
        ? await app.buildPlanShareUrlAsync()
        : (app.buildPlanShareUrl?.() || "");
    } catch {
      fullUrl = app.buildPlanShareUrl?.() || "";
    }
    let queryStr = "";
    try {
      queryStr = fullUrl ? new URL(fullUrl).search.slice(1) : "";
    } catch {
      queryStr = "";
    }
    const cache = readShortCache();
    const cachedUrl = queryStr && cache[queryStr] ? cache[queryStr] : "";

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>⚡ ${esc(tr("shortLinkModalTitle", "5 碼超短分享網址 (/s/xxxxx)"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="display:flex;flex-direction:column;gap:9px;font-size:12.5px;">
        <div style="color:var(--muted);line-height:1.45;">${esc(tr("shortLinkDesc", "將整趟行程（含每站筆記）濃縮成 5 碼超短網址，貼到 LINE／IG 限動不炸版，有效期限 180 天。"))}</div>
        <div class="hud-card" style="gap:5px;font-size:11.5px;">
          <div><strong>${esc(tr("shortLinkOfflineHint", "免網路備援：離線 ?p2= 長連結立即可用"))}</strong>（${esc(fullUrl.length)} 字元）</div>
          <div style="word-break:break-all;color:var(--muted);max-height:54px;overflow-y:auto;">${esc(fullUrl)}</div>
          <button class="mini-btn" type="button" id="btnCopyFullP2" style="width:fit-content;">📋 複製 ?p2= 連結</button>
        </div>
        <div id="shortLinkResult"></div>
        <input id="shortLinkHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
        <div id="shortLinkTurnstileWrap" class="jpgo-turnstile-wrap">
          <div id="shortLinkTurnstile"></div>
          <div id="shortLinkTurnstileStatus" class="jpgo-turnstile-status"></div>
        </div>
        <button class="btn btn-primary" type="button" id="btnGenShortLink" style="min-height:40px;font-weight:800;">${esc(tr("shortLinkGenBtn", "⚡ 產生 5 碼短網址"))}</button>
      </div>
    `;

    const copyFullBtn = document.getElementById("btnCopyFullP2");
    if (copyFullBtn) copyFullBtn.onclick = () => copyText(fullUrl, "已複製 ?p2= 分享連結");

    const resBox = document.getElementById("shortLinkResult");
    if (cachedUrl) renderShortLinkResult(resBox, cachedUrl, fullUrl);

    const tsStatusEl = document.getElementById("shortLinkTurnstileStatus");
    const tsCtrl = mountTurnstile(document.getElementById("shortLinkTurnstile"), tsStatusEl, "short_link");
    const genBtn = document.getElementById("btnGenShortLink");
    if (genBtn) {
      genBtn.onclick = async () => {
        if (!queryStr) return app.showToast?.("目前行程連結無效");
        const turnstileToken = tsCtrl.getToken();
        if (tsCtrl.isEnabled() && !turnstileToken) {
          const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
          if (tsStatusEl) { tsStatusEl.textContent = msg; tsStatusEl.classList.add("is-err"); }
          return app.showToast?.(msg);
        }
        genBtn.disabled = true;
        genBtn.textContent = "⏳ 產生中...";
        try {
          const res = await fetch("/api/short-link", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: queryStr,
              title: plan.title || "",
              website_hp: document.getElementById("shortLinkHp")?.value || "",
              turnstileToken,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data?.ok) {
            if (resBox) resBox.innerHTML = `<div style="color:#e11d48;font-size:12px;">⚠️ ${esc(data?.error || "短網址建立失敗")}</div>`;
            return;
          }
          if (data.mode === "kv" && data.shortUrl) {
            const nextCache = readShortCache();
            nextCache[queryStr] = data.shortUrl;
            writeShortCache(nextCache);
            renderShortLinkResult(resBox, data.shortUrl, fullUrl);
            copyText(data.shortUrl, tr("shortLinkCopiedToast", "⚡ 已複製 5 碼短網址！"));
          } else if (data.fallbackUrl) {
            renderShortLinkResult(resBox, data.fallbackUrl, fullUrl);
            copyText(data.fallbackUrl, tr("shortLinkCopiedToast", "⚡ 已複製分享連結！"));
          }
        } catch {
          if (resBox) resBox.innerHTML = `<div style="color:#e11d48;font-size:12px;">⚠️ 網路錯誤，請稍後再試或改用上方 ?p2= 連結。</div>`;
        } finally {
          tsCtrl.reset();
          genBtn.disabled = false;
          genBtn.textContent = tr("shortLinkGenBtn", "⚡ 產生 5 碼短網址");
        }
      };
    }
  }

  // ============================================================
  // 3. Zero-Login Companion Voting & Co-Editing Room
  // ============================================================
  let activeRoom = null;
  let activeRoomShortUrl = "";
  try {
    const saved = JSON.parse(sessionStorage.getItem(ACTIVE_ROOM_KEY) || "null");
    if (saved && saved.id) {
      activeRoom = saved.room || saved;
      activeRoomShortUrl = saved.shortUrl || "";
    }
  } catch {}

  function persistActiveRoom(room, shortUrl) {
    activeRoom = room || null;
    if (shortUrl !== undefined) activeRoomShortUrl = shortUrl || "";
    try {
      if (activeRoom && activeRoom.id) {
        sessionStorage.setItem(ACTIVE_ROOM_KEY, JSON.stringify({ id: activeRoom.id, room: activeRoom, shortUrl: activeRoomShortUrl }));
      } else {
        sessionStorage.removeItem(ACTIVE_ROOM_KEY);
      }
    } catch {}
    renderActiveBanner();
  }

  const VALID_SHORT_CODE_RE = /^[2-9A-HJ-NP-Za-km-np-z]{5,12}$/;

  function deriveRoomShortUrl(room, existingShortUrl = "") {
    if (room && VALID_SHORT_CODE_RE.test(String(room.shortCode || ""))) {
      if (isHttpProto() && typeof location !== "undefined" && location.origin) {
        return `${location.origin}/s/${room.shortCode}`;
      }
      return `/s/${room.shortCode}`;
    }
    return existingShortUrl || "";
  }

  function clearActiveRoom() {
    persistActiveRoom(null, "");
  }

  function readVotedMap() {
    try {
      const m = JSON.parse(localStorage.getItem(ROOM_VOTED_KEY) || "{}");
      return m && typeof m === "object" ? m : {};
    } catch {
      return {};
    }
  }

  function markVoted(roomId, stopId, kind) {
    const m = readVotedMap();
    m[`${roomId}:${stopId}`] = kind;
    try { localStorage.setItem(ROOM_VOTED_KEY, JSON.stringify(m)); } catch {}
  }

  function parseRoomIdFromInput(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    if (/^[A-Za-z0-9_-]{6,16}$/.test(s)) return s;
    const mQuery = /[?&]room=([A-Za-z0-9_-]{6,16})/.exec(s);
    if (mQuery) return mQuery[1];
    return "";
  }

  function parseShortCodeFromInput(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const mPath = /\/s\/([2-9A-HJ-NP-Za-km-np-z]{5,12})(?:[/?#]|$)/.exec(s);
    if (mPath) return mPath[1];
    if (/^[2-9A-HJ-NP-Za-km-np-z]{5}$/.test(s)) return s;
    return "";
  }

  async function resolveRoomIdFromInput(raw) {
    const direct = parseRoomIdFromInput(raw);
    if (direct) return direct;
    const code = parseShortCodeFromInput(raw);
    if (!code || !isHttpProto()) return "";
    try {
      const res = await fetch(`/api/short-link?code=${encodeURIComponent(code)}`, { cache: "no-store" });
      if (!res.ok) return "";
      const data = await res.json();
      if (data?.ok) {
        if (data.roomId && /^[A-Za-z0-9_-]{6,16}$/.test(data.roomId)) return data.roomId;
        if (data.query) return parseRoomIdFromInput(`?${data.query}`);
      }
    } catch {}
    return "";
  }

  function applyRoomDaysToApp(room) {
    const app = getApp();
    if (!room || !Array.isArray(room.days) || !room.days.length) return false;
    app.state.plan = {
      ...(app.state.plan && typeof app.state.plan === "object" ? app.state.plan : {}),
      title: room.title || app.state.plan?.title || "旅伴協作行程",
      days: room.days.map(d => d.slice()),
    };
    app.state.planActiveDay = -1;
    app.state.tripSubTab = "planner";
    if (room.planQuery) {
      try {
        const rawP2 = new URLSearchParams(room.planQuery).get("p2") || "";
        if (rawP2.startsWith("b.") && typeof app.decodePlanCompactFullSync === "function") {
          const dec = app.decodePlanCompactFullSync(rawP2);
          if (dec?.notes) window.JpgoStopNotes?.mergeNotes?.(dec.notes, true);
        } else if (rawP2.startsWith("z.") && typeof app.decodePlanCompactFullAsync === "function") {
          app.decodePlanCompactFullAsync(rawP2).then(dec => {
            if (dec?.notes) {
              try { window.JpgoStopNotes?.mergeNotes?.(dec.notes, true); } catch {}
              try { app.renderPlanDaysOnly?.(); } catch {}
              try { app.savePlanDraft?.(); } catch {}
            }
          }).catch(() => {});
        }
      } catch {}
    }
    try { app.hydrateRegionsForPlan?.(app.state.plan); } catch {}
    try { app.recomputePlanContinuity?.(app.state.plan); } catch {}
    app.switchTab?.("trip");
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(true);
    app.savePlanDraft?.();
    return true;
  }

  function renderActiveBanner() {
    const el = document.getElementById("planCollabBanner");
    if (!el) return;
    if (!activeRoom || !activeRoom.id) {
      el.style.display = "none";
      el.innerHTML = "";
      return;
    }
    const shareLink = activeRoomShortUrl || `${location.origin}${location.pathname}?room=${activeRoom.id}`;
    el.style.display = "flex";
    el.innerHTML = `
      <div class="jpgo-collab-banner-info">
        <strong>${esc(tr("collabBannerActive", "🗳️ 協作房：{title} (v{rev})", { title: activeRoom.title || activeRoom.id, rev: activeRoom.revision || 1 }))}</strong>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
        <button class="mini-btn" type="button" id="btnCollabBannerCopy">🔗 複製邀請連結</button>
        <button class="mini-btn" type="button" id="btnCollabBannerOpen">🗳️ 投票共編</button>
      </div>
    `;
    const cBtn = document.getElementById("btnCollabBannerCopy");
    if (cBtn) cBtn.onclick = () => copyText(shareLink, "已複製旅伴協作邀請連結！");
    const oBtn = document.getElementById("btnCollabBannerOpen");
    if (oBtn) oBtn.onclick = () => openCollabModal(activeRoom.id);
  }

  async function checkInitialRoomParam() {
    if (!isHttpProto()) return false;
    let roomId = "";
    try {
      roomId = new URLSearchParams(location.search).get("room") || "";
    } catch {
      roomId = "";
    }
    if (!roomId || !/^[A-Za-z0-9_-]{6,16}$/.test(roomId)) return false;
    try {
      const res = await fetch(`/api/room?id=${encodeURIComponent(roomId)}`, { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      if (data?.ok && data.room) {
        persistActiveRoom(data.room, deriveRoomShortUrl(data.room, ""));
        applyRoomDaysToApp(data.room);
        getApp().showToast?.(`🗳️ 已載入旅伴協作房「${data.room.title}」`);
        return true;
      }
    } catch {}
    return false;
  }

  async function openCollabModal(targetRoomId = "") {
    cleanupTurnstile();
    const app = getApp();
    const modal = app.openFeatureModal?.("collab_room");
    if (!modal) return;

    const roomIdToLoad = targetRoomId || (activeRoom && activeRoom.id) || "";
    if (!roomIdToLoad) {
      renderCreateJoinView(modal);
      return;
    }

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🗳️ ${esc(tr("collabModalTitle", "免登入旅伴投票共編室"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="font-size:12.5px;color:var(--muted);">載入協作房間中...</div>
    `;

    try {
      const res = await fetch(`/api/room?id=${encodeURIComponent(roomIdToLoad)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.room) {
        persistActiveRoom(null, "");
        renderCreateJoinView(modal, data?.error || "找不到此協作房（可能已過期）");
        return;
      }
      const keptShort = (activeRoom && activeRoom.id === data.room.id) ? activeRoomShortUrl : "";
      persistActiveRoom(data.room, deriveRoomShortUrl(data.room, keptShort));
      renderRoomView(modal, data.room);
    } catch {
      renderCreateJoinView(modal, "無法連線至協作伺服器，請稍後再試");
    }
  }

  function renderCreateJoinView(modal, errText = "") {
    const app = getApp();
    const plan = app.state?.plan;
    const hasPlan = Boolean(plan && Array.isArray(plan.days) && plan.days.length > 0);
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🗳️ ${esc(tr("collabModalTitle", "免登入旅伴投票共編室"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="display:flex;flex-direction:column;gap:10px;font-size:12.5px;">
        ${errText ? `<div style="color:var(--accent-2);font-size:12px;">⚠️ ${esc(sc(errText))}</div>` : ""}
        <div class="hud-card" style="gap:6px;">
          <div style="font-weight:800;">${sc("✨ 建立新協作房間（免登入 · 90 天有效）")}</div>
          <div style="font-size:11.5px;color:var(--muted);">${sc("將目前排好的行程建立雲端房間，產生 5 碼邀請短網址傳到群組，旅伴免登入就能針對每站 👍/👎 投票、留言討論與同步更新路線。")}</div>
          <input id="collabHostInp" type="text" maxlength="24" placeholder="${sc("你的暱稱（例：主揪阿明）")}" style="padding:7px 9px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
          <input id="collabCreateHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
          <div id="roomCreateTurnstileWrap" class="jpgo-turnstile-wrap">
            <div id="roomCreateTurnstile"></div>
            <div id="roomCreateTurnstileStatus" class="jpgo-turnstile-status"></div>
          </div>
          <button class="btn btn-primary" type="button" id="btnCollabCreate" ${hasPlan ? "" : "disabled"} style="min-height:40px;font-weight:800;">${esc(tr("collabCreateBtn", "🚀 建立免登入旅伴投票共編房"))}</button>
          ${hasPlan ? "" : `<div style="font-size:11px;color:var(--warn);">${sc("※ 請先生成一趟行程再建立協作房")}</div>`}
        </div>
        <div class="hud-card" style="gap:6px;">
          <div style="font-weight:800;">${sc("🔗 加入旅伴的協作房")}</div>
          <div style="display:flex;gap:6px;">
            <input id="collabJoinInp" type="text" placeholder="${esc(tr("collabJoinPlaceholder", "輸入房間代碼、/s/ 短網址或 ?room= 網址"))}" style="flex:1;min-width:0;padding:7px 9px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
            <button class="btn" type="button" id="btnCollabJoin">${esc(tr("collabJoinBtn", "加入"))}</button>
          </div>
        </div>
      </div>
    `;

    const tsStatusEl = document.getElementById("roomCreateTurnstileStatus");
    const tsCtrl = mountTurnstile(document.getElementById("roomCreateTurnstile"), tsStatusEl, "room_create");

    const createBtn = document.getElementById("btnCollabCreate");
    if (createBtn && hasPlan) {
      createBtn.onclick = async () => {
        const turnstileToken = tsCtrl.getToken();
        if (tsCtrl.isEnabled() && !turnstileToken) {
          const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
          if (tsStatusEl) { tsStatusEl.textContent = msg; tsStatusEl.classList.add("is-err"); }
          return app.showToast?.(msg);
        }
        let planQuery = "";
        try {
          const u = new URL(await app.buildPlanShareUrlAsync());
          planQuery = u.search.slice(1);
        } catch {}
        createBtn.disabled = true;
        let okCreated = false;
        try {
          const res = await fetch("/api/room", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: plan.title || "JPGO 旅伴協作行程",
              host: document.getElementById("collabHostInp")?.value?.trim() || "旅人",
              days: plan.days,
              planQuery,
              website_hp: document.getElementById("collabCreateHp")?.value || "",
              turnstileToken,
            }),
          });
          const data = await res.json();
          if (res.ok && data?.ok && data.room) {
            okCreated = true;
            persistActiveRoom(data.room, data.shortUrl || deriveRoomShortUrl(data.room, data.roomUrl || ""));
            tsCtrl.destroy();
            app.showToast?.("✅ 協作房已建立！快把邀請連結丟進群組");
            renderRoomView(modal, data.room);
          } else {
            app.showToast?.(`⚠️ ${data?.error || "建立協作房失敗"}`);
          }
        } catch {
          app.showToast?.("⚠️ 網路錯誤，請稍後再試");
        } finally {
          if (!okCreated) {
            tsCtrl.reset();
            createBtn.disabled = false;
          }
        }
      };
    }

    const joinBtn = document.getElementById("btnCollabJoin");
    if (joinBtn) {
      joinBtn.onclick = async () => {
        const raw = document.getElementById("collabJoinInp")?.value || "";
        joinBtn.disabled = true;
        try {
          const rid = await resolveRoomIdFromInput(raw);
          if (!rid) {
            app.showToast?.("⚠️ 請輸入有效的房間 ID、/s/ 短網址或 ?room= 連結");
            return;
          }
          openCollabModal(rid);
        } finally {
          joinBtn.disabled = false;
        }
      };
    }
  }

  function renderRoomView(modal, room) {
    cleanupTurnstile();
    const app = getApp();
    const voted = readVotedMap();
    const shareLink = activeRoomShortUrl || `${location.origin}${location.pathname}?room=${room.id}`;
    const stopOpts = [`<option value="0">全團留言</option>`];

    const daysHtml = (room.days || []).map((dayIds, dIdx) => {
      const rows = (dayIds || []).map((sid, sIdx) => {
        const p = app.placeById?.get(Number(sid));
        const name = p ? (app.displayPlaceTitle?.(p) || p.title) : `#${sid}`;
        stopOpts.push(`<option value="${esc(sid)}">D${dIdx + 1}-${sIdx + 1} ${esc(name)}</option>`);
        const v = room.votes?.[String(sid)] || { up: 0, down: 0 };
        const up = Number(v.up) || 0;
        const down = Number(v.down) || 0;
        const net = up - down;
        const myVote = voted[`${room.id}:${sid}`] || "";
        const netCls = net > 0 ? "is-pos" : (net < 0 ? "is-neg" : "");
        return `
          <div class="collab-stop-row">
            <div style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <strong>D${dIdx + 1}-${sIdx + 1}</strong> ${esc(name)}
            </div>
            <div style="display:flex;gap:4px;align-items:center;flex-shrink:0;">
              <span class="collab-net-pill ${netCls}">${net >= 0 ? `+${net}` : net}</span>
              <button class="mini-btn collab-vote-btn ${myVote === "up" ? "on-visited" : ""}" type="button" data-rm-vote="vote_up" data-rm-stop="${esc(sid)}">👍 ${up}</button>
              <button class="mini-btn collab-vote-btn ${myVote === "down" ? "on-starred" : ""}" type="button" data-rm-vote="vote_down" data-rm-stop="${esc(sid)}">👎 ${down}</button>
            </div>
          </div>
        `;
      }).join("");
      return `<div style="display:flex;flex-direction:column;gap:4px;"><div style="font-size:11.5px;font-weight:800;color:var(--accent);">Day ${dIdx + 1}（${dayIds.length} 站）</div>${rows}</div>`;
    }).join("");

    const comments = Array.isArray(room.comments) ? room.comments.slice().reverse() : [];
    const commentsHtml = comments.length
      ? comments.map(c => {
          const p = c.stopId ? app.placeById?.get(Number(c.stopId)) : null;
          const tag = p ? `<span class="jpgo-badge-pill info">${esc(app.displayPlaceTitle?.(p) || p.title)}</span> ` : "";
          return `<div class="collab-comment-item">
            <div style="font-size:11px;color:var(--muted);"><strong>${esc(c.author || "旅人")}</strong> · ${esc(String(c.createdAt || "").slice(5, 16).replace("T", " "))}</div>
            <div style="font-size:12px;">${tag}${esc(c.text)}</div>
          </div>`;
        }).join("")
      : `<div style="font-size:11.5px;color:var(--muted);">還沒有留言，先留言討論想加或想刪哪一站吧！</div>`;

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🗳️ ${esc(room.title || "旅伴協作房")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="display:flex;flex-direction:column;gap:9px;font-size:12.5px;">
        <div class="hud-card" style="gap:6px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
            <span>代碼 <code>${esc(room.id)}</code> · <strong>v${esc(room.revision || 1)}</strong> · by ${esc(room.lastEditor || room.host || "旅人")}</span>
            <button class="mini-btn" type="button" id="btnRoomSwitch">切換／新開房</button>
          </div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="btn btn-primary" type="button" id="btnRoomCopyInvite">🔗 複製邀請連結</button>
            <button class="btn" type="button" id="btnRoomRefresh">${esc(tr("collabRefreshBtn", "🔄 重新整理"))}</button>
            <button class="btn" type="button" id="btnRoomPull">${esc(tr("collabPullDaysBtn", "📥 套用房間行程"))}</button>
            <button class="btn" type="button" id="btnRoomPush">${esc(tr("collabPushEditsBtn", "⬆️ 推送我的修改"))}</button>
          </div>
        </div>
        <input id="roomActionHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
        <div id="roomActionTurnstileWrap" class="jpgo-turnstile-wrap">
          <div id="roomActionTurnstile"></div>
          <div id="roomActionTurnstileStatus" class="jpgo-turnstile-status"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">${daysHtml}</div>
        <div class="hud-card" style="gap:6px;">
          <div style="font-weight:800;">💬 旅伴討論留言（${comments.length}）</div>
          <div style="display:grid;grid-template-columns:1fr 0.8fr;gap:5px;">
            <select id="roomCommentStop" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);">${stopOpts.join("")}</select>
            <input id="roomCommentAuthor" type="text" maxlength="24" placeholder="暱稱" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
          </div>
          <div style="display:flex;gap:5px;">
            <input id="roomCommentText" type="text" maxlength="140" placeholder="${esc(tr("collabCommentPlaceholder", "留一句意見（例：這間排隊超久想換拉麵）"))}" style="flex:1;min-width:0;padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
            <button class="btn btn-primary" type="button" id="btnRoomCommentSend">${esc(tr("collabCommentSendBtn", "送出"))}</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;max-height:180px;overflow-y:auto;">${commentsHtml}</div>
        </div>
      </div>
    `;

    const tsStatusEl = document.getElementById("roomActionTurnstileStatus");
    const tsCtrl = mountTurnstile(document.getElementById("roomActionTurnstile"), tsStatusEl, "room_action");
    let actionBusy = false;

    function setActionBusy(busy) {
      const pushEl = document.getElementById("btnRoomPush");
      const sendEl = document.getElementById("btnRoomCommentSend");
      if (pushEl) pushEl.disabled = busy;
      if (sendEl) sendEl.disabled = busy;
      modal.querySelectorAll("[data-rm-vote]").forEach(b => { b.disabled = busy; });
    }

    async function sendRoomAction(payload, onOk) {
      if (actionBusy) return false;
      const turnstileToken = tsCtrl.getToken();
      if (tsCtrl.isEnabled() && !turnstileToken) {
        const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
        if (tsStatusEl) { tsStatusEl.textContent = msg; tsStatusEl.classList.add("is-err"); }
        app.showToast?.(msg);
        return false;
      }
      actionBusy = true;
      setActionBusy(true);
      let succeeded = false;
      try {
        const res = await fetch("/api/room/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roomId: room.id,
            website_hp: document.getElementById("roomActionHp")?.value || "",
            turnstileToken,
            ...payload,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok || !data.room) {
          app.showToast?.(`⚠️ ${data?.error || "操作失敗"}`);
          return false;
        }
        succeeded = true;
        persistActiveRoom(data.room, deriveRoomShortUrl(data.room, activeRoomShortUrl));
        if (typeof onOk === "function") onOk(data.room);
        tsCtrl.destroy();
        renderRoomView(modal, data.room);
        return true;
      } catch {
        app.showToast?.("⚠️ 網路錯誤，請稍後再試");
        return false;
      } finally {
        actionBusy = false;
        if (!succeeded) {
          setActionBusy(false);
          tsCtrl.reset();
        }
      }
    }

    document.getElementById("btnRoomCopyInvite").onclick = () => copyText(shareLink, "已複製旅伴協作邀請連結！");
    document.getElementById("btnRoomRefresh").onclick = () => openCollabModal(room.id);
    document.getElementById("btnRoomSwitch").onclick = () => {
      persistActiveRoom(null, "");
      renderCreateJoinView(modal);
    };
    document.getElementById("btnRoomPull").onclick = () => {
      if (applyRoomDaysToApp(room)) {
        app.showToast?.("📥 已套用協作房間最新行程！");
        app.closeFeatureModal?.();
      }
    };
    document.getElementById("btnRoomPush").onclick = async () => {
      const plan = app.state?.plan;
      if (!plan || !plan.days?.length) return app.showToast?.("目前沒有可推送的行程");
      let planQuery = "";
      try { planQuery = new URL(await app.buildPlanShareUrlAsync()).search.slice(1); } catch {}
      await sendRoomAction({
        action: "sync_days",
        days: plan.days,
        planQuery,
        author: document.getElementById("roomCommentAuthor")?.value?.trim() || "旅人",
      }, () => app.showToast?.(tr("collabSyncedToast", "⬆️ 已同步推送至協作房間！")));
    };

    modal.querySelectorAll("[data-rm-vote]").forEach(btn => {
      btn.onclick = () => {
        const action = btn.getAttribute("data-rm-vote");
        const stopId = Number(btn.getAttribute("data-rm-stop"));
        sendRoomAction({ action, stopId }, () => {
          markVoted(room.id, stopId, action === "vote_up" ? "up" : "down");
          app.showToast?.(tr("collabVotedToast", "🗳️ 已記錄你的投票！"));
        });
      };
    });

    const sendBtn = document.getElementById("btnRoomCommentSend");
    if (sendBtn) {
      sendBtn.onclick = () => {
        const text = document.getElementById("roomCommentText")?.value?.trim() || "";
        if (!text) return app.showToast?.("請輸入留言內容");
        sendRoomAction({
          action: "comment",
          stopId: Number(document.getElementById("roomCommentStop")?.value || 0),
          author: document.getElementById("roomCommentAuthor")?.value?.trim() || "旅人",
          text,
        }, () => app.showToast?.(tr("collabCommentSentToast", "💬 已送出留言！")));
      };
    }
  }

  // ============================================================
  // 4. Field-Walked Gold Shield Badge (實地走過驗證)
  // ============================================================
  let summaryMap = {};
  let summaryLoaded = false;

  const STATUS_META = [
    { key: "open_ok", icon: "✅", i18n: "fieldVerifyStatusOpen", fallback: "照常營業" },
    { key: "crowded", icon: "🔥", i18n: "fieldVerifyStatusCrowded", fallback: "排隊爆滿" },
    { key: "cash_only", icon: "💴", i18n: "fieldVerifyStatusCash", fallback: "只收現金" },
    { key: "great_vibe", icon: "✨", i18n: "fieldVerifyStatusVibe", fallback: "超讚推薦" },
  ];

  function statusLabel(key) {
    const found = STATUS_META.find(m => m.key === key) || STATUS_META[0];
    return `${found.icon} ${tr(found.i18n, found.fallback)}`;
  }

  function getSpotSummary(placeId) {
    return summaryMap[String(placeId)] || null;
  }

  function setSummaryCache(map) {
    summaryMap = (map && typeof map === "object") ? { ...map } : {};
    summaryLoaded = true;
  }

  async function loadSummary() {
    if (summaryLoaded || !isHttpProto()) return summaryMap;
    summaryLoaded = true;
    try {
      const res = await fetch("/api/verify-spot", { cache: "no-store" });
      if (!res.ok) return summaryMap;
      const data = await res.json();
      if (data?.ok && data.summary && typeof data.summary === "object") {
        summaryMap = data.summary;
        if (Object.keys(summaryMap).length > 0) {
          const app = getApp();
          try { app.renderList?.(); } catch {}
          try { app.renderPlanDaysOnly?.(); } catch {}
          if (app.state?.activeDetail?.kind === "place") {
            const p = app.placeById?.get(app.state.activeDetail.id);
            if (p) try { app.openPlaceDetail?.(p, false); } catch {}
          }
        }
      }
    } catch {}
    return summaryMap;
  }

  function renderBadgeHtml(placeId, compact = false) {
    const s = getSpotSummary(placeId);
    const c = Number(s?.c) || 0;
    if (c <= 0) return "";
    const g = Number(s?.g) || 0;
    const isGps = g > 0;
    const label = isGps
      ? tr("fieldVerifyGpsBadge", "GPS實走驗證")
      : tr("fieldVerifyBadge", "實地走過");
    return `<span class="jpgo-gold-shield${compact ? " is-compact" : ""}" title="${esc(label)} ×${c}">${isGps ? "🛡️✨" : "🛡️"} ${compact ? `×${c}` : `${esc(label)} ×${c}`}</span>`;
  }

  function renderPlazaBadgeHtml(count) {
    const c = Number(count) || 0;
    if (c <= 0) return "";
    return `<span class="jpgo-gold-shield is-compact">🛡️ ${esc(tr("fieldVerifyBadge", "實地走過"))} ×${c}</span>`;
  }

  async function openSpotVerifyModal(placeId) {
    cleanupTurnstile();
    const app = getApp();
    const p = app.placeById?.get(Number(placeId));
    if (!p) return;
    const modal = app.openFeatureModal?.("field_verify");
    if (!modal) return;

    let selectedStatus = "open_ok";
    let capturedGps = null;

    const statusChipsHtml = STATUS_META.map((m, idx) =>
      `<button type="button" class="mini-btn${idx === 0 ? " on-starred" : ""}" data-fv-status="${m.key}">${m.icon} ${esc(tr(m.i18n, m.fallback))}</button>`
    ).join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🛡️ ${esc(tr("fieldVerifyModalTitle", "實地走過驗證（金盾徽章）"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="display:flex;flex-direction:column;gap:9px;font-size:12.5px;">
        <div><strong>${esc(app.displayPlaceTitle?.(p) || p.title)}</strong>（${esc(app.displayPref?.(p.pref) || p.pref)}）</div>
        <div id="fvHistoryBox" style="font-size:11.5px;color:var(--muted);">載入近期驗證紀錄...</div>
        <div style="font-weight:700;">現場最新狀況</div>
        <div class="verify-status-chips">${statusChipsHtml}</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button class="btn" type="button" id="btnFvCaptureGps">${esc(tr("fieldVerifyGpsBtn", "📍 附上現場 GPS（500m 內升金星）"))}</button>
          <span id="fvGpsStatus" style="font-size:11px;color:var(--muted);"></span>
        </div>
        <input id="fvAuthor" type="text" maxlength="24" placeholder="你的暱稱（選填）" style="padding:7px 9px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
        <input id="fvNote" type="text" maxlength="100" placeholder="一句現場情報（例：週六 11 點免排隊、記得帶現金）" style="padding:7px 9px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
        <input id="fvHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
        <div id="fvTurnstileWrap" class="jpgo-turnstile-wrap">
          <div id="fvTurnstile"></div>
          <div id="fvTurnstileStatus" class="jpgo-turnstile-status"></div>
        </div>
        <button class="btn btn-primary" type="button" id="btnFvSubmit" style="min-height:40px;font-weight:800;">${esc(tr("fieldVerifySubmitBtn", "🛡️ 送出實地走過驗證"))}</button>
      </div>
    `;

    const historyBox = document.getElementById("fvHistoryBox");
    if (isHttpProto()) {
      fetch(`/api/verify-spot?id=${encodeURIComponent(String(p.id))}`, { cache: "no-store" })
        .then(r => r.json())
        .then(data => {
          if (!historyBox || !historyBox.isConnected) return;
          const d = data?.detail;
          if (!d || !d.count) {
            historyBox.textContent = "目前還沒有旅人驗證紀錄，搶先當第一位回報者吧！";
            return;
          }
          const rows = (d.recentNotes || []).map(n =>
            `<div style="padding:4px 0;border-top:1px dashed var(--border);">${n.gps ? "🛡️✨" : "🛡️"} <strong>${esc(statusLabel(n.status))}</strong> · ${esc(n.by || "旅人")} ${n.note ? `— ${esc(n.note)}` : ""}</div>`
          ).join("");
          historyBox.innerHTML = `<div>已累積 <strong>${esc(d.count)}</strong> 次驗證（GPS 實地 <strong>${esc(d.gpsCount || 0)}</strong> 次）</div>${rows}`;
        })
        .catch(() => {
          if (historyBox) historyBox.textContent = "暫無法讀取過往驗證紀錄。";
        });
    } else if (historyBox) {
      historyBox.textContent = "離線模式預覽。";
    }

    modal.querySelectorAll("[data-fv-status]").forEach(btn => {
      btn.onclick = () => {
        selectedStatus = btn.getAttribute("data-fv-status") || "open_ok";
        modal.querySelectorAll("[data-fv-status]").forEach(b => b.classList.toggle("on-starred", b === btn));
      };
    });

    const gpsBtn = document.getElementById("btnFvCaptureGps");
    const gpsSt = document.getElementById("fvGpsStatus");
    if (gpsBtn) {
      gpsBtn.onclick = () => {
        if (!navigator.geolocation?.getCurrentPosition) {
          if (gpsSt) gpsSt.textContent = "此瀏覽器不支援 GPS 定位";
          return;
        }
        if (gpsSt) gpsSt.textContent = "定位中...";
        navigator.geolocation.getCurrentPosition(pos => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          capturedGps = { lat, lng };
          const distM = typeof app.haversineKm === "function"
            ? Math.round(app.haversineKm(lat, lng, p.lat, p.lng) * 1000)
            : null;
          if (gpsSt) gpsSt.textContent = distM !== null ? (distM <= 500 ? `✅ 距離 ${distM}m（符合 GPS 金星！）` : `⚠️ 距離 ${distM}m（超過 500m，將記為一般驗證）`) : "✅ 已取得 GPS 座標";
        }, () => {
          if (gpsSt) gpsSt.textContent = "定位失敗，可略過 GPS 直接送出";
        }, { enableHighAccuracy: true, timeout: 8000 });
      };
    }

    const tsStatusEl = document.getElementById("fvTurnstileStatus");
    const tsCtrl = mountTurnstile(document.getElementById("fvTurnstile"), tsStatusEl, "verify_spot");
    const subBtn = document.getElementById("btnFvSubmit");
    if (subBtn) {
      subBtn.onclick = async () => {
        const turnstileToken = tsCtrl.getToken();
        if (tsCtrl.isEnabled() && !turnstileToken) {
          const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
          if (tsStatusEl) { tsStatusEl.textContent = msg; tsStatusEl.classList.add("is-err"); }
          return app.showToast?.(msg);
        }
        subBtn.disabled = true;
        try {
          const body = {
            kind: "spot",
            targetId: p.id,
            status: selectedStatus,
            note: document.getElementById("fvNote")?.value?.trim() || "",
            author: document.getElementById("fvAuthor")?.value?.trim() || "旅人",
            website_hp: document.getElementById("fvHp")?.value || "",
            turnstileToken,
          };
          if (capturedGps) {
            body.lat = capturedGps.lat;
            body.lng = capturedGps.lng;
            body.spotLat = p.lat;
            body.spotLng = p.lng;
          }
          const res = await fetch("/api/verify-spot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          });
          const data = await res.json();
          if (!res.ok || !data?.ok || !data.detail) {
            app.showToast?.(`⚠️ ${data?.error || "驗證送出失敗"}`);
            return;
          }
          summaryMap[String(p.id)] = {
            c: data.detail.count,
            g: data.detail.gpsCount,
            s: data.detail.lastStatus,
            t: data.detail.lastVerifiedAt,
          };
          if (!app.userState?.visited?.has?.(p.id)) {
            try { app.toggleVisit?.(p.id); } catch {}
          }
          try { app.renderList?.(); } catch {}
          try { app.renderPlanDaysOnly?.(); } catch {}
          app.showToast?.(tr("fieldVerifySuccessToast", "🛡️ 已點亮實地走過金盾徽章！"));
          app.closeFeatureModal?.();
          try { app.openPlaceDetail?.(p, false); } catch {}
        } catch {
          app.showToast?.("⚠️ 網路錯誤，請稍後再試");
        } finally {
          tsCtrl.reset();
          subBtn.disabled = false;
        }
      };
    }
  }

  function openPlazaVerifyModal(plazaId, plazaTitle = "") {
    cleanupTurnstile();
    const app = getApp();
    const modal = app.openFeatureModal?.("field_verify_plaza");
    if (!modal) return;
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🛡️ ${esc(tr("fieldVerifyModalTitle", "實地走過驗證（金盾徽章）"))}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="display:flex;flex-direction:column;gap:9px;font-size:12.5px;">
        <div>確認你實際照著「<strong>${esc(plazaTitle || plazaId)}</strong>」走過，為這份行程點亮金盾徽章！</div>
        <input id="fvPlazaHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
        <div id="fvPlazaTurnstileWrap" class="jpgo-turnstile-wrap">
          <div id="fvPlazaTurnstile"></div>
          <div id="fvPlazaTurnstileStatus" class="jpgo-turnstile-status"></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-primary" type="button" id="btnFvPlazaSubmit" style="flex:1;min-height:40px;font-weight:800;">${esc(tr("fieldVerifySubmitBtn", "🛡️ 確認實地走過"))}</button>
          <button class="btn" type="button" id="btnFvPlazaCancel">取消</button>
        </div>
      </div>
    `;
    const tsStatusEl = document.getElementById("fvPlazaTurnstileStatus");
    const tsCtrl = mountTurnstile(document.getElementById("fvPlazaTurnstile"), tsStatusEl, "verify_spot");
    document.getElementById("btnFvPlazaCancel").onclick = () => window.JpgoPlaza?.openModal?.();
    const subBtn = document.getElementById("btnFvPlazaSubmit");
    subBtn.onclick = async () => {
      const turnstileToken = tsCtrl.getToken();
      if (tsCtrl.isEnabled() && !turnstileToken) {
        const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
        if (tsStatusEl) { tsStatusEl.textContent = msg; tsStatusEl.classList.add("is-err"); }
        return app.showToast?.(msg);
      }
      subBtn.disabled = true;
      try {
        const res = await fetch("/api/verify-spot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "plaza",
            targetId: plazaId,
            status: "open_ok",
            website_hp: document.getElementById("fvPlazaHp")?.value || "",
            turnstileToken,
          }),
        });
        const data = await res.json();
        if (res.ok && data?.ok) {
          app.showToast?.(tr("fieldVerifySuccessToast", "🛡️ 已為此行程點亮實地走過金盾！"));
          tsCtrl.destroy();
          window.JpgoPlaza?.openModal?.();
        } else {
          app.showToast?.(`⚠️ ${data?.error || "驗證失敗"}`);
        }
      } catch {
        app.showToast?.("⚠️ 網路錯誤，請稍後再試");
      } finally {
        tsCtrl.reset();
        subBtn.disabled = false;
      }
    };
  }

  window.JpgoTurnstile = {
    getSiteKey,
    mount: mountTurnstile,
    cleanup: cleanupTurnstile,
  };
  window.JpgoShortLink = {
    openModal: openShortLinkModal,
  };
  window.JpgoCollabRoom = {
    checkInitialRoomParam,
    renderActiveBanner,
    openModal: openCollabModal,
    clearActiveRoom,
    applyRoomDaysToApp,
    deriveRoomShortUrl,
    parseRoomIdFromInput,
    parseShortCodeFromInput,
    resolveRoomIdFromInput,
  };
  window.JpgoFieldVerify = {
    loadSummary,
    getSpotSummary,
    setSummaryCache,
    renderBadgeHtml,
    renderPlazaBadgeHtml,
    openSpotModal: openSpotVerifyModal,
    openPlazaVerifyModal,
  };
})();
