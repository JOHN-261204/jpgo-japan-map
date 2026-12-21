const CACHE_VERSION = "v41";
const MAX_BODY_BYTES = 20000;
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const VALID_STYLES = new Set(["sights_food", "balanced", "food", "culture", "cafe_shop", "onsen"]);
const VALID_AIRPORTS = new Set([
  "HND", "NRT", "KIX", "ITM", "UKB", "NGO", "KMQ", "TOY", "FSZ",
  "FUK", "KMJ", "KOJ", "OIT", "NGS", "OKA", "CTS", "HKD", "AKJ",
  "SDJ", "AOJ", "AXT", "HIJ", "TAK", "MYJ",
]);
const VALID_PASSES = new Set([
  "tokyo_subway", "jr_tokyo_wide", "hakone_kamakura", "fuji_hakone",
  "kyoto_bus_subway", "kansai_railway_pass", "kansai_wide", "kintetsu_pass",
  "kansai_hiroshima", "sanyo_sanin", "takayama_hokuriku", "shoryudo_bus",
  "alpine_takayama", "jr_ise_kumano", "jr_mt_fuji_shizuoka", "jr_hokuriku_arch",
  "jr_east_nagano_niigata", "sunq_bus", "jr_north_kyushu", "jr_all_kyushu",
  "jr_south_kyushu", "fukuoka_tourist_pass", "okinawa_bus_pass",
  "jr_east_tohoku", "jr_east_south_hokkaido", "jr_tohoku_south_hokkaido",
  "sendai_marugoto", "jr_hokkaido", "all_shikoku",
]);

function sanitizeText(val, maxLen) {
  return String(val ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normLang(val) {
  return val === "en" || val === "ja" ? val : "zh";
}

function cleanPlainText(raw, minLen = 20, maxLen = 460) {
  if (!raw || typeof raw !== "string") return "";
  const s = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/^[\s\-*•]+/gm, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'「『]|["'」』]$/g, "")
    .trim();
  if (s.length < minLen) return "";
  return s.slice(0, maxLen);
}

function extractJsonObject(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/```(?:json)?/gi, "")
    .replace(/```/g, "")
    .trim();
  const s = cleaned.indexOf("{");
  const e = cleaned.lastIndexOf("}");
  if (s === -1 || e === -1 || e <= s) return null;
  try {
    const obj = JSON.parse(cleaned.slice(s, e + 1));
    return obj && typeof obj === "object" ? obj : null;
  } catch {
    return null;
  }
}

function extractGeminiRawText(data) {
  if (!data || typeof data !== "object") return "";
  const chunks = [];
  if (Array.isArray(data.steps)) {
    for (const step of data.steps) {
      if (step?.type === "model_output" && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c?.type === "text" && typeof c.text === "string") chunks.push(c.text);
        }
      }
    }
  }
  if (!chunks.length && Array.isArray(data.outputs)) {
    for (const out of data.outputs) {
      if (out?.type === "text" && typeof out.text === "string") chunks.push(out.text);
    }
  }
  if (!chunks.length && typeof data.output_text === "string") {
    chunks.push(data.output_text);
  }
  return chunks.join(" ");
}

function extractWorkersAiRawText(res) {
  if (!res) return "";
  if (typeof res === "string") return res;
  if (typeof res.response === "string") return res.response;
  const choice = res?.choices?.[0]?.message?.content;
  if (typeof choice === "string") return choice;
  return "";
}

async function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

async function runThreeTierAi({ cachePrefix, payloadObj, ttlSeconds, sysPrompt, userPrompt, env, ctx, maxTokens = 300, parser }) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  let cacheReq = null;
  if (cache) {
    const hash = await sha256Hex(`${CACHE_VERSION}:${cachePrefix}:${JSON.stringify(payloadObj)}`);
    cacheReq = new Request(`https://jpgo-cache.internal/${CACHE_VERSION}/${cachePrefix}/${hash}`);
    const hit = await cache.match(cacheReq);
    if (hit) {
      const cachedData = await hit.json();
      return { ...cachedData, cached: true };
    }
  }

  let winner = null;

  // Tier 1: Google Gemini API Free Tier
  if (env?.GEMINI_API_KEY) {
    for (const model of ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]) {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null;
      try {
        const res = await fetch("https://generativelanguage.googleapis.com/v1/interactions", {
          method: "POST",
          headers: {
            "x-goog-api-key": env.GEMINI_API_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            system_instruction: sysPrompt,
            input: userPrompt,
            store: false,
          }),
          signal: ctrl ? ctrl.signal : undefined,
        });
        if (timer) clearTimeout(timer);
        console.log(JSON.stringify({ event: cachePrefix, tier: "gemini", model, status: res.status }));
        if (res.status === 429) break;
        if (!res.ok) continue;
        const raw = extractGeminiRawText(await res.json());
        const parsedOut = parser(raw);
        if (parsedOut) {
          winner = { provider: "gemini", model, data: parsedOut };
          break;
        }
      } catch (err) {
        if (timer) clearTimeout(timer);
        console.error(JSON.stringify({ event: `${cachePrefix}_err`, tier: "gemini", model, error: String(err?.message || err) }));
      }
    }
  }

  // Tier 2: Cloudflare Workers AI Free Tier
  if (!winner && env?.AI && typeof env.AI.run === "function") {
    const candidates = [
      { model: "@cf/meta/llama-4-scout-17b-16e-instruct", tokens: maxTokens },
      { model: "@cf/google/gemma-4-26b-a4b-it", tokens: Math.max(maxTokens, 360) },
    ];
    for (const { model, tokens } of candidates) {
      try {
        const res = await env.AI.run(model, {
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userPrompt },
          ],
          max_tokens: tokens,
        });
        const raw = extractWorkersAiRawText(res);
        const parsedOut = parser(raw);
        console.log(JSON.stringify({ event: cachePrefix, tier: "workers-ai", model, ok: Boolean(parsedOut) }));
        if (parsedOut) {
          winner = { provider: "workers-ai", model, data: parsedOut };
          break;
        }
      } catch (err) {
        console.error(JSON.stringify({ event: `${cachePrefix}_err`, tier: "workers-ai", model, error: String(err?.message || err) }));
      }
    }
  }

  // Tier 3: Graceful Local Fallback Signal
  if (!winner) {
    return { ok: false, provider: "local", fallback: true };
  }

  const outBody = {
    ok: true,
    provider: winner.provider,
    model: winner.model,
    ...winner.data,
    cached: false,
  };

  if (cache && cacheReq && ctx && typeof ctx.waitUntil === "function") {
    const cacheRes = new Response(JSON.stringify(outBody), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${ttlSeconds}`,
      },
    });
    ctx.waitUntil(cache.put(cacheReq, cacheRes));
  }

  return outBody;
}

async function readJsonBody(request) {
  const clHeader = Number(request.headers.get("content-length") || 0);
  if (clHeader > MAX_BODY_BYTES) return { errorStatus: 413, error: "Payload too large" };
  const rawText = await request.text();
  if (rawText.length > MAX_BODY_BYTES) return { errorStatus: 413, error: "Payload too large" };
  try {
    const json = JSON.parse(rawText);
    return { json: json && typeof json === "object" ? json : {} };
  } catch {
    return { errorStatus: 400, error: "Invalid JSON" };
  }
}

async function handleTripSummary(src, env, ctx) {
  const lang = normLang(src.lang);
  const travelMode = src.travelMode === "drive" ? "drive" : "pass";
  const passes = Array.isArray(src.passes) ? src.passes.slice(0, 5).map(p => sanitizeText(p, 60)).filter(Boolean) : [];
  const nightStays = Array.isArray(src.nightStays) ? src.nightStays.slice(0, 14).map(s => sanitizeText(s, 50)).filter(Boolean) : [];
  const days = Array.isArray(src.days)
    ? src.days.slice(0, 15).map((d, idx) => ({
        day: Math.max(1, Math.min(15, Number(d?.day) || idx + 1)),
        km: Math.max(0, Math.min(9999, Math.round((Number(d?.km) || 0) * 10) / 10)),
        stops: Array.isArray(d?.stops) ? d.stops.slice(0, 30).map(s => sanitizeText(s, 45)).filter(Boolean) : [],
      }))
    : [];
  if (!days.length) return { ok: false, provider: "local", fallback: true };

  const arriveAp = sanitizeText(src.arriveAirportName || src.airportName, 60);
  const departAp = sanitizeText(src.departAirportName || arriveAp, 60);
  const payload = {
    lang,
    title: sanitizeText(src.title, 80) || "Japan Trip",
    travelMode,
    style: sanitizeText(src.style, 30) || "sights_food",
    passes,
    driveEtc: sanitizeText(src.driveEtc, 80),
    arriveAirportName: arriveAp,
    departAirportName: departAp,
    stayName: sanitizeText(src.stayName, 60),
    nightStays,
    returnToStay: Boolean(src.returnToStay),
    days,
  };

  const modeDesc = payload.travelMode === "drive"
    ? `Self-drive${payload.driveEtc ? ` (${payload.driveEtc})` : ""}`
    : `Transit/Pass-first${payload.passes.length ? ` (${payload.passes.join(" + ")})` : ""}`;
  const apDesc = payload.arriveAirportName
    ? (payload.departAirportName && payload.departAirportName !== payload.arriveAirportName
      ? `${payload.arriveAirportName} -> ${payload.departAirportName} (Open-jaw)`
      : payload.arriveAirportName)
    : "";
  const nightDesc = payload.nightStays.length
    ? payload.nightStays.map((s, i) => `Night ${i + 1}: ${s}`).join(", ")
    : (payload.stayName || "");
  const userPrompt = [
    `Title: ${payload.title}`,
    `Mode: ${modeDesc}`,
    `Style: ${payload.style}`,
    apDesc ? `Airports: ${apDesc}` : "",
    nightDesc ? `Stays: ${nightDesc}` : "",
    payload.days.map(d => `Day ${d.day} (~${d.km} km): ${d.stops.join(" -> ")}`).join("\n"),
  ].filter(Boolean).join("\n");

  const sysPrompt = lang === "en"
    ? "You are a concise Japanese travel magazine editor. Write ONLY 2–3 engaging sentences (45–80 words total) summarizing the trip's concept, airport/stay flow, pass/drive advantage, and 2–3 concrete highlight stops. No bullets, no heading, no disclaimers."
    : lang === "ja"
      ? "あなたは洗練された日本の旅行雑誌編集者です。発着空港・宿泊先・パス／ドライブや見どころ2〜3件に触れた魅力的な紹介文を、110〜175文字の2〜3文のみで出力してください。箇条書き・見出しは禁止です。"
      : "你是精煉的日本旅遊雜誌編輯。請用繁體中文輸出 2 至 3 句（總長 110–175 字）有畫面感的遊玩概念簡介，自然帶出起訖機場、住宿流線、套票／自駕優勢與 2–3 個亮點景點美食。禁止條列符號或標題前綴。";

  return runThreeTierAi({
    cachePrefix: "trip-summary",
    payloadObj: payload,
    ttlSeconds: 86400,
    sysPrompt,
    userPrompt,
    env,
    ctx,
    maxTokens: 280,
    parser: raw => {
      const summary = cleanPlainText(raw, 25, 420);
      return summary ? { summary } : null;
    },
  });
}

async function handlePlaceTip(src, env, ctx) {
  const lang = normLang(src.lang);
  const placeId = Number(src.placeId) || 0;
  const name = sanitizeText(src.name, 70);
  if (!name) return { ok: false, provider: "local", fallback: true };

  const payload = {
    lang,
    placeId,
    name,
    ja: sanitizeText(src.ja, 70),
    pref: sanitizeText(src.pref, 24),
    cat: sanitizeText(src.cat, 40),
    cuisine: sanitizeText(src.cuisine, 40),
    hours: sanitizeText(src.hours, 60),
    note: sanitizeText(src.note, 100),
  };

  const userPrompt = [
    `Place: ${payload.name}${payload.ja ? ` (${payload.ja})` : ""}`,
    `Area: ${payload.pref} | Category: ${payload.cat}${payload.cuisine ? ` | Cuisine: ${payload.cuisine}` : ""}`,
    payload.hours ? `Hours: ${payload.hours}` : "",
    payload.note ? `Notes: ${payload.note}` : "",
  ].filter(Boolean).join("\n");

  const sysPrompt = lang === "en"
    ? "You are a savvy Japan travel insider. Output ONLY 1–2 crisp sentences (25–48 words) giving a signature dish or highlight + 1 timing/queue/pitfall tip for this spot. No bullets, no markdown."
    : lang === "ja"
      ? "あなたは通の日本旅行ガイドです。このスポットの名物・見どころと混雑回避・時間帯のコツを、60〜105文字の1〜2文だけで出力してください。箇条書きや記号は禁止。"
      : "你是內行的日本旅人。請用繁體中文輸出 1 至 2 句（共 60–105 字）實用攻略：點出最值得點／看的一項招牌特色＋一個避開排隊或最佳造訪時段提醒。禁止條列與標題。";

  return runThreeTierAi({
    cachePrefix: "place-tip",
    payloadObj: payload,
    ttlSeconds: 1209600, // 14 days shared across all users
    sysPrompt,
    userPrompt,
    env,
    ctx,
    maxTokens: 180,
    parser: raw => {
      const tip = cleanPlainText(raw, 18, 240);
      return tip ? { tip } : null;
    },
  });
}

async function handleParseWish(src, env, ctx) {
  const lang = normLang(src.lang);
  const wish = sanitizeText(src.wish, 180);
  if (!wish) return { ok: false, provider: "local", fallback: true };

  const sysPrompt = [
    "You convert a traveler's short Japanese trip wish into ONE strict JSON object and nothing else.",
    "Schema keys:",
    '- travelMode: "pass" or "drive"',
    '- areaKey: one of "region:北海道","region:東北","region:關東","region:中部","region:關西","region:中國","region:四國","region:九州・沖繩", OR "pref:<PrefInTraditionalChinese>" (e.g. "pref:京都府","pref:福岡縣","pref:東京都","pref:沖繩縣","pref:愛知縣","pref:石川縣","pref:宮城縣"), OR "" if passIds already defines region',
    "- days: integer 1..15",
    "- pace: 1 (ultra-lazy/couch mode), 2 (accessible/zero-rush), 4 (ADHD scattered focus / relaxed), 6 (worth every moment / balanced), 8 (time management master / packed), 10 (special forces march, default), 15 (Scout Regiment expedition outside the walls), 20 (IShowSpeed 20-stop hyper sprint), or 30 (shadow clone / teleport 30-stop max)",
    '- style: one of "sights_food","balanced","food","culture","cafe_shop","onsen"',
    '- arriveAirport: "auto", "none", or 3-letter IATA code from [HND,NRT,KIX,ITM,UKB,NGO,KMQ,TOY,FSZ,FUK,KMJ,KOJ,OIT,NGS,OKA,CTS,HKD,AKJ,SDJ,AOJ,AXT,HIJ,TAK,MYJ]',
    '- departAirport: "same", "auto", "none", or IATA code above (use IATA code for open-jaw like KIX in & UKB out)',
    '- passIds: array of 0..2 valid IDs from [tokyo_subway,jr_tokyo_wide,hakone_kamakura,fuji_hakone,kyoto_bus_subway,kansai_railway_pass,kansai_wide,kintetsu_pass,kansai_hiroshima,sanyo_sanin,takayama_hokuriku,shoryudo_bus,alpine_takayama,jr_ise_kumano,jr_mt_fuji_shizuoka,jr_hokuriku_arch,jr_east_nagano_niigata,sunq_bus,jr_north_kyushu,jr_all_kyushu,jr_south_kyushu,fukuoka_tourist_pass,okinawa_bus_pass,jr_east_tohoku,jr_east_south_hokkaido,jr_tohoku_south_hokkaido,sendai_marugoto,jr_hokkaido,all_shikoku]',
    '- stayQuery: short hotel/station name if traveler requested staying somewhere (e.g. "博多","京都車站"), else ""',
  ].join("\n");

  const payload = { lang, wish };
  return runThreeTierAi({
    cachePrefix: "parse-wish",
    payloadObj: payload,
    ttlSeconds: 86400,
    sysPrompt,
    userPrompt: `Wish: ${wish}`,
    env,
    ctx,
    maxTokens: 200,
    parser: raw => {
      const obj = extractJsonObject(raw);
      if (!obj) return null;
      const days = Math.max(1, Math.min(15, Math.round(Number(obj.days) || 3)));
      const rawPace = Number(obj.pace);
      const VALID_PACES = new Set([1, 2, 4, 6, 8, 10, 15, 20, 30]);
      const pace = VALID_PACES.has(rawPace) ? rawPace : 10;
      const travelMode = obj.travelMode === "drive" ? "drive" : "pass";
      const style = VALID_STYLES.has(obj.style) ? obj.style : "sights_food";
      const rawArr = String(obj.arriveAirport || "auto").toUpperCase();
      const arriveAirport = rawArr === "NONE" ? "none" : (VALID_AIRPORTS.has(rawArr) ? rawArr : "auto");
      const rawDep = String(obj.departAirport || "same").toUpperCase();
      const departAirport = rawDep === "SAME" ? "same" : (rawDep === "NONE" ? "none" : (rawDep === "AUTO" ? "auto" : (VALID_AIRPORTS.has(rawDep) ? rawDep : "same")));
      const passIds = Array.isArray(obj.passIds) ? obj.passIds.filter(id => VALID_PASSES.has(id)).slice(0, 2) : [];
      const areaKey = sanitizeText(obj.areaKey, 30);
      const stayQuery = sanitizeText(obj.stayQuery, 40);
      return {
        parsed: {
          travelMode,
          areaKey: (areaKey.startsWith("pref:") || areaKey.startsWith("region:")) ? areaKey : "",
          days,
          pace,
          style,
          arriveAirport,
          departAirport,
          passIds,
          stayQuery,
        },
      };
    },
  });
}

async function handleDayTransit(src, env, ctx) {
  const lang = normLang(src.lang);
  const stops = Array.isArray(src.stops) ? src.stops.slice(0, 30).map(s => sanitizeText(s, 45)).filter(Boolean) : [];
  if (!stops.length) return { ok: false, provider: "local", fallback: true };

  const payload = {
    lang,
    day: Math.max(1, Math.min(15, Number(src.day) || 1)),
    travelMode: src.travelMode === "drive" ? "drive" : "pass",
    passes: Array.isArray(src.passes) ? src.passes.slice(0, 4).map(p => sanitizeText(p, 55)).filter(Boolean) : [],
    driveEtc: sanitizeText(src.driveEtc, 70),
    startName: sanitizeText(src.startName, 50),
    endName: sanitizeText(src.endName, 50),
    totalKm: Math.max(0, Math.min(9999, Math.round((Number(src.totalKm) || 0) * 10) / 10)),
    stops,
  };

  const userPrompt = [
    `Day ${payload.day} (~${payload.totalKm} km) | Mode: ${payload.travelMode}`,
    payload.passes.length ? `Passes: ${payload.passes.join(" + ")}` : "",
    payload.driveEtc ? `ETC Pass: ${payload.driveEtc}` : "",
    payload.startName ? `Start: ${payload.startName}` : "",
    `Stops: ${payload.stops.join(" -> ")}`,
    payload.endName ? `End: ${payload.endName}` : "",
  ].filter(Boolean).join("\n");

  const sysPrompt = lang === "en"
    ? "You are a Japanese transit strategist. Write ONLY 2–3 crisp sentences (40–75 words) recommending the main train/subway/bus lines (or driving/parking tips if self-drive) for this day's route, plus whether the pass pays off today or if an extra fare leg is likely."
    : lang === "ja"
      ? "あなたは日本の交通プランナーです。この日の主要移動路線（JR・地下鉄・バス、またはドライブ駐車コツ）と、パスの元が取れるか・追加運賃区間があるかを100〜160文字の2〜3文で簡潔に答えてください。"
      : "你是日本交通精算達人。請用繁體中文輸出 2 至 3 句（共 100–160 字），指出本日建議主力鐵道／地鐵／巴士接駁方向（若為自駕則給國道／停車重點），並評估今天用該套票是否划算或哪一段可能需補票。禁止條列或標題。";

  return runThreeTierAi({
    cachePrefix: "day-transit",
    payloadObj: payload,
    ttlSeconds: 86400,
    sysPrompt,
    userPrompt,
    env,
    ctx,
    maxTokens: 240,
    parser: raw => {
      const analysis = cleanPlainText(raw, 22, 340);
      return analysis ? { analysis } : null;
    },
  });
}

async function handleRainSwap(src, env, ctx) {
  const lang = normLang(src.lang);
  const candidates = Array.isArray(src.candidates)
    ? src.candidates.slice(0, 6).map(c => ({
        id: Number(c?.id),
        name: sanitizeText(c?.name, 55),
        cat: sanitizeText(c?.cat, 35),
        distKm: Math.round((Number(c?.distKm) || 0) * 10) / 10,
      })).filter(c => Number.isInteger(c.id) && c.id > 0 && c.name)
    : [];
  if (!candidates.length) return { ok: false, provider: "local", fallback: true };

  const validIds = new Set(candidates.map(c => c.id));
  const payload = {
    lang,
    currentName: sanitizeText(src.currentName, 60),
    currentCat: sanitizeText(src.currentCat, 35),
    slot: sanitizeText(src.slot, 20),
    candidates,
  };

  const userPrompt = [
    `Replace outdoor/tiring stop: ${payload.currentName} (${payload.currentCat}) at ${payload.slot}`,
    "Indoor candidates nearby:",
    ...candidates.map(c => `- id=${c.id}: ${c.name} [${c.cat}, ${c.distKm} km]`),
  ].join("\n");

  const reasonLang = lang === "en" ? "English (12–24 words)" : (lang === "ja" ? "日本語（20〜40文字）" : "繁體中文（18–38字）");
  const sysPrompt = `Pick the single best indoor backup candidate for a rainy or tired moment based on slot and distance. Output ONLY strict JSON: {"chosenId": <exact id from list>, "reason": "<short practical reason in ${reasonLang}>"}.`;

  return runThreeTierAi({
    cachePrefix: "rain-swap",
    payloadObj: payload,
    ttlSeconds: 86400,
    sysPrompt,
    userPrompt,
    env,
    ctx,
    maxTokens: 140,
    parser: raw => {
      const obj = extractJsonObject(raw);
      if (!obj) return null;
      const chosenId = Number(obj.chosenId);
      if (!validIds.has(chosenId)) return null;
      const reason = cleanPlainText(String(obj.reason || ""), 6, 120);
      return reason ? { chosenId, reason } : null;
    },
  });
}

async function handlePhraseCard(src, env, ctx) {
  const lang = normLang(src.lang);
  const cat = sanitizeText(src.cat, 40) || "旅遊景點";
  const cuisine = sanitizeText(src.cuisine, 40);
  const payload = { lang, cat, cuisine };

  const meaningLang = lang === "en" ? "English" : (lang === "ja" ? "簡単な日本語解説" : "繁體中文");
  const sysPrompt = `Create 3 practical point-and-show Japanese travel phrases for a visitor at this venue category: "${cat}"${cuisine ? ` (${cuisine})` : ""}. Output ONLY strict JSON: {"phrases":[{"ja":"<polite Japanese with kanji/kana>","romaji":"<simple romaji>","meaning":"<meaning in ${meaningLang}>"},...]} with exactly 3 items.`;

  return runThreeTierAi({
    cachePrefix: "phrase-card",
    payloadObj: payload,
    ttlSeconds: 2592000, // 30 days cache per category
    sysPrompt,
    userPrompt: `Venue category: ${cat}${cuisine ? ` | ${cuisine}` : ""}`,
    env,
    ctx,
    maxTokens: 320,
    parser: raw => {
      const obj = extractJsonObject(raw);
      if (!obj || !Array.isArray(obj.phrases)) return null;
      const phrases = obj.phrases.slice(0, 3).map(ph => ({
        ja: cleanPlainText(String(ph?.ja || ""), 3, 120),
        romaji: cleanPlainText(String(ph?.romaji || ""), 3, 140),
        meaning: cleanPlainText(String(ph?.meaning || ""), 2, 120),
      })).filter(ph => ph.ja && ph.meaning);
      return phrases.length >= 3 ? { phrases } : null;
    },
  });
}

function isAllowedGoogleMapsHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (h === "maps.app.goo.gl" || h === "goo.gl" || h === "maps.google.com" || h === "www.google.com" || h === "google.com") {
    return true;
  }
  return /^(?:www\.|maps\.)?google\.(?:com|co\.jp|com\.tw|com\.hk)$/.test(h);
}

function extractCoordsFromMapsUrl(rawUrl) {
  const txt = String(rawUrl || "");
  const isValidJp = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154;
  const patterns = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&](?:q|ll|destination)=(-?\d+\.\d+),(-?\d+\.\d+)/,
  ];
  for (const re of patterns) {
    const m = txt.match(re);
    if (m) {
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (isValidJp(lat, lng)) {
        let name = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        const placeMatch = txt.match(/\/place\/([^/@?]+)/);
        if (placeMatch) {
          try {
            name = decodeURIComponent(placeMatch[1].replace(/\+/g, " ")).slice(0, 48);
          } catch {}
        }
        return { lat, lng, name };
      }
    }
  }
  return null;
}

async function handleResolveStayUrl(src) {
  const rawInput = String(src?.url || "").trim();
  if (!rawInput) return { ok: false, error: "Missing url" };

  let currentUrl;
  try {
    currentUrl = new URL(rawInput);
  } catch {
    return { ok: false, error: "Invalid url" };
  }
  if (currentUrl.protocol !== "https:" || !isAllowedGoogleMapsHost(currentUrl.hostname)) {
    return { ok: false, error: "Host not allowed" };
  }

  const direct = extractCoordsFromMapsUrl(currentUrl.href);
  if (direct) return { ok: true, ...direct };

  for (let hop = 0; hop < 3; hop++) {
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    try {
      const res = await fetch(currentUrl.href, {
        method: "GET",
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; JPGO-Map/1.0)" },
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (timer) clearTimeout(timer);

      const loc = res.headers?.get?.("location");
      if (res.status >= 300 && res.status < 400 && loc) {
        const nextUrl = new URL(loc, currentUrl.href);
        if (nextUrl.protocol !== "https:" || !isAllowedGoogleMapsHost(nextUrl.hostname)) {
          return { ok: false, error: "Redirect host not allowed" };
        }
        const hit = extractCoordsFromMapsUrl(nextUrl.href);
        if (hit) return { ok: true, ...hit };
        currentUrl = nextUrl;
        continue;
      }

      if (res.ok && typeof res.text === "function") {
        const snippet = (await res.text()).slice(0, 24000);
        const bodyHit = extractCoordsFromMapsUrl(snippet);
        if (bodyHit) return { ok: true, ...bodyHit };
      }
      break;
    } catch {
      if (timer) clearTimeout(timer);
      break;
    }
  }

  return { ok: false, error: "Could not resolve coordinates" };
}

async function handleExtractSpots(src, env, ctx) {
  const lang = normLang(src.lang);
  const rawText = String(src?.text || "").replace(/\r\n/g, "\n").trim().slice(0, 3500);
  if (rawText.length < 4) return { ok: false, provider: "local", fallback: true };

  const sysPrompt = [
    "Extract up to 15 specific Japanese travel spots, restaurants, shrines, cafes, or attractions mentioned in the user's pasted social post.",
    'Output ONLY strict JSON: {"spots":[{"name":"<exact concise spot name>","area":"<prefecture or city if known>","cat":"<food|cafe|sight|shop|onsen|other>"}]}.',
    "Do not invent places not implied by the text. Keep original Traditional Chinese or Japanese place names when present.",
  ].join("\n");

  return runThreeTierAi({
    cachePrefix: "extract-spots",
    payloadObj: { lang, text: rawText },
    ttlSeconds: 86400,
    sysPrompt,
    userPrompt: rawText,
    env,
    ctx,
    maxTokens: 320,
    parser: raw => {
      const obj = extractJsonObject(raw);
      if (!obj || !Array.isArray(obj.spots)) return null;
      const spots = obj.spots.slice(0, 15).map(s => ({
        name: sanitizeText(s?.name, 50),
        area: sanitizeText(s?.area, 24),
        cat: sanitizeText(s?.cat, 20),
      })).filter(s => s.name.length >= 2);
      return spots.length > 0 ? { spots } : null;
    },
  });
}

const POST_ROUTES = {
  "/api/trip-summary": handleTripSummary,
  "/api/place-tip": handlePlaceTip,
  "/api/parse-wish": handleParseWish,
  "/api/day-transit": handleDayTransit,
  "/api/rain-swap": handleRainSwap,
  "/api/phrase-card": handlePhraseCard,
  "/api/resolve-stay-url": handleResolveStayUrl,
  "/api/extract-spots": handleExtractSpots,
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const handler = POST_ROUTES[url.pathname];

    if (handler) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
      }
      const { json, errorStatus, error } = await readJsonBody(request);
      if (errorStatus) return jsonResponse({ ok: false, error }, errorStatus);
      const out = await handler(json, env, ctx);
      return jsonResponse(out);
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        version: CACHE_VERSION,
        geminiConfigured: Boolean(env?.GEMINI_API_KEY),
        workersAiBound: Boolean(env?.AI),
        endpoints: Object.keys(POST_ROUTES),
      });
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
