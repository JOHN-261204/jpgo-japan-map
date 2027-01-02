// JPGO v48 Feature Module: Phase 1 Community Spot Submission (50m Dup Guard + Japan Bounds + Shared GITHUB_REPORT_TOKEN)
// & Phase 2 KV-Ready Public Itinerary Plaza (with zero-key fallback actions)
(() => {
  "use strict";

  const SUBMIT_COUNT_KEY = "jpgo_spot_submit_count_v1";
  const CATEGORIES = [
    "拉麵・麵類",
    "燒肉・肉料理・炸物",
    "壽司・海鮮・和食・餐酒",
    "咖啡・甜點・烘焙",
    "神社・寺廟・城堡・文化",
    "自然風景・公園・展望",
    "溫泉・住宿飯店",
    "購物・古著・選物・商圈",
    "交通・車站・機場・港",
  ];

  function getApp() {
    return window.JPGO_APP || {};
  }

  function sc(s) {
    return getApp().getCurrentLang?.() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
  }

  function tr(key, fallback) {
    const val = getApp().t?.(key);
    return val && val !== key ? val : fallback;
  }

  function getTurnstileSiteKey() {
    return String(getApp().SITE_CONFIG?.turnstileSiteKey || "").trim();
  }

  let turnstileLoadPromise = null;
  let activeTurnstileWidgetId = null;

  function cleanupTurnstile() {
    if (activeTurnstileWidgetId !== null) {
      const idToRemove = activeTurnstileWidgetId;
      activeTurnstileWidgetId = null;
      try { window.turnstile?.remove?.(idToRemove); } catch {}
    }
  }

  function ensureTurnstileScript() {
    if (typeof window === "undefined" || typeof document === "undefined") return Promise.resolve(false);
    const proto = typeof location !== "undefined" ? String(location.protocol || "") : "";
    if (proto !== "http:" && proto !== "https:") return Promise.resolve(false);
    if (window.turnstile && typeof window.turnstile.render === "function") return Promise.resolve(true);
    if (turnstileLoadPromise) return turnstileLoadPromise;
    turnstileLoadPromise = new Promise(resolve => {
      let settled = false;
      const done = ok => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (!ok) turnstileLoadPromise = null;
        resolve(Boolean(ok && window.turnstile && typeof window.turnstile.render === "function"));
      };
      const timer = setTimeout(() => done(false), 12000);
      const existing = document.querySelector('script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]');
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
    return turnstileLoadPromise;
  }

  function mountTurnstile(containerEl, statusEl, action) {
    cleanupTurnstile();
    try { window.JpgoTurnstile?.cleanup?.(); } catch {}
    const sitekey = getTurnstileSiteKey();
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
      statusEl.classList.toggle("is-err", Boolean(isErr && msg));
    };

    setStatus(tr("turnstileLoading", "⏳ 載入人機驗證中..."), false);

    ensureTurnstileScript().then(ready => {
      if (destroyed || !containerEl.isConnected) return;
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
        activeTurnstileWidgetId = widgetId;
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
          const idToRemove = widgetId;
          widgetId = null;
          if (activeTurnstileWidgetId === idToRemove) activeTurnstileWidgetId = null;
          try { window.turnstile?.remove?.(idToRemove); } catch {}
        }
      },
    };
  }

  function esc(s) {
    return getApp().escapeHtml ? getApp().escapeHtml(s) : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function copyText(txt, toastMsg) {
    try {
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(txt).catch(() => {});
    } catch {}
    getApp().showToast?.(toastMsg || "已複製到剪貼簿");
  }

  function findNearbyDuplicate(lat, lng, radiusMeters = 50) {
    const app = getApp();
    const list = app.PLACES || [];
    const nLat = Number(lat), nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || !list.length) return null;
    const haversine = typeof app.haversineKm === "function"
      ? app.haversineKm
      : (a, b, c, d) => {
          const toR = Math.PI / 180;
          const dLat = (c - a) * toR, dLon = (d - b) * toR;
          const s = Math.sin(dLat / 2) ** 2 + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(dLon / 2) ** 2;
          return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
        };
    let best = null;
    let bestM = Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const m = haversine(nLat, nLng, p.lat, p.lng) * 1000;
      if (m <= radiusMeters && m < bestM) {
        bestM = m;
        best = p;
      }
    }
    return best ? { place: best, meters: Math.round(bestM) } : null;
  }

  function inferPrefFromCoords(lat, lng) {
    const app = getApp();
    const list = app.PLACES || [];
    const nLat = Number(lat), nLng = Number(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || !list.length || typeof app.haversineKm !== "function") return "";
    let best = null;
    let bestKm = Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !p.pref || p.pref === "自訂") continue;
      const km = app.haversineKm(nLat, nLng, p.lat, p.lng);
      if (km < bestKm) { bestKm = km; best = p; }
    }
    return best ? best.pref : "";
  }

  function incSubmitCount() {
    let cur = 0;
    try {
      cur = Number(localStorage.getItem(SUBMIT_COUNT_KEY) || 0) || 0;
      localStorage.setItem(SUBMIT_COUNT_KEY, String(cur + 1));
    } catch {}
    try { window.JpgoBadges?.checkNewUnlocksAndToast?.(); } catch {}
    return cur + 1;
  }

  function openSubmitModal(prefill = {}) {
    const app = getApp();
    const modal = app.openFeatureModal?.("spot_submit");
    if (!modal) return;
    const initLat = Number.isFinite(Number(prefill.lat)) ? Number(prefill.lat).toFixed(6) : "";
    const initLng = Number.isFinite(Number(prefill.lng)) ? Number(prefill.lng).toFixed(6) : "";
    const initPref = prefill.pref && prefill.pref !== "自訂"
      ? prefill.pref
      : (initLat && initLng ? inferPrefFromCoords(initLat, initLng) : "");
    const catOpts = CATEGORIES.map(c => `<option value="${esc(c)}" ${prefill.cat === c ? "selected" : ""}>${esc(app.displayCat?.(c) || sc(c))}</option>`).join("");

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>📍 ${esc(app.t?.("spotSubmitModalTitle") || "投稿私房景點（審核制公開收錄）")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="display:flex;flex-direction:column;gap:8px;font-size:12.5px;">
        <div style="font-size:11.5px;color:var(--muted);line-height:1.45;">
          ${sc("免登入直接推薦你的日本口袋名單！後端會自動檢查日本座標範圍、50m 重複點與防濫用限流，審核通過後收錄進全站地圖並掛上 ")}<strong>${sc("✨ 旅人推薦署名")}</strong>${sc("（解鎖「🗺️ 秘境開拓者」徽章）。")}
        </div>
        <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">
          ${sc("Google Maps 連結／座標")}
          <div style="display:flex;gap:5px;">
            <input id="subSpotUrl" type="text" value="${esc(prefill.url || "")}" placeholder="${sc("貼上 maps.app.goo.gl、完整網址或 35.6595, 139.7005")}" style="flex:1;min-width:0;padding:7px 9px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
            <button class="btn" id="btnSubResolve" type="button">${sc("🔍 解析")}</button>
          </div>
        </label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">${sc("緯度 Lat")}<input id="subSpotLat" type="number" step="0.000001" value="${esc(initLat)}" placeholder="35.6595" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" /></label>
          <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">${sc("經度 Lng")}<input id="subSpotLng" type="number" step="0.000001" value="${esc(initLng)}" placeholder="139.7005" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" /></label>
        </div>
        <div id="subSpotDupWarn" style="display:none;"></div>
        <div style="display:grid;grid-template-columns:1.2fr 0.8fr;gap:6px;">
          <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">${sc("店名／景點名 *")}<input id="subSpotTitle" type="text" maxlength="80" value="${esc(prefill.title || "")}" placeholder="${sc("例：京都隱藏抹茶甜點店")}" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" /></label>
          <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">${sc("都道府縣")}<input id="subSpotPref" type="text" maxlength="24" value="${esc(initPref)}" placeholder="${sc("例：京都府")}" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" /></label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">${sc("分類")}<select id="subSpotCat" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);">${catOpts}</select></label>
          <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">${sc("你的暱稱／IG（選填）")}<input id="subSpotAuthor" type="text" maxlength="40" placeholder="例：@my_japan_ig" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" /></label>
        </div>
        <label style="display:flex;flex-direction:column;gap:3px;font-weight:700;">
          ${sc("一句推薦理由（選填）")}
          <input id="subSpotNote" type="text" maxlength="260" value="${esc(prefill.note || "")}" placeholder="${sc("例：平日 11 點免排隊、柚子鹽拉麵超強")}" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
        </label>
        <input id="subSpotHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
        <div style="font-size:10.5px;color:var(--muted);">${sc("※ 僅收集公開地標座標與文字，不接受上傳圖片，保護版權與網站速度。")}</div>
        <div id="subSpotTurnstileWrap" class="jpgo-turnstile-wrap">
          <div id="subSpotTurnstile"></div>
          <div id="subSpotTurnstileStatus" class="jpgo-turnstile-status"></div>
        </div>
        <button class="btn btn-primary" id="btnSubSpotSend" type="button" style="min-height:40px;font-weight:800;">${sc("🚀 送出私房景點投稿")}</button>
        <div id="subSpotResult"></div>
      </div>
    `;

    const urlEl = document.getElementById("subSpotUrl");
    const latEl = document.getElementById("subSpotLat");
    const lngEl = document.getElementById("subSpotLng");
    const titleEl = document.getElementById("subSpotTitle");
    const prefEl = document.getElementById("subSpotPref");
    const dupBox = document.getElementById("subSpotDupWarn");
    const outBox = document.getElementById("subSpotResult");
    const tsStatusEl = document.getElementById("subSpotTurnstileStatus");
    const tsCtrl = mountTurnstile(document.getElementById("subSpotTurnstile"), tsStatusEl, "submit_spot");

    function refreshDupBanner() {
      const hit = findNearbyDuplicate(latEl.value, lngEl.value, 50);
      if (!hit) {
        dupBox.style.display = "none";
        dupBox.innerHTML = "";
        return null;
      }
      dupBox.style.display = "block";
      dupBox.innerHTML = `
        <div class="hud-card" style="border-color:var(--warn);background:var(--warn-soft);gap:5px;font-size:12px;">
          <div><strong>⚠️ 地圖 ${hit.meters} 公尺內已收錄「${esc(hit.place.title)}」</strong>（${esc(hit.place.pref)}）</div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <button class="mini-btn" type="button" id="btnSubViewDup">📍 查看該點</button>
            <label style="display:inline-flex;gap:4px;align-items:center;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="subSpotForceDup" /> 確認為同棟不同店，仍要投稿
            </label>
          </div>
        </div>
      `;
      const vBtn = document.getElementById("btnSubViewDup");
      if (vBtn) vBtn.onclick = () => {
        app.closeFeatureModal?.();
        app.focusPlaceById?.(hit.place.id);
      };
      return hit;
    }

    refreshDupBanner();
    latEl.oninput = refreshDupBanner;
    lngEl.oninput = refreshDupBanner;

    const resolveBtn = document.getElementById("btnSubResolve");
    if (resolveBtn) {
      resolveBtn.onclick = async () => {
        const raw = urlEl.value.trim();
        if (!raw) return app.showToast?.("請先貼上 Google Maps 連結或座標");
        resolveBtn.disabled = true;
        resolveBtn.textContent = "解析中...";
        try {
          const hit = await window.JpgoCustomStops?.resolveInputToCoords?.(raw);
          if (!hit || !Number.isFinite(hit.lat) || !Number.isFinite(hit.lng)) {
            app.showToast?.("⚠️ 無法解析座標，請貼上完整網址或緯度, 經度");
          } else {
            latEl.value = hit.lat.toFixed(6);
            lngEl.value = hit.lng.toFixed(6);
            if (!titleEl.value.trim() && hit.name) titleEl.value = hit.name;
            if (!prefEl.value.trim()) prefEl.value = inferPrefFromCoords(hit.lat, hit.lng);
            refreshDupBanner();
            app.showToast?.("✅ 已帶入座標與附近縣市");
          }
        } catch {
          app.showToast?.("⚠️ 解析失敗，請改填緯度／經度");
        } finally {
          resolveBtn.disabled = false;
          resolveBtn.textContent = "🔍 解析";
        }
      };
    }

    const sendBtn = document.getElementById("btnSubSpotSend");
    if (sendBtn) {
      sendBtn.onclick = async () => {
        const title = titleEl.value.trim();
        const lat = Number(latEl.value);
        const lng = Number(lngEl.value);
        if (!title) return app.showToast?.("請填寫店名或景點名稱");
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 46 || lng < 122 || lng > 154) {
          return app.showToast?.("⚠️ 座標必須在日本境內（緯度 20–46，經度 122–154）");
        }
        const dup = findNearbyDuplicate(lat, lng, 50);
        const forceChk = document.getElementById("subSpotForceDup");
        if (dup && !(forceChk && forceChk.checked)) {
          refreshDupBanner();
          return app.showToast?.(`⚠️ 50m 內已有「${dup.place.title}」，請確認是否重複`);
        }

        const turnstileToken = tsCtrl.getToken();
        if (tsCtrl.isEnabled() && !turnstileToken) {
          const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
          if (tsStatusEl) { tsStatusEl.textContent = msg; tsStatusEl.classList.add("is-err"); }
          return app.showToast?.(msg);
        }

        const authorRaw = document.getElementById("subSpotAuthor")?.value?.trim() || "";
        const payload = {
          title,
          pref: prefEl.value.trim() || inferPrefFromCoords(lat, lng),
          cat: document.getElementById("subSpotCat")?.value || "自然風景・公園・展望",
          lat,
          lng,
          url: urlEl.value.trim(),
          note: document.getElementById("subSpotNote")?.value?.trim() || "",
          contributor: authorRaw.startsWith("@") ? "" : authorRaw,
          contributorHandle: authorRaw.startsWith("@") ? authorRaw : "",
          website_hp: document.getElementById("subSpotHp")?.value || "",
          turnstileToken,
        };

        sendBtn.disabled = true;
        sendBtn.textContent = "送出中...";
        try {
          const res = await fetch("/api/submit-spot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (!res.ok || !data?.ok) {
            outBox.innerHTML = `<div style="font-size:12px;color:#e11d48;">⚠️ ${esc(data?.error || "送出失敗，請稍後再試")}</div>`;
            return;
          }
          incSubmitCount();
          if (data.mode === "github_api" && data.issueUrl) {
            outBox.innerHTML = `<div class="hud-gps-pill">✅ 已自動建立投稿單 #${esc(data.issueNumber || "")}！審核後將收錄進全站地圖。<a href="${esc(data.issueUrl)}" target="_blank" rel="noopener noreferrer">查看投稿單 ↗</a></div>`;
          } else if (data.issueUrl) {
            outBox.innerHTML = `<div class="hud-card" style="gap:6px;font-size:12px;">
              <div>✅ 通過日本座標與 50m 重複檢查！目前為免金鑰安全模式，已幫你備好投稿單內容：</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <a class="btn btn-primary" href="${esc(data.issueUrl)}" target="_blank" rel="noopener noreferrer">🚀 前往 GitHub 一鍵送出 ↗</a>
                <button class="btn" type="button" id="btnSubCopyBody">📋 複製投稿內容</button>
              </div>
            </div>`;
            const cBtn = document.getElementById("btnSubCopyBody");
            if (cBtn) cBtn.onclick = () => copyText(`${data.issueTitle}\n\n${data.issueBody}`, "已複製投稿內容");
          }
        } catch {
          outBox.innerHTML = `<div style="font-size:12px;color:#e11d48;">⚠️ 網路錯誤，請稍後再試。</div>`;
        } finally {
          tsCtrl.reset();
          sendBtn.disabled = false;
          sendBtn.textContent = "🚀 送出私房景點投稿";
        }
      };
    }
  }

  function openForCustomStop(placeId) {
    const p = getApp().placeById?.get(Number(placeId));
    if (!p) return openSubmitModal({});
    openSubmitModal({
      title: p.title,
      cat: p.cat,
      lat: p.lat,
      lng: p.lng,
      url: p.url,
      pref: p.pref === "自訂" ? "" : p.pref,
      note: p.note || "",
    });
  }

  // ============================================================
  // 🌍 Phase 2: KV-Ready Public Itinerary Plaza (Zero-Key Graceful Fallback)
  // ============================================================
  function buildCurrentShareUrl() {
    const app = getApp();
    const plan = app.state?.plan;
    if (!plan || !Array.isArray(plan.days) || !plan.days.length || typeof app.encodePlanDays !== "function") return "";
    const encoded = app.encodePlanDays(plan.days);
    const u = new URL(`${location.origin}${location.pathname}`);
    u.searchParams.set("plan", encoded);
    if (plan.title) u.searchParams.set("title", plan.title);
    return u.toString();
  }

  async function openPlazaModal() {
    cleanupTurnstile();
    const app = getApp();
    const modal = app.openFeatureModal?.("plaza");
    if (!modal) return;
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🌍 ${esc(app.t?.("plazaModalTitle") || "旅人公開行程廣場")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" id="plazaModalBody" style="display:flex;flex-direction:column;gap:8px;font-size:12.5px;">
        <div style="color:var(--muted);">${sc("載入中...")}</div>
      </div>
    `;
    const body = document.getElementById("plazaModalBody");
    if (!body) return;
    try {
      const r = await fetch("/api/plaza", { cache: "no-store" });
      const data = await r.json();
      if (!data?.kvConfigured) {
        const shareUrl = buildCurrentShareUrl();
        body.innerHTML = `
          <div class="hud-card" style="gap:6px;line-height:1.5;">
            <div><strong>ℹ️ 雲端行程廣場介面已就緒（待綁定免費 Cloudflare KV）</strong></div>
            <div style="font-size:11.5px;color:var(--muted);">綁定 <code>JPGO_KV</code> 後即可開放全站旅人免登入發布、按讚與抄作業（含防濫用限流與 3 次檢舉自動下架）。你現在就能先用以下 3 招分享與找靈感：</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <button class="btn btn-primary" type="button" id="btnPlazaCopyCur" ${shareUrl ? "" : "disabled"}>🔗 複製目前行程分享連結（免登入即傳朋友）</button>
            <button class="btn" type="button" id="btnPlazaGoSubmit">📍 投稿我的私房景點給全站</button>
            <button class="btn" type="button" id="btnPlazaGoTemplates">📚 瀏覽 10 款達人精選行程模板</button>
          </div>
        `;
        const b1 = document.getElementById("btnPlazaCopyCur");
        if (b1 && shareUrl) b1.onclick = () => copyText(shareUrl, "已複製行程分享連結");
        const b2 = document.getElementById("btnPlazaGoSubmit");
        if (b2) b2.onclick = () => openSubmitModal({});
        const b3 = document.getElementById("btnPlazaGoTemplates");
        if (b3) b3.onclick = () => window.JpgoTemplates?.openModal?.();
        return;
      }

      const items = Array.isArray(data.items) ? data.items : [];
      const cardsHtml = items.length
        ? items.map(it => {
            const href = it.shareQuery ? `${location.pathname}?${it.shareQuery.replace(/^\?/, "")}` : "/";
            return `<div class="hud-card" style="gap:4px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
                <strong>${esc(it.title)}</strong>
                <span style="display:inline-flex;gap:4px;align-items:center;flex-wrap:wrap;">${window.JpgoFieldVerify?.renderPlazaBadgeHtml?.(it.verifiedCount) || ""}<span class="jpgo-badge-pill info">${esc(it.pref || "日本")} · ${esc(it.dayCount)} 天</span></span>
              </div>
              <div style="font-size:11px;color:var(--muted);">${esc(it.stopCount)} 站 · 強度 ${esc(it.pace)} · by ${esc(it.author || "旅人")}</div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:2px;">
                <a class="mini-btn" href="${esc(href)}">📋 套用路線</a>
                <button class="mini-btn" type="button" data-plz-vote="like" data-plz-id="${esc(it.id)}">👍 ${Number(it.likes) || 0}</button>
                <button class="mini-btn" type="button" data-plz-verify="${esc(it.id)}" data-plz-title="${esc(it.title)}">🛡️ ${esc(tr("plazaVerifyBtn", "實地走過"))}</button>
                <button class="mini-btn" type="button" data-plz-vote="report" data-plz-id="${esc(it.id)}">🚩 檢舉</button>
              </div>
            </div>`;
          }).join("")
        : `<div style="color:var(--muted);font-size:12px;">目前還沒有公開行程，搶頭香發布你的日本路線吧！</div>`;

      body.innerHTML = `
        <div class="hud-card" style="gap:6px;">
          <input id="plazaPubAuthor" type="text" maxlength="32" placeholder="你的暱稱（選填，例：東京拉麵控）" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border-strong);background:var(--surface-2);color:var(--text);" />
          <input id="plazaPubHp" type="text" autocomplete="off" tabindex="-1" style="display:none;" aria-hidden="true" />
          <div id="plazaTurnstileWrap" class="jpgo-turnstile-wrap">
            <div id="plazaTurnstile"></div>
            <div id="plazaTurnstileStatus" class="jpgo-turnstile-status"></div>
          </div>
          <button class="btn btn-primary" type="button" id="btnPlazaPublish">🚀 公開分享我目前的行程</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">${cardsHtml}</div>
      `;

      const plazaTsStatusEl = document.getElementById("plazaTurnstileStatus");
      const plazaTsCtrl = mountTurnstile(document.getElementById("plazaTurnstile"), plazaTsStatusEl, "plaza_publish");

      const pubBtn = document.getElementById("btnPlazaPublish");
      if (pubBtn) {
        pubBtn.onclick = async () => {
          const plan = app.state?.plan;
          if (!plan || !plan.days?.length) return app.showToast?.("請先生成或編排一趟行程");
          const turnstileToken = plazaTsCtrl.getToken();
          if (plazaTsCtrl.isEnabled() && !turnstileToken) {
            const msg = tr("turnstileRequired", "⚠️ 請先完成下方人機驗證後再送出");
            if (plazaTsStatusEl) { plazaTsStatusEl.textContent = msg; plazaTsStatusEl.classList.add("is-err"); }
            return app.showToast?.(msg);
          }
          const shareUrl = buildCurrentShareUrl();
          const u = new URL(shareUrl);
          const firstSpot = app.placeById?.get(plan.days[0]?.[0]);
          pubBtn.disabled = true;
          let succeeded = false;
          try {
            const res = await fetch("/api/plaza", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                title: plan.title || `${firstSpot?.pref || "日本"} ${plan.days.length} 日遊`,
                pref: firstSpot?.pref && firstSpot.pref !== "自訂" ? firstSpot.pref : "",
                days: plan.days,
                pace: Number(app.state?.planPace) || 6,
                author: document.getElementById("plazaPubAuthor")?.value?.trim() || "旅人",
                shareQuery: u.search.slice(1),
                website_hp: document.getElementById("plazaPubHp")?.value || "",
                turnstileToken,
              }),
            });
            const out = await res.json();
            if (out?.ok) {
              succeeded = true;
              app.showToast?.("✅ 已發布至公開行程廣場！");
              plazaTsCtrl.destroy();
              openPlazaModal();
            } else {
              app.showToast?.(`⚠️ ${out?.error || "發布失敗"}`);
            }
          } catch {
            app.showToast?.("⚠️ 網路錯誤，請稍後再試。");
          } finally {
            if (!succeeded) {
              pubBtn.disabled = false;
              plazaTsCtrl.reset();
            }
          }
        };
      }

      body.querySelectorAll("[data-plz-verify]").forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute("data-plz-verify");
          const title = btn.getAttribute("data-plz-title") || "";
          if (id) window.JpgoFieldVerify?.openPlazaVerifyModal?.(id, title);
        };
      });

      body.querySelectorAll("[data-plz-vote]").forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute("data-plz-id");
          const action = btn.getAttribute("data-plz-vote");
          const rVote = await fetch("/api/plaza-vote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, action }),
          });
          const vOut = await rVote.json();
          if (vOut?.ok) {
            app.showToast?.(action === "like" ? "👍 已推薦此行程" : "🚩 已送出檢舉");
            openPlazaModal();
          } else {
            app.showToast?.(`⚠️ ${vOut?.error || "操作失敗"}`);
          }
        };
      });
    } catch {
      body.innerHTML = `<div style="color:#e11d48;">⚠️ 無法連線至行程廣場，請稍後再試。</div>`;
    }
  }

  window.JpgoSpotSubmit = {
    openModal: openSubmitModal,
    openForCustomStop,
    findNearbyDuplicate,
    inferPrefFromCoords,
    cleanupTurnstile,
    getTurnstileSiteKey,
  };
  window.JpgoPlaza = {
    openModal: openPlazaModal,
  };
})();
