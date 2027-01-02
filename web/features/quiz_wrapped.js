// JPGO v40 Feature Module: #34 Year-in-Review Wrapped + #10 8-Question Meme Personality Quiz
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

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawQr(ctx, text, x, y, sizePx) {
    if (typeof window.JpgoPoster?.drawQrOnCanvas === "function") {
      window.JpgoPoster.drawQrOnCanvas(ctx, text, x, y, sizePx);
      return;
    }
    const mat = window.JpgoPoster?.generateQrMatrix?.(text);
    if (!mat) return;
    const n = mat.length;
    const quiet = 4;
    const mod = sizePx / (n + quiet * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, sizePx, sizePx);
    ctx.fillStyle = "#0f172a";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          ctx.fillRect(Math.floor(x + (c + quiet) * mod), Math.floor(y + (r + quiet) * mod), Math.ceil(mod), Math.ceil(mod));
        }
      }
    }
  }

  function downloadDataUrl(dataUrl, fileName) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = fileName;
    a.click();
  }

  async function shareCanvasOrDownload(canvas, fileName, titleText) {
    try {
      if (typeof canvas.toBlob === "function" && navigator.canShare) {
        const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
        if (blob && typeof File === "function") {
          const file = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ title: titleText, files: [file] });
            return;
          }
        }
      }
    } catch {}
    downloadDataUrl(canvas.toDataURL("image/png"), fileName);
  }

  // ============================================================
  // 🎁 #34 Japan Travel Year-in-Review (Wrapped Style + 9:16 PNG)
  // ============================================================
  const wrappedState = { slide: 0 };

  function computeStats() {
    const app = getApp();
    const visitedIds = Array.from(app.userState?.visited || []);
    const starredIds = Array.from(app.userState?.starred || []);
    const planIds = (app.state?.plan?.days || []).flat();

    let sourceKind = "visited";
    let ids = visitedIds;
    if (ids.length === 0) {
      if (starredIds.length > 0) {
        sourceKind = "starred";
        ids = starredIds;
      } else if (planIds.length > 0) {
        sourceKind = "plan";
        ids = planIds;
      } else {
        sourceKind = "empty";
        ids = [];
      }
    }

    const places = ids.map(id => app.placeById?.get(id)).filter(Boolean);
    const prefCounts = {};
    const regionCounts = {};
    const catCounts = {};
    let animeCount = 0;

    places.forEach(p => {
      if (p.pref && p.pref !== "自訂" && p.pref !== "聖地") prefCounts[p.pref] = (prefCounts[p.pref] || 0) + 1;
      if (p.region && p.region !== "自訂" && p.region !== "聖地") regionCounts[p.region] = (regionCounts[p.region] || 0) + 1;
      if (p.cat) catCounts[p.cat] = (catCounts[p.cat] || 0) + 1;
      if (p.isAnimeStop) animeCount++;
    });

    const sortTop = obj => Object.entries(obj).sort((a, b) => b[1] - a[1]);
    const topPrefs = sortTop(prefCounts);
    const topRegions = sortTop(regionCounts);
    const topCats = sortTop(catCounts);

    const visitedByPref = window.JpgoConquestMap?.getVisitedByPref?.() || {};
    const conqueredPrefs = visitedIds.length > 0
      ? Object.values(visitedByPref).filter(n => n > 0).length
      : topPrefs.length;

    let estKm = 0;
    if (places.length >= 2) {
      const sorted = places.slice().sort((a, b) => (a.lat - b.lat) || (a.lng - b.lng));
      for (let i = 0; i < sorted.length - 1; i++) {
        const d = app.haversineKm ? app.haversineKm(sorted[i].lat, sorted[i].lng, sorted[i + 1].lat, sorted[i + 1].lng) : 0;
        if (d <= 250) estKm += d * 1.15;
      }
    }
    if (sourceKind === "plan" && app.planDayMetrics?.size > 0) {
      let sum = 0;
      app.planDayMetrics.forEach(m => { if (Number.isFinite(m?.totalKm)) sum += m.totalKm; });
      if (sum > 0) estKm = sum;
    }

    const estSteps = Math.round(places.length * 2450 + Math.min(220, estKm) * 180);
    const topPref = topPrefs[0]?.[0] || "東京都";
    const topRegion = topRegions[0]?.[0] || "關東";
    const topCat = topCats[0]?.[0] || "景點美食";

    let personaTitle = "日本新手村探索者";
    let personaBadge = "🌱 ROOKIE";
    let personaRoast = "剛打開地圖還沒踩點，先按一鍵規劃出發吧！";

    if (conqueredPrefs >= 20 || visitedIds.length >= 60) {
      personaTitle = "列島制霸・調查兵團長";
      personaBadge = "👑 LEGEND";
      personaRoast = "護照蓋章蓋到海關以為你在日本上班。";
    } else if (animeCount >= 3) {
      personaTitle = "次元穿越・聖地巡禮魔人";
      personaBadge = "🎬 OTAKU";
      personaRoast = "走進二次元取景地比逛百貨公司還熟門熟路。";
    } else if (/拉麵|燒肉|壽司|咖啡/.test(topCat) && places.length >= 5) {
      personaTitle = "無情熱量・碳水掃蕩機";
      personaBadge = "🍜 FOODIE";
      personaRoast = "別人的行程看古蹟，你的行程是靠血糖指標串起來的。";
    } else if (topCat.includes("溫泉") && places.length >= 3) {
      personaTitle = "溫泉溶解・人間水豚";
      personaBadge = "♨️ CHILL";
      personaRoast = "能泡湯就絕不走路，人生巔峰就是退房前再泡一次。";
    } else if (topCat.includes("購物") && places.length >= 3) {
      personaTitle = "行李超重・免稅戰神";
      personaBadge = "🛍️ SHOPPER";
      personaRoast = "登機箱拉鍊的承受極限就是你旅行的盡頭。";
    } else if (places.length >= 8) {
      personaTitle = "特種兵潛力・地圖收藏家";
      personaBadge = "🥾 EXPLORER";
      personaRoast = "膝蓋還沒壞之前，這趟日本你絕對不會放過任何一站。";
    }

    return {
      sourceKind,
      totalVisited: visitedIds.length,
      totalStarred: starredIds.length,
      sampleCount: places.length,
      conqueredPrefs,
      topPref,
      topPrefCount: topPrefs[0]?.[1] || 0,
      topRegion,
      topCat,
      topCatCount: topCats[0]?.[1] || 0,
      topCats: topCats.slice(0, 3),
      topPrefs: topPrefs.slice(0, 3),
      estKm: Math.round(estKm * 10) / 10,
      estSteps,
      animeCount,
      personaTitle,
      personaBadge,
      personaRoast,
      year: new Date().getFullYear(),
    };
  }

  function buildWrappedCanvas(statsArg) {
    const app = getApp();
    const s = statsArg || computeStats();
    const W = 1080, H = 1920;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0b1120");
    bg.addColorStop(0.45, "#1e1b4b");
    bg.addColorStop(0.8, "#4c1d95");
    bg.addColorStop(1, "#0ea5e9");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.arc(920, 260, 280, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(140, 1460, 240, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    roundRect(ctx, 68, 72, 420, 58, 29);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    ctx.font = "900 28px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(`JPGO ${s.year} WRAPPED`, 104, 111);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 72px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText("我的日本年度回顧", 68, 230);

    ctx.fillStyle = "#c4b5fd";
    ctx.font = "700 30px 'Segoe UI','Microsoft JhengHei',sans-serif";
    const subLabel = s.sourceKind === "visited"
      ? "依據你的 ✅ 已去過足跡統計"
      : (s.sourceKind === "starred" ? "預覽模式：依據你的 ⭐ 收藏清單" : (s.sourceKind === "plan" ? "預覽模式：依據你的自動規劃路線" : "立即開始收藏與踩點吧！"));
    ctx.fillText(subLabel, 68, 286);

    // Big hero KPI box
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    roundRect(ctx, 68, 340, W - 136, 300, 32);
    ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.font = "800 30px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(s.sourceKind === "visited" ? "累計踩點數" : "清單精選站數", 112, 412);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 132px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(String(s.sampleCount), 112, 560);
    ctx.fillStyle = "#7dd3fc";
    ctx.font = "800 42px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(`${s.conqueredPrefs} / 47 都道府縣`, 470, 540);

    // Top preference cards
    const cards = [
      { lbl: "最愛都道府縣", val: app.displayPref?.(s.topPref) || s.topPref, sub: `${s.topPrefCount} 處` },
      { lbl: "最癡迷分類", val: String(s.topCat).slice(0, 8), sub: `${s.topCatCount} 處` },
      { lbl: "預估移動距離", val: `${s.estKm} km`, sub: `跨 ${s.conqueredPrefs} 縣` },
      { lbl: "預估累積步數", val: s.estSteps.toLocaleString(), sub: "膝蓋辛苦了" },
    ];
    const cw = (W - 136 - 28) / 2;
    const ch = 178;
    cards.forEach((c, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = 68 + col * (cw + 28);
      const cy = 680 + row * (ch + 24);
      ctx.fillStyle = "rgba(15,23,42,0.45)";
      roundRect(ctx, cx, cy, cw, ch, 26);
      ctx.fill();
      ctx.fillStyle = "#a5f3fc";
      ctx.font = "700 26px 'Segoe UI','Microsoft JhengHei',sans-serif";
      ctx.fillText(c.lbl, cx + 30, cy + 52);
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 46px 'Segoe UI','Microsoft JhengHei',sans-serif";
      ctx.fillText(c.val, cx + 30, cy + 114);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 22px 'Segoe UI','Microsoft JhengHei',sans-serif";
      ctx.fillText(c.sub, cx + 30, cy + 152);
    });

    // Persona badge banner
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    roundRect(ctx, 68, 1106, W - 136, 360, 32);
    ctx.fill();
    ctx.fillStyle = "#facc15";
    ctx.font = "900 30px 'Segoe UI',sans-serif";
    ctx.fillText(s.personaBadge, 112, 1180);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 62px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(s.personaTitle, 112, 1272);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 32px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(s.personaRoast.slice(0, 22), 112, 1360);
    if (s.personaRoast.length > 22) {
      ctx.fillText(s.personaRoast.slice(22, 46), 112, 1412);
    }

    // Bottom QR strip
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, 68, 1606, W - 136, 232, 28);
    ctx.fill();
    drawQr(ctx, "https://jpgo-japan-map.jl-dev3702.workers.dev/", 92, 1626, 192);
    ctx.fillStyle = "#0f172a";
    ctx.font = "900 36px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("掃碼產生你的年度戰報", 322, 1692);
    ctx.fillStyle = "#475569";
    ctx.font = "600 24px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("JPGO｜日本玩爆地圖 · 免費免登入", 322, 1742);
    ctx.fillStyle = "#0284c7";
    ctx.font = "700 22px 'Segoe UI',sans-serif";
    ctx.fillText("jpgo-japan-map.jl-dev3702.workers.dev", 322, 1796);

    return canvas;
  }

  function renderWrappedSlide() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const s = computeStats();
    const idx = wrappedState.slide;

    let slideBody = "";
    if (idx === 0) {
      slideBody = `
        <div class="wrapped-slide slide-a">
          <div class="wrapped-kicker">${s.year} JAPAN FOOTPRINT</div>
          <div class="wrapped-big">${s.sampleCount}</div>
          <div class="wrapped-sub">${sc(s.sourceKind === "visited" ? "你已點亮的日本足跡站數" : (s.sourceKind === "empty" ? "尚無足跡紀錄，歡迎先收藏或排路線預覽" : "預覽模式：統計你的收藏／規劃站數"))}</div>
          <div class="wrapped-pill">${s.conqueredPrefs} / 47 ${sc("都道府縣已觸及")}</div>
        </div>
      `;
    } else if (idx === 1) {
      slideBody = `
        <div class="wrapped-slide slide-b">
          <div class="wrapped-kicker">TOP OBSESSION</div>
          <div class="wrapped-big" style="font-size:32px;">${esc(app.displayPref?.(s.topPref) || s.topPref)}</div>
          <div class="wrapped-sub">你最偏愛的大區域：<strong>${esc(app.displayRegion?.(s.topRegion) || s.topRegion)}</strong></div>
          <div class="wrapped-pill">最癡迷分類：${esc(app.displayCat?.(s.topCat) || s.topCat)} (${s.topCatCount})</div>
          <div class="wrapped-mini-list">
            ${s.topPrefs.map(([p, n], i) => `<span>#${i + 1} ${esc(app.displayPref?.(p) || p)} (${n})</span>`).join("")}
          </div>
        </div>
      `;
    } else if (idx === 2) {
      slideBody = `
        <div class="wrapped-slide slide-c">
          <div class="wrapped-kicker">LEGS & STAMINA</div>
          <div class="wrapped-big">${s.estSteps.toLocaleString()}</div>
          <div class="wrapped-sub">預估累積步數 · 移動距離約 <strong>${s.estKm} km</strong></div>
          <div class="wrapped-pill">${s.animeCount > 0 ? `🎬 動漫聖地踩點 ${s.animeCount} 處` : "建議旅行回來立刻貼撒隆巴斯"}</div>
        </div>
      `;
    } else {
      const canvas = buildWrappedCanvas(s);
      const dataUrl = canvas.toDataURL("image/png");
      slideBody = `
        <div class="wrapped-slide slide-d" style="padding:10px;">
          <div class="wrapped-kicker">${esc(s.personaBadge)}</div>
          <div style="font-size:20px;font-weight:900;margin-bottom:4px;">${esc(s.personaTitle)}</div>
          <div style="font-size:12px;opacity:.92;margin-bottom:8px;">${esc(s.personaRoast)}</div>
          <img src="${dataUrl}" alt="JPGO Wrapped" style="max-width:100%;max-height:42vh;border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,0.35);" />
          <div style="display:flex;gap:8px;justify-content:center;margin-top:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" id="btnDownloadWrappedPng" type="button">📥 下載 9:16 回顧卡</button>
            <button class="btn" id="btnShareWrappedPng" type="button">📤 分享戰報</button>
          </div>
        </div>
      `;
    }

    const dots = [0, 1, 2, 3].map(i => `<span class="wrapped-dot ${i === idx ? "active" : ""}" onclick="window.JpgoWrapped.goSlide(${i})"></span>`).join("");
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🎁 ${esc(app.t?.("wrappedModalTitle") || "JPGO 年度日本旅遊回顧")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        ${slideBody}
        <div class="wrapped-nav">
          <button class="mini-btn" type="button" ${idx === 0 ? "disabled" : ""} onclick="window.JpgoWrapped.goSlide(${Math.max(0, idx - 1)})">${sc("← 上一頁")}</button>
          <div class="wrapped-dots">${dots}</div>
          <button class="mini-btn" type="button" ${idx === 3 ? "disabled" : ""} onclick="window.JpgoWrapped.goSlide(${Math.min(3, idx + 1)})">${sc("下一頁 →")}</button>
        </div>
      </div>
    `;

    if (idx === 3) {
      const c = buildWrappedCanvas(s);
      const dl = document.getElementById("btnDownloadWrappedPng");
      if (dl) dl.onclick = () => downloadDataUrl(c.toDataURL("image/png"), `JPGO_${s.year}_年度旅遊回顧.png`);
      const sh = document.getElementById("btnShareWrappedPng");
      if (sh) sh.onclick = () => shareCanvasOrDownload(c, `JPGO_${s.year}_年度旅遊回顧.png`, "JPGO 年度日本旅遊回顧");
    }
  }

  function openWrappedModal() {
    const modal = getApp().openFeatureModal?.("wrapped");
    if (!modal) return;
    wrappedState.slide = 0;
    renderWrappedSlide();
  }

  function goSlide(n) {
    wrappedState.slide = Math.max(0, Math.min(3, Number(n) || 0));
    renderWrappedSlide();
  }

  window.JpgoWrapped = {
    computeStats,
    buildWrappedCanvas,
    openModal: openWrappedModal,
    goSlide,
  };

  // ============================================================
  // 🧪 #10 8-Question Japan Traveler Meme Personality Quiz
  // ============================================================
  const ARCHETYPES = {
    lazy_god: {
      id: "lazy_god",
      badge: "🛏️ 廢人宗師",
      title: "飯店床鋪守護神",
      roast: "機票買來就是為了在日本換個冷氣比較強的地方睡覺，一日一站已是極限，泡湯發呆才是真諦。",
      pace: 1,
      style: "onsen",
      area: "pref:神奈川縣",
      color1: "#1e3a5f",
      color2: "#0284c7",
    },
    adhd_cat: {
      id: "adhd_cat",
      badge: "☕ 散漫貓派",
      title: "ADHD 咖啡巷弄流浪家",
      roast: "原本要去清水寺，半路被烤地瓜跟貓咪咖啡吸走，行程表對你來說只是參考用建議書。",
      pace: 4,
      style: "cafe_shop",
      area: "pref:京都府",
      color1: "#581c87",
      color2: "#ec4899",
    },
    foodie_worth: {
      id: "foodie_worth",
      badge: "🍜 碳水詩人",
      title: "不負此行・美食雷達王",
      roast: "景點只是兩頓飯之間的消化運動，你對 Tabelog 分數的敏感度超越股市 K 線。",
      pace: 6,
      style: "food",
      area: "pref:大阪府",
      color1: "#9a3412",
      color2: "#f59e0b",
    },
    time_master: {
      id: "time_master",
      badge: "⏱️ 精算大師",
      title: "時間管理大師",
      roast: "地鐵哪節車廂門離電扶梯最近你都背下來，一小時塞兩站還游刃有餘，堪稱效率天花板。",
      pace: 8,
      style: "sights_food",
      area: "pref:東京都",
      color1: "#1e1b4b",
      color2: "#6366f1",
    },
    scout_march: {
      id: "scout_march",
      badge: "🥾 調查兵團",
      title: "特種兵行軍指揮官",
      roast: "心臟獻出來！早上六點半集合、日行兩萬五千步，沒有你拿不下的日本景點，只有還沒壞的膝蓋。",
      pace: 10,
      style: "sights_food",
      area: "pref:京都府",
      color1: "#1c2511",
      color2: "#4b5320",
    },
    gigachad_clone: {
      id: "gigachad_clone",
      badge: "⚡ 超頻怪物",
      title: "甲亢哥 × 影分身之術",
      roast: "睡覺是什麼？高鐵上補眠 12 分鐘就能繼續衝刺 20 站！建議旅伴出發前先簽免責聲明。",
      pace: 20,
      style: "balanced",
      area: "pref:東京都",
      color1: "#7f1d1d",
      color2: "#ea580c",
    },
  };

  const QUESTIONS = [
    {
      q: "1. 在日本旅行的第一個早上，你通常幾點自然醒？",
      opts: [
        { t: "11:00，飯店早餐錯過就算了", w: { lazy_god: 3, adhd_cat: 1 } },
        { t: "09:00，悠哉喝杯咖啡再出門", w: { adhd_cat: 2, foodie_worth: 2 } },
        { t: "07:00，趁觀光客睡著先拍空景", w: { time_master: 2, scout_march: 2 } },
        { t: "05:30，第一班電車跟我賽跑", w: { gigachad_clone: 3, scout_march: 1 } },
      ],
    },
    {
      q: "2. 看到想吃的名店拉麵要排隊 50 分鐘，你的反應？",
      opts: [
        { t: "直接回飯店叫外送或躺著", w: { lazy_god: 3 } },
        { t: "滑一下附近咖啡廳先跑走", w: { adhd_cat: 3 } },
        { t: "排！為了這口湯我可以", w: { foodie_worth: 3, time_master: 1 } },
        { t: "拍張照秒換下一站，絕不卡關", w: { scout_march: 2, gigachad_clone: 2 } },
      ],
    },
    {
      q: "3. 你理想中的「一天步行極限」大概是多少？",
      opts: [
        { t: "5,000 步以內，能坐車絕不走", w: { lazy_god: 3 } },
        { t: "10,000 步，走累就找甜點店坐下", w: { adhd_cat: 2, foodie_worth: 2 } },
        { t: "20,000 步，貼完撒隆巴斯明天繼續", w: { time_master: 1, scout_march: 3 } },
        { t: "35,000 步，走破球鞋才算有玩到", w: { gigachad_clone: 3, scout_march: 1 } },
      ],
    },
    {
      q: "4. 半夜 11 點走進日本超商，你會怎麼買？",
      opts: [
        { t: "只拿瓶水跟布丁回床躺", w: { lazy_god: 2, adhd_cat: 1 } },
        { t: "炸雞＋冰結＋飯糰＋限季甜點掃一籃", w: { foodie_worth: 3 } },
        { t: "順手備齊明早飯糰省 20 分鐘", w: { time_master: 3, scout_march: 1 } },
        { t: "能量飲灌下去繼續看明天攻略", w: { gigachad_clone: 3 } },
      ],
    },
    {
      q: "5. 突然下起傾盆大雨，你的備案策略是？",
      opts: [
        { t: "天助我也，回旅館泡湯補眠", w: { lazy_god: 3 } },
        { t: "隨便鑽進巷子咖啡廳放空聽雨", w: { adhd_cat: 3 } },
        { t: "立刻打開 JPGO 切換地下街美食", w: { foodie_worth: 2, time_master: 2 } },
        { t: "穿雨衣照走，雨中拍照更有電影感", w: { scout_march: 2, gigachad_clone: 2 } },
      ],
    },
    {
      q: "6. 你整理日本行李箱的哲學是？",
      opts: [
        { t: "帶最舒服的睡衣跟拖鞋優先", w: { lazy_god: 3 } },
        { t: "空半箱去裝戰利品與咖啡豆", w: { adhd_cat: 2, foodie_worth: 1 } },
        { t: "壓縮袋分門別類，連電源線都編號", w: { time_master: 3 } },
        { t: "背個 40L 登山包就能環島衝刺", w: { scout_march: 2, gigachad_clone: 2 } },
      ],
    },
    {
      q: "7. 旅途中最容易讓你失控掏出信用卡的是？",
      opts: [
        { t: "溫泉旅館升等露天風呂", w: { lazy_god: 3 } },
        { t: "選物店／古著／限時快閃甜點", w: { adhd_cat: 3 } },
        { t: "和牛燒肉、壽司 Omakase、排隊拉麵", w: { foodie_worth: 3 } },
        { t: "高鐵特快車票／JR Pass 省時間", w: { time_master: 2, scout_march: 1, gigachad_clone: 1 } },
      ],
    },
    {
      q: "8. 最後一天回程前只剩 2 小時，你會拿來幹嘛？",
      opts: [
        { t: "提早進機場貴賓室或椅子放空", w: { lazy_god: 2, time_master: 1 } },
        { t: "再去補一碗機場拉麵＋免稅零食", w: { foodie_worth: 3 } },
        { t: "逛完最後一間伴手禮店精準登機", w: { adhd_cat: 1, time_master: 2 } },
        { t: "手刀再衝最後一個順路神社打卡", w: { scout_march: 2, gigachad_clone: 3 } },
      ],
    },
  ];

  const quizState = { step: 0, answers: [] };

  function scoreAnswers(answers) {
    const scores = {};
    Object.keys(ARCHETYPES).forEach(k => { scores[k] = 0; });
    answers.forEach((optIdx, qIdx) => {
      const q = QUESTIONS[qIdx];
      const opt = q?.opts?.[optIdx];
      if (!opt || !opt.w) return;
      Object.entries(opt.w).forEach(([k, v]) => {
        scores[k] = (scores[k] || 0) + v;
      });
    });
    let bestId = "foodie_worth";
    let bestScore = -1;
    Object.entries(scores).forEach(([k, v]) => {
      if (v > bestScore) { bestScore = v; bestId = k; }
    });
    return { archetype: ARCHETYPES[bestId], scores };
  }

  function buildQuizPosterCanvas(arch) {
    const W = 1080, H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, arch.color1);
    bg.addColorStop(1, arch.color2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(255,255,255,0.16)";
    roundRect(ctx, 72, 76, 390, 58, 29);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 28px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("JPGO 日本旅人人格診斷", 104, 115);

    ctx.fillStyle = "#fde047";
    ctx.font = "800 42px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(arch.badge, 72, 240);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 72px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    ctx.fillText(arch.title, 72, 344);

    ctx.fillStyle = "rgba(0,0,0,0.28)";
    roundRect(ctx, 72, 420, W - 144, 340, 28);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 36px 'Segoe UI','Microsoft JhengHei','PingFang TC',sans-serif";
    const r = arch.roast;
    for (let i = 0; i < r.length; i += 21) {
      ctx.fillText(r.slice(i, i + 21), 112, 502 + Math.floor(i / 21) * 56);
    }

    ctx.fillStyle = "rgba(255,255,255,0.14)";
    roundRect(ctx, 72, 816, W - 144, 180, 26);
    ctx.fill();
    ctx.fillStyle = "#bae6fd";
    ctx.font = "700 28px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("系統推薦強度與區域", 112, 876);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 44px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText(`每日 ${arch.pace} 站 · ${arch.area.replace("pref:", "")}`, 112, 948);

    ctx.fillStyle = "#ffffff";
    roundRect(ctx, 72, 1068, W - 144, 210, 26);
    ctx.fill();
    drawQr(ctx, "https://jpgo-japan-map.jl-dev3702.workers.dev/", 96, 1088, 170);
    ctx.fillStyle = "#0f172a";
    ctx.font = "900 34px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("測測你是哪種日本旅人", 300, 1152);
    ctx.fillStyle = "#475569";
    ctx.font = "600 24px 'Segoe UI','Microsoft JhengHei',sans-serif";
    ctx.fillText("掃碼一鍵排你的專屬路線", 300, 1204);
    ctx.fillStyle = "#0284c7";
    ctx.font = "700 22px 'Segoe UI',sans-serif";
    ctx.fillText("jpgo-japan-map.jl-dev3702.workers.dev", 300, 1248);

    return canvas;
  }

  function applyArchetypePlan(archId) {
    const app = getApp();
    const arch = ARCHETYPES[archId] || ARCHETYPES.foodie_worth;
    app.closeFeatureModal?.();
    if (!app.state) return false;
    app.state.tripSubTab = "planner";
    app.state.planSource = "area";
    app.state.planPace = arch.pace;
    app.state.planStyle = arch.style;
    app.state.planArea = arch.area;
    app.state.planPassIds = [];
    app.state.planDrivePreset = "";
    if (arch.pace === 10 || arch.pace === 15) app.state.oliveThemeArmed = true;
    app.state.bgmMuted = false;
    app.state.bgmArmed = true;

    const pSel = document.getElementById("planPaceSelect");
    if (pSel) pSel.value = String(arch.pace);
    const sSel = document.getElementById("planStyleSelect");
    if (sSel) sSel.value = arch.style;
    const aSel = document.getElementById("planAreaSelect");
    if (aSel) aSel.value = arch.area;

    app.syncPlanPaceStyle?.(true);
    app.renderTripList?.();
    app.generateTripPlan?.();
    app.showToast?.(`🧪 已套用「${arch.title}」模式（每日 ${arch.pace} 站）！`);
    return true;
  }

  function renderQuizModal() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;

    if (quizState.step >= QUESTIONS.length) {
      const { archetype } = scoreAnswers(quizState.answers);
      const canvas = buildQuizPosterCanvas(archetype);
      const dataUrl = canvas.toDataURL("image/png");
      modal.innerHTML = `
        <div class="jpgo-modal-head">
          <span>🧪 診斷結果出爐！</span>
          <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
        <div class="jpgo-modal-body" style="gap:10px;align-items:center;text-align:center;">
          <div style="font-size:13px;font-weight:800;color:var(--accent);">${esc(archetype.badge)}</div>
          <div style="font-size:22px;font-weight:900;">${esc(archetype.title)}</div>
          <div style="font-size:12.5px;color:var(--muted);line-height:1.55;">${esc(archetype.roast)}</div>
          <img src="${dataUrl}" alt="Quiz Result" style="max-width:100%;max-height:36vh;border-radius:12px;box-shadow:0 8px 20px rgba(0,0,0,0.3);" />
          <button class="btn btn-primary" type="button" style="width:100%;min-height:46px;font-size:15px;font-weight:900;" onclick="window.JpgoQuiz.applyArchetypePlan('${esc(archetype.id)}')">⚡ 套用「${esc(archetype.title)}」一鍵排行程</button>
          <div style="display:flex;gap:8px;width:100%;justify-content:center;flex-wrap:wrap;">
            <button class="btn" id="btnQuizDownloadPng" type="button">📥 下載人格診斷卡</button>
            <button class="btn" type="button" onclick="window.JpgoQuiz.restart()">🔄 重測一次</button>
          </div>
        </div>
      `;
      const dl = document.getElementById("btnQuizDownloadPng");
      if (dl) dl.onclick = () => downloadDataUrl(dataUrl, `JPGO_人格診斷_${archetype.id}.png`);
      return;
    }

    const q = QUESTIONS[quizState.step];
    const pct = Math.round(((quizState.step + 1) / QUESTIONS.length) * 100);
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🧪 ${esc(app.t?.("quizModalTitle") || "你是哪種日本旅人？8 題測驗")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;color:var(--muted);">
          <span>${sc(`第 ${quizState.step + 1} / ${QUESTIONS.length} 題`)}</span>
          <span>${pct}%</span>
        </div>
        <div class="quiz-prog-track"><div class="quiz-prog-fill" style="width:${pct}%;"></div></div>
        <div style="font-size:16px;font-weight:900;line-height:1.45;padding:4px 0;">${esc(sc(q.q))}</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${q.opts.map((o, idx) => `<button class="quiz-opt-btn" type="button" onclick="window.JpgoQuiz.pick(${idx})">${esc(sc(o.t))}</button>`).join("")}
        </div>
        ${quizState.step > 0 ? `<button class="mini-btn" type="button" style="align-self:flex-start;" onclick="window.JpgoQuiz.back()">${sc("← 回上一題")}</button>` : ""}
      </div>
    `;
  }

  function openQuizModal() {
    const modal = getApp().openFeatureModal?.("quiz");
    if (!modal) return;
    quizState.step = 0;
    quizState.answers = [];
    renderQuizModal();
  }

  function pick(optIdx) {
    quizState.answers[quizState.step] = optIdx;
    quizState.step++;
    renderQuizModal();
  }

  function back() {
    if (quizState.step > 0) quizState.step--;
    renderQuizModal();
  }

  function restart() {
    quizState.step = 0;
    quizState.answers = [];
    renderQuizModal();
  }

  window.JpgoQuiz = {
    ARCHETYPES,
    QUESTIONS,
    scoreAnswers,
    buildQuizPosterCanvas,
    applyArchetypePlan,
    openModal: openQuizModal,
    pick,
    back,
    restart,
  };
})();
