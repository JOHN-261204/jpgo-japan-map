// JPGO Formal Invariant & Exhaustive Property Checker (Zero-Dependency Node.js)
// Runs real production code (web/index.html inline script, web/features/*.js, web/places_data.js, src/worker.js)
// Usage: node .agents/skills/verify-invariants-jpgo/scripts/formal_check.mjs [--json] [--only P1,P2] [--evidence out.json]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, "..", "..", "..", "..");
const ROOT = fs.existsSync(path.join(DEFAULT_ROOT, "web", "index.html")) ? DEFAULT_ROOT : process.cwd();

const args = process.argv.slice(2);
const wantJson = args.includes("--json");
const onlyIdx = args.indexOf("--only");
const onlySet = onlyIdx >= 0 && args[onlyIdx + 1]
  ? new Set(args[onlyIdx + 1].split(",").map(s => s.trim().toUpperCase()).filter(Boolean))
  : null;
const evIdx = args.indexOf("--evidence");
const evidencePath = evIdx >= 0 && args[evIdx + 1] ? args[evIdx + 1] : null;

const readUtf8 = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const shouldRun = id => !onlySet || onlySet.has(id);

function makeClassList(el) {
  const set = new Set();
  const sync = () => { el._className = Array.from(set).join(" "); };
  return {
    add: (...names) => { names.forEach(n => n && set.add(String(n))); sync(); },
    remove: (...names) => { names.forEach(n => set.delete(String(n))); sync(); },
    toggle: (n, force) => {
      const k = String(n);
      const next = force === undefined ? !set.has(k) : Boolean(force);
      if (next) set.add(k); else set.delete(k);
      sync();
      return next;
    },
    contains: n => set.has(String(n)),
    toString: () => Array.from(set).join(" "),
  };
}

function makeStyleProxy() {
  const map = new Map();
  return new Proxy({
    setProperty: (k, v) => map.set(k, String(v)),
    getPropertyValue: k => map.get(k) || "",
    removeProperty: k => map.delete(k),
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return map.get(String(prop)) || "";
    },
    set(_target, prop, val) {
      map.set(String(prop), String(val));
      return true;
    },
  });
}

function createNoopChain() {
  const fn = () => proxy;
  const proxy = new Proxy(fn, {
    get(_target, prop) {
      if (prop === "isValid") return () => true;
      if (prop === "then") return undefined;
      if (prop === Symbol.toPrimitive) return () => "";
      if (prop === "getLatLng") return () => ({ lat: 35.0, lng: 135.7 });
      if (prop === "getBounds") return () => ({ isValid: () => true, getNorthEast: () => ({ lat: 36, lng: 136 }), getSouthWest: () => ({ lat: 34, lng: 134 }), pad() { return this; } });
      if (prop === "getCenter") return () => ({ lat: 35.0, lng: 135.7 });
      if (prop === "getZoom") return () => 12;
      if (prop === "hasLayer") return () => false;
      if (prop === "eachLayer") return () => {};
      if (prop === "getLayers") return () => [];
      if (prop === "length") return 0;
      return proxy;
    },
    apply() { return proxy; },
    construct() { return proxy; },
  });
  return proxy;
}

function createElementStub(tag = "div", id = "") {
  const attrs = new Map();
  const children = [];
  const options = [];
  const el = {
    tagName: String(tag).toUpperCase(),
    id: String(id || ""),
    value: "",
    checked: false,
    disabled: false,
    selected: false,
    hidden: false,
    open: false,
    innerHTML: "",
    textContent: "",
    innerText: "",
    title: "",
    placeholder: "",
    href: "",
    src: "",
    type: "",
    name: "",
    _className: "",
    dataset: {},
    style: makeStyleProxy(),
    children,
    options,
    files: [],
    selectedIndex: 0,
    parentElement: null,
    parentNode: null,
    firstChild: null,
    lastChild: null,
    nextSibling: null,
    offsetWidth: 320,
    offsetHeight: 40,
    scrollTop: 0,
    scrollHeight: 400,
    clientWidth: 320,
    clientHeight: 640,
    get className() { return this._className; },
    set className(v) { this._className = String(v || ""); },
    appendChild(child) {
      if (child) {
        child.parentElement = this;
        child.parentNode = this;
        children.push(child);
        if (child.tagName === "OPTION") options.push(child);
        this.firstChild = children[0];
        this.lastChild = children[children.length - 1];
      }
      return child;
    },
    append(...nodes) { nodes.forEach(n => this.appendChild(n)); },
    prepend(child) { children.unshift(child); },
    removeChild(child) {
      const i = children.indexOf(child);
      if (i >= 0) children.splice(i, 1);
      return child;
    },
    remove() {},
    replaceChildren(...nodes) { children.length = 0; options.length = 0; this.append(...nodes); },
    insertBefore(n) { return this.appendChild(n); },
    insertAdjacentHTML() {},
    setAttribute(k, v) { attrs.set(String(k), String(v)); if (k === "value") this.value = String(v); },
    getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
    removeAttribute(k) { attrs.delete(String(k)); },
    hasAttribute(k) { return attrs.has(String(k)); },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    querySelector() { return createElementStub("div"); },
    querySelectorAll() { return []; },
    getElementsByTagName() { return []; },
    closest() { return null; },
    contains() { return false; },
    matches() { return false; },
    focus() {},
    blur() {},
    click() {},
    select() {},
    scrollIntoView() {},
    scrollTo() {},
    getBoundingClientRect() { return { top: 0, left: 0, right: 320, bottom: 40, width: 320, height: 40, x: 0, y: 0 }; },
    getContext() {
      return new Proxy({}, { get: (_t, p) => (p === "measureText" ? () => ({ width: 50 }) : (p === "createLinearGradient" || p === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {})) });
    },
    cloneNode() { return createElementStub(tag, id); },
  };
  el.classList = makeClassList(el);
  return el;
}

function makeStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(String(k)) ? m.get(String(k)) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: k => { m.delete(String(k)); },
    clear: () => { m.clear(); },
    key: i => Array.from(m.keys())[i] ?? null,
    get length() { return m.size; },
  };
}

function extractInlineMainScript(html) {
  const marker = "<script>";
  const startIdx = html.lastIndexOf(marker);
  if (startIdx < 0) throw new Error("Missing inline <script> in web/index.html");
  const endIdx = html.indexOf("</script>", startIdx);
  if (endIdx <= startIdx) throw new Error("Missing closing </script> in web/index.html");
  return html.slice(startIdx + marker.length, endIdx);
}

function extractScriptSrcs(html) {
  const srcs = [];
  const re = /<script\s+src="\.\/([^"]+)"\s*><\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) srcs.push(m[1]);
  return srcs;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fmtHHMM(m) {
  const hh = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function bootAppVm() {
  const indexHtml = readUtf8("web/index.html");
  const mainScript = extractInlineMainScript(indexHtml);
  const elements = new Map();
  const getOrCreateEl = id => {
    const k = String(id || "");
    if (!elements.has(k)) elements.set(k, createElementStub("div", k));
    return elements.get(k);
  };
  const docStub = {
    body: createElementStub("body", "body"),
    documentElement: createElementStub("html", "html"),
    head: createElementStub("head", "head"),
    visibilityState: "visible",
    readyState: "complete",
    title: "",
    activeElement: null,
    getElementById: id => getOrCreateEl(id),
    querySelector: () => createElementStub("div"),
    querySelectorAll: () => [],
    getElementsByTagName: () => [],
    createElement: tag => createElementStub(tag),
    createTextNode: txt => ({ textContent: String(txt || "") }),
    createDocumentFragment: () => createElementStub("fragment"),
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    execCommand: () => true,
  };
  const ctx = {
    console,
    Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Error, TypeError, BigInt,
    Map, Set, WeakMap, WeakSet, Promise, Symbol, Proxy, Reflect, Float64Array, Int32Array, Uint8Array, ArrayBuffer, DataView,
    parseInt, parseFloat, isNaN, isFinite,
    encodeURIComponent, decodeURIComponent, encodeURI, decodeURI,
    escape, unescape, atob, btoa,
    setTimeout, clearTimeout, setInterval, clearInterval,
    queueMicrotask,
    TextEncoder, TextDecoder, URL, URLSearchParams, Blob, Response,
    CompressionStream: globalThis.CompressionStream,
    DecompressionStream: globalThis.DecompressionStream,
    AbortController: globalThis.AbortController,
    document: docStub,
    localStorage: makeStorage(),
    sessionStorage: makeStorage(),
    history: { replaceState() {}, pushState() {} },
    location: { href: "vm://jpgo-fv/", origin: "vm://jpgo-fv", protocol: "vm:", hostname: "jpgo-fv", pathname: "/", search: "", hash: "", reload() {} },
    navigator: { language: "zh-TW", languages: ["zh-TW", "zh", "en"], userAgent: "node-formal-check", onLine: true, clipboard: { writeText: async () => {} } },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    requestIdleCallback: () => 0,
    cancelIdleCallback: () => {},
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    Image: class { set src(_v) {} },
    Audio: class { play() { return Promise.resolve(); } pause() {} addEventListener() {} },
    speechSynthesis: { cancel() {}, speak() {}, getVoices: () => [] },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    Event: class { constructor(t) { this.type = t; } },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    fetch: () => Promise.reject(new Error("offline-fv")),
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
    open: () => null, alert: () => {}, confirm: () => true, prompt: () => null, scrollTo: () => {},
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    L: createNoopChain(),
    crypto: globalThis.crypto,
    performance: { now: () => Date.now() },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);

  const localScripts = extractScriptSrcs(indexHtml).filter(s => !s.startsWith("vendor/"));
  for (const s of localScripts) {
    const cleanRel = "web/" + s.split("?")[0];
    vm.runInContext(readUtf8(cleanRel), ctx, { filename: cleanRel });
  }
  vm.runInContext(mainScript, ctx, { filename: "web/index.html<inline>" });
  return { ctx, app: ctx.JPGO_APP, getOrCreateEl, verTag: vm.runInContext("APP_VERSION_TAG", ctx) };
}

function recordResult(id, name, cases, failures, ms) {
  return {
    id,
    name,
    status: failures.length === 0 ? "PASS" : "FAIL",
    cases,
    failureCount: failures.length,
    counterexamples: failures.slice(0, 5),
    durationMs: Math.round(ms),
  };
}

function checkP1(ctx) {
  const t0 = Date.now();
  const fh = ctx.JpgoFlightHp;
  const failures = [];
  let cases = 0;
  const apStart = { kind: "airport", name: "HND", lat: 35.5494, lng: 139.7798 };
  const apEnd = { kind: "airport", name: "NRT", lat: 35.7720, lng: 140.3929 };
  for (let min = 0; min < 1440; min++) {
    const hhmm = fmtHHMM(min);
    // Arrival on Day 0 of 3-day trip
    cases++;
    const rArr = fh.adjustScheduleForFlights(0, 3, apStart, null, hhmm, "");
    if (!(rArr.arriveStartMin != null && rArr.arriveEndMin != null && rArr.arriveStartMin >= 0 && rArr.arriveStartMin < rArr.arriveEndMin && rArr.arriveEndMin <= 1439)) {
      failures.push({ case: "arrival", time: hhmm, arriveStartMin: rArr.arriveStartMin, arriveEndMin: rArr.arriveEndMin });
    }
    // Departure on final day of 3-day trip
    cases++;
    const rDep = fh.adjustScheduleForFlights(2, 3, null, apEnd, "", hhmm);
    if (!(rDep.departAirportByMin != null && rDep.departFlightMin != null && rDep.departAirportByMin >= 0 && rDep.departAirportByMin < rDep.departFlightMin && rDep.departFlightMin <= 1439)) {
      failures.push({ case: "departure", time: hhmm, departAirportByMin: rDep.departAirportByMin, departFlightMin: rDep.departFlightMin });
    }
  }
  return recordResult("P1", "Flight schedule time monotonicity (00:00..23:59)", cases, failures, Date.now() - t0);
}

function checkP2(ctx) {
  const t0 = Date.now();
  const fh = ctx.JpgoFlightHp;
  const failures = [];
  let cases = 0;
  const dayCounts = [1, 2, 3, 5, 7];
  const sizes = [1, 2, 4, 6, 8, 10, 12, 15, 20, 30];
  const arrTimes = ["", "00:15", "07:00", "14:00", "18:00", "21:30", "23:45"];
  const depTimes = ["", "01:00", "08:00", "11:00", "13:00", "16:00", "23:30"];
  const windowSpec = base => {
    if (base >= 24) return { dayStart: 5 * 60 + 45, dayEnd: 23 * 60 + 30 };
    if (base >= 18) return { dayStart: 6 * 60 + 45, dayEnd: 23 * 60 + 30 };
    if (base >= 12) return { dayStart: 7 * 60 + 30, dayEnd: 23 * 60 };
    return { dayStart: 8 * 60 + 30, dayEnd: 22 * 60 };
  };

  // Pace-awareness monotonicity & strict scaling check
  const paceTiers = [1, 2, 4, 6, 8, 10, 15, 20, 30];
  for (const arrCheck of ["10:00", "18:00"]) {
    let prev = -1;
    const caps = {};
    for (const p of paceTiers) {
      cases++;
      const c = fh.computeDayStopCap(0, 3, p, arrCheck, "");
      caps[p] = c;
      if (c < prev) {
        failures.push({ reason: "cap_decreased_with_higher_pace", arrCheck, pace: p, cap: c, prev });
      }
      prev = c;
    }
    if (!(caps[20] > caps[6] && caps[30] > caps[6])) {
      failures.push({ reason: "pace_20_30_not_strictly_larger_than_6", arrCheck, caps });
    }
  }

  for (const n of dayCounts) {
    for (const sz of sizes) {
      const buckets = [];
      let id = 1;
      for (let d = 0; d < n; d++) {
        const b = [];
        for (let j = 0; j < sz; j++) b.push(id++);
        buckets.push(b);
      }
      const origIds = buckets.flat();
      const origSet = new Set(origIds);

      for (const arr of arrTimes) {
        for (const dep of depTimes) {
          // 1) preserveAll: true (starred mode)
          cases++;
          const outStar = fh.applyFlightCapsToBuckets(buckets, arr, dep, { preserveAll: true, basePace: sz });
          if (!Array.isArray(outStar) || outStar.length !== n) {
            failures.push({ n, sz, arr, dep, mode: "starred", reason: "bucket_count_changed", got: outStar?.length });
            continue;
          }
          const flatStar = outStar.flat();
          const setStar = new Set(flatStar);
          if (flatStar.length !== setStar.size || flatStar.some(x => !origSet.has(x))) {
            failures.push({ n, sz, arr, dep, mode: "starred", reason: "duplicate_or_unknown_id" });
            continue;
          }
          if (!arr && !dep && outStar.some(b => b.length !== sz)) {
            failures.push({ n, sz, arr, dep, mode: "starred", reason: "empty_flight_times_changed_count", lens: outStar.map(b => b.length) });
            continue;
          }
          if (n >= 3 && flatStar.length !== origIds.length) {
            failures.push({ n, sz, arr, dep, mode: "starred", reason: "stop_count_not_conserved", expected: origIds.length, got: flatStar.length });
            continue;
          }

          // 2) preserveAll: false (area mode: middle days NEVER exceed basePace)
          cases++;
          const outArea = fh.applyFlightCapsToBuckets(buckets, arr, dep, { preserveAll: false, basePace: sz });
          if (!Array.isArray(outArea) || outArea.length !== n) {
            failures.push({ n, sz, arr, dep, mode: "area", reason: "bucket_count_changed", got: outArea?.length });
            continue;
          }
          const flatArea = outArea.flat();
          const setArea = new Set(flatArea);
          if (flatArea.length !== setArea.size || flatArea.some(x => !origSet.has(x))) {
            failures.push({ n, sz, arr, dep, mode: "area", reason: "duplicate_or_unknown_id" });
            continue;
          }
          if (!arr && !dep && outArea.some(b => b.length !== sz)) {
            failures.push({ n, sz, arr, dep, mode: "area", reason: "empty_flight_times_changed_count", lens: outArea.map(b => b.length) });
            continue;
          }
          if (n >= 3) {
            for (let mid = 1; mid <= n - 2; mid++) {
              if (outArea[mid].length > sz) {
                failures.push({ n, sz, arr, dep, mode: "area", mid, reason: "middle_day_exceeds_base_pace", actualLen: outArea[mid].length, basePace: sz });
                break;
              }
            }
          }
          if (n === 1 && arr && dep) {
            const parseM = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
            const { dayStart, dayEnd } = windowSpec(sz);
            const minPerStop = Math.max(20, Math.min(75, Math.floor((dayEnd - dayStart) / sz)));
            const minSingle = Math.min(55, minPerStop);
            const avail = Math.max(0, (parseM(dep) - 150) - (parseM(arr) + 60));
            const expectedCap = Math.min(sz, avail >= minSingle ? Math.max(1, Math.floor(avail / minPerStop)) : 0);
            const gotCap = fh.computeDayStopCap(0, 1, sz, arr, dep);
            if (gotCap !== expectedCap) {
              failures.push({ n, sz, arr, dep, reason: "day1_intersection_cap_mismatch", expectedCap, gotCap });
              continue;
            }
            if (outArea[0].length > expectedCap) {
              failures.push({ n, sz, arr, dep, reason: "day1_exceeds_intersection_cap", expectedCap, actualLen: outArea[0].length });
              continue;
            }
          }
          if (n === 2 && dep) {
            const capLast = fh.computeDayStopCap(1, 2, sz, arr, dep);
            if (outArea[1].length > capLast) {
              failures.push({ n, sz, arr, dep, reason: "n2_depart_day_exceeds_cap", capLast, actualLastLen: outArea[1].length });
              continue;
            }
          }
          if (n === 2 && arr && !dep) {
            const cap0 = fh.computeDayStopCap(0, 2, sz, arr, dep);
            if (outArea[0].length > cap0) {
              failures.push({ n, sz, arr, dep, reason: "n2_arrive_day_exceeds_cap", cap0, actualFirstLen: outArea[0].length });
              continue;
            }
          }
        }
      }
    }
  }
  return recordResult("P2", "Flight pace-aware caps, middle-day bound & starred conservation", cases, failures, Date.now() - t0);
}

function checkP3(ctx, app) {
  const t0 = Date.now();
  const sw = ctx.JpgoSubway;
  const failures = [];
  let cases = 0;
  const rng = mulberry32(20261224);
  const metroPrefs = ["東京都", "大阪府", "京都府", "愛知縣", "福岡縣", "北海道", "神奈川縣", "兵庫縣", "宮城縣", "沖繩縣"];
  const byPref = new Map(metroPrefs.map(pr => [pr, app.PLACES.filter(p => p.pref === pr && Number.isFinite(p.lat) && Number.isFinite(p.lng))]));

  // Check self-drive strictly false & all 10 metro prefs populated
  for (const pr of metroPrefs) {
    const sample = (byPref.get(pr) || []).slice(0, 8);
    if (sample.length < 6) failures.push({ pref: pr, reason: "metro_pref_missing_places", count: sample.length });
    cases++;
    if (sw.isSubwayContext(sample, { travelMode: "drive", passIds: ["tokyo_subway", "kyoto_bus_subway"] }) !== false) {
      failures.push({ pref: pr, reason: "drive_mode_returned_true" });
    }
  }

  for (let trial = 0; trial < 150; trial++) {
    const pr = metroPrefs[trial % metroPrefs.length];
    const pool = byPref.get(pr) || [];
    if (pool.length < 6) continue;
    const kDays = 2 + (trial % 4); // 2..5
    const nSpots = Math.min(pool.length, Math.max(kDays, 4 + Math.floor(rng() * 18)));
    const copy = pool.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    const subset = copy.slice(0, nSpots);
    cases++;
    const buckets = sw.clusterByCorridors(subset, kDays);
    if (buckets === null) {
      const snappedCount = subset.filter(p => sw.snapPlace(p)).length;
      if (subset.length > kDays && snappedCount / subset.length >= 0.5) {
        failures.push({ trial, pr, kDays, reason: "unexpected_null_on_snapped_majority", nSpots: subset.length, snappedCount });
      }
      continue;
    }
    if (!Array.isArray(buckets) || buckets.length !== kDays) {
      failures.push({ trial, pr, kDays, reason: "wrong_bucket_count", got: buckets?.length });
      continue;
    }
    const inIds = new Set(subset.map(p => p.id));
    const outFlat = buckets.flat();
    const outIds = new Set(outFlat.map(p => p.id));
    if (outFlat.length !== subset.length || outIds.size !== inIds.size || outFlat.some(p => !inIds.has(p.id))) {
      failures.push({ trial, pr, kDays, reason: "not_bijection", inLen: subset.length, outLen: outFlat.length, uniq: outIds.size });
      continue;
    }
    if (buckets.some(b => b.length === 0)) {
      failures.push({ trial, pr, kDays, reason: "empty_bucket", lens: buckets.map(b => b.length) });
      continue;
    }
    // Check transitCostKm finite, >=0, symmetric
    const pairs = Math.min(subset.length, 6);
    for (let a = 0; a < pairs; a++) {
      for (let b = a; b < pairs; b++) {
        const dab = sw.transitCostKm(subset[a], subset[b]);
        const dba = sw.transitCostKm(subset[b], subset[a]);
        if (!Number.isFinite(dab) || dab < 0 || Math.abs(dab - dba) > 1e-6) {
          failures.push({ trial, pr, a: subset[a].id, b: subset[b].id, reason: "bad_transit_cost", dab, dba });
          break;
        }
      }
    }
  }
  return recordResult("P3", "Subway corridor bijection, non-empty buckets, cost symmetry & drive guard", cases, failures, Date.now() - t0);
}

function checkP4(app) {
  const t0 = Date.now();
  const failures = [];
  let cases = 0;
  const tokyoPlaces = app.PLACES.filter(p => p.pref === "東京都" && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const apStart = { kind: "airport", name: "HND", lat: 35.5494, lng: 139.7798 };
  const apEnd = { kind: "airport", name: "HND", lat: 35.5494, lng: 139.7798 };
  const hotel = { kind: "stay", name: "Shinjuku Hotel", lat: 35.6909, lng: 139.7003 };
  const paces = [1, 2, 4, 6, 10, 15, 20, 30];
  const arrCases = ["", "08:00", "16:00", "18:00", "21:30", "23:40"];
  const depCases = ["", "11:00", "13:00", "15:30", "19:00", "23:30"];
  const savedStartDate = app.state.planStartDate;
  const savedArr = app.state.planArriveTime;
  const savedDep = app.state.planDepartTime;
  const savedCustom = app.state.planCustomTimes;
  app.state.planStartDate = "2026-10-10";
  app.state.planCustomTimes = {};

  try {
    for (const pace of paces) {
      const ids = tokyoPlaces.slice(0, pace).map(p => p.id);
      const daySets = [
        { days: [ids], anchorCfg: { start: apStart, end: apEnd } },
        { days: [ids, ids.slice()], anchorCfg: { start: apStart, end: apEnd } },
      ];
      for (const ds of daySets) {
        for (const arr of arrCases) {
          for (const dep of depCases) {
            // Keep combinatorial size ~200+ fast combos
            if (arr && dep && (pace === 4 || pace === 6 || pace === 15)) continue;
            const plan = {
              days: ds.days,
              travelMode: "pass",
              passIds: ["tokyo_subway"],
              startAnchor: ds.anchorCfg.start,
              endAnchor: ds.anchorCfg.end,
              stay: hotel,
              arriveAirport: apStart,
              departAirport: apEnd,
            };
            app.state.planArriveTime = arr;
            app.state.planDepartTime = dep;
            for (let d = 0; d < plan.days.length; d++) {
              cases++;
              const nStops = plan.days[d].length;
              const parseM = s => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
              const arrEnd = (d === 0 && arr) ? Math.min(1439, Math.max(Math.min(1438, parseM(arr)) + 1, parseM(arr) + 60)) : 0;
              const depBy = (d === plan.days.length - 1 && dep) ? Math.max(0, Math.min(Math.min(1439, Math.max(1, parseM(dep))) - 1, parseM(dep) - 150)) : 1439;
              const dayFeasible = (arrEnd + nStops <= 1439) && (depBy < 660 || arrEnd + nStops <= depBy);
              const sched = app.scheduleDayEvents(plan, d);
              for (const ev of sched.events) {
                if (!(Number.isFinite(ev.startMin) && Number.isFinite(ev.endMin) && ev.startMin >= 0 && ev.startMin < ev.endMin && ev.endMin <= 1439)) {
                  failures.push({ pace, days: plan.days.length, d, arr, dep, reason: "invalid_event_bounds", kind: ev.kind, startMin: ev.startMin, endMin: ev.endMin });
                  break;
                }
              }
              if (!dayFeasible) continue;
              for (let i = 1; i < sched.stopEvents.length; i++) {
                const prev = sched.stopEvents[i - 1];
                const cur = sched.stopEvents[i];
                if (cur.startMin < prev.endMin) {
                  failures.push({ pace, days: plan.days.length, d, arr, dep, reason: "overlapping_stops", idx: i, prevEnd: prev.endMin, curStart: cur.startMin, curEnd: cur.endMin });
                  break;
                }
              }
              const endEv = sched.events.find(e => e.kind === "end");
              const lastStop = sched.stopEvents[sched.stopEvents.length - 1];
              if (d === plan.days.length - 1 && dep && endEv && lastStop && depBy >= 660 && lastStop.endMin > endEv.startMin) {
                failures.push({ pace, days: plan.days.length, d, arr, dep, reason: "stop_past_departure_checkin", lastStopEnd: lastStop.endMin, endEvStart: endEv.startMin, depBy });
              }
            }
          }
        }
      }
    }
  } finally {
    app.state.planStartDate = savedStartDate;
    app.state.planArriveTime = savedArr;
    app.state.planDepartTime = savedDep;
    app.state.planCustomTimes = savedCustom;
  }
  return recordResult("P4", "scheduleDayEvents non-overlap, bounds & departure deadline", cases, failures, Date.now() - t0);
}

function parseIcsBasic(icsText) {
  // Verify strict CRLF (no bare \n or bare \r)
  const stripped = icsText.replace(/\r\n/g, "");
  const hasBareBreak = stripped.includes("\n") || stripped.includes("\r");
  const unfolded = icsText.replace(/\r\n[ \t]/g, "").split("\r\n");
  let calOpen = 0, evOpen = 0, alOpen = 0;
  let evCount = 0;
  let badBalance = false;
  const uids = new Set();
  let dupUid = null;
  let badTime = null;
  let curStart = null, curEnd = null, curUid = "";
  let inEvent = false;
  const dtRe = /^DT(START|END);TZID=Asia\/Tokyo:(\d{8}T\d{6})$/;
  for (const line of unfolded) {
    if (line === "BEGIN:VCALENDAR") calOpen++;
    else if (line === "END:VCALENDAR") { calOpen--; if (calOpen < 0) badBalance = true; }
    else if (line === "BEGIN:VEVENT") { evOpen++; inEvent = true; evCount++; curStart = null; curEnd = null; curUid = ""; }
    else if (line === "END:VEVENT") {
      evOpen--;
      if (evOpen < 0) badBalance = true;
      if (!curStart || !curEnd || !(curStart < curEnd)) badTime = { uid: curUid, curStart, curEnd };
      inEvent = false;
    } else if (line === "BEGIN:VALARM") alOpen++;
    else if (line === "END:VALARM") { alOpen--; if (alOpen < 0) badBalance = true; }
    else if (inEvent && line.startsWith("UID:")) {
      curUid = line.slice(4);
      if (uids.has(curUid)) dupUid = curUid;
      uids.add(curUid);
    } else if (inEvent) {
      const m = dtRe.exec(line);
      if (m) {
        if (m[1] === "START") curStart = m[2];
        else curEnd = m[2];
      }
    }
  }
  return { hasBareBreak, badBalance: badBalance || calOpen !== 0 || evOpen !== 0 || alOpen !== 0, evCount, dupUid, badTime };
}

function checkP5(ctx, app) {
  const t0 = Date.now();
  const failures = [];
  let cases = 0;
  const tokyo = app.PLACES.filter(p => p.pref === "東京都" && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const apStart = { kind: "airport", name: "HND; Terminal 3, \\North\nLine", lat: 35.5494, lng: 139.7798 };
  const apEnd = { kind: "airport", name: "NRT, T1; Departure", lat: 35.7720, lng: 140.3929 };
  const paces = [1, 4, 10, 20, 30];
  const flights = [
    ["", ""],
    ["09:00", "20:00"],
    ["18:00", "13:00"],
    ["23:45", "11:00"],
  ];
  const savedArr = app.state.planArriveTime;
  const savedDep = app.state.planDepartTime;
  try {
    for (const pace of paces) {
      for (const [arr, dep] of flights) {
        for (const incTransit of [false, true]) {
          cases++;
          app.state.planArriveTime = arr;
          app.state.planDepartTime = dep;
          const rawDays = [tokyo.slice(0, pace).map(p => p.id), tokyo.slice(pace, pace * 2).map(p => p.id)];
          const cappedDays = ctx.JpgoFlightHp.applyFlightCapsToBuckets(rawDays, arr, dep);
          const plan = {
            title: "Tokyo; Trip, \\Test\nPlan",
            days: cappedDays,
            travelMode: "pass",
            passIds: ["tokyo_subway"],
            arriveAirport: apStart,
            departAirport: apEnd,
          };
          const res = app.buildPlanIcsContent(plan, "2026-11-01", incTransit);
          if (!res || typeof res.icsText !== "string") {
            failures.push({ pace, arr, dep, incTransit, reason: "no_ics_output" });
            continue;
          }
          const parsed = parseIcsBasic(res.icsText);
          if (parsed.hasBareBreak) failures.push({ pace, arr, dep, incTransit, reason: "bare_cr_or_lf" });
          else if (parsed.badBalance) failures.push({ pace, arr, dep, incTransit, reason: "unbalanced_vcal_vevent_valarm" });
          else if (parsed.dupUid) failures.push({ pace, arr, dep, incTransit, reason: "duplicate_uid", uid: parsed.dupUid });
          else if (parsed.badTime) failures.push({ pace, arr, dep, incTransit, reason: "invalid_dtstart_dtend", ...parsed.badTime });
          else if (parsed.evCount !== res.eventCount) failures.push({ pace, arr, dep, incTransit, reason: "event_count_mismatch", parsed: parsed.evCount, reported: res.eventCount });
        }
      }
    }
  } finally {
    app.state.planArriveTime = savedArr;
    app.state.planDepartTime = savedDep;
  }
  return recordResult("P5", "ICS RFC5545 validity, CRLF, UID uniqueness & DTSTART < DTEND", cases, failures, Date.now() - t0);
}

function checkP6(ctx, app) {
  const t0 = Date.now();
  const failures = [];
  let cases = 0;
  const rng = mulberry32(424242);
  const tokyo = app.PLACES.filter(p => p.pref === "東京都" && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  const startA = { lat: 35.6812, lng: 139.7671, name: "Tokyo" };
  const endA = { lat: 35.6909, lng: 139.7003, name: "Shinjuku" };

  const routeCost = (list, s, e, subwayAware) => {
    const legDist = subwayAware ? ctx.JpgoSubway.transitCostKm : app.haversineKm;
    let total = 0;
    if (s && list.length) total += app.haversineKm(s.lat, s.lng, list[0].lat, list[0].lng);
    for (let i = 0; i < list.length - 1; i++) {
      total += subwayAware ? legDist(list[i], list[i + 1]) : app.haversineKm(list[i].lat, list[i].lng, list[i + 1].lat, list[i + 1].lng);
    }
    if (e && list.length) total += app.haversineKm(list[list.length - 1].lat, list[list.length - 1].lng, e.lat, e.lng);
    return total;
  };

  for (let i = 0; i < 150; i++) {
    const n = 1 + (i % 30);
    const subwayAware = (i % 2) === 0;
    const useStart = (i % 3) !== 0;
    const useEnd = (i % 4) !== 0;
    const s = useStart ? startA : null;
    const e = useEnd ? endA : null;
    const copy = tokyo.slice();
    for (let k = copy.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [copy[k], copy[j]] = [copy[j], copy[k]];
    }
    const input = copy.slice(0, n);
    cases++;
    const out = app.optimizeDayOrder(input, s, e, { subwayAware });
    if (!Array.isArray(out) || out.length !== n) {
      failures.push({ i, n, reason: "length_mismatch", got: out?.length });
      continue;
    }
    const inIds = input.map(p => p.id).sort((a, b) => String(a).localeCompare(String(b)));
    const outIds = out.map(p => p.id).sort((a, b) => String(a).localeCompare(String(b)));
    if (JSON.stringify(inIds) !== JSON.stringify(outIds)) {
      failures.push({ i, n, reason: "not_permutation" });
      continue;
    }
    const cIn = routeCost(input, s, e, subwayAware);
    const cOut = routeCost(out, s, e, subwayAware);
    if (cOut > cIn + 1e-6) {
      failures.push({ i, n, subwayAware, useStart, useEnd, reason: "cost_increased", cIn, cOut });
    }
  }
  return recordResult("P6", "optimizeDayOrder permutation & non-increasing cost", cases, failures, Date.now() - t0);
}

async function checkP7() {
  const t0 = Date.now();
  const failures = [];
  let cases = 0;
  const workerUrl = pathToFileURL(path.join(ROOT, "src", "worker.js")).href;
  const worker = (await import(workerUrl)).default;
  const origFetch = globalThis.fetch;
  let outboundFetches = 0;
  globalThis.fetch = async (u) => {
    outboundFetches++;
    throw new Error(`unexpected outbound fetch in FV: ${String(u)}`);
  };

  try {
    const ssrfPayloads = [
      "",
      "not-a-url",
      "http://maps.google.com/?q=35.68,139.76",
      "http://maps.app.goo.gl/abc",
      "https://evil.com/?q=35.68,139.76",
      "https://maps.google.com.evil.com/?q=35.68,139.76",
      "https://evil-google.com/?q=35.68,139.76",
      "https://www.google.com@evil.com/?q=35.68,139.76",
      "https://google.com:8443/?q=35.68,139.76",
      "https://user:pass@maps.google.com/?q=35.68,139.76",
      "https://localhost/?q=35.68,139.76",
      "https://127.0.0.1/?q=35.68,139.76",
      "https://[::1]/?q=35.68,139.76",
      "https://169.254.169.254/latest/meta-data/",
      "https://metadata.google.internal/",
      "https://maps.google.co.jp.evil.jp/",
      "https://goo.gl.evil.com/abc",
      "https://google.com./?q=35.68,139.76",
      "https://sub.maps.google.com/?q=35.68,139.76",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "ftp://maps.google.com/file",
      "data:text/html,<script>alert(1)</script>",
      "https://accounts.google.com/",
      "https://google.ru/?q=35.68,139.76",
      "https://maps.app.goo.gl@127.0.0.1/",
      "https://127.0.0.1\\@maps.google.com/",
    ];
    for (const bad of ssrfPayloads) {
      cases++;
      const before = outboundFetches;
      const req = new Request("https://jpgo.test/api/resolve-stay-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: bad }),
      });
      const res = await worker.fetch(req, {}, {});
      const data = await res.json();
      if (data.ok !== false || outboundFetches !== before) {
        failures.push({ url: bad, reason: "ssrf_not_blocked_or_fetched", ok: data.ok, fetched: outboundFetches - before });
      }
    }

    // Reject unsafe menu image MIME types / remote URLs / empty payloads on /api/translate-menu
    const badMenus = [
      {},
      { imageDataUrl: "data:image/svg+xml;base64,PHN2Zy8+AAAAAAAAAAAAAAAA" },
      { imageDataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" },
      { imageDataUrl: "https://evil.com/menu.jpg" },
      { imageDataUrl: "javascript:alert(1)" },
    ];
    for (const payload of badMenus) {
      cases++;
      const before = outboundFetches;
      const req = new Request("https://jpgo.test/api/translate-menu", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.9" },
        body: JSON.stringify(payload),
      });
      const res = await worker.fetch(req, {}, {});
      const data = await res.json();
      if (res.status !== 400 || data.ok !== false || outboundFetches !== before) {
        failures.push({ payload, reason: "bad_menu_not_400", status: res.status, ok: data.ok, fetched: outboundFetches - before });
      }
    }

    // Bounded memory + 429 burst test on /api/client-error
    const origErr = console.error;
    console.error = () => {};
    try {
      for (let i = 0; i < 2500; i++) {
        cases++;
        const req = new Request("https://jpgo.test/api/client-error", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": `10.0.${Math.floor(i / 256)}.${i % 256}` },
          body: JSON.stringify({ v: "fv", kind: "error", msg: "fv-flood" }),
        });
        await worker.fetch(req, {}, {});
      }
      let saw429 = false;
      for (let j = 0; j < 15; j++) {
        cases++;
        const req = new Request("https://jpgo.test/api/client-error", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.7" },
          body: JSON.stringify({ v: "fv", kind: "error", msg: "fv-burst" }),
        });
        const res = await worker.fetch(req, {}, {});
        if (res.status === 429) { saw429 = true; break; }
      }
      if (!saw429) {
        failures.push({ reason: "rate_limit_429_not_triggered" });
      }
    } finally {
      console.error = origErr;
    }
  } finally {
    globalThis.fetch = origFetch;
  }
  return recordResult("P7", "Worker SSRF blocklist, menu MIME guard & client-error rate limit", cases, failures, Date.now() - t0);
}

function checkP8(ctx, app) {
  const t0 = Date.now();
  const vr = ctx.JpgoVrptw;
  const failures = [];
  let cases = 0;
  if (!vr) return recordResult("P8", "VRPTW-lite solver", 1, [{ reason: "JpgoVrptw missing" }], 0);
  const rng = mulberry32(575757);
  const prefs = ["東京都", "京都府", "大阪府", "愛知縣", "福岡縣", "北海道", "神奈川縣", "兵庫縣", "宮城縣", "沖繩縣"];
  const byPref = new Map(prefs.map(pr => [pr, app.PLACES.filter(p => p.pref === pr && Number.isFinite(p.lat) && Number.isFinite(p.lng))]));
  const startDates = ["2026-10-10", "2026-10-12", "2026-10-14", "2026-12-20"];
  const savedStart = app.state.planStartDate;
  const savedArr = app.state.planArriveTime;
  const savedDep = app.state.planDepartTime;
  try {
    app.state.planArriveTime = "";
    app.state.planDepartTime = "";
    for (let t = 0; t < 80; t++) {
      const pr = prefs[t % prefs.length];
      const pool = byPref.get(pr) || [];
      if (pool.length < 12) continue;
      const nDays = 1 + (t % 4);
      const pace = [4, 6, 8, 10, 15, 20][t % 6];
      const copy = pool.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      const needed = Math.min(copy.length, nDays * pace);
      const days = [];
      let cur = 0;
      for (let d = 0; d < nDays; d++) {
        const sz = Math.floor((needed - cur) / (nDays - d));
        if (sz > 0) { days.push(copy.slice(cur, cur + sz).map(p => p.id)); cur += sz; }
      }
      if (!days.length) continue;
      const origLens = days.map(d => d.length);
      const origSet = new Set(days.flat());
      const plan = { title: "FV", days, travelMode: "pass", passIds: [], resolvedPassIds: [] };
      const iso0 = startDates[t % startDates.length];
      app.state.planStartDate = iso0;
      cases++;
      const res = vr.optimizePlan(plan, iso0, { subwayAware: (t % 2) === 0 });
      if (plan.days.length !== origLens.length) {
        failures.push({ t, reason: "day_count_changed" });
        continue;
      }
      for (let d = 0; d < origLens.length; d++) {
        if (plan.days[d].length !== origLens[d]) {
          failures.push({ t, d, reason: "day_len_changed", expected: origLens[d], got: plan.days[d].length });
          break;
        }
      }
      const outFlat = plan.days.flat();
      if (outFlat.length !== origSet.size || new Set(outFlat).size !== origSet.size || outFlat.some(id => !origSet.has(id))) {
        failures.push({ t, reason: "not_bijection" });
        continue;
      }
      if (res.conflictsAfter > res.conflictsBefore) {
        failures.push({ t, reason: "conflicts_increased", before: res.conflictsBefore, after: res.conflictsAfter });
      }
    }
  } finally {
    app.state.planStartDate = savedStart;
    app.state.planArriveTime = savedArr;
    app.state.planDepartTime = savedDep;
  }
  return recordResult("P8", "VRPTW-lite bijection, per-day length conservation & non-increasing conflicts", cases, failures, Date.now() - t0);
}

function checkP9(ctx, app) {
  const t0 = Date.now();
  const sw = ctx.JpgoSubway;
  const failures = [];
  let cases = 0;
  if (!sw?.findSubwayPath || !sw?.getDayOverlayPolylines) {
    return recordResult("P9", "Subway Dijkstra graph", 1, [{ reason: "findSubwayPath missing" }], 0);
  }
  const rng = mulberry32(909090);
  const prefs = ["東京都", "大阪府", "京都府", "愛知縣", "福岡縣", "北海道", "神奈川縣", "兵庫縣", "宮城縣", "沖繩縣"];
  const byPref = new Map(prefs.map(pr => [pr, app.PLACES.filter(p => p.pref === pr && Number.isFinite(p.lat) && Number.isFinite(p.lng))]));
  for (let i = 0; i < 200; i++) {
    const pr = prefs[i % prefs.length];
    const pool = byPref.get(pr) || [];
    if (pool.length < 4) continue;
    const a = pool[Math.floor(rng() * pool.length)];
    const b = pool[Math.floor(rng() * pool.length)];
    cases++;
    const pab = sw.findSubwayPath(a, b, "zh");
    const pba = sw.findSubwayPath(b, a, "zh");
    if (!Number.isFinite(pab.costKm) || pab.costKm < 0 || !Number.isFinite(pab.estMin) || pab.estMin < 0 || pab.transfers < 0) {
      failures.push({ i, pr, reason: "bad_path_metrics", pab });
      continue;
    }
    if (Math.abs(pab.costKm - pba.costKm) > 1e-6) {
      failures.push({ i, pr, reason: "asymmetric_dijkstra_cost", cab: pab.costKm, cba: pba.costKm });
      continue;
    }
    const ov = sw.getDayOverlayPolylines([a, b], "zh");
    for (const seg of ov) {
      if (!Array.isArray(seg.coords) || seg.coords.length < 2 || seg.coords.some(([la, ln]) => !Number.isFinite(la) || !Number.isFinite(ln))) {
        failures.push({ i, pr, reason: "invalid_overlay_polyline", seg });
        break;
      }
    }
  }
  return recordResult("P9", "Subway Dijkstra symmetry, non-negative bounds & valid polylines", cases, failures, Date.now() - t0);
}

async function checkP10(ctx, app) {
  const t0 = Date.now();
  const failures = [];
  let cases = 0;
  const rng = mulberry32(101010);
  const all = app.PLACES.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng));

  // 1) Compact ?p2= sync (b.) & async deflate-raw (z.) lossless round-trip bijection
  for (let i = 0; i < 100; i++) {
    const nDays = 1 + (i % 15);
    const perDay = 1 + ((i * 7) % 15);
    const days = [];
    for (let d = 0; d < nDays; d++) {
      const ids = [];
      const seen = new Set();
      while (ids.length < perDay) {
        const p = all[Math.floor(rng() * all.length)];
        if (!seen.has(p.id)) { seen.add(p.id); ids.push(p.id); }
      }
      days.push(ids);
    }
    cases++;
    const bTok = app.encodePlanCompactSync(days);
    const bDec = app.decodePlanCompactSync(bTok);
    if (JSON.stringify(bDec) !== JSON.stringify(days)) {
      failures.push({ i, reason: "sync_b_roundtrip_mismatch" });
      continue;
    }
    const zTok = await app.encodePlanCompactAsync(days);
    const zDec = await app.decodePlanCompactAsync(zTok);
    if (JSON.stringify(zDec) !== JSON.stringify(days)) {
      failures.push({ i, reason: "async_z_roundtrip_mismatch", prefix: zTok.slice(0, 2) });
      continue;
    }
    const totalStops = days.reduce((s, d) => s + d.length, 0);
    if (totalStops >= 12) {
      const legacy = app.encodePlanDays(days);
      if (!(zTok.length <= legacy.length)) {
        failures.push({ i, reason: "compact_not_shorter_or_equal_legacy", totalStops, zLen: zTok.length, legacyLen: legacy.length });
      }
    }
  }

  // 2) Today-Mode shiftRemainingDay(+30) bounds + skipAndReopt + undoReopt exact identity
  const tm = ctx.JpgoTodayMode;
  const savedPlan = app.state.plan;
  const savedCustom = app.state.planCustomTimes;
  const savedStart = app.state.planStartDate;
  const savedVisited = new Set(app.userState.visited);
  try {
    const sample = all.filter(p => p.pref === "東京都").slice(0, 12).map(p => p.id);
    const initDays = [sample.slice(0, 6), sample.slice(6, 12)];
    app.state.plan = { title: "FV-Today", days: initDays.map(d => d.slice()), travelMode: "pass", passIds: [], resolvedPassIds: [] };
    app.state.planCustomTimes = {};
    app.state.planStartDate = "2026-10-10";
    app.userState.visited.clear();

    cases++;
    const origSnap = JSON.stringify(app.state.plan.days);
    const shiftRes = tm.delayToday(0, 30);
    const sched = app.scheduleDayEvents(app.state.plan, 0);
    if (shiftRes.shiftedCount !== 6) failures.push({ reason: "shift_count_mismatch", got: shiftRes.shiftedCount });
    for (let k = 0; k < sched.stopEvents.length; k++) {
      const ev = sched.stopEvents[k];
      if (!(ev.startMin >= 0 && ev.startMin < ev.endMin && ev.endMin <= 1439)) {
        failures.push({ reason: "shifted_event_bounds_invalid", k, ev });
        break;
      }
      if (k > 0 && ev.startMin < sched.stopEvents[k - 1].endMin) {
        failures.push({ reason: "shifted_events_overlap", k, prev: sched.stopEvents[k - 1], cur: ev });
        break;
      }
    }
    cases++;
    tm.undoReopt(0);
    if (JSON.stringify(app.state.plan.days) !== origSnap || Object.keys(app.state.planCustomTimes).length !== 0) {
      failures.push({ reason: "undo_delay_failed" });
    }
    cases++;
    const skipRes = tm.skipAndReopt(0);
    if (skipRes.remainingCount !== 5 || app.state.plan.days[0].length !== 5) {
      failures.push({ reason: "skip_reopt_count_mismatch", skipRes, len: app.state.plan.days[0].length });
    }
    tm.undoReopt(0);
    if (JSON.stringify(app.state.plan.days) !== origSnap) {
      failures.push({ reason: "undo_skip_failed" });
    }
  } finally {
    app.state.plan = savedPlan;
    app.state.planCustomTimes = savedCustom;
    app.state.planStartDate = savedStart;
    app.userState.visited.clear();
    savedVisited.forEach(id => app.userState.visited.add(id));
  }
  return recordResult("P10", "Compact ?p2= lossless round-trip & Today-Mode re-optimizer undo identity", cases, failures, Date.now() - t0);
}

async function main() {
  const tStart = Date.now();
  const { ctx, app, verTag } = bootAppVm();
  const results = [];
  if (shouldRun("P1")) results.push(checkP1(ctx));
  if (shouldRun("P2")) results.push(checkP2(ctx));
  if (shouldRun("P3")) results.push(checkP3(ctx, app));
  if (shouldRun("P4")) results.push(checkP4(app));
  if (shouldRun("P5")) results.push(checkP5(ctx, app));
  if (shouldRun("P6")) results.push(checkP6(ctx, app));
  if (shouldRun("P7")) results.push(await checkP7());
  if (shouldRun("P8")) results.push(checkP8(ctx, app));
  if (shouldRun("P9")) results.push(checkP9(ctx, app));
  if (shouldRun("P10")) results.push(await checkP10(ctx, app));

  const passed = results.filter(r => r.status === "PASS").length;
  const failed = results.length - passed;
  const report = {
    version: verTag,
    timestamp: new Date().toISOString(),
    totalDurationMs: Date.now() - tStart,
    passed,
    failed,
    total: results.length,
    results,
  };

  if (evidencePath) {
    fs.mkdirSync(path.dirname(path.resolve(evidencePath)), { recursive: true });
    fs.writeFileSync(evidencePath, JSON.stringify(report, null, 2), "utf8");
  }

  if (wantJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`JPGO Formal Invariant Check (${verTag}) — ${passed}/${results.length} PASS (${report.totalDurationMs} ms)`);
    for (const r of results) {
      console.log(`  [${r.status}] ${r.id}: ${r.name} (${r.cases} cases, ${r.durationMs} ms)`);
      if (r.failureCount > 0) {
        console.log(`         ${r.failureCount} failures; sample:`, JSON.stringify(r.counterexamples.slice(0, 3)));
      }
    }
  }
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
