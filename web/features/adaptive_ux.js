// JPGO v67 Feature Module: Journey-Phase Adaptive Home, Universal "我想要…" Command Bar (Ctrl/Cmd+K) & Contextual Smart Cards
(() => {
  "use strict";

  const CMD_RECENT_KEY = "jpgo_cmd_recent_v1";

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

  function fallbackJstIso() {
    const jst = new Date(Date.now() + 9 * 3600 * 1000);
    return `${jst.getUTCFullYear()}-${String(jst.getUTCMonth() + 1).padStart(2, "0")}-${String(jst.getUTCDate()).padStart(2, "0")}`;
  }

  function fallbackDiffIsoDays(isoA, isoB) {
    const ma = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoA || ""));
    const mb = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoB || ""));
    if (!ma || !mb) return null;
    const ua = Date.UTC(Number(ma[1]), Number(ma[2]) - 1, Number(ma[3]));
    const ub = Date.UTC(Number(mb[1]), Number(mb[2]) - 1, Number(mb[3]));
    return Math.round((ua - ub) / 86400000);
  }

  function fmtHHMM(min) {
    const m = Math.max(0, Math.min(1439, Math.round(Number(min) || 0)));
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  function estTripKm(plan) {
    const app = getApp();
    let total = 0;
    if (!plan?.days?.length) return 0;
    plan.days.forEach((dayIds, idx) => {
      const m = app.planDayMetrics?.get?.(idx);
      if (m && Number.isFinite(m.totalKm)) {
        total += m.totalKm;
        return;
      }
      const stops = (dayIds || []).map(id => app.placeById?.get?.(id)).filter(Boolean);
      for (let i = 1; i < stops.length; i++) {
        const a = stops[i - 1];
        const b = stops[i];
        if (typeof app.haversineKm === "function") {
          total += app.haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.25;
        }
      }
    });
    return Math.round(total * 10) / 10;
  }

  // ============================================================
  // 1. Journey-Phase Adaptive Home (empty / pre / live / post)
  // ============================================================
  let previewPhaseOverride = null;

  function detectPhase(plan, startDateIso, nowIsoOverride) {
    const hasPlan = Boolean(plan && Array.isArray(plan.days) && plan.days.length > 0);
    if (!hasPlan) {
      return { phase: "empty", dayOffset: null, daysLeft: null, totalDays: 0, activeDayIdx: -1 };
    }
    const nDays = plan.days.length;
    if (previewPhaseOverride === "pre" || previewPhaseOverride === "live" || previewPhaseOverride === "post") {
      return {
        phase: previewPhaseOverride,
        dayOffset: previewPhaseOverride === "live" ? 0 : (previewPhaseOverride === "post" ? nDays : -3),
        daysLeft: previewPhaseOverride === "pre" ? 3 : 0,
        totalDays: nDays,
        activeDayIdx: previewPhaseOverride === "post" ? nDays - 1 : 0,
        isPreview: true,
      };
    }
    const jst = window.JpgoTodayMode?.getJapanNowIso?.() || { iso: fallbackJstIso(), nowMin: 0 };
    const todayIso = nowIsoOverride || jst.iso;
    const diffFn = window.JpgoTodayMode?.diffIsoDays || fallbackDiffIsoDays;
    const dayOffset = diffFn(todayIso, startDateIso || "");

    if (dayOffset !== null && dayOffset >= 0 && dayOffset < nDays) {
      return { phase: "live", dayOffset, daysLeft: 0, totalDays: nDays, activeDayIdx: dayOffset };
    }
    if (dayOffset !== null && dayOffset >= nDays) {
      return { phase: "post", dayOffset, daysLeft: 0, totalDays: nDays, activeDayIdx: nDays - 1 };
    }
    return {
      phase: "pre",
      dayOffset,
      daysLeft: dayOffset !== null ? -dayOffset : null,
      totalDays: nDays,
      activeDayIdx: 0,
    };
  }

  function setPreviewPhase(phaseOrNull) {
    if (phaseOrNull === "pre" || phaseOrNull === "live" || phaseOrNull === "post" || phaseOrNull === "empty") {
      previewPhaseOverride = phaseOrNull;
    } else {
      previewPhaseOverride = null;
    }
  }

  function getPreviewPhase() {
    return previewPhaseOverride;
  }

  function buildHomeHtml(opts = {}) {
    const app = getApp();
    const state = app.state || {};
    const plan = state.plan;
    const startDate = state.planStartDate || "";
    const chooserHtml = typeof opts.buildStarterChooserHtml === "function" ? opts.buildStarterChooserHtml() : "";
    const info = detectPhase(plan, startDate);

    if (info.phase === "empty") {
      return `
        <div class="phase-home-card phase-empty" id="jpgoPhaseHome" data-phase="empty">
          <div class="phase-home-head">
            <span class="phase-home-badge">${esc(tr("phaseEmptyBadge", "✨ 步驟 1 · 開啟你的日本之旅"))}</span>
            <button class="mini-btn phase-cmd-chip" type="button" onclick="window.JpgoCommandBar?.open?.()">${esc(tr("cmdBarShortLabel", "⚡ 我想要…"))}</button>
          </div>
          <button class="planner-hero-cta" id="btnHeroStartPlanner" type="button" onclick="togglePaceModeChooser()">
            <span class="planner-hero-cta-main">${esc(tr("heroPlannerCtaMain", "✨ 點我一鍵自動規劃日本行程 →"))}</span>
            <span class="planner-hero-cta-sub">${esc(tr("heroPlannerCtaSub", "👆 還沒挑點？立即選擇旅遊強度模式（套票／自駕皆支援）"))}</span>
          </button>
          <div class="quick-fun-row">
            <button class="btn" type="button" onclick="window.jpgoRunLazy?.(['poster_qr.js','quiz_wrapped.js'], () => window.JpgoQuiz?.openModal?.())">${esc(tr("btnOpenQuiz", "🧪 人格測驗"))}</button>
            <button class="btn" type="button" onclick="window.JpgoDice?.openModal?.()">${esc(tr("btnDiceBox", "🎲 盲盒抽點"))}</button>
            <button class="btn" type="button" onclick="window.jpgoRunLazy?.(['poster_qr.js','quiz_wrapped.js'], () => window.JpgoWrapped?.openModal?.())">${esc(tr("btnOpenWrapped", "🎁 年度回顧"))}</button>
          </div>
          <div class="quick-fun-row" style="grid-template-columns:1fr 1fr;">
            <button class="btn" type="button" onclick="window.JpgoTemplates?.openModal?.()">${esc(tr("btnTemplates", "📚 達人模板"))}</button>
            <button class="btn" type="button" onclick="window.JpgoImport?.openModal?.()">${esc(tr("btnImportTools", "📥 匯入CSV/IG"))}</button>
          </div>
          ${chooserHtml}
        </div>
      `;
    }

    const nDays = plan.days.length;
    const allIds = plan.days.flat();
    const totalStops = allIds.length;
    const planTitle = plan.title || tr("subTabPlanner", "✨ 自動規劃");

    if (info.phase === "pre") {
      let healthScore = 100;
      try {
        const rep = window.JpgoHealth?.analyze?.();
        if (rep && Number.isFinite(rep.score)) healthScore = rep.score;
      } catch {}
      const healthTone = healthScore >= 85 ? "is-ok" : (healthScore >= 65 ? "is-warn" : "is-danger");

      let ticketCount = 0;
      try { ticketCount = Number(window.JpgoWallet?.getCount?.() || 0); } catch {}

      let noteCount = 0;
      try {
        const exported = window.JpgoStopNotes?.exportNotesForPlan?.(plan.days, state.planStopNotes);
        noteCount = exported && typeof exported === "object" ? Object.keys(exported).length : 0;
      } catch {}

      const badge = info.daysLeft !== null
        ? tr("phasePreCountdown", "🗓️ 行前整備 · 倒數 D-{n}", { n: info.daysLeft })
        : tr("phasePreBadge", "🗓️ 行前整備看板");

      return `
        <div class="phase-home-card phase-pre" id="jpgoPhaseHome" data-phase="pre">
          <div class="phase-home-head">
            <span class="phase-home-badge">${esc(badge)}</span>
            <button class="mini-btn phase-cmd-chip" type="button" onclick="window.JpgoCommandBar?.open?.()">${esc(tr("cmdBarShortLabel", "⚡ 我想要…"))}</button>
          </div>
          <div class="phase-home-title">${esc(planTitle)}</div>
          <div class="phase-home-meta">${esc(tr("phasePreMeta", "{days} 天 · {stops} 站{date}", { days: nDays, stops: totalStops, date: startDate ? ` · ${startDate}` : "" }))}</div>
          <div class="phase-readiness-strip">
            <button class="phase-ready-chip ${healthTone}" type="button" onclick="window.JpgoHealth?.openModal?.()">
              <span class="phase-ready-val">🩺 ${healthScore}</span>
              <span class="phase-ready-lbl">${esc(tr("phaseChipHealth", "健檢分"))}</span>
            </button>
            <button class="phase-ready-chip" type="button" onclick="window.JpgoWallet?.openModal?.('vault')">
              <span class="phase-ready-val">🎫 ${ticketCount}</span>
              <span class="phase-ready-lbl">${esc(tr("phaseChipTickets", "離線票券"))}</span>
            </button>
            <button class="phase-ready-chip" type="button" onclick="window.JpgoStopNotes?.openAllNotesModal?.()">
              <span class="phase-ready-val">📝 ${noteCount}</span>
              <span class="phase-ready-lbl">${esc(tr("phaseChipNotes", "每站筆記"))}</span>
            </button>
          </div>
          <button class="plan-resume-draft-btn phase-primary-cta" id="btnResumePlanDraft" type="button" onclick="resumeSavedPlanDraft()">
            ${esc(tr("phasePreResumeBtn", "📋 繼續編輯行程 →"))}
          </button>
          <div class="phase-action-grid">
            <button class="btn" type="button" onclick="window.JpgoHealth?.openModal?.()">${esc(tr("btnOpenHealthCheck", "🩺 行程健檢"))}</button>
            <button class="btn" type="button" onclick="window.jpgoRunLazy?.('packing_print_budget.js', () => window.JpgoPacking?.openModal?.())">${esc(tr("btnOpenPacking", "🧳 行李清單"))}</button>
            <button class="btn" type="button" onclick="window.JpgoWallet?.openModal?.('vault')">${esc(tr("btnOpenWallet", "🎫 票券保險箱"))}</button>
            <button class="btn" type="button" onclick="window.JpgoCollabRoom?.openModal?.()">${esc(tr("btnOpenCollabRoom", "🗳️ 旅伴投票共編"))}</button>
          </div>
          <button class="phase-sub-link" type="button" onclick="togglePaceModeChooser()">${esc(tr("phaseNewTripToggle", "✨ 另選旅遊模式／開新行程"))}</button>
          ${chooserHtml}
        </div>
      `;
    }

    if (info.phase === "live") {
      const activeIdx = info.activeDayIdx;
      const todayStops = (plan.days[activeIdx] || []).map(id => app.placeById?.get?.(id)).filter(Boolean);
      const visited = app.userState?.visited || new Set();
      const visitedCount = todayStops.filter(p => visited.has(p.id)).length;
      const pct = todayStops.length ? Math.round((visitedCount / todayStops.length) * 100) : 0;

      let nextIdx = -1;
      for (let i = 0; i < todayStops.length; i++) {
        if (!visited.has(todayStops[i].id)) { nextIdx = i; break; }
      }
      const nextStop = nextIdx >= 0 ? todayStops[nextIdx] : null;
      let sched = { stopEvents: [] };
      try {
        if (typeof app.scheduleDayEvents === "function") sched = app.scheduleDayEvents(plan, activeIdx) || { stopEvents: [] };
      } catch {}
      const nextEv = nextIdx >= 0 ? sched.stopEvents?.[nextIdx] : null;
      const jstNow = window.JpgoTodayMode?.getJapanNowIso?.() || { iso: fallbackJstIso(), nowMin: 0 };
      let timeTxt = "";
      if (nextEv) {
        timeTxt = `🕒 ${fmtHHMM(nextEv.startMin)}–${fmtHHMM(nextEv.endMin)}`;
        if (jstNow.nowMin < nextEv.startMin) {
          const diff = nextEv.startMin - jstNow.nowMin;
          timeTxt += diff >= 60 ? ` (T-${Math.floor(diff / 60)}h${diff % 60}m)` : ` (T-${diff}m)`;
        }
      }
      const nextTitle = nextStop ? (app.displayPlaceTitle ? app.displayPlaceTitle(nextStop) : nextStop.title) : "";
      const navUrl = nextStop ? (nextStop.url || `https://www.google.com/maps/search/?api=1&query=${nextStop.lat},${nextStop.lng}`) : "";
      let dayTicketCount = 0;
      try { dayTicketCount = Number(window.JpgoWallet?.getCountForDay?.(activeIdx) || 0); } catch {}

      return `
        <div class="phase-home-card phase-live" id="jpgoPhaseHome" data-phase="live">
          <div class="phase-home-head">
            <span class="phase-home-badge is-live"><span class="phase-live-dot" aria-hidden="true"></span>${esc(tr("phaseLiveBadge", "旅途中 · 今日模式 Day {d}/{t}", { d: activeIdx + 1, t: nDays }))}</span>
            <span class="phase-prog-pill">${visitedCount}/${todayStops.length}</span>
          </div>
          <div class="phase-progress-bar"><div class="phase-progress-fill" style="width:${pct}%;"></div></div>
          ${nextStop ? `
            <div class="phase-spotlight">
              <div class="phase-spotlight-lbl">${esc(tr("todayModeNextLabel", "下一站"))} · ${esc(tr("todayModeRemaining", "剩 {n} 站", { n: todayStops.length - visitedCount }))}</div>
              <div class="phase-spotlight-title">${esc(nextTitle)}</div>
              ${timeTxt ? `<div class="phase-spotlight-time">${esc(timeTxt)}</div>` : ""}
            </div>
            <div class="phase-hero-row">
              <a class="btn btn-primary" href="${esc(navUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("todayModeNavBtn", "🧭 導航下一站"))} ↗</a>
              <button class="btn phase-hud-btn" type="button" onclick="window.JpgoLiveHud?.open?.()">${esc(tr("phaseLiveHudBtn", "🚨 現場救火 HUD"))}</button>
            </div>
          ` : `
            <div class="phase-spotlight is-done">${esc(tr("todayModeAllDone", "🎉 今日全部站點已制霸！"))}</div>
            <div class="phase-hero-row">
              <button class="btn phase-hud-btn" type="button" style="grid-column:span 2;" onclick="window.JpgoLiveHud?.open?.()">${esc(tr("phaseLiveHudBtn", "🚨 現場救火 HUD"))}</button>
            </div>
          `}
          <div class="phase-action-grid">
            <button class="btn" type="button" ${nextStop ? `onclick="window.JpgoTodayMode?.checkInStop?.(${nextStop.id}); window.JPGO_APP?.renderTripList?.();"` : "disabled"}>${esc(tr("todayModeCheckinBtn", "✅ 打卡這站"))}</button>
            <button class="btn" type="button" onclick="window.JpgoWallet?.openModal?.('vault', ${activeIdx})">${esc(tr("phaseLiveTicketsBtn", "🎫 今日票券"))}${dayTicketCount > 0 ? ` (${dayTicketCount})` : ""}</button>
            <button class="btn" type="button" ${nextStop ? `onclick="window.JpgoTodayMode?.delayToday?.(${activeIdx}, 30); window.JPGO_APP?.renderTripList?.();"` : "disabled"}>${esc(tr("todayDelay30Btn", "⏱️ 我晚了 30 分"))}</button>
            <button class="btn" id="btnResumePlanDraft" type="button" onclick="window.JpgoTodayMode?.focusDay?.(${activeIdx}); resumeSavedPlanDraft();">${esc(tr("phaseLiveFullPlanBtn", "📋 今日完整行程"))}</button>
          </div>
          <button class="phase-sub-link" type="button" onclick="togglePaceModeChooser()">${esc(tr("phaseNewTripToggle", "✨ 另選旅遊模式／開新行程"))}</button>
          ${chooserHtml}
        </div>
      `;
    }

    // Phase: post (行後＝回顧分享)
    const visited = app.userState?.visited || new Set();
    const visitedInPlan = allIds.filter(id => visited.has(id)).length;
    const km = estTripKm(plan);
    return `
      <div class="phase-home-card phase-post" id="jpgoPhaseHome" data-phase="post">
        <div class="phase-home-head">
          <span class="phase-home-badge">${esc(tr("phasePostBadge", "🎉 旅程圓滿完成 · 回顧與分享"))}</span>
          <button class="mini-btn phase-cmd-chip" type="button" onclick="window.JpgoCommandBar?.open?.()">${esc(tr("cmdBarShortLabel", "⚡ 我想要…"))}</button>
        </div>
        <div class="phase-home-title">${esc(planTitle)}</div>
        <div class="phase-home-meta">${esc(tr("phasePostMeta", "{days} 天 · {stops} 站 · {done}/{stops} 打卡 · ~{km} km", { days: nDays, stops: totalStops, done: visitedInPlan, km }))}</div>
        <button class="btn btn-primary phase-primary-cta" type="button" onclick="window.jpgoRunLazy?.('poster_qr.js', () => window.JpgoPoster?.openPlanPosterModal?.())">
          ${esc(tr("phasePostPosterBtn", "🃏 生成 IG 限動戰報海報"))}
        </button>
        <div class="phase-action-grid">
          <button class="btn" type="button" onclick="window.jpgoRunLazy?.(['poster_qr.js','photo_replay_badges.js'], () => window.JpgoRouteReplay?.openModal?.())">${esc(tr("btnOpenRouteReplay", "🎬 路線回放"))}</button>
          <button class="btn" type="button" onclick="window.jpgoRunLazy?.('photo_replay_badges.js', () => window.JpgoPhotoExif?.openModal?.())">${esc(tr("btnOpenPhotoExif", "📷 照片對行程"))}</button>
          <button class="btn" type="button" onclick="window.jpgoRunLazy?.(['poster_qr.js','quiz_wrapped.js'], () => window.JpgoWrapped?.openModal?.())">${esc(tr("btnOpenWrapped", "🎁 年度回顧"))}</button>
          <button class="btn" type="button" onclick="window.jpgoRunLazy?.('community_submit.js', () => window.JpgoPlaza?.openModal?.())">${esc(tr("btnOpenPlaza", "🌍 行程廣場"))}</button>
        </div>
        <div class="phase-post-foot">
          <button class="phase-sub-link" id="btnResumePlanDraft" type="button" onclick="resumeSavedPlanDraft()">${esc(tr("phasePostViewPlanBtn", "📋 查看原行程"))}</button>
          <button class="phase-sub-link" type="button" onclick="togglePaceModeChooser()">${esc(tr("phasePlanNextTrip", "✨ 規劃下一趟旅程"))}</button>
        </div>
        ${chooserHtml}
      </div>
    `;
  }

  function refresh() {
    getApp().renderTripList?.();
  }

  window.JpgoAdaptiveHome = {
    detectPhase,
    buildHomeHtml,
    setPreviewPhase,
    getPreviewPhase,
    refresh,
  };

  // ============================================================
  // 2. Universal "我想要…" Command Palette (Ctrl/Cmd+K)
  // ============================================================
  const COMMANDS = [
    // --- Pre-trip (10) ---
    { id: "health", group: "pre", icon: "🩺", titleKey: "btnOpenHealthCheck", fallbackTitle: "行程健檢", hintKey: "cmdHintHealth", fallbackHint: "掃描公休、營業時間、折返與過累衝突", keywords: "健檢 健检 健康 檢查 公休 衝突 地雷 doctor diagnostic health check 診断 점검 진단", run: () => window.JpgoHealth?.openModal?.() },
    { id: "collab", group: "pre", icon: "🗳️", titleKey: "btnOpenCollabRoom", fallbackTitle: "旅伴投票共編", hintKey: "cmdHintCollab", fallbackHint: "免登入開房投票、留言與同步行程", keywords: "投票 共編 共编 協作 协作 旅伴 群組 room collab vote coedit 共同編集 공동편집", run: () => window.JpgoCollabRoom?.openModal?.() },
    { id: "booking", group: "pre", icon: "📩", titleKey: "btnOpenBookingParser", fallbackTitle: "解析確認信", hintKey: "cmdHintBooking", fallbackHint: "貼機票／訂房信自動填入航班與住宿", keywords: "確認信 确认信 機票 机票 訂房 订房 航班 解析 pnr agoda booking flight hotel 予約 항공 숙소", run: () => window.JpgoBookingParser?.openModal?.() },
    { id: "chatedit", group: "pre", icon: "✨", titleKey: "btnOpenChatEdit", fallbackTitle: "對話改行程", hintKey: "cmdHintChatEdit", fallbackHint: "一句話修改站數、換室內、改時間附復原", keywords: "對話 对话 修改 一句話 調整 改行程 換室內 ai chat edit diff undo 変更 編集 수정", run: () => window.JpgoPlanChatEdit?.openModal?.() },
    { id: "stopnotes", group: "pre", icon: "📝", titleKey: "btnOpenStopNotes", fallbackTitle: "每站筆記", hintKey: "cmdHintStopNotes", fallbackHint: "管理必點清單、預約代號與個人備忘", keywords: "筆記 笔记 必點 必買 預約編號 memo note must order reservation ref メモ 予約番号 메모", run: () => window.JpgoStopNotes?.openAllNotesModal?.() },
    { id: "packing", group: "pre", icon: "🧳", titleKey: "btnOpenPacking", fallbackTitle: "行李清單", hintKey: "cmdHintPacking", fallbackHint: "依天數與天氣產生打包 Checklist", keywords: "行李 清單 打包 忘記帶 packing checklist 持ち物 パッキング 준비물 짐", run: () => window.jpgoRunLazy?.("packing_print_budget.js", () => window.JpgoPacking?.openModal?.()) },
    { id: "budget", group: "pre", icon: "💰", titleKey: "btnOpenBudget", fallbackTitle: "預算試算", hintKey: "cmdHintBudget", fallbackHint: "估算餐飲、住宿、交通與購物總花費", keywords: "預算 预算 花費 旅費 錢 試算 budget cost money expense 予算 旅費 예산 비용", run: () => window.jpgoRunLazy?.("packing_print_budget.js", () => window.JpgoBudget?.openModal?.()) },
    { id: "snapshots", group: "pre", icon: "🗂️", titleKey: "btnOpenSnapshots", fallbackTitle: "快照比較", hintKey: "cmdHintSnapshots", fallbackHint: "保存 A/B 版本方案隨時還原比較", keywords: "快照 比較 备份 備份 版本 ab compare snapshot version 比較 스냅샷", run: () => window.JpgoSnapshots?.openModal?.() },
    { id: "print", group: "pre", icon: "📄", titleKey: "btnOpenPrintOffline", fallbackTitle: "列印/離線檔", hintKey: "cmdHintPrint", fallbackHint: "匯出 A4 小冊與單檔離線 HTML", keywords: "列印 打印 離線 离线 html a4 紙本 小冊 pdf print offline booklet 印刷 인쇄 오프라인", run: () => window.jpgoRunLazy?.(["poster_qr.js", "packing_print_budget.js"], () => window.JpgoPrintOffline?.openModal?.()) },
    { id: "group", group: "pre", icon: "👥", titleKey: "btnOpenGroupMode", fallbackTitle: "多人分頭", hintKey: "cmdHintGroup", fallbackHint: "依團員口味分頭行動並排定集合點", keywords: "多人 分頭 分头 旅伴 群組 意見 group split mode meetup グループ 그룹 다인", run: () => window.JpgoGroupMode?.openModal?.() },
    { id: "gapfiller", group: "pre", icon: "⏳", titleKey: "btnOpenGapFiller", fallbackTitle: "空檔填補", hintKey: "cmdHintGapFiller", fallbackHint: "偵測站間空檔與提早結束，推薦附近營業點一鍵插入", keywords: "空檔 空档 補點 补点 填補 空白 咖啡 時間 提早 gap filler idle free time cafe insert 隙間 時間つぶし 빈시간 틈새 카페", run: () => window.JpgoGapFiller?.openModal?.() },
    { id: "weatherreschedule", group: "pre", icon: "☀️", titleKey: "btnOpenWeatherReschedule", fallbackTitle: "天氣跨天重排", hintKey: "cmdHintWeatherReschedule", fallbackHint: "依 Open-Meteo 預報將雨天戶外站與晴天室內站乾跑對調", keywords: "天氣 天气 下雨 雨天 晴天 重排 對調 对调 避雨 weather rain swap cross day reschedule open-meteo 雨 晴れ 入替 날씨 비 재배치", run: () => window.JpgoWeatherReschedule?.openModal?.() },

    // --- Live / On-trip (12) ---
    { id: "livehud", group: "live", icon: "🚨", titleKey: "btnOpenLiveHud", fallbackTitle: "現場模式", hintKey: "cmdHintLiveHud", fallbackHint: "急用求救、備案餐廳、日文指讀卡與地震資訊", keywords: "現場 现场 救火 救難 緊急 急用 日文 指讀 地震 雨天 hud live emergency phrase 緊急 地震 구조 긴급", run: () => window.JpgoLiveHud?.open?.() },
    { id: "taxfx", group: "live", icon: "💴", titleKey: "btnOpenTaxFx", fallbackTitle: "退稅匯率", hintKey: "cmdHintTaxFx", fallbackHint: "計算含稅/未稅門檻與即時日圓匯率", keywords: "退稅 退税 匯率 汇率 換錢 换钱 日圓 日元 tax fx rate currency 両替 免税 환율 세금", run: () => window.JpgoTaxFx?.openModal?.("fx") },
    { id: "shopbag", group: "live", icon: "🛍️", titleKey: "toolboxShopBagShortcut", fallbackTitle: "免稅湊單/秤重", hintKey: "cmdHintShopBag", fallbackHint: "藥妝免稅門檻湊單與廉航行李重量計算", keywords: "免稅 免税 湊單 凑单 藥妝 药妆 購物 秤重 超重 廉航 tax free bag weight lcc 重量 면세 무게", run: () => window.JpgoTaxFx?.openModal?.("bag") },
    { id: "split", group: "live", icon: "💸", titleKey: "btnOpenSplit", fallbackTitle: "旅伴分帳", hintKey: "cmdHintSplit", fallbackHint: "免登入多幣別代墊拆帳與結算", keywords: "分帳 分账 拆帳 結算 均攤 expense split bill settle ワリカン 精算 정산 더치페이", run: () => window.jpgoRunLazy?.("packing_print_budget.js", () => window.JpgoSplit?.openModal?.()) },
    { id: "accessdiet", group: "live", icon: "♿", titleKey: "btnOpenAccessDiet", fallbackTitle: "友善/過敏卡", hintKey: "cmdHintAccessDiet", fallbackHint: "輪椅、素食、清真與過敏原出示卡", keywords: "無障礙 无障碍 輪椅 素食 清真 過敏 親子 wheelchair vegan vegetarian halal allergy バリアフリー 菜食 알레르기 채식", run: () => window.JpgoAccessDiet?.openModal?.("filter") },
    { id: "wheel", group: "live", icon: "🎰", titleKey: "btnOpenWheel", fallbackTitle: "決策轉盤", hintKey: "cmdHintWheel", fallbackHint: "吃什麼／去哪裡選不出來直接轉", keywords: "轉盤 转盘 輪盤 吃什麼 抽籤 決定 wheel roulette random decide ルーレット 룰렛", run: () => window.JpgoWheel?.openModal?.() },
    { id: "wallet", group: "live", icon: "🎫", titleKey: "btnOpenWallet", fallbackTitle: "票券保險箱", hintKey: "cmdHintWallet", fallbackHint: "100% 本機離線存 QR 截圖、Visit Japan Web 與 PNR", keywords: "票券 票卷 qr 憑證 保險箱 visit japan web smartex 新幹線 門票 離線 ticket pass vault voucher チケット 티켓 보관함", run: () => window.JpgoWallet?.openModal?.("vault") },
    { id: "coupons", group: "live", icon: "🏷️", titleKey: "btnOpenCoupons", fallbackTitle: "官方優惠券", hintKey: "cmdHintCoupons", fallbackHint: "唐吉訶德、BicCamera、藥妝與百貨官方折扣入口", keywords: "優惠券 优惠券 折價 折扣 免稅 唐吉訶德 bic camera 松本清 百貨 coupon discount donki クーポン 割引 쿠폰 할인", run: () => window.JpgoWallet?.openModal?.("coupons") },
    { id: "drivekit", group: "live", icon: "🚗", titleKey: "btnOpenDriveKit", fallbackTitle: "自駕車機組", hintKey: "cmdHintDriveKit", fallbackHint: "OSM 車機電話、GPS、Mapion MapCode 與雪胎提醒", keywords: "自駕 自驾 租車 租车 車機 電話 mapcode 雪胎 停車場 駐車場 drive car navi parking snow tire ドライブ 렌터카 내비", run: () => window.JpgoDriveKit?.openModal?.() },
    { id: "dining", group: "live", icon: "🍽️", titleKey: "btnOpenDiningReserve", fallbackTitle: "日文訂位", hintKey: "cmdHintDining", fallbackHint: "Tabelog/TableCheck 入口與 3 情境日文範本", keywords: "訂位 订位 餐廳 餐厅 日文 範本 tabelog tablecheck hotpepper reservation dining 予約 食べログ 예약 타베로그", run: () => window.JpgoDiningReserve?.openModal?.() },
    { id: "airportexpress", group: "live", icon: "🚄", titleKey: "btnOpenAirportExpress", fallbackTitle: "機場特急", hintKey: "cmdHintAirportExpress", fallbackHint: "成田 Skyliner vs N'EX・關西 HARUKA vs Rapi:t 比較", keywords: "機場 机场 特急 搭車 交通 skyliner nex haruka rapit 成田 關西 airport express train スカイライナー はるか 공항 특급", run: () => window.JpgoTransitIntel?.openAirportExpressModal?.() },
    { id: "lasttrain", group: "live", icon: "🌙", titleKey: "btnOpenLastTrain", fallbackTitle: "末班車守護", hintKey: "cmdHintLastTrain", fallbackHint: "依最近車站與回住宿距離提醒末班車窗口（大眾運輸專屬）", keywords: "末班 末班車 末班车 終電 終電時刻 電車 地鐵 趕車 回飯店 last train shuden midnight transit 終電 電車 막차 지하철", run: () => window.JpgoLastTrain?.openModal?.() },

    // --- Post-trip (5) ---
    { id: "photoexif", group: "post", icon: "📷", titleKey: "btnOpenPhotoExif", fallbackTitle: "照片對行程", hintKey: "cmdHintPhotoExif", fallbackHint: "讀取本機照片 GPS EXIF 自動對回各站足跡", keywords: "照片 相片 足跡 exif gps 回憶 photo gallery memory 写真 思い出 사진 추억", run: () => window.jpgoRunLazy?.("photo_replay_badges.js", () => window.JpgoPhotoExif?.openModal?.()) },
    { id: "replay", group: "post", icon: "🎬", titleKey: "btnOpenRouteReplay", fallbackTitle: "路線回放", hintKey: "cmdHintReplay", fallbackHint: "產生動態路線回放動畫影片", keywords: "回放 動畫 影片 視頻 relive video replay route animation webm 動画 リプレイ 영상 리플레이", run: () => window.jpgoRunLazy?.(["poster_qr.js", "photo_replay_badges.js"], () => window.JpgoRouteReplay?.openModal?.()) },
    { id: "embed", group: "post", icon: "🧩", titleKey: "btnOpenEmbedGen", fallbackTitle: "嵌入碼", hintKey: "cmdHintEmbed", fallbackHint: "產生部落格 / KOL iframe 嵌入語法", keywords: "嵌入 部落格 kol iframe 語法 embed widget blog code 埋め込み 퍼가기 임베드", run: () => window.JpgoEmbed?.openModal?.() },
    { id: "shortlink", group: "post", icon: "⚡", titleKey: "btnShortLink", fallbackTitle: "5碼短網址", hintKey: "cmdHintShortLink", fallbackHint: "產生 /s/xxxxx 180 天有效超短分享網址", keywords: "短網址 短网址 分享 連結 5碼 short link url share 短縮リンク 단축링크", run: () => window.JpgoShortLink?.openModal?.() },
    { id: "plaza", group: "post", icon: "🌍", titleKey: "btnOpenPlaza", fallbackTitle: "行程廣場", hintKey: "cmdHintPlaza", fallbackHint: "瀏覽與公開分享旅人精選行程", keywords: "廣場 广场 公開 社群 分享 範本 plaza community public share 広場 광장", run: () => window.jpgoRunLazy?.("community_submit.js", () => window.JpgoPlaza?.openModal?.()) },

    // --- Core Actions (15) ---
    { id: "act_planner", group: "action", icon: "🗓️", titleKey: "subTabPlanner", fallbackTitle: "自動規劃", hintKey: "cmdHintPlanner", fallbackHint: "切換到自動排程表單", keywords: "規劃 规划 排行程 自動 行程表 planner auto generate 計画 일정", run: () => { const a = getApp(); if (a.state) a.state.tripSubTab = "planner"; a.switchTab?.("trip"); a.renderTripList?.(); } },
    { id: "act_generate", group: "action", icon: "🚀", titleKey: "btnGeneratePlan", fallbackTitle: "一鍵生成行程", hintKey: "cmdHintGenerate", fallbackHint: "立刻依目前條件生成順路分天行程", keywords: "生成 開始 排程 一鍵 generate create plan run 作成 생성", run: () => { const a = getApp(); if (a.state) a.state.tripSubTab = "planner"; a.switchTab?.("trip"); a.renderTripList?.(); a.generateTripPlan?.(); } },
    { id: "act_poster", group: "action", icon: "🃏", titleKey: "btnExportPoster", fallbackTitle: "IG 戰報海報", hintKey: "cmdHintPoster", fallbackHint: "匯出 9:16 真實底圖限動戰報海報 PNG", keywords: "海報 海报 限動 戰報 ig story poster png card ポスター 포스터", run: () => window.jpgoRunLazy?.("poster_qr.js", () => window.JpgoPoster?.openPlanPosterModal?.()) },
    { id: "act_ics", group: "action", icon: "📅", titleKey: "btnExportPlanIcs", fallbackTitle: "匯出日曆 (.ics)", hintKey: "cmdHintIcs", fallbackHint: "下載整趟行程加入 Apple / Google 日曆", keywords: "日曆 日历 匯出 导出 ics calendar export google apple カレンダー 캘린더", run: () => { const a = getApp(); const btn = document.getElementById("btnExportPlanIcs"); if (!a.state?.plan?.days?.length) { a.showToast?.(tr("planNeedPlanErr", "請先產生行程")); return; } btn?.click?.(); } },
    { id: "act_webcal", group: "action", icon: "🔔", titleKey: "btnOpenWebcal", fallbackTitle: "訂閱日曆", hintKey: "cmdHintWebcal", fallbackHint: "產生 webcal:// 雲端動態訂閱連結", keywords: "訂閱 订阅 webcal 日曆 同步 live calendar subscribe 購読 구독", run: () => window.JpgoWebcal?.openModal?.() },
    { id: "act_templates", group: "action", icon: "📚", titleKey: "btnTemplates", fallbackTitle: "達人模板", hintKey: "cmdHintTemplates", fallbackHint: "一鍵套用東京／京阪／北海道經典路線", keywords: "模板 範本 范本 達人 經典 懶人包 template preset 定番 템플릿", run: () => window.JpgoTemplates?.openModal?.() },
    { id: "act_import", group: "action", icon: "📥", titleKey: "btnImportTools", fallbackTitle: "匯入 CSV/IG", hintKey: "cmdHintImport", fallbackHint: "從 Google Takeout 或 IG/Threads 文字匯入", keywords: "匯入 导入 csv takeout ig threads import 取り込み 가져오기", run: () => window.JpgoImport?.openModal?.() },
    { id: "act_dice", group: "action", icon: "🎲", titleKey: "btnDiceBox", fallbackTitle: "盲盒抽點", hintKey: "cmdHintDice", fallbackHint: "隨機抽出 3 個驚喜景點立刻出發", keywords: "盲盒 抽點 抽签 隨機 dice random mystery surprise ランダム 랜덤", run: () => window.JpgoDice?.openModal?.() },
    { id: "act_quiz", group: "action", icon: "🧪", titleKey: "btnOpenQuiz", fallbackTitle: "人格測驗", hintKey: "cmdHintQuiz", fallbackHint: "8 題測出你的日本旅遊迷因型態", keywords: "人格 測驗 测验 迷因 quiz meme personality 診断 퀴즈", run: () => window.jpgoRunLazy?.(["poster_qr.js", "quiz_wrapped.js"], () => window.JpgoQuiz?.openModal?.()) },
    { id: "act_wrapped", group: "action", icon: "🎁", titleKey: "btnOpenWrapped", fallbackTitle: "年度回顧", hintKey: "cmdHintWrapped", fallbackHint: "統計你的日本足跡與稱號戰報", keywords: "回顧 回顾 年度 戰報 統計 wrapped year summary まとめ 결산", run: () => window.jpgoRunLazy?.(["poster_qr.js", "quiz_wrapped.js"], () => window.JpgoWrapped?.openModal?.()) },
    { id: "act_submitspot", group: "action", icon: "📍", titleKey: "btnSubmitSpot", fallbackTitle: "投稿景點", hintKey: "cmdHintSubmitSpot", fallbackHint: "推薦私房好店投稿進 JPGO 地圖庫", keywords: "投稿 回報 回报 推薦 私房 submit spot add report 投稿 제보", run: () => window.jpgoRunLazy?.("community_submit.js", () => window.JpgoSpotSubmit?.openModal?.()) },
    { id: "act_theme", group: "action", icon: "🌙", titleKey: "toggleTheme", fallbackTitle: "切換亮/深色主題", hintKey: "cmdHintTheme", fallbackHint: "在清爽亮色與夜間深色之間切換", keywords: "深色 亮色 暗黑 主題 夜間 dark light theme mode ダーク 다크", run: () => document.getElementById("btnTheme")?.click?.() },
    { id: "act_explore", group: "action", icon: "🗺️", titleKey: "tabExplore", fallbackTitle: "探索地圖", hintKey: "cmdHintExplore", fallbackHint: "瀏覽 3,999 筆全日本景點與美食篩選", keywords: "探索 地圖 列表 篩選 景點 美食 explore map list 地図 지도", run: () => getApp().switchTab?.("explore") },
    { id: "act_anime", group: "action", icon: "🎬", titleKey: "tabAnime", fallbackTitle: "聖地巡禮", hintKey: "cmdHintAnime", fallbackHint: "疊加 50 組動漫／日劇電影／遊戲／硬派／迷因聖地", keywords: "動漫 动漫 日劇 日剧 電影 电影 遊戲 游戏 次文化 古著 古着 軍艦 军舰 建築 建筑 迷因 奇葩 廢墟 废墟 聖地 圣地 巡禮 鋼彈 钢弹 初戀 孤獨的美食家 哥吉拉 人中之龍 吉卜力 龍貓 神隱少女 青春之箱 戀如雨止 命運石之門 夏日重現 糟糕念頭 四月是你的謊言 風平浪靜 暮蟬 白川鄉 換裝娃娃 未聞花名 秩父 碧藍之海 膽大黨 鬼滅之刃 anime drama movie game niche meme pilgrimage anitabi ghibli steins gate anohana dandadan demon slayer 聖地 애니", run: () => getApp().switchTab?.("anime") },
    { id: "act_stats", group: "action", icon: "📊", titleKey: "tabStats", fallbackTitle: "制霸統計", hintKey: "cmdHintStats", fallbackHint: "查看 47 縣點亮圖鑑、徽章與更新日誌", keywords: "制霸 統計 圖鑑 徽章 備份 日誌 stats conquest badge backup 統計 통계", run: () => getApp().switchTab?.("stats") },
  ];

  const GROUP_LABEL_META = {
    recommended: { key: "cmdGroupRecommended", fallback: "✨ 依目前階段推薦" },
    pre: { key: "toolboxStagePre", fallback: "🗓️ 行前規劃與整備" },
    live: { key: "toolboxStageLive", fallback: "📍 日本現場神救援" },
    post: { key: "toolboxStagePost", fallback: "🎬 行後回憶與分享" },
    action: { key: "cmdGroupActions", fallback: "⚡ 常用快捷動作" },
  };

  let cmdOpen = false;
  let cmdQuery = "";
  let cmdActiveIdx = 0;
  let cmdLastResults = [];

  function readRecentIds() {
    try {
      const raw = JSON.parse(typeof localStorage !== "undefined" ? localStorage.getItem(CMD_RECENT_KEY) || "[]" : "[]");
      return Array.isArray(raw) ? raw.filter(x => typeof x === "string").slice(0, 3) : [];
    } catch {
      return [];
    }
  }

  function pushRecentId(id) {
    try {
      const next = [id, ...readRecentIds().filter(x => x !== id)].slice(0, 3);
      if (typeof localStorage !== "undefined") localStorage.setItem(CMD_RECENT_KEY, JSON.stringify(next));
    } catch {}
  }

  function getCmdDisplay(cmd) {
    return {
      title: tr(cmd.titleKey, cmd.fallbackTitle),
      hint: tr(cmd.hintKey, cmd.fallbackHint),
    };
  }

  function isSubsequence(needle, hay) {
    if (!needle || needle.length > hay.length) return false;
    let i = 0;
    for (let j = 0; j < hay.length && i < needle.length; j++) {
      if (hay[j] === needle[i]) i++;
    }
    return i === needle.length;
  }

  function search(rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    const app = getApp();
    if (!q) {
      const info = detectPhase(app.state?.plan, app.state?.planStartDate);
      const phaseOrder = {
        empty: ["act_planner", "act_templates", "act_quiz", "act_import", "act_dice", "health"],
        pre: ["health", "packing", "wallet", "collab", "booking", "budget"],
        live: ["livehud", "wallet", "taxfx", "coupons", "dining", "airportexpress"],
        post: ["act_poster", "replay", "photoexif", "act_wrapped", "plaza", "shortlink"],
      };
      const recent = readRecentIds();
      const topIds = Array.from(new Set([...recent, ...(phaseOrder[info.phase] || phaseOrder.empty)])).slice(0, 6);
      const topSet = new Set(topIds);
      const byId = new Map(COMMANDS.map(c => [c.id, c]));
      const out = [];
      topIds.forEach(id => {
        const c = byId.get(id);
        if (c) out.push({ ...c, _section: "recommended" });
      });
      ["pre", "live", "post", "action"].forEach(grp => {
        COMMANDS.forEach(c => {
          if (c.group === grp && !topSet.has(c.id)) out.push({ ...c, _section: grp });
        });
      });
      return out;
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (const cmd of COMMANDS) {
      const d = getCmdDisplay(cmd);
      const titleL = d.title.toLowerCase();
      const hintL = d.hint.toLowerCase();
      const hay = `${titleL} ${hintL} ${cmd.keywords || ""} ${cmd.id}`.toLowerCase();
      let score = 0;
      if (titleL.startsWith(q)) score += 100;
      else if (titleL.includes(q)) score += 75;
      else if (hay.includes(q)) score += 60;

      if (tokens.length > 0) {
        let matched = 0;
        for (const tok of tokens) {
          if (titleL.includes(tok)) { score += 30; matched++; }
          else if (hay.includes(tok)) { score += 20; matched++; }
          else if (tok.length >= 2 && isSubsequence(tok, titleL)) { score += 12; matched++; }
        }
        if (matched === tokens.length) score += 45;
      }
      if (score > 0) scored.push({ cmd, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map(x => ({ ...x.cmd, _section: x.cmd.group }));
  }

  function renderPaletteList() {
    const listEl = typeof document !== "undefined" ? document.getElementById("jpgoCmdList") : null;
    if (!listEl) return;
    cmdLastResults = search(cmdQuery);
    if (cmdActiveIdx >= cmdLastResults.length) cmdActiveIdx = 0;
    if (cmdActiveIdx < 0) cmdActiveIdx = 0;

    if (!cmdLastResults.length) {
      listEl.innerHTML = `<div class="jpgo-cmd-empty">${esc(tr("cmdBarEmptyResult", "找不到符合的功能，試試「票券」「健檢」「匯率」「訂位」「海報」"))}</div>`;
      return;
    }

    let lastSec = "";
    const parts = [];
    const showSections = !cmdQuery.trim();
    cmdLastResults.forEach((cmd, idx) => {
      if (showSections && cmd._section !== lastSec) {
        lastSec = cmd._section;
        const gm = GROUP_LABEL_META[lastSec] || GROUP_LABEL_META.action;
        parts.push(`<div class="jpgo-cmd-group">${esc(tr(gm.key, gm.fallback))}</div>`);
      }
      const d = getCmdDisplay(cmd);
      parts.push(`
        <button class="jpgo-cmd-item ${idx === cmdActiveIdx ? "is-active" : ""}" type="button" role="option" aria-selected="${idx === cmdActiveIdx ? "true" : "false"}" data-cmd-idx="${idx}" onclick="window.JpgoCommandBar.execute('${esc(cmd.id)}')">
          <span class="jpgo-cmd-ico" aria-hidden="true">${esc(cmd.icon)}</span>
          <span class="jpgo-cmd-meta">
            <span class="jpgo-cmd-title">${esc(d.title)}</span>
            <span class="jpgo-cmd-hint">${esc(d.hint)}</span>
          </span>
          <span class="jpgo-cmd-enter" aria-hidden="true">↵</span>
        </button>
      `);
    });
    listEl.innerHTML = parts.join("");
  }

  function renderPaletteShell() {
    const panel = typeof document !== "undefined" ? document.getElementById("jpgoCmdPanel") : null;
    if (!panel) return;
    const chips = [
      ["health", "🩺", tr("cmdChipHealth", "健檢")],
      ["wallet", "🎫", tr("cmdChipTickets", "票券")],
      ["taxfx", "💴", tr("cmdChipFx", "匯率")],
      ["packing", "🧳", tr("cmdChipPacking", "行李")],
      ["dining", "🍽️", tr("cmdChipDining", "訂位")],
      ["act_poster", "🃏", tr("cmdChipPoster", "海報")],
    ];
    panel.innerHTML = `
      <div class="jpgo-cmd-head">
        <span class="jpgo-cmd-head-ico" aria-hidden="true">⚡</span>
        <input id="jpgoCmdInput" type="search" autocomplete="off" value="${esc(cmdQuery)}" placeholder="${esc(tr("cmdBarPlaceholder", "我想要… 搜工具、票券、健檢、訂位、海報 (Ctrl/Cmd+K)"))}" aria-label="${esc(tr("cmdBarTriggerText", "⚡ 我想要…"))}" />
        <button class="mini-btn" type="button" onclick="window.JpgoCommandBar.close()" aria-label="${esc(tr("closeDetail", "關閉"))}">✕</button>
      </div>
      <div class="jpgo-cmd-chips" id="jpgoCmdChips">
        ${chips.map(([id, ico, lbl]) => `<button class="mini-btn" type="button" onclick="window.JpgoCommandBar.execute('${id}')">${ico} ${esc(lbl)}</button>`).join("")}
      </div>
      <div class="jpgo-cmd-list" id="jpgoCmdList" role="listbox"></div>
      <div class="jpgo-cmd-foot">
        <span>${esc(tr("cmdBarFootHint", "↑↓ 移動 · Enter 執行 · Esc 關閉"))}</span>
        <span>${COMMANDS.length} ${esc(tr("cmdBarFootCount", "項工具與動作"))}</span>
      </div>
    `;
    const inp = document.getElementById("jpgoCmdInput");
    if (inp) {
      inp.oninput = e => setQuery(e.target.value);
      try { setTimeout(() => inp.focus?.(), 20); } catch {}
    }
    const chipsWrap = document.getElementById("jpgoCmdChips");
    if (chipsWrap) chipsWrap.style.display = cmdQuery.trim() ? "none" : "flex";
    renderPaletteList();
  }

  function open(initialQuery = "") {
    const back = typeof document !== "undefined" ? document.getElementById("jpgoCmdPalette") : null;
    if (!back) return false;
    cmdOpen = true;
    cmdQuery = String(initialQuery || "");
    cmdActiveIdx = 0;
    back.classList.add("open");
    renderPaletteShell();
    return true;
  }

  function close() {
    const back = typeof document !== "undefined" ? document.getElementById("jpgoCmdPalette") : null;
    cmdOpen = false;
    if (back) back.classList.remove("open");
  }

  function toggle() {
    if (cmdOpen) close();
    else open("");
  }

  function isOpen() {
    return cmdOpen;
  }

  function setQuery(q) {
    cmdQuery = String(q || "");
    cmdActiveIdx = 0;
    const chipsWrap = typeof document !== "undefined" ? document.getElementById("jpgoCmdChips") : null;
    if (chipsWrap) chipsWrap.style.display = cmdQuery.trim() ? "none" : "flex";
    renderPaletteList();
  }

  function execute(cmdId) {
    const cmd = COMMANDS.find(c => c.id === cmdId);
    if (!cmd) return false;
    pushRecentId(cmd.id);
    close();
    try {
      cmd.run();
      return true;
    } catch {
      return false;
    }
  }

  function highlightActiveItem() {
    const listEl = typeof document !== "undefined" ? document.getElementById("jpgoCmdList") : null;
    if (!listEl?.querySelectorAll) return;
    listEl.querySelectorAll(".jpgo-cmd-item").forEach((el, idx) => {
      const on = idx === cmdActiveIdx;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-selected", String(on));
      if (on && typeof el.scrollIntoView === "function") {
        try { el.scrollIntoView({ block: "nearest" }); } catch {}
      }
    });
  }

  function handleKeydown(e) {
    if (!e) return;
    const key = String(e.key || "").toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === "k") {
      e.preventDefault?.();
      toggle();
      return;
    }
    if (!cmdOpen) return;
    if (e.key === "Escape") {
      e.preventDefault?.();
      e.stopPropagation?.();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault?.();
      if (cmdLastResults.length) {
        cmdActiveIdx = (cmdActiveIdx + 1) % cmdLastResults.length;
        highlightActiveItem();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault?.();
      if (cmdLastResults.length) {
        cmdActiveIdx = (cmdActiveIdx - 1 + cmdLastResults.length) % cmdLastResults.length;
        highlightActiveItem();
      }
    } else if (e.key === "Enter") {
      const picked = cmdLastResults[cmdActiveIdx];
      if (picked) {
        e.preventDefault?.();
        execute(picked.id);
      }
    }
  }

  try {
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("keydown", handleKeydown);
    }
  } catch {}

  window.JpgoCommandBar = {
    open,
    close,
    toggle,
    isOpen,
    search,
    execute,
    setQuery,
    handleKeydown,
    getCommands: () => COMMANDS.slice(),
  };

  // ============================================================
  // 3. Contextual Smart Cards (Strict Cap <= 3) & Adv Summary Badge
  // ============================================================
  const dismissedByPlan = new Map();
  let lastActions = new Map();

  function getPlanSig(plan) {
    if (!plan?.days?.length) return "none";
    return `${plan.days.length}:${plan.days[0]?.[0] || 0}:${plan.travelMode || ""}`;
  }

  function evaluate(plan) {
    const app = getApp();
    const state = app.state || {};
    if (!plan || !Array.isArray(plan.days) || plan.days.length === 0) return [];
    const nDays = plan.days.length;
    const allIds = plan.days.flat();
    const allStops = allIds.map(id => app.placeById?.get?.(id)).filter(Boolean);
    const startDate = state.planStartDate || "";
    const activeMode = plan.travelMode || state.planTravelMode || "pass";
    const indoorCats = app.INDOOR_CATS || new Set(["咖啡・甜點・烘焙", "購物・古著・選物・商圈", "拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "溫泉・住宿飯店"]);
    const foodCats = app.FOOD_CATS || new Set(["拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "咖啡・甜點・烘焙"]);
    const candidates = [];

    // 1. Rainy day with outdoor stops (priority 100 — prefer cross-day swap when dry day exists)
    try {
      let addedCrossDay = false;
      if (nDays >= 2 && window.JpgoWeatherReschedule?.planCrossDayReschedule) {
        const preview = window.JpgoWeatherReschedule.planCrossDayReschedule(plan);
        if (preview?.ok && preview.swaps?.length > 0) {
          candidates.push({
            id: "rain",
            priority: 100,
            severity: "danger",
            icon: "☀️",
            title: tr("smartCardWxReschedTitle", "雨天跨天重排建議"),
            desc: tr("smartCardWxReschedDesc", "可將 {n} 個雨天戶外站與晴天室內站對調", { n: preview.savedOutdoorCount || preview.swaps.length }),
            cta: tr("smartCardWxReschedCta", "預覽對調"),
            run: () => window.JpgoWeatherReschedule?.openModal?.(),
          });
          addedCrossDay = true;
        }
      }
      if (!addedCrossDay) {
        for (let d = 0; d < nDays; d++) {
          const iso = app.addDaysToIsoDate?.(startDate, d)?.iso || "";
          const wx = iso ? window.JpgoWeather?.getDayWeather?.(d, iso) : null;
          if (wx?.isRainy) {
            const dayStops = (plan.days[d] || []).map(id => app.placeById?.get?.(id)).filter(Boolean);
            if (dayStops.some(p => !indoorCats.has(p.cat))) {
              candidates.push({
                id: "rain",
                priority: 100,
                severity: "danger",
                icon: "☔",
                title: tr("smartCardRainTitle", "Day {d} 預報有雨", { d: d + 1 }),
                desc: tr("smartCardRainDesc", "偵測到戶外景點，一鍵換成附近室內避雨點"),
                cta: tr("smartCardRainCta", "換室內備案"),
                run: () => window.JpgoWeather?.swapRainyDayToIndoor?.(d),
              });
              break;
            }
          }
        }
      }
    } catch {}

    // 2. Trip health conflicts (priority 95)
    try {
      const rep = window.JpgoHealth?.analyze?.();
      if (rep && Array.isArray(rep.issues) && rep.issues.length > 0 && (rep.score < 85 || rep.issues.some(i => i.severity === "high"))) {
        candidates.push({
          id: "health",
          priority: 95,
          severity: "danger",
          icon: "🩺",
          title: tr("smartCardHealthTitle", "健檢發現 {n} 項衝突（{score} 分）", { n: rep.issues.length, score: rep.score }),
          desc: String(rep.issues[0]?.text || ""),
          cta: tr("smartCardHealthCta", "立即修復"),
          run: () => window.JpgoHealth?.openModal?.(),
        });
      }
    } catch {}

    // 3. Low knee HP warning (priority 88)
    try {
      const knee = window.JpgoFlightHp?.computeTripKneeHp?.(plan);
      if (knee && knee.lowestDayIdx >= 0) {
        const low = knee.days?.[knee.lowestDayIdx];
        if (low && low.hp < 35) {
          candidates.push({
            id: "knee",
            priority: 88,
            severity: "warn",
            icon: "🦵",
            title: tr("smartCardKneeTitle", "Day {d} 體力紅燈（HP {hp}%）", { d: knee.lowestDayIdx + 1, hp: low.hp }),
            desc: tr("smartCardKneeDesc", "站數偏密或步行距離長，建議安插溫泉／咖啡休養"),
            cta: tr("smartCardKneeCta", "♨️ 救回膝蓋"),
            run: () => window.JpgoFlightHp?.rescueKneeDay?.(knee.lowestDayIdx),
          });
        }
      }
    } catch {}

    // 4. Drive-mode winter snow-tire alert (priority 82, DRIVE MODE ONLY)
    if (activeMode === "drive") {
      try {
        const snow = window.JpgoDriveKit?.checkWinterSnowAlert?.(allStops, startDate);
        if (snow?.needed) {
          candidates.push({
            id: "snow",
            priority: 82,
            severity: "warn",
            icon: "❄️",
            title: tr("smartCardSnowTitle", "{month} 月自駕雪胎警示", { month: snow.month }),
            desc: tr("smartCardSnowDesc", "路線行經 {prefs}，建議加租雪胎或 4WD", { prefs: (snow.prefs || []).slice(0, 3).join("・") }),
            cta: tr("smartCardSnowCta", "自駕求生組"),
            run: () => window.JpgoDriveKit?.openModal?.(),
          });
        }
      } catch {}
    }

    // 5. Pass-mode Last-Train Guardian (danger 90 / warn 76) & weekday metro rush-hour (priority 78, PASS MODE ONLY)
    if (activeMode === "pass") {
      try {
        const ltPlan = window.JpgoLastTrain?.analyzePlan?.(plan);
        if (ltPlan?.enabled && Array.isArray(ltPlan.riskyDays) && ltPlan.riskyDays.length > 0) {
          const top = ltPlan.riskyDays.find(r => r.level === "danger" || r.liveUrgency === "danger") || ltPlan.riskyDays[0];
          const isDanger = top.level === "danger" || top.liveUrgency === "danger";
          candidates.push({
            id: "lasttrain",
            priority: isDanger ? 90 : 76,
            severity: isDanger ? "danger" : "warn",
            icon: "🌙",
            title: tr("smartCardLastTrainTitle", "Day {d} 留意末班車（{leave} 前離站）", { d: top.dayIdx + 1, leave: top.leaveByStr }),
            desc: tr("smartCardLastTrainDesc", "參考末班 ~{cutoff} · 末站結束 {end}", { cutoff: top.cutoffStr, end: top.lastEndStr }),
            cta: tr("smartCardLastTrainCta", "末班守護"),
            run: () => window.JpgoLastTrain?.openModal?.(top.dayIdx),
          });
        }
      } catch {}
      try {
        const scanDays = Math.min(3, nDays);
        for (let d = 0; d < scanDays; d++) {
          const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, d) : null;
          if (!sched) continue;
          const rush = window.JpgoTransitIntel?.detectDayRushHours?.(sched);
          if (rush?.hasRush) {
            const city = rush.metro === "osaka" ? tr("transitCityOsaka", "大阪") : tr("transitCityTokyo", "東京");
            candidates.push({
              id: "rush",
              priority: 78,
              severity: "warn",
              icon: "🚇",
              title: tr("smartCardRushTitle", "{city}平日尖峰通勤提醒", { city }),
              desc: tr("smartCardRushDesc", "Day {d} 落在 {times} 滿員時段，大件行李建議錯峰", { d: d + 1, times: (rush.times || []).slice(0, 2).join(" / ") }),
              cta: tr("smartCardRushCta", "機場特急"),
              run: () => window.JpgoTransitIntel?.openAirportExpressModal?.(),
            });
            break;
          }
        }
      } catch {}
    }

    // 5b. Free-time Gap Filler suggestion (priority 64)
    try {
      const gapInfo = window.JpgoGapFiller?.detectAllGaps?.(plan);
      if (gapInfo && gapInfo.totalGaps > 0 && gapInfo.gaps[0]) {
        const firstGap = gapInfo.gaps[0];
        const hasRec = (window.JpgoGapFiller?.recommendForGap?.(firstGap, { limit: 1, plan }) || []).length > 0;
        if (hasRec) {
          candidates.push({
            id: "gapfiller",
            priority: 64,
            severity: "info",
            icon: "⏳",
            title: tr("smartCardGapTitle", "偵測到 {n} 段行程空檔", { n: gapInfo.totalGaps }),
            desc: tr("smartCardGapDesc", "附近有營業中的咖啡／景點／美食可一鍵插入"),
            cta: tr("smartCardGapCta", "補上空檔"),
            run: () => window.JpgoGapFiller?.openModal?.(firstGap.dayIdx),
          });
        }
      }
    } catch {}

    // 6. Japan holiday surge alert (priority 70)
    try {
      const hol = window.JpgoSeasonAstro?.checkTripHolidayAlerts?.(startDate, nDays);
      if (hol && hol.level && hol.level !== "none") {
        candidates.push({
          id: "holiday",
          priority: 70,
          severity: "info",
          icon: "🎌",
          title: tr("smartCardHolidayTitle", "撞期日本連假／旺季"),
          desc: String(hol.headline || ""),
          cta: tr("smartCardHolidayCta", "日文訂位"),
          run: () => window.JpgoDiningReserve?.openModal?.(),
        });
      }
    } catch {}

    // 7. Missing flight times (priority 60)
    if (!state.planArriveTime && !state.planDepartTime && nDays >= 2) {
      candidates.push({
        id: "flights",
        priority: 60,
        severity: "info",
        icon: "✈️",
        title: tr("smartCardFlightsTitle", "補上航班時間排更準"),
        desc: tr("smartCardFlightsDesc", "貼機票確認信自動扣掉通關與報到緩衝"),
        cta: tr("smartCardFlightsCta", "解析確認信"),
        run: () => window.JpgoBookingParser?.openModal?.(),
      });
    }

    // 8. Empty ticket vault or unnoted food stops (priority 50)
    let walletCnt = 0;
    try { walletCnt = Number(window.JpgoWallet?.getCount?.() || 0); } catch {}
    if (walletCnt === 0 && nDays >= 2) {
      candidates.push({
        id: "wallet",
        priority: 50,
        severity: "info",
        icon: "🎫",
        title: tr("smartCardWalletTitle", "先收好離線票券 QR"),
        desc: tr("smartCardWalletDesc", "僅存本機離線秒開，過海關／進站不怕沒訊號"),
        cta: tr("smartCardWalletCta", "開啟保險箱"),
        run: () => window.JpgoWallet?.openModal?.("vault"),
      });
    } else {
      const foodCount = allStops.filter(p => foodCats.has(p.cat)).length;
      let noteCount = 0;
      try {
        const exp = window.JpgoStopNotes?.exportNotesForPlan?.(plan.days, state.planStopNotes);
        noteCount = exp && typeof exp === "object" ? Object.keys(exp).length : 0;
      } catch {}
      if (foodCount >= 2 && noteCount === 0) {
        candidates.push({
          id: "dining",
          priority: 50,
          severity: "info",
          icon: "🍽️",
          title: tr("smartCardDiningTitle", "記錄必點與提前訂位"),
          desc: tr("smartCardDiningDesc", "本趟有 {n} 站美食，可存預約代號並同步日曆", { n: foodCount }),
          cta: tr("smartCardDiningCta", "每站筆記"),
          run: () => window.JpgoStopNotes?.openAllNotesModal?.(),
        });
      }
    }

    const sig = getPlanSig(plan);
    const dismissed = dismissedByPlan.get(sig) || new Set();
    return candidates
      .filter(c => !dismissed.has(c.id))
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 3);
  }

  function renderInto(containerId = "jpgoSmartCards", planArg) {
    const el = typeof document !== "undefined" ? document.getElementById(containerId) : null;
    if (!el) return [];
    const plan = planArg || getApp().state?.plan;
    const cards = evaluate(plan);
    lastActions = new Map();
    if (!cards.length) {
      el.style.display = "none";
      el.innerHTML = "";
      return [];
    }
    cards.forEach(c => lastActions.set(c.id, c.run));
    el.style.display = "flex";
    el.innerHTML = cards.map(c => `
      <div class="smart-card is-${esc(c.severity)}" data-smart-card="${esc(c.id)}">
        <div class="smart-card-main">
          <div class="smart-card-title">${esc(c.icon)} ${esc(c.title)}</div>
          ${c.desc ? `<div class="smart-card-desc">${esc(c.desc)}</div>` : ""}
        </div>
        <div class="smart-card-actions">
          <button class="mini-btn smart-card-cta" type="button" onclick="window.JpgoSmartCards.runAction('${esc(c.id)}')">${esc(c.cta)}</button>
          <button class="smart-card-close" type="button" aria-label="${esc(tr("closeDetail", "關閉"))}" onclick="window.JpgoSmartCards.dismiss('${esc(c.id)}')">✕</button>
        </div>
      </div>
    `).join("");
    return cards;
  }

  function runAction(id) {
    const fn = lastActions.get(String(id || ""));
    if (typeof fn === "function") {
      try { fn(); } catch {}
    }
  }

  function dismiss(id) {
    const plan = getApp().state?.plan;
    const sig = getPlanSig(plan);
    if (!dismissedByPlan.has(sig)) dismissedByPlan.set(sig, new Set());
    dismissedByPlan.get(sig).add(String(id || ""));
    renderInto("jpgoSmartCards", plan);
  }

  function clearDismissed() {
    dismissedByPlan.clear();
  }

  function updateAdvSummaryBadge() {
    const badge = typeof document !== "undefined" ? document.getElementById("plannerAdvBadge") : null;
    if (!badge) return [];
    const state = getApp().state || {};
    const tags = [];
    if (state.planSource === "starred") tags.push("starred");
    if (state.planTravelMode === "pass" && Array.isArray(state.planPassIds) && state.planPassIds.length > 0) tags.push(`pass:${state.planPassIds.length}`);
    if (state.planTravelMode === "drive" && state.planDrivePreset) tags.push("drivePreset");
    if (state.planStyle && state.planStyle !== "sights_food") tags.push("style");
    if (state.planRouteMode === "foot") tags.push("foot");
    if ((state.planArriveAirportCode && state.planArriveAirportCode !== "auto") || (state.planDepartAirportCode && state.planDepartAirportCode !== "same")) tags.push("airport");
    if (state.planArriveTime || state.planDepartTime) tags.push("flight");
    if (state.planStay || (state.planNightStays && Object.keys(state.planNightStays).length > 0)) tags.push("stay");

    if (tags.length > 0) {
      badge.textContent = tr("plannerAdvBadgeCustom", "已自訂 {n} 項", { n: tags.length });
      badge.classList.add("is-custom");
    } else {
      badge.textContent = tr("plannerAdvBadgeDefault", "預設");
      badge.classList.remove("is-custom");
    }
    return tags;
  }

  window.JpgoSmartCards = {
    evaluate,
    renderInto,
    runAction,
    dismiss,
    clearDismissed,
    updateAdvSummaryBadge,
  };
})();
