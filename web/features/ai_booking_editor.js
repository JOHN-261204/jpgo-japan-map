// JPGO v62 Feature Module: AI Booking Confirmation Parser & Conversational Diff Plan Editor (Zero-Dependency, Offline Regex Fallback)
(() => {
  "use strict";

  const ISO_DATE_RE = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;
  const HHMM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const VALID_AIRPORTS_SET = new Set([
    "HND", "NRT", "KIX", "ITM", "UKB", "NGO", "KMQ", "TOY", "FSZ",
    "FUK", "KMJ", "KOJ", "OIT", "NGS", "OKA", "CTS", "HKD", "AKJ",
    "SDJ", "AOJ", "AXT", "HIJ", "TAK", "MYJ",
  ]);
  const VALID_PACES_SET = new Set([1, 2, 4, 6, 8, 10, 15, 20, 30]);
  const VALID_TICKET_CATS = new Set(["vjw", "rail", "park", "flight", "hotel", "other"]);
  const MONTH_MAP = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  };
  const AIRPORT_ALIASES = [
    ["HND", /\bHND\b|羽田|Haneda/i],
    ["NRT", /\bNRT\b|成田|Narita/i],
    ["KIX", /\bKIX\b|關西(?:國際)?機場|関西(?:国際)?空港|Kansai\s*(?:Int(?:'?l|ernational)?)?\s*Airport/i],
    ["ITM", /\bITM\b|伊丹|Itami/i],
    ["UKB", /\bUKB\b|神戶機場|神戸空港|Kobe\s*Airport/i],
    ["NGO", /\bNGO\b|中部國際|セントレア|Centrair|Chubu\s*Airport/i],
    ["KMQ", /\bKMQ\b|小松機場|小松空港|Komatsu/i],
    ["TOY", /\bTOY\b|富山機場|富山空港|Toyama\s*Airport/i],
    ["FSZ", /\bFSZ\b|靜岡機場|静岡空港|Shizuoka\s*Airport/i],
    ["FUK", /\bFUK\b|福岡機場|福岡空港|Fukuoka\s*Airport/i],
    ["KMJ", /\bKMJ\b|熊本機場|くまもと空港|Kumamoto\s*Airport/i],
    ["KOJ", /\bKOJ\b|鹿兒島機場|鹿児島空港|Kagoshima\s*Airport/i],
    ["OIT", /\bOIT\b|大分機場|大分空港|Oita\s*Airport/i],
    ["NGS", /\bNGS\b|長崎機場|長崎空港|Nagasaki\s*Airport/i],
    ["OKA", /\bOKA\b|那霸機場|那覇空港|Naha\s*Airport/i],
    ["CTS", /\bCTS\b|新千歲|新千歳|New\s*Chitose|Chitose/i],
    ["HKD", /\bHKD\b|函館機場|函館空港|Hakodate\s*Airport/i],
    ["AKJ", /\bAKJ\b|旭川機場|旭川空港|Asahikawa\s*Airport/i],
    ["SDJ", /\bSDJ\b|仙台機場|仙台空港|Sendai\s*Airport/i],
    ["AOJ", /\bAOJ\b|青森機場|青森空港|Aomori\s*Airport/i],
    ["AXT", /\bAXT\b|秋田機場|秋田空港|Akita\s*Airport/i],
    ["HIJ", /\bHIJ\b|廣島機場|広島空港|Hiroshima\s*Airport/i],
    ["TAK", /\bTAK\b|高松機場|高松空港|Takamatsu\s*Airport/i],
    ["MYJ", /\bMYJ\b|松山機場|松山空港|Matsuyama\s*Airport/i],
  ];

  const SAMPLE_BOOKING_TEXT = [
    "STARLUX Airlines Itinerary Confirmation",
    "Booking Ref (PNR): JP62OK",
    "Outbound: 2026-11-10 JX820 TPE 10:40 -> KIX 14:20",
    "Return: 2026-11-14 JX821 KIX 17:45 -> TPE 19:55",
    "",
    "Hotel: Cross Hotel Kyoto",
    "Check-in: 2026-11-10",
    "Check-out: 2026-11-12",
    "Address: Kawaramachi, Nakagyo-ku, Kyoto",
    "Confirmation: HTL-20261110",
    "",
    "Shinkansen SmartEX Ticket Ref: EX-88241 (Kyoto -> Osaka)",
  ].join("\n");

  const CHAT_EXAMPLES = [
    "Day 2 改成輕鬆 4 站",
    "Day 1 下午換室內",
    "把 Day 1 第 2 站移到 Day 2",
    "把 Day 1 第 1 站改 10:30",
  ];

  function getApp() {
    return window.JPGO_APP || {};
  }

  function sc(s) {
    return getApp().getCurrentLang?.() === "zh-CN"
      ? (window.JPGO_I18N_EXTRA?.toZhCn?.(s) || s)
      : s;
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

  function normIsoDate(raw) {
    const s = String(raw || "").trim();
    if (ISO_DATE_RE.test(s)) return s;
    let m = /^(\d{4})[\/.\-年]\s*(\d{1,2})[\/.\-月]\s*(\d{1,2})日?$/.exec(s);
    if (m) {
      const out = `${m[1]}-${String(Number(m[2])).padStart(2, "0")}-${String(Number(m[3])).padStart(2, "0")}`;
      return ISO_DATE_RE.test(out) ? out : "";
    }
    m = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/.exec(s);
    if (m) {
      const mo = MONTH_MAP[m[2].slice(0, 3).toLowerCase()];
      if (mo) {
        const out = `${m[3]}-${mo}-${String(Number(m[1])).padStart(2, "0")}`;
        return ISO_DATE_RE.test(out) ? out : "";
      }
    }
    return "";
  }

  function normHHMM(raw) {
    const m = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(String(raw || "").trim());
    if (!m) return "";
    const out = `${String(Number(m[1])).padStart(2, "0")}:${m[2]}`;
    return HHMM_RE.test(out) ? out : "";
  }

  function hhmmToMin(str) {
    const m = /^(\d{2}):(\d{2})$/.exec(normHHMM(str));
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function minToHHMM(min) {
    const clamped = Math.max(0, Math.min(1439, Math.round(min)));
    return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
  }

  function diffDaysInclusive(startIso, endIso) {
    if (!ISO_DATE_RE.test(startIso) || !ISO_DATE_RE.test(endIso)) return null;
    const s = Date.parse(`${startIso}T00:00:00Z`);
    const e = Date.parse(`${endIso}T00:00:00Z`);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return null;
    return Math.max(1, Math.min(15, Math.round((e - s) / 86400000) + 1));
  }

  function diffNights(checkinIso, checkoutIso) {
    if (!ISO_DATE_RE.test(checkinIso) || !ISO_DATE_RE.test(checkoutIso)) return 1;
    const s = Date.parse(`${checkinIso}T00:00:00Z`);
    const e = Date.parse(`${checkoutIso}T00:00:00Z`);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 1;
    return Math.max(1, Math.min(14, Math.round((e - s) / 86400000)));
  }

  function diffDayOffset(baseIso, targetIso) {
    if (!ISO_DATE_RE.test(baseIso) || !ISO_DATE_RE.test(targetIso)) return 0;
    const s = Date.parse(`${baseIso}T00:00:00Z`);
    const t = Date.parse(`${targetIso}T00:00:00Z`);
    if (!Number.isFinite(s) || !Number.isFinite(t)) return 0;
    return Math.max(0, Math.min(14, Math.round((t - s) / 86400000)));
  }

  function cleanStr(val, maxLen) {
    return String(val ?? "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
  }

  function getPlaceDisplayName(p) {
    const app = getApp();
    if (!p) return "";
    return typeof app.displayPlaceTitle === "function" ? app.displayPlaceTitle(p) : (p.title || "");
  }

  function isIndoorPlace(p) {
    const indoorSet = getApp().INDOOR_CATS || new Set([
      "咖啡・甜點・烘焙", "購物・古著・選物・商圈", "拉麵・麵類",
      "壽司・海鮮・和食・餐酒", "燒肉・肉料理・炸物", "溫泉・住宿飯店",
    ]);
    return Boolean(p && indoorSet.has(p.cat));
  }

  function matchPreferCategory(p, preferCat) {
    if (!p) return false;
    switch (preferCat) {
      case "food": return ["拉麵・麵類", "燒肉・肉料理・炸物", "壽司・海鮮・和食・餐酒"].includes(p.cat);
      case "cafe": return p.cat === "咖啡・甜點・烘焙";
      case "onsen": return p.cat === "溫泉・住宿飯店";
      case "shop": return p.cat === "購物・古著・選物・商圈";
      case "sight": return ["神社・寺廟・城堡・文化", "自然風景・公園・展望"].includes(p.cat);
      case "indoor": return isIndoorPlace(p);
      default: return true;
    }
  }

  function normalizeTitleKey(s) {
    return String(s || "").toLowerCase().replace(/[\s・·\-_「」『』()（）【】[\]]+/g, "");
  }

  function formatProviderBadge(provider, fallback) {
    if (provider === "gemini") return "✨ Gemini AI";
    if (provider === "workers-ai") return "⚡ Workers AI";
    if (fallback || provider === "local-regex") return tr("aiFallbackBadge", "📴 離線 Regex 解析");
    return "🤖 AI";
  }

  // ============================================================
  // 📩 1. Booking Confirmation Parser (window.JpgoBookingParser)
  // ============================================================
  let bookingDraftText = "";
  let lastBookingResult = null; // { ok, provider, fallback, booking }
  let bookingBusy = false;

  function sanitizeBookingClient(rawObj) {
    if (!rawObj || typeof rawObj !== "object") return null;
    const rf = rawObj.flights && typeof rawObj.flights === "object" ? rawObj.flights : {};
    const arrApRaw = String(rf.arriveAirport || "").toUpperCase().trim();
    const depApRaw = String(rf.departAirport || "").toUpperCase().trim();
    const arriveAirport = VALID_AIRPORTS_SET.has(arrApRaw) ? arrApRaw : "";
    const departAirport = VALID_AIRPORTS_SET.has(depApRaw) ? depApRaw : "";
    const arriveTime = normHHMM(rf.arriveTime);
    const departTime = normHHMM(rf.departTime);
    const startDate = normIsoDate(rf.startDate);
    const endDate = normIsoDate(rf.endDate);
    const flightNumbers = Array.isArray(rf.flightNumbers)
      ? [...new Set(rf.flightNumbers.map(x => String(x || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10)).filter(Boolean))].slice(0, 6)
      : [];
    const pnr = cleanStr(String(rf.pnr || "").toUpperCase().replace(/[^A-Z0-9\-]/g, ""), 16);

    const stays = Array.isArray(rawObj.stays)
      ? rawObj.stays.slice(0, 10).map(st => {
          const name = cleanStr(st?.name, 80);
          if (!name || name.length < 2) return null;
          const checkin = normIsoDate(st?.checkin);
          const checkout = normIsoDate(st?.checkout);
          const nRaw = Number(st?.nights);
          const nights = (Number.isInteger(nRaw) && nRaw >= 1 && nRaw <= 14)
            ? nRaw
            : (checkin && checkout ? diffNights(checkin, checkout) : 1);
          const idxRaw = Number(st?.nightIdx);
          const nightIdx = (Number.isInteger(idxRaw) && idxRaw >= 0 && idxRaw <= 13)
            ? idxRaw
            : (startDate && checkin ? diffDayOffset(startDate, checkin) : 0);
          return {
            nightIdx,
            nights,
            name,
            address: cleanStr(st?.address, 120),
            checkin,
            checkout,
            ref: cleanStr(st?.ref, 32),
          };
        }).filter(Boolean)
      : [];

    const tickets = [];
    const seenKeys = new Set();
    const pushTkt = t => {
      const title = cleanStr(t?.title, 80);
      if (!title) return;
      const catRaw = String(t?.category || "other").toLowerCase().trim();
      const category = VALID_TICKET_CATS.has(catRaw) ? catRaw : "other";
      const codeText = cleanStr(t?.codeText, 120);
      const note = cleanStr(t?.note, 180);
      const dRaw = Number(t?.dayIdx);
      const dayIdx = Number.isInteger(dRaw) && dRaw >= -1 && dRaw <= 14 ? dRaw : -1;
      const dedup = `${title.toLowerCase()}::${codeText.toUpperCase()}`;
      if (seenKeys.has(dedup)) return;
      seenKeys.add(dedup);
      tickets.push({ title, category, codeText, note, dayIdx });
    };

    if (Array.isArray(rawObj.tickets)) {
      for (const t of rawObj.tickets.slice(0, 12)) pushTkt(t);
    }
    if (pnr && !tickets.some(t => t.category === "flight" && t.codeText.toUpperCase().includes(pnr))) {
      pushTkt({
        title: `Flight ${flightNumbers.join(" / ") || arriveAirport || "Booking"}`.trim(),
        category: "flight",
        codeText: pnr,
        note: [startDate && arriveAirport ? `${startDate} → ${arriveAirport} ${arriveTime}`.trim() : "", endDate && departAirport ? `${endDate} ${departAirport} ${departTime}`.trim() : ""].filter(Boolean).join(" | "),
        dayIdx: 0,
      });
    }
    for (const st of stays) {
      if (st.ref && !tickets.some(t => t.category === "hotel" && t.codeText.toUpperCase() === st.ref.toUpperCase())) {
        pushTkt({
          title: st.name,
          category: "hotel",
          codeText: st.ref,
          note: [st.checkin && st.checkout ? `${st.checkin} → ${st.checkout}` : "", st.address].filter(Boolean).join(" | "),
          dayIdx: st.nightIdx,
        });
      }
    }

    let computedStart = startDate;
    let computedEnd = endDate;
    if (!computedStart && stays.length && stays[0].checkin) computedStart = stays[0].checkin;
    if (!computedEnd && stays.length && stays[stays.length - 1].checkout) computedEnd = stays[stays.length - 1].checkout;
    const days = (computedStart && computedEnd) ? diffDaysInclusive(computedStart, computedEnd) : null;

    if (!arriveAirport && !departAirport && !arriveTime && !departTime && !computedStart && !computedEnd && !flightNumbers.length && !pnr && !stays.length && !tickets.length) {
      return null;
    }

    return {
      flights: { arriveAirport, arriveTime, departAirport, departTime, startDate: computedStart, endDate: computedEnd, days, flightNumbers, pnr },
      stays,
      tickets: tickets.slice(0, 12),
    };
  }

  function parseBookingLocal(rawText) {
    const txt = String(rawText || "").replace(/\r\n/g, "\n");
    const allDates = [];
    const dateRe = /(\d{4}[\/.\-年]\s*\d{1,2}[\/.\-月]\s*\d{1,2}日?|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+\d{4}\b)/gi;
    let dm;
    while ((dm = dateRe.exec(txt)) !== null) {
      const iso = normIsoDate(dm[1]);
      if (iso && !allDates.includes(iso)) allDates.push(iso);
    }
    allDates.sort();

    const flightNumbers = [];
    const flRe = /\b(JX|BR|CI|IT|MM|NH|JL|GK|TR|SQ|CX|KE|OZ|BC|HD|LJ|7C|TW|ZE|UO|SL|FD|AK|VZ|NU)\s?(\d{2,4})\b/gi;
    let fm;
    while ((fm = flRe.exec(txt)) !== null) {
      const num = `${fm[1].toUpperCase()}${fm[2]}`;
      if (!flightNumbers.includes(num)) flightNumbers.push(num);
    }

    let pnr = "";
    const pnrRe = /(?:PNR|Booking\s*(?:Ref(?:erence)?|Code)|Reservation\s*Code|Record\s*Locator|訂位代號|订位代号|予約番号|예약번호)(?:\s*\([^)]{1,16}\))?\s*[:：#]?\s*([A-Z0-9]{5,10})\b/i;
    const pnrHit = pnrRe.exec(txt);
    if (pnrHit && !/^(?:JAPAN|FLIGHT|HOTEL|CHECK|SMART)$/i.test(pnrHit[1])) pnr = pnrHit[1].toUpperCase();

    let arriveAirport = "";
    let departAirport = "";
    let arriveTime = "";
    let departTime = "";

    const legRe = /\b([A-Z]{3})\b\s*(?:[^\n\r]{0,18}?)\b([01]?\d|2[0-3]):([0-5]\d)\b\s*(?:->|→|–|-|~|to|至)\s*\b([A-Z]{3})\b\s*(?:[^\n\r]{0,18}?)\b([01]?\d|2[0-3]):([0-5]\d)\b/gi;
    let lm;
    while ((lm = legRe.exec(txt)) !== null) {
      const fromCode = lm[1].toUpperCase();
      const fromTime = normHHMM(`${lm[2]}:${lm[3]}`);
      const toCode = lm[4].toUpperCase();
      const toTime = normHHMM(`${lm[5]}:${lm[6]}`);
      if (VALID_AIRPORTS_SET.has(toCode) && !VALID_AIRPORTS_SET.has(fromCode) && !arriveAirport) {
        arriveAirport = toCode;
        arriveTime = toTime;
      } else if (VALID_AIRPORTS_SET.has(fromCode) && !VALID_AIRPORTS_SET.has(toCode) && !departAirport) {
        departAirport = fromCode;
        departTime = fromTime;
      } else if (VALID_AIRPORTS_SET.has(fromCode) && VALID_AIRPORTS_SET.has(toCode)) {
        if (!arriveAirport) { arriveAirport = toCode; arriveTime = toTime; }
        else if (!departAirport) { departAirport = fromCode; departTime = fromTime; }
      }
    }

    if (!arriveAirport || !departAirport) {
      const foundAps = [];
      for (const [code, re] of AIRPORT_ALIASES) {
        if (re.test(txt)) foundAps.push(code);
      }
      if (!arriveAirport && foundAps.length) arriveAirport = foundAps[0];
      if (!departAirport && foundAps.length >= 2) departAirport = foundAps[foundAps.length - 1];
      else if (!departAirport && foundAps.length === 1) departAirport = foundAps[0];
    }

    if (!arriveTime) {
      const am = /(?:抵達|到達|落地|Arrival|Arr(?:ive)?|到着)\s*[:：]?\s*(?:\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}\s+)?([01]?\d|2[0-3]):([0-5]\d)/i.exec(txt);
      if (am) arriveTime = normHHMM(`${am[1]}:${am[2]}`);
    }
    if (!departTime) {
      const dpm = /(?:起飛|出發|Departure|Dep(?:art)?|出発)\s*[:：]?\s*(?:\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}\s+)?([01]?\d|2[0-3]):([0-5]\d)/i.exec(txt);
      if (dpm) departTime = normHHMM(`${dpm[1]}:${dpm[2]}`);
    }

    const startDate = allDates[0] || "";
    const endDate = allDates.length >= 2 ? allDates[allDates.length - 1] : "";

    const stays = [];
    const lines = txt.split("\n").map(l => l.trim()).filter(Boolean);
    let pendingHotel = null;
    for (const line of lines) {
      const hNameMatch = /^(?:Hotel|Property|Accommodation|Stay|飯店|酒店|住宿|宿泊先|ホテル|숙소)\s*[:：]\s*(.+)$/i.exec(line);
      if (hNameMatch) {
        if (pendingHotel && pendingHotel.name) stays.push(pendingHotel);
        pendingHotel = { name: hNameMatch[1].trim().slice(0, 80), address: "", checkin: "", checkout: "", ref: "" };
        continue;
      }
      if (!pendingHotel && /\b(?:Hotel|Inn|Ryokan|Hostel|Resort|Suites?|Apa\s+Hotel|Dormy\s+Inn|Tokyu\s+Stay|Cross\s+Hotel|Toyoko\s+Inn|Daiwa\s+Roynet|Richmond)\b|飯店|旅館|酒店|ホテル/i.test(line) && line.length <= 80 && !/(?:Check-?in|Check-?out|入住|退房|Address|地址|Confirmation|確認|予約)/i.test(line)) {
        pendingHotel = { name: line.replace(/^[\-•*🏨\s]+/, "").slice(0, 80), address: "", checkin: "", checkout: "", ref: "" };
        continue;
      }
      if (pendingHotel) {
        const ci = /(?:Check-?in|入住|チェックイン)\s*[:：]?\s*(\d{4}[\/.\-年]\s*\d{1,2}[\/.\-月]\s*\d{1,2}日?|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i.exec(line);
        if (ci && !pendingHotel.checkin) pendingHotel.checkin = normIsoDate(ci[1]);
        const co = /(?:Check-?out|退房|チェックアウト)\s*[:：]?\s*(\d{4}[\/.\-年]\s*\d{1,2}[\/.\-月]\s*\d{1,2}日?|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i.exec(line);
        if (co && !pendingHotel.checkout) pendingHotel.checkout = normIsoDate(co[1]);
        const addr = /(?:Address|地址|住所|所在地)\s*[:：]\s*(.+)$/i.exec(line);
        if (addr && !pendingHotel.address) pendingHotel.address = addr[1].trim().slice(0, 120);
        const ref = /(?:Confirmation|Confirm(?:ation)?\s*(?:No|Number|#)?|訂房(?:代號|編號)|確認編號|予約番号|Ref)\s*[:：#]?\s*([A-Z0-9][A-Z0-9\-]{3,24})/i.exec(line);
        if (ref && !pendingHotel.ref) pendingHotel.ref = ref[1].toUpperCase();
      }
    }
    if (pendingHotel && pendingHotel.name) stays.push(pendingHotel);

    const tickets = [];
    for (const line of lines) {
      if (/(?:Smart\s*EX|Shinkansen|新幹線|JR\s*Pass|Haruka|Skyliner|N'?EX)/i.test(line)) {
        const cm = /(?:Ref|Code|No|編號|代號|番号|#)\s*[:：#]?\s*([A-Z0-9][A-Z0-9\-]{3,24})/i.exec(line);
        if (cm) {
          tickets.push({ title: line.split(/[:：]/)[0].trim().slice(0, 60) || "Rail Ticket", category: "rail", codeText: cm[1].toUpperCase(), note: line.slice(0, 140), dayIdx: 0 });
        }
      } else if (/(?:USJ|Universal\s*Studios|Disney|ディズニー|teamLab|チームラボ|SHIBUYA\s*SKY|Skytree|晴空塔)/i.test(line)) {
        const cm = /(?:Ref|Code|No|編號|代號|番号|Ticket|#)\s*[:：#]?\s*([A-Z0-9][A-Z0-9\-]{3,24})/i.exec(line);
        if (cm) {
          tickets.push({ title: line.split(/[:：]/)[0].trim().slice(0, 60) || "Park Ticket", category: "park", codeText: cm[1].toUpperCase(), note: line.slice(0, 140), dayIdx: 0 });
        }
      } else if (/(?:Visit\s*Japan\s*Web|\bVJW\b)/i.test(line)) {
        const cm = /(?:Ref|Code|No|ID|#)\s*[:：#]?\s*([A-Z0-9][A-Z0-9\-]{3,24})/i.exec(line);
        tickets.push({ title: "Visit Japan Web QR", category: "vjw", codeText: cm ? cm[1].toUpperCase() : "", note: line.slice(0, 140), dayIdx: -1 });
      }
    }

    return sanitizeBookingClient({
      flights: { arriveAirport, arriveTime, departAirport, departTime, startDate, endDate, flightNumbers, pnr },
      stays,
      tickets,
    });
  }

  async function parseBooking(rawText, opts = {}) {
    const app = getApp();
    const txt = String(rawText ?? bookingDraftText ?? "").trim();
    bookingDraftText = txt;
    if (txt.length < 6) {
      app.showToast?.(tr("bookingEmptyWarn", "⚠️ 請先貼上機票／訂房／票券確認信文字"));
      return null;
    }

    bookingBusy = true;
    renderBookingModalIfOpen();

    let result = null;
    try {
      if (!opts.localOnly && typeof app.postAiJson === "function") {
        const res = await app.postAiJson("/api/parse-booking", { lang: getLang(), text: txt }, 12000);
        if (res && res.ok && res.booking) {
          const clean = sanitizeBookingClient(res.booking);
          if (clean) {
            result = { ok: true, provider: res.provider || "workers-ai", fallback: Boolean(res.fallback), booking: clean };
          }
        }
      }
      if (!result) {
        const local = parseBookingLocal(txt);
        if (local) {
          result = { ok: true, provider: "local-regex", fallback: true, booking: local };
        } else {
          result = { ok: false, provider: "local-regex", fallback: true, booking: null };
        }
      }
      lastBookingResult = result;
    } finally {
      bookingBusy = false;
      renderBookingModalIfOpen();
    }
    if (!result.ok) {
      app.showToast?.(tr("bookingParseFailed", "⚠️ 無法從這段文字抓出航班、飯店或票券資訊"));
    }
    return result;
  }

  function loadSample() {
    bookingDraftText = SAMPLE_BOOKING_TEXT;
    const ta = typeof document !== "undefined" ? document.getElementById("jpgoBookingInput") : null;
    if (ta) ta.value = SAMPLE_BOOKING_TEXT;
    renderBookingModalIfOpen();
    return SAMPLE_BOOKING_TEXT;
  }

  async function applyToPlanner(bookingOverride) {
    const app = getApp();
    const state = app.state;
    const booking = bookingOverride || lastBookingResult?.booking;
    if (!booking || !state) return { appliedFields: 0, staysApplied: 0, staysUnresolved: [] };

    const fl = booking.flights || {};
    let appliedFields = 0;

    if (fl.startDate && ISO_DATE_RE.test(fl.startDate)) {
      state.planStartDate = fl.startDate;
      const el = typeof document !== "undefined" ? document.getElementById("planStartDateInput") : null;
      if (el) el.value = fl.startDate;
      appliedFields++;
    }
    if (Number.isInteger(fl.days) && fl.days >= 1 && fl.days <= 15) {
      state.planDays = fl.days;
      const el = typeof document !== "undefined" ? document.getElementById("planDaysSelect") : null;
      if (el) el.value = String(fl.days);
      app.populatePlanStayTargetSelect?.();
      appliedFields++;
    }
    if (fl.arriveAirport && VALID_AIRPORTS_SET.has(fl.arriveAirport)) {
      state.planArriveAirportCode = fl.arriveAirport;
      appliedFields++;
    }
    if (fl.departAirport && VALID_AIRPORTS_SET.has(fl.departAirport)) {
      state.planDepartAirportCode = fl.departAirport === fl.arriveAirport ? "same" : fl.departAirport;
      appliedFields++;
    }
    if (fl.arriveTime && HHMM_RE.test(fl.arriveTime)) {
      state.planArriveTime = fl.arriveTime;
      const el = typeof document !== "undefined" ? document.getElementById("planArriveTimeInput") : null;
      if (el) el.value = fl.arriveTime;
      appliedFields++;
    }
    if (fl.departTime && HHMM_RE.test(fl.departTime)) {
      state.planDepartTime = fl.departTime;
      const el = typeof document !== "undefined" ? document.getElementById("planDepartTimeInput") : null;
      if (el) el.value = fl.departTime;
      appliedFields++;
    }

    app.populatePlanAirportSelect?.();
    app.renderFlightActiveNotice?.();

    let staysApplied = 0;
    const staysUnresolved = [];
    const maxNightIdx = Math.max(0, (Number(state.planDays) || 3) - 2);
    if (Array.isArray(booking.stays) && booking.stays.length > 0 && typeof app.findStayMatches === "function") {
      if (!state.planNightStays || typeof state.planNightStays !== "object") state.planNightStays = {};
      for (const st of booking.stays) {
        let hit = null;
        try {
          const matches = await app.findStayMatches(st.name);
          if (Array.isArray(matches) && matches.length > 0 && Number.isFinite(matches[0].lat) && Number.isFinite(matches[0].lng)) {
            hit = matches[0];
          }
        } catch {}
        if (hit) {
          const startNight = Math.max(0, Math.min(maxNightIdx, Number(st.nightIdx) || 0));
          const span = Math.max(1, Number(st.nights) || 1);
          for (let k = 0; k < span; k++) {
            const nIdx = startNight + k;
            if (nIdx > maxNightIdx) break;
            state.planNightStays[nIdx] = { name: hit.name || st.name, lat: hit.lat, lng: hit.lng, source: hit.source || "booking", isAuto: false };
          }
          if (!state.planStay) state.planStay = state.planNightStays[startNight];
          staysApplied++;
        } else {
          staysUnresolved.push(st.name);
        }
      }
      app.renderStayUI?.();
    }

    app.savePlanDraft?.();
    if (state.plan) {
      try { app.recomputePlanContinuity?.(state.plan); } catch {}
      app.renderPlanUI?.();
      app.renderPlanMapAndRoutes?.(false);
    }

    app.showToast?.(tr("bookingAppliedToast", `✅ 已套用 ${appliedFields} 項航班／日期條件${staysApplied ? `＋${staysApplied} 間住宿` : ""}！`, { n: appliedFields, s: staysApplied }));
    return { appliedFields, staysApplied, staysUnresolved };
  }

  async function saveTicketsToWallet(bookingOverride) {
    const app = getApp();
    const wallet = window.JpgoWallet;
    const booking = bookingOverride || lastBookingResult?.booking;
    if (!booking || !Array.isArray(booking.tickets) || !booking.tickets.length || !wallet?.saveTicket) {
      return { savedCount: 0, skippedCount: 0 };
    }
    const existing = typeof wallet.listTickets === "function" ? wallet.listTickets() : [];
    const existingKeys = new Set(existing.map(t => `${String(t.title || "").toLowerCase()}::${String(t.codeText || "").toUpperCase()}`));
    let savedCount = 0;
    let skippedCount = 0;
    for (const t of booking.tickets) {
      const key = `${String(t.title || "").toLowerCase()}::${String(t.codeText || "").toUpperCase()}`;
      if (existingKeys.has(key)) { skippedCount++; continue; }
      await wallet.saveTicket({
        title: t.title,
        category: t.category,
        dayIdx: Number.isInteger(t.dayIdx) ? t.dayIdx : -1,
        codeText: t.codeText,
        note: t.note,
      });
      existingKeys.add(key);
      savedCount++;
    }
    app.showToast?.(tr("bookingWalletSavedToast", `🎫 已存入 ${savedCount} 張憑證到本機離線保險箱！`, { n: savedCount }));
    return { savedCount, skippedCount };
  }

  async function applyAndSaveAll() {
    const booking = lastBookingResult?.booking;
    if (!booking) return;
    await applyToPlanner(booking);
    await saveTicketsToWallet(booking);
    renderBookingModalIfOpen();
  }

  function renderBookingResultHtml(res) {
    if (!res) return "";
    if (!res.ok || !res.booking) {
      return `<div class="booking-preview-card" style="border-color:rgba(244,63,94,0.45);">${esc(tr("bookingParseFailed", "⚠️ 無法從這段文字抓出航班、飯店或票券資訊"))}</div>`;
    }
    const b = res.booking;
    const fl = b.flights || {};
    const flightLines = [];
    if (fl.startDate || fl.endDate) flightLines.push(`📅 ${fl.startDate || "?"} → ${fl.endDate || "?"}${fl.days ? ` (${fl.days}d)` : ""}`);
    if (fl.arriveAirport || fl.arriveTime) flightLines.push(`🛬 ${fl.arriveAirport || "—"} ${fl.arriveTime || ""}`.trim());
    if (fl.departAirport || fl.departTime) flightLines.push(`🛫 ${fl.departAirport || "—"} ${fl.departTime || ""}`.trim());
    if (fl.flightNumbers?.length) flightLines.push(`✈️ ${fl.flightNumbers.join(" / ")}`);
    if (fl.pnr) flightLines.push(`PNR: ${fl.pnr}`);

    const stayHtml = (b.stays || []).map(st => `
      <div class="booking-section">
        <strong>🏨 ${esc(st.name)}</strong>
        <div style="font-size:11.5px;color:var(--muted);">
          ${st.checkin || st.checkout ? `📅 ${esc(st.checkin || "?")} → ${esc(st.checkout || "?")} (${st.nights}N)` : ""}
          ${st.ref ? ` · #${esc(st.ref)}` : ""}
          ${st.address ? `<br />📍 ${esc(st.address)}` : ""}
        </div>
      </div>
    `).join("");

    const ticketHtml = (b.tickets || []).map(t => `
      <div class="booking-section">
        <strong>🎫 ${esc(t.title)}</strong>
        <div style="font-size:11.5px;color:var(--muted);">
          [${esc(t.category)}]${t.codeText ? ` <code>${esc(t.codeText)}</code>` : ""}${t.dayIdx >= 0 ? ` · Day ${t.dayIdx + 1}` : ""}
          ${t.note ? `<br />${esc(t.note)}` : ""}
        </div>
      </div>
    `).join("");

    return `
      <div class="booking-preview-card">
        <div class="booking-badge-row">
          <span class="chat-edit-provider-pill">${esc(formatProviderBadge(res.provider, res.fallback))}</span>
          <span style="font-size:11px;color:var(--muted);">${esc(tr("bookingPreviewHeading", "解析結果預覽"))}</span>
        </div>
        ${flightLines.length ? `<div class="booking-section"><strong>✈️ ${esc(tr("bookingFlightSection", "航班與日期"))}</strong><div style="font-size:12px;line-height:1.5;">${flightLines.map(esc).join("<br />")}</div></div>` : ""}
        ${stayHtml}
        ${ticketHtml}
        <div class="booking-parse-actions">
          <button class="btn btn-primary" type="button" onclick="window.JpgoBookingParser.applyAndSaveAll()">${esc(tr("bookingApplyAllBtn", "🚀 套用排程＋存保險箱"))}</button>
          <button class="btn" type="button" onclick="window.JpgoBookingParser.applyToPlanner()">${esc(tr("bookingApplyPlannerBtn", "📅 套用至排程"))}</button>
          <button class="btn" type="button" onclick="window.JpgoBookingParser.saveTicketsToWallet()">${esc(tr("bookingSaveWalletBtn", "🎫 存票券保險箱"))}</button>
        </div>
      </div>
    `;
  }

  function renderBookingModalIfOpen() {
    if (typeof document === "undefined") return;
    const back = document.getElementById("jpgoFeatureModal");
    if (!back || !back.classList.contains("open") || back.dataset.kind !== "booking") return;
    renderBookingModal();
  }

  function renderBookingModal() {
    const box = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!box) return;
    box.innerHTML = `
      <div class="jpgo-modal-head">
        <h3>${esc(tr("bookingModalTitle", "📩 貼機票／訂房確認信自動解析"))}</h3>
        <button class="jpgo-modal-close" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-note">${esc(tr("bookingModalDesc", "貼上航空公司、Agoda、Booking、新幹線或門票確認信文字，AI 自動抓取機場、起降時間、飯店與訂位代號（支援離線 Regex 備援）。"))}</div>
      <textarea id="jpgoBookingInput" class="booking-textarea" rows="7" placeholder="${esc(tr("bookingInputPlaceholder", "貼上確認信文字（例：JX820 TPE 10:40 -> KIX 14:20、Hotel、Check-in、PNR...）"))}">${esc(bookingDraftText)}</textarea>
      <div class="booking-parse-actions">
        <button class="btn btn-primary" type="button" ${bookingBusy ? "disabled" : ""} onclick="window.JpgoBookingParser.parseBooking(document.getElementById('jpgoBookingInput')?.value || '')">${esc(bookingBusy ? tr("bookingParsingBtn", "⏳ 解析中…") : tr("bookingParseBtn", "✨ AI 自動解析"))}</button>
        <button class="btn" type="button" ${bookingBusy ? "disabled" : ""} onclick="window.JpgoBookingParser.parseBooking(document.getElementById('jpgoBookingInput')?.value || '', { localOnly: true })">${esc(tr("bookingParseOfflineBtn", "📴 離線解析"))}</button>
        <button class="btn" type="button" onclick="window.JpgoBookingParser.loadSample()">${esc(tr("bookingSampleBtn", "🧪 載入範例"))}</button>
      </div>
      ${renderBookingResultHtml(lastBookingResult)}
    `;
    const ta = document.getElementById("jpgoBookingInput");
    if (ta) {
      ta.oninput = e => { bookingDraftText = String(e.target.value || ""); };
    }
  }

  function openBookingModal(prefillText) {
    if (typeof prefillText === "string") bookingDraftText = prefillText;
    const box = getApp().openFeatureModal?.("booking", false);
    if (!box) return;
    renderBookingModal();
  }

  // ============================================================
  // ✨ 2. Conversational 1-Line Diff Plan Editor (window.JpgoPlanChatEdit)
  // ============================================================
  let pendingPreview = null; // { ok, provider, fallback, summary, instruction, ops, diffItems, nextDays, nextCustomTimes, nextDayPaces }
  let undoStack = [];
  let chatEditBusy = false;
  let chatEditDraft = "";

  function buildPlanSummary(plan) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days)) return { daysCount: 0, travelMode: "pass", days: [] };
    const days = plan.days.map((dayIds, dayIdx) => {
      let stopEvents = [];
      try {
        const sched = typeof app.scheduleDayEvents === "function" ? app.scheduleDayEvents(plan, dayIdx) : null;
        stopEvents = sched?.stopEvents || [];
      } catch {}
      const stops = (dayIds || []).map((id, idx) => {
        const p = app.placeById?.get(id);
        if (!p) return null;
        const ev = stopEvents[idx];
        return {
          idx,
          id: p.id,
          title: getPlaceDisplayName(p),
          cat: p.cat || "",
          indoor: isIndoorPlace(p),
          start: ev && Number.isFinite(ev.startMin) ? minToHHMM(ev.startMin) : "",
          end: ev && Number.isFinite(ev.endMin) ? minToHHMM(ev.endMin) : "",
        };
      }).filter(Boolean);
      const pace = Number(app.state?.planDayPaces?.[dayIdx]) || Number(app.state?.planPace) || stops.length;
      return { dayIdx, pace, stops };
    });
    return {
      daysCount: days.length,
      travelMode: plan.travelMode || app.state?.planTravelMode || "pass",
      days,
    };
  }

  function findStopRefLocal(days, queryTitle, preferredDayIdx = null) {
    const qn = normalizeTitleKey(queryTitle);
    if (!qn || qn.length < 2) return null;
    const searchDays = preferredDayIdx != null && days[preferredDayIdx] ? [days[preferredDayIdx]] : days;
    for (const d of searchDays) {
      for (const s of d.stops) {
        const tn = normalizeTitleKey(s.title);
        if (tn && (tn === qn || tn.includes(qn) || qn.includes(tn))) {
          return { dayIdx: d.dayIdx, stopIdx: s.idx, placeId: s.id, title: s.title };
        }
      }
    }
    return null;
  }

  function parseEditLocal(instruction, planSummary) {
    const days = planSummary?.days || [];
    if (!days.length) return [];
    const clauses = String(instruction || "")
      .split(/[;；。\n]+|(?:，|,|、)\s*(?=(?:把|將|再|並|然後|還有|Day\s*\d|D\d|第\s*\d|Move|Remove|Swap|Set|Make))/i)
      .map(c => c.trim())
      .filter(Boolean);

    const ops = [];
    const nearestPace = n => {
      const tiers = [1, 2, 4, 6, 8, 10, 15, 20, 30];
      let best = 6;
      let bestDiff = Infinity;
      for (const t of tiers) {
        const d = Math.abs(t - n);
        if (d < bestDiff) { bestDiff = d; best = t; }
      }
      return best;
    };
    const parseDayIdx = s => {
      const m = /(?:Day\s*|D|第\s*)(\d{1,2})\s*(?:天|日)?/i.exec(s);
      if (!m) return null;
      const idx = Number(m[1]) - 1;
      return (idx >= 0 && idx < days.length) ? idx : null;
    };
    const detectPreferCat = s => {
      if (/(?:拉麵|拉面|餐廳|餐厅|美食|壽司|寿司|燒肉|烧肉|吃|food|ramen|sushi|dinner|lunch)/i.test(s)) return "food";
      if (/(?:咖啡|甜點|甜点|烘焙|cafe|coffee|dessert)/i.test(s)) return "cafe";
      if (/(?:溫泉|温泉|泡湯|泡汤|onsen)/i.test(s)) return "onsen";
      if (/(?:購物|购物|逛街|商圈|選物|shop|mall)/i.test(s)) return "shop";
      if (/(?:神社|寺廟|寺庙|景點|景点|展望|sight|temple|shrine)/i.test(s)) return "sight";
      if (/(?:室內|室内|雨備|雨备|indoor)/i.test(s)) return "indoor";
      return "any";
    };

    for (const clause of clauses) {
      if (/(?:室內|室内|雨備|雨备|indoor|rainy|屋内)/i.test(clause) && /(?:換|改|變|轉|转|swap|change|switch|replace)/i.test(clause)) {
        const dayIdx = parseDayIdx(clause) ?? 0;
        let period = "all";
        if (/(?:早上|上午|morning|午前)/i.test(clause)) period = "morning";
        else if (/(?:下午|afternoon|午後)/i.test(clause)) period = "afternoon";
        else if (/(?:晚上|傍晚|evening|night|夜)/i.test(clause)) period = "evening";
        ops.push({ type: "swapIndoor", dayIdx, period });
        continue;
      }

      const moveToMatch = /(?:移到|移動到|搬到|改到|挪到|move\s+.*?\s+to)\s*(?:Day\s*|D|第\s*)(\d{1,2})\s*(?:天|日)?/i.exec(clause);
      if (moveToMatch) {
        const toDayIdx = Number(moveToMatch[1]) - 1;
        if (toDayIdx >= 0 && toDayIdx < days.length) {
          const beforeTarget = clause.slice(0, moveToMatch.index);
          const dayStopM = /(?:Day\s*|D|第\s*)(\d{1,2})\s*(?:天|日)?\s*(?:的)?\s*第\s*(\d{1,2})\s*(?:站|個|个|stop|番)/i.exec(beforeTarget);
          let ref = null;
          if (dayStopM) {
            const dIdx = Number(dayStopM[1]) - 1;
            const sIdx = Number(dayStopM[2]) - 1;
            const st = days[dIdx]?.stops?.[sIdx];
            if (st) ref = { dayIdx: dIdx, stopIdx: st.idx, placeId: st.id };
          } else {
            const titleCand = beforeTarget.replace(/^(?:把|將|将|move)\s*/i, "").replace(/(?:從.*?)?$/, "").trim();
            ref = findStopRefLocal(days, titleCand);
          }
          if (ref && ref.dayIdx !== toDayIdx) {
            ops.push({ type: "move", fromDayIdx: ref.dayIdx, stopIdx: ref.stopIdx, placeId: ref.placeId, toDayIdx });
            continue;
          }
        }
      }

      const timeMatches = [...clause.matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)];
      if (timeMatches.length >= 1) {
        const startTime = normHHMM(timeMatches[0][0]);
        const endTime = timeMatches[1] ? normHHMM(timeMatches[1][0]) : "";
        const dayStopM = /(?:Day\s*|D|第\s*)(\d{1,2})\s*(?:天|日)?\s*(?:的)?\s*第\s*(\d{1,2})\s*(?:站|個|个|stop|番)/i.exec(clause);
        let ref = null;
        if (dayStopM) {
          const dIdx = Number(dayStopM[1]) - 1;
          const sIdx = Number(dayStopM[2]) - 1;
          const st = days[dIdx]?.stops?.[sIdx];
          if (st) ref = { dayIdx: dIdx, stopIdx: st.idx, placeId: st.id };
        } else {
          const cleanTitle = clause.slice(0, timeMatches[0].index)
            .replace(/^(?:把|將|将|set|change|update)\s*/i, "")
            .replace(/(?:改(?:成|為|到|去)?|設(?:成|為|定)?|調(?:成|整到)?|at|to)\s*$/i, "")
            .trim();
          ref = findStopRefLocal(days, cleanTitle);
        }
        if (ref && startTime) {
          const op = { type: "setTime", dayIdx: ref.dayIdx, stopIdx: ref.stopIdx, placeId: ref.placeId, startTime };
          if (endTime) op.endTime = endTime;
          ops.push(op);
          continue;
        }
      }

      const dayForPace = parseDayIdx(clause);
      if (dayForPace != null && /(?:站|stops?|件|곳|輕鬆|轻松|慢活|不負此行|時間管理|行軍|特種兵|調查兵團|甲亢|影分身|廢人|無障礙|adhd|relaxed|packed|march|chill|easy)/i.test(clause) && !/第\s*\d+\s*(?:站|個|个)/.test(clause)) {
        const nMatch = /(\d{1,2})\s*(?:站|stops?|件|곳)/i.exec(clause);
        let pace = null;
        if (nMatch) pace = nearestPace(Number(nMatch[1]));
        else if (/(?:影分身|瞬移)/i.test(clause)) pace = 30;
        else if (/(?:甲亢|ishowspeed)/i.test(clause)) pace = 20;
        else if (/(?:調查兵團|壁外)/i.test(clause)) pace = 15;
        else if (/(?:行軍|特種兵)/i.test(clause)) pace = 10;
        else if (/(?:時間管理|緊湊|充實)/i.test(clause)) pace = 8;
        else if (/(?:不負此行|適中|正常)/i.test(clause)) pace = 6;
        else if (/(?:輕鬆|轻松|慢活|adhd|悠閒|relaxed|chill|easy)/i.test(clause)) pace = 4;
        else if (/(?:無障礙|輪椅)/i.test(clause)) pace = 2;
        else if (/(?:廢人|躺平)/i.test(clause)) pace = 1;
        if (pace != null) {
          ops.push({ type: "setDayPace", dayIdx: dayForPace, pace });
          continue;
        }
      }

      if (/(?:刪|删|移除|去掉|拿掉|不要|取消|remove|delete|drop|skip)/i.test(clause)) {
        const dayStopM = /(?:Day\s*|D|第\s*)(\d{1,2})\s*(?:天|日)?\s*(?:的)?\s*第\s*(\d{1,2})\s*(?:站|個|个|stop|番)/i.exec(clause);
        let ref = null;
        if (dayStopM) {
          const dIdx = Number(dayStopM[1]) - 1;
          const sIdx = Number(dayStopM[2]) - 1;
          const st = days[dIdx]?.stops?.[sIdx];
          if (st) ref = { dayIdx: dIdx, stopIdx: st.idx, placeId: st.id };
        } else {
          const titleCand = clause.replace(/^(?:請|请)?(?:把|將|将)?(?:刪掉|删除|刪除|移除|去掉|拿掉|不要|取消|remove|delete|drop|skip)\s*/i, "")
            .replace(/(?:刪掉|删除|刪除|移除|去掉|拿掉)$/i, "").trim();
          ref = findStopRefLocal(days, titleCand);
        }
        if (ref) {
          ops.push({ type: "remove", dayIdx: ref.dayIdx, stopIdx: ref.stopIdx, placeId: ref.placeId });
          continue;
        }
      }

      if (/(?:換成|换成|換掉|换掉|替換|替换|swap|replace)/i.test(clause)) {
        const dayStopM = /(?:Day\s*|D|第\s*)(\d{1,2})\s*(?:天|日)?\s*(?:的)?\s*第\s*(\d{1,2})\s*(?:站|個|个|stop|番)/i.exec(clause);
        let ref = null;
        if (dayStopM) {
          const dIdx = Number(dayStopM[1]) - 1;
          const sIdx = Number(dayStopM[2]) - 1;
          const st = days[dIdx]?.stops?.[sIdx];
          if (st) ref = { dayIdx: dIdx, stopIdx: st.idx, placeId: st.id };
        } else {
          const beforeSwap = clause.split(/(?:換成|换成|換掉|换掉|替換|替换|swap|replace)/i)[0] || "";
          const titleCand = beforeSwap.replace(/^(?:把|將|将)\s*/i, "").trim();
          ref = findStopRefLocal(days, titleCand);
        }
        if (ref) {
          ops.push({ type: "swap", dayIdx: ref.dayIdx, stopIdx: ref.stopIdx, placeId: ref.placeId, preferCat: detectPreferCat(clause) });
          continue;
        }
      }
    }

    return ops.slice(0, 8);
  }

  function simulateOps(plan, ops) {
    const app = getApp();
    if (!plan || !Array.isArray(plan.days) || !Array.isArray(ops) || !ops.length) {
      return { ok: false, ops: [], diffItems: [], nextDays: null, nextCustomTimes: null, nextDayPaces: null };
    }
    const nextDays = plan.days.map(d => d.slice());
    const nextCustomTimes = JSON.parse(JSON.stringify(app.state?.planCustomTimes || {}));
    const nextDayPaces = JSON.parse(JSON.stringify(app.state?.planDayPaces || {}));
    const diffItems = [];
    const places = app.PLACES || [];
    const byId = app.placeById;
    const dist = (a, b) => (typeof app.haversineKm === "function" ? app.haversineKm(a.lat, a.lng, b.lat, b.lng) : 999);

    const getUsedSet = () => new Set(nextDays.flat());

    const pickReplacement = (anchor, preferCat, usedSet, maxKm = 12) => {
      const scored = [];
      for (const p of places) {
        if (usedSet.has(p.id) || p.region === "台灣（誤存）" || p.region === "海外") continue;
        if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
        if (!matchPreferCategory(p, preferCat)) continue;
        const d = anchor ? dist(anchor, p) : 999;
        if (d > maxKm) continue;
        const prefBonus = anchor && p.pref === anchor.pref ? 0 : 1;
        scored.push({ p, d, prefBonus });
      }
      scored.sort((a, b) => (a.prefBonus - b.prefBonus) || (a.d - b.d));
      return scored[0]?.p || null;
    };

    for (const op of ops) {
      if (!op || typeof op !== "object") continue;

      if (op.type === "setDayPace") {
        const dIdx = Number(op.dayIdx);
        const pace = Number(op.pace);
        if (!nextDays[dIdx] || !VALID_PACES_SET.has(pace)) continue;
        const beforeIds = nextDays[dIdx].slice();
        const beforeLen = beforeIds.length;
        nextDayPaces[dIdx] = pace;
        if (beforeLen > pace) {
          const kept = beforeIds.slice(0, pace);
          const trimmedNames = beforeIds.slice(pace).map(id => getPlaceDisplayName(byId?.get(id))).filter(Boolean);
          nextDays[dIdx] = kept;
          diffItems.push({
            kind: "pace",
            icon: "🎚️",
            dayIdx: dIdx,
            text: `Day ${dIdx + 1}: ${beforeLen} → ${pace} 站`,
            detail: trimmedNames.length ? `- ${trimmedNames.join("、")}` : "",
          });
        } else if (beforeLen < pace) {
          const used = getUsedSet();
          const seed = byId?.get(beforeIds[0]);
          const added = [];
          for (let k = 0; k < pace - beforeLen; k++) {
            const pick = pickReplacement(seed, "any", used, 35);
            if (!pick) break;
            used.add(pick.id);
            added.push(pick);
          }
          const merged = [...beforeIds.map(id => byId?.get(id)).filter(Boolean), ...added];
          nextDays[dIdx] = (typeof app.optimizeDayOrder === "function" ? app.optimizeDayOrder(merged) : merged).map(p => p.id);
          diffItems.push({
            kind: "pace",
            icon: "🎚️",
            dayIdx: dIdx,
            text: `Day ${dIdx + 1}: ${beforeLen} → ${nextDays[dIdx].length} 站`,
            detail: added.length ? `+ ${added.map(getPlaceDisplayName).join("、")}` : "",
          });
        } else {
          diffItems.push({ kind: "pace", icon: "🎚️", dayIdx: dIdx, text: `Day ${dIdx + 1}: 強度鎖定為 ${pace} 站`, detail: "" });
        }
      } else if (op.type === "move") {
        const fromIdx = Number(op.fromDayIdx);
        const toIdx = Number(op.toDayIdx);
        if (!nextDays[fromIdx] || !nextDays[toIdx] || fromIdx === toIdx) continue;
        let pos = op.placeId != null ? nextDays[fromIdx].indexOf(Number(op.placeId)) : -1;
        if (pos === -1 && Number.isInteger(Number(op.stopIdx)) && nextDays[fromIdx][Number(op.stopIdx)] != null) {
          pos = Number(op.stopIdx);
        }
        if (pos === -1) continue;
        const [movedId] = nextDays[fromIdx].splice(pos, 1);
        const movedName = getPlaceDisplayName(byId?.get(movedId)) || `#${movedId}`;
        if (Number.isInteger(Number(op.toPos)) && Number(op.toPos) >= 0) {
          nextDays[toIdx].splice(Math.min(nextDays[toIdx].length, Number(op.toPos)), 0, movedId);
        } else {
          nextDays[toIdx].push(movedId);
          const toObjs = nextDays[toIdx].map(id => byId?.get(id)).filter(Boolean);
          if (typeof app.optimizeDayOrder === "function" && toObjs.length >= 2) {
            nextDays[toIdx] = app.optimizeDayOrder(toObjs).map(p => p.id);
          }
        }
        diffItems.push({
          kind: "move",
          icon: "↔️",
          dayIdx: fromIdx,
          text: `「${movedName}」 Day ${fromIdx + 1} → Day ${toIdx + 1}`,
          detail: "",
        });
      } else if (op.type === "remove") {
        const dIdx = Number(op.dayIdx);
        if (!nextDays[dIdx]) continue;
        if (nextDays.reduce((s, d) => s + d.length, 0) <= 1) continue;
        let pos = op.placeId != null ? nextDays[dIdx].indexOf(Number(op.placeId)) : -1;
        if (pos === -1 && Number.isInteger(Number(op.stopIdx)) && nextDays[dIdx][Number(op.stopIdx)] != null) {
          pos = Number(op.stopIdx);
        }
        if (pos === -1) continue;
        const [rmId] = nextDays[dIdx].splice(pos, 1);
        const rmName = getPlaceDisplayName(byId?.get(rmId)) || `#${rmId}`;
        diffItems.push({ kind: "remove", icon: "🗑️", dayIdx: dIdx, text: `Day ${dIdx + 1} 移除「${rmName}」`, detail: "" });
      } else if (op.type === "setTime") {
        const dIdx = Number(op.dayIdx);
        if (!nextDays[dIdx]) continue;
        const sMin = hhmmToMin(op.startTime);
        if (sMin == null) continue;
        let targetId = op.placeId != null && nextDays[dIdx].includes(Number(op.placeId)) ? Number(op.placeId) : null;
        if (targetId == null && Number.isInteger(Number(op.stopIdx))) targetId = nextDays[dIdx][Number(op.stopIdx)] ?? null;
        if (targetId == null) continue;
        const rawEnd = op.endTime ? hhmmToMin(op.endTime) : null;
        const eMin = Math.min(23 * 60 + 50, rawEnd != null && rawEnd > sMin ? rawEnd : sMin + 75);
        nextCustomTimes[`${dIdx}:${targetId}`] = { startMin: sMin, endMin: eMin };
        const nm = getPlaceDisplayName(byId?.get(targetId)) || `#${targetId}`;
        diffItems.push({
          kind: "time",
          icon: "🕒",
          dayIdx: dIdx,
          text: `Day ${dIdx + 1}「${nm}」→ ${minToHHMM(sMin)}–${minToHHMM(eMin)}`,
          detail: "",
        });
      } else if (op.type === "swapIndoor") {
        const dIdx = Number(op.dayIdx);
        if (!nextDays[dIdx]) continue;
        const period = op.period || "all";
        let stopEvents = [];
        try {
          const tempPlan = { ...plan, days: nextDays };
          stopEvents = app.scheduleDayEvents?.(tempPlan, dIdx)?.stopEvents || [];
        } catch {}
        const used = getUsedSet();
        const swappedPairs = [];
        for (let sIdx = 0; sIdx < nextDays[dIdx].length; sIdx++) {
          const p = byId?.get(nextDays[dIdx][sIdx]);
          if (!p || isIndoorPlace(p)) continue;
          const ev = stopEvents[sIdx];
          if (period !== "all" && ev && Number.isFinite(ev.startMin)) {
            if (period === "morning" && ev.startMin >= 12 * 60) continue;
            if (period === "afternoon" && (ev.startMin < 12 * 60 || ev.startMin >= 17 * 60 + 30)) continue;
            if (period === "evening" && ev.startMin < 17 * 60 + 30) continue;
          } else if (period !== "all" && !ev) {
            const frac = nextDays[dIdx].length > 1 ? sIdx / (nextDays[dIdx].length - 1) : 0.5;
            if (period === "morning" && frac > 0.35) continue;
            if (period === "afternoon" && (frac < 0.3 || frac > 0.8)) continue;
            if (period === "evening" && frac < 0.7) continue;
          }
          const alt = pickReplacement(p, "indoor", used, 10);
          if (!alt) continue;
          used.add(alt.id);
          nextDays[dIdx][sIdx] = alt.id;
          swappedPairs.push(`${getPlaceDisplayName(p)} → ${getPlaceDisplayName(alt)}`);
        }
        if (swappedPairs.length) {
          const periodLabel = ({ all: "全天", morning: "早上", afternoon: "下午", evening: "晚上" })[period] || period;
          diffItems.push({
            kind: "indoor",
            icon: "☂️",
            dayIdx: dIdx,
            text: `Day ${dIdx + 1}（${periodLabel}）換室內 ${swappedPairs.length} 站`,
            detail: swappedPairs.join("；"),
          });
        }
      } else if (op.type === "swap") {
        const dIdx = Number(op.dayIdx);
        if (!nextDays[dIdx]) continue;
        let pos = op.placeId != null ? nextDays[dIdx].indexOf(Number(op.placeId)) : -1;
        if (pos === -1 && Number.isInteger(Number(op.stopIdx)) && nextDays[dIdx][Number(op.stopIdx)] != null) {
          pos = Number(op.stopIdx);
        }
        if (pos === -1) continue;
        const oldPlace = byId?.get(nextDays[dIdx][pos]);
        const used = getUsedSet();
        let alt = null;
        if (op.newPlaceId && byId?.get(Number(op.newPlaceId)) && !used.has(Number(op.newPlaceId))) {
          alt = byId.get(Number(op.newPlaceId));
        }
        if (!alt) alt = pickReplacement(oldPlace, op.preferCat || "any", used, 15);
        if (!alt) continue;
        used.add(alt.id);
        nextDays[dIdx][pos] = alt.id;
        diffItems.push({
          kind: "swap",
          icon: "🔄",
          dayIdx: dIdx,
          text: `Day ${dIdx + 1}: 「${getPlaceDisplayName(oldPlace)}」→「${getPlaceDisplayName(alt)}」`,
          detail: "",
        });
      }
    }

    const filteredDays = nextDays.filter(d => d.length > 0);
    if (!filteredDays.length || !diffItems.length) {
      return { ok: false, ops: [], diffItems: [], nextDays: null, nextCustomTimes: null, nextDayPaces: null };
    }
    return {
      ok: true,
      ops,
      diffItems,
      nextDays: filteredDays,
      nextCustomTimes,
      nextDayPaces,
    };
  }

  async function requestPreview(instruction, opts = {}) {
    const app = getApp();
    const state = app.state;
    const text = String(instruction ?? chatEditDraft ?? "").trim();
    chatEditDraft = text;
    if (!state?.plan?.days?.length) {
      app.showToast?.(tr("chatEditNeedPlanMsg", "⚠️ 請先生成一組行程，再輸入修改指令"));
      return { ok: false, error: "no_plan" };
    }
    if (text.length < 2) {
      app.showToast?.(tr("chatEditEmptyWarn", "⚠️ 請輸入想怎麼修改行程"));
      return { ok: false, error: "empty" };
    }

    chatEditBusy = true;
    renderInlineBar();
    renderChatEditModalIfOpen();

    const summary = buildPlanSummary(state.plan);
    let ops = [];
    let provider = "local-regex";
    let fallback = true;
    let aiSummary = text.slice(0, 80);

    try {
      if (!opts.localOnly && typeof app.postAiJson === "function") {
        const res = await app.postAiJson("/api/edit-plan", { lang: getLang(), instruction: text, planSummary: summary }, 12000);
        if (res && res.ok && Array.isArray(res.ops) && res.ops.length > 0) {
          ops = res.ops;
          provider = res.provider || "workers-ai";
          fallback = Boolean(res.fallback);
          aiSummary = res.summary || aiSummary;
        }
      }
      if (!ops.length) {
        ops = parseEditLocal(text, summary);
        provider = "local-regex";
        fallback = true;
      }
      const sim = simulateOps(state.plan, ops);
      if (!sim.ok) {
        pendingPreview = null;
        app.showToast?.(tr("chatEditNoOpMsg", "⚠️ 沒找到符合的站點或指令，請試試範例寫法"));
        return { ok: false, error: "no_op", ops };
      }
      pendingPreview = {
        instruction: text,
        provider,
        fallback,
        summary: aiSummary,
        ...sim,
      };
      return pendingPreview;
    } finally {
      chatEditBusy = false;
      renderInlineBar();
      renderChatEditModalIfOpen();
    }
  }

  function applyPendingDiff() {
    const app = getApp();
    const state = app.state;
    if (!pendingPreview?.ok || !state?.plan) return false;
    undoStack.push({
      days: state.plan.days.map(d => d.slice()),
      customTimes: JSON.parse(JSON.stringify(state.planCustomTimes || {})),
      dayPaces: JSON.parse(JSON.stringify(state.planDayPaces || {})),
      nightStays: state.plan.nightStays ? JSON.parse(JSON.stringify(state.plan.nightStays)) : null,
      stay: state.plan.stay ? { ...state.plan.stay } : null,
      activeDay: state.planActiveDay,
      label: pendingPreview.summary || pendingPreview.instruction,
    });
    if (undoStack.length > 15) undoStack.shift();

    state.plan.days = pendingPreview.nextDays.map(d => d.slice());
    state.planCustomTimes = JSON.parse(JSON.stringify(pendingPreview.nextCustomTimes || {}));
    state.planDayPaces = JSON.parse(JSON.stringify(pendingPreview.nextDayPaces || {}));
    if (state.plan.nightStays && typeof state.plan.nightStays === "object") {
      const maxNight = Math.max(0, state.plan.days.length - 2);
      for (const k of Object.keys(state.plan.nightStays)) {
        if (Number(k) > maxNight) delete state.plan.nightStays[k];
      }
    }
    if (state.planActiveDay >= state.plan.days.length) state.planActiveDay = -1;

    pendingPreview = null;
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    renderInlineBar();
    renderChatEditModalIfOpen();
    app.showToast?.(tr("chatEditAppliedToast", "✅ 已套用對話修改！（可隨時一鍵復原）"));
    return true;
  }

  function cancelPreview() {
    pendingPreview = null;
    renderInlineBar();
    renderChatEditModalIfOpen();
  }

  function undo() {
    const app = getApp();
    const state = app.state;
    if (!undoStack.length || !state?.plan) return false;
    const snap = undoStack.pop();
    state.plan.days = snap.days.map(d => d.slice());
    state.planCustomTimes = JSON.parse(JSON.stringify(snap.customTimes || {}));
    state.planDayPaces = JSON.parse(JSON.stringify(snap.dayPaces || {}));
    if (snap.nightStays != null) state.plan.nightStays = JSON.parse(JSON.stringify(snap.nightStays));
    if ("stay" in snap) state.plan.stay = snap.stay ? { ...snap.stay } : null;
    state.planActiveDay = snap.activeDay >= -1 && snap.activeDay < state.plan.days.length ? snap.activeDay : -1;
    pendingPreview = null;
    app.savePlanDraft?.();
    app.renderPlanUI?.();
    app.renderPlanMapAndRoutes?.(false);
    renderInlineBar();
    renderChatEditModalIfOpen();
    app.showToast?.(tr("chatEditUndoneToast", "↩️ 已復原回修改前的行程！"));
    return true;
  }

  function buildDiffBoxHtml() {
    if (!pendingPreview || !pendingPreview.ok) return "";
    return `
      <div id="planChatEditDiffBox" class="chat-edit-diff-box">
        <div class="chat-edit-diff-head">
          <span class="chat-edit-provider-pill">${esc(formatProviderBadge(pendingPreview.provider, pendingPreview.fallback))}</span>
          <strong>${esc(tr("chatEditDiffTitle", "變更預覽（尚未套用）"))}</strong>
        </div>
        ${pendingPreview.diffItems.map(it => `
          <div class="chat-edit-diff-item">
            <span>${esc(it.icon)} <strong>${esc(it.text)}</strong></span>
            ${it.detail ? `<span class="chat-edit-diff-detail">${esc(it.detail)}</span>` : ""}
          </div>
        `).join("")}
        <div class="booking-parse-actions">
          <button class="btn btn-primary" type="button" onclick="window.JpgoPlanChatEdit.applyPendingDiff()">${esc(tr("chatEditApplyBtn", "✅ 套用修改"))}</button>
          <button class="btn" type="button" onclick="window.JpgoPlanChatEdit.cancelPreview()">${esc(tr("chatEditCancelBtn", "✕ 取消"))}</button>
        </div>
      </div>
    `;
  }

  function renderInlineBar() {
    if (typeof document === "undefined") return;
    const host = document.getElementById("planChatEditBar");
    if (!host) return;
    const app = getApp();
    if (!app.state?.plan?.days?.length) {
      host.innerHTML = "";
      return;
    }
    host.innerHTML = `
      <div class="chat-edit-row">
        <input id="planChatEditInlineInput" class="chat-edit-inp" type="text" value="${esc(chatEditDraft)}" placeholder="${esc(tr("chatEditPlaceholder", "一句話改行程（例：Day 2 改成輕鬆 4 站、Day 1 下午換室內…）"))}" />
        <button class="btn btn-primary" id="btnChatEditPreview" type="button" ${chatEditBusy ? "disabled" : ""}>${esc(chatEditBusy ? "⏳" : tr("chatEditPreviewBtn", "✨ 預覽"))}</button>
        ${undoStack.length > 0 ? `<button class="btn" id="btnChatEditUndoInline" type="button" onclick="window.JpgoPlanChatEdit.undo()">${esc(tr("chatEditUndoBtn", "↩️ 復原"))}</button>` : ""}
        <button class="mini-btn" id="btnChatEditExpand" type="button" title="${esc(tr("chatEditModalTitle", "✨ 一句話對話改行程"))}" onclick="window.JpgoPlanChatEdit.openModal()">⋯</button>
      </div>
      ${buildDiffBoxHtml()}
    `;
    const inp = document.getElementById("planChatEditInlineInput");
    const btn = document.getElementById("btnChatEditPreview");
    if (inp) {
      inp.oninput = e => { chatEditDraft = String(e.target.value || ""); };
      inp.onkeydown = e => {
        if (e.key === "Enter") {
          e.preventDefault();
          requestPreview(inp.value);
        }
      };
    }
    if (btn) {
      btn.onclick = () => requestPreview(inp?.value || chatEditDraft);
    }
  }

  function pickExample(txt) {
    chatEditDraft = String(txt || "");
    const inp = typeof document !== "undefined" ? document.getElementById("jpgoChatEditModalInput") : null;
    if (inp) inp.value = chatEditDraft;
    requestPreview(chatEditDraft);
  }

  function renderChatEditModalIfOpen() {
    if (typeof document === "undefined") return;
    const back = document.getElementById("jpgoFeatureModal");
    if (!back || !back.classList.contains("open") || back.dataset.kind !== "chat_edit") return;
    renderChatEditModal();
  }

  function renderChatEditModal() {
    const box = typeof document !== "undefined" ? document.getElementById("jpgoFeatureModalBody") : null;
    if (!box) return;
    box.innerHTML = `
      <div class="jpgo-modal-head">
        <h3>${esc(tr("chatEditModalTitle", "✨ 一句話對話改行程"))}</h3>
        <button class="jpgo-modal-close" type="button" onclick="window.JPGO_APP?.closeFeatureModal?.()">✕</button>
      </div>
      <div class="jpgo-modal-note">${esc(tr("chatEditModalDesc", "支援換強度、移天數、刪站、改時間、下午換室內與替換景點；先預覽變更 Diff，確認後才套用，並可一鍵復原。"))}</div>
      <div class="chat-edit-chips">
        ${CHAT_EXAMPLES.map(ex => `<button class="mini-btn" type="button" onclick="window.JpgoPlanChatEdit.pickExample(${esc(JSON.stringify(ex))})">${esc(sc(ex))}</button>`).join("")}
      </div>
      <div class="chat-edit-row">
        <input id="jpgoChatEditModalInput" class="chat-edit-inp" type="text" value="${esc(chatEditDraft)}" placeholder="${esc(tr("chatEditPlaceholder", "一句話改行程（例：Day 2 改成輕鬆 4 站、Day 1 下午換室內…）"))}" />
        <button class="btn btn-primary" type="button" ${chatEditBusy ? "disabled" : ""} onclick="window.JpgoPlanChatEdit.requestPreview(document.getElementById('jpgoChatEditModalInput')?.value || '')">${esc(chatEditBusy ? "⏳" : tr("chatEditPreviewBtn", "✨ 預覽"))}</button>
      </div>
      ${undoStack.length > 0 ? `<div style="display:flex;justify-content:flex-end;"><button class="mini-btn" type="button" onclick="window.JpgoPlanChatEdit.undo()">${esc(tr("chatEditUndoBtn", "↩️ 復原"))} (${undoStack.length})</button></div>` : ""}
      ${buildDiffBoxHtml()}
    `;
    const inp = document.getElementById("jpgoChatEditModalInput");
    if (inp) {
      inp.oninput = e => { chatEditDraft = String(e.target.value || ""); };
      inp.onkeydown = e => {
        if (e.key === "Enter") {
          e.preventDefault();
          requestPreview(inp.value);
        }
      };
    }
  }

  function openChatEditModal() {
    const box = getApp().openFeatureModal?.("chat_edit", false);
    if (!box) return;
    renderChatEditModal();
  }

  window.JpgoBookingParser = {
    openModal: openBookingModal,
    parseBooking,
    parseBookingLocal,
    loadSample,
    applyToPlanner,
    saveTicketsToWallet,
    applyAndSaveAll,
    getLastResult: () => lastBookingResult,
    SAMPLE_BOOKING_TEXT,
  };

  window.JpgoPlanChatEdit = {
    openModal: openChatEditModal,
    requestPreview,
    parseEditLocal,
    simulateOps,
    applyPendingDiff,
    cancelPreview,
    undo,
    canUndo: () => undoStack.length > 0,
    getPendingPreview: () => pendingPreview,
    buildPlanSummary,
    renderInlineBar,
    pickExample,
  };
})();
