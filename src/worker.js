import { SEO_PREFS, SEO_CATS, SEO_COMBOS, SEO_ANIME, SEO_PASSES, SEO_TOTAL_PLACES } from "./seo_catalog.js";

// Optional future bindings/secrets (safe zero-key fallbacks active by default):
// - KV namespace binding "JPGO_KV" (#23 webcal:// live calendar subscription feed)
// - Worker secret "GITHUB_REPORT_TOKEN" (#39 automatic GitHub Issue creation for spot reports)
// - Optional var "GITHUB_REPO" (default: "JOHN-261204/jpgo-japan-map")
const CACHE_VERSION = "v58";
const MAX_BODY_BYTES = 20000;
const MAX_CAL_BODY_BYTES = 65536;
const MAX_MENU_BODY_BYTES = 260000;
const DEFAULT_GITHUB_REPO = "JOHN-261204/jpgo-japan-map";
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
  if (val === "en" || val === "ja" || val === "ko" || val === "zh-CN") return val;
  return "zh";
}

function escHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}

function randomShortToken(len = 10) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < len; i++) out += alphabet[buf[i] % alphabet.length];
  return out;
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

async function readJsonBody(request, maxBytes = MAX_BODY_BYTES) {
  const clHeader = Number(request.headers.get("content-length") || 0);
  if (clHeader > maxBytes) return { errorStatus: 413, error: "Payload too large" };
  const rawText = await request.text();
  if (rawText.length > maxBytes) return { errorStatus: 413, error: "Payload too large" };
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
      : lang === "ko"
        ? "당신은 감각적인 일본 여행 매거진 에디터입니다. 공항/숙소 동선, 패스 또는 렌터카 장점, 대표 명소 2~3곳을 자연스럽게 담아 한국어 2~3문장(90~160자)으로만 작성하세요. 글머리 기호나 제목은 금지합니다."
        : lang === "zh-CN"
          ? "你是精炼的日本旅游杂志编辑。请用简体中文输出 2 至 3 句（总长 110–175 字）有画面感的游玩概念简介，自然带出起讫机场、住宿流线、套票／自驾优势与 2–3 个亮点景点美食。禁止条列符号或标题前缀。"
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
      : lang === "ko"
        ? "당신은 일본 현지 여행 고수입니다. 대표 메뉴/볼거리와 웨이팅 회피 또는 추천 시간대 팁을 한국어 1~2문장(50~95자)으로만 작성하세요. 글머리 기호나 마크다운 금지."
        : lang === "zh-CN"
          ? "你是内行的日本旅人。请用简体中文输出 1 至 2 句（共 60–105 字）实用攻略：点出最值得点／看的一项招牌特色＋一个避开排队或最佳造访时段提醒。禁止条列与标题。"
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
      : lang === "ko"
        ? "당신은 일본 교통 전략가입니다. 오늘 이동의 핵심 철도/지하철/버스 노선(렌터카라면 도로/주차 팁)과 패스 본전 여부·추가 요금 구간을 한국어 2~3문장(80~140자)으로 간결히 답하세요."
        : lang === "zh-CN"
          ? "你是日本交通精算达人。请用简体中文输出 2 至 3 句（共 100–160 字），指出本日建议主力铁道／地铁／巴士接驳方向（若为自驾则给国道／停车重点），并评估今天用该套票是否划算或哪一段可能需补票。禁止条列或标题。"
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

  const reasonLang = lang === "en" ? "English (12–24 words)" : lang === "ja" ? "日本語（20〜40文字）" : lang === "ko" ? "한국어(18~36자)" : lang === "zh-CN" ? "简体中文（18–38字）" : "繁體中文（18–38字）";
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

  const meaningLang = lang === "en" ? "English" : lang === "ja" ? "簡単な日本語解説" : lang === "ko" ? "한국어" : lang === "zh-CN" ? "简体中文" : "繁體中文";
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
  if (
    currentUrl.protocol !== "https:" ||
    currentUrl.username ||
    currentUrl.password ||
    (currentUrl.port && currentUrl.port !== "443") ||
    !isAllowedGoogleMapsHost(currentUrl.hostname)
  ) {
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
        if (
          nextUrl.protocol !== "https:" ||
          nextUrl.username ||
          nextUrl.password ||
          (nextUrl.port && nextUrl.port !== "443") ||
          !isAllowedGoogleMapsHost(nextUrl.hostname)
        ) {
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

// ============================================================
// #23 Webcal Live Calendar Feed (KV-ready + Stateless Fallback)
// ============================================================
async function handleCalendarFeed(src, env, _ctx, request) {
  const title = sanitizeText(src?.title, 80) || "JPGO Japan Trip";
  const icsText = String(src?.icsText || "").trim();
  if (!icsText.startsWith("BEGIN:VCALENDAR") || !icsText.includes("END:VCALENDAR")) {
    return { ok: false, error: "Invalid iCalendar payload" };
  }
  const hasKv = Boolean(env?.JPGO_KV && typeof env.JPGO_KV.put === "function");
  if (!hasKv) {
    return {
      ok: true,
      mode: "stateless",
      kvConfigured: false,
      fallbackAction: "download_ics",
      message: "JPGO_KV is not bound yet; use direct .ics download or bind JPGO_KV in wrangler.jsonc to enable webcal:// live subscriptions.",
    };
  }
  const id = randomShortToken(10);
  await env.JPGO_KV.put(`cal:${id}`, `${icsText}\r\n`, {
    expirationTtl: 15552000, // 180 days
    metadata: { title, createdAt: new Date().toISOString() },
  });
  const origin = new URL(request.url).origin;
  const feedUrl = `${origin}/cal/${id}.ics`;
  const webcalUrl = feedUrl.replace(/^https?:\/\//i, "webcal://");
  return { ok: true, mode: "kv", kvConfigured: true, id, feedUrl, webcalUrl };
}

const VALID_REPORT_REASONS = {
  closed: "已歇業／永久關閉",
  hours: "營業時間有誤",
  moved: "地址或座標搬遷",
  wrong_cat: "分類錯誤",
  other: "其他問題",
};

async function createGitHubIssueOrPrefill({ env, repo, title, body, label, prefillUrl, logEvent }) {
  if (env?.GITHUB_REPORT_TOKEN) {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
        method: "POST",
        headers: {
          "User-Agent": `JPGO-Japan-Map/${CACHE_VERSION}`,
          Authorization: `Bearer ${env.GITHUB_REPORT_TOKEN}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title, body, labels: [label] }),
      });
      if (res.ok) {
        const data = await res.json();
        return {
          ok: true,
          mode: "github_api",
          tokenConfigured: true,
          issueUrl: data?.html_url || prefillUrl,
          issueNumber: data?.number || null,
        };
      }
      console.error(JSON.stringify({ event: logEvent, status: res.status }));
    } catch (err) {
      console.error(JSON.stringify({ event: logEvent, error: String(err?.message || err) }));
    }
  }

  return {
    ok: true,
    mode: "github_prefill",
    tokenConfigured: Boolean(env?.GITHUB_REPORT_TOKEN),
    issueUrl: prefillUrl,
    issueTitle: title,
    issueBody: body,
  };
}

async function handleReportSpot(src, env) {
  if (src?.website_hp) return { ok: true, mode: "ignored", tokenConfigured: false };
  const placeId = Number(src?.placeId) || 0;
  const placeTitle = sanitizeText(src?.placeTitle, 80);
  const pref = sanitizeText(src?.pref, 24);
  const reasonKey = src?.reason in VALID_REPORT_REASONS ? src.reason : "other";
  const reasonLabel = VALID_REPORT_REASONS[reasonKey];
  const detail = sanitizeText(src?.detail, 400);
  const mapsUrl = /^https:\/\//i.test(String(src?.mapsUrl || "")) ? String(src.mapsUrl).slice(0, 300) : "";
  if (!placeTitle) return { ok: false, error: "Missing placeTitle" };

  const repo = String(env?.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim() || DEFAULT_GITHUB_REPO;
  const issueTitle = `[景點回報] ${placeTitle} (${reasonLabel})`;
  const issueBody = [
    `- **ID**: \`${placeId || "N/A"}\``,
    `- **名稱**: ${placeTitle}`,
    `- **地區**: ${pref || "N/A"}`,
    `- **問題類型**: ${reasonLabel}`,
    detail ? `- **補充說明**: ${detail}` : "",
    mapsUrl ? `- **Google Maps**: ${mapsUrl}` : "",
    "",
    "<sub>Submitted via JPGO v44 Spot Report</sub>",
  ].filter(Boolean).join("\n");

  const prefillUrl = `https://github.com/${repo}/issues/new?title=${encodeURIComponent(issueTitle)}&body=${encodeURIComponent(issueBody)}`;

  return createGitHubIssueOrPrefill({
    env,
    repo,
    title: issueTitle,
    body: issueBody,
    label: "spot-report",
    prefillUrl,
    logEvent: "report_spot_github_err",
  });
}

const RATE_LIMIT_MAP = new Map();
const RATE_LIMIT_MAX_KEYS = 2000;

function getClientIp(request) {
  return String(request?.headers?.get?.("CF-Connecting-IP") || request?.headers?.get?.("X-Forwarded-For") || "anon").split(",")[0].trim().slice(0, 64) || "anon";
}

async function checkRateLimit(request, env, bucket, limit10m, limit1h) {
  const ip = getClientIp(request);
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  let arr = RATE_LIMIT_MAP.get(key) || [];
  arr = arr.filter(ts => now - ts < 3600000);
  const c10m = arr.filter(ts => now - ts < 600000).length;
  if (c10m >= limit10m || arr.length >= limit1h) {
    RATE_LIMIT_MAP.set(key, arr);
    return { ok: false, ip };
  }
  arr.push(now);
  if (RATE_LIMIT_MAP.size > RATE_LIMIT_MAX_KEYS && !RATE_LIMIT_MAP.has(key)) {
    const firstKey = RATE_LIMIT_MAP.keys().next().value;
    if (firstKey !== undefined) RATE_LIMIT_MAP.delete(firstKey);
  }
  RATE_LIMIT_MAP.set(key, arr);

  if (env?.JPGO_KV && typeof env.JPGO_KV.get === "function" && typeof env.JPGO_KV.put === "function") {
    try {
      const hourBucket = Math.floor(now / 3600000);
      const kvKey = `rl:${bucket}:${ip}:${hourBucket}`;
      const cur = Number(await env.JPGO_KV.get(kvKey) || 0) || 0;
      if (cur >= limit1h) return { ok: false, ip };
      await env.JPGO_KV.put(kvKey, String(cur + 1), { expirationTtl: 3900 });
    } catch {}
  }
  return { ok: true, ip };
}

async function verifyTurnstileIfConfigured(token, ip, env) {
  const secret = String(env?.TURNSTILE_SECRET_KEY || "").trim();
  if (!secret) return { ok: true, checked: false };
  const tok = String(token || "").trim();
  if (!tok) return { ok: false, checked: true, error: "Turnstile verification required" };
  try {
    const body = new URLSearchParams({ secret, response: tok, remoteip: ip || "" });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const data = await res.json();
    return { ok: Boolean(data?.success), checked: true, error: data?.success ? "" : "Turnstile check failed" };
  } catch {
    return { ok: false, checked: true, error: "Turnstile verification error" };
  }
}

// ============================================================
// 📍 Phase 1: Community Spot Submission (Shared GITHUB_REPORT_TOKEN + Prefill Fallback)
// ============================================================
async function handleSubmitSpot(src, env, _ctx, request) {
  if (src?.website_hp) return { ok: true, mode: "ignored", tokenConfigured: false }; // Honeypot
  const rl = await checkRateLimit(request, env, "submit-spot", 5, 15);
  if (!rl.ok) {
    return { ok: false, rateLimited: true, error: "Too many submissions, please try again later.", _status: 429 };
  }
  const ts = await verifyTurnstileIfConfigured(src?.turnstileToken, rl.ip, env);
  if (!ts.ok) {
    return { ok: false, error: ts.error || "Verification failed", _status: 403 };
  }

  const title = sanitizeText(src?.title, 80);
  const ja = sanitizeText(src?.ja, 80);
  const pref = sanitizeText(src?.pref, 24);
  const cat = sanitizeText(src?.cat, 40) || "自然風景・公園・展望";
  const note = sanitizeText(src?.note, 260);
  const lat = Number(src?.lat);
  const lng = Number(src?.lng);
  if (!title) return { ok: false, error: "Missing spot title", _status: 400 };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 20 || lat > 46 || lng < 122 || lng > 154) {
    return { ok: false, error: "Coordinates must be inside Japan (lat 20–46, lng 122–154).", _status: 400 };
  }

  const rawUrl = String(src?.url || "").trim();
  const safeUrl = /^https?:\/\//i.test(rawUrl)
    ? rawUrl.slice(0, 350)
    : `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
  const rawContributor = sanitizeText(src?.contributor, 32);
  const rawHandle = sanitizeText(src?.contributorHandle, 40).replace(/^@+/, "");
  const contributorLabel = rawHandle ? `@${rawHandle}` : rawContributor;

  const payload = {
    title,
    ja,
    pref,
    cat,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    url: safeUrl,
    note,
    by: contributorLabel,
  };

  const repo = String(env?.GITHUB_REPO || DEFAULT_GITHUB_REPO).trim() || DEFAULT_GITHUB_REPO;
  const issueTitle = `[Spot Submission] ${title}${pref ? ` (${pref})` : ""}`;
  const issueBody = [
    `- **名稱**: ${title}`,
    ja ? `- **日文名稱**: ${ja}` : "",
    `- **地區**: ${pref || "未指定"}`,
    `- **分類**: ${cat}`,
    `- **座標**: \`${payload.lat}, ${payload.lng}\``,
    `- **Google Maps**: ${safeUrl}`,
    note ? `- **推薦理由**: ${note}` : "",
    contributorLabel ? `- **推薦旅人**: ${contributorLabel}` : "",
    "",
    "```json",
    JSON.stringify(payload, null, 2),
    "```",
    "",
    "<sub>Submitted via JPGO v48 Spot Submission (label `approved` to merge via `scripts/merge_submissions.mjs`)</sub>",
  ].filter(Boolean).join("\n");

  const prefillUrl = `https://github.com/${repo}/issues/new?title=${encodeURIComponent(issueTitle)}&body=${encodeURIComponent(issueBody)}&labels=spot-submission`;

  return createGitHubIssueOrPrefill({
    env,
    repo,
    title: issueTitle,
    body: issueBody,
    label: "spot-submission",
    prefillUrl,
    logEvent: "submit_spot_github_err",
  });
}

async function readPlazaIndex(env) {
  if (!env?.JPGO_KV || typeof env.JPGO_KV.get !== "function") return null;
  try {
    const raw = await env.JPGO_KV.get("plaza:index");
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function handlePlazaPublish(src, env, _ctx, request) {
  if (src?.website_hp) return { ok: true, mode: "ignored", kvConfigured: Boolean(env?.JPGO_KV) };
  const rl = await checkRateLimit(request, env, "plaza-publish", 3, 10);
  if (!rl.ok) {
    return { ok: false, rateLimited: true, error: "Too many plaza posts, please try again later.", _status: 429 };
  }
  const ts = await verifyTurnstileIfConfigured(src?.turnstileToken, rl.ip, env);
  if (!ts.ok) return { ok: false, error: ts.error || "Verification failed", _status: 403 };

  const title = sanitizeText(src?.title, 60);
  const days = Array.isArray(src?.days) ? src.days : [];
  const validDays = days.slice(0, 15).map(d => Array.isArray(d) ? d.map(Number).filter(Number.isFinite).slice(0, 40) : []).filter(d => d.length > 0);
  const pref = sanitizeText(src?.pref, 24);
  const pace = Math.max(1, Math.min(30, Number(src?.pace) || 6));
  const author = sanitizeText(src?.author, 32) || "旅人";
  const shareQuery = String(src?.shareQuery || "").trim().slice(0, 1800);
  if (!title || validDays.length === 0) {
    return { ok: false, error: "Missing title or itinerary days", _status: 400 };
  }

  if (!env?.JPGO_KV || typeof env.JPGO_KV.put !== "function") {
    return {
      ok: true,
      mode: "share_url_fallback",
      kvConfigured: false,
      message: "JPGO_KV not bound yet; share via direct itinerary URL or submit as a template.",
    };
  }

  const id = `plz_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const item = {
    id,
    title,
    pref,
    dayCount: validDays.length,
    stopCount: validDays.reduce((s, d) => s + d.length, 0),
    pace,
    author,
    shareQuery,
    likes: 0,
    reports: 0,
    createdAt: new Date().toISOString(),
  };
  const list = (await readPlazaIndex(env)) || [];
  const updated = [item, ...list].slice(0, 80);
  await env.JPGO_KV.put("plaza:index", JSON.stringify(updated));
  return { ok: true, mode: "kv", kvConfigured: true, item };
}

async function handlePlazaVote(src, env, _ctx, request) {
  const rl = await checkRateLimit(request, env, "plaza-vote", 20, 60);
  if (!rl.ok) return { ok: false, rateLimited: true, error: "Too many votes", _status: 429 };
  const id = sanitizeText(src?.id, 40);
  const action = src?.action === "report" ? "report" : src?.action === "like" ? "like" : "";
  if (!id || !action) return { ok: false, error: "Invalid vote request", _status: 400 };
  if (!env?.JPGO_KV || typeof env.JPGO_KV.put !== "function") {
    return { ok: false, kvConfigured: false, error: "JPGO_KV not configured yet", _status: 503 };
  }
  const list = (await readPlazaIndex(env)) || [];
  const hit = list.find(x => x && x.id === id);
  if (!hit) return { ok: false, error: "Itinerary not found", _status: 404 };
  if (action === "like") hit.likes = (Number(hit.likes) || 0) + 1;
  else hit.reports = (Number(hit.reports) || 0) + 1;
  await env.JPGO_KV.put("plaza:index", JSON.stringify(list));
  return { ok: true, kvConfigured: true, id, likes: hit.likes, reports: hit.reports, hidden: hit.reports >= 3 };
}

// ============================================================
// #36 Dynamic SSR SEO Landing Pages + sitemap.xml + robots.txt
// ============================================================
function renderSeoShell({ title, desc, canonical, jsonLd, bodyHtml, ogImage }) {
  const origin = (() => { try { return new URL(canonical).origin; } catch { return ""; } })();
  const imgUrl = ogImage || (origin ? `${origin}/og/default.png` : "");
  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escHtml(title)}</title>
  <meta name="description" content="${escHtml(desc)}" />
  <link rel="canonical" href="${escHtml(canonical)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escHtml(title)}" />
  <meta property="og:description" content="${escHtml(desc)}" />
  <meta property="og:url" content="${escHtml(canonical)}" />
  ${imgUrl ? `<meta property="og:image" content="${escHtml(imgUrl)}" />\n  <meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />\n  <meta name="twitter:card" content="summary_large_image" />\n  <meta name="twitter:image" content="${escHtml(imgUrl)}" />` : ""}
  ${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : ""}
  <style>
    body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC",sans-serif;background:#f8fafc;color:#0f172a;line-height:1.55;}
    header{background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;padding:24px 18px;}
    header .wrap,main{max-width:920px;margin:0 auto;}
    main{padding:18px;}
    a{color:#0284c7;text-decoration:none;}
    .cta{display:inline-block;margin-top:12px;background:#fff;color:#0369a1;font-weight:800;padding:10px 18px;border-radius:999px;box-shadow:0 4px 14px rgba(0,0,0,.15);}
    .crumb{font-size:13px;opacity:.9;margin-bottom:8px;}
    .crumb a{color:#e0f2fe;}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin:14px 0;}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:13px;box-shadow:0 1px 3px rgba(15,23,42,.04);}
    .card h3{margin:0 0 4px;font-size:16px;}
    .meta{font-size:12px;color:#475569;margin-bottom:6px;}
    .pills{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0;}
    .pill{background:#fff;border:1px solid #cbd5e1;border-radius:999px;padding:4px 11px;font-size:13px;font-weight:600;}
    footer{margin-top:28px;padding:16px 0;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;}
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`;
}

function renderSeoSpotCards(spots) {
  return `<div class="grid">${spots.map(s => {
    const mapUrl = s.u || `https://www.google.com/maps/search/?api=1&query=${s.la},${s.ln}`;
    return `<article class="card">
      <h3>${escHtml(s.t)}</h3>
      ${s.ja && s.ja !== s.t ? `<div class="meta">${escHtml(s.ja)}</div>` : ""}
      <div class="meta">${s.cu ? `🍴 ${escHtml(s.cu)} · ` : ""}${s.oh ? `🕒 ${escHtml(s.oh.slice(0, 48))}` : `${s.la.toFixed(4)}, ${s.ln.toFixed(4)}`}</div>
      <div style="display:flex;gap:10px;font-size:12.5px;font-weight:700;">
        <a href="/?spot=${encodeURIComponent(String(s.id))}">📍 在地圖查看</a>
        <a href="${escHtml(mapUrl)}" target="_blank" rel="noopener noreferrer">🧭 Google Maps ↗</a>
      </div>
    </article>`;
  }).join("")}</div>`;
}

function seoHtmlResponse(html) {
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
      "Vary": "Accept-Encoding",
    },
  });
}

function handleSeoRoute(pathname, origin) {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/robots.txt") {
    return new Response(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
    });
  }

  if (clean === "/sitemap.xml") {
    const urls = [`${origin}/`, `${origin}/guide`];
    Object.keys(SEO_PREFS).forEach(slug => urls.push(`${origin}/${slug}`));
    Object.keys(SEO_COMBOS).forEach(key => urls.push(`${origin}/${key}`));
    Object.keys(SEO_ANIME).forEach(slug => urls.push(`${origin}/guide/anime/${slug}`));
    Object.keys(SEO_PASSES).forEach(id => urls.push(`${origin}/guide/pass/${id}`));
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${escHtml(u)}</loc></url>`).join("\n")}\n</urlset>\n`;
    return new Response(xml, {
      status: 200,
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  }

  if (clean === "/guide") {
    const prefLinks = Object.values(SEO_PREFS).map(pr => `<a class="pill" href="/${pr.slug}">${escHtml(pr.zh)} (${pr.count})</a>`).join("");
    const animeLinks = Object.values(SEO_ANIME).map(w => `<a class="pill" href="/guide/anime/${w.slug}">🎌 ${escHtml(w.title)} (${w.points.length})</a>`).join("");
    const passLinks = Object.values(SEO_PASSES).map(ps => `<a class="pill" href="/guide/pass/${ps.id}">🎫 ${escHtml(ps.nameZh)}</a>`).join("");
    const popularCombos = ["tokyo/ramen", "kyoto/temple", "osaka/yakiniku", "hokkaido/sushi", "fukuoka/ramen", "kyoto/cafe", "okinawa/nature", "tokyo/shopping"]
      .filter(k => SEO_COMBOS[k])
      .map(k => {
        const [ps, cs] = k.split("/");
        return `<a class="pill" href="/${k}">${SEO_CATS[cs].icon} ${escHtml(SEO_PREFS[ps].zh)} ${escHtml(SEO_CATS[cs].zh)} (${SEO_COMBOS[k].count})</a>`;
      }).join("");
    const html = renderSeoShell({
      title: `全日本 47 都道府縣景點美食・動漫聖地・套票攻略索引｜JPGO 日本玩爆地圖`,
      desc: `收錄全日本 47 都道府縣共 ${SEO_TOTAL_PLACES} 個精選景點、${Object.keys(SEO_ANIME).length} 部動漫聖地巡禮與 ${Object.keys(SEO_PASSES).length} 款日本交通套票，一鍵開啟互動地圖與免費自動排程。`,
      canonical: `${origin}/guide`,
      ogImage: `${origin}/og/default.png`,
      jsonLd: { "@context": "https://schema.org", "@type": "CollectionPage", name: "JPGO Japan 47 Prefectures, Anime & Passes Guide", url: `${origin}/guide` },
      bodyHtml: `<header><div class="wrap"><div class="crumb"><a href="/">JPGO 日本玩爆地圖</a> / 全日本攻略索引</div><h1>🇯🇵 全日本 47 都道府縣攻略索引</h1><p>收錄 ${SEO_TOTAL_PLACES.toLocaleString()} 個精選景點美食、${Object.keys(SEO_COMBOS).length} 個主題專頁、${Object.keys(SEO_ANIME).length} 部動漫聖地與 ${Object.keys(SEO_PASSES).length} 款交通套票，免登入一鍵排行程。</p><a class="cta" href="/">🗺️ 開啟互動地圖 →</a></div></header><main><h2>🔥 熱門主題直達</h2><div class="pills">${popularCombos}</div><h2>🗾 依都道府縣瀏覽</h2><div class="pills">${prefLinks}</div><h2>🎌 ${Object.keys(SEO_ANIME).length} 部動漫聖地巡禮專頁</h2><div class="pills">${animeLinks}</div><h2>🎫 ${Object.keys(SEO_PASSES).length} 款日本交通套票攻略專頁</h2><div class="pills">${passLinks}</div><footer>JPGO｜日本玩爆地圖 · 資料來源：© OpenStreetMap contributors / Wikimedia Commons</footer></main>`,
    });
    return seoHtmlResponse(html);
  }

  const parts = clean.slice(1).split("/");
  if (parts.length === 3 && parts[0] === "guide" && parts[1] === "anime" && SEO_ANIME[parts[2]]) {
    const w = SEO_ANIME[parts[2]];
    const canonical = `${origin}/guide/anime/${w.slug}`;
    const cardsHtml = `<div class="grid">${w.points.map((pt, i) => {
      const mUrl = `https://www.google.com/maps/search/?api=1&query=${pt.la},${pt.ln}`;
      return `<article class="card"><h3>${i + 1}. ${escHtml(pt.cn)}</h3>${pt.name && pt.name !== pt.cn ? `<div class="meta">${escHtml(pt.name)}</div>` : ""}<div class="meta">${pt.ep ? `📺 ${escHtml(pt.ep)} · ` : ""}${escHtml(pt.scene)}</div><div style="display:flex;gap:10px;font-size:12.5px;font-weight:700;"><a href="/?anime=${encodeURIComponent(String(w.id))}">📍 在地圖查看</a><a href="${escHtml(mUrl)}" target="_blank" rel="noopener noreferrer">🧭 Google Maps ↗</a></div></article>`;
    }).join("")}</div>`;
    const otherAnime = Object.values(SEO_ANIME).filter(x => x.slug !== w.slug).slice(0, 12).map(x => `<a class="pill" href="/guide/anime/${x.slug}">🎌 ${escHtml(x.title)}</a>`).join("");
    const html = renderSeoShell({
      title: `《${w.title}》聖地巡禮地圖與景點清單（${w.points.length} 處）｜JPGO`,
      desc: `《${w.title}》（${w.jp}）日本聖地巡禮完整清單：涵蓋 ${w.area} 等 ${w.points.length} 個劇中取景地，附集數場景對照與一鍵混排美食路線。`,
      canonical,
      ogImage: `${origin}/og/default.png`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `${w.title} 聖地巡禮景點`,
        numberOfItems: w.points.length,
        itemListElement: w.points.map((pt, i) => ({ "@type": "ListItem", position: i + 1, name: pt.cn, url: canonical })),
      },
      bodyHtml: `<header><div class="wrap"><div class="crumb"><a href="/">JPGO</a> / <a href="/guide">攻略索引</a> / 動漫聖地 / ${escHtml(w.title)}</div><h1>🎌 《${escHtml(w.title)}》聖地巡禮攻略 (${w.points.length} 處)</h1><p>${escHtml(w.jp)} · 取景區域：${escHtml(w.area)} — 免登入一鍵在地圖疊加聖地與順路美食。</p><a class="cta" href="/?anime=${encodeURIComponent(String(w.id))}">🗺️ 在 JPGO 開啟聖地並自動排程 →</a></div></header><main><h2>📍 劇中取景地清單</h2>${cardsHtml}<h2>🔎 其他熱門動漫聖地</h2><div class="pills">${otherAnime}</div><footer><a href="/guide">← 返回攻略總索引</a></footer></main>`,
    });
    return seoHtmlResponse(html);
  }

  if (parts.length === 3 && parts[0] === "guide" && parts[1] === "pass" && SEO_PASSES[parts[2]]) {
    const ps = SEO_PASSES[parts[2]];
    const canonical = `${origin}/guide/pass/${ps.id}`;
    const priceItems = Object.entries(ps.prices || {}).sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([d, jpy]) => `<span class="pill">${escHtml(d)} 日券 · ¥${Number(jpy).toLocaleString()}</span>`).join("");
    const prefPills = (ps.prefs || []).map(pr => pr.slug ? `<a class="pill" href="/${pr.slug}">${escHtml(pr.zh)}</a>` : `<span class="pill">${escHtml(pr.zh)}</span>`).join("");
    const firstPrefSlug = ps.prefs?.find(x => x.slug)?.slug || "";
    const passOg = firstPrefSlug ? `${origin}/og/${firstPrefSlug}.png` : `${origin}/og/default.png`;
    const otherPasses = Object.values(SEO_PASSES).filter(x => x.id !== ps.id).slice(0, 12).map(x => `<a class="pill" href="/guide/pass/${x.id}">🎫 ${escHtml(x.nameZh)}</a>`).join("");
    const html = renderSeoShell({
      title: `${ps.nameZh} 攻略・票價與適用景點｜JPGO 日本玩爆地圖`,
      desc: `${ps.nameZh}（${ps.nameEn}）：${ps.noteZh}。支援誠實回本試算與一鍵自動規劃套票順路行程。`,
      canonical,
      ogImage: passOg,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: ps.nameZh,
        description: ps.noteZh,
        url: canonical,
      },
      bodyHtml: `<header><div class="wrap"><div class="crumb"><a href="/">JPGO</a> / <a href="/guide">攻略索引</a> / 交通套票 / ${escHtml(ps.nameZh)}</div><h1>🎫 ${escHtml(ps.nameZh)}</h1><p>${escHtml(ps.nameEn)} · ${escHtml(ps.nameJa)}</p><p>${escHtml(ps.noteZh)}</p><a class="cta" href="/?pass=${encodeURIComponent(ps.id)}">✨ 套用此券自動排行程 →</a>${ps.url ? ` <a class="cta" style="margin-left:8px;background:rgba(255,255,255,.18);color:#fff;" href="${escHtml(ps.url)}" target="_blank" rel="noopener noreferrer">官方詳情 ↗</a>` : ""}</div></header><main>${priceItems ? `<h2>💴 成人官方票價級距</h2><div class="pills">${priceItems}</div>` : ""}${prefPills ? `<h2>🗾 適用都道府縣</h2><div class="pills">${prefPills}</div>` : ""}<h2>⭐ 適用範圍精選代表景點</h2>${renderSeoSpotCards(ps.spots || [])}<h2>🔎 其他日本交通套票</h2><div class="pills">${otherPasses}</div><footer><a href="/guide">← 返回攻略總索引</a></footer></main>`,
    });
    return seoHtmlResponse(html);
  }

  if (parts.length === 1 && SEO_PREFS[parts[0]]) {
    const pr = SEO_PREFS[parts[0]];
    const catLinks = Object.values(SEO_CATS)
      .filter(c => SEO_COMBOS[`${pr.slug}/${c.slug}`])
      .map(c => `<a class="pill" href="/${pr.slug}/${c.slug}">${c.icon} ${escHtml(c.zh)} (${SEO_COMBOS[`${pr.slug}/${c.slug}`].count})</a>`).join("");
    const canonical = `${origin}/${pr.slug}`;
    const mapHref = `/?pref=${encodeURIComponent(pr.zh)}`;
    const html = renderSeoShell({
      title: `${pr.zh}精選景點美食地圖（${pr.count} 處）｜JPGO 日本玩爆地圖`,
      desc: `精選日本${pr.zh}（${pr.en} / ${pr.ja}）共 ${pr.count} 個必去景點、美食、咖啡與溫泉，支援免費套票回本試算與一鍵路線規劃。`,
      canonical,
      ogImage: `${origin}/og/${pr.slug}.png`,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `${pr.zh} 景點美食推薦`,
        numberOfItems: pr.topSpots.length,
        itemListElement: pr.topSpots.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.t, url: `${origin}/?spot=${s.id}` })),
      },
      bodyHtml: `<header><div class="wrap"><div class="crumb"><a href="/">JPGO</a> / <a href="/guide">攻略索引</a> / ${escHtml(pr.zh)}</div><h1>${escHtml(pr.zh)}｜精選景點美食推薦 (${pr.count} 處)</h1><p>${escHtml(pr.en)} · ${escHtml(pr.ja)} · ${escHtml(pr.ko)} — 免登入一鍵開啟互動地圖、自動排行程與匯出 .ics 行事曆。</p><a class="cta" href="${escHtml(mapHref)}">🗺️ 在 JPGO 互動地圖開啟並自動排程 →</a></div></header><main>${catLinks ? `<h2>🏷️ ${escHtml(pr.zh)}主題分類</h2><div class="pills">${catLinks}</div>` : ""}<h2>⭐ 精選代表地標</h2>${renderSeoSpotCards(pr.topSpots)}<footer><a href="/guide">← 返回全部 47 都道府縣攻略索引</a></footer></main>`,
    });
    return seoHtmlResponse(html);
  }

  if (parts.length === 2 && SEO_PREFS[parts[0]] && SEO_CATS[parts[1]] && SEO_COMBOS[`${parts[0]}/${parts[1]}`]) {
    const pr = SEO_PREFS[parts[0]];
    const cat = SEO_CATS[parts[1]];
    const combo = SEO_COMBOS[`${parts[0]}/${parts[1]}`];
    const canonical = `${origin}/${pr.slug}/${cat.slug}`;
    const mapHref = `/?pref=${encodeURIComponent(pr.zh)}&cat=${encodeURIComponent(cat.rawCat)}`;
    const otherCats = Object.values(SEO_CATS)
      .filter(c => c.slug !== cat.slug && SEO_COMBOS[`${pr.slug}/${c.slug}`])
      .map(c => `<a class="pill" href="/${pr.slug}/${c.slug}">${c.icon} ${escHtml(c.zh)}</a>`).join("");
    const html = renderSeoShell({
      title: `${pr.zh}${cat.zh}推薦（精選 ${combo.count} 間）｜JPGO 日本玩爆地圖`,
      desc: `收錄日本${pr.zh}${cat.zh}（${pr.en} ${cat.en}）共 ${combo.count} 處精選名單，附 Google Maps 座標、營業時間與一鍵自動順路排程。`,
      canonical,
      ogImage: `${origin}/og/${pr.slug}.png`,
      jsonLd: {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "JPGO", item: `${origin}/` },
              { "@type": "ListItem", position: 2, name: pr.zh, item: `${origin}/${pr.slug}` },
              { "@type": "ListItem", position: 3, name: cat.zh, item: canonical },
            ],
          },
          {
            "@type": "ItemList",
            name: `${pr.zh} ${cat.zh}`,
            numberOfItems: combo.spots.length,
            itemListElement: combo.spots.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.t, url: `${origin}/?spot=${s.id}` })),
          },
        ],
      },
      bodyHtml: `<header><div class="wrap"><div class="crumb"><a href="/">JPGO</a> / <a href="/guide">攻略索引</a> / <a href="/${pr.slug}">${escHtml(pr.zh)}</a> / ${escHtml(cat.zh)}</div><h1>${cat.icon} ${escHtml(pr.zh)}・${escHtml(cat.zh)}推薦 (${combo.count} 處)</h1><p>${escHtml(pr.en)} ${escHtml(cat.en)} · ${escHtml(pr.ja)} ${escHtml(cat.ja)} · ${escHtml(pr.ko)} ${escHtml(cat.ko)}</p><a class="cta" href="${escHtml(mapHref)}">🗺️ 在 JPGO 地圖篩選「${escHtml(pr.zh)} × ${escHtml(cat.zh)}」→</a></div></header><main><h2>⭐ 精選清單</h2>${renderSeoSpotCards(combo.spots)}${otherCats ? `<h2>🔎 瀏覽${escHtml(pr.zh)}其他分類</h2><div class="pills">${otherCats}</div>` : ""}<footer><a href="/${pr.slug}">← 返回${escHtml(pr.zh)}總覽</a> · <a href="/guide">全日本 47 縣索引</a></footer></main>`,
    });
    return seoHtmlResponse(html);
  }

  return null;
}

async function handleClientError(src, env, _ctx, request) {
  const rl = await checkRateLimit(request, env, "client-error", 10, 30);
  if (!rl.ok) {
    return { ok: false, rateLimited: true, _status: 429 };
  }
  const clean = {
    v: sanitizeText(src?.v, 8),
    kind: sanitizeText(src?.kind, 16) || "error",
    msg: sanitizeText(src?.msg, 200),
    src: sanitizeText(src?.src, 80),
    line: Number.isFinite(Number(src?.line)) ? Math.max(0, Math.round(Number(src.line))) : 0,
    col: Number.isFinite(Number(src?.col)) ? Math.max(0, Math.round(Number(src.col))) : 0,
    lang: sanitizeText(src?.lang, 8),
    path: sanitizeText(src?.path, 80),
    ua: sanitizeText(src?.ua, 120),
    ts: Date.now(),
  };
  console.error("[JPGO_CLIENT_ERROR]", JSON.stringify(clean));
  return { ok: true };
}

const MENU_IMAGE_DATA_URL_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]{16,}$/;

async function handleTranslateMenu(src, env, _ctx, request) {
  const rl = await checkRateLimit(request, env, "translate-menu", 6, 20);
  if (!rl.ok) {
    return { ok: false, rateLimited: true, error: "Too many requests, please try again later.", _status: 429 };
  }
  const lang = normLang(src?.lang);
  const rawImage = typeof src?.imageDataUrl === "string" ? src.imageDataUrl.trim() : "";
  const hasImage = rawImage.length > 0;
  if (hasImage && (rawImage.length > 240000 || !MENU_IMAGE_DATA_URL_RE.test(rawImage))) {
    return { ok: false, error: "Invalid menu image data URL", _status: 400 };
  }
  const menuText = sanitizeText(src?.menuText, 800);
  if (!hasImage && menuText.length < 1) {
    return { ok: false, error: "Invalid menu image or text", _status: 400 };
  }
  if (!env?.AI || typeof env.AI.run !== "function") {
    return { ok: false, provider: "local", fallback: true };
  }

  const targetLang = lang === "en" ? "English" : lang === "ja" ? "simple Japanese" : lang === "ko" ? "Korean" : lang === "zh-CN" ? "Simplified Chinese" : "Traditional Chinese";
  const sysPrompt = `You translate Japanese restaurant menus and ticket machines for travelers into ${targetLang}. Output ONLY strict JSON: {"summary":"<1-line overview>","items":[{"ja":"<original JP dish>","translated":"<localized name + short desc>","price":"<e.g. ¥980 or ''>","allergen":"<pork|beef|seafood|egg|spicy|none>"}]} with at most 12 items.`;
  const userPrompt = hasImage
    ? "Read the dishes and prices on this Japanese menu/ticket machine image and translate them."
    : `Translate these Japanese menu items:\n${menuText}`;

  const sanitizeOut = raw => {
    const obj = extractJsonObject(raw);
    if (!obj || !Array.isArray(obj.items)) return null;
    const VALID_ALLERGENS = new Set(["pork", "beef", "seafood", "egg", "spicy", "none"]);
    const items = obj.items.slice(0, 12).map(it => {
      const alg = String(it?.allergen || "none").toLowerCase().trim();
      return {
        ja: sanitizeText(it?.ja, 60),
        translated: sanitizeText(it?.translated, 90),
        price: sanitizeText(it?.price, 24),
        allergen: VALID_ALLERGENS.has(alg) ? alg : "none",
      };
    }).filter(it => it.ja || it.translated);
    if (!items.length) return null;
    return { summary: sanitizeText(obj.summary, 140), items };
  };

  const models = hasImage
    ? ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/meta/llama-3.2-11b-vision-instruct"]
    : ["@cf/meta/llama-4-scout-17b-16e-instruct", "@cf/google/gemma-4-26b-a4b-it"];

  for (const model of models) {
    try {
      let args;
      if (hasImage && model.includes("llama-3.2")) {
        args = {
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userPrompt },
          ],
          image: rawImage,
          max_tokens: 480,
        };
      } else if (hasImage) {
        args = {
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: [{ type: "text", text: userPrompt }, { type: "image_url", image_url: { url: rawImage } }] },
          ],
          max_tokens: 480,
        };
      } else {
        args = {
          messages: [
            { role: "system", content: sysPrompt },
            { role: "user", content: userPrompt },
          ],
          max_tokens: 480,
        };
      }
      const res = await env.AI.run(model, args);
      const parsed = sanitizeOut(extractWorkersAiRawText(res));
      if (parsed) return { ok: true, provider: "workers-ai", model, ...parsed };
    } catch (err) {
      console.error(JSON.stringify({ event: "translate_menu_err", model, error: String(err?.message || err) }));
    }
  }
  return { ok: false, provider: "local", fallback: true };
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
  "/api/calendar-feed": handleCalendarFeed,
  "/api/report-spot": handleReportSpot,
  "/api/submit-spot": handleSubmitSpot,
  "/api/plaza": handlePlazaPublish,
  "/api/plaza-vote": handlePlazaVote,
  "/api/client-error": handleClientError,
  "/api/translate-menu": handleTranslateMenu,
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const handler = POST_ROUTES[url.pathname];

    if (url.pathname === "/api/plaza" && request.method === "GET") {
      if (!env?.JPGO_KV || typeof env.JPGO_KV.get !== "function") {
        return jsonResponse({ ok: true, kvConfigured: false, items: [] }, 200, { "Cache-Control": "no-store" });
      }
      const prefFilter = sanitizeText(url.searchParams.get("pref"), 24);
      const daysFilter = Number(url.searchParams.get("days")) || 0;
      const list = (await readPlazaIndex(env)) || [];
      const items = list
        .filter(x => x && (Number(x.reports) || 0) < 3)
        .filter(x => !prefFilter || x.pref === prefFilter)
        .filter(x => !daysFilter || Number(x.dayCount) === daysFilter)
        .slice(0, 60);
      return jsonResponse({ ok: true, kvConfigured: true, items }, 200, { "Cache-Control": "public, max-age=60" });
    }

    if (handler) {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (request.method !== "POST") {
        return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
      }
      const maxBytes = url.pathname === "/api/calendar-feed"
        ? MAX_CAL_BODY_BYTES
        : (url.pathname === "/api/translate-menu" ? MAX_MENU_BODY_BYTES : MAX_BODY_BYTES);
      const { json, errorStatus, error } = await readJsonBody(request, maxBytes);
      if (errorStatus) return jsonResponse({ ok: false, error }, errorStatus);
      const out = await handler(json, env, ctx, request);
      const status = out && Number.isInteger(out._status) ? out._status : 200;
      if (out && "_status" in out) {
        const clean = { ...out };
        delete clean._status;
        return jsonResponse(clean, status);
      }
      return jsonResponse(out, status);
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        version: CACHE_VERSION,
        geminiConfigured: Boolean(env?.GEMINI_API_KEY),
        workersAiBound: Boolean(env?.AI),
        kvBound: Boolean(env?.JPGO_KV),
        githubReportConfigured: Boolean(env?.GITHUB_REPORT_TOKEN),
        turnstileConfigured: Boolean(env?.TURNSTILE_SECRET_KEY),
        plazaReady: Boolean(env?.JPGO_KV),
        seoPageCount: Object.keys(SEO_PREFS).length + Object.keys(SEO_COMBOS).length + Object.keys(SEO_ANIME).length + Object.keys(SEO_PASSES).length,
        endpoints: Object.keys(POST_ROUTES),
      }, 200, { "Cache-Control": "no-store" });
    }

    // #23 webcal:// live calendar GET endpoint
    const calMatch = /^\/cal\/([A-Za-z0-9_-]{6,32})\.ics$/.exec(url.pathname);
    if (calMatch && request.method === "GET") {
      if (!env?.JPGO_KV || typeof env.JPGO_KV.get !== "function") {
        return jsonResponse({ ok: false, kvConfigured: false, error: "Calendar subscription KV not configured yet" }, 503);
      }
      const ics = await env.JPGO_KV.get(`cal:${calMatch[1]}`);
      if (!ics) return new Response("Calendar not found", { status: 404 });
      return new Response(ics, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Cache-Control": "public, max-age=300",
        },
      });
    }

    // #36 Dynamic SSR SEO landing pages + sitemap.xml + robots.txt
    if (request.method === "GET" || request.method === "HEAD") {
      const seoRes = handleSeoRoute(url.pathname, url.origin);
      if (seoRes) return seoRes;
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
