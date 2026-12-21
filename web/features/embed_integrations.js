// JPGO v44 Feature Module: #38 Embed Iframe Mode & Code Generator, #23 Webcal Live Feed UI, #39 Spot Report UI, #41 Honest Affiliate Helper
(() => {
  "use strict";

  function getApp() {
    return window.JPGO_APP || {};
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

  // ============================================================
  // 🧩 #38 Blogger / KOL Embeddable iframe Mode & Generator
  // ============================================================
  function applyEmbedModeIfRequested() {
    try {
      const params = new URLSearchParams(location.search);
      if (params.get("embed") !== "1") return false;
      const htmlEl = document.documentElement;
      htmlEl.classList.add("jpgo-embed-mode");
      if (params.get("panel") === "0") htmlEl.classList.add("jpgo-embed-map-only");
      const theme = params.get("theme");
      if (theme === "dark" || theme === "light") htmlEl.setAttribute("data-theme", theme);

      if (!document.getElementById("jpgoEmbedBadge")) {
        const badge = document.createElement("a");
        badge.id = "jpgoEmbedBadge";
        badge.className = "jpgo-embed-badge";
        const fullParams = new URLSearchParams(location.search);
        fullParams.delete("embed");
        fullParams.delete("panel");
        const q = fullParams.toString();
        badge.href = `${location.origin}${location.pathname}${q ? `?${q}` : ""}`;
        badge.target = "_blank";
        badge.rel = "noopener noreferrer";
        badge.textContent = "Powered by JPGO · 完整版開啟 ↗";
        document.body.appendChild(badge);
      }
      return true;
    } catch {
      return false;
    }
  }

  const embedGenState = { target: "full", width: "100%", height: "540", mapOnly: false, lang: "zh", theme: "light" };

  function buildEmbedUrl() {
    const app = getApp();
    const base = (typeof location !== "undefined" && /^https?:/i.test(location.origin))
      ? `${location.origin}${location.pathname}`
      : "https://jpgo-japan-map.jl-dev3702.workers.dev/";
    const params = new URLSearchParams();
    params.set("embed", "1");
    params.set("lang", embedGenState.lang || "zh");
    if (embedGenState.theme === "dark") params.set("theme", "dark");
    if (embedGenState.mapOnly) params.set("panel", "0");

    if (embedGenState.target === "plan" && app.state?.plan?.days?.length && app.encodePlanDays) {
      params.set("plan", app.encodePlanDays(app.state.plan.days));
      if (app.state.plan.title) params.set("name", app.state.plan.title);
    } else if (embedGenState.target === "filter") {
      if (app.state?.pref) params.set("pref", app.state.pref);
      if (app.state?.cats?.size === 1) params.set("cat", Array.from(app.state.cats)[0]);
    }
    return `${base}?${params.toString()}`;
  }

  function renderEmbedModal() {
    const app = getApp();
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const url = buildEmbedUrl();
    const code = `<iframe src="${url}" width="${embedGenState.width}" height="${embedGenState.height}" style="border:1px solid #cbd5e1;border-radius:12px;" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🧩 ${esc(app.t?.("embedModalTitle") || "部落客／KOL 嵌入地圖產生器")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div style="font-size:12px;color:var(--muted);">一鍵產生免登入、可直接貼進 WordPress／Medium／Notion／個人網站的互動日本地圖 iframe 嵌入碼。</div>
        <div class="planner-grid">
          <div class="planner-field">
            <label>嵌入內容</label>
            <select id="embTarget">
              <option value="full" ${embedGenState.target === "full" ? "selected" : ""}>🗾 全日本 3,714 地圖</option>
              <option value="filter" ${embedGenState.target === "filter" ? "selected" : ""}>🔎 目前縣市／分類篩選</option>
              <option value="plan" ${embedGenState.target === "plan" ? "selected" : ""}>✨ 目前規劃行程</option>
            </select>
          </div>
          <div class="planner-field">
            <label>語言</label>
            <select id="embLang">
              <option value="zh" ${embedGenState.lang === "zh" ? "selected" : ""}>繁體中文</option>
              <option value="zh-CN" ${embedGenState.lang === "zh-CN" ? "selected" : ""}>简体中文</option>
              <option value="en" ${embedGenState.lang === "en" ? "selected" : ""}>English</option>
              <option value="ja" ${embedGenState.lang === "ja" ? "selected" : ""}>日本語</option>
              <option value="ko" ${embedGenState.lang === "ko" ? "selected" : ""}>한국어</option>
            </select>
          </div>
          <div class="planner-field">
            <label>寬度</label>
            <input id="embW" type="text" value="${esc(embedGenState.width)}" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" />
          </div>
          <div class="planner-field">
            <label>高度 (px)</label>
            <input id="embH" type="text" value="${esc(embedGenState.height)}" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" />
          </div>
        </div>
        <label class="plan-stay-ret-lbl">
          <input type="checkbox" id="embMapOnly" ${embedGenState.mapOnly ? "checked" : ""} />
          <span>僅顯示純淨地圖（隱藏左側面板，適合文章插圖）</span>
        </label>
        <textarea id="embCodeOut" readonly rows="4" style="width:100%;font-family:monospace;font-size:11px;padding:8px;border-radius:9px;border:1px solid var(--border);background:var(--surface-2);color:var(--text);">${esc(code)}</textarea>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-primary" type="button" style="flex:1;font-weight:800;" onclick="window.JpgoEmbed.copyCode()">📋 複製 iframe 嵌入碼</button>
          <a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">👁️ 新分頁預覽 ↗</a>
        </div>
      </div>
    `;

    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onchange = e => { fn(e.target); renderEmbedModal(); }; };
    bind("embTarget", t => { embedGenState.target = t.value; });
    bind("embLang", t => { embedGenState.lang = t.value; });
    bind("embW", t => { embedGenState.width = t.value.trim() || "100%"; });
    bind("embH", t => { embedGenState.height = t.value.trim() || "540"; });
    bind("embMapOnly", t => { embedGenState.mapOnly = Boolean(t.checked); });
  }

  window.JpgoEmbed = {
    applyEmbedModeIfRequested,
    buildEmbedUrl,
    openModal: () => {
      const app = getApp();
      embedGenState.lang = app.getCurrentLang?.() || "zh";
      const modal = app.openFeatureModal?.("embed-gen");
      if (!modal) return;
      modal.id = "jpgoFeatureModalBody";
      renderEmbedModal();
    },
    copyCode: () => {
      const txt = document.getElementById("embCodeOut")?.value || "";
      copyText(txt, "🧩 已複製 iframe 嵌入碼！");
    },
  };

  // ============================================================
  // 🔔 #23 Webcal Live Calendar Subscription (KV-ready + Graceful Fallback)
  // ============================================================
  async function openWebcalModal() {
    const app = getApp();
    const modal = app.openFeatureModal?.("webcal");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    if (!app.state?.plan?.days?.length) {
      modal.innerHTML = `<div class="jpgo-modal-head"><span>🔔 動態日曆訂閱 (webcal://)</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div><div class="jpgo-modal-body"><div style="font-size:13px;color:var(--muted);">請先產生或載入一趟行程，再建立日曆訂閱網址！</div></div>`;
      return;
    }

    modal.innerHTML = `<div class="jpgo-modal-head"><span>🔔 動態日曆訂閱 (webcal://)</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div><div class="jpgo-modal-body"><div style="font-size:12.5px;">⏳ 正在產生行事曆資料與檢查雲端訂閱服務...</div></div>`;

    const built = app.buildPlanIcsContent?.(app.state.plan, app.state.planStartDate, app.state.planIcsIncludeTransit);
    if (!built) return;

    let res = { ok: true, mode: "stateless", kvConfigured: false };
    try {
      const r = await fetch("/api/calendar-feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: app.state.plan.title || "JPGO Japan Trip", icsText: built.icsText }),
      });
      if (r.ok) res = await r.json();
    } catch {}

    if (res.mode === "kv" && res.webcalUrl) {
      modal.innerHTML = `
        <div class="jpgo-modal-head"><span>🔔 動態日曆訂閱已啟用</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div>
        <div class="jpgo-modal-body" style="gap:9px;">
          <div class="hud-gps-pill">✅ Cloudflare KV 已綁定，此訂閱連結保留 180 天！</div>
          <input type="text" readonly value="${esc(res.webcalUrl)}" style="width:100%;padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--surface-2);color:var(--text);font-size:12px;" />
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <a class="btn btn-primary" href="${esc(res.webcalUrl)}" style="flex:1;">🍎 iPhone 直接訂閱</a>
            <button class="btn" type="button" style="flex:1;" onclick="navigator.clipboard?.writeText('${esc(res.feedUrl)}');window.JPGO_APP.showToast?.('已複製 HTTPS 訂閱網址')">📋 複製 HTTPS 連結</button>
          </div>
        </div>
      `;
    } else {
      modal.innerHTML = `
        <div class="jpgo-modal-head"><span>🔔 ${esc(app.t?.("webcalModalTitle") || "日曆訂閱 (webcal://) 與離線匯入")}</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div>
        <div class="jpgo-modal-body" style="gap:10px;">
          <div class="hud-card" style="font-size:12px;line-height:1.55;">
            <div><strong>ℹ️ 雲端即時訂閱狀態：</strong>目前尚未綁定 Cloudflare KV（<code>JPGO_KV</code>），因此自動切換為<strong>零依賴標準 <code>.ics</code> 匯入模式</strong>（功能 100% 完整，包含每一站獨立時段框與 Asia/Tokyo 時區）。</div>
            <div style="color:var(--muted);margin-top:4px;">管理員日後只需建立 <code>JPGO_KV</code> 綁定進 <code>wrangler.jsonc</code>，無須改程式碼即可自動解鎖 <code>webcal://</code> 訂閱！</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-primary" type="button" style="flex:1;font-weight:800;" onclick="window.JPGO_APP.closeFeatureModal();window.exportPlanToIcs?.()">📥 直接下載標準 .ics</button>
            <button class="btn" type="button" style="flex:1;" onclick="window.JPGO_APP.closeFeatureModal();document.getElementById('planIcsGuide')?.classList.add('open')">❓ 查看匯入教學</button>
          </div>
        </div>
      `;
    }
  }

  window.JpgoWebcal = { openModal: openWebcalModal };

  // ============================================================
  // 🚩 #39 Crowd-Sourced Spot Error Report (GitHub Token-ready + Prefill Fallback)
  // ============================================================
  function openReportModal(placeId) {
    const app = getApp();
    const p = app.placeById?.get(Number(placeId));
    if (!p) return;
    const modal = app.openFeatureModal?.("spot-report");
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🚩 ${esc(app.t?.("reportModalTitle") || "回報歇業／資訊有誤")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        <div style="font-size:13px;font-weight:800;">${esc(app.displayPlaceTitle?.(p) || p.title)} <span style="font-size:11px;color:var(--muted);">(${esc(p.pref)})</span></div>
        <div class="planner-field">
          <label>問題類型</label>
          <select id="repReasonSel">
            <option value="closed">🚫 已歇業／永久關閉</option>
            <option value="hours">🕒 營業時間有誤</option>
            <option value="moved">📍 地址或座標搬遷</option>
            <option value="wrong_cat">🏷️ 分類錯誤</option>
            <option value="other">✏️ 其他問題</option>
          </select>
        </div>
        <div class="planner-field">
          <label>補充說明（選填）</label>
          <textarea id="repDetailTxt" rows="3" placeholder="例：現場已改成便利商店、或週二公休..." style="width:100%;padding:7px 9px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12.5px;"></textarea>
        </div>
        <input id="repHp" type="text" style="display:none;" tabindex="-1" autocomplete="off" />
        <button class="btn btn-primary" id="btnRepSubmit" type="button" style="min-height:42px;font-weight:800;">🚩 送出回報</button>
        <div id="repResultBox" style="display:none;"></div>
      </div>
    `;

    const btn = document.getElementById("btnRepSubmit");
    if (btn) {
      btn.onclick = async () => {
        btn.disabled = true;
        const reason = document.getElementById("repReasonSel")?.value || "other";
        const detail = (document.getElementById("repDetailTxt")?.value || "").trim();
        const hp = document.getElementById("repHp")?.value || "";
        let data = null;
        try {
          const r = await fetch("/api/report-spot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              placeId: p.id,
              placeTitle: p.title,
              pref: p.pref,
              reason,
              detail,
              mapsUrl: p.url,
              website_hp: hp,
            }),
          });
          if (r.ok) data = await r.json();
        } catch {}
        btn.disabled = false;
        const out = document.getElementById("repResultBox");
        if (!out) return;
        out.style.display = "block";
        if (data?.mode === "github_api" && data.issueUrl) {
          out.innerHTML = `<div class="hud-gps-pill">✅ 已自動建立 GitHub Issue #${esc(data.issueNumber || "")}！<a href="${esc(data.issueUrl)}" target="_blank" rel="noopener noreferrer">查看回報單 ↗</a></div>`;
        } else if (data?.issueUrl) {
          out.innerHTML = `<div class="hud-card" style="gap:6px;font-size:12px;">
            <div>ℹ️ 目前為免金鑰安全模式，已幫你預填好完整回報單！</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <a class="btn btn-primary" href="${esc(data.issueUrl)}" target="_blank" rel="noopener noreferrer">🚀 前往 GitHub 送出 ↗</a>
              <button class="btn" type="button" id="btnRepCopyBody">📋 複製回報內容</button>
            </div>
          </div>`;
          const cBtn = document.getElementById("btnRepCopyBody");
          if (cBtn) cBtn.onclick = () => copyText(`${data.issueTitle}\n\n${data.issueBody}`, "已複製回報單內容");
        } else {
          out.innerHTML = `<div style="font-size:12px;color:#e11d48;">⚠️ 回報送出失敗，請稍後再試。</div>`;
        }
      };
    }
  }

  window.JpgoSpotReport = { openModal: openReportModal };

  // ============================================================
  // 🎟️ #41 Honest Affiliate Links (Off by default, Zero Tracking Unless Enabled)
  // ============================================================
  function getAffConfig() {
    const cfg = getApp().SITE_CONFIG?.affiliates;
    return cfg && typeof cfg === "object" ? cfg : { enabled: false, klookAid: "", kkdayCid: "", agodaCid: "" };
  }

  function buildPassActionHtml(passObj, roiVerdict) {
    // HONESTY INVARIANT: Never show purchase/affiliate links for unprofitable passes!
    if (!passObj || roiVerdict === "skip") return "";
    const cfg = getAffConfig();
    const query = encodeURIComponent(passObj.nameEn || passObj.nameZh || "Japan JR Pass");
    const isAff = Boolean(cfg.enabled && (cfg.klookAid || cfg.kkdayCid));

    const klookUrl = cfg.enabled && cfg.klookAid
      ? `https://www.klook.com/search/result/?query=${query}&aid=${encodeURIComponent(cfg.klookAid)}`
      : `https://www.klook.com/search/result/?query=${query}`;
    const kkdayUrl = cfg.enabled && cfg.kkdayCid
      ? `https://www.kkday.com/zh-tw/product/productlist?keyword=${query}&cid=${encodeURIComponent(cfg.kkdayCid)}`
      : `https://www.kkday.com/zh-tw/product/productlist?keyword=${query}`;

    return `
      <div class="roi-aff-row">
        <a class="mini-btn" href="${esc(klookUrl)}" target="_blank" rel="noopener noreferrer sponsored">🎫 Klook 查價 ↗</a>
        <a class="mini-btn" href="${esc(kkdayUrl)}" target="_blank" rel="noopener noreferrer sponsored">🎫 KKday 查價 ↗</a>
        ${isAff ? `<span class="roi-aff-note">含合作夥伴分潤（不影響你支付價格，僅推薦划算券種）</span>` : `<span class="roi-aff-note">純比價快捷鍵（無分潤追蹤）</span>`}
      </div>
    `;
  }

  function buildStayActionHtml(stayName, pref) {
    const cfg = getAffConfig();
    const q = encodeURIComponent(`${stayName || ""} ${pref || "Japan"}`.trim());
    const agodaUrl = cfg.enabled && cfg.agodaCid
      ? `https://www.agoda.com/search?textToSearch=${q}&cid=${encodeURIComponent(cfg.agodaCid)}`
      : `https://www.google.com/travel/hotels?q=${q}`;
    return `<a class="mini-btn" href="${esc(agodaUrl)}" target="_blank" rel="noopener noreferrer sponsored">🏨 查房價 ↗</a>`;
  }

  window.JpgoAffiliates = {
    getAffConfig,
    buildPassActionHtml,
    buildStayActionHtml,
  };
})();
