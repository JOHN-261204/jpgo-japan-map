// JPGO v63 Feature Module: Per-Stop Notes/Must-Order/Reservation Sync, Dining Reservation Templates, Timed Transit Handoff & Airport Express Comparison
(() => {
  "use strict";

  const STOP_NOTES_STORAGE_KEY = "JPGO_STOP_NOTES_V1";
  const RESERVE_GUEST_KEY = "JPGO_RESERVE_GUEST_V1";
  const STOP_NOTES_MAX_BYTES = 2200;
  const FOOD_CAT_FALLBACK = new Set([
    "拉麵・麵類",
    "壽司・海鮮・和食・餐酒",
    "燒肉・肉料理・炸物",
    "咖啡・甜點・烘焙",
  ]);

  const PREF_JA_AREA = {
    "北海道": "北海道",
    "青森縣": "青森",
    "岩手縣": "岩手",
    "宮城縣": "宮城",
    "秋田縣": "秋田",
    "山形縣": "山形",
    "福島縣": "福島",
    "茨城縣": "茨城",
    "栃木縣": "栃木",
    "群馬縣": "群馬",
    "埼玉縣": "埼玉",
    "千葉縣": "千葉",
    "東京都": "東京",
    "神奈川縣": "神奈川",
    "新潟縣": "新潟",
    "富山縣": "富山",
    "石川縣": "石川",
    "福井縣": "福井",
    "山梨縣": "山梨",
    "長野縣": "長野",
    "岐阜縣": "岐阜",
    "靜岡縣": "静岡",
    "愛知縣": "愛知",
    "三重縣": "三重",
    "滋賀縣": "滋賀",
    "京都府": "京都",
    "大阪府": "大阪",
    "兵庫縣": "兵庫",
    "奈良縣": "奈良",
    "和歌山縣": "和歌山",
    "鳥取縣": "鳥取",
    "島根縣": "島根",
    "岡山縣": "岡山",
    "廣島縣": "広島",
    "山口縣": "山口",
    "德島縣": "徳島",
    "香川縣": "香川",
    "愛媛縣": "愛媛",
    "高知縣": "高知",
    "福岡縣": "福岡",
    "佐賀縣": "佐賀",
    "長崎縣": "長崎",
    "熊本縣": "熊本",
    "大分縣": "大分",
    "宮崎縣": "宮崎",
    "鹿兒島縣": "鹿児島",
    "沖繩縣": "沖縄",
  };

  const AIRPORT_JA_STATION = {
    HND: "羽田空港",
    NRT: "成田空港",
    KIX: "関西空港",
    ITM: "大阪空港",
    UKB: "神戸空港",
    NGO: "中部国際空港",
    KMQ: "小松空港",
    TOY: "富山空港",
    FSZ: "富士山静岡空港",
    FUK: "福岡空港",
    KMJ: "阿蘇くまもと空港",
    KOJ: "鹿児島空港",
    OIT: "大分空港",
    NGS: "長崎空港",
    OKA: "那覇空港",
    CTS: "新千歳空港",
    HKD: "函館空港",
    AKJ: "旭川空港",
    SDJ: "仙台空港",
    AOJ: "青森空港",
    AXT: "秋田空港",
    HIJ: "広島空港",
    TAK: "高松空港",
    MYJ: "松山空港",
  };

  const DINING_TAGS = [
    {
      id: "nonsmoking",
      jp: "禁煙席を希望いたします。",
      zh: "希望禁菸席", en: "Non-smoking", ja: "禁煙席", ko: "금연석", "zh-CN": "希望禁烟席",
    },
    {
      id: "counter_ok",
      jp: "カウンター席でも問題ございません。",
      zh: "吧台座位可", en: "Counter OK", ja: "カウンター可", ko: "카운터 가능", "zh-CN": "吧台座位可",
    },
    {
      id: "no_raw",
      jp: "生ものが食べられない者がおります。",
      zh: "不吃生食", en: "No raw food", ja: "生もの不可", ko: "날음식 불가", "zh-CN": "不吃生食",
    },
    {
      id: "no_beef",
      jp: "牛肉が食べられない者がおります。",
      zh: "不吃牛肉", en: "No beef", ja: "牛肉不可", ko: "소고기 불가", "zh-CN": "不吃牛肉",
    },
    {
      id: "shellfish_allergy",
      jp: "甲殻類アレルギーがある者がおります。",
      zh: "甲殼類過敏", en: "Shellfish allergy", ja: "甲殻類アレルギー", ko: "갑각류 알레르기", "zh-CN": "甲壳类过敏",
    },
    {
      id: "stroller",
      jp: "ベビーカーでの入店は可能でしょうか。",
      zh: "推嬰兒車", en: "Stroller", ja: "ベビーカー", ko: "유모차", "zh-CN": "推婴儿车",
    },
    {
      id: "anniversary",
      jp: "誕生日・記念日での利用を予定しております。",
      zh: "慶生／紀念日", en: "Anniversary", ja: "記念日", ko: "기념일", "zh-CN": "庆生／纪念日",
    },
  ];

  const JA_WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

  const AIRPORT_EXPRESS_DATA = {
    NRT: {
      code: "NRT",
      title: {
        zh: "成田機場 NRT ⇄ 東京市區特急比較",
        en: "Narita Airport (NRT) ⇄ Tokyo Express Comparison",
        ja: "成田空港 NRT ⇄ 都心特急比較",
        ko: "나리타 공항 NRT ⇄ 도심 특급 비교",
        "zh-CN": "成田机场 NRT ⇄ 东京市区特快比较",
      },
      options: [
        {
          id: "skyliner",
          name: "京成 Skyliner",
          badge: { zh: "最快進市區", en: "Fastest", ja: "最速", ko: "최속", "zh-CN": "最快进市区" },
          time: {
            zh: "日暮里 36 分・上野 41 分（每 20 分 1 班）",
            en: "Nippori 36m · Ueno 41m (every 20m)",
            ja: "日暮里 36分・上野 41分（約20分間隔）",
            ko: "닛포리 36분 · 우에노 41분 (20분 간격)",
            "zh-CN": "日暮里 36 分・上野 41 分（每 20 分 1 班）",
          },
          price: {
            zh: "單程約 ¥2,580（網購優惠約 ¥2,310）",
            en: "~¥2,580 one-way (online ~¥2,310)",
            ja: "片道 約¥2,580（Web割引 約¥2,310）",
            ko: "편도 약 ¥2,580 (온라인 약 ¥2,310)",
            "zh-CN": "单程约 ¥2,580（网购优惠约 ¥2,310）",
          },
          bestFor: {
            zh: "上野、淺草、日暮里、秋葉原、池袋北側",
            en: "Ueno, Asakusa, Nippori, Akihabara, Ikebukuro",
            ja: "上野・浅草・日暮里・秋葉原方面",
            ko: "우에노·아사쿠사·닛포리·아키하바라 방면",
            "zh-CN": "上野、浅草、日暮里、秋叶原、池袋北侧",
          },
          passNote: {
            zh: "常搭贈 Tokyo Subway 24–72h 套票優惠組合",
            en: "Great combo with Tokyo Subway 24–72h tickets",
            ja: "東京サブウェイチケットセット割引あり",
            ko: "도쿄 서브웨이 티켓 결합 할인 추천",
            "zh-CN": "常搭赠 Tokyo Subway 24–72h 套票优惠组合",
          },
          url: {
            zh: "https://www.keisei.co.jp/keisei/tetudou/skyliner/tc/",
            en: "https://www.keisei.co.jp/keisei/tetudou/skyliner/us/",
            ja: "https://www.keisei.co.jp/keisei/tetudou/skyliner/jp/",
            ko: "https://www.keisei.co.jp/keisei/tetudou/skyliner/kr/",
            "zh-CN": "https://www.keisei.co.jp/keisei/tetudou/skyliner/cn/",
          },
        },
        {
          id: "nex",
          name: "JR 成田特快 N'EX",
          badge: { zh: "免轉乘直達", en: "Direct Hub", ja: "乗換なし直通", ko: "환승 없음", "zh-CN": "免换乘直达" },
          time: {
            zh: "東京 53 分・品川・澀谷・新宿約 80 分",
            en: "Tokyo 53m · Shinagawa / Shibuya / Shinjuku ~80m",
            ja: "東京 53分・品川・渋谷・新宿 約80分",
            ko: "도쿄 53분 · 시나가와·시부야·신주쿠 약 80분",
            "zh-CN": "东京 53 分・品川・涩谷・新宿约 80 分",
          },
          price: {
            zh: "單程 ¥3,070–3,250（外國人來回 ¥5,000）",
            en: "¥3,070–3,250 one-way (round-trip ¥5,000 for visitors)",
            ja: "片道 ¥3,070–3,250（往復きっぷ ¥5,000）",
            ko: "편도 ¥3,070–3,250 (외국인 왕복 ¥5,000)",
            "zh-CN": "单程 ¥3,070–3,250（外国人往返 ¥5,000）",
          },
          bestFor: {
            zh: "東京站、品川、澀谷、新宿、橫濱直達免拖行李",
            en: "Direct to Tokyo, Shinagawa, Shibuya, Shinjuku, Yokohama",
            ja: "東京・品川・渋谷・新宿・横浜へ直通",
            ko: "도쿄·시나가와·시부야·신주쿠·요코하마 직통",
            "zh-CN": "东京站、品川、涩谷、新宿、横滨直达免拖行李",
          },
          passNote: {
            zh: "JR 東京廣域／東日本周遊券可免費搭乘（須劃位）",
            en: "Covered by JR Tokyo Wide / JR East Passes (seat reserved)",
            ja: "JR東京広域パス等で乗車可（要座席指定）",
            ko: "JR 도쿄 와이드/동일본 패스 포함 (좌석 지정 필요)",
            "zh-CN": "JR 东京广域／东日本周游券可免费搭乘（须划位）",
          },
          url: {
            zh: "https://www.jreast.co.jp/multi/zh-CHT/pass/nex.html",
            en: "https://www.jreast.co.jp/multi/en/pass/nex.html",
            ja: "https://www.jreast.co.jp/nex/",
            ko: "https://www.jreast.co.jp/multi/ko/pass/nex.html",
            "zh-CN": "https://www.jreast.co.jp/multi/zh-CHS/pass/nex.html",
          },
        },
      ],
    },
    KIX: {
      code: "KIX",
      title: {
        zh: "關西機場 KIX ⇄ 大阪・京都特急比較",
        en: "Kansai Airport (KIX) ⇄ Osaka / Kyoto Express Comparison",
        ja: "関西空港 KIX ⇄ 大阪・京都特急比較",
        ko: "간사이 공항 KIX ⇄ 오사카·교토 특급 비교",
        "zh-CN": "关西机场 KIX ⇄ 大阪・京都特快比较",
      },
      options: [
        {
          id: "haruka",
          name: "JR 特急 HARUKA",
          badge: { zh: "京都／梅田首選", en: "Kyoto / Umeda", ja: "京都・梅田直通", ko: "교토·우메다 추천", "zh-CN": "京都／梅田首选" },
          time: {
            zh: "天王寺 35 分・大阪梅田 47 分・新大阪 50 分・京都 75 分",
            en: "Tennoji 35m · Osaka 47m · Shin-Osaka 50m · Kyoto 75m",
            ja: "天王寺 35分・大阪 47分・新大阪 50分・京都 75分",
            ko: "덴노지 35분 · 오사카 47분 · 신오사카 50분 · 교토 75분",
            "zh-CN": "天王寺 35 分・大阪梅田 47 分・新大阪 50 分・京都 75 分",
          },
          price: {
            zh: "外國人單程優惠約 ¥1,800–2,200（依區間）",
            en: "Visitor one-way ~¥1,800–2,200 (zone-based)",
            ja: "訪日割引片道 約¥1,800–2,200（区間別）",
            ko: "외국인 할인 편도 약 ¥1,800–2,200",
            "zh-CN": "外国人单程优惠约 ¥1,800–2,200（依区间）",
          },
          bestFor: {
            zh: "京都站、新大阪新幹線轉乘、大阪梅田、天王寺",
            en: "Kyoto, Shin-Osaka, Umeda/Osaka, Tennoji",
            ja: "京都・新大阪・大阪・天王寺方面",
            ko: "교토·신오사카·오사카 우메다·덴노지 방면",
            "zh-CN": "京都站、新大阪新干线换乘、大阪梅田、天王寺",
          },
          passNote: {
            zh: "JR 關西／關西廣域／關西&廣島周遊券皆涵蓋",
            en: "Covered by JR West Kansai / Kansai WIDE Passes",
            ja: "JR関西・関西ワイドパス等の対象列車",
            ko: "JR 간사이/간사이 와이드 패스 포함",
            "zh-CN": "JR 关西／关西广域／关西&广岛周游券皆涵盖",
          },
          url: {
            zh: "https://www.westjr.co.jp/global/tc/ticket/pass/one_way/haruka/",
            en: "https://www.westjr.co.jp/global/en/ticket/pass/one_way/haruka/",
            ja: "https://www.jr-odekake.net/railroad/haruka/",
            ko: "https://www.westjr.co.jp/global/kr/ticket/pass/one_way/haruka/",
            "zh-CN": "https://www.westjr.co.jp/global/sc/ticket/pass/one_way/haruka/",
          },
        },
        {
          id: "rapit",
          name: "南海電鐵 Rapi:t",
          badge: { zh: "難波／心齋橋最省", en: "Best for Namba", ja: "難波直通・割安", ko: "난바 직통·가성비", "zh-CN": "难波／心斋桥最省" },
          time: {
            zh: "天下茶屋 34 分・難波 38 分（全車對號座）",
            en: "Tengachaya 34m · Namba 38m (all reserved seats)",
            ja: "天下茶屋 34分・なんば 38分（全席指定）",
            ko: "텐가차야 34분 · 난바 38분 (전석 지정)",
            "zh-CN": "天下茶屋 34 分・难波 38 分（全车对号座）",
          },
          price: {
            zh: "單程約 ¥1,490（網購特急券優惠約 ¥1,350）",
            en: "~¥1,490 one-way (digital promo ~¥1,350)",
            ja: "片道 約¥1,490（デジタル割引 約¥1,350）",
            ko: "편도 약 ¥1,490 (온라인 할인 약 ¥1,350)",
            "zh-CN": "单程约 ¥1,490（网购特快券优惠约 ¥1,350）",
          },
          bestFor: {
            zh: "難波、心齋橋、道頓堀、黑門市場、日本橋",
            en: "Namba, Shinsaibashi, Dotonbori, Kuromon, Nipponbashi",
            ja: "難波・心斎橋・道頓堀・黒門市場方面",
            ko: "난바·신사이바시·도톤보리·구로몬 방면",
            "zh-CN": "难波、心斋桥、道顿堀、黑门市场、日本桥",
          },
          passNote: {
            zh: "一般關西鐵路卡不涵蓋特急券（僅適用一般空港急行）",
            en: "Express seat surcharge separate on standard rail passes",
            ja: "特急券は別売（普通空港急行はIC利用可）",
            ko: "일반 패스 이용 시 특급권 별도 구매 필요",
            "zh-CN": "一般关西铁路卡不涵盖特快券（仅适用空港急行）",
          },
          url: {
            zh: "https://www.howto-osaka.com/tc/access-traffic/train/rapit/",
            en: "https://www.howto-osaka.com/en/access-traffic/train/rapit/",
            ja: "https://www.howto-osaka.com/jp/access-traffic/train/rapit/",
            ko: "https://www.howto-osaka.com/ko/access-traffic/train/rapit/",
            "zh-CN": "https://www.howto-osaka.com/cn/access-traffic/train/rapit/",
          },
        },
      ],
    },
  };

  function getApp() {
    return window.JPGO_APP || {};
  }

  function esc(s) {
    return getApp().escapeHtml
      ? getApp().escapeHtml(s)
      : String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function getLang() {
    const app = getApp();
    return (typeof app.getCurrentLang === "function" ? app.getCurrentLang() : "") || "zh";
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

  function pickLocText(obj) {
    if (!obj || typeof obj !== "object") return String(obj ?? "");
    const lang = getLang();
    return obj[lang] || obj.zh || obj.en || obj.ja || "";
  }

  function copyText(txt, toastMsg) {
    const clean = String(txt || "");
    if (!clean) return;
    const app = getApp();
    const done = () => app.showToast?.(toastMsg || tr("copyDefaultSuccess", "已複製到剪貼簿"));
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(clean).then(done).catch(() => {
        try {
          const ta = document.createElement("textarea");
          ta.value = clean;
          document.body.appendChild(ta);
          ta.select?.();
          document.execCommand?.("copy");
          ta.remove?.();
          done();
        } catch {
          app.showToast?.(tr("copyFail", "複製失敗，請手動選取"));
        }
      });
      return;
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = clean;
      document.body.appendChild(ta);
      ta.select?.();
      document.execCommand?.("copy");
      ta.remove?.();
      done();
    } catch {
      app.showToast?.(tr("copyFail", "複製失敗，請手動選取"));
    }
  }

  // ============================================================
  // 📝 1A. Per-Stop Notes / Must-Order / Reservation Ref (window.JpgoStopNotes)
  // ============================================================
  let snHydrated = false;

  function snCleanStr(val, maxLen) {
    return String(val ?? "")
      .replace(/[\x00-\x1F\x7F]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen);
  }

  function snSanitize(raw) {
    if (!raw || typeof raw !== "object") return null;
    const note = snCleanStr(raw.note !== undefined ? raw.note : raw.n, 160);
    const mustOrder = snCleanStr(raw.mustOrder !== undefined ? raw.mustOrder : raw.m, 120);
    const resRef = snCleanStr(raw.resRef !== undefined ? raw.resRef : raw.r, 64);
    if (!note && !mustOrder && !resRef) return null;
    return { note, mustOrder, resRef };
  }

  function snEnsureMap() {
    const app = getApp();
    if (!app.state) return {};
    if (!app.state.planStopNotes || typeof app.state.planStopNotes !== "object") {
      app.state.planStopNotes = {};
    }
    return app.state.planStopNotes;
  }

  function snPersistStorage(map) {
    try {
      const out = {};
      for (const [k, v] of Object.entries(map || {})) {
        const clean = snSanitize(v);
        if (clean) out[String(k)] = clean;
      }
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STOP_NOTES_STORAGE_KEY, JSON.stringify(out));
      }
    } catch {}
  }

  function snHydrateFromStorage() {
    if (snHydrated) return;
    snHydrated = true;
    const map = snEnsureMap();
    try {
      if (typeof localStorage !== "undefined") {
        const raw = JSON.parse(localStorage.getItem(STOP_NOTES_STORAGE_KEY) || "null");
        if (raw && typeof raw === "object") {
          for (const [k, v] of Object.entries(raw)) {
            const idKey = String(Number(k));
            if (!Number.isFinite(Number(k)) || Number(k) <= 0) continue;
            const clean = snSanitize(v);
            if (clean && !map[idKey]) map[idKey] = clean;
          }
        }
      }
    } catch {}
  }

  function snGetNote(placeId) {
    snHydrateFromStorage();
    const map = snEnsureMap();
    const entry = map[String(placeId)];
    return entry ? snSanitize(entry) : null;
  }

  function snGetAllNotes() {
    snHydrateFromStorage();
    const map = snEnsureMap();
    const out = {};
    for (const [k, v] of Object.entries(map)) {
      const clean = snSanitize(v);
      if (clean) out[String(k)] = clean;
    }
    return out;
  }

  function snSetNote(placeId, data, skipRender = false) {
    const idKey = String(Number(placeId));
    if (!Number.isFinite(Number(placeId)) || Number(placeId) <= 0) return false;
    snHydrateFromStorage();
    const map = snEnsureMap();
    const clean = snSanitize(data);
    if (!clean) {
      delete map[idKey];
    } else {
      map[idKey] = clean;
    }
    snPersistStorage(map);
    const app = getApp();
    try { app.savePlanDraft?.(); } catch {}
    if (!skipRender && app.state?.plan) {
      try { app.renderPlanDaysOnly?.(); } catch {}
    }
    return true;
  }

  function snDeleteNote(placeId, skipRender = false) {
    return snSetNote(placeId, null, skipRender);
  }

  function snClearAllNotes(skipRender = false) {
    snHydrated = true;
    const app = getApp();
    if (app.state) app.state.planStopNotes = {};
    snPersistStorage({});
    try { app.savePlanDraft?.(); } catch {}
    if (!skipRender && app.state?.plan) {
      try { app.renderPlanDaysOnly?.(); } catch {}
    }
  }

  function snMergeNotes(obj, skipRender = true) {
    if (!obj || typeof obj !== "object") return 0;
    snHydrateFromStorage();
    const map = snEnsureMap();
    let count = 0;
    for (const [k, v] of Object.entries(obj)) {
      const idNum = Number(k);
      if (!Number.isInteger(idNum) || idNum <= 0) continue;
      const clean = snSanitize(v);
      if (!clean) continue;
      map[String(idNum)] = clean;
      count++;
    }
    if (count > 0) {
      snPersistStorage(map);
      const app = getApp();
      try { app.savePlanDraft?.(); } catch {}
      if (!skipRender && app.state?.plan) {
        try { app.renderPlanDaysOnly?.(); } catch {}
      }
    }
    return count;
  }

  function snHasNotesForPlan(days, notesMap) {
    if (!Array.isArray(days) || !days.length) return false;
    const src = notesMap && typeof notesMap === "object" ? notesMap : snGetAllNotes();
    for (const d of days) {
      if (!Array.isArray(d)) continue;
      for (const id of d) {
        if (snSanitize(src[String(id)])) return true;
      }
    }
    return false;
  }

  function snExportNotesForPlan(days, notesMap) {
    const out = {};
    if (!Array.isArray(days) || !days.length) return out;
    const src = notesMap && typeof notesMap === "object" ? notesMap : snGetAllNotes();
    const enc = typeof TextEncoder === "function" ? new TextEncoder() : null;
    const byteLen = str => (enc ? enc.encode(str).length : str.length * 3);
    const seen = new Set();
    for (const d of days) {
      if (!Array.isArray(d)) continue;
      for (const id of d) {
        const key = String(id);
        if (seen.has(key)) continue;
        seen.add(key);
        const clean = snSanitize(src[key]);
        if (!clean) continue;
        const compact = {};
        if (clean.note) compact.n = clean.note;
        if (clean.mustOrder) compact.m = clean.mustOrder;
        if (clean.resRef) compact.r = clean.resRef;
        out[key] = compact;
        if (byteLen(JSON.stringify(out)) > STOP_NOTES_MAX_BYTES) {
          delete out[key];
          return out;
        }
      }
    }
    return out;
  }

  function snFormatStopNoteLines(placeId) {
    const n = snGetNote(placeId);
    if (!n) return [];
    const lines = [];
    if (n.resRef) lines.push(`🔖 ${tr("stopNoteRefLabel", "預約編號")}：${n.resRef}`);
    if (n.mustOrder) lines.push(`🍽️ ${tr("stopNoteMustLabel", "必點／必買")}：${n.mustOrder}`);
    if (n.note) lines.push(`📝 ${tr("stopNoteMemoLabel", "個人筆記")}：${n.note}`);
    return lines;
  }

  function snFormatStopNoteInlineSummary(placeId) {
    const n = snGetNote(placeId);
    if (!n) return "";
    const parts = [];
    if (n.resRef) parts.push(`🔖 ${n.resRef}`);
    if (n.mustOrder) parts.push(`🍽️ ${n.mustOrder}`);
    if (n.note) parts.push(`📝 ${n.note}`);
    if (!parts.length) return "";
    const joined = parts.join(" | ");
    return `[${joined.length > 88 ? joined.slice(0, 87) + "…" : joined}]`;
  }

  function snFormatStopNotePrintHtml(placeId) {
    const n = snGetNote(placeId);
    if (!n) return "";
    const parts = [];
    if (n.resRef) parts.push(`<div style="color:#b45309;font-weight:700;">🔖 ${esc(tr("stopNoteRefLabel", "預約編號"))}: ${esc(n.resRef)}</div>`);
    if (n.mustOrder) parts.push(`<div style="color:#0f766e;font-weight:600;">🍽️ ${esc(tr("stopNoteMustLabel", "必點／必買"))}: ${esc(n.mustOrder)}</div>`);
    if (n.note) parts.push(`<div style="color:#334155;">📝 ${esc(n.note)}</div>`);
    if (!parts.length) return "";
    return `<div style="margin-top:4px;padding-top:3px;border-top:1px dashed #cbd5e1;font-size:10.5px;line-height:1.38;">${parts.join("")}</div>`;
  }

  function snRenderStopNoteBadgeHtml(placeId, dayIdx) {
    const n = snGetNote(placeId);
    if (!n) return "";
    const d = Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : 0;
    const chips = [];
    if (n.resRef) chips.push(`<button class="stop-note-chip is-ref" type="button" onclick="event.stopPropagation(); window.JpgoStopNotes.openEditor(${d}, ${Number(placeId)})">🔖 ${esc(n.resRef)}</button>`);
    if (n.mustOrder) chips.push(`<button class="stop-note-chip is-must" type="button" onclick="event.stopPropagation(); window.JpgoStopNotes.openEditor(${d}, ${Number(placeId)})">🍽️ ${esc(n.mustOrder)}</button>`);
    if (n.note) chips.push(`<button class="stop-note-chip is-memo" type="button" onclick="event.stopPropagation(); window.JpgoStopNotes.openEditor(${d}, ${Number(placeId)})">📝 ${esc(n.note)}</button>`);
    return `<div class="stop-note-chips" onclick="event.stopPropagation()">${chips.join("")}</div>`;
  }

  function snOpenEditor(dayIdx, placeId) {
    const app = getApp();
    const p = app.placeById?.get?.(Number(placeId));
    if (!p) return;
    const box = app.openFeatureModal?.("stop-note");
    if (!box) return;
    const cur = snGetNote(p.id) || { note: "", mustOrder: "", resRef: "" };
    const title = app.displayPlaceTitle?.(p) || p.title || `#${p.id}`;
    const d = Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : 0;
    const hasExisting = Boolean(cur.note || cur.mustOrder || cur.resRef);
    const hasWallet = Boolean(window.JpgoWallet?.saveTicket);

    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("stopNoteModalTitle", "📝 每站筆記・必點・預約編號"))}</span>
        <button class="jpgo-modal-close" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="wallet-privacy-bar">${esc(tr("stopNoteSyncHint", "💾 儲存後會同步寫入草稿、.ics 日曆、A4 離線手冊、蘋果記事本與 ?p2= 分享連結。"))}</div>
        <div style="font-size:13px;font-weight:900;">Day ${d + 1} · ${esc(title)}</div>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;">
          <span>🔖 ${esc(tr("stopNoteRefLabel", "預約編號"))}</span>
          <input id="jpgoStopNoteRef" class="wallet-inp" maxlength="64" value="${esc(cur.resRef)}" placeholder="${esc(tr("stopNoteRefPh", "例：TB-88241 / 18:30 窗口位"))}" />
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;">
          <span>🍽️ ${esc(tr("stopNoteMustLabel", "必點／必買"))}</span>
          <input id="jpgoStopNoteMust" class="wallet-inp" maxlength="120" value="${esc(cur.mustOrder)}" placeholder="${esc(tr("stopNoteMustPh", "例：海膽丼、期間限定布丁、御守"))}" />
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;">
          <span>📝 ${esc(tr("stopNoteMemoLabel", "個人筆記"))}</span>
          <textarea id="jpgoStopNoteText" class="booking-textarea" style="min-height:84px;" maxlength="160" placeholder="${esc(tr("stopNoteMemoPh", "例：現金支付、先抽整理券、建議坐左側窗景"))}" >${esc(cur.note)}</textarea>
        </label>
        <div class="booking-parse-actions">
          <button class="btn btn-primary" type="button" onclick="window.JpgoStopNotes.saveFromModal(${d}, ${Number(p.id)})">${esc(tr("stopNoteSaveBtn", "💾 儲存並同步"))}</button>
          ${hasWallet ? `<button class="btn" type="button" onclick="window.JpgoStopNotes.sendRefToWallet(${d}, ${Number(p.id)})">${esc(tr("stopNoteToWalletBtn", "🎫 預約號存保險箱"))}</button>` : ""}
          ${hasExisting ? `<button class="btn" type="button" onclick="window.JpgoStopNotes.deleteFromModal(${d}, ${Number(p.id)})">${esc(tr("stopNoteDeleteBtn", "🗑️ 清除"))}</button>` : ""}
        </div>
      </div>
    `;
  }

  function snSaveFromModal(dayIdx, placeId) {
    const app = getApp();
    const resRef = document.getElementById("jpgoStopNoteRef")?.value || "";
    const mustOrder = document.getElementById("jpgoStopNoteMust")?.value || "";
    const note = document.getElementById("jpgoStopNoteText")?.value || "";
    snSetNote(placeId, { resRef, mustOrder, note });
    app.closeFeatureModal?.();
    app.showToast?.(tr("stopNoteSavedToast", "✅ 已儲存筆記並同步至草稿／匯出！"));
  }

  function snDeleteFromModal(dayIdx, placeId) {
    const app = getApp();
    snDeleteNote(placeId);
    app.closeFeatureModal?.();
    app.showToast?.(tr("stopNoteDeletedToast", "🗑️ 已清除此站筆記"));
  }

  async function snSendRefToWallet(dayIdx, placeId) {
    const app = getApp();
    const p = app.placeById?.get?.(Number(placeId));
    const resRef = snCleanStr(document.getElementById("jpgoStopNoteRef")?.value || "", 64);
    const mustOrder = snCleanStr(document.getElementById("jpgoStopNoteMust")?.value || "", 120);
    const note = snCleanStr(document.getElementById("jpgoStopNoteText")?.value || "", 160);
    snSetNote(placeId, { resRef, mustOrder, note });
    if (!resRef) {
      app.showToast?.(tr("stopNoteRefEmptyWarn", "⚠️ 請先填寫預約編號再存進保險箱"));
      return;
    }
    if (!window.JpgoWallet?.saveTicket) return;
    const d = Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : 0;
    const title = app.displayPlaceTitle?.(p) || p?.title || `#${placeId}`;
    await window.JpgoWallet.saveTicket({
      title,
      cat: drIsFoodStop(p) ? "attraction" : "attraction",
      dayIdx: d,
      code: resRef,
      note: [mustOrder ? `${tr("stopNoteMustLabel", "必點／必買")}：${mustOrder}` : "", note].filter(Boolean).join(" / "),
    });
    app.showToast?.(tr("stopNoteWalletSavedToast", "🎫 已將預約編號同步存入離線保險箱！"));
  }

  function snOpenAllNotesModal() {
    const app = getApp();
    const box = app.openFeatureModal?.("stop-notes-all");
    if (!box) return;
    const plan = app.state?.plan;
    if (!plan?.days?.length) {
      box.innerHTML = `
        <div class="jpgo-modal-head">
          <span id="jpgoFeatureModalTitle">${esc(tr("stopNoteAllModalTitle", "📝 行程筆記總覽"))}</span>
          <button class="jpgo-modal-close" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
        </div>
        <div class="jpgo-modal-body">
          <div class="wallet-empty">${esc(tr("planNeedPlanErr", "請先生成行程"))}</div>
        </div>
      `;
      return;
    }
    const items = [];
    let notedCount = 0;
    plan.days.forEach((dayIds, dIdx) => {
      dayIds.forEach(id => {
        const p = app.placeById?.get?.(id);
        if (!p) return;
        const n = snGetNote(id);
        if (n) notedCount++;
        items.push({ dIdx, p, n });
      });
    });
    const sorted = [...items.filter(x => x.n), ...items.filter(x => !x.n)];
    const rowsHtml = sorted.map(({ dIdx, p, n }) => {
      const nm = app.displayPlaceTitle?.(p) || p.title;
      const summary = n
        ? [n.resRef ? `🔖 ${n.resRef}` : "", n.mustOrder ? `🍽️ ${n.mustOrder}` : "", n.note ? `📝 ${n.note}` : ""].filter(Boolean).join(" · ")
        : tr("stopNoteEmptyRow", "尚未填寫筆記");
      return `
        <div class="drive-modal-row" style="cursor:pointer;" role="button" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.JpgoStopNotes.openEditor(${dIdx}, ${Number(p.id)});}" onclick="window.JpgoStopNotes.openEditor(${dIdx}, ${Number(p.id)})">
          <div class="drive-modal-row-title">
            <strong>Day ${dIdx + 1} · ${esc(nm)}</strong>
            <span>${n ? "✏️" : "＋"}</span>
          </div>
          <div style="font-size:11.5px;color:var(--muted);line-height:1.4;word-break:break-word;">${esc(summary)}</div>
        </div>
      `;
    }).join("");

    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("stopNoteAllModalTitle", "📝 行程筆記總覽"))} (${notedCount}/${items.length})</span>
        <button class="jpgo-modal-close" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:8px;">
        <div class="wallet-privacy-bar">${esc(tr("stopNoteSyncHint", "💾 儲存後會同步寫入草稿、.ics 日曆、A4 離線手冊、蘋果記事本與 ?p2= 分享連結。"))}</div>
        <div class="drive-modal-list">${rowsHtml}</div>
      </div>
    `;
  }

  // ============================================================
  // 🍽️ 1B. Dining Links & Japanese Reservation Template Generator (window.JpgoDiningReserve)
  // ============================================================
  let drState = {
    placeId: 0,
    dayIdx: 0,
    restaurantName: "",
    dateIso: "",
    timeHHMM: "18:30",
    adults: 2,
    kids: 0,
    guestName: "",
    channel: "dm",
    tags: new Set(["nonsmoking"]),
  };

  function drLoadGuestName() {
    try {
      if (typeof localStorage !== "undefined") {
        return String(localStorage.getItem(RESERVE_GUEST_KEY) || "").slice(0, 64);
      }
    } catch {}
    return "";
  }

  function drSaveGuestName(val) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(RESERVE_GUEST_KEY, String(val || "").slice(0, 64));
      }
    } catch {}
  }

  function drIsFoodStop(place) {
    if (!place || !place.cat) return false;
    const app = getApp();
    if (app.FOOD_CATS && typeof app.FOOD_CATS.has === "function") {
      return app.FOOD_CATS.has(place.cat);
    }
    return FOOD_CAT_FALLBACK.has(place.cat);
  }

  function drPrefToJaArea(pref) {
    const raw = String(pref || "").trim();
    if (!raw) return "";
    if (PREF_JA_AREA[raw]) return PREF_JA_AREA[raw];
    return raw.replace(/[縣府都県]$/, "");
  }

  function drQueryParts(place) {
    const name = String(place?.ja || place?.title || place?.name || "").trim();
    const area = drPrefToJaArea(place?.pref);
    return { name, area, combined: area ? `${name} ${area}` : name };
  }

  function drBuildTabelogUrl(place) {
    const { name, area } = drQueryParts(place);
    const params = new URLSearchParams();
    if (area) params.set("sa", area);
    if (name) {
      params.set("sk", name);
      params.set("sw", name);
    }
    return `https://tabelog.com/rstLst/?${params.toString()}`;
  }

  function drBuildTableCheckUrl(place, langOverride) {
    const lang = langOverride || getLang();
    const locale = lang === "zh" ? "zh-TW" : (lang === "zh-CN" ? "zh-CN" : (lang === "ja" ? "ja" : (lang === "ko" ? "ko" : "en")));
    const { combined } = drQueryParts(place);
    return `https://www.tablecheck.com/${locale}/japan?query=${encodeURIComponent(combined)}`;
  }

  function drBuildHotPepperUrl(place) {
    const { combined } = drQueryParts(place);
    return `https://www.hotpepper.jp/CSP/psh010/doBasic?FWT=${encodeURIComponent(combined)}`;
  }

  function drFormatJaDateTime(dateIso, timeHHMM) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || "").trim());
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(timeHHMM || "").trim());
    const timeStr = tm ? `${String(tm[1]).padStart(2, "0")}:${tm[2]}` : "18:30";
    if (!m) return timeStr;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const wd = JA_WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
    return `${y}年${mo}月${d}日（${wd}）${timeStr}`;
  }

  function drBuildReservationTemplate(opts = {}) {
    const rest = String(opts.restaurantName || "").trim() || "お店";
    const dtJa = drFormatJaDateTime(opts.dateIso, opts.timeHHMM);
    const adults = Math.max(1, Math.min(20, Math.round(Number(opts.adults) || 2)));
    const kids = Math.max(0, Math.min(10, Math.round(Number(opts.kids) || 0)));
    const partyJa = kids > 0 ? `大人${adults}名・子供${kids}名（計${adults + kids}名）` : `大人${adults}名`;
    const guest = String(opts.guestName || "").trim();
    const channel = (opts.channel === "phone" || opts.channel === "walkin") ? opts.channel : "dm";
    const tagSet = new Set(Array.isArray(opts.tags) ? opts.tags : [...(opts.tags || [])]);
    const tagLines = DINING_TAGS.filter(t => tagSet.has(t.id)).map(t => t.jp);
    const hotelName = String(opts.hotelName || "").trim();

    let jpText = "";
    let romajiHint = "";
    if (channel === "dm") {
      const lines = [
        `${rest} ご担当者様`,
        "",
        "はじめまして。台湾より旅行で伺います。",
        "下記の日程でお席の予約は可能でしょうか？",
        "",
        `・希望日時：${dtJa}`,
        `・人数：${partyJa}`,
        ...(guest ? [`・お名前：${guest}`] : []),
        ...(tagLines.length ? [`・ご要望：${tagLines.join(" ")}`] : []),
        "",
        "お忙しいところ恐れ入りますが、ご確認のほどよろしくお願いいたします。",
        ...(guest ? [guest] : []),
      ];
      jpText = lines.join("\n");
      romajiHint = "For Instagram DM, email, or online booking request remarks.";
    } else if (channel === "phone") {
      const lines = [
        "【ホテルフロント代訂用メモ】",
        "すみません、こちらのレストランの予約を代行していただけますでしょうか？",
        "",
        `・店名：${rest}`,
        `・希望日時：${dtJa}`,
        `・人数：${partyJa}`,
        ...(guest ? [`・予約名：${guest}`] : []),
        ...(hotelName ? [`・宿泊先：${hotelName}`] : []),
        ...(tagLines.length ? [`・伝達事項：${tagLines.join(" ")}`] : []),
        "",
        "キャンセルポリシーがある場合も確認していただけると助かります。",
        "ありがとうございます。",
      ];
      jpText = lines.join("\n");
      romajiHint = "Sumimasen, kochira no resutoran no yoyaku o daikou shite itadakemasu ka?";
    } else {
      const lines = [
        "すみません、予約はしておりません。",
        `${partyJa}ですが、今お席は空いておりますでしょうか？`,
        ...(tagLines.length ? ["", `【お願い・アレルギー】`, ...tagLines.map(x => `・${x}`)] : []),
        "",
        "待ち時間はどのくらいでしょうか？",
      ];
      jpText = lines.join("\n");
      romajiHint = "Sumimasen, yoyaku wa shite orimasen. Ima oseki wa aite orimasu ka?";
    }

    return {
      jpText,
      summaryText: `${rest} · ${dtJa} · ${partyJa}`,
      romajiHint,
      channel,
    };
  }

  function drRenderStopDiningBarHtml(place, dayIdx) {
    if (!drIsFoodStop(place)) return "";
    const tb = drBuildTabelogUrl(place);
    const tc = drBuildTableCheckUrl(place);
    const hp = drBuildHotPepperUrl(place);
    const d = Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : 0;
    return `
      <div class="plan-stop-dining-bar" onclick="event.stopPropagation()">
        <a class="dining-pill is-tabelog" href="${esc(tb)}" target="_blank" rel="noopener noreferrer">🍴 Tabelog ↗</a>
        <a class="dining-pill is-tc" href="${esc(tc)}" target="_blank" rel="noopener noreferrer">📅 TableCheck ↗</a>
        <a class="dining-pill is-hp" href="${esc(hp)}" target="_blank" rel="noopener noreferrer">🔥 HotPepper ↗</a>
        <button class="dining-pill is-tmpl" type="button" onclick="window.JpgoDiningReserve.openModal(${Number(place.id)}, ${d})">${esc(tr("diningReserveBtn", "🗣️ 日文訂位"))}</button>
      </div>
    `;
  }

  function drRenderModal() {
    const app = getApp();
    const box = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!box) return;
    const plan = app.state?.plan;
    const foodOptions = [];
    if (plan?.days?.length) {
      plan.days.forEach((ids, dIdx) => {
        ids.forEach(id => {
          const p = app.placeById?.get?.(id);
          if (p && drIsFoodStop(p)) foodOptions.push({ dIdx, p });
        });
      });
    }
    const activePlace = app.placeById?.get?.(Number(drState.placeId)) || null;
    const linksPlace = activePlace || { ja: drState.restaurantName, title: drState.restaurantName, pref: "" };
    const tbUrl = drBuildTabelogUrl(linksPlace);
    const tcUrl = drBuildTableCheckUrl(linksPlace);
    const hpUrl = drBuildHotPepperUrl(linksPlace);
    const nightStay = plan?.nightStays?.[drState.dayIdx];
    const tpl = drBuildReservationTemplate({
      restaurantName: drState.restaurantName,
      dateIso: drState.dateIso,
      timeHHMM: drState.timeHHMM,
      adults: drState.adults,
      kids: drState.kids,
      guestName: drState.guestName,
      channel: drState.channel,
      tags: [...drState.tags],
      hotelName: nightStay?.name || "",
    });
    const lang = getLang();
    const tagLabel = tObj => tObj[lang] || tObj.zh || tObj.en;

    const selectHtml = foodOptions.length
      ? `<select class="wallet-inp" onchange="window.JpgoDiningReserve.pickStopFromSelect(this.value)">
          ${foodOptions.map(({ dIdx, p }) => `<option value="${dIdx}:${p.id}" ${Number(p.id) === Number(drState.placeId) ? "selected" : ""}>D${dIdx + 1} · ${esc(app.displayPlaceTitle?.(p) || p.title)}</option>`).join("")}
        </select>`
      : "";

    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("diningModalTitle", "🍽️ 訂位連結＆日文範本產生器"))}</span>
        <button class="jpgo-modal-close" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:9px;">
        ${selectHtml}
        <div class="plan-stop-dining-bar" style="margin-top:0;">
          <a class="dining-pill is-tabelog" href="${esc(tbUrl)}" target="_blank" rel="noopener noreferrer">🍴 Tabelog ↗</a>
          <a class="dining-pill is-tc" href="${esc(tcUrl)}" target="_blank" rel="noopener noreferrer">📅 TableCheck ↗</a>
          <a class="dining-pill is-hp" href="${esc(hpUrl)}" target="_blank" rel="noopener noreferrer">🔥 HotPepper ↗</a>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;">
            <span>${esc(tr("diningDateLabel", "日期"))}</span>
            <input type="date" class="wallet-inp" value="${esc(drState.dateIso)}" onchange="window.JpgoDiningReserve.updateField('dateIso', this.value)" />
          </label>
          <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;">
            <span>${esc(tr("diningTimeLabel", "時間"))}</span>
            <input type="time" class="wallet-inp" value="${esc(drState.timeHHMM)}" onchange="window.JpgoDiningReserve.updateField('timeHHMM', this.value)" />
          </label>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1.6fr;gap:6px;">
          <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;">
            <span>${esc(tr("diningAdultsLabel", "大人"))}</span>
            <input type="number" min="1" max="20" class="wallet-inp" value="${drState.adults}" onchange="window.JpgoDiningReserve.updateField('adults', Number(this.value))" />
          </label>
          <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;">
            <span>${esc(tr("diningKidsLabel", "小孩"))}</span>
            <input type="number" min="0" max="10" class="wallet-inp" value="${drState.kids}" onchange="window.JpgoDiningReserve.updateField('kids', Number(this.value))" />
          </label>
          <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;">
            <span>${esc(tr("diningGuestLabel", "訂位姓名"))}</span>
            <input type="text" maxlength="64" class="wallet-inp" value="${esc(drState.guestName)}" placeholder="LIN / 英文護照名" onchange="window.JpgoDiningReserve.updateField('guestName', this.value)" />
          </label>
        </div>
        <label style="display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;">
          <span>${esc(tr("diningRestNameLabel", "店名"))}</span>
          <input type="text" maxlength="100" class="wallet-inp" value="${esc(drState.restaurantName)}" onchange="window.JpgoDiningReserve.updateField('restaurantName', this.value)" />
        </label>
        <div class="wallet-filter-pills">
          <button class="mini-btn ${drState.channel === "dm" ? "on-starred" : ""}" type="button" onclick="window.JpgoDiningReserve.setChannel('dm')">${esc(tr("diningChanDm", "📩 IG／Email"))}</button>
          <button class="mini-btn ${drState.channel === "phone" ? "on-starred" : ""}" type="button" onclick="window.JpgoDiningReserve.setChannel('phone')">${esc(tr("diningChanPhone", "📞 飯店代訂"))}</button>
          <button class="mini-btn ${drState.channel === "walkin" ? "on-starred" : ""}" type="button" onclick="window.JpgoDiningReserve.setChannel('walkin')">${esc(tr("diningChanWalkin", "🚶 現場候位"))}</button>
        </div>
        <div class="dining-tmpl-chips">
          ${DINING_TAGS.map(t => `<button class="dining-pill ${drState.tags.has(t.id) ? "is-active" : ""}" type="button" onclick="window.JpgoDiningReserve.toggleTag('${t.id}')">${esc(tagLabel(t))}</button>`).join("")}
        </div>
        <pre id="jpgoDiningTmplOut" class="dining-tmpl-out">${esc(tpl.jpText)}</pre>
        <div style="font-size:10.5px;color:var(--muted);">${esc(tpl.romajiHint)}</div>
        <div class="booking-parse-actions">
          <button class="btn btn-primary" type="button" onclick="window.JpgoDiningReserve.copyTemplate()">${esc(tr("diningCopyBtn", "📋 複製日文訂位訊息"))}</button>
        </div>
      </div>
    `;
  }

  function drOpenModal(placeId = null, dayIdx = 0) {
    const app = getApp();
    if (!app.openFeatureModal?.("dining-reserve")) return;
    drState.guestName = drState.guestName || drLoadGuestName();
    let targetPlace = placeId ? app.placeById?.get?.(Number(placeId)) : null;
    let targetDay = Number.isFinite(Number(dayIdx)) ? Number(dayIdx) : 0;
    const plan = app.state?.plan;
    if (!targetPlace && plan?.days?.length) {
      for (let d = 0; d < plan.days.length && !targetPlace; d++) {
        for (const id of plan.days[d]) {
          const p = app.placeById?.get?.(id);
          if (p && drIsFoodStop(p)) {
            targetPlace = p;
            targetDay = d;
            break;
          }
        }
      }
    }
    drState.placeId = targetPlace ? Number(targetPlace.id) : 0;
    drState.dayIdx = targetDay;
    drState.restaurantName = targetPlace ? (targetPlace.ja || targetPlace.title || "") : drState.restaurantName;
    const startIso = app.state?.planStartDate || "";
    drState.dateIso = (app.addDaysToIsoDate?.(startIso, targetDay)?.iso) || startIso || "2026-11-10";
    if (targetPlace && plan?.days?.[targetDay]) {
      try {
        const sched = app.scheduleDayEvents?.(plan, targetDay);
        const sIdx = plan.days[targetDay].indexOf(targetPlace.id);
        const ev = sched?.stopEvents?.[sIdx];
        if (ev && typeof app.formatMinToHHMM === "function") {
          drState.timeHHMM = app.formatMinToHHMM(ev.startMin);
        }
      } catch {}
    }
    drRenderModal();
  }

  function drPickStopFromSelect(val) {
    const [dStr, idStr] = String(val || "").split(":");
    drOpenModal(Number(idStr), Number(dStr));
  }

  function drUpdateField(key, val) {
    if (key === "adults") drState.adults = Math.max(1, Math.min(20, Number(val) || 2));
    else if (key === "kids") drState.kids = Math.max(0, Math.min(10, Number(val) || 0));
    else if (key === "guestName") {
      drState.guestName = String(val || "").slice(0, 64);
      drSaveGuestName(drState.guestName);
    } else if (key === "restaurantName") drState.restaurantName = String(val || "").slice(0, 100);
    else if (key === "dateIso") drState.dateIso = String(val || "");
    else if (key === "timeHHMM") drState.timeHHMM = String(val || "18:30");
    drRenderModal();
  }

  function drSetChannel(ch) {
    drState.channel = (ch === "phone" || ch === "walkin") ? ch : "dm";
    drRenderModal();
  }

  function drToggleTag(tagId) {
    if (drState.tags.has(tagId)) drState.tags.delete(tagId);
    else drState.tags.add(tagId);
    drRenderModal();
  }

  function drCopyTemplate() {
    const app = getApp();
    const nightStay = app.state?.plan?.nightStays?.[drState.dayIdx];
    const tpl = drBuildReservationTemplate({
      restaurantName: drState.restaurantName,
      dateIso: drState.dateIso,
      timeHHMM: drState.timeHHMM,
      adults: drState.adults,
      kids: drState.kids,
      guestName: drState.guestName,
      channel: drState.channel,
      tags: [...drState.tags],
      hotelName: nightStay?.name || "",
    });
    copyText(tpl.jpText, tr("diningCopiedToast", "📋 已複製日文訂位訊息！"));
  }

  // ============================================================
  // 🚃 1C. Timed Transit Handoff, Rush-Hour Warnings & Airport Express Cards (window.JpgoTransitIntel)
  // ============================================================
  function tiHaversineKm(lat1, lng1, lat2, lng2) {
    const app = getApp();
    if (typeof app.haversineKm === "function") return app.haversineKm(lat1, lng1, lat2, lng2);
    const toR = Math.PI / 180;
    const dLat = (lat2 - lat1) * toR;
    const dLng = (lng2 - lng1) * toR;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  }

  function tiFmtHHMM(min) {
    const clamped = Math.max(0, Math.min(1439, Math.round(Number(min) || 0)));
    return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
  }

  function tiJstToUnixSec(dateIso, minutes) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || "").trim());
    if (!m) return 0;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const clamped = Math.max(0, Math.min(1439, Math.round(Number(minutes) || 0)));
    const hh = Math.floor(clamped / 60);
    const mm = clamped % 60;
    return Math.floor(Date.UTC(y, mo - 1, d, hh - 9, mm, 0) / 1000);
  }

  function tiIsWeekdayJst(dateIso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || "").trim());
    if (!m) return false;
    const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
    return day >= 1 && day <= 5;
  }

  function tiResolveYahooEndpoint(pt) {
    if (!pt) return "";
    if (pt.kind === "airport" && pt.code && AIRPORT_JA_STATION[pt.code]) {
      return AIRPORT_JA_STATION[pt.code];
    }
    try {
      const snap = window.JpgoSubway?.snapPlace?.(pt);
      if (snap?.best?.distKm <= 1.2 && snap.best.station?.ja) {
        return snap.best.station.ja;
      }
    } catch {}
    const jaRaw = String(pt.ja || "").trim();
    if (jaRaw && /[\u3040-\u30ff\u4e00-\u9faf]/.test(jaRaw)) return jaRaw;
    return String(pt.title || pt.name || "").replace(/^[A-Z]{3}\s+/, "").trim();
  }

  function tiBuildYahooTransitUrl(fromPt, toPt, dateIso, departMin) {
    const fromName = tiResolveYahooEndpoint(fromPt);
    const toName = tiResolveYahooEndpoint(toPt);
    if (!fromName || !toName) return "";
    const params = new URLSearchParams({ from: fromName, to: toName, type: "1" });
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateIso || "").trim());
    if (m) {
      params.set("ym", `${m[1]}${m[2]}`);
      params.set("d", m[3]);
    }
    if (Number.isFinite(Number(departMin))) {
      const clamped = Math.max(0, Math.min(1439, Math.round(Number(departMin))));
      const hh = String(Math.floor(clamped / 60)).padStart(2, "0");
      const mm = String(clamped % 60).padStart(2, "0");
      params.set("hh", hh);
      params.set("m1", mm[0]);
      params.set("m2", mm[1]);
    }
    return `https://transit.yahoo.co.jp/search/result?${params.toString()}`;
  }

  function tiBuildGmapsTransitUrl(fromPt, toPt, dateIso, departMin) {
    if (!fromPt || !toPt) return "";
    const lat1 = Number(fromPt.lat);
    const lng1 = Number(fromPt.lng);
    const lat2 = Number(toPt.lat);
    const lng2 = Number(toPt.lng);
    if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return "";
    const params = new URLSearchParams({
      api: "1",
      origin: `${lat1.toFixed(5)},${lng1.toFixed(5)}`,
      destination: `${lat2.toFixed(5)},${lng2.toFixed(5)}`,
      travelmode: "transit",
    });
    const unixSec = tiJstToUnixSec(dateIso, departMin);
    if (unixSec > 0) params.set("departure_time", String(unixSec));
    return `https://www.google.com/maps/dir/?${params.toString()}`;
  }

  function tiDetectMetroRegion(pt) {
    if (!pt) return "";
    if (pt.pref === "東京都") return "tokyo";
    if (pt.pref === "大阪府") return "osaka";
    const lat = Number(pt.lat);
    const lng = Number(pt.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      if (tiHaversineKm(lat, lng, 35.6812, 139.7671) <= 25) return "tokyo";
      if (tiHaversineKm(lat, lng, 34.7025, 135.4959) <= 18) return "osaka";
    }
    return "";
  }

  function tiCheckLegRushHour(fromPt, toPt, dateIso, departMin) {
    if (!tiIsWeekdayJst(dateIso) || !Number.isFinite(Number(departMin))) {
      return { isRush: false, window: "", metro: "" };
    }
    const metro = tiDetectMetroRegion(fromPt) || tiDetectMetroRegion(toPt);
    if (!metro) return { isRush: false, window: "", metro: "" };
    const m = Math.round(Number(departMin));
    if (m >= 450 && m <= 570) return { isRush: true, window: "morning", metro };
    if (m >= 1050 && m <= 1170) return { isRush: true, window: "evening", metro };
    return { isRush: false, window: "", metro: "" };
  }

  function tiCollectSchedLegs(sched) {
    const out = [];
    if (!sched) return out;
    const stops = sched.stops || [];
    const stopEvs = sched.stopEvents || [];
    const metricsLegs = sched.metrics?.legs || [];
    if (sched.startAnchor && stops.length > 0 && stopEvs[0]) {
      const startEnd = sched.events?.[0]?.kind === "start" ? sched.events[0].endMin : Math.max(0, stopEvs[0].startMin - 20);
      out.push({ fromPt: sched.startAnchor, toPt: stops[0], departMin: startEnd, leg: metricsLegs[0] });
    }
    for (let i = 0; i < stops.length - 1; i++) {
      const legIdx = sched.startAnchor ? i + 1 : i;
      const departMin = stopEvs[i] ? stopEvs[i].endMin : null;
      out.push({ fromPt: stops[i], toPt: stops[i + 1], departMin, leg: metricsLegs[legIdx] });
    }
    if (stops.length > 0 && sched.endAnchor) {
      const lastIdx = stops.length - 1;
      const departMin = stopEvs[lastIdx] ? stopEvs[lastIdx].endMin : null;
      out.push({ fromPt: stops[lastIdx], toPt: sched.endAnchor, departMin, leg: metricsLegs[metricsLegs.length - 1] });
    }
    return out;
  }

  function tiDetectDayRushHours(sched) {
    const res = { hasRush: false, metro: "", morningCount: 0, eveningCount: 0, times: [] };
    if (!sched?.dateInfo?.iso) return res;
    const legs = tiCollectSchedLegs(sched);
    for (const item of legs) {
      const chk = tiCheckLegRushHour(item.fromPt, item.toPt, sched.dateInfo.iso, item.departMin);
      if (chk.isRush) {
        res.hasRush = true;
        if (!res.metro) res.metro = chk.metro;
        if (chk.window === "morning") res.morningCount++;
        if (chk.window === "evening") res.eveningCount++;
        res.times.push(tiFmtHHMM(item.departMin));
      }
    }
    return res;
  }

  function tiRecommendAirportExpress(airportCode, plan, stops, anchorFallback) {
    const passIds = Array.isArray(plan?.resolvedPassIds) && plan.resolvedPassIds.length
      ? plan.resolvedPassIds
      : (Array.isArray(plan?.passIds) ? plan.passIds : []);
    if (airportCode === "NRT") {
      if (passIds.includes("jr_tokyo_wide") || passIds.includes("jr_east_nagano_niigata") || passIds.includes("jr_east_tohoku")) {
        return "nex";
      }
      const ref = (Array.isArray(stops) && stops[0]) || anchorFallback;
      if (ref && Number.isFinite(Number(ref.lat)) && Number.isFinite(Number(ref.lng))) {
        const dUeno = tiHaversineKm(ref.lat, ref.lng, 35.7138, 139.7773);
        const dWest = Math.min(
          tiHaversineKm(ref.lat, ref.lng, 35.6909, 139.7003),
          tiHaversineKm(ref.lat, ref.lng, 35.6580, 139.7016),
          tiHaversineKm(ref.lat, ref.lng, 35.6285, 139.7388)
        );
        return dWest + 0.5 < dUeno ? "nex" : "skyliner";
      }
      return "skyliner";
    }
    if (airportCode === "KIX") {
      if (passIds.includes("kansai_wide") || passIds.includes("kansai_hiroshima") || passIds.includes("sanyo_sanin")) {
        return "haruka";
      }
      const list = Array.isArray(stops) ? stops : [];
      if (list.some(p => p?.pref === "京都府")) return "haruka";
      const ref = list[0] || anchorFallback;
      if (ref && Number.isFinite(Number(ref.lat)) && Number.isFinite(Number(ref.lng))) {
        const dNamba = tiHaversineKm(ref.lat, ref.lng, 34.6640, 135.5013);
        const dUmedaKyoto = Math.min(
          tiHaversineKm(ref.lat, ref.lng, 34.7025, 135.4959),
          tiHaversineKm(ref.lat, ref.lng, 34.9858, 135.7588)
        );
        return dNamba + 0.6 < dUmedaKyoto ? "rapit" : "haruka";
      }
      return "haruka";
    }
    return "";
  }

  function tiRenderLegDividerHtml(opts = {}) {
    const { activeMode, leg, fromPt, toPt, dateIso, departMin } = opts;
    if (!leg) return "";
    const baseText = `↓ ${leg.km.toFixed(1)} km · ~${leg.min} min`;
    if (activeMode !== "pass") {
      return `<div class="plan-leg-divider">${esc(baseText)}</div>`;
    }
    const yUrl = tiBuildYahooTransitUrl(fromPt, toPt, dateIso, departMin);
    const gUrl = tiBuildGmapsTransitUrl(fromPt, toPt, dateIso, departMin);
    const rush = tiCheckLegRushHour(fromPt, toPt, dateIso, departMin);
    const timeTag = Number.isFinite(Number(departMin)) ? ` · 🕒 ${tiFmtHHMM(departMin)}` : "";
    const rushBadge = rush.isRush
      ? `<span class="transit-leg-pill is-rush">${esc(tr("transitRushShort", "🚇 尖峰"))}</span>`
      : "";
    return `<div class="plan-leg-divider has-transit"><span>${esc(baseText + timeTag)}</span>${yUrl ? `<a class="transit-leg-pill is-yahoo" href="${esc(yUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("transitYahooBtn", "🚃 Yahoo!乗換 ↗"))}</a>` : ""}${gUrl ? `<a class="transit-leg-pill is-gmap" href="${esc(gUrl)}" target="_blank" rel="noopener noreferrer">${esc(tr("transitGmapBtn", "🗺️ GMap轉乘 ↗"))}</a>` : ""}${rushBadge}</div>`;
  }

  function tiRenderDayRushBannerHtml(dayIdx, sched, activeMode) {
    if (activeMode !== "pass") return "";
    const info = tiDetectDayRushHours(sched);
    if (!info.hasRush) return "";
    const city = info.metro === "osaka"
      ? tr("transitCityOsaka", "大阪")
      : tr("transitCityTokyo", "東京");
    const timesStr = [...new Set(info.times)].slice(0, 4).join("、");
    return `<div class="transit-rush-banner">${esc(tr("transitRushBanner", "⚠️ {city}平日尖峰提醒（{times}）：避開 07:30–09:30／17:30–19:30 滿員電車，大行李建議提早／延後 30 分或走弱冷房・端車廂。", { city, times: timesStr }))}</div>`;
  }

  function tiBuildAirportGridHtml(code, recId) {
    const data = AIRPORT_EXPRESS_DATA[code];
    if (!data) return "";
    return `
      <div class="airport-express-grid">
        ${data.options.map(opt => {
          const isRec = opt.id === recId;
          return `
            <div class="airport-express-col ${isRec ? "is-rec" : ""}">
              <div class="airport-express-col-head">
                <strong>${esc(opt.name)}</strong>
                <span class="airport-express-badge">${esc(isRec ? tr("airportExpressRecBadge", "★ 本趟推薦") : pickLocText(opt.badge))}</span>
              </div>
              <div class="airport-express-line">⏱️ ${esc(pickLocText(opt.time))}</div>
              <div class="airport-express-line">💴 ${esc(pickLocText(opt.price))}</div>
              <div class="airport-express-line">📍 ${esc(pickLocText(opt.bestFor))}</div>
              <div class="airport-express-line" style="color:var(--muted);">🎫 ${esc(pickLocText(opt.passNote))}</div>
              <a class="dining-pill is-tc" style="align-self:flex-start;margin-top:2px;" href="${esc(pickLocText(opt.url))}" target="_blank" rel="noopener noreferrer">${esc(tr("airportExpressOfficialBtn", "官網購票 ↗"))}</a>
            </div>
          `;
        }).join("")}
      </div>
    `;
  }

  function tiRenderAirportExpressDayHtml(dayIdx, sched, plan, activeMode) {
    if (activeMode !== "pass" || !sched) return "";
    const codes = [];
    if (sched.startAnchor?.kind === "airport" && AIRPORT_EXPRESS_DATA[sched.startAnchor.code]) {
      codes.push(sched.startAnchor.code);
    }
    if (sched.endAnchor?.kind === "airport" && AIRPORT_EXPRESS_DATA[sched.endAnchor.code] && !codes.includes(sched.endAnchor.code)) {
      codes.push(sched.endAnchor.code);
    }
    if (!codes.length) return "";
    return codes.map(code => {
      const data = AIRPORT_EXPRESS_DATA[code];
      const recId = tiRecommendAirportExpress(code, plan, sched.stops, sched.endAnchor || sched.startAnchor);
      const recObj = data.options.find(o => o.id === recId) || data.options[0];
      return `
        <details class="airport-express-card" data-airport-code="${code}">
          <summary class="airport-express-summary">
            <span>🚄 ${esc(pickLocText(data.title))}</span>
            <span class="airport-express-rec">${esc(tr("airportExpressRecSummary", "推薦：{name}", { name: recObj.name }))} ▾</span>
          </summary>
          ${tiBuildAirportGridHtml(code, recId)}
        </details>
      `;
    }).join("");
  }

  let tiModalAirportCode = "NRT";

  function tiRenderAirportModal() {
    const app = getApp();
    const box = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!box) return;
    const code = AIRPORT_EXPRESS_DATA[tiModalAirportCode] ? tiModalAirportCode : "NRT";
    const data = AIRPORT_EXPRESS_DATA[code];
    const plan = app.state?.plan;
    const recId = tiRecommendAirportExpress(code, plan, plan?.days?.[0]?.map(id => app.placeById?.get?.(id)).filter(Boolean) || [], null);
    box.innerHTML = `
      <div class="jpgo-modal-head">
        <span id="jpgoFeatureModalTitle">${esc(tr("airportExpressModalTitle", "🚄 機場特急比較卡"))}</span>
        <button class="jpgo-modal-close" type="button" aria-label="${esc(tr("modalCloseAria", "關閉視窗"))}" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="wallet-filter-pills">
          <button class="mini-btn ${code === "NRT" ? "on-starred" : ""}" type="button" onclick="window.JpgoTransitIntel.setAirportModalTab('NRT')">🗼 NRT 成田（Skyliner vs N'EX）</button>
          <button class="mini-btn ${code === "KIX" ? "on-starred" : ""}" type="button" onclick="window.JpgoTransitIntel.setAirportModalTab('KIX')">🐙 KIX 關西（HARUKA vs Rapi:t）</button>
        </div>
        <div style="font-size:12.5px;font-weight:800;">${esc(pickLocText(data.title))}</div>
        ${tiBuildAirportGridHtml(code, recId)}
        <div class="wallet-privacy-bar">${esc(tr("airportExpressTip", "💡 票價與班次為參考區間，出發前請點上方官網確認最新時刻表與外國人優惠方案。"))}</div>
      </div>
    `;
  }

  function tiOpenAirportExpressModal(defaultCode = "NRT") {
    const app = getApp();
    const plan = app.state?.plan;
    const apCode = defaultCode && AIRPORT_EXPRESS_DATA[defaultCode]
      ? defaultCode
      : ((plan?.arriveAirport?.code && AIRPORT_EXPRESS_DATA[plan.arriveAirport.code]) ? plan.arriveAirport.code : "NRT");
    tiModalAirportCode = apCode;
    if (!app.openFeatureModal?.("airport-express")) return;
    tiRenderAirportModal();
  }

  function tiSetAirportModalTab(code) {
    tiModalAirportCode = AIRPORT_EXPRESS_DATA[code] ? code : "NRT";
    tiRenderAirportModal();
  }

  // Hydrate stored notes immediately when module loads
  snHydrateFromStorage();

  window.JpgoStopNotes = {
    STORAGE_KEY: STOP_NOTES_STORAGE_KEY,
    MAX_BYTES: STOP_NOTES_MAX_BYTES,
    getNote: snGetNote,
    getAllNotes: snGetAllNotes,
    setNote: snSetNote,
    deleteNote: snDeleteNote,
    clearAllNotes: snClearAllNotes,
    mergeNotes: snMergeNotes,
    hasNotesForPlan: snHasNotesForPlan,
    exportNotesForPlan: snExportNotesForPlan,
    formatStopNoteLines: snFormatStopNoteLines,
    formatStopNoteInlineSummary: snFormatStopNoteInlineSummary,
    formatStopNotePrintHtml: snFormatStopNotePrintHtml,
    renderStopNoteBadgeHtml: snRenderStopNoteBadgeHtml,
    openEditor: snOpenEditor,
    saveFromModal: snSaveFromModal,
    deleteFromModal: snDeleteFromModal,
    sendRefToWallet: snSendRefToWallet,
    openAllNotesModal: snOpenAllNotesModal,
  };

  window.JpgoDiningReserve = {
    DINING_TAGS,
    isFoodStop: drIsFoodStop,
    prefToJaArea: drPrefToJaArea,
    buildTabelogUrl: drBuildTabelogUrl,
    buildTableCheckUrl: drBuildTableCheckUrl,
    buildHotPepperUrl: drBuildHotPepperUrl,
    buildReservationTemplate: drBuildReservationTemplate,
    renderStopDiningBarHtml: drRenderStopDiningBarHtml,
    openModal: drOpenModal,
    pickStopFromSelect: drPickStopFromSelect,
    updateField: drUpdateField,
    setChannel: drSetChannel,
    toggleTag: drToggleTag,
    copyTemplate: drCopyTemplate,
  };

  window.JpgoTransitIntel = {
    AIRPORT_EXPRESS_DATA,
    AIRPORT_JA_STATION,
    jstToUnixSec: tiJstToUnixSec,
    isWeekdayJst: tiIsWeekdayJst,
    resolveYahooEndpoint: tiResolveYahooEndpoint,
    buildYahooTransitUrl: tiBuildYahooTransitUrl,
    buildGmapsTransitUrl: tiBuildGmapsTransitUrl,
    detectMetroRegion: tiDetectMetroRegion,
    checkLegRushHour: tiCheckLegRushHour,
    detectDayRushHours: tiDetectDayRushHours,
    recommendAirportExpress: tiRecommendAirportExpress,
    renderLegDividerHtml: tiRenderLegDividerHtml,
    renderDayRushBannerHtml: tiRenderDayRushBannerHtml,
    renderAirportExpressDayHtml: tiRenderAirportExpressDayHtml,
    openAirportExpressModal: tiOpenAirportExpressModal,
    setAirportModalTab: tiSetAirportModalTab,
  };
})();
