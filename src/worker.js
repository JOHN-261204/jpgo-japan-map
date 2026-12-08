const CACHE_VERSION = "v16";
const MAX_BODY_BYTES = 20000;
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function sanitizeText(val, maxLen) {
  return String(val ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizePayload(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const lang = src.lang === "en" || src.lang === "ja" ? src.lang : "zh";
  const travelMode = src.travelMode === "drive" ? "drive" : "pass";
  const passes = Array.isArray(src.passes)
    ? src.passes.slice(0, 5).map(p => sanitizeText(p, 60)).filter(Boolean)
    : [];
  const days = Array.isArray(src.days)
    ? src.days.slice(0, 7).map((d, idx) => ({
        day: Math.max(1, Math.min(7, Number(d?.day) || idx + 1)),
        km: Math.max(0, Math.min(9999, Math.round((Number(d?.km) || 0) * 10) / 10)),
        stops: Array.isArray(d?.stops)
          ? d.stops.slice(0, 10).map(s => sanitizeText(s, 45)).filter(Boolean)
          : [],
      }))
    : [];
  const nightStays = Array.isArray(src.nightStays)
    ? src.nightStays.slice(0, 6).map(s => sanitizeText(s, 50)).filter(Boolean)
    : [];
  return {
    lang,
    title: sanitizeText(src.title, 80) || "Japan Trip",
    travelMode,
    style: sanitizeText(src.style, 30) || "sights_food",
    passes,
    driveEtc: sanitizeText(src.driveEtc, 80),
    airportName: sanitizeText(src.airportName, 60),
    stayName: sanitizeText(src.stayName, 60),
    nightStays,
    returnToStay: Boolean(src.returnToStay),
    days,
  };
}

function cleanSummaryText(raw) {
  if (!raw || typeof raw !== "string") return "";
  let s = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+.*$/gm, " ")
    .replace(/^[\s\-*•]+/gm, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'「『]|["'」』]$/g, "")
    .trim();
  if (s.length < 25) return "";
  return s.slice(0, 420);
}

function extractGeminiText(data) {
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
  return cleanSummaryText(chunks.join(" "));
}

function extractWorkersAiText(res) {
  if (!res) return "";
  if (typeof res === "string") return cleanSummaryText(res);
  if (typeof res.response === "string") return cleanSummaryText(res.response);
  const choice = res?.choices?.[0]?.message?.content;
  if (typeof choice === "string") return cleanSummaryText(choice);
  return "";
}

function buildPrompts(p) {
  const modeDesc = p.travelMode === "drive"
    ? `Self-drive road trip${p.driveEtc ? ` (${p.driveEtc})` : ""}`
    : `Transit / Pass-first${p.passes.length ? ` (${p.passes.join(" + ")})` : ""}`;
  const stayDesc = p.stayName
    ? `${p.stayName}${p.returnToStay ? " (round-trip back to stay each night)" : " (morning departure)"}`
    : "Auto route anchor";
  const nightDesc = p.nightStays && p.nightStays.length
    ? p.nightStays.map((s, i) => `Night ${i + 1}: ${s}`).join(", ")
    : "";
  const dayLines = p.days
    .map(d => `Day ${d.day} (~${d.km} km): ${d.stops.join(" -> ")}`)
    .join("\n");

  const userPrompt = [
    `Title: ${p.title}`,
    `Mode: ${modeDesc}`,
    `Style: ${p.style}`,
    p.airportName ? `Airport: ${p.airportName}` : "",
    `Stay origin: ${stayDesc}`,
    nightDesc ? `Night stays: ${nightDesc}` : "",
    dayLines,
  ].filter(Boolean).join("\n");

  if (p.lang === "en") {
    return {
      sysPrompt: "You are a concise Japanese travel magazine editor. Write ONLY 2–3 engaging sentences (45–80 words total) summarizing the trip's core concept, travel flow (mentioning stay base if given and pass/self-drive edge), and 2–3 concrete highlight stops or dishes from the itinerary. No bullet lists, no title prefix, no disclaimers.",
      userPrompt,
    };
  }
  if (p.lang === "ja") {
    return {
      sysPrompt: "あなたは洗練された日本の旅行雑誌編集者です。旅程データをもとに、旅のコンセプト・回り方（宿泊先出発やパス／ドライブの特徴）・具体的な見どころやグルメ2〜3件に触れた魅力的な紹介文を、110〜175文字の2〜3文のみで出力してください。箇条書き・見出し・前置きは禁止です。",
      userPrompt,
    };
  }
  return {
    sysPrompt: "你是精煉的日本旅遊雜誌編輯。請根據行程內容，用繁體中文輸出 2 至 3 句（總長約 110–175 字）有畫面感的遊玩概念簡介，點出核心玩法（若有住宿出發點、疊加套票或自駕優勢請自然帶出）以及清單中 2–3 個亮點景點或美食。禁止使用條列符號、標題前綴或免責聲明，只輸出正文。",
    userPrompt,
  };
}

async function sha256Hex(str) {
  const bytes = new TextEncoder().encode(str);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function tryGeminiTier(env, sysPrompt, userPrompt) {
  if (!env?.GEMINI_API_KEY) return null;
  const models = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  for (const model of models) {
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
      console.log(JSON.stringify({ event: "trip_summary", tier: "gemini", model, status: res.status }));
      if (res.status === 429) {
        return null;
      }
      if (!res.ok) continue;
      const data = await res.json();
      const summary = extractGeminiText(data);
      if (summary) {
        return { provider: "gemini", model, summary };
      }
    } catch (err) {
      if (timer) clearTimeout(timer);
      console.error(JSON.stringify({ event: "trip_summary_err", tier: "gemini", model, error: String(err?.message || err) }));
    }
  }
  return null;
}

async function tryWorkersAiTier(env, sysPrompt, userPrompt) {
  if (!env?.AI || typeof env.AI.run !== "function") return null;
  const candidates = [
    {
      model: "@cf/meta/llama-4-scout-17b-16e-instruct",
      input: {
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 280,
      },
    },
    {
      model: "@cf/google/gemma-4-26b-a4b-it",
      input: {
        messages: [
          { role: "system", content: sysPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 360,
      },
    },
  ];

  for (const { model, input } of candidates) {
    try {
      const res = await env.AI.run(model, input);
      const summary = extractWorkersAiText(res);
      console.log(JSON.stringify({ event: "trip_summary", tier: "workers-ai", model, ok: Boolean(summary) }));
      if (summary) {
        return { provider: "workers-ai", model, summary };
      }
    } catch (err) {
      console.error(JSON.stringify({ event: "trip_summary_err", tier: "workers-ai", model, error: String(err?.message || err) }));
    }
  }
  return null;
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

async function handleTripSummary(request, env, ctx) {
  const clHeader = Number(request.headers.get("content-length") || 0);
  if (clHeader > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "Payload too large" }, 413);
  }
  const rawText = await request.text();
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ ok: false, error: "Payload too large" }, 413);
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
  }

  const payload = sanitizePayload(parsed);
  if (!payload.days.length) {
    return jsonResponse({ ok: false, provider: "local", fallback: true });
  }

  const cache = typeof caches !== "undefined" ? caches.default : null;
  let cacheReq = null;
  if (cache) {
    const hash = await sha256Hex(JSON.stringify(payload));
    cacheReq = new Request(`https://jpgo-cache.internal/${CACHE_VERSION}/trip-summary/${hash}`);
    const hit = await cache.match(cacheReq);
    if (hit) {
      const cachedData = await hit.json();
      return jsonResponse({ ...cachedData, cached: true });
    }
  }

  const { sysPrompt, userPrompt } = buildPrompts(payload);
  let result = await tryGeminiTier(env, sysPrompt, userPrompt);
  if (!result) {
    result = await tryWorkersAiTier(env, sysPrompt, userPrompt);
  }

  if (!result) {
    return jsonResponse({ ok: false, provider: "local", fallback: true });
  }

  const outBody = {
    ok: true,
    provider: result.provider,
    model: result.model,
    summary: result.summary,
    cached: false,
  };

  if (cache && cacheReq && ctx && typeof ctx.waitUntil === "function") {
    const cacheRes = new Response(JSON.stringify(outBody), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=86400",
      },
    });
    ctx.waitUntil(cache.put(cacheReq, cacheRes));
  }

  return jsonResponse(outBody);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/trip-summary") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (request.method === "POST") {
        return handleTripSummary(request, env, ctx);
      }
      return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return jsonResponse({
        ok: true,
        version: CACHE_VERSION,
        geminiConfigured: Boolean(env?.GEMINI_API_KEY),
        workersAiBound: Boolean(env?.AI),
      });
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
