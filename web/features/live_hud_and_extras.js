// JPGO v39 Feature Module: #8 Custom GMaps Stop Insert, #4 Live Japan HUD, #3 Anime×Food Mix, #9 47-Pref Conquest Map
(() => {
  "use strict";

  const CUSTOM_PLACES_KEY = "jpgo_custom_places_v1";
  const CUSTOM_ID_BASE = 900000001;
  const ANIME_ID_BASE = 800000001;

  function getApp() {
    return window.JPGO_APP || {};
  }

  function sc(s) {
    return getApp().getCurrentLang?.() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
  }

  // ============================================================
  // ➕ #8 Insert Any Custom Stop via Google Maps URL / Coords / Search
  // ============================================================
  function loadCustomStore() {
    try {
      const arr = JSON.parse(localStorage.getItem(CUSTOM_PLACES_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveCustomStore(arr) {
    try {
      localStorage.setItem(CUSTOM_PLACES_KEY, JSON.stringify(arr.slice(0, 120)));
    } catch {}
  }

  function normalizeCustomPlace(raw) {
    return {
      id: Number(raw.id),
      title: String(raw.title || "自訂景點"),
      ja: String(raw.ja || ""),
      region: String(raw.region || "自訂"),
      pref: String(raw.pref || "自訂"),
      cat: String(raw.cat || "自然風景・公園・展望"),
      lat: Number(raw.lat),
      lng: Number(raw.lng),
      note: String(raw.note || ""),
      url: String(raw.url || `https://www.google.com/maps/search/?api=1&query=${raw.lat},${raw.lng}`),
      dup: false,
      cu: "",
      oh: "",
      ph: "",
      ws: "",
      im: String(raw.im || ""),
      hasOsm: false,
      isCustom: true,
      isAnimeStop: Boolean(raw.isAnimeStop),
      search: String(raw.title || "").toLowerCase(),
    };
  }

  function hydrateCustomPlaces() {
    const app = getApp();
    if (!app.placeById) return 0;
    const arr = loadCustomStore();
    let count = 0;
    arr.forEach(item => {
      if (item && Number.isFinite(Number(item.id)) && Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng))) {
        app.placeById.set(Number(item.id), normalizeCustomPlace(item));
        count++;
      }
    });
    return count;
  }

  function registerCustomPlace(spec, useAnimeId = false) {
    const app = getApp();
    const arr = loadCustomStore();
    let nextId = useAnimeId ? ANIME_ID_BASE : CUSTOM_ID_BASE;
    if (spec.id && Number.isFinite(Number(spec.id))) {
      nextId = Number(spec.id);
    } else {
      const existing = arr.map(x => Number(x.id)).filter(n => useAnimeId ? (n >= ANIME_ID_BASE && n < CUSTOM_ID_BASE) : n >= CUSTOM_ID_BASE);
      if (existing.length > 0) nextId = Math.max(...existing) + 1;
    }
    const placeObj = normalizeCustomPlace({ ...spec, id: nextId });
    const filtered = arr.filter(x => Number(x.id) !== nextId);
    filtered.push({
      id: placeObj.id,
      title: placeObj.title,
      ja: placeObj.ja,
      region: placeObj.region,
      pref: placeObj.pref,
      cat: placeObj.cat,
      lat: placeObj.lat,
      lng: placeObj.lng,
      note: placeObj.note,
      url: placeObj.url,
      im: placeObj.im,
      isAnimeStop: placeObj.isAnimeStop,
    });
    saveCustomStore(filtered);
    app.placeById?.set(placeObj.id, placeObj);
    return placeObj;
  }

  function addCustomStopToPlan(spec, dayIdx = 0) {
    const app = getApp();
    const state = app.state;
    const place = registerCustomPlace(spec, Boolean(spec.isAnimeStop));
    if (!state.plan || !Array.isArray(state.plan.days) || state.plan.days.length === 0) {
      state.plan = {
        title: place.title,
        days: [[place.id]],
        travelMode: state.planTravelMode || "pass",
        passIds: [],
        resolvedPassIds: [],
        drivePreset: "",
      };
    } else {
      const target = Math.max(0, Math.min(state.plan.days.length - 1, Number(dayIdx) || 0));
      if (!state.plan.days[target].includes(place.id)) {
        state.plan.days[target].push(place.id);
      }
    }
    app.recomputePlanContinuity?.(state.plan);
    app.savePlanDraft?.();
    return place;
  }

  async function resolveInputToCoords(rawInput) {
    const txt = String(rawInput || "").trim();
    if (!txt) return null;

    // 1. Direct "lat, lng"
    const mCoord = /^(-?\d{1,2}\.\d+)\s*[,\s]\s*(-?\d{1,3}\.\d+)$/.exec(txt);
    if (mCoord) {
      const lat = Number(mCoord[1]);
      const lng = Number(mCoord[2]);
      if (lat >= 20 && lat <= 47 && lng >= 122 && lng <= 155) {
        return { lat, lng, name: "" };
      }
    }

    // 2. Google Maps URL -> check @lat,lng locally first, then reuse Worker /api/resolve-stay-url
    if (/^https?:\/\//i.test(txt)) {
      const mAt = /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/.exec(txt);
      if (mAt) return { lat: Number(mAt[1]), lng: Number(mAt[2]), name: "" };
      try {
        const res = await fetch("/api/resolve-stay-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: txt }),
        });
        const data = await res.json();
        if (data && data.ok && Number.isFinite(Number(data.lat)) && Number.isFinite(Number(data.lng))) {
          return { lat: Number(data.lat), lng: Number(data.lng), name: data.name || "" };
        }
      } catch {}
      return null;
    }

    // 3. Free Nominatim Japan fallback for plain text place names
    try {
      const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=jp&q=${encodeURIComponent(txt)}`;
      const res = await fetch(u);
      const arr = await res.json();
      if (Array.isArray(arr) && arr[0]) {
        return {
          lat: Number(arr[0].lat),
          lng: Number(arr[0].lon),
          name: String(arr[0].display_name || txt).split(",")[0].trim(),
        };
      }
    } catch {}
    return null;
  }

  function openModal(defaultDayIdx = 0) {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const days = app.state?.plan?.days || [[]];
    const safeDay = Math.max(0, Math.min(days.length - 1, Number(defaultDayIdx) || 0));
    const dayOpts = days.map((_, idx) => `<option value="${idx}" ${idx === safeDay ? "selected" : ""}>Day ${idx + 1}</option>`).join("");
    const modal = app.openFeatureModal?.("custom-stop");
    if (!modal) return;
    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>➕ ${esc(app.t?.("customStopModalTitle") || "貼 Google Maps 連結插入自訂私房點")}</span>
        <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div style="font-size:12px;color:var(--muted);line-height:1.5;">
          ${esc(app.t?.("customStopDesc") || "支援直接貼上 IG/Threads 看到的 maps.app.goo.gl 短網址、完整 Google Maps 連結、經緯度（例：35.658, 139.701）或日本地名。")}
        </div>
        <div class="planner-field">
          <label for="csInputUrl">${esc(app.t?.("customStopUrlLbl") || "Google Maps 連結／座標／店名")}</label>
          <input id="csInputUrl" type="text" placeholder="https://maps.app.goo.gl/... 或 35.664, 139.729" style="width:100%;padding:8px 10px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" />
        </div>
        <div class="planner-grid">
          <div class="planner-field">
            <label for="csInputTitle">${esc(app.t?.("customStopNameLbl") || "自訂名稱（選填）")}</label>
            <input id="csInputTitle" type="text" placeholder="${sc("例：IG 必吃厚鬆餅")}" style="width:100%;padding:7px 9px;border-radius:9px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);" />
          </div>
          <div class="planner-field">
            <label for="csSelectDay">${esc(app.t?.("customStopDayLbl") || "插入哪一天")}</label>
            <select id="csSelectDay">${dayOpts}</select>
          </div>
        </div>
        <div class="planner-field">
          <label for="csSelectCat">${esc(app.t?.("customStopCatLbl") || "分類（供停留時間與日曆計算）")}</label>
          <select id="csSelectCat">
            <option value="咖啡・甜點・烘焙">${sc("☕ 咖啡・甜點・烘焙")}</option>
            <option value="拉麵・麵類">${sc("🍜 拉麵・麵類")}</option>
            <option value="壽司・海鮮・和食・餐酒">${sc("🍣 壽司・海鮮・和食・餐酒")}</option>
            <option value="燒肉・肉料理・炸物">${sc("🥩 燒肉・肉料理・炸物")}</option>
            <option value="購物・古著・選物・商圈">${sc("🛍️ 購物・古著・選物・商圈")}</option>
            <option value="神社・寺廟・城堡・文化">${sc("⛩️ 神社・寺廟・城堡・文化")}</option>
            <option value="自然風景・公園・展望" selected>${sc("🌳 自然風景・公園・展望")}</option>
            <option value="溫泉・住宿飯店">${sc("♨️ 溫泉・住宿飯店")}</option>
          </select>
        </div>
        <div id="csStatus" style="font-size:12px;color:var(--muted);"></div>
        <button class="btn btn-primary" id="btnCsSubmit" type="button" style="min-height:42px;font-weight:800;">
          ➕ ${esc(app.t?.("customStopSubmitBtn") || "解析並插入行程")}
        </button>
      </div>
    `;
    const btn = document.getElementById("btnCsSubmit");
    if (btn) {
      btn.onclick = async () => {
        const rawUrl = (document.getElementById("csInputUrl")?.value || "").trim();
        const customTitle = (document.getElementById("csInputTitle")?.value || "").trim();
        const dayIdx = Number(document.getElementById("csSelectDay")?.value || 0);
        const cat = document.getElementById("csSelectCat")?.value || "自然風景・公園・展望";
        const statusEl = document.getElementById("csStatus");
        if (!rawUrl) {
          if (statusEl) statusEl.textContent = "請先輸入連結、座標或地名！";
          return;
        }
        btn.disabled = true;
        if (statusEl) statusEl.textContent = "⏳ 正在解析座標中...";
        const hit = await resolveInputToCoords(rawUrl);
        btn.disabled = false;
        if (!hit) {
          if (statusEl) statusEl.textContent = "⚠️ 無法解析座標，請改貼含座標的連結或直接輸入 35.658, 139.701";
          return;
        }
        const finalTitle = customTitle || hit.name || "我的私房景點";
        const url = /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `https://www.google.com/maps/search/?api=1&query=${hit.lat},${hit.lng}`;
        const placed = addCustomStopToPlan({ title: finalTitle, cat, lat: hit.lat, lng: hit.lng, url, pref: "自訂", region: "自訂" }, dayIdx);
        app.closeFeatureModal?.();
        app.renderPlanUI?.();
        app.renderPlanMapAndRoutes?.(true);
        app.showToast?.(app.t?.("customStopAddedToast", { title: placed.title, d: dayIdx + 1 }) || `已將「${placed.title}」插入 Day ${dayIdx + 1}`);
      };
    }
  }

  window.JpgoCustomStops = {
    hydrateCustomPlaces,
    registerCustomPlace,
    addCustomStopToPlan,
    resolveInputToCoords,
    openModal,
  };

  // ============================================================
  // 🚨 #4 Live Japan Tactical HUD (GPS + Queue Swap + Rain Rescue + Voice Phrase Card)
  // ============================================================
  const SURVIVAL_PHRASES = [
    {
      key: "wait",
      label: "候位人數",
      labels: { zh: "候位人數", "zh-CN": "候位人数", en: "Wait time", ja: "待ち時間", ko: "대기 시간" },
      ja: "2名です。待ち時間はどのくらいですか？",
      romaji: "Ni-mei desu. Machi-jikan wa dono kurai desu ka?",
      zh: "我們兩位，請問大概要等多久？",
      tr: { zh: "我們兩位，請問大概要等多久？", "zh-CN": "我们两位，请问大概要等多久？", en: "Party of two. How long is the wait?", ko: "2명입니다. 대기 시간이 얼마나 걸릴까요?" },
    },
    {
      key: "allergy",
      label: "不吃生食／過敏",
      labels: { zh: "不吃生食／過敏", "zh-CN": "不吃生食／过敏", en: "No raw food", ja: "生ものNG", ko: "날것 불가" },
      ja: "生ものが食べられません。火を通したものをお願いします。",
      romaji: "Namamono ga taberaremasen. Hi o tōshita mono o onegaishimasu.",
      zh: "我不吃生食，請幫忙做成全熟的。",
      tr: { zh: "我不吃生食，請幫忙做成全熟的。", "zh-CN": "我不吃生食，请帮忙做成全熟的。", en: "I cannot eat raw food. Could you please cook it thoroughly?", ko: "날것을 못 먹습니다. 익힌 것으로 부탁드립니다." },
    },
    {
      key: "luggage",
      label: "寄放行李",
      labels: { zh: "寄放行李", "zh-CN": "寄存行李", en: "Store luggage", ja: "荷物預かり", ko: "짐 보관" },
      ja: "チェックイン前に荷物を預かってもらえますか？",
      romaji: "Chekku-in mae ni nimotsu o azukatte moraemasu ka?",
      zh: "請問入住前可以先寄放行李嗎？",
      tr: { zh: "請問入住前可以先寄放行李嗎？", "zh-CN": "请问入住前可以先寄存行李吗？", en: "Could I store my luggage before check-in?", ko: "체크인 전에 짐을 맡길 수 있을까요?" },
    },
    {
      key: "split",
      label: "分開結帳",
      labels: { zh: "分開結帳", "zh-CN": "分开结账", en: "Split bill", ja: "別会計", ko: "따로 계산" },
      ja: "別々にお会計をお願いします。",
      romaji: "Betsubetsu ni okaikei o onegaishimasu.",
      zh: "不好意思，我們想分開結帳。",
      tr: { zh: "不好意思，我們想分開結帳。", "zh-CN": "不好意思，我们想分开结账。", en: "Could we pay separately, please?", ko: "따로 계산해 주세요." },
    },
    {
      key: "taxfree",
      label: "免稅退稅",
      labels: { zh: "免稅退稅", "zh-CN": "免税退税", en: "Tax-free", ja: "免税手続き", ko: "면세 신청" },
      ja: "免税手続きはできますか？パスポートを持っています。",
      romaji: "Menzei tetsuzuki wa dekimasu ka? Pasupōto o motte imasu.",
      zh: "請問可以辦免稅嗎？我有帶護照。",
      tr: { zh: "請問可以辦免稅嗎？我有帶護照。", "zh-CN": "请问可以办免税吗？我有带护照。", en: "Is tax-free available? I have my passport.", ko: "면세 처리가 가능한가요? 여권 가지고 있습니다." },
    },
    {
      key: "recommend",
      label: "推薦招牌",
      labels: { zh: "推薦招牌", "zh-CN": "推荐招牌", en: "Recommend", ja: "おすすめ", ko: "메뉴 추천" },
      ja: "一番おすすめのメニューは何ですか？",
      romaji: "Ichiban osusume no menyū wa nan desu ka?",
      zh: "請問店裡最推薦哪一道招牌？",
      tr: { zh: "請問店裡最推薦哪一道招牌？", "zh-CN": "请问店里最推荐哪一道招牌？", en: "What is your most recommended dish?", ko: "가장 추천하는 메뉴가 무엇인가요?" },
    },
    {
      key: "toilet",
      label: "洗手間在哪",
      labels: { zh: "洗手間在哪", "zh-CN": "洗手间在哪", en: "Restroom", ja: "トイレ", ko: "화장실 위치" },
      ja: "トイレはどこですか？",
      romaji: "Toire wa doko desu ka?",
      zh: "請問洗手間在哪裡？",
      tr: { zh: "請問洗手間在哪裡？", "zh-CN": "请问洗手间在哪里？", en: "Excuse me, where is the restroom?", ko: "화장실이 어디에 있나요?" },
    },
    {
      key: "photo",
      label: "幫忙拍照",
      labels: { zh: "幫忙拍照", "zh-CN": "帮忙拍照", en: "Take a photo", ja: "写真撮影", ko: "사진 부탁" },
      ja: "写真を撮っていただけますか？",
      romaji: "Shashin o totte itadakemasu ka?",
      zh: "不好意思，可以幫我們拍張照嗎？",
      tr: { zh: "不好意思，可以幫我們拍張照嗎？", "zh-CN": "不好意思，可以帮我们拍张照吗？", en: "Could you please take a photo for us?", ko: "죄송하지만 사진 한 장 찍어 주실 수 있나요?" },
    },
    {
      key: "card",
      label: "可以刷卡嗎",
      labels: { zh: "可以刷卡嗎", "zh-CN": "可以刷卡吗", en: "Credit card?", ja: "カード払い", ko: "카드 결제" },
      ja: "カードで払えますか？",
      romaji: "Kādo de haraemasu ka?",
      zh: "請問可以刷信用卡嗎？",
      tr: { zh: "請問可以刷信用卡嗎？", "zh-CN": "请问可以刷信用卡吗？", en: "Can I pay by credit card?", ko: "카드로 결제할 수 있나요?" },
    },
    {
      key: "locker",
      label: "附近置物櫃",
      labels: { zh: "附近置物櫃", "zh-CN": "附近储物柜", en: "Coin locker", ja: "ロッカー", ko: "물품보관함" },
      ja: "近くにコインロッカーはありますか？",
      romaji: "Chikaku ni koin rokkā wa arimasu ka?",
      zh: "請問附近有投幣式置物櫃嗎？",
      tr: { zh: "請問附近有投幣式置物櫃嗎？", "zh-CN": "请问附近有投币式储物柜吗？", en: "Are there any coin lockers nearby?", ko: "근처에 코인락커가 있나요?" },
    },
    {
      key: "taxi",
      label: "計程車地址",
      labels: { zh: "計程車地址", "zh-CN": "出租车地址", en: "Taxi address", ja: "タクシー", ko: "택시 주소" },
      ja: "この住所までお願いします。",
      romaji: "Kono jūsho made onegaishimasu.",
      zh: "麻煩載我到這個地址。",
      tr: { zh: "麻煩載我到這個地址。", "zh-CN": "麻烦载我到这个地址。", en: "Please take me to this address.", ko: "이 주소로 가 주세요." },
    },
    {
      key: "lastTrain",
      label: "末班車時間",
      labels: { zh: "末班車時間", "zh-CN": "末班车时间", en: "Last train", ja: "終電時刻", ko: "막차 시간" },
      ja: "終電は何時ですか？",
      romaji: "Shūden wa nanji desu ka?",
      zh: "請問末班車是幾點？",
      tr: { zh: "請問末班車是幾點？", "zh-CN": "请问末班车是几点？", en: "What time is the last train?", ko: "막차가 몇 시인가요?" },
    },
    {
      key: "lost",
      label: "遺失物／交番",
      labels: { zh: "遺失物／交番", "zh-CN": "遗失物／警亭", en: "Lost item", ja: "落とし物", ko: "분실물/파출소" },
      ja: "落とし物をしました。交番はどこですか？",
      romaji: "Otoshimono o shimashita. Kōban wa doko desu ka?",
      zh: "我弄丟東西了，請問派出所（交番）在哪裡？",
      tr: { zh: "我弄丟東西了，請問派出所（交番）在哪裡？", "zh-CN": "我弄丢东西了，请问派出所（交番）在哪里？", en: "I lost something. Where is the nearest police box (koban)?", ko: "물건을 잃어버렸습니다. 파출소(고반)가 어디인가요?" },
    },
    {
      key: "receipt",
      label: "索取收據",
      labels: { zh: "索取收據", "zh-CN": "索取收据", en: "Receipt", ja: "領収書", ko: "영수증 요청" },
      ja: "領収書をお願いします。",
      romaji: "Ryōshūsho o onegaishimasu.",
      zh: "麻煩給我收據。",
      tr: { zh: "麻煩給我收據。", "zh-CN": "麻烦给我收据。", en: "Could I have a receipt, please?", ko: "영수증 부탁드립니다." },
    },
  ];

  const hudState = { tab: "radar", gpsLat: null, gpsLng: null, isSimulated: true, phraseIdx: 0, menuQuery: "", menuResult: null, menuLoading: false, menuError: "" };

  const MENU_QUICK_GLOSSARY = [
    ["食券", "先在販賣機買餐券再入座", "Ticket machine"],
    ["現金のみ", "只收現金（不可刷卡/IC）", "Cash only"],
    ["並盛", "標準份量", "Regular size"],
    ["大盛", "加大份量", "Large size"],
    ["特盛", "特大份量", "Extra large"],
    ["替え玉", "加麵（九州豚骨拉麵常見）", "Extra noodles"],
    ["味玉", "溏心調味蛋", "Soft-boiled egg"],
    ["チャーシュー", "叉燒肉", "Chashu pork"],
    ["つけ麺", "沾麵", "Dipping noodles"],
    ["醤油", "醬油湯底", "Soy sauce broth"],
    ["味噌", "味噌湯底", "Miso broth"],
    ["塩", "鹽味清湯", "Salt broth"],
    ["豚骨", "豚骨濃湯", "Pork bone broth"],
    ["唐揚げ", "日式炸雞", "Fried chicken"],
    ["餃子", "煎餃", "Gyoza dumplings"],
    ["刺身", "生魚片", "Sashimi"],
    ["天ぷら", "天婦羅炸物", "Tempura"],
    ["親子丼", "雞肉滑蛋蓋飯", "Chicken & egg bowl"],
    ["かつ丼", "炸豬排滑蛋蓋飯", "Pork cutlet bowl"],
    ["焼肉", "日式烤肉", "Grilled meat"],
    ["ホルモン", "內臟烤肉", "Offal / Horumon"],
    ["生ビール", "生啤酒", "Draft beer"],
    ["ハイボール", "威士忌蘇打", "Highball"],
    ["烏龍茶", "烏龍茶", "Oolong tea"],
    ["飲み放題", "飲料喝到飽", "All-you-can-drink"],
    ["食べ放題", "食物吃到飽", "All-you-can-eat"],
    ["お通し", "居酒屋小菜（低消座位費）", "Table appetizer fee"],
    ["税込", "含稅價", "Tax included"],
    ["税抜", "未稅價（結帳+8%/10%）", "Before tax"],
    ["おすすめ", "店家推薦招牌", "Recommended"],
    ["限定", "期間限定／數量限定", "Limited edition"],
    ["売切", "已售完", "Sold out"],
    ["辛口", "偏辣／不甜（酒類）", "Spicy / Dry"],
    ["甘口", "偏甜", "Sweet / Mild"],
    ["持ち帰り", "外帶（8%稅）", "Takeout"],
    ["店内飲食", "內用（10%稅）", "Dine-in"],
    ["領収書", "正式收據（報帳用）", "Receipt"],
    ["ご飯おかわり無料", "白飯免費續碗", "Free rice refill"],
    ["セット", "套餐組合", "Set meal"],
    ["単品", "單點", "A la carte"],
  ];

  function lookupLocalMenuGlossary(query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return MENU_QUICK_GLOSSARY.slice(0, 12);
    return MENU_QUICK_GLOSSARY.filter(([ja, zh, en]) =>
      ja.toLowerCase().includes(q) || zh.toLowerCase().includes(q) || en.toLowerCase().includes(q)
    );
  }

  function resizeImageFileToDataUrl(file, maxWidth = 960, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("read failed"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("decode failed"));
        img.onload = () => {
          const scale = img.width > maxWidth ? (maxWidth / img.width) : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          let out = c.toDataURL("image/jpeg", quality);
          if (out.length > 160000) out = c.toDataURL("image/jpeg", 0.55);
          if (out.length > 230000) out = c.toDataURL("image/jpeg", 0.40);
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function translateMenuRequest(payload) {
    const app = getApp();
    hudState.menuLoading = true;
    hudState.menuError = "";
    renderHudContent();
    try {
      const res = await fetch("/api/translate-menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, lang: app.getCurrentLang?.() || "zh" }),
      });
      const data = await res.json();
      hudState.menuLoading = false;
      if (data && data.ok && Array.isArray(data.items) && data.items.length) {
        hudState.menuResult = data;
      } else {
        hudState.menuResult = null;
        hudState.menuError = app.t?.("hudMenuFallbackMsg") || "目前離線或 AI 額度忙碌中，已自動顯示離線常見詞彙速查！";
      }
    } catch {
      hudState.menuLoading = false;
      hudState.menuResult = null;
      hudState.menuError = app.t?.("hudMenuFallbackMsg") || "目前離線或 AI 額度忙碌中，已自動顯示離線常見詞彙速查！";
    }
    renderHudContent();
    return hudState.menuResult;
  }

  async function translateMenuText(rawText) {
    const txt = String(rawText ?? document.getElementById("hudMenuTextInp")?.value ?? "").trim();
    hudState.menuQuery = txt;
    if (!txt) {
      hudState.menuResult = null;
      hudState.menuError = "";
      renderHudContent();
      return null;
    }
    return translateMenuRequest({ menuText: txt });
  }

  async function translateMenuFile(file) {
    if (!file) return null;
    try {
      const imageDataUrl = await resizeImageFileToDataUrl(file);
      return translateMenuRequest({ imageDataUrl });
    } catch {
      hudState.menuError = "無法讀取這張照片，請改拍清晰一點或直接輸入日文關鍵字。";
      renderHudContent();
      return null;
    }
  }

  function speakJa(text) {
    try {
      if (typeof window !== "undefined" && window.speechSynthesis && typeof SpeechSynthesisUtterance === "function") {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "ja-JP";
        u.rate = 0.9;
        window.speechSynthesis.speak(u);
      }
    } catch {}
  }

  function findNextUnvisitedPlanStop() {
    const app = getApp();
    const days = app.state?.plan?.days || [];
    for (let d = 0; d < days.length; d++) {
      for (const id of days[d]) {
        if (!app.userState?.visited?.has(id)) {
          const p = app.placeById?.get(id);
          if (p) return { place: p, dayIdx: d };
        }
      }
    }
    return null;
  }

  function getActiveCoords() {
    if (Number.isFinite(hudState.gpsLat) && Number.isFinite(hudState.gpsLng)) {
      return { lat: hudState.gpsLat, lng: hudState.gpsLng, isSimulated: hudState.isSimulated };
    }
    const next = findNextUnvisitedPlanStop();
    if (next) return { lat: next.place.lat, lng: next.place.lng, isSimulated: true };
    return { lat: 35.6812, lng: 139.7671, isSimulated: true }; // Tokyo Station preview fallback
  }

  function findNearbySpots(center, predicate, maxKm = 2.0) {
    const app = getApp();
    const list = app.PLACES || [];
    const scan = radius => list
      .filter(predicate)
      .map(p => {
        const km = app.haversineKm ? app.haversineKm(center.lat, center.lng, p.lat, p.lng) : 999;
        const hrs = window.JpgoHours?.isOpenNowJapan?.(p.oh) || { known: false, open: false };
        return { p, km, hrs };
      })
      .filter(x => x.km <= radius)
      .sort((a, b) => {
        const aOpen = a.hrs.open ? 0 : 1;
        const bOpen = b.hrs.open ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return a.km - b.km;
      })
      .slice(0, 6);

    const near = scan(maxKm);
    return near.length >= 2 ? near : scan(6.0);
  }

  function renderHudContent() {
    const app = getApp();
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const modal = document.getElementById("jpgoFeatureModalBody");
    if (!modal) return;
    const center = getActiveCoords();
    const nextInfo = findNextUnvisitedPlanStop();
    const nextPlace = nextInfo?.place || null;
    const distKm = nextPlace && app.haversineKm ? app.haversineKm(center.lat, center.lng, nextPlace.lat, nextPlace.lng) : null;
    const distTxt = distKm == null ? "--" : (distKm < 1 ? `${Math.round(distKm * 1000)} m` : `${distKm.toFixed(1)} km`);

    let bodyHtml = "";
    if (hudState.tab === "radar") {
      bodyHtml = nextPlace ? `
        <div class="hud-card">
          <div class="hud-card-kicker">DAY ${nextInfo.dayIdx + 1} · 下一站雷達</div>
          <div class="hud-next-title">${esc(app.displayPlaceTitle?.(nextPlace) || nextPlace.title)}</div>
          <div class="hud-next-meta">📏 距離 ${esc(distTxt)} · ${esc(app.displayCat?.(nextPlace.cat) || nextPlace.cat)}</div>
          <div class="hud-btn-row">
            <a class="btn btn-primary" href="${esc(nextPlace.url)}" target="_blank" rel="noopener noreferrer">🧭 開啟導航</a>
            <a class="btn" href="${esc(app.buildStreetViewUrl?.(nextPlace.lat, nextPlace.lng) || nextPlace.url)}" target="_blank" rel="noopener noreferrer">👀 看門口街景</a>
          </div>
          <button class="btn" type="button" style="width:100%;margin-top:6px;min-height:42px;font-weight:800;" onclick="window.JpgoLiveHud.markVisitedAndNext(${nextPlace.id})">✅ 標記已抵達（跳下一站）</button>
        </div>
      ` : `<div class="hud-card"><div class="hud-next-title">🎉 行程全部完成，或尚未生成行程</div><div class="hud-next-meta">點下方救火按鈕一樣可搜尋附近營業神店與日文卡！</div></div>`;
    } else if (hudState.tab === "queue") {
      const targetCat = nextPlace?.cat;
      const alts = findNearbySpots(center, p => (!nextPlace || p.id !== nextPlace.id) && (!targetCat || p.cat === targetCat), 1.5);
      bodyHtml = `<div class="hud-list">${alts.map(({ p, km, hrs }) => `
        <div class="hud-alt-row">
          <div>
            <div class="hud-alt-name">${esc(app.displayPlaceTitle?.(p) || p.title)} ${hrs.open ? `<span class="hours-open-dot">🟢 營業中</span>` : ""}</div>
            <div class="hud-alt-sub">${km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`} · ${esc(app.displayCat?.(p.cat) || p.cat)}</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <a class="mini-btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">🧭</a>
            ${nextPlace ? `<button class="mini-btn" type="button" onclick="window.JpgoLiveHud.swapCurrentStop(${nextInfo.dayIdx},${nextPlace.id},${p.id})">🔄 替換</button>` : ""}
          </div>
        </div>`).join("") || `<div class="hud-next-meta">附近 6km 暫無同類替代點</div>`}</div>`;
    } else if (hudState.tab === "rain") {
      const indoorSet = app.INDOOR_CATS || new Set(["咖啡・甜點・烘焙", "購物・古著・選物・商圈", "拉麵・麵類", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "溫泉・住宿飯店"]);
      const alts = findNearbySpots(center, p => indoorSet.has(p.cat), 1.5);
      bodyHtml = `<div class="hud-list">${alts.map(({ p, km, hrs }) => `
        <div class="hud-alt-row">
          <div>
            <div class="hud-alt-name">${esc(app.displayPlaceTitle?.(p) || p.title)} ${hrs.open ? `<span class="hours-open-dot">🟢 營業中</span>` : ""}</div>
            <div class="hud-alt-sub">${km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`} · 🏠 室內避雨</div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0;">
            <a class="mini-btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">🧭</a>
            ${app.state?.plan ? `<button class="mini-btn" type="button" onclick="window.JpgoLiveHud.insertIntoToday(${p.id})">➕</button>` : ""}
          </div>
        </div>`).join("") || `<div class="hud-next-meta">附近 6km 暫無室內點</div>`}</div>`;
    } else if (hudState.tab === "phrase") {
      const lang = app.getCurrentLang?.() || "zh";
      const ph = SURVIVAL_PHRASES[hudState.phraseIdx] || SURVIVAL_PHRASES[0];
      const phTrans = lang === "ja" ? "" : (ph.tr?.[lang] || ph.zh);
      bodyHtml = `
        <div class="hud-phrase-pills">
          ${SURVIVAL_PHRASES.map((x, idx) => `<button class="mini-btn ${idx === hudState.phraseIdx ? "on-starred" : ""}" type="button" onclick="window.JpgoLiveHud.pickPhrase(${idx})">${esc(x.labels?.[lang] || x.label)}</button>`).join("")}
        </div>
        <div class="phrase-giant-card">
          <div class="phrase-giant-ja">${esc(ph.ja)}</div>
          <div class="phrase-giant-romaji">${esc(ph.romaji)}</div>
          ${phTrans ? `<div class="phrase-giant-zh">${esc(phTrans)}</div>` : ""}
          <button class="btn btn-primary" type="button" style="width:100%;min-height:46px;font-size:15px;font-weight:900;margin-top:10px;" onclick="window.JpgoLiveHud.speak(${hudState.phraseIdx})">${esc(app.t?.("hudSpeakBtn") || "🔊 日語語音朗讀給店員聽")}</button>
          <button class="btn" type="button" style="width:100%;margin-top:6px;" onclick="window.JpgoAccessDiet?.openModal?.('card')">${esc(app.t?.("hudAllergyCardBtn") || "🥗 切換過敏／飲食／無障礙日文卡 →")}</button>
        </div>
      `;
    } else if (hudState.tab === "menu") {
      const lang = app.getCurrentLang?.() || "zh";
      const gloss = lookupLocalMenuGlossary(hudState.menuQuery);
      const resHtml = hudState.menuLoading
        ? `<div class="hud-card"><div class="hud-next-meta">⏳ ${esc(app.t?.("hudMenuLoading") || "AI 辨識翻譯中…")}</div></div>`
        : (hudState.menuResult?.items?.length
          ? `<div class="hud-menu-card">
              ${hudState.menuResult.summary ? `<div class="hud-next-meta" style="margin-bottom:6px;">${esc(hudState.menuResult.summary)}</div>` : ""}
              ${hudState.menuResult.items.map(it => `
                <div class="hud-menu-item">
                  <div style="min-width:0;flex:1;">
                    <div class="hud-alt-name">${esc(it.ja || it.translated)} ${it.price ? `<span class="hud-menu-price">${esc(it.price)}</span>` : ""}</div>
                    <div class="hud-alt-sub">${esc(it.translated)}${it.allergen && it.allergen !== "none" ? ` <span class="hud-menu-allergen">⚠️ ${esc(it.allergen)}</span>` : ""}</div>
                  </div>
                  ${it.ja ? `<button class="mini-btn" type="button" onclick="window.JpgoLiveHud.speakJa(${esc(JSON.stringify(it.ja))})">🔊</button>` : ""}
                </div>
              `).join("")}
            </div>`
          : "");
      bodyHtml = `
        <div class="hud-card" style="gap:8px;display:flex;flex-direction:column;">
          <div class="hud-card-kicker">${esc(app.t?.("hudMenuTitle") || "📷 拍日文菜單／食券機即時翻譯")}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <label class="btn btn-primary" style="cursor:pointer;margin:0;">
              ${esc(app.t?.("hudMenuPhotoBtn") || "📸 拍照 / 選菜單")}
              <input id="hudMenuFileInp" type="file" accept="image/*" capture="environment" style="display:none;" onchange="window.JpgoLiveHud.translateMenuFile(this.files && this.files[0])" />
            </label>
            <div style="display:flex;gap:4px;flex:1;min-width:170px;">
              <input id="hudMenuTextInp" type="text" value="${esc(hudState.menuQuery)}" placeholder="${esc(app.t?.("hudMenuInputPh") || "輸入日文菜名或貼菜單文字")}" style="flex:1;min-width:0;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface-solid);color:var(--text);font-size:12px;" />
              <button class="btn" type="button" onclick="window.JpgoLiveHud.translateMenuText()">AI</button>
            </div>
          </div>
          ${hudState.menuError ? `<div style="font-size:11.5px;color:#b45309;font-weight:700;">${esc(hudState.menuError)}</div>` : ""}
          ${resHtml}
          <div class="hud-card-kicker" style="margin-top:4px;">${esc(app.t?.("hudMenuGlossaryTitle") || "📖 離線食券機／菜單 40 詞速查")}</div>
          <div class="hud-menu-glossary">
            ${gloss.slice(0, 18).map(([ja, zh, en]) => `<button class="hud-menu-chip" type="button" onclick="window.JpgoLiveHud.speakJa(${esc(JSON.stringify(ja))})"><strong>${esc(ja)}</strong><span>${esc(lang === "en" ? en : sc(zh))}</span></button>`).join("") || `<div class="hud-next-meta">${sc("找不到對應詞彙")}</div>`}
          </div>
        </div>
      `;
    } else if (hudState.tab === "emergency") {
      bodyHtml = window.JpgoEmergency?.renderHudTab?.(center) || `<div class="hud-card"><div class="hud-next-meta">警察 110 / 救護 119</div></div>`;
    }

    modal.innerHTML = `
      <div class="jpgo-modal-head">
        <span>🚨 ${esc(app.t?.("liveHudTitle") || "我在日本現場 · 戰術 HUD")}</span>
        <div style="display:flex;gap:6px;align-items:center;">
          <button class="mini-btn ${window.JpgoGpsCheckin?.isWatching?.() ? "on-starred" : ""}" type="button" onclick="window.JpgoGpsCheckin?.toggleWatch?.()">${esc(app.t?.("gpsCheckinWatchBtn") || "📍 150m")}</button>
          <button class="mini-btn" type="button" onclick="window.JpgoLiveHud.locate()">📡 GPS</button>
          <button class="mini-btn" type="button" onclick="window.JPGO_APP.closeFeatureModal()">✕</button>
        </div>
      </div>
      <div class="jpgo-modal-body" style="gap:10px;">
        <div class="hud-gps-pill">${center.isSimulated ? sc("📍 預覽座標（可按右上 GPS 切換實地定位）") : `${sc("🟢 GPS 已定位")} (${center.lat.toFixed(4)}, ${center.lng.toFixed(4)})`}</div>
        ${!center.isSimulated && window.JpgoGpsCheckin?.renderHudBannerHtml ? window.JpgoGpsCheckin.renderHudBannerHtml(center) : ""}
        <div class="hud-tab-grid">
          <button class="btn ${hudState.tab === "radar" ? "btn-primary" : ""}" type="button" onclick="window.JpgoLiveHud.setTab('radar')">${sc("🎯 下一站")}</button>
          <button class="btn ${hudState.tab === "queue" ? "btn-primary" : ""}" type="button" onclick="window.JpgoLiveHud.setTab('queue')">${sc("😵 排隊平替")}</button>
          <button class="btn ${hudState.tab === "rain" ? "btn-primary" : ""}" type="button" onclick="window.JpgoLiveHud.setTab('rain')">${sc("☔ 下雨避雨")}</button>
          <button class="btn ${hudState.tab === "phrase" ? "btn-primary" : ""}" type="button" onclick="window.JpgoLiveHud.setTab('phrase')">${esc(app.t?.("hudTabPhrase") || "🗣️ 日文救命卡")}</button>
          <button class="btn ${hudState.tab === "menu" ? "btn-primary" : ""}" type="button" onclick="window.JpgoLiveHud.setTab('menu')">${esc(app.t?.("hudTabMenu") || "📷 菜單翻譯")}</button>
          <button class="btn ${hudState.tab === "emergency" ? "btn-primary" : ""}" type="button" onclick="window.JpgoLiveHud.setTab('emergency')">${sc("🆘 緊急求助")}</button>
          <button class="btn" type="button" onclick="window.JpgoTaxFx?.openModal?.()">${sc("💴 退稅匯率")}</button>
          <button class="btn" type="button" onclick="window.JpgoWallet?.openModal?.('vault')">${esc(app.t?.("hudTabWallet") || "🎫 票券/優惠")}</button>
          ${(app.state?.plan?.travelMode || app.state?.planTravelMode || "pass") !== "drive" ? `<button class="btn" type="button" onclick="window.JpgoLastTrain?.openModal?.()">${esc(app.t?.("hudTabLastTrain") || "🌙 末班車")}</button>` : ""}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function locate() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      getApp().showToast?.("此裝置不支援 GPS，持續使用預覽座標");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (lat >= 20 && lat <= 47 && lng >= 122 && lng <= 155) {
          hudState.gpsLat = lat;
          hudState.gpsLng = lng;
          hudState.isSimulated = false;
          const hit = window.JpgoGpsCheckin?.checkProximity?.(lat, lng, 150);
          if (hit) {
            const pName = getApp().displayPlaceTitle?.(hit.place) || hit.place.title;
            getApp().showToast?.(`📍 你就在「${pName}」旁邊（約 ${hit.meters} m）！`);
          }
        } else {
          // Outside Japan: keep preview fallback and explain gently
          hudState.isSimulated = true;
          getApp().showToast?.("偵測到目前不在日本，已自動維持日本行程預覽座標");
        }
        renderHudContent();
      },
      () => getApp().showToast?.("未取得定位權限，持續顯示行程預覽位置"),
      { enableHighAccuracy: false, timeout: 5000 }
    );
  }

  function open() {
    const app = getApp();
    const modal = app.openFeatureModal?.("live-hud", true);
    if (!modal) return;
    modal.id = "jpgoFeatureModalBody";
    renderHudContent();
  }

  function setTab(t) { hudState.tab = t; renderHudContent(); }
  function pickPhrase(i) { hudState.phraseIdx = i; renderHudContent(); }
  function speak(i) { const ph = SURVIVAL_PHRASES[i]; if (ph) speakJa(ph.ja); }

  function markVisitedAndNext(placeId) {
    const app = getApp();
    app.toggleVisit?.(placeId);
    renderHudContent();
  }

  function swapCurrentStop(dayIdx, oldId, newId) {
    const app = getApp();
    const arr = app.state?.plan?.days?.[dayIdx];
    if (!arr) return;
    const i = arr.indexOf(oldId);
    if (i >= 0) arr[i] = newId;
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.renderPlanMapAndRoutes?.(false);
    app.showToast?.("🔄 已即時替換為附近平替神店！");
    hudState.tab = "radar";
    renderHudContent();
  }

  function insertIntoToday(placeId) {
    const app = getApp();
    const next = findNextUnvisitedPlanStop();
    const dayIdx = next ? next.dayIdx : 0;
    const arr = app.state?.plan?.days?.[dayIdx];
    if (arr && !arr.includes(placeId)) {
      arr.push(placeId);
      app.recomputePlanContinuity?.(app.state.plan);
      app.savePlanDraft?.();
      app.renderPlanMapAndRoutes?.(false);
      app.showToast?.(`➕ 已插入 Day ${dayIdx + 1} 避雨清單`);
    }
  }

  window.JpgoLiveHud = {
    open,
    locate,
    setTab,
    pickPhrase,
    speak,
    speakJa,
    renderHudContent,
    markVisitedAndNext,
    swapCurrentStop,
    insertIntoToday,
    translateMenuText,
    translateMenuFile,
    lookupLocalMenuGlossary,
    MENU_QUICK_GLOSSARY,
    SURVIVAL_PHRASES,
  };

  // ============================================================
  // 🎌 #3 Anime Pilgrimage × Nearby Food/Sights Auto-Mix Planner
  // ============================================================
  function generateFromActiveAnime() {
    const app = getApp();
    const active = app.animeState?.active;
    if (!active || active.size === 0) {
      app.showToast?.(sc("請先開啟至少 1 組聖地主題！"));
      return false;
    }

    const workNames = [];
    const perWorkLists = [];
    for (const work of active.values()) {
      workNames.push(app.displayAnimeTitle?.(work.id, work.title) || work.title);
      const pts = app.animeState.onlyWithImage
        ? work.points.filter(pt => app.isHttpUrl?.(pt.image))
        : work.points;
      const list = pts.slice(0, 10).map(pt => ({
        title: `🎬 ${pt.cn || pt.name || work.title}`,
        ja: pt.name || "",
        cat: pt.cat || "神社・寺廟・城堡・文化",
        lat: pt.lat,
        lng: pt.lng,
        url: `https://www.google.com/maps/search/?api=1&query=${pt.lat},${pt.lng}`,
        im: pt.image || "",
        note: `${work.title}${pt.ep ? ` · ${pt.ep}` : ""}${pt.tip ? `｜📸 ${pt.tip}` : ""}`,
        pref: "聖地",
        region: "聖地",
        isAnimeStop: true,
      }));
      if (list.length > 0) perWorkLists.push(list);
    }

    // Balanced round-robin sampling so cross-category selections all contribute stops
    const rawPts = [];
    const maxTotal = 18;
    for (let round = 0; rawPts.length < maxTotal; round++) {
      let addedAny = false;
      for (const list of perWorkLists) {
        if (round < list.length && rawPts.length < maxTotal) {
          rawPts.push(list[round]);
          addedAny = true;
        }
      }
      if (!addedAny) break;
    }

    if (rawPts.length === 0) {
      app.showToast?.(sc("目前開啟的聖地主題沒有可用座標點！"));
      return false;
    }

    // Register pilgrimage stops into persistent custom store
    const animeStops = rawPts.map((spec, idx) => registerCustomPlace({ ...spec, id: ANIME_ID_BASE + idx }, true));
    const usedIds = new Set(animeStops.map(s => s.id));

    // Mix in nearby food / cafe / sights from main DB
    const foodCats = new Set(["拉麵・麵類", "咖啡・甜點・烘焙", "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "溫泉・住宿飯店"]);
    const mixed = [...animeStops];
    const targetFood = Math.min(8, Math.max(2, Math.ceil(animeStops.length * 0.6)));
    let addedFood = 0;

    for (const anchor of animeStops) {
      if (addedFood >= targetFood) break;
      const nearby = (app.PLACES || [])
        .filter(p => !usedIds.has(p.id) && foodCats.has(p.cat))
        .map(p => ({ p, d: app.haversineKm ? app.haversineKm(anchor.lat, anchor.lng, p.lat, p.lng) : 999 }))
        .filter(x => x.d <= 3.5)
        .sort((a, b) => a.d - b.d)[0];
      if (nearby) {
        usedIds.add(nearby.p.id);
        mixed.push(nearby.p);
        addedFood++;
      }
    }

    const daysCount = Math.max(1, Math.min(5, Math.ceil(mixed.length / 6)));
    const buckets = typeof app.clusterSpotsIntoDays === "function"
      ? app.clusterSpotsIntoDays(mixed, daysCount)
      : [mixed];
    const ordered = buckets
      .filter(b => b.length > 0)
      .map(b => (typeof app.optimizeDayOrder === "function" ? app.optimizeDayOrder(b) : b));

    app.state.plan = {
      title: sc(`🎬 ${workNames.slice(0, 2).join("×")} 聖地美食混排`),
      days: ordered.map(b => b.map(p => p.id)),
      travelMode: "pass",
      passIds: [],
      resolvedPassIds: [],
      drivePreset: "",
    };
    app.state.planActiveDay = -1;
    app.state.planCustomTimes = {};
    app.state.tripSubTab = "planner";
    app.recomputePlanContinuity?.(app.state.plan);
    app.savePlanDraft?.();
    app.switchTab?.("trip");
    app.renderTripList?.();
    app.renderPlanMapAndRoutes?.(true);
    app.showToast?.(sc(`🎬 已將 ${animeStops.length} 個聖地＋${addedFood} 間順路美食排成 ${ordered.length} 天！`));
    return true;
  }

  window.JpgoAnimeMix = { generateFromActiveAnime };

  // ============================================================
  // 🗾 #9 Interactive 47-Prefecture Japan Conquest SVG Map
  // ============================================================
  function getVisitedByPref() {
    const app = getApp();
    const out = {};
    if (!app.userState?.visited || !app.placeById) return out;
    app.userState.visited.forEach(id => {
      const p = app.placeById.get(id);
      if (p && p.pref && p.pref !== "自訂" && p.pref !== "聖地") {
        out[p.pref] = (out[p.pref] || 0) + 1;
      }
    });
    return out;
  }

  function tierColor(cnt) {
    if (cnt >= 15) return "#a855f7";
    if (cnt >= 6) return "#f59e0b";
    if (cnt >= 3) return "#0ea5e9";
    if (cnt >= 1) return "#22c55e";
    return "var(--chip-bg)";
  }

  function render(containerEl) {
    const app = getApp();
    const svgData = window.JP_PREF_SVG;
    if (!containerEl || !svgData || !Array.isArray(svgData.prefs)) return;
    const esc = app.escapeHtml || (s => String(s ?? ""));
    const visitedByPref = getVisitedByPref();
    const conquered = Object.values(visitedByPref).filter(n => n > 0).length;
    const ib = svgData.insetBox;

    const paths = svgData.prefs.map(p => {
      const cnt = visitedByPref[p.pref] || 0;
      const fill = tierColor(cnt);
      const lbl = `${app.displayPref?.(p.pref) || p.pref}: ${cnt}`;
      return `<path class="conquest-pref-path" data-pref="${esc(p.pref)}" d="${p.d}" fill="${fill}" onclick="window.JpgoConquestMap.onClickPref('${esc(p.pref)}')"><title>${esc(lbl)}</title></path>`;
    }).join("");

    containerEl.innerHTML = `
      <div class="conquest-head">
        <div>
          <span class="conquest-score">${conquered} / 47</span>
          <span class="conquest-score-sub">${esc(app.t?.("conquestUnit") || "都道府縣已制霸")}</span>
        </div>
        <button class="mini-btn" type="button" onclick="window.jpgoRunLazy?.('poster_qr.js', () => window.JpgoPoster?.openConquestPosterModal?.())">📸 ${esc(app.t?.("conquestShareBtn") || "下載圖鑑卡")}</button>
      </div>
      <div class="conquest-svg-wrap">
        <svg viewBox="${svgData.viewBox}" role="img" aria-label="Japan 47 Prefectures Conquest Map">
          <rect x="${ib.x}" y="${ib.y}" width="${ib.w}" height="${ib.h}" rx="8" fill="none" stroke="var(--border-strong)" stroke-dasharray="4 3" stroke-width="1.4" />
          ${paths}
        </svg>
      </div>
      <div class="conquest-legend">
        <span><i style="background:var(--chip-bg);"></i>0</span>
        <span><i style="background:#22c55e;"></i>1–2</span>
        <span><i style="background:#0ea5e9;"></i>3–5</span>
        <span><i style="background:#f59e0b;"></i>6–14</span>
        <span><i style="background:#a855f7;"></i>15+</span>
      </div>
      <div class="conquest-hint" id="conquestPrefInfo">${esc(app.t?.("conquestTapHint") || "點擊任一縣市即可直接前往探索該地景點美食")}</div>
    `;
  }

  function onClickPref(pref) {
    const app = getApp();
    const visitedByPref = getVisitedByPref();
    const cnt = visitedByPref[pref] || 0;
    app.showToast?.(`${app.displayPref?.(pref) || pref}：已去過 ${cnt} 處`);
    if (app.state) {
      app.state.region = "";
      app.state.pref = pref;
      const rSel = document.getElementById("regionSelect");
      if (rSel) rSel.value = "";
      app.populatePrefSelect?.();
      const pSel = document.getElementById("prefSelect");
      if (pSel) pSel.value = pref;
      app.switchTab?.("explore");
      app.applyFilters?.(true);
    }
  }

  window.JpgoConquestMap = {
    getVisitedByPref,
    render,
    onClickPref,
  };
})();
