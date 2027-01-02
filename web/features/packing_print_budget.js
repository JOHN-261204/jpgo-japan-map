// JPGO v42 Feature Module: #24 Smart Packing Checklist, #25 A4 Print & Offline HTML, #19 Budget Dashboard & #31 Companion Expense Split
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
  // 🧳 #24 Smart Packing & Pre-Trip Checklist Generator
  // ============================================================
  const PACK_KEY = "jpgo_packing_v1";

  function loadPackState() {
    try {
      const obj = JSON.parse(localStorage.getItem(PACK_KEY) || "{}");
      return { checked: obj.checked && typeof obj.checked === "object" ? obj.checked : {}, custom: Array.isArray(obj.custom) ? obj.custom : [] };
    } catch {
      return { checked: {}, custom: [] };
    }
  }

  function savePackState(st) {
    try { localStorage.setItem(PACK_KEY, JSON.stringify(st)); } catch {}
  }

  function generateChecklist(plan, appState) {
    const app = getApp();
    const st = appState || app.state || {};
    const days = Math.max(1, plan?.days?.length || Number(st.planDays || 3));
    const pace = Number(st.planPace || 10);
    const allStops = (plan?.days || []).flat().map(id => app.placeById?.get(id)).filter(Boolean);
    const hasOnsen = allStops.some(p => p.cat === "溫泉・住宿飯店");
    const isDrive = (plan?.travelMode || st.planTravelMode) === "drive";

    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(st.planStartDate || ""));
    const month = m ? Number(m[2]) : (new Date().getMonth() + 1);
    const isWinter = month === 12 || month === 1 || month === 2;
    const isSummer = month >= 6 && month <= 8;
    const northPref = allStops.some(p => ["北海道", "青森縣", "岩手縣", "秋田縣", "山形縣", "宮城縣", "長野縣", "新潟縣"].includes(p.pref));

    const sections = [
      {
        title: "📄 證件與行前必辦",
        items: [
          ["doc_passport", "護照正本（效期 6 個月以上）"],
          ["doc_vjw", "填寫 Visit Japan Web 入境＆海關 QR Code"],
          ["doc_ins", "旅平險＋不便險（班機延誤／醫療保障）"],
          ["doc_cash", "日幣現鈔＋免海外手續費信用卡＋西瓜卡 Suica/ICOCA"],
        ],
      },
      {
        title: "🔌 電子與網路",
        items: [
          ["tech_esim", "日本 eSIM / SIM 卡或 Wi-Fi 分享器"],
          ["tech_pb", "行動電源（務必隨身登機，不可託運）＋充電線"],
          ["tech_plug", "雙孔扁平插頭（日本 100V 與台灣通用）"],
          ["tech_offline", "下載 JPGO 離線手冊 (.html) 與 Google 離線地圖"],
        ],
      },
      {
        title: `👕 衣物（依 ${days} 天 × ${month} 月氣候）`,
        items: [
          ["cloth_top", `上衣／內衣襪 ${Math.min(days + 1, 7)} 套（長住建議飯店投幣洗衣）`],
          ["cloth_shoe", "超好走防滑運動鞋（已穿軟的新鞋別帶來！）"],
          ...(isWinter
            ? [["cloth_winter", northPref ? "防風防水羽絨衣＋防滑雪靴＋手套毛帽＋暖暖包" : "保暖外套＋發熱衣＋保濕乳液／護唇膏"]]
            : (isSummer
              ? [["cloth_summer", "抗 UV 晴雨摺疊傘＋手持小風扇＋透氣涼感衣＋防曬"]]
              : [["cloth_spring", "洋蔥式薄外套＋防風層（早晚溫差大）"]])),
        ],
      },
      {
        title: "🧭 本次行程專屬裝備",
        items: [
          ...(isDrive
            ? [["trip_drive", "台灣駕照正本＋JAF 日文譯本＋國際駕照（備用）"], ["trip_etc", "確認租車預約單與 ETC 卡／CEP 選項"]]
            : [["trip_pass", "確認周遊券兌換 QR / 實體票憑證＋護照"]]),
          ...(hasOnsen ? [["trip_onsen", "溫泉刺青遮蓋貼布（若有刺青）＋長髮束帶"]] : []),
          ...(pace >= 10 ? [["trip_march", "撒隆巴斯／休足時間／水泡貼（行軍護膝神物）"]] : []),
          ["trip_bag", "折疊購物袋＋夾鏈袋（藥妝免稅密封備用）"],
        ],
      },
    ];
    return sections;
  }

  function renderPackingModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const pst = loadPackState();
    const sections = generateChecklist(app.state?.plan, app.state);
    const customItems = pst.custom.map((txt, idx) => [`custom_${idx}`, txt]);
    if (customItems.length > 0) sections.push({ title: "✏️ 我的自訂項目", items: customItems });

    const allIds = sections.flatMap(sec => sec.items.map(x => x[0]));
    const done = allIds.filter(id => pst.checked[id]).length;
    const pct = allIds.length ? Math.round((done / allIds.length) * 100) : 0;

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🧳 ${esc(app.t?.("packingModalTitle") || "智慧行李與行前 Checklist")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;margin-bottom:4px;">
            <span>${sc("完成進度")} ${done} / ${allIds.length}</span>
            <span>${pct}%</span>
          </div>
          <div class="quiz-prog-track"><div class="quiz-prog-fill" style="width:${pct}%;"></div></div>
        </div>
        <div style="display:flex;gap:6px;">
          <input id="packCustomInp" type="text" placeholder="${sc("新增自訂物品（例：相機電池）")}" style="flex:1;padding:7px 9px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12.5px;" />
          <button class="btn btn-primary" type="button" onclick="window.JpgoPacking.addCustom()">➕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px;">
          ${sections.map(sec => `
            <div class="hud-card" style="padding:9px 10px;">
              <div style="font-size:12px;font-weight:900;color:var(--accent);margin-bottom:4px;">${esc(sc(sec.title))}</div>
              ${sec.items.map(([id, label]) => `
                <label class="pack-item-row ${pst.checked[id] ? "is-done" : ""}">
                  <input type="checkbox" ${pst.checked[id] ? "checked" : ""} onchange="window.JpgoPacking.toggle('${esc(id)}', this.checked)" />
                  <span>${esc(sc(label))}</span>
                </label>
              `).join("")}
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function openPackingModal() {
    if (!getApp().openFeatureModal?.("packing")) return;
    renderPackingModal();
  }
  function toggle(id, val) {
    const pst = loadPackState();
    pst.checked[id] = Boolean(val);
    savePackState(pst);
    renderPackingModal();
  }
  function addCustom() {
    const inp = document.getElementById("packCustomInp");
    const txt = String(inp?.value || "").trim();
    if (!txt) return;
    const pst = loadPackState();
    pst.custom.push(txt);
    savePackState(pst);
    renderPackingModal();
  }

  window.JpgoPacking = { generateChecklist, openModal: openPackingModal, toggle, addCustom };

  // ============================================================
  // 📄 #25 A4 Printable Trip Booklet & Single-File Offline .html Export
  // ============================================================
  function buildQrSvg(text, sizePx = 104) {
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
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${vb} ${vb}" style="background:#fff;border-radius:6px;flex-shrink:0;">${rects}</svg>`;
  }

  function buildBookletInnerHtml(plan) {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const title = (document.getElementById("tripTitleInput")?.value || "").trim() || plan.title || "JPGO 日本行程手冊";
    const startDate = app.state?.planStartDate || "";
    const shareUrl = "https://jpgo-japan-map.jl-dev3702.workers.dev/";
    const qrSvg = buildQrSvg(shareUrl, 96);

    const daysHtml = (plan.days || []).map((dayIds, idx) => {
      const iso = app.addDaysToIsoDate?.(startDate, idx)?.iso || `Day ${idx + 1}`;
      const rows = dayIds.map((id, sIdx) => {
        const p = app.placeById?.get(id);
        if (!p) return "";
        return `
          <tr>
            <td style="width:32px;text-align:center;font-weight:700;">${sIdx + 1}</td>
            <td><strong>${esc(p.title)}</strong>${p.ja && p.ja !== p.title ? `<br/><span style="color:var(--muted);font-size:11px;">${esc(p.ja)}</span>` : ""}</td>
            <td style="width:120px;font-size:11px;">${esc(p.pref)}<br/>${esc(p.cat)}</td>
            <td style="width:140px;font-size:11px;">${esc(p.oh || "-")}${p.note ? `<br/><em>${esc(p.note.slice(0, 60))}</em>` : ""}${window.JpgoStopNotes?.formatStopNotePrintHtml?.(p.id) || ""}</td>
            <td style="width:68px;text-align:center;"><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">地圖↗</a></td>
          </tr>
        `;
      }).join("");
      return `
        <section class="book-day">
          <h2>Day ${idx + 1} · ${esc(iso)}（共 ${dayIds.length} 站）</h2>
          <table>
            <thead><tr><th>#</th><th>景點／餐廳</th><th>地區／分類</th><th>營業時間／備註</th><th>導航</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </section>
      `;
    }).join("");

    const offices = (window.JpgoEmergency?.TECO_OFFICES || []).slice(0, 4).map(o => `<li><strong>${esc(o.name)}</strong>：${esc(o.phone)}（${esc(o.area)}）</li>`).join("");

    return `
      <header class="book-cover">
        <div>
          <div style="font-size:12px;font-weight:800;color:#0284c7;">🇯🇵 JPGO｜日本玩爆地圖 離線紙本手冊</div>
          <h1>${esc(title)}</h1>
          <div style="font-size:12px;color:#475569;">出發日：${esc(startDate)} ｜ 共 ${plan.days.length} 天 ${plan.days.flat().length} 站 ｜ 時區：Asia/Tokyo</div>
        </div>
        ${qrSvg}
      </header>
      ${daysHtml}
      ${window.JpgoDriveKit?.buildPrintSectionHtml?.(plan) || ""}
      <section class="book-day">
        <h2>🆘 緊急救援 & 實用日語</h2>
        <p style="font-size:12px;">警察：<strong>110</strong> ｜ 救護・火警：<strong>119</strong> ｜ JNTO 24h 多語支援：<strong>050-3816-2787</strong></p>
        <ul style="font-size:12px;margin:4px 0 8px 18px;">${offices}</ul>
        <p style="font-size:12px;">
          • 候位：2名です。待ち時間はどのくらいですか？<br/>
          • 過敏：アレルギーがあります。<br/>
          • 免稅：免税手続きはできますか？<br/>
          • 寄放行李：チェックイン前に荷物を預かってもらえますか？
        </p>
      </section>
    `;
  }

  function buildStandaloneHtml(plan) {
    if (!plan?.days?.length) return "";
    const title = (document.getElementById("tripTitleInput")?.value || "").trim() || plan.title || "JPGO 日本行程手冊";
    const body = buildBookletInnerHtml(plan);
    return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${String(title).replace(/[<>]/g, "")}</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft JhengHei",sans-serif;max-width:860px;margin:0 auto;padding:18px;color:#0f172a;background:#f8fafc;line-height:1.45;}
  .book-cover{display:flex;justify-content:space-between;align-items:center;gap:14px;background:#fff;padding:18px;border-radius:14px;border:2px solid #0284c7;margin-bottom:16px;}
  .book-cover h1{margin:4px 0;font-size:24px;}
  .book-day{background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:14px;margin-bottom:14px;page-break-inside:avoid;}
  .book-day h2{margin:0 0 8px;font-size:16px;color:#0369a1;border-bottom:1px solid #e2e8f0;padding-bottom:4px;}
  table{width:100%;border-collapse:collapse;font-size:12.5px;}
  th,td{border:1px solid #e2e8f0;padding:6px 7px;vertical-align:top;}
  th{background:#f1f5f9;font-size:11px;text-align:left;}
  a{color:#0284c7;font-weight:700;text-decoration:none;}
  @media print{body{background:#fff;padding:0;}.book-day{border-color:#94a3b8;}}
</style></head><body>${body}</body></html>`;
  }

  function downloadOfflineHtml() {
    const app = getApp();
    if (!app.state?.plan?.days?.length) return app.showToast?.("請先生成行程！");
    const html = buildStandaloneHtml(app.state.plan);
    const title = ((document.getElementById("tripTitleInput")?.value || "").trim() || app.state.plan.title || "JPGO").replace(/[\\/:*?"<>|]/g, "_");
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `JPGO_離線手冊_${title}.html`;
    a.click();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 2000);
    app.showToast?.("📄 已下載單檔離線手冊（飛機上無網路可開）！");
  }

  function printA4Booklet() {
    const app = getApp();
    if (!app.state?.plan?.days?.length) return app.showToast?.("請先生成行程！");
    const root = document.getElementById("jpgoPrintRoot");
    if (root) {
      root.innerHTML = buildBookletInnerHtml(app.state.plan);
    }
    try { window.print?.(); } catch {}
  }

  function openPrintModal() {
    const app = getApp();
    if (!app.state?.plan?.days?.length) return app.showToast?.("請先生成行程再列印或匯出離線手冊！");
    if (typeof app.ensureRegionDetails === "function") {
      const regs = new Set();
      app.state.plan.days.flat().forEach(id => {
        const p = app.placeById?.get(id);
        if (p?.region) regs.add(p.region);
      });
      regs.forEach(r => { try { app.ensureRegionDetails(r); } catch {} });
    }
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = app.openFeatureModal?.("print-offline");
    if (!modal) return;
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>📄 ${esc(app.t?.("printModalTitle") || "A4 列印紙本小冊 & 離線單檔 HTML")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="font-size:12.5px;color:var(--muted);line-height:1.55;">
          ${sc("• ")}<strong>${sc("A4 紙本小冊")}</strong>${sc("：含內嵌向量 QR Code、分天行程表與 110/119/辦事處緊急電話，長輩或無網路備份超實用。")}<br/>
          ${sc("• ")}<strong>${sc("單檔離線 .html")}</strong>${sc("：把整趟行程壓成 1 個獨立檔案存手機／LINE，在飛機上 0 訊號照樣查！")}
        </div>
        <button class="btn btn-primary" type="button" style="min-height:46px;font-weight:900;" onclick="window.JpgoPrintOffline.printA4Booklet()">${sc("🖨️ 列印 / 存成 A4 PDF 紙本手冊")}</button>
        <button class="btn" type="button" style="min-height:46px;font-weight:800;" onclick="window.JpgoPrintOffline.downloadOfflineHtml()">${sc("📄 下載單檔離線網頁 (.html)")}</button>
      </div>
    `;
  }

  window.JpgoPrintOffline = {
    buildQrSvg,
    buildStandaloneHtml,
    downloadOfflineHtml,
    printA4Booklet,
    openModal: openPrintModal,
  };

  // ============================================================
  // 💰 #19 Trip Budget Dashboard (Budget / Mid / Luxury + FX)
  // ============================================================
  const BUDGET_TIERS = {
    budget: { label: "省錢背包", lodgingNight: 7500, foodDay: 4000, ticketSpot: 600, driveDay: 7500 },
    mid: { label: "舒適標準", lodgingNight: 16500, foodDay: 7500, ticketSpot: 1200, driveDay: 11000 },
    luxury: { label: "享受奢華", lodgingNight: 42000, foodDay: 16000, ticketSpot: 2500, driveDay: 19000 },
  };

  const CASH_ONLY_RE = /市場|朝市|屋台|橫丁|横丁|商店街|茶屋|甘味|餃子|うどん|そば|拉麵|ラーメン|立ち食い|居酒屋|錢湯|銭湯/i;
  const RURAL_CASH_PREFS = new Set(["青森縣", "岩手縣", "秋田縣", "山形縣", "鳥取縣", "島根縣", "高知縣", "德島縣", "佐賀縣", "宮崎縣", "鹿兒島縣"]);

  function estimateCashRisk(plan) {
    const app = getApp();
    const nDays = Math.max(1, plan?.days?.length || 1);
    const stops = (plan?.days || []).flat().map(id => app.placeById?.get(id)).filter(Boolean);
    const cashSpots = stops.filter(p => {
      if (p.cat === "拉麵・麵類" || p.cat === "神社・寺廟・城堡・文化") return true;
      if (RURAL_CASH_PREFS.has(p.pref)) return true;
      return CASH_ONLY_RE.test(`${p.title || ""} ${p.ja || ""} ${p.note || ""}`);
    });
    const recommendedCashJpy = Math.max(10000, Math.ceil((nDays * 3500 + cashSpots.length * 1500) / 5000) * 5000);
    const twdRate = window.JpgoTaxFx?.getRate?.("TWD") || 0.215;
    return {
      level: cashSpots.length >= 4 ? "high" : (cashSpots.length >= 2 ? "med" : "low"),
      cashSpotCount: cashSpots.length,
      sampleNames: cashSpots.slice(0, 3).map(p => (app.displayPlaceTitle ? app.displayPlaceTitle(p) : p.title)),
      recommendedCashJpy,
      recommendedCashTwd: Math.round(recommendedCashJpy * twdRate),
    };
  }

  function estimateBudget(plan, tier = "mid", opts = {}) {
    const app = getApp();
    const spec = BUDGET_TIERS[tier] || BUDGET_TIERS.mid;
    const nDays = Math.max(1, plan?.days?.length || 1);
    const nNights = Math.max(0, nDays - 1);
    const stops = (plan?.days || []).flat().map(id => app.placeById?.get(id)).filter(Boolean);
    const foodStops = stops.filter(p => /拉麵|壽司|燒肉|咖啡/.test(p.cat)).length;
    const sightStops = stops.filter(p => /神社|自然/.test(p.cat)).length;

    const hol = window.JpgoSeasonAstro?.checkTripHolidayAlerts?.(app.state?.planStartDate, nDays) || { lodgingMult: 1.0, level: "none" };
    const lodging = Math.round(nNights * spec.lodgingNight * (hol.lodgingMult || 1.0));
    const food = Math.round(nDays * spec.foodDay * (1 + Math.min(0.35, foodStops * 0.02)));
    const tickets = Math.round(sightStops * spec.ticketSpot);

    let transport = 0;
    const isDrive = (plan?.travelMode || app.state?.planTravelMode) === "drive";
    if (isDrive) {
      transport = nDays * spec.driveDay;
    } else {
      const passIds = plan?.resolvedPassIds || [];
      const activePasses = passIds
        .map(id => (app.JAPAN_PASSES || []).find(ps => ps.id === id))
        .filter(Boolean);
      const roi = (activePasses.length && window.JpgoPassRoi?.estimatePassRoi)
        ? window.JpgoPassRoi.estimatePassRoi(activePasses, plan)
        : null;
      transport = roi?.passCostJpy || Math.round(nDays * 1600 + 3200);
    }

    const shopping = Math.max(0, Number(opts.shoppingJpy ?? 20000));
    const flightTwd = Math.max(0, Number(opts.flightTwd ?? 12000));
    const twdRate = window.JpgoTaxFx?.getRate?.("TWD") || 0.215;
    const localJpy = transport + lodging + food + tickets + shopping;
    const localTwd = Math.round(localJpy * twdRate);
    const totalTwd = localTwd + flightTwd;
    const cashRisk = estimateCashRisk(plan);

    return {
      tier,
      label: spec.label,
      nDays,
      nNights,
      lodgingMult: hol.lodgingMult || 1.0,
      transport,
      lodging,
      food,
      tickets,
      shopping,
      localJpy,
      localTwd,
      flightTwd,
      totalTwd,
      perDayJpy: Math.round(localJpy / nDays),
      cashRisk,
    };
  }

  let budgetState = { tier: "mid", shoppingJpy: 20000, flightTwd: 12000 };

  function renderBudgetModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal || !app.state?.plan) return;
    const b = estimateBudget(app.state.plan, budgetState.tier, budgetState);
    const conv = v => (window.JpgoTaxFx?.convertFromJpy?.(v, "TWD") ?? Math.round(v * 0.215)).toLocaleString();
    const bars = [
      ["🏨 住宿", b.lodging, "#6366f1"],
      ["🍜 餐飲", b.food, "#f59e0b"],
      ["🚄 交通", b.transport, "#0ea5e9"],
      ["🎟️ 門票", b.tickets, "#22c55e"],
      ["🛍️ 購物", b.shopping, "#ec4899"],
    ];

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>💰 ${esc(app.t?.("budgetModalTitle") || "整趟旅遊預算儀表板")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
          ${Object.entries(BUDGET_TIERS).map(([k, v]) => `<button class="btn ${budgetState.tier === k ? "btn-primary" : ""}" type="button" onclick="window.JpgoBudget.setTier('${k}')">${esc(sc(v.label))}</button>`).join("")}
        </div>
        <div class="hud-card" style="text-align:center;">
          <div style="font-size:11.5px;color:var(--muted);">${sc("當地總預算（不含機票）")}</div>
          <div style="font-size:28px;font-weight:900;color:var(--accent);">¥${b.localJpy.toLocaleString()}</div>
          <div style="font-size:12.5px;font-weight:700;">≈ NT$ ${b.localTwd.toLocaleString()}${sc("｜含機票約 ")}<strong>NT$ ${b.totalTwd.toLocaleString()}</strong></div>
          ${b.lodgingMult > 1 ? `<div style="font-size:11px;color:var(--accent-2);font-weight:700;">${sc("⚠️ 已含連假住宿漲幅")} ×${b.lodgingMult.toFixed(2)}</div>` : ""}
        </div>
        <div class="budget-stack-bar">
          ${bars.map(([, val, col]) => `<span style="width:${Math.max(2, (val / Math.max(1, b.localJpy)) * 100).toFixed(1)}%;background:${col};"></span>`).join("")}
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;font-size:12.5px;">
          ${bars.map(([lbl, val, col]) => `<div style="display:flex;justify-content:space-between;"><span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${col};margin-right:6px;"></i>${sc(lbl)}</span><span><strong>¥${val.toLocaleString()}</strong> (NT$${conv(val)})</span></div>`).join("")}
        </div>
        <div class="planner-grid">
          <div class="planner-field">
            <label for="bgtShopInp">${sc("購物預留 (JPY)")}</label>
            <input id="bgtShopInp" type="number" value="${budgetState.shoppingJpy}" step="5000" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" onchange="window.JpgoBudget.setOpt('shoppingJpy', Number(this.value))" />
          </div>
          <div class="planner-field">
            <label for="bgtFlightInp">${sc("來回機票 (TWD)")}</label>
            <input id="bgtFlightInp" type="number" value="${budgetState.flightTwd}" step="1000" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" onchange="window.JpgoBudget.setOpt('flightTwd', Number(this.value))" />
          </div>
        </div>
        ${(() => {
          const cr = b.cashRisk || { level: "low", cashSpotCount: 0, sampleNames: [], recommendedCashJpy: 10000, recommendedCashTwd: 2150 };
          const lvIcon = cr.level === "high" ? "🔴" : (cr.level === "med" ? "🟡" : "🟢");
          const lvLabel = sc(cr.level === "high" ? "高現金需求" : (cr.level === "med" ? "中現金需求" : "低現金需求"));
          return `<div class="budget-cash-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>${sc("💴 現金攜帶建議 & 只收現金風險")}</strong>
              <span class="budget-cash-badge is-${cr.level}">${lvIcon} ${lvLabel} (${cr.cashSpotCount} ${sc("站")})</span>
            </div>
            <div style="font-size:15px;font-weight:900;color:var(--accent);margin-top:3px;">${sc("建議準備")} ¥${cr.recommendedCashJpy.toLocaleString()} <span style="font-size:12px;color:var(--muted);font-weight:700;">(${sc("約")} NT$${cr.recommendedCashTwd.toLocaleString()})</span></div>
            ${cr.sampleNames.length ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${sc("可能只收現金：")}${cr.sampleNames.map(esc).join("、")}</div>` : ""}
            <div style="font-size:11px;color:var(--muted);margin-top:3px;">${sc("💡 拉麵食券機、神社御朱印與老舖多收現金；臨時不夠可用 7-Eleven／Lawson ATM 提領，也記得留現金加值 Suica。")}</div>
          </div>`;
        })()}
      </div>
    `;
  }

  function openBudgetModal() {
    const app = getApp();
    if (!app.state?.plan?.days?.length) return app.showToast?.("請先生成行程！");
    if (!app.openFeatureModal?.("budget")) return;
    renderBudgetModal();
  }
  function setTier(t) { budgetState.tier = t; renderBudgetModal(); }
  function setOpt(k, v) { budgetState[k] = Math.max(0, Number(v) || 0); renderBudgetModal(); }

  window.JpgoBudget = { BUDGET_TIERS, estimateBudget, estimateCashRisk, openModal: openBudgetModal, setTier, setOpt };

  // ============================================================
  // 💸 #31 No-Login Companion Expense Split (localStorage + LINE Copy)
  // ============================================================
  const SPLIT_KEY = "jpgo_split_v1";

  function loadSplit() {
    try {
      const d = JSON.parse(localStorage.getItem(SPLIT_KEY) || "null");
      if (d && Array.isArray(d.members) && d.members.length > 0 && Array.isArray(d.expenses)) return d;
    } catch {}
    return { members: ["我", "旅伴 A"], expenses: [] };
  }

  function saveSplit(d) {
    try { localStorage.setItem(SPLIT_KEY, JSON.stringify(d)); } catch {}
  }

  function computeSettlements(data, ratesOverride = null) {
    const getR = ccy => {
      if (ccy === "JPY") return 1;
      const r = ratesOverride?.[ccy] ?? window.JpgoTaxFx?.getRate?.(ccy) ?? (ccy === "TWD" ? 0.215 : 1);
      return r > 0 ? (1 / r) : 1; // convert ccy -> JPY
    };

    const balances = {};
    (data.members || []).forEach(m => { balances[m] = 0; });

    (data.expenses || []).forEach(ex => {
      const amtJpy = Number(ex.amount || 0) * getR(ex.ccy || "JPY");
      const payer = ex.payer;
      const parts = Array.isArray(ex.participants) && ex.participants.length > 0 ? ex.participants : data.members;
      const share = amtJpy / parts.length;
      if (payer in balances) balances[payer] += amtJpy;
      parts.forEach(p => { if (p in balances) balances[p] -= share; });
    });

    const debtors = [];
    const creditors = [];
    Object.entries(balances).forEach(([name, bal]) => {
      if (bal < -1) debtors.push({ name, amt: -bal });
      else if (bal > 1) creditors.push({ name, amt: bal });
    });
    debtors.sort((a, b) => b.amt - a.amt);
    creditors.sort((a, b) => b.amt - a.amt);

    const twdPerJpy = ratesOverride?.TWD ?? window.JpgoTaxFx?.getRate?.("TWD") ?? 0.215;
    const transfers = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amt, creditors[j].amt);
      if (pay >= 1) {
        const jpy = Math.round(pay);
        transfers.push({ from: debtors[i].name, to: creditors[j].name, jpy, twd: Math.round(jpy * twdPerJpy) });
      }
      debtors[i].amt -= pay;
      creditors[j].amt -= pay;
      if (debtors[i].amt < 1) i++;
      if (creditors[j].amt < 1) j++;
    }
    return { balances, transfers };
  }

  function buildLineSummaryText(data, settle) {
    const lines = ["💸 JPGO 旅伴分帳結算"];
    lines.push(`成員：${data.members.join("、")}`);
    lines.push(`共 ${data.expenses.length} 筆花費：`);
    data.expenses.forEach(ex => {
      lines.push(`• ${ex.title}：${ex.ccy === "TWD" ? "NT$" : "¥"}${Number(ex.amount).toLocaleString()}（${ex.payer} 付）`);
    });
    lines.push("--- 結算轉帳 ---");
    if (!settle.transfers.length) lines.push("✅ 大家已兩清！");
    else settle.transfers.forEach(t => lines.push(`➡️ ${t.from} 給 ${t.to}：¥${t.jpy.toLocaleString()}（約 NT$${t.twd.toLocaleString()}）`));
    return lines.join("\n");
  }

  function renderSplitModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const data = loadSplit();
    const settle = computeSettlements(data);

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>💸 ${esc(app.t?.("splitModalTitle") || "免登入旅伴分帳（自動換算匯率）")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;">
          ${data.members.map(m => `<span class="season-chip">${esc(m)} ${data.members.length > 1 ? `<b style="cursor:pointer;margin-left:3px;" onclick="window.JpgoSplit.removeMember('${esc(m)}')">×</b>` : ""}</span>`).join("")}
          <input id="splitMemberInp" type="text" placeholder="${sc("新旅伴")}" style="width:76px;padding:3px 6px;border-radius:7px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:11.5px;" />
          <button class="mini-btn" type="button" onclick="window.JpgoSplit.addMember()">${sc("+人")}</button>
        </div>
        <div class="hud-card" style="gap:6px;">
          <input id="splitTitleInp" type="text" placeholder="${sc("項目（例：一蘭拉麵／Suica）")}" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12.5px;" />
          <div style="display:grid;grid-template-columns:1fr 78px 94px;gap:5px;">
            <input id="splitAmtInp" type="number" placeholder="${sc("金額")}" style="width:100%;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12.5px;" />
            <select id="splitCcySel" style="padding:6px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;">
              <option value="JPY">JPY</option><option value="TWD">TWD</option>
            </select>
            <select id="splitPayerSel" style="padding:6px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;">
              ${data.members.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("")}
            </select>
          </div>
          <button class="btn btn-primary" type="button" onclick="window.JpgoSplit.addExpense()">${sc("➕ 新增花費")}</button>
        </div>
        <div style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;">
          ${data.expenses.map(ex => `
            <div class="split-settle-row">
              <span><strong>${esc(ex.title)}</strong> · ${esc(ex.payer)} ${sc("付")} ${ex.ccy === "TWD" ? "NT$" : "¥"}${Number(ex.amount).toLocaleString()}</span>
              <button class="mini-btn" type="button" onclick="window.JpgoSplit.removeExpense('${esc(ex.id)}')">✕</button>
            </div>
          `).join("") || `<div style="font-size:11.5px;color:var(--muted);">${sc("尚無花費紀錄，先新增第一筆拉麵或車票吧！")}</div>`}
        </div>
        <div class="hud-card" style="background:rgba(14,165,233,0.09);">
          <div class="hud-card-kicker">${sc("📊 最佳最少筆數結算")}</div>
          ${settle.transfers.map(t => `<div style="font-size:13px;font-weight:800;">➡️ ${esc(t.from)} → ${esc(t.to)}：¥${t.jpy.toLocaleString()}（${sc("約")} NT$${t.twd.toLocaleString()}）</div>`).join("") || `<div style="font-size:12px;">${sc("✅ 目前所有人已兩清！")}</div>`}
        </div>
        <button class="btn btn-primary" type="button" onclick="window.JpgoSplit.copyLine()">${sc("📋 一鍵複製 LINE 分帳明細")}</button>
      </div>
    `;
  }

  function openSplitModal() {
    if (!getApp().openFeatureModal?.("split")) return;
    renderSplitModal();
  }
  function addMember() {
    const name = String(document.getElementById("splitMemberInp")?.value || "").trim();
    if (!name) return;
    const d = loadSplit();
    if (!d.members.includes(name)) d.members.push(name);
    saveSplit(d);
    renderSplitModal();
  }
  function removeMember(name) {
    const d = loadSplit();
    if (d.members.length <= 1) return;
    d.members = d.members.filter(m => m !== name);
    saveSplit(d);
    renderSplitModal();
  }
  function addExpense() {
    const title = String(document.getElementById("splitTitleInp")?.value || "").trim();
    const amount = Number(document.getElementById("splitAmtInp")?.value || 0);
    const ccy = document.getElementById("splitCcySel")?.value || "JPY";
    const payer = document.getElementById("splitPayerSel")?.value || loadSplit().members[0];
    if (!title || !(amount > 0)) return getApp().showToast?.("請輸入項目名稱與正確金額");
    const d = loadSplit();
    d.expenses.unshift({ id: `e${Date.now()}`, title, amount, ccy, payer, participants: d.members.slice() });
    saveSplit(d);
    renderSplitModal();
  }
  function removeExpense(id) {
    const d = loadSplit();
    d.expenses = d.expenses.filter(e => e.id !== id);
    saveSplit(d);
    renderSplitModal();
  }
  function copyLine() {
    const d = loadSplit();
    const txt = buildLineSummaryText(d, computeSettlements(d));
    try { navigator.clipboard?.writeText?.(txt); } catch {}
    getApp().showToast?.("📋 已複製 LINE 分帳明細！");
  }

  window.JpgoSplit = {
    loadSplit,
    computeSettlements,
    buildLineSummaryText,
    openModal: openSplitModal,
    addMember,
    removeMember,
    addExpense,
    removeExpense,
    copyLine,
  };
})();
