// JPGO v44 Feature Module: #38 Embed Iframe Mode & Code Generator, #23 Webcal Live Feed UI, #39 Spot Report UI, #41 Honest Affiliate Helper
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
        <div style="font-size:12px;color:var(--muted);">${sc("一鍵產生免登入、可直接貼進 WordPress／Medium／Notion／個人網站的互動日本地圖 iframe 嵌入碼。")}</div>
        <div class="planner-grid">
          <div class="planner-field">
            <label>${sc("嵌入內容")}</label>
            <select id="embTarget">
              <option value="full" ${embedGenState.target === "full" ? "selected" : ""}>${sc("🗾 全日本")} ${(app?.PLACES?.length || 3836).toLocaleString()} ${sc("地圖")}</option>
              <option value="filter" ${embedGenState.target === "filter" ? "selected" : ""}>${sc("🔎 目前縣市／分類篩選")}</option>
              <option value="plan" ${embedGenState.target === "plan" ? "selected" : ""}>${sc("✨ 目前規劃行程")}</option>
            </select>
          </div>
          <div class="planner-field">
            <label>${sc("語言")}</label>
            <select id="embLang">
              <option value="zh" ${embedGenState.lang === "zh" ? "selected" : ""}>繁體中文</option>
              <option value="zh-CN" ${embedGenState.lang === "zh-CN" ? "selected" : ""}>简体中文</option>
              <option value="en" ${embedGenState.lang === "en" ? "selected" : ""}>English</option>
              <option value="ja" ${embedGenState.lang === "ja" ? "selected" : ""}>日本語</option>
              <option value="ko" ${embedGenState.lang === "ko" ? "selected" : ""}>한국어</option>
            </select>
          </div>
          <div class="planner-field">
            <label>${sc("寬度")}</label>
            <input id="embW" type="text" value="${esc(embedGenState.width)}" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" />
          </div>
          <div class="planner-field">
            <label>${sc("高度 (px)")}</label>
            <input id="embH" type="text" value="${esc(embedGenState.height)}" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" />
          </div>
        </div>
        <label class="plan-stay-ret-lbl">
          <input type="checkbox" id="embMapOnly" ${embedGenState.mapOnly ? "checked" : ""} />
          <span>${sc("僅顯示純淨地圖（隱藏左側面板，適合文章插圖）")}</span>
        </label>
        <textarea id="embCodeOut" readonly rows="4" style="width:100%;font-family:monospace;font-size:11px;padding:8px;border-radius:9px;border:1px solid var(--border);background:var(--surface-2);color:var(--text);">${esc(code)}</textarea>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-primary" type="button" style="flex:1;font-weight:800;" onclick="window.JpgoEmbed.copyCode()">${sc("📋 複製 iframe 嵌入碼")}</button>
          <a class="btn" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${sc("👁️ 新分頁預覽 ↗")}</a>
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
      modal.innerHTML = `<div class="jpgo-modal-head"><span>${sc("🔔 動態日曆訂閱 (webcal://)")}</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div><div class="jpgo-modal-body"><div style="font-size:13px;color:var(--muted);">${sc("請先產生或載入一趟行程，再建立日曆訂閱網址！")}</div></div>`;
      return;
    }

    modal.innerHTML = `<div class="jpgo-modal-head"><span>${sc("🔔 動態日曆訂閱 (webcal://)")}</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div><div class="jpgo-modal-body"><div style="font-size:12.5px;">${sc("⏳ 正在產生行事曆資料與檢查雲端訂閱服務...")}</div></div>`;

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
        <div class="jpgo-modal-head"><span>${sc("🔔 動態日曆訂閱已啟用")}</span><button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button></div>
        <div class="jpgo-modal-body" style="gap:9px;">
          <div class="hud-gps-pill">${sc("✅ Cloudflare KV 已綁定，此訂閱連結保留 180 天！")}</div>
          <input type="text" readonly value="${esc(res.webcalUrl)}" style="width:100%;padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--surface-2);color:var(--text);font-size:12px;" />
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <a class="btn btn-primary" href="${esc(res.webcalUrl)}" style="flex:1;">${sc("🍎 iPhone 直接訂閱")}</a>
            <button class="btn" type="button" style="flex:1;" onclick="navigator.clipboard?.writeText('${esc(res.feedUrl)}');window.JPGO_APP.showToast?.('${sc("已複製 HTTPS 訂閱網址")}')">${sc("📋 複製 HTTPS 連結")}</button>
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
  // 🎟️ #41 Honest Affiliate Links & 6-OTA Date-Aware Hotel Compare (v47)
  // (Off by default — zero tracking unless SITE_CONFIG.affiliates.enabled = true)
  // ============================================================
  const PREF_OTA_MAP = {
    "東京都": { slug: "tokyo", agoda: "tokyo", ja: "東京都" },
    "京都府": { slug: "kyoto", agoda: "kyoto", ja: "京都府" },
    "大阪府": { slug: "osaka", agoda: "osaka", ja: "大阪府" },
    "北海道": { slug: "hokkaido", agoda: "sapporo", ja: "北海道" },
    "福岡縣": { slug: "fukuoka", agoda: "fukuoka", ja: "福岡県" },
    "沖繩縣": { slug: "okinawa", agoda: "okinawa-main-island", ja: "沖縄県" },
    "愛知縣": { slug: "aichi", agoda: "nagoya", ja: "愛知県" },
    "神奈川縣": { slug: "kanagawa", agoda: "yokohama", ja: "神奈川県" },
    "石川縣": { slug: "ishikawa", agoda: "kanazawa", ja: "石川県" },
    "廣島縣": { slug: "hiroshima", agoda: "hiroshima", ja: "広島県" },
    "宮城縣": { slug: "miyagi", agoda: "sendai", ja: "宮城県" },
    "兵庫縣": { slug: "hyogo", agoda: "kobe", ja: "兵庫県" },
    "奈良縣": { slug: "nara", agoda: "nara", ja: "奈良県" },
    "長野縣": { slug: "nagano", agoda: "nagano", ja: "長野県" },
    "靜岡縣": { slug: "shizuoka", agoda: "shizuoka", ja: "静岡県" },
    "岐阜縣": { slug: "gifu", agoda: "gifu", ja: "岐阜県" },
    "千葉縣": { slug: "chiba", agoda: "chiba", ja: "千葉県" },
    "埼玉縣": { slug: "saitama", agoda: "saitama", ja: "埼玉県" },
    "熊本縣": { slug: "kumamoto", agoda: "kumamoto", ja: "熊本県" },
    "大分縣": { slug: "oita", agoda: "oita", ja: "大分県" },
    "長崎縣": { slug: "nagasaki", agoda: "nagasaki", ja: "長崎県" },
    "鹿兒島縣": { slug: "kagoshima", agoda: "kagoshima", ja: "鹿児島県" },
    "富山縣": { slug: "toyama", agoda: "toyama", ja: "富山県" },
    "福井縣": { slug: "fukui", agoda: "fukui", ja: "福井県" },
    "山梨縣": { slug: "yamanashi", agoda: "kofu", ja: "山梨県" },
    "三重縣": { slug: "mie", agoda: "tsu", ja: "三重県" },
    "滋賀縣": { slug: "shiga", agoda: "otsu", ja: "滋賀県" },
    "和歌山縣": { slug: "wakayama", agoda: "wakayama", ja: "和歌山県" },
    "岡山縣": { slug: "okayama", agoda: "okayama", ja: "岡山県" },
    "鳥取縣": { slug: "tottori", agoda: "tottori", ja: "鳥取県" },
    "島根縣": { slug: "shimane", agoda: "matsue", ja: "島根県" },
    "山口縣": { slug: "yamaguchi", agoda: "yamaguchi", ja: "山口県" },
    "香川縣": { slug: "kagawa", agoda: "takamatsu", ja: "香川県" },
    "愛媛縣": { slug: "ehime", agoda: "matsuyama", ja: "愛媛県" },
    "高知縣": { slug: "kochi", agoda: "kochi", ja: "高知県" },
    "德島縣": { slug: "tokushima", agoda: "tokushima", ja: "徳島県" },
    "青森縣": { slug: "aomori", agoda: "aomori", ja: "青森県" },
    "岩手縣": { slug: "iwate", agoda: "morioka", ja: "岩手県" },
    "秋田縣": { slug: "akita", agoda: "akita", ja: "秋田県" },
    "山形縣": { slug: "yamagata", agoda: "yamagata", ja: "山形県" },
    "福島縣": { slug: "fukushima", agoda: "fukushima", ja: "福島県" },
    "茨城縣": { slug: "ibaraki", agoda: "mito", ja: "茨城県" },
    "栃木縣": { slug: "tochigi", agoda: "utsunomiya", ja: "栃木県" },
    "群馬縣": { slug: "gunma", agoda: "maebashi", ja: "群馬県" },
    "新潟縣": { slug: "niigata", agoda: "niigata", ja: "新潟県" },
    "佐賀縣": { slug: "saga", agoda: "saga", ja: "佐賀県" },
    "宮崎縣": { slug: "miyazaki", agoda: "miyazaki", ja: "宮崎県" },
  };

  function tr(key, vars, fallback) {
    const safeVars = vars && typeof vars === "object" ? vars : undefined;
    const app = getApp();
    if (typeof app.t === "function") {
      const val = app.t(key, safeVars);
      if (val && val !== key) return val;
    }
    let s = fallback || key;
    if (safeVars) {
      for (const [k, v] of Object.entries(safeVars)) s = s.replaceAll(`{${k}}`, String(v));
    }
    return s;
  }

  function getAffConfig() {
    const cfg = getApp().SITE_CONFIG?.affiliates;
    return cfg && typeof cfg === "object"
      ? {
          enabled: Boolean(cfg.enabled),
          klookAid: cfg.klookAid || "",
          kkdayCid: cfg.kkdayCid || "",
          agodaCid: cfg.agodaCid || "",
          bookingAid: cfg.bookingAid || "",
          tripAllianceId: cfg.tripAllianceId || "",
          tripSid: cfg.tripSid || "",
          rakutenAffId: cfg.rakutenAffId || "",
        }
      : {
          enabled: false,
          klookAid: "",
          kkdayCid: "",
          agodaCid: "",
          bookingAid: "",
          tripAllianceId: "",
          tripSid: "",
          rakutenAffId: "",
        };
  }

  function parseIsoUtc(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function formatUtcIso(dt) {
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addDaysIso(iso, delta) {
    const dt = parseIsoUtc(iso) || new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));
    dt.setUTCDate(dt.getUTCDate() + Number(delta || 0));
    return formatUtcIso(dt);
  }

  function computeNights(checkin, checkout) {
    const d1 = parseIsoUtc(checkin);
    const d2 = parseIsoUtc(checkout);
    if (!d1 || !d2) return 1;
    const diff = Math.round((d2.getTime() - d1.getTime()) / 86400000);
    return Math.max(1, Math.min(30, diff));
  }

  function normalizeDatePair(checkin, checkout) {
    const app = getApp();
    const fallbackStart = parseIsoUtc(app.state?.planStartDate)
      ? app.state.planStartDate
      : addDaysIso(formatUtcIso(new Date()), 1);
    const ci = parseIsoUtc(checkin) ? String(checkin).trim() : fallbackStart;
    const d1 = parseIsoUtc(ci);
    const d2 = parseIsoUtc(checkout);
    let co = d2 && d2.getTime() > d1.getTime() ? String(checkout).trim() : addDaysIso(ci, 1);
    const nights = computeNights(ci, co);
    if (nights === 30 && Math.round((parseIsoUtc(co).getTime() - d1.getTime()) / 86400000) > 30) {
      co = addDaysIso(ci, 30);
    }
    return { ci, co, nights };
  }

  function shortDateLabel(ci, co) {
    const p1 = String(ci).split("-");
    const p2 = String(co).split("-");
    if (p1.length !== 3 || p2.length !== 3) return `${ci}–${co}`;
    return `${Number(p1[1])}/${Number(p1[2])}–${Number(p2[1])}/${Number(p2[2])}`;
  }

  function findPrefMetaByKey(raw) {
    if (!raw) return null;
    const key = String(raw).trim();
    if (PREF_OTA_MAP[key]) return PREF_OTA_MAP[key];
    for (const meta of Object.values(PREF_OTA_MAP)) {
      if (meta.ja === key || meta.slug === key.toLowerCase()) return meta;
    }
    return null;
  }

  function resolvePrefMeta(pref, lat, lng, fallbackPref) {
    const direct = findPrefMetaByKey(pref);
    if (direct) return direct;
    const app = getApp();
    const nLat = Number(lat), nLng = Number(lng);
    if (Number.isFinite(nLat) && Number.isFinite(nLng) && Array.isArray(app.PLACES) && app.PLACES.length && typeof app.haversineKm === "function") {
      let best = null;
      let bestKm = Infinity;
      for (let i = 0; i < app.PLACES.length; i++) {
        const pl = app.PLACES[i];
        if (!pl || !pl.pref) continue;
        const km = app.haversineKm(nLat, nLng, pl.lat, pl.lng);
        if (km < bestKm) { bestKm = km; best = pl; }
      }
      if (best) {
        const nearestMeta = findPrefMetaByKey(best.pref);
        if (nearestMeta) return nearestMeta;
      }
    }
    return findPrefMetaByKey(fallbackPref) || PREF_OTA_MAP["東京都"];
  }

  function isHotelPlace(p) {
    if (!p) return false;
    if (p.cat === "溫泉・住宿飯店") return true;
    return /ホテル|旅館|飯店|民宿|温泉宿|宿|hotel|ryokan|resort|inn|hostel|dormy|toyoko|apa\b|villa/i.test(`${p.title || ""} ${p.ja || ""}`);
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

  function buildHotelLinks(opts = {}) {
    const cfg = getAffConfig();
    const app = getApp();
    const lang = (typeof app.getCurrentLang === "function" ? app.getCurrentLang() : "zh") || "zh";
    const googleHl = { zh: "zh-TW", "zh-CN": "zh-CN", en: "en", ja: "ja", ko: "ko" }[lang] || "zh-TW";
    const bkLang = { zh: "zh-tw", "zh-CN": "zh-cn", en: "en-gb", ja: "ja", ko: "ko" }[lang] || "zh-tw";
    const agLang = { zh: "zh-tw", "zh-CN": "zh-cn", en: "en-us", ja: "ja-jp", ko: "ko-kr" }[lang] || "zh-tw";
    const tripSub = { zh: "tw", "zh-CN": "cn", en: "www", ja: "jp", ko: "kr" }[lang] || "tw";

    const { ci, co, nights } = normalizeDatePair(opts.checkin, opts.checkout);
    const adults = Math.max(1, Math.min(8, Number(opts.adults) || 2));
    const prefMeta = resolvePrefMeta(opts.pref, opts.lat, opts.lng, opts.fallbackPref);

    const displayName = String(opts.jaName || opts.name || "").trim();
    const prefJa = prefMeta.ja;
    const rawPref = String(opts.pref || "").trim();
    const hasPref = Boolean(
      displayName && (displayName.includes(prefJa) || (rawPref && displayName.includes(rawPref)))
    );
    const query = displayName ? (hasPref ? displayName : `${displayName} ${prefJa}`) : prefJa;
    const qEnc = encodeURIComponent(query);

    const [y1, m1, d1] = ci.split("-").map(n => Number(n));
    const [y2, m2, d2] = co.split("-").map(n => Number(n));

    const googleUrl = `https://www.google.com/travel/search?q=${qEnc}&hl=${googleHl}`;
    const bookingUrl = `https://www.booking.com/searchresults.${bkLang}.html?ss=${qEnc}&checkin=${ci}&checkout=${co}&group_adults=${adults}&no_rooms=1${cfg.enabled && cfg.bookingAid ? `&aid=${encodeURIComponent(cfg.bookingAid)}` : ""}`;
    const agodaUrl = `https://www.agoda.com/${agLang}/city/${prefMeta.agoda}-jp.html?checkIn=${ci}&los=${nights}&rooms=1&adults=${adults}&textToSearch=${qEnc}${cfg.enabled && cfg.agodaCid ? `&cid=${encodeURIComponent(cfg.agodaCid)}` : ""}`;
    const rakutenRaw = `https://kw.travel.rakuten.co.jp/keyword/Search.do?charset=utf-8&f_query=${qEnc}&f_nen1=${y1}&f_tuki1=${m1}&f_hi1=${d1}&f_nen2=${y2}&f_tuki2=${m2}&f_hi2=${d2}&f_heya_su=1&f_otona_su=${adults}`;
    const rakutenUrl = cfg.enabled && cfg.rakutenAffId
      ? `https://hb.afl.rakuten.co.jp/hgc/${encodeURIComponent(cfg.rakutenAffId)}/?pc=${encodeURIComponent(rakutenRaw)}`
      : rakutenRaw;
    const jalanUrl = `https://www.jalan.net/ikisaki/map/${prefMeta.slug}/?stayYear=${y1}&stayMonth=${m1}&stayDay=${d1}&stayCount=${nights}&roomCount=1&adultNum=${adults}`;
    const tripUrl = `https://${tripSub}.trip.com/hotels/list?searchWord=${qEnc}&checkin=${ci}&checkout=${co}&adult=${adults}&crn=1${cfg.enabled && cfg.tripAllianceId ? `&Allianceid=${encodeURIComponent(cfg.tripAllianceId)}${cfg.tripSid ? `&SID=${encodeURIComponent(cfg.tripSid)}` : ""}` : ""}`;

    const isAff = Boolean(cfg.enabled && (cfg.agodaCid || cfg.bookingAid || cfg.tripAllianceId || cfg.rakutenAffId));

    const links = [
      { key: "google", label: lang === "en" ? "🔍 Google Hotels" : lang === "ja" ? "🔍 Google 比較" : lang === "ko" ? "🔍 Google 호텔" : lang === "zh-CN" ? "🔍 Google 比价" : "🔍 Google 比價", url: googleUrl },
      { key: "booking", label: "📘 Booking.com", url: bookingUrl },
      { key: "agoda", label: "🔴 Agoda", url: agodaUrl },
      { key: "rakuten", label: lang === "en" ? "♨️ Rakuten Travel" : lang === "ja" ? "♨️ 楽天トラベル" : lang === "ko" ? "♨️ 라쿠텐 트래블" : lang === "zh-CN" ? "♨️ 乐天旅游" : "♨️ 樂天旅遊", url: rakutenUrl },
      { key: "jalan", label: "🏮 じゃらん Jalan", url: jalanUrl },
      { key: "trip", label: "✈️ Trip.com", url: tripUrl },
    ];

    return {
      links,
      checkin: ci,
      checkout: co,
      nights,
      adults,
      prefMeta,
      copyQuery: displayName || prefJa,
      isAff,
    };
  }

  function buildHotelCompareDrawerHtml(opts = {}) {
    const res = buildHotelLinks(opts);
    const datesShort = shortDateLabel(res.checkin, res.checkout);
    const mode = opts.mode === "place" ? "place" : "night";
    const sumKey = mode === "place" ? "hotelComparePlaceToggle" : "hotelCompareToggle";
    const sumText = tr(sumKey, { dates: datesShort }, mode === "place" ? `🏨 查此住宿房價 (${datesShort}) ▾` : `🏨 查這晚房價 (${datesShort}) ▾`);
    const adultOpts = [1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${n === res.adults ? "selected" : ""}>${n}</option>`).join("");
    const linksHtml = res.links.map(l =>
      `<a class="hotel-ota-btn" data-ota-key="${esc(l.key)}" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer sponsored">${esc(l.label)} ↗</a>`
    ).join("");
    const noteText = res.isAff
      ? tr("hotelCompareAffNote", undefined, "含合作夥伴分潤（不影響你支付價格）")
      : tr("hotelComparePureNote", undefined, "純比價快捷鍵（無分潤追蹤）");
    const jalanHint = tr("hotelCompareJalanHint", undefined, "※ じゃらん點開為該縣市日期清單，可按上方「複製名稱」貼上搜尋");

    return `<details class="hotel-compare-details" onclick="event.stopPropagation()" data-mode="${esc(mode)}" data-hotel-name="${esc(opts.name || "")}" data-hotel-ja="${esc(opts.jaName || "")}" data-hotel-pref="${esc(opts.pref || "")}" data-hotel-lat="${opts.lat != null && Number.isFinite(Number(opts.lat)) ? esc(opts.lat) : ""}" data-hotel-lng="${opts.lng != null && Number.isFinite(Number(opts.lng)) ? esc(opts.lng) : ""}" data-hotel-fallback-pref="${esc(opts.fallbackPref || "")}">
      <summary class="hotel-compare-sum"><span class="hotel-cmp-sum-txt">${esc(sumText)}</span></summary>
      <div class="hotel-compare-body">
        <div class="hotel-cmp-controls">
          <label class="hotel-cmp-field"><span>${esc(tr("hotelCompareCheckin", undefined, "入住"))}</span><input type="date" class="hotel-cmp-ci" value="${esc(res.checkin)}" /></label>
          <label class="hotel-cmp-field"><span>${esc(tr("hotelCompareCheckout", undefined, "退房"))}</span><input type="date" class="hotel-cmp-co" value="${esc(res.checkout)}" /></label>
          <label class="hotel-cmp-field hotel-cmp-field-num"><span>${esc(tr("hotelCompareAdults", undefined, "人數"))}</span><select class="hotel-cmp-adults">${adultOpts}</select></label>
          <button type="button" class="mini-btn hotel-cmp-copy" data-copy-text="${esc(res.copyQuery)}">${esc(tr("hotelCompareCopyBtn", undefined, "📋 複製名稱"))}</button>
        </div>
        <div class="hotel-compare-grid">${linksHtml}</div>
        <div class="hotel-cmp-hint">${esc(jalanHint)}</div>
        <div class="hotel-cmp-note">${esc(noteText)}</div>
      </div>
    </details>`;
  }

  if (typeof document !== "undefined" && !window.__jpgoHotelCmpBound) {
    window.__jpgoHotelCmpBound = true;
    document.addEventListener("change", e => {
      const target = e.target;
      if (!target || !target.matches?.(".hotel-cmp-ci, .hotel-cmp-co, .hotel-cmp-adults")) return;
      const details = target.closest?.(".hotel-compare-details");
      if (!details) return;
      e.stopPropagation();
      const ciEl = details.querySelector(".hotel-cmp-ci");
      const coEl = details.querySelector(".hotel-cmp-co");
      const adEl = details.querySelector(".hotel-cmp-adults");
      const { ci, co } = normalizeDatePair(ciEl?.value, coEl?.value);
      if (ciEl && ciEl.value !== ci) ciEl.value = ci;
      if (coEl && coEl.value !== co) coEl.value = co;
      const res = buildHotelLinks({
        name: details.dataset.hotelName || "",
        jaName: details.dataset.hotelJa || "",
        pref: details.dataset.hotelPref || "",
        lat: details.dataset.hotelLat !== "" ? Number(details.dataset.hotelLat) : undefined,
        lng: details.dataset.hotelLng !== "" ? Number(details.dataset.hotelLng) : undefined,
        fallbackPref: details.dataset.hotelFallbackPref || "",
        checkin: ci,
        checkout: co,
        adults: Number(adEl?.value) || 2,
      });
      res.links.forEach(l => {
        const a = details.querySelector(`.hotel-ota-btn[data-ota-key="${l.key}"]`);
        if (a) a.setAttribute("href", l.url);
      });
      const sumTxtEl = details.querySelector(".hotel-cmp-sum-txt");
      if (sumTxtEl) {
        const datesShort = shortDateLabel(res.checkin, res.checkout);
        const mode = details.dataset.mode === "place" ? "place" : "night";
        const sumKey = mode === "place" ? "hotelComparePlaceToggle" : "hotelCompareToggle";
        sumTxtEl.textContent = tr(sumKey, { dates: datesShort }, mode === "place" ? `🏨 查此住宿房價 (${datesShort}) ▾` : `🏨 查這晚房價 (${datesShort}) ▾`);
      }
    });
    document.addEventListener("click", e => {
      const btn = e.target?.closest?.(".hotel-cmp-copy");
      if (!btn) return;
      e.stopPropagation();
      const q = btn.getAttribute("data-copy-text") || "";
      if (q) copyText(q, tr("hotelCompareCopyBtn", undefined, "📋 複製名稱") + ": " + q);
    });
  }

  function buildStayActionHtml(stayName, pref, opts = {}) {
    return buildHotelCompareDrawerHtml({ ...opts, name: stayName, pref });
  }

  window.JpgoAffiliates = {
    getAffConfig,
    buildPassActionHtml,
    buildStayActionHtml,
    buildHotelLinks,
    buildHotelCompareDrawerHtml,
    isHotelPlace,
    PREF_OTA_MAP,
  };
})();
