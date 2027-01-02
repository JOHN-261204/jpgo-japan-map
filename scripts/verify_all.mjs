// JPGO Automated Regression Verification Suite (Zero-Dependency Node.js)
// Run from repo root: node scripts/verify_all.mjs
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const readUtf8 = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const assert = (cond, msg) => {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
};

function checkJsSyntax(label, filePath) {
  const res = spawnSync(process.execPath, ["--check", filePath], { encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`Syntax check failed for ${label}:\n${res.stderr || res.stdout}`);
  }
}

function listFiles(relDir, ext) {
  const full = path.join(ROOT, relDir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full)
    .filter(f => f.endsWith(ext) && fs.statSync(path.join(full, f)).isFile())
    .sort()
    .map(f => path.join(relDir, f).replace(/\\/g, "/"));
}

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
  const listeners = new Map();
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
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener() {},
    dispatchEvent(ev) {
      const arr = listeners.get(ev?.type) || [];
      arr.forEach(fn => { try { fn(ev); } catch {} });
      return true;
    },
    querySelector() { return createElementStub("div"); },
    querySelectorAll() { return []; },
    getElementsByTagName() { return []; },
    closest() { return null; },
    contains() { return false; },
    matches() { return false; },
    focus() {},
    blur() {},
    click() { if (typeof this.onclick === "function") this.onclick({ target: this, preventDefault() {}, stopPropagation() {} }); },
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
  assert(startIdx >= 0, "Could not find main inline <script> in web/index.html");
  const endIdx = html.indexOf("</script>", startIdx);
  assert(endIdx > startIdx, "Could not find closing </script> for main inline script");
  return html.slice(startIdx + marker.length, endIdx);
}

function extractScriptSrcs(html) {
  const srcs = [];
  const re = /<script\s+src="\.\/([^"]+)"\s*><\/script>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    srcs.push(m[1]);
  }
  return srcs;
}

function extractChangelog(mainScript) {
  const m = /const CHANGELOG_ITEMS = (\[[\s\S]*?\n\s*\]);/.exec(mainScript);
  assert(m, "Could not locate CHANGELOG_ITEMS in web/index.html");
  return vm.runInNewContext(`(${m[1]})`);
}

async function run() {
  const fatalErrors = [];
  process.on("uncaughtException", err => {
    const msg = String(err?.message || err);
    if (!msg.includes("offline-test")) fatalErrors.push(`uncaughtException: ${msg}`);
  });
  process.on("unhandledRejection", err => {
    const msg = String(err?.message || err);
    if (!msg.includes("offline-test")) fatalErrors.push(`unhandledRejection: ${msg}`);
  });

  // ============================================================
  // A. Static Checks
  // ============================================================
  const workerSrc = readUtf8("src/worker.js");
  const indexHtml = readUtf8("web/index.html");
  const swSrc = readUtf8("web/sw.js");
  const verMatch = /const CACHE_VERSION = "v(\d+)";/.exec(workerSrc);
  assert(verMatch, "Missing CACHE_VERSION = \"vN\" in src/worker.js");
  const verNum = Number(verMatch[1]);
  const verTag = `v${verNum}`;

  const featureFiles = listFiles("web/features", ".js");
  const scriptFiles = listFiles("scripts", ".mjs");
  const syntaxTargets = [
    ...featureFiles,
    "web/sw.js",
    "web/places_data.js",
    "web/pilgrimage_data.js",
    "src/worker.js",
    "src/seo_catalog.js",
    ...scriptFiles,
  ].filter(f => fs.existsSync(path.join(ROOT, f)));

  for (const rel of syntaxTargets) {
    checkJsSyntax(rel, path.join(ROOT, rel));
  }

  const mainScript = extractInlineMainScript(indexHtml);
  const tmpMain = path.join(os.tmpdir(), `jpgo_verify_inline_${process.pid}.js`);
  fs.writeFileSync(tmpMain, mainScript, "utf8");
  try {
    checkJsSyntax("web/index.html<inline>", tmpMain);
  } finally {
    try { fs.unlinkSync(tmpMain); } catch {}
  }

  // No CARTO API-key-locked tile URLs (basemaps.cartocdn.com returns HTTP 200 watermark PNGs)
  assert(!readUtf8("web/features/poster_qr.js").includes("cartocdn.com"), "Forbidden cartocdn.com reference found in web/features/poster_qr.js");
  assert(!indexHtml.includes("cartocdn.com"), "Forbidden cartocdn.com reference found in web/index.html");

  // Version parity across worker.js, index.html, sw.js
  const versionedScriptMatches = indexHtml.match(new RegExp(`<script\\s+src="\\./[^"]*\\?v=${verNum}"`, "g")) || [];
  const expectedTotalSwCount = featureFiles.length + 2;
  let lazyFiles = [];
  if (verNum >= 52) {
    const lm = /const LAZY_FEATURE_FILES = (\[[\s\S]*?\]);/.exec(mainScript);
    assert(lm, "Missing LAZY_FEATURE_FILES in web/index.html for v52+");
    lazyFiles = vm.runInNewContext(`(${lm[1]})`);
    assert(Array.isArray(lazyFiles) && lazyFiles.length === 7, `Expected 7 LAZY_FEATURE_FILES, got ${lazyFiles.length}`);
    const expectedSyncCount = expectedTotalSwCount - lazyFiles.length;
    assert(
      versionedScriptMatches.length === expectedSyncCount,
      `Expected ${expectedSyncCount} sync ?v=${verNum} script tags in web/index.html, got ${versionedScriptMatches.length}`
    );
    const syncFeatureBases = (indexHtml.match(new RegExp(`<script\\s+src="\\./features/([^"?]+)\\?v=${verNum}"`, "g")) || [])
      .map(s => /\/features\/([^"?]+)/.exec(s)[1]);
    const combined = [...syncFeatureBases, ...lazyFiles].sort();
    const allBases = featureFiles.map(r => path.basename(r)).sort();
    assert(JSON.stringify(combined) === JSON.stringify(allBases), `Sync+Lazy features mismatch: ${combined.join(",")} vs ${allBases.join(",")}`);
    // No stale hardcoded (v49)/(v50)/(v51) in updateReadyBanner lines (exclude changelog prose)
    const updLines = indexHtml.split("\n").filter(l => l.includes("updateReadyBanner") && !l.trim().startsWith("{ v:"));
    for (const l of updLines) {
      assert(!/\(v(?:4[0-9]|5[01])\)/.test(l), `Stale hardcoded version in updateReadyBanner: ${l.trim()}`);
    }
    const koUpdLines = readUtf8("web/features/i18n_ko_zhcn.js").split("\n").filter(l => l.includes("updateReadyBanner"));
    for (const l of koUpdLines) {
      assert(!/\(v(?:4[0-9]|5[01])\)/.test(l), `Stale hardcoded version in i18n_ko_zhcn.js updateReadyBanner: ${l.trim()}`);
    }
  } else {
    assert(
      versionedScriptMatches.length === expectedTotalSwCount,
      `Expected ${expectedTotalSwCount} ?v=${verNum} script tags in web/index.html, got ${versionedScriptMatches.length}`
    );
  }
  assert(swSrc.includes(`jpgo-map-app-${verTag}`), `web/sw.js missing jpgo-map-app-${verTag}`);
  const swVerMatches = swSrc.match(new RegExp(`\\?v=${verNum}\\b`, "g")) || [];
  assert(
    swVerMatches.length === expectedTotalSwCount,
    `Expected ${expectedTotalSwCount} ?v=${verNum} entries in web/sw.js, got ${swVerMatches.length}`
  );

  // No stale ?v= on actual asset/script references (other than icon*?v=10 and current verNum)
  for (const [name, content] of [["web/index.html", indexHtml], ["web/sw.js", swSrc], ["src/worker.js", workerSrc]]) {
    const re = /(\.\/[A-Za-z0-9_./-]+)\?v=(\d+)/g;
    let m;
    while ((m = re.exec(content)) !== null) {
      const target = m[1];
      const n = Number(m[2]);
      if (target.includes("icon") && n === 10) continue;
      assert(n === verNum, `Stale version ?v=${n} on ${target} in ${name} (expected v=${verNum})`);
    }
  }

  // Every web/features/*.js must be referenced in sw.js (and in index.html sync or lazy list)
  for (const rel of featureFiles) {
    const base = path.basename(rel);
    assert(
      indexHtml.includes(`./features/${base}?v=${verNum}`) || lazyFiles.includes(base),
      `Feature ${base} not referenced in web/index.html`
    );
    assert(swSrc.includes(`./features/${base}?v=${verNum}`), `Feature ${base} not referenced in web/sw.js`);
  }

  // Vendor self-hosting enforcement (strict from v50+)
  const requiredVendorAssets = [
    "web/vendor/leaflet/leaflet.js",
    "web/vendor/leaflet/leaflet.css",
    "web/vendor/markercluster/leaflet.markercluster.js",
    "web/vendor/markercluster/MarkerCluster.css",
    "web/vendor/markercluster/MarkerCluster.Default.css",
    "web/vendor/leaflet-heat/leaflet-heat.js",
  ];
  if (verNum >= 50) {
    assert(!indexHtml.includes("unpkg.com"), "web/index.html must not reference unpkg.com in v50+");
    for (const v of requiredVendorAssets) {
      const full = path.join(ROOT, v);
      assert(fs.existsSync(full) && fs.statSync(full).size > 200, `Missing or tiny vendor asset: ${v}`);
      const swRef = "./" + v.replace(/^web\//, "");
      assert(swSrc.includes(swRef), `Vendor asset ${swRef} missing from web/sw.js CORE_ASSETS`);
    }
  }

  // Changelog check
  const changelog = extractChangelog(mainScript);
  assert(Array.isArray(changelog) && changelog.length > 0, "CHANGELOG_ITEMS is empty");
  assert(changelog[0].v === verTag, `CHANGELOG_ITEMS[0].v is ${changelog[0].v}, expected ${verTag}`);
  for (const langKey of ["zh", "en", "ja", "ko", "zh-CN"]) {
    assert(typeof changelog[0][langKey] === "string" && changelog[0][langKey].trim().length > 10, `CHANGELOG_ITEMS[0].${langKey} missing/empty`);
  }

  // ============================================================
  // B. Full Unmodified App Node VM Boot & Stress Test
  // ============================================================
  const elements = new Map();
  const getOrCreateEl = id => {
    const k = String(id || "");
    if (!elements.has(k)) elements.set(k, createElementStub("div", k));
    return elements.get(k);
  };

  let fetchCallCount = 0;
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

  const windowListeners = new Map();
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
    location: {
      href: "vm://jpgo-test/",
      origin: "vm://jpgo-test",
      protocol: "vm:",
      hostname: "jpgo-test",
      pathname: "/",
      search: "",
      hash: "",
      reload() {},
    },
    navigator: {
      language: "zh-TW",
      languages: ["zh-TW", "zh", "en"],
      userAgent: "node-verify-all",
      onLine: true,
      clipboard: { writeText: async () => {} },
      share: undefined,
      canShare: undefined,
      serviceWorker: undefined,
      geolocation: undefined,
    },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    requestIdleCallback: () => 0,
    cancelIdleCallback: () => {},
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    Image: class { set src(_v) {} },
    Audio: class { play() { return Promise.resolve(); } pause() {} addEventListener() {} },
    AudioContext: undefined,
    webkitAudioContext: undefined,
    speechSynthesis: { cancel() {}, speak() {}, getVoices: () => [] },
    SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } },
    Event: class { constructor(t) { this.type = t; } },
    CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    fetch: () => { fetchCallCount++; return Promise.reject(new Error("offline-test")); },
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    removeEventListener: () => {},
    dispatchEvent: (ev) => {
      const arr = windowListeners.get(ev?.type) || [];
      arr.forEach(fn => { try { fn(ev); } catch {} });
      return true;
    },
    open: () => null,
    alert: () => {},
    confirm: () => true,
    prompt: () => null,
    scrollTo: () => {},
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

  // Load scripts in exact index.html order (skip vendor scripts)
  const localScripts = extractScriptSrcs(indexHtml).filter(s => !s.startsWith("vendor/"));
  const expectedSyncBootCount = verNum >= 52 ? (expectedTotalSwCount - lazyFiles.length) : expectedTotalSwCount;
  assert(localScripts.length === expectedSyncBootCount, `Unexpected local script count in index.html: ${localScripts.length} (expected ${expectedSyncBootCount})`);
  for (const s of localScripts) {
    const cleanRel = "web/" + s.split("?")[0];
    vm.runInContext(readUtf8(cleanRel), ctx, { filename: cleanRel });
  }
  vm.runInContext(mainScript, ctx, { filename: "web/index.html<inline>" });

  const app = ctx.JPGO_APP;
  assert(app && Array.isArray(app.PLACES), "JPGO_APP not initialized");
  const masterForCount = JSON.parse(readUtf8("data/places_master.json"));
  assert(Array.isArray(masterForCount) && masterForCount.length >= 3714, `Bad master length: ${masterForCount?.length}`);
  assert(app.PLACES.length === masterForCount.length, `Expected ${masterForCount.length} places, got ${app.PLACES.length}`);

  // Phase 1 (v52+): verify sync-only boot works cleanly before lazy modules load
  let osmAccessStats = null;
  if (verNum >= 52) {
    const wcCnt = app.PLACES.filter(p => p.wc).length;
    const vgCnt = app.PLACES.filter(p => p.vg).length;
    const hlCnt = app.PLACES.filter(p => p.hl).length;
    const chCnt = app.PLACES.filter(p => p.ch).length;
    osmAccessStats = { wc: wcCnt, vg: vgCnt, hl: hlCnt, ch: chCnt, sum: wcCnt + vgCnt + hlCnt + chCnt };
    assert(osmAccessStats.sum > 0, `Expected non-zero OSM wc/vg/hl/ch tags in places_data.js, got ${JSON.stringify(osmAccessStats)}`);
    getOrCreateEl("planAreaSelect").value = "pref:京都府";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "pass";
    assert(app.generateTripPlan() === true, "Sync-only v52 boot generateTripPlan failed");
    // Now load lazy modules for Phase 2 full 5-lang + 270-combo stress tests
    ctx.__JPGO_PRELOADED_FEATURES = new Set(lazyFiles);
    for (const lf of lazyFiles) {
      vm.runInContext(readUtf8(`web/features/${lf}`), ctx, { filename: `web/features/${lf}` });
    }
    app.ensureExtraI18nMerged?.();
  }

  // 5-way I18N key parity
  const i18nObj = vm.runInContext("I18N", ctx);
  const langs = ["zh", "zh-CN", "en", "ja", "ko"];
  const zhKeys = Object.keys(i18nObj.zh).sort();
  for (const lk of langs) {
    assert(i18nObj[lk], `Missing I18N.${lk}`);
    const k = Object.keys(i18nObj[lk]).sort();
    const missing = zhKeys.filter(x => !(x in i18nObj[lk]));
    const extra = k.filter(x => !(x in i18nObj.zh));
    assert(missing.length === 0, `I18N.${lk} missing keys: ${missing.join(", ")}`);
    assert(extra.length === 0, `I18N.${lk} extra keys: ${extra.join(", ")}`);
  }

  // Stress test: 5 languages × paces × days × modes
  const paces = [1, 2, 4, 6, 8, 10, 15, 20, 30];
  const dayCounts = [1, 3, 15];
  const modes = ["drive", "pass"];
  let comboCount = 0;

  getOrCreateEl("planAreaSelect").value = "pref:京都府";
  getOrCreateEl("planStyleSelect").value = "sights_food";
  getOrCreateEl("planRouteModeSelect").value = "driving";
  getOrCreateEl("planArriveAirportSelect").value = "auto";
  getOrCreateEl("planDepartAirportSelect").value = "same";

  for (const lk of langs) {
    vm.runInContext(`applyLanguage(${JSON.stringify(lk)}, false, false, false)`, ctx);
    for (const mode of modes) {
      app.state.planTravelMode = mode;
      app.state.planSource = "area";
      for (const days of dayCounts) {
        getOrCreateEl("planDaysSelect").value = String(days);
        for (const pace of paces) {
          getOrCreateEl("planPaceSelect").value = String(pace);
          const ok = app.generateTripPlan();
          assert(ok === true, `generateTripPlan failed for lang=${lk}, mode=${mode}, days=${days}, pace=${pace}`);
          assert(app.state.plan && app.state.plan.days.length >= 1, "Empty plan days");
          const html = getOrCreateEl("planDaysContainer").innerHTML;
          assert(html.includes("plan-day-card"), `Missing plan-day-card for lang=${lk}, mode=${mode}, days=${days}, pace=${pace}`);
          comboCount++;
        }
      }
    }
  }

  // Check hotel & ramen detail sheets + renderPlanUI
  vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
  const hotel = app.PLACES.find(p => p.cat === "溫泉・住宿飯店") || app.PLACES[0];
  const ramen = app.PLACES.find(p => p.cat === "拉麵・麵類") || app.PLACES[1];
  assert(hotel && ramen, "Could not find hotel/ramen sample places");
  ctx.focusPlaceById(hotel.id);
  ctx.focusPlaceById(ramen.id);
  app.renderPlanUI();

  // ============================================================
  // C. v50+ Feature & Worker Route Checks
  // ============================================================
  let v50Stats = null;
  if (verNum >= 50) {
    // Error beacon must NOT call fetch under vm: protocol
    const fetchesBeforeBeacon = fetchCallCount;
    windowListeners.get("error")?.forEach(fn => fn({ message: "test-vm-err", filename: "test.js", lineno: 1, colno: 1 }));
    assert(fetchCallCount === fetchesBeforeBeacon, "JpgoErrorBeacon must not call fetch when protocol is not http/https");

    // Generate 3-day Kyoto plan with airport anchor and late arrival
    getOrCreateEl("planAreaSelect").value = "pref:京都府";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    getOrCreateEl("planArriveAirportSelect").value = "KIX";
    getOrCreateEl("planDepartAirportSelect").value = "same";
    app.state.planTravelMode = "pass";
    app.state.planArriveTime = "16:00";
    app.state.planDepartTime = "18:00";
    app.generateTripPlan();

    // JpgoHealth checks
    assert(ctx.JpgoHealth && typeof ctx.JpgoHealth.analyze === "function", "JpgoHealth missing");
    const hReport = ctx.JpgoHealth.analyze();
    assert(Number.isFinite(hReport.score) && hReport.score >= 0 && hReport.score <= 100, `Bad health score: ${hReport.score}`);
    assert(Array.isArray(hReport.issues), "Health issues not array");
    ctx.JpgoHealth.openModal();
    for (let i = 0; i < hReport.issues.length; i++) {
      if (hReport.issues[i].fixable && hReport.issues[i].fix?.type !== "editTime") {
        // Re-analyze first so index stays valid
        const fresh = ctx.JpgoHealth.analyze();
        const fixIdx = fresh.issues.findIndex(x => x.fixable && x.fix?.type !== "editTime");
        if (fixIdx >= 0) ctx.JpgoHealth.fix(fixIdx);
      }
    }
    ctx.JpgoHealth.fixAll();

    // Re-generate fresh 3-day plan for smart swap test
    app.generateTripPlan();
    assert(ctx.JpgoSmartSwap && typeof ctx.JpgoSmartSwap.getCandidates === "function", "JpgoSmartSwap missing");
    const usedBefore = new Set(app.state.plan.days.flat());
    const oldFirstId = app.state.plan.days[0][0];
    const cands = ctx.JpgoSmartSwap.getCandidates(0, 0);
    assert(Array.isArray(cands) && cands.length > 0 && cands.length <= 5, `Bad swap candidate count: ${cands.length}`);
    const candIds = new Set();
    for (const c of cands) {
      assert(!usedBefore.has(c.place.id), `Swap candidate ${c.place.id} already in plan`);
      assert(!candIds.has(c.place.id), `Duplicate swap candidate ${c.place.id}`);
      candIds.add(c.place.id);
    }
    ctx.JpgoSmartSwap.open(0, 0);
    ctx.planReplaceStop(0, 0, cands[0].place.id);
    assert(app.state.plan.days[0].includes(cands[0].place.id) && !app.state.plan.days[0].includes(oldFirstId), "planReplaceStop did not update stop");

    // JpgoLuggage checks
    assert(ctx.JpgoLuggage && typeof ctx.JpgoLuggage.buildDayLuggageHtml === "function", "JpgoLuggage missing");
    const stops0 = app.state.plan.days[0].map(id => app.placeById.get(id)).filter(Boolean);
    const anchors0 = app.getDayStartEndAnchors(app.state.plan, 0);
    const lugArriveHtml = ctx.JpgoLuggage.buildDayLuggageHtml({
      dayIdx: 0, nDays: 3, stops: stops0,
      startAnchor: anchors0.startAnchor || { kind: "airport", name: "KIX", lat: 34.4347, lng: 135.244 },
      endAnchor: anchors0.endAnchor,
    });
    assert(lugArriveHtml.includes("luggage-gap-card"), "JpgoLuggage arrival card missing");
    const lugMidHtml = ctx.JpgoLuggage.buildDayLuggageHtml({ dayIdx: 1, nDays: 3, stops: stops0, startAnchor: { kind: "stay" }, endAnchor: { kind: "stay" } });
    assert(lugMidHtml === "", "JpgoLuggage should return empty on middle stay day");

    // Live HUD localized 14 phrase cards across 5 languages
    assert(ctx.JpgoLiveHud, "JpgoLiveHud missing");
    for (const lk of langs) {
      vm.runInContext(`applyLanguage(${JSON.stringify(lk)}, false, false, false)`, ctx);
      ctx.JpgoLiveHud.open();
      ctx.JpgoLiveHud.setTab("phrase");
      const bodyHtml = getOrCreateEl("jpgoFeatureModalBody").innerHTML;
      assert(bodyHtml.includes("hud-phrase-pills"), `Phrase pills missing in ${lk}`);
      const pillCount = (bodyHtml.match(/pickPhrase\(\d+\)/g) || []).length;
      assert(pillCount === 14, `Expected 14 phrase cards in ${lk}, got ${pillCount}`);
      if (lk === "en") assert(bodyHtml.includes("Restroom") || bodyHtml.includes("Wait"), "EN phrase card labels not localized");
      if (lk === "ko") assert(bodyHtml.includes("화장실") || bodyHtml.includes("대기"), "KO phrase card labels not localized");
    }

    // Worker direct import check
    const workerMod = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker = workerMod.default;
    const mockEnv = { ASSETS: { fetch: async () => new Response("ok", { status: 200 }) } };

    const healthRes = await worker.fetch(new Request("https://jpgo.test/api/health"), mockEnv, {});
    const healthJson = await healthRes.json();
    assert(healthRes.status === 200 && healthJson.version === verTag, `Worker health failed: ${JSON.stringify(healthJson)}`);
    assert(Array.isArray(healthJson.endpoints) && healthJson.endpoints.includes("/api/client-error"), "Worker endpoints missing /api/client-error");

    const optRes = await worker.fetch(new Request("https://jpgo.test/api/client-error", { method: "OPTIONS" }), mockEnv, {});
    assert(optRes.status === 204, `OPTIONS /api/client-error returned ${optRes.status}`);

    const origErr = console.error;
    let loggedErr = false;
    console.error = (...args) => { if (String(args[0] || "").includes("JPGO_CLIENT_ERROR")) loggedErr = true; };
    const errRes = await worker.fetch(new Request("https://jpgo.test/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "127.0.0.1" },
      body: JSON.stringify({ v: verTag, kind: "error", msg: "verify test", src: "test.js", line: 42, col: 7, lang: "zh", path: "/", ua: "node" }),
    }), mockEnv, {});
    console.error = origErr;
    const errJson = await errRes.json();
    assert(errRes.status === 200 && errJson.ok === true && loggedErr, "POST /api/client-error failed");

    v50Stats = {
      healthScoreBefore: hReport.score,
      healthIssueCount: hReport.issues.length,
      swapCandidates: cands.length,
      phraseCards: 14,
      workerClientErrorOk: true,
    };
  }

  // ============================================================
  // D. v51+ Feature, OG PNG & Expanded SEO (283 Pages) Checks
  // ============================================================
  let v51Stats = null;
  if (verNum >= 51) {
    vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);

    // 1. OG PNG checks: default.png + all 47 prefectures
    const seoMod = await import(pathToFileURL(path.join(ROOT, "src/seo_catalog.js")).href);
    const prefSlugs = Object.keys(seoMod.SEO_PREFS);
    assert(prefSlugs.length === 47, `Expected 47 SEO_PREFS, got ${prefSlugs.length}`);
    const ogExpected = ["default", ...prefSlugs];
    for (const slug of ogExpected) {
      const p = path.join(ROOT, "web/og", `${slug}.png`);
      assert(fs.existsSync(p), `Missing OG PNG: web/og/${slug}.png`);
      const buf = fs.readFileSync(p);
      assert(buf.length >= 5120 && buf.length <= 250000, `Unexpected OG PNG size for ${slug}.png: ${buf.length}`);
      assert(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47, `Bad PNG signature: ${slug}.png`);
    }

    // 2. Fresh 3-day Kyoto plan
    getOrCreateEl("planAreaSelect").value = "pref:京都府";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "pass";
    app.state.planArriveTime = "";
    app.state.planDepartTime = "";
    app.generateTripPlan();

    // 3. JpgoTodayMode checks (live, countdown, preview)
    assert(ctx.JpgoTodayMode, "JpgoTodayMode missing");
    const todayIso = ctx.JpgoTodayMode.getJapanNowIso().iso;
    app.state.planStartDate = todayIso;
    ctx.JpgoTodayMode.renderBanner(app.state.plan);
    assert(getOrCreateEl("planTodayBanner").innerHTML.includes("is-live"), "TodayMode live banner missing");
    app.state.planStartDate = app.addDaysToIsoDate(todayIso, 10).iso;
    ctx.JpgoTodayMode.renderBanner(app.state.plan);
    assert(getOrCreateEl("planTodayBanner").innerHTML.includes("is-countdown"), "TodayMode countdown banner missing");
    ctx.JpgoTodayMode.setPreview(0);
    assert(getOrCreateEl("planTodayBanner").innerHTML.includes("is-preview"), "TodayMode preview banner missing");
    ctx.JpgoTodayMode.exitPreview();

    // 4. JpgoShopBag checks (tax-free gap & 7kg overweight)
    assert(ctx.JpgoShopBag, "JpgoShopBag missing");
    ctx.JpgoShopBag.clearAll();
    ctx.JpgoShopBag.setLimitKg(7);
    ctx.JpgoShopBag.addItem({ name: "Test Snack", jpy: 3000, qty: 1, grams: 4000, store: "唐吉訶德", taxRate: 0.08 });
    const s1 = ctx.JpgoShopBag.getSummary();
    assert(s1.storeRows[0].qualified === false && s1.storeRows[0].gapJpy === 2500, `Unexpected tax gap: ${JSON.stringify(s1)}`);
    ctx.JpgoShopBag.addItem({ name: "Test Heavy", jpy: 3000, qty: 1, grams: 3500, store: "唐吉訶德", taxRate: 0.10 });
    const s2 = ctx.JpgoShopBag.getSummary();
    assert(s2.storeRows[0].qualified === true && s2.weightStatus === "over", `Unexpected bag summary 2: ${JSON.stringify(s2)}`);
    ctx.JpgoTaxFx.openModal("bag");
    assert(getOrCreateEl("jpgoFeatureModalBody").innerHTML.includes("shop-bag-wrap"), "TaxFx bag tab failed to render");

    // 5. JpgoGpsCheckin proximity (40m hit vs 500m miss)
    assert(ctx.JpgoGpsCheckin, "JpgoGpsCheckin missing");
    const firstStop = app.placeById.get(app.state.plan.days[0][0]);
    const hit40 = ctx.JpgoGpsCheckin.checkProximity(firstStop.lat + 0.00036, firstStop.lng, 150);
    assert(hit40 && hit40.place.id === firstStop.id && hit40.meters <= 150, `Expected 40m hit, got ${JSON.stringify(hit40)}`);
    const miss500 = ctx.JpgoGpsCheckin.checkProximity(firstStop.lat + 0.005, firstStop.lng, 150);
    assert(miss500 === null || miss500.place.id !== firstStop.id, "Expected 500m offset to miss firstStop");

    // 6. Full-day rain swap + undo
    assert(ctx.JpgoWeather && typeof ctx.JpgoWeather.undoRainSwap === "function", "JpgoWeather.undoRainSwap missing");
    const origDay0 = app.state.plan.days[0].slice();
    const swappedCnt = ctx.JpgoWeather.swapRainyDayToIndoor(0);
    if (swappedCnt > 0) {
      assert(ctx.JpgoWeather.hasRainUndo(0) === true, "Rain undo backup missing after swap");
      ctx.JpgoWeather.undoRainSwap(0);
      assert(JSON.stringify(app.state.plan.days[0]) === JSON.stringify(origDay0), "Rain undo did not restore Day 1");
    }

    // 7. ICS VALARM reminders
    const icsOut = app.buildPlanIcsContent(app.state.plan, todayIso, false);
    assert(icsOut && icsOut.icsText.includes("BEGIN:VALARM"), "ICS missing BEGIN:VALARM");
    assert(icsOut.icsText.includes("TRIGGER:-PT15M") && icsOut.icsText.includes("TRIGGER:-PT30M"), "ICS missing -PT15M / -PT30M triggers");

    // 8. JpgoSnapshots save/list/restore
    assert(ctx.JpgoSnapshots, "JpgoSnapshots missing");
    const savedSnap = ctx.JpgoSnapshots.saveCurrent("Verify A");
    assert(savedSnap && ctx.JpgoSnapshots.loadSnapshots().length >= 1, "Snapshot save failed");
    ctx.JpgoSnapshots.openModal();
    assert(ctx.JpgoSnapshots.restore(savedSnap.id) === true, "Snapshot restore failed");

    // 9. JpgoWheel open & synchronous spin in VM
    assert(ctx.JpgoWheel, "JpgoWheel missing");
    ctx.JpgoWheel.openModal();
    const win = ctx.JpgoWheel.spin();
    assert(typeof win === "string" && win.length > 0, "Wheel spin did not return winner");

    // 10. Worker v51+ SEO routes & OG tags (dynamic catalog count)
    const workerMod = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker = workerMod.default;
    const mockEnv = { ASSETS: { fetch: async () => new Response("ok", { status: 200 }) } };
    const expectedSeoCount =
      Object.keys(seoMod.SEO_PREFS).length +
      Object.keys(seoMod.SEO_COMBOS).length +
      Object.keys(seoMod.SEO_ANIME).length +
      Object.keys(seoMod.SEO_PASSES).length;
    assert(expectedSeoCount >= 283, `Unexpected SEO page count in catalog: ${expectedSeoCount}`);

    const healthRes = await worker.fetch(new Request("https://jpgo.test/api/health"), mockEnv, {});
    const healthJson = await healthRes.json();
    assert(healthJson.version === verTag && healthJson.seoPageCount === expectedSeoCount, `Worker v51+ health failed: ${JSON.stringify(healthJson)} (expected seoPageCount=${expectedSeoCount})`);

    const animeRes = await worker.fetch(new Request("https://jpgo.test/guide/anime/bocchi-the-rock"), mockEnv, {});
    const animeHtml = await animeRes.text();
    assert(animeRes.status === 200 && animeHtml.includes("og:image") && animeHtml.includes("/?anime=328609"), "Anime SSR route failed");

    const passRes = await worker.fetch(new Request("https://jpgo.test/guide/pass/tokyo_subway"), mockEnv, {});
    const passHtml = await passRes.text();
    assert(passRes.status === 200 && passHtml.includes("/?pass=tokyo_subway"), "Pass SSR route failed");

    const kyotoRes = await worker.fetch(new Request("https://jpgo.test/kyoto"), mockEnv, {});
    const kyotoHtml = await kyotoRes.text();
    assert(kyotoRes.status === 200 && kyotoHtml.includes("/og/kyoto.png"), "Kyoto OG image tag missing");

    const siteRes = await worker.fetch(new Request("https://jpgo.test/sitemap.xml"), mockEnv, {});
    const siteXml = await siteRes.text();
    assert(siteRes.status === 200 && siteXml.includes("/guide/anime/bocchi-the-rock") && siteXml.includes("/guide/pass/tokyo_subway"), "Sitemap missing anime/pass URLs");

    v51Stats = {
      ogPngs: ogExpected.length,
      seoPages: healthJson.seoPageCount,
      rainSwappedAndUndone: swappedCnt,
      icsValarmOk: true,
      gps40mHit: hit40.meters,
      wheelWinner: win,
    };
  }

  // ============================================================
  // E. v57+ SpaceX Zero-Cost Upgrades & Telemetry Benchmark Loop (#5)
  // ============================================================
  let v57Stats = null;
  if (verNum >= 57) {
    // 1. Cold-boot places_data.js payload check & shard lossless check vs data/places_master.json
    const coreSrc = readUtf8("web/places_data.js");
    const placesBootBytesRaw = Buffer.byteLength(coreSrc);
    const placesBootBytesGzip = zlib.gzipSync(coreSrc).length;
    const placesBootBytesBr = zlib.brotliCompressSync(coreSrc).length;
    assert(placesBootBytesRaw < 350000, `places_data.js cold boot too large: ${placesBootBytesRaw} B`);

    const masterPath = path.join(ROOT, "data/places_master.json");
    assert(fs.existsSync(masterPath), "Missing data/places_master.json");
    const master = JSON.parse(fs.readFileSync(masterPath, "utf8"));
    assert(master.length >= 3714 && app.PLACES.length === master.length, `Bad master length: ${master.length}`);
    const regions = ctx.JPGO_SHARD_META?.regions || [];
    assert(regions.length === 8, `Expected 8 regions, got ${regions.length}`);
    for (let i = 0; i < regions.length; i++) {
      const shardRel = `web/data/shard_${i}.js`;
      assert(fs.existsSync(path.join(ROOT, shardRel)), `Missing shard ${shardRel}`);
      vm.runInContext(readUtf8(shardRel), ctx, { filename: shardRel });
    }
    let shardDiffs = 0;
    for (const orig of master) {
      const p = app.placeById.get(orig.id);
      if (!p || p.url !== orig.u || p.note !== (orig.n || "") || p.im !== (orig.im || "") || p.cu !== (orig.cu || "") || p.ph !== (orig.ph || "") || p.ws !== (orig.ws || "")) {
        shardDiffs++;
      }
    }
    assert(shardDiffs === 0, `Shard hydration mismatch on ${shardDiffs} places`);

    // 2. Benchmark across 10 metro cities (3d x 6 pass mode)
    const benchPrefs = ["東京都", "京都府", "大阪府", "愛知縣", "福岡縣", "北海道", "神奈川縣", "兵庫縣", "宮城縣", "沖繩縣"];
    let healthSum = 0, closedCnt = 0, outsideCnt = 0, noLunchCnt = 0, xferSum = 0, xferDays = 0;
    const optTimes = [];
    for (const pr of benchPrefs) {
      getOrCreateEl("planAreaSelect").value = `pref:${pr}`;
      getOrCreateEl("planDaysSelect").value = "3";
      getOrCreateEl("planPaceSelect").value = "6";
      getOrCreateEl("planStyleSelect").value = "sights_food";
      getOrCreateEl("planArriveAirportSelect").value = "auto";
      getOrCreateEl("planDepartAirportSelect").value = "same";
      app.state.planTravelMode = "pass";
      app.state.planSource = "area";
      app.state.planStartDate = "2026-10-10";
      app.state.planArriveTime = "";
      app.state.planDepartTime = "";
      app.generateTripPlan();
      const rep = ctx.JpgoHealth.analyze();
      healthSum += rep.score;
      for (const it of rep.issues) {
        if (it.id.startsWith("closed:")) closedCnt++;
        else if (it.id.startsWith("outside:")) outsideCnt++;
        else if (it.id.startsWith("nolunch:")) noLunchCnt++;
      }
      for (const dIds of app.state.plan.days) {
        const stops = dIds.map(id => app.placeById.get(id)).filter(Boolean);
        const info = ctx.JpgoSubway.summarizeDayCorridor(stops, "zh");
        if (info) { xferSum += info.transfers; xferDays++; }
        const t0 = performance.now();
        app.optimizeDayOrder(stops, null, null, { subwayAware: true });
        optTimes.push(performance.now() - t0);
      }
    }
    optTimes.sort((a, b) => a - b);
    const opt2P95Ms = Number(optTimes[Math.min(optTimes.length - 1, Math.floor(optTimes.length * 0.95))].toFixed(2));
    assert(opt2P95Ms < 15, `optimizeDayOrder P95 too slow: ${opt2P95Ms} ms`);

    // 3. Subway Dijkstra + colored overlay check on Tokyo
    const tkStops = app.PLACES.filter(p => p.pref === "東京都" && (ctx.JpgoSubway.snapPlace(p)?.best?.distKm ?? 99) <= 1.0).slice(0, 8);
    const ovLines = ctx.JpgoSubway.getDayOverlayPolylines(tkStops, "zh");
    assert(Array.isArray(ovLines) && ovLines.length > 0 && ctx.JpgoSubway.GRAPH_NODE_COUNT > 100, "Subway Dijkstra overlay missing");

    // 4. Compact ?p2= share URL benchmark on 5d x 10 Tokyo
    getOrCreateEl("planAreaSelect").value = "pref:東京都";
    getOrCreateEl("planDaysSelect").value = "5";
    getOrCreateEl("planPaceSelect").value = "10";
    app.state.planTravelMode = "pass";
    app.generateTripPlan();
    const leg50 = app.encodePlanDays(app.state.plan.days);
    const cmp50 = await app.encodePlanCompactAsync(app.state.plan.days);
    const dec50 = await app.decodePlanCompactAsync(cmp50);
    assert(JSON.stringify(dec50) === JSON.stringify(app.state.plan.days), "Compact ?p2= 50-stop round-trip failed");
    const shareUrlSavingsPct = Number(((1 - cmp50.length / leg50.length) * 100).toFixed(1));

    // 5. Today-Mode re-optimizer smoke
    const todaySaved = JSON.stringify(app.state.plan.days);
    ctx.JpgoTodayMode.delayToday(0, 30);
    ctx.JpgoTodayMode.undoReopt(0);
    assert(JSON.stringify(app.state.plan.days) === todaySaved, "Today-Mode undo failed");

    // 6. Budget Cash-Only Risk + Live HUD offline menu glossary
    const bgt = ctx.JpgoBudget.estimateBudget(app.state.plan, "mid");
    assert(bgt.cashRisk && bgt.cashRisk.recommendedCashJpy >= 10000, `Missing budget cashRisk: ${JSON.stringify(bgt.cashRisk)}`);
    assert(ctx.JpgoLiveHud.MENU_QUICK_GLOSSARY.length >= 40 && ctx.JpgoLiveHud.lookupLocalMenuGlossary("食券").length === 1, "Menu glossary missing");
    ctx.JpgoLiveHud.setTab("menu");
    assert(getOrCreateEl("jpgoFeatureModalBody").innerHTML.includes("hud-menu-glossary"), "HUD menu tab failed to render");

    // 7. Worker POST /api/translate-menu checks
    const workerMod = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker = workerMod.default;
    const hJson = await (await worker.fetch(new Request("https://jpgo.test/api/health"), {}, {})).json();
    assert(hJson.endpoints.includes("/api/translate-menu"), "Worker /api/health missing /api/translate-menu");
    const optM = await worker.fetch(new Request("https://jpgo.test/api/translate-menu", { method: "OPTIONS" }), {}, {});
    assert(optM.status === 204, `OPTIONS /api/translate-menu returned ${optM.status}`);
    const badMime = await worker.fetch(new Request("https://jpgo.test/api/translate-menu", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.50" },
      body: JSON.stringify({ imageDataUrl: "data:image/svg+xml;base64,PHN2Zy8+AAAAAAAAAAAAAAAA" }),
    }), {}, {});
    assert(badMime.status === 400, `Bad MIME returned ${badMime.status}`);
    const mockAiRes = await worker.fetch(new Request("https://jpgo.test/api/translate-menu", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.51" },
      body: JSON.stringify({ menuText: "豚骨ラーメン 980円", lang: "zh" }),
    }), { AI: { run: async () => ({ response: JSON.stringify({ summary: "拉麵", items: [{ ja: "豚骨ラーメン", translated: "豚骨拉麵", price: "¥980", allergen: "pork" }] }) }) } }, {});
    const mockAiJson = await mockAiRes.json();
    assert(mockAiRes.status === 200 && mockAiJson.ok === true && mockAiJson.items.length === 1, `Mock AI translate-menu failed: ${JSON.stringify(mockAiJson)}`);
    const noAiRes = await worker.fetch(new Request("https://jpgo.test/api/translate-menu", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.52" },
      body: JSON.stringify({ menuText: "味噌ラーメン" }),
    }), {}, {});
    const noAiJson = await noAiRes.json();
    assert(noAiRes.status === 200 && noAiJson.ok === false && noAiJson.fallback === true, "Missing AI fallback failed");

    v57Stats = {
      placesBootBytesRaw,
      placesBootBytesGzip,
      placesBootBytesBr,
      shardDiffs,
      opt2P95Ms,
      avgHealthScore: Number((healthSum / benchPrefs.length).toFixed(2)),
      closedDayTotal: closedCnt,
      outsideHoursTotal: outsideCnt,
      hoursConflictsTotal: closedCnt + outsideCnt,
      noLunchTotal: noLunchCnt,
      avgSubwayTransfers: xferDays ? Number((xferSum / xferDays).toFixed(2)) : 0,
      subwayGraphNodes: ctx.JpgoSubway.GRAPH_NODE_COUNT,
      shareUrl50LegacyLen: leg50.length,
      shareUrl50CompactLen: cmp50.length,
      shareUrlSavingsPct,
      translateMenuOk: true,
    };
  }

  // ============================================================
  // F. v59+ Mobile BGM Visibility, Recovery & Collapsed Clipping Guards
  // ============================================================
  let v59Stats = null;
  if (verNum >= 59) {
    assert(indexHtml.includes('id="btnMobBgmToggle"'), "Missing mobile handle BGM button (#btnMobBgmToggle)");
    const collapsedDockMatch = /\.app-sheet\.state-collapsed\s+\.speed-yt-dock\s*\{([\s\S]*?)\}/.exec(indexHtml);
    assert(collapsedDockMatch, "Missing .app-sheet.state-collapsed .speed-yt-dock clipping rule");
    assert(!/display\s*:\s*none/i.test(collapsedDockMatch[1]), "Collapsed dock rule must not use display:none (preserves mobile audio)");
    assert(collapsedDockMatch[1].includes("left: -9999px"), "Collapsed dock rule must move YouTube OOPIF off-screen (left: -9999px)");
    assert(indexHtml.includes(".app-sheet.state-collapsed .speed-yt-frame-wrap"), "Missing .app-sheet.state-collapsed .speed-yt-frame-wrap 1x1 guard");
    assert(indexHtml.includes('closest("#btnMobBgmToggle")'), "Missing #btnMobBgmToggle guard in setupMobileSheetGestures");

    // Verify syncPlanPaceStyle updates both desktop and mobile BGM toggles
    getOrCreateEl("planPaceSelect").value = "10";
    app.state.bgmArmed = true;
    app.state.bgmMuted = false;
    app.syncPlanPaceStyle(true);
    const deskBgm = getOrCreateEl("btnSpeedBgmToggle");
    const mobBgm = getOrCreateEl("btnMobBgmToggle");
    assert(deskBgm.style.display === "inline-flex" && mobBgm.style.display === "inline-flex", "Both BGM toggle buttons must show for pace 10");
    assert(mobBgm.classList.contains("is-playing"), "Mobile BGM pill should have is-playing class when active");

    // Verify userPlayNow keeps dock visible
    ctx.SpeedBgmEngine.userPlayNow();
    assert(getOrCreateEl("speedYtDock").classList.contains("show"), "speedYtDock must stay visible after userPlayNow()");

    // Mute back cleanly
    app.state.bgmMuted = true;
    app.syncPlanPaceStyle(true);
    assert(mobBgm.classList.contains("is-muted") && !mobBgm.classList.contains("is-playing"), "Mobile BGM pill should reflect muted state");

    v59Stats = {
      mobBgmPillOk: true,
      collapsedClipRuleOk: true,
      userPlayNowDockVisible: true,
    };
  }

  // ============================================================
  // G. v61+ Offline Ticket Vault, Official Coupons & Self-Drive Car-Nav Kit
  // ============================================================
  let v61Stats = null;
  if (verNum >= 61) {
    assert(indexHtml.includes('id="btnOpenWallet"'), "Missing #btnOpenWallet in web/index.html");
    assert(indexHtml.includes('id="btnOpenCoupons"'), "Missing #btnOpenCoupons in web/index.html");
    assert(indexHtml.includes('id="btnOpenDriveKit"'), "Missing #btnOpenDriveKit in web/index.html");
    assert(indexHtml.includes('id="jpgoPassFullscreen"'), "Missing #jpgoPassFullscreen in web/index.html");
    assert(ctx.JpgoWallet && ctx.JpgoCoupons && ctx.JpgoDriveKit, "Missing JpgoWallet/JpgoCoupons/JpgoDriveKit globals");

    // 1. Offline Wallet CRUD + Fullscreen pass viewer
    const fetchesBeforeWallet = fetchCallCount;
    const savedTkt = await ctx.JpgoWallet.saveTicket({
      title: "Visit Japan Web Test",
      category: "vjw",
      dayIdx: 0,
      codeText: "VJW-VERIFY-61",
      note: "Gate A",
    });
    assert(savedTkt && /^tkt_[a-z0-9_]+$/.test(savedTkt.id), "saveTicket returned invalid id");
    const day0Tkts = ctx.JpgoWallet.getTicketsForDay(0);
    assert(day0Tkts.some(t => t.id === savedTkt.id), "getTicketsForDay(0) missing saved ticket");
    ctx.JpgoWallet.openModal("vault", 0);
    assert(getOrCreateEl("jpgoFeatureModalBody").innerHTML.includes("VJW-VERIFY-61"), "Wallet modal missing saved ticket code");
    ctx.JpgoWallet.openPassViewer(savedTkt.id);
    const fsOverlay = getOrCreateEl("jpgoPassFullscreen");
    assert(fsOverlay.style.display === "flex" && fsOverlay.innerHTML.includes("VJW-VERIFY-61"), "Fullscreen pass viewer failed to render");
    ctx.JpgoWallet.closePassViewer();
    assert(fsOverlay.style.display === "none", "Fullscreen pass viewer failed to close");
    assert(fetchCallCount === fetchesBeforeWallet, "JpgoWallet must never make network fetch calls");

    // 2. Today Mode & Live HUD integration check
    const todayIso61 = ctx.JpgoTodayMode.getJapanNowIso().iso;
    app.state.planStartDate = todayIso61;
    ctx.JpgoTodayMode.renderBanner(app.state.plan);
    assert(getOrCreateEl("planTodayBanner").innerHTML.includes("JpgoWallet"), "Today Mode banner missing JpgoWallet button");
    ctx.JpgoLiveHud.open();
    assert(getOrCreateEl("jpgoFeatureModalBody").innerHTML.includes("JpgoWallet"), "Live HUD missing JpgoWallet button");

    // 3. Official Coupons cheat sheet check
    assert(Array.isArray(ctx.JpgoCoupons.COUPON_STORES) && ctx.JpgoCoupons.COUPON_STORES.length >= 10, "Expected >=10 official coupon stores");
    for (const s of ctx.JpgoCoupons.COUPON_STORES) {
      assert(typeof s.url === "string" && s.url.startsWith("https://"), `Invalid coupon URL for ${s.id}: ${s.url}`);
    }
    ctx.JpgoWallet.openModal("coupons");
    assert(getOrCreateEl("jpgoFeatureModalBody").innerHTML.includes("Don Quijote"), "Coupons tab failed to render Don Quijote");

    // Clean up test ticket
    await ctx.JpgoWallet.deleteTicket(savedTkt.id);
    assert(!ctx.JpgoWallet.listTickets().some(t => t.id === savedTkt.id), "deleteTicket failed to remove ticket");

    // 4. Self-Drive phone normalization + authentic official URLs + winter snow alert
    const dk = ctx.JpgoDriveKit;
    assert(dk.formatJpCarNavPhone("+81-977-21-1768") === "0977-21-1768", "Bad +81- phone format");
    assert(dk.formatJpCarNavPhone("-81- 0596-63-6565") === "0596-63-6565", "Bad -81- 0596 phone format");
    assert(dk.formatJpCarNavPhone("81666342951") === "0666342951", "Bad 81-prefixed phone format");
    assert(dk.formatJpCarNavPhone("075-203-9862") === "075-203-9862", "Bad domestic phone format");
    assert(dk.buildMapionUrl(43.0621, 141.3544) === "https://www.mapion.co.jp/m2/43.062100,141.354400,16", "Bad Mapion URL");
    assert(dk.buildParkingUrl(43.0621, 141.3544).includes("google.com/maps/search/"), "Bad parking search URL");
    assert(dk.checkWinterSnowAlert([{ pref: "北海道" }], "2026-12-20").needed === true, "Hokkaido Dec should trigger snow alert");
    assert(dk.checkWinterSnowAlert([{ pref: "北海道" }], "2026-07-15").needed === false, "Hokkaido Jul must not trigger snow alert");
    assert(dk.checkWinterSnowAlert([{ pref: "沖繩縣" }], "2026-12-20").needed === false, "Okinawa Dec must not trigger snow alert");

    // 5. Strict mode isolation: Hokkaido drive plan vs Tokyo pass plan + A4 print booklet
    getOrCreateEl("planAreaSelect").value = "pref:北海道";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "drive";
    app.state.planSource = "area";
    app.state.planStartDate = "2026-12-20";
    app.generateTripPlan();
    const hokHtml = getOrCreateEl("planDaysContainer").innerHTML;
    assert(hokHtml.includes("drive-kit-day-banner"), "Hokkaido drive plan missing drive-kit-day-banner");
    assert(hokHtml.includes("drive-snow-alert"), "Hokkaido Dec drive plan missing drive-snow-alert");
    assert(hokHtml.includes("plan-stop-drive-bar"), "Hokkaido drive plan missing plan-stop-drive-bar");
    assert(!hokHtml.includes("subway-corridor-bar"), "Drive plan must not render subway-corridor-bar");
    const driveBooklet = ctx.JpgoPrintOffline.buildStandaloneHtml(app.state.plan);
    assert(driveBooklet.includes("日本自駕車機速查表"), "Drive A4 booklet missing self-drive section");
    dk.openModal(0);
    assert(getOrCreateEl("jpgoFeatureModalBody").innerHTML.includes("Mapion"), "DriveKit modal missing Mapion link");

    getOrCreateEl("planAreaSelect").value = "pref:東京都";
    app.state.planTravelMode = "pass";
    app.state.planStartDate = "2026-12-20";
    app.generateTripPlan();
    const tkPassHtml = getOrCreateEl("planDaysContainer").innerHTML;
    assert(!tkPassHtml.includes("drive-kit-day-banner"), "Pass plan must not render drive-kit-day-banner");
    assert(!tkPassHtml.includes("plan-stop-drive-bar"), "Pass plan must not render plan-stop-drive-bar");
    const passBooklet = ctx.JpgoPrintOffline.buildStandaloneHtml(app.state.plan);
    assert(!passBooklet.includes("日本自駕車機速查表"), "Pass A4 booklet must not include self-drive section");

    v61Stats = {
      walletCrudAndViewerOk: true,
      walletZeroNetworkOk: true,
      couponStores: ctx.JpgoCoupons.COUPON_STORES.length,
      drivePhoneNormOk: true,
      snowAlertOk: true,
      drivePassIsolationOk: true,
      driveBookletOk: true,
    };
  }

  // ============================================================
  // H. v62+ Workers AI Booking Parser & Conversational Diff Plan Editor
  // ============================================================
  let v62Stats = null;
  if (verNum >= 62) {
    assert(indexHtml.includes('id="btnOpenBookingParser"'), "Missing #btnOpenBookingParser");
    assert(indexHtml.includes('id="btnOpenChatEdit"'), "Missing #btnOpenChatEdit");
    assert(indexHtml.includes('id="btnPlannerPasteBooking"'), "Missing #btnPlannerPasteBooking");
    assert(indexHtml.includes('id="planChatEditBar"'), "Missing #planChatEditBar");
    assert(ctx.JpgoBookingParser && ctx.JpgoPlanChatEdit, "Missing JpgoBookingParser / JpgoPlanChatEdit");

    // 1. Offline Booking Parser + Planner Apply + Wallet Handoff
    const bp = ctx.JpgoBookingParser;
    const localParsed = bp.parseBookingLocal(bp.SAMPLE_BOOKING_TEXT);
    assert(localParsed && localParsed.flights, "parseBookingLocal returned empty");
    assert(localParsed.flights.arriveAirport === "KIX", `Expected arriveAirport=KIX, got ${localParsed.flights.arriveAirport}`);
    assert(localParsed.flights.departAirport === "KIX", `Expected departAirport=KIX, got ${localParsed.flights.departAirport}`);
    assert(localParsed.flights.arriveTime === "14:20", `Expected arriveTime=14:20, got ${localParsed.flights.arriveTime}`);
    assert(localParsed.flights.departTime === "17:45", `Expected departTime=17:45, got ${localParsed.flights.departTime}`);
    assert(localParsed.flights.startDate === "2026-11-10", `Expected startDate=2026-11-10, got ${localParsed.flights.startDate}`);
    assert(localParsed.flights.endDate === "2026-11-14", `Expected endDate=2026-11-14, got ${localParsed.flights.endDate}`);
    assert(localParsed.flights.days === 5, `Expected days=5, got ${localParsed.flights.days}`);
    assert(localParsed.flights.pnr === "JP62OK", `Expected pnr=JP62OK, got ${localParsed.flights.pnr}`);
    assert(localParsed.stays.length >= 1, "Expected >=1 stay extracted");
    assert(localParsed.tickets.length >= 2, `Expected >=2 tickets extracted, got ${localParsed.tickets.length}`);

    const applyRes = await bp.applyToPlanner(localParsed);
    assert(applyRes.appliedFields >= 5, `Expected >=5 appliedFields, got ${applyRes.appliedFields}`);
    assert(app.state.planStartDate === "2026-11-10", "planStartDate not updated");
    assert(app.state.planArriveAirportCode === "KIX", "planArriveAirportCode not updated");
    assert(app.state.planArriveTime === "14:20", "planArriveTime not updated");
    assert(app.state.planDepartTime === "17:45", "planDepartTime not updated");

    await ctx.JpgoWallet.clearAll();
    const wRes = await bp.saveTicketsToWallet(localParsed);
    assert(wRes.savedCount >= 2, `Expected >=2 wallet tickets saved, got ${wRes.savedCount}`);
    await ctx.JpgoWallet.clearAll();

    // 2. Conversational Diff Editor (Dry-Run + Apply + Exact Undo)
    app.state.planArriveTime = "";
    app.state.planDepartTime = "";
    getOrCreateEl("planArriveTimeInput").value = "";
    getOrCreateEl("planDepartTimeInput").value = "";
    app.state.planCustomTimes = {};
    app.state.planDayPaces = {};
    getOrCreateEl("planAreaSelect").value = "pref:京都府";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "pass";
    app.state.planSource = "area";
    app.generateTripPlan();

    const ce = ctx.JpgoPlanChatEdit;
    const origDays = JSON.stringify(app.state.plan.days);
    const origTimes = JSON.stringify(app.state.planCustomTimes || {});
    const origPaces = JSON.stringify(app.state.planDayPaces || {});

    const pPace = await ce.requestPreview("Day 2 改成輕鬆 4 站", { localOnly: true });
    assert(pPace && pPace.ok && pPace.diffItems.length >= 1, "setDayPace preview failed");
    assert(JSON.stringify(app.state.plan.days) === origDays, "Dry-run preview must NOT mutate plan.days");
    assert(ce.applyPendingDiff() === true, "applyPendingDiff failed for setDayPace");
    assert(app.state.plan.days[1].length === 4 && app.state.planDayPaces[1] === 4, "setDayPace did not apply");
    assert(ce.undo() === true, "undo failed after setDayPace");
    assert(JSON.stringify(app.state.plan.days) === origDays && JSON.stringify(app.state.planDayPaces || {}) === origPaces, "Undo did not restore exact snapshot after setDayPace");

    const d0Before = app.state.plan.days[0].length;
    const d2Before = app.state.plan.days[2].length;
    const pMove = await ce.requestPreview("把 Day 1 第 2 站移到 Day 3", { localOnly: true });
    assert(pMove && pMove.ok && pMove.diffItems[0].kind === "move", "move preview failed");
    const movedId = pMove.ops[0].placeId;
    assert(JSON.stringify(app.state.plan.days) === origDays, "move preview mutated plan.days");
    assert(ce.applyPendingDiff() === true && app.state.plan.days[0].length === d0Before - 1 && app.state.plan.days[2].length === d2Before + 1 && !app.state.plan.days[0].includes(movedId) && app.state.plan.days[2].includes(movedId), "move apply failed");
    assert(ce.undo() === true && JSON.stringify(app.state.plan.days) === origDays, "undo failed after move");

    const pTime = await ce.requestPreview("把 Day 1 第 1 站改 10:30", { localOnly: true });
    assert(pTime && pTime.ok && pTime.diffItems[0].kind === "time", "setTime preview failed");
    assert(ce.applyPendingDiff() === true && Object.keys(app.state.planCustomTimes).length === 1, "setTime apply failed");
    assert(ce.undo() === true && JSON.stringify(app.state.planCustomTimes || {}) === origTimes, "undo failed after setTime");

    const pIn = await ce.requestPreview("Day 1 下午換室內", { localOnly: true });
    if (pIn && pIn.ok) {
      assert(JSON.stringify(app.state.plan.days) === origDays, "swapIndoor preview mutated plan.days");
      assert(ce.applyPendingDiff() === true, "swapIndoor apply failed");
      assert(ce.undo() === true && JSON.stringify(app.state.plan.days) === origDays, "undo failed after swapIndoor");
    }

    // 3. Worker Route Tests (/api/parse-booking & /api/edit-plan)
    const workerMod = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker = workerMod.default;
    const hJson62 = await (await worker.fetch(new Request("https://jpgo.test/api/health"), {}, {})).json();
    assert(hJson62.version === verTag, `Expected health version ${verTag}, got ${hJson62.version}`);
    assert(hJson62.endpoints.includes("/api/parse-booking"), "Missing /api/parse-booking in health");
    assert(hJson62.endpoints.includes("/api/edit-plan"), "Missing /api/edit-plan in health");

    for (const ep of ["/api/parse-booking", "/api/edit-plan"]) {
      const optR = await worker.fetch(new Request(`https://jpgo.test${ep}`, { method: "OPTIONS" }), {}, {});
      assert(optR.status === 204, `OPTIONS ${ep} returned ${optR.status}`);
      const getR = await worker.fetch(new Request(`https://jpgo.test${ep}`, { method: "GET" }), {}, {});
      assert(getR.status === 405, `GET ${ep} returned ${getR.status}`);
    }

    const shortBk = await worker.fetch(new Request("https://jpgo.test/api/parse-booking", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.62" },
      body: JSON.stringify({ text: "hi" }),
    }), {}, {});
    assert(shortBk.status === 400, `Short parse-booking returned ${shortBk.status}`);

    const shortEd = await worker.fetch(new Request("https://jpgo.test/api/edit-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.63" },
      body: JSON.stringify({ instruction: "a", planSummary: { days: [] } }),
    }), {}, {});
    assert(shortEd.status === 400, `Short edit-plan returned ${shortEd.status}`);

    const mockBkEnv = {
      AI: {
        run: async () => ({
          response: JSON.stringify({
            flights: { arriveAirport: "KIX", arriveTime: "14:20", departAirport: "NRT", departTime: "18:00", startDate: "2026-11-10", endDate: "2026-11-14", flightNumbers: ["JX820"], pnr: "MOCK62" },
            stays: [{ nightIdx: 0, nights: 2, name: "Cross Hotel Kyoto", checkin: "2026-11-10", checkout: "2026-11-12", ref: "H62" }],
            tickets: [],
          }),
        }),
      },
    };
    const mockBkJson = await (await worker.fetch(new Request("https://jpgo.test/api/parse-booking", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.64" },
      body: JSON.stringify({ lang: "zh", text: bp.SAMPLE_BOOKING_TEXT }),
    }), mockBkEnv, {})).json();
    assert(mockBkJson.ok === true && mockBkJson.provider === "workers-ai" && mockBkJson.booking.flights.pnr === "MOCK62", `Mock parse-booking failed: ${JSON.stringify(mockBkJson)}`);

    const fbBkJson = await (await worker.fetch(new Request("https://jpgo.test/api/parse-booking", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.65" },
      body: JSON.stringify({ lang: "zh", text: bp.SAMPLE_BOOKING_TEXT }),
    }), {}, {})).json();
    assert(fbBkJson.ok === true && fbBkJson.provider === "local-regex" && fbBkJson.fallback === true && fbBkJson.booking.flights.pnr === "JP62OK", `Fallback parse-booking failed: ${JSON.stringify(fbBkJson)}`);

    const summary62 = ce.buildPlanSummary(app.state.plan);
    const mockEdEnv = {
      AI: {
        run: async () => ({
          response: JSON.stringify({
            summary: "Day 2 -> 4 stops",
            ops: [{ type: "setDayPace", dayIdx: 1, pace: 4 }],
          }),
        }),
      },
    };
    const mockEdJson = await (await worker.fetch(new Request("https://jpgo.test/api/edit-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.66" },
      body: JSON.stringify({ lang: "zh", instruction: "Day 2 改成輕鬆 4 站", planSummary: summary62 }),
    }), mockEdEnv, {})).json();
    assert(mockEdJson.ok === true && mockEdJson.provider === "workers-ai" && mockEdJson.ops.length === 1 && mockEdJson.ops[0].type === "setDayPace", `Mock edit-plan failed: ${JSON.stringify(mockEdJson)}`);

    const fbEdJson = await (await worker.fetch(new Request("https://jpgo.test/api/edit-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.67" },
      body: JSON.stringify({ lang: "zh", instruction: "Day 2 改成輕鬆 4 站", planSummary: summary62 }),
    }), {}, {})).json();
    assert(fbEdJson.ok === true && fbEdJson.provider === "local-regex" && fbEdJson.fallback === true && fbEdJson.ops[0].pace === 4, `Fallback edit-plan failed: ${JSON.stringify(fbEdJson)}`);

    v62Stats = {
      bookingLocalRegexOk: true,
      bookingApplyAndWalletOk: true,
      chatEditDryRunDiffOk: true,
      chatEditUndoExactOk: true,
      workerParseBookingAiAndFallbackOk: true,
      workerEditPlanAiAndFallbackOk: true,
    };
  }

  // ============================================================
  // I. v63+ Stop Notes Sync, Dining Templates, Timed Transit & Airport Express
  // ============================================================
  let v63Stats = null;
  if (verNum >= 63) {
    assert(indexHtml.includes('id="btnOpenStopNotes"'), "Missing #btnOpenStopNotes");
    assert(indexHtml.includes('id="btnOpenDiningReserve"'), "Missing #btnOpenDiningReserve");
    assert(indexHtml.includes('id="btnOpenAirportExpress"'), "Missing #btnOpenAirportExpress");
    assert(ctx.JpgoStopNotes && ctx.JpgoDiningReserve && ctx.JpgoTransitIntel, "Missing JpgoStopNotes / JpgoDiningReserve / JpgoTransitIntel");

    const sn = ctx.JpgoStopNotes;
    const dr = ctx.JpgoDiningReserve;
    const ti = ctx.JpgoTransitIntel;

    // 1. Per-stop notes sync across draft, .ics, Apple Notes, A4 booklet & ?p2= (b. + z.)
    sn.clearAllNotes(true);
    app.state.planArriveTime = "";
    app.state.planDepartTime = "";
    getOrCreateEl("planArriveTimeInput").value = "";
    getOrCreateEl("planDepartTimeInput").value = "";
    app.state.planCustomTimes = {};
    app.state.planDayPaces = {};
    app.state.planArriveAirportCode = "NRT";
    getOrCreateEl("planArriveAirportSelect").value = "NRT";
    app.state.planDepartAirportCode = "same";
    getOrCreateEl("planDepartAirportSelect").value = "same";
    app.state.planStartDate = "2026-11-10"; // Tuesday (weekday)
    getOrCreateEl("planStartDateInput").value = "2026-11-10";
    getOrCreateEl("planAreaSelect").value = "pref:東京都";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "pass";
    app.state.planSource = "area";
    app.generateTripPlan();

    const firstStopId = app.state.plan.days[0][0];
    assert(firstStopId > 0, "Expected valid firstStopId in Tokyo plan");
    sn.setNote(firstStopId, { resRef: "TB-6399", mustOrder: "海膽丼", note: "靠窗位 cash only" }, true);
    assert(sn.getNote(firstStopId).resRef === "TB-6399", "Stop note resRef did not save");

    // Draft save & restore round-trip
    app.savePlanDraft();
    const savedPlanRef = app.state.plan;
    app.state.plan = null;
    app.state.planStopNotes = {};
    sn.clearAllNotes(true);
    // Re-seed draft JSON with note since clearAllNotes re-saved without plan
    const draftRaw = JSON.parse(ctx.localStorage.getItem("jpgo_plan_draft_v1") || ctx.localStorage.getItem("JPGO_PLAN_DRAFT_V1") || "null");
    if (draftRaw) {
      draftRaw.planStopNotes = { [String(firstStopId)]: { resRef: "TB-6399", mustOrder: "海膽丼", note: "靠窗位 cash only" } };
      ctx.localStorage.setItem(ctx.localStorage.getItem("jpgo_plan_draft_v1") ? "jpgo_plan_draft_v1" : "JPGO_PLAN_DRAFT_V1", JSON.stringify(draftRaw));
    }
    app.state.plan = savedPlanRef;
    sn.setNote(firstStopId, { resRef: "TB-6399", mustOrder: "海膽丼", note: "靠窗位 cash only" }, false);

    // Verify rendered stop note chips + .ics + Apple Notes + A4 offline booklet
    const renderedTokyo = getOrCreateEl("planDaysContainer").innerHTML;
    assert(renderedTokyo.includes("stop-note-chips") && renderedTokyo.includes("TB-6399"), "Day card missing stop-note-chips");
    const icsOut = app.buildPlanIcsContent(app.state.plan, "2026-11-10", false);
    const icsUnfolded = icsOut ? icsOut.icsText.replace(/\r\n[ \t]/g, "") : "";
    assert(icsUnfolded.includes("TB-6399") && icsUnfolded.includes("海膽丼") && icsUnfolded.includes("靠窗位"), "ICS export missing stop notes");
    const notesTxt = app.buildAppleNotesText(app.state.plan);
    assert(notesTxt.includes("TB-6399") && notesTxt.includes("海膽丼"), "Apple Notes export missing stop notes");
    const a4Html = ctx.JpgoPrintOffline.buildStandaloneHtml(app.state.plan);
    assert(a4Html.includes("TB-6399") && a4Html.includes("海膽丼") && a4Html.includes("靠窗位"), "A4 offline booklet missing stop notes");

    // Verify ?p2= sync (b.) & async deflate-raw (z.) round-trip WITH notes and backward compatibility
    const bNotesTok = app.encodePlanCompactSync(app.state.plan.days, app.state.planStopNotes);
    const bFull = app.decodePlanCompactFullSync(bNotesTok);
    assert(JSON.stringify(bFull.days) === JSON.stringify(app.state.plan.days), "b. ?p2= days mismatch with notes");
    assert(bFull.notes && bFull.notes[String(firstStopId)]?.r === "TB-6399" && bFull.notes[String(firstStopId)]?.m === "海膽丼", "b. ?p2= notes round-trip failed");
    assert(JSON.stringify(app.decodePlanCompactSync(bNotesTok)) === JSON.stringify(app.state.plan.days), "b. decodePlanCompactSync compat failed");

    const zNotesTok = await app.encodePlanCompactAsync(app.state.plan.days, app.state.planStopNotes);
    const zFull = await app.decodePlanCompactFullAsync(zNotesTok);
    assert(JSON.stringify(zFull.days) === JSON.stringify(app.state.plan.days), "z. ?p2= days mismatch with notes");
    assert(zFull.notes && zFull.notes[String(firstStopId)]?.r === "TB-6399", "z. ?p2= notes round-trip failed");
    assert(JSON.stringify(await app.decodePlanCompactAsync(zNotesTok)) === JSON.stringify(app.state.plan.days), "z. decodePlanCompactAsync compat failed");

    const shareUrl63 = await app.buildPlanShareUrlAsync();
    assert(shareUrl63.includes("p2="), "buildPlanShareUrlAsync must emit ?p2= when notes exist");

    // Zero-notes ?p2= stays byte-compatible (notes === null)
    const plainTok = app.encodePlanCompactSync(app.state.plan.days);
    assert(app.decodePlanCompactFullSync(plainTok).notes === null, "Plain ?p2= without notes should decode notes=null");

    // 2. Dining reservation links & 3-scenario Japanese templates
    const foodSample = app.PLACES.find(p => dr.isFoodStop(p) && p.pref === "東京都");
    const nonFoodSample = app.PLACES.find(p => !dr.isFoodStop(p) && p.pref === "東京都");
    assert(foodSample && nonFoodSample, "Missing food / non-food Tokyo sample places");
    assert(dr.buildTabelogUrl(foodSample).startsWith("https://tabelog.com/rstLst/?") && dr.buildTabelogUrl(foodSample).includes("sw="), "Invalid Tabelog URL");
    assert(dr.buildTableCheckUrl(foodSample).includes("tablecheck.com/") && dr.buildTableCheckUrl(foodSample).includes("query="), "Invalid TableCheck URL");
    assert(dr.buildHotPepperUrl(foodSample).startsWith("https://www.hotpepper.jp/CSP/psh010/doBasic?FWT="), "Invalid HotPepper URL");
    assert(dr.renderStopDiningBarHtml(nonFoodSample, 0) === "", "Non-food stop must not render dining bar");

    const tDm = dr.buildReservationTemplate({ restaurantName: "すし屋テスト", dateIso: "2026-11-10", timeHHMM: "18:30", adults: 2, kids: 1, guestName: "LIN", channel: "dm", tags: ["nonsmoking", "shellfish_allergy"] });
    const tPh = dr.buildReservationTemplate({ restaurantName: "すし屋テスト", dateIso: "2026-11-10", timeHHMM: "18:30", adults: 2, channel: "phone", hotelName: "Cross Hotel", tags: ["no_beef"] });
    const tWk = dr.buildReservationTemplate({ restaurantName: "すし屋テスト", dateIso: "2026-11-10", timeHHMM: "18:30", adults: 2, channel: "walkin", tags: ["no_raw"] });
    assert(tDm.jpText.includes("2026年11月10日（火）18:30") && tDm.jpText.includes("大人2名・子供1名") && tDm.jpText.includes("禁煙席") && tDm.jpText.includes("甲殻類アレルギー"), "DM template missing fields");
    assert(tPh.jpText.includes("代行") && tPh.jpText.includes("Cross Hotel") && tPh.jpText.includes("牛肉"), "Phone template missing fields");
    assert(tWk.jpText.includes("予約はしておりません") && tWk.jpText.includes("生もの"), "Walk-in template missing fields");

    // 3. Timed transit handoff, rush-hour warnings & airport express comparison (NRT/KIX)
    const yUrl = ti.buildYahooTransitUrl({ kind: "airport", code: "NRT", lat: 35.772, lng: 140.3929 }, { pref: "東京都", lat: 35.7138, lng: 139.7773, title: "上野" }, "2026-11-10", 9 * 60 + 25);
    assert(yUrl.startsWith("https://transit.yahoo.co.jp/search/result?"), "Bad Yahoo Transit URL base");
    assert(yUrl.includes("ym=202611") && yUrl.includes("d=10") && yUrl.includes("hh=09") && yUrl.includes("m1=2") && yUrl.includes("m2=5") && yUrl.includes("type=1"), `Bad Yahoo Transit params: ${yUrl}`);
    assert(decodeURIComponent(yUrl).includes("成田空港"), `Yahoo URL missing JP airport station: ${yUrl}`);

    const gUrl = ti.buildGmapsTransitUrl({ lat: 35.772, lng: 140.3929 }, { lat: 35.7138, lng: 139.7773 }, "2026-11-10", 9 * 60 + 25);
    const expectedUnix = Math.floor(Date.UTC(2026, 10, 10, 0, 25, 0) / 1000);
    assert(gUrl.includes("travelmode=transit") && gUrl.includes(`departure_time=${expectedUnix}`), `Bad GMap transit URL/timestamp: ${gUrl}`);

    assert(ti.checkLegRushHour({ pref: "東京都", lat: 35.68, lng: 139.76 }, { pref: "東京都", lat: 35.71, lng: 139.77 }, "2026-11-10", 8 * 60 + 30).isRush === true, "Tokyo weekday 08:30 should trigger rush");
    assert(ti.checkLegRushHour({ pref: "東京都", lat: 35.68, lng: 139.76 }, { pref: "東京都", lat: 35.71, lng: 139.77 }, "2026-11-10", 18 * 60 + 15).isRush === true, "Tokyo weekday 18:15 should trigger rush");
    assert(ti.checkLegRushHour({ pref: "大阪府", lat: 34.70, lng: 135.49 }, { pref: "大阪府", lat: 34.66, lng: 135.50 }, "2026-11-10", 8 * 60 + 15).isRush === true, "Osaka weekday 08:15 should trigger rush");
    assert(ti.checkLegRushHour({ pref: "東京都", lat: 35.68, lng: 139.76 }, { pref: "東京都", lat: 35.71, lng: 139.77 }, "2026-11-14", 8 * 60 + 30).isRush === false, "Saturday must not trigger rush");
    assert(ti.checkLegRushHour({ pref: "北海道", lat: 43.06, lng: 141.35 }, { pref: "北海道", lat: 43.05, lng: 141.36 }, "2026-11-10", 8 * 60 + 30).isRush === false, "Hokkaido must not trigger rush");

    assert(renderedTokyo.includes("transit-leg-pill") && renderedTokyo.includes("transit.yahoo.co.jp"), "Tokyo pass plan missing transit-leg-pill Yahoo link");
    assert(renderedTokyo.includes("airport-express-card") && renderedTokyo.includes("Skyliner") && (renderedTokyo.includes("N'EX") || renderedTokyo.includes("N&#39;EX")), "Tokyo NRT pass plan missing NRT express card");
    assert(renderedTokyo.includes("transit-rush-banner"), "Tokyo weekday pass plan missing rush-hour banner");

    // KIX pass plan shows HARUKA vs Rapi:t
    app.state.planArriveAirportCode = "KIX";
    getOrCreateEl("planArriveAirportSelect").value = "KIX";
    app.state.planDepartAirportCode = "same";
    getOrCreateEl("planDepartAirportSelect").value = "same";
    getOrCreateEl("planAreaSelect").value = "pref:大阪府";
    app.state.planTravelMode = "pass";
    app.generateTripPlan();
    const renderedOsaka = getOrCreateEl("planDaysContainer").innerHTML;
    assert(renderedOsaka.includes("airport-express-card") && renderedOsaka.includes("HARUKA") && renderedOsaka.includes("Rapi:t"), "Osaka KIX pass plan missing KIX express card");

    // Strict isolation: drive mode suppresses transit pills, rush banner & airport express card
    app.state.planTravelMode = "drive";
    app.generateTripPlan();
    const renderedDrive = getOrCreateEl("planDaysContainer").innerHTML;
    assert(!renderedDrive.includes("transit-leg-pill"), "Drive mode must not render transit-leg-pill");
    assert(!renderedDrive.includes("transit-rush-banner"), "Drive mode must not render transit-rush-banner");
    assert(!renderedDrive.includes("airport-express-card"), "Drive mode must not render airport-express-card");

    // Clean up test notes & reset airport code
    sn.clearAllNotes(true);
    app.state.planArriveAirportCode = "auto";
    getOrCreateEl("planArriveAirportSelect").value = "auto";

    v63Stats = {
      stopNotesSyncAllExportsOk: true,
      p2NotesRoundTripAndCompatOk: true,
      diningLinksAndTemplatesOk: true,
      timedYahooAndGmapOk: true,
      rushHourDetectionOk: true,
      nrtKixExpressCardsOk: true,
      drivePassTransitIsolationOk: true,
    };
  }

  // ============================================================
  // J. v64+ 5 Free Infrastructure Services (Analytics, GSC, KV, GitHub, Turnstile)
  // ============================================================
  let v64Stats = null;
  if (verNum >= 64) {
    assert(
      indexHtml.includes('<meta name="google-site-verification" content="nmInY1SeyAXaZwHk8UgLyeSjtStyzh2onmTYLddjMW8" />'),
      "Missing Google Search Console verification meta tag in web/index.html"
    );
    assert(
      indexHtml.includes("static.cloudflareinsights.com/beacon.min.js") && indexHtml.includes("3373cf1a518d437b81f09ea6d693c697"),
      "Missing Cloudflare Web Analytics beacon snippet in web/index.html"
    );
    const wranglerSrc = readUtf8("wrangler.jsonc");
    assert(
      wranglerSrc.includes('"JPGO_KV"') && wranglerSrc.includes("d7faa6b5a49f4ce19997eb00087ac7a9"),
      "wrangler.jsonc missing JPGO_KV binding"
    );
    assert(
      app.SITE_CONFIG?.turnstileSiteKey === "0x4AAAAAAHL5TXEBZi7izf4U",
      "SITE_CONFIG.turnstileSiteKey mismatch"
    );
    const commSrc = readUtf8("web/features/community_submit.js");
    for (const needle of ['id="subSpotTurnstile"', 'id="plazaTurnstile"', "turnstileToken", '"submit_spot"', '"plaza_publish"', "window.turnstile?.reset"]) {
      assert(commSrc.includes(needle), `community_submit.js missing ${needle}`);
    }

    // Worker Turnstile siteverify tests (action + hostname + fail-closed + zero-secret fallback)
    const workerMod = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker = workerMod.default;
    const kvStore = new Map();
    const mockKv = {
      get: async k => (kvStore.has(k) ? kvStore.get(k) : null),
      put: async (k, v) => { kvStore.set(k, String(v)); },
    };
    const origFetch = globalThis.fetch;
    let mockVerifyPayload = null;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes("challenges.cloudflare.com/turnstile/v0/siteverify")) {
        return new Response(JSON.stringify(mockVerifyPayload), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return origFetch(url, init);
    };
    const origWarn = console.warn;
    console.warn = () => {};
    try {
      const envTs = { TURNSTILE_SECRET_KEY: "test-secret-do-not-use", JPGO_KV: mockKv };
      const spotBody = { title: "Test Spot", lat: 35.6595, lng: 139.7005, pref: "東京都" };
      const plazaBody = { title: "Test Plaza Trip", days: [[1, 2]], pref: "東京都", pace: 6, author: "Tester" };

      const postJson = (ep, body, ip, env) => worker.fetch(new Request(`https://jpgo.test${ep}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: JSON.stringify(body),
      }), env, {});

      // 1. Missing token -> 403 on submit-spot and plaza
      const rNoTokSpot = await postJson("/api/submit-spot", spotBody, "203.0.113.64", envTs);
      assert(rNoTokSpot.status === 403, `submit-spot without token returned ${rNoTokSpot.status}`);
      const rNoTokPlaza = await postJson("/api/plaza", plazaBody, "203.0.113.65", envTs);
      assert(rNoTokPlaza.status === 403, `plaza without token returned ${rNoTokPlaza.status}`);

      // 2. success: false -> 403
      mockVerifyPayload = { success: false, "error-codes": ["invalid-input-response"] };
      const rBadTok = await postJson("/api/submit-spot", { ...spotBody, turnstileToken: "bad-tok" }, "203.0.113.66", envTs);
      assert(rBadTok.status === 403, `submit-spot invalid token returned ${rBadTok.status}`);

      // 3. Action mismatch -> 403
      mockVerifyPayload = { success: true, action: "plaza_publish", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      const rBadAct = await postJson("/api/submit-spot", { ...spotBody, turnstileToken: "tok-act" }, "203.0.113.67", envTs);
      assert(rBadAct.status === 403, `submit-spot wrong action returned ${rBadAct.status}`);

      // 4. Hostname mismatch -> 403
      mockVerifyPayload = { success: true, action: "submit_spot", hostname: "evil.example" };
      const rBadHost = await postJson("/api/submit-spot", { ...spotBody, turnstileToken: "tok-host" }, "203.0.113.68", envTs);
      assert(rBadHost.status === 403, `submit-spot wrong hostname returned ${rBadHost.status}`);

      // 5. Valid submit-spot -> 200 github_prefill
      mockVerifyPayload = { success: true, action: "submit_spot", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      const rOkSpot = await postJson("/api/submit-spot", { ...spotBody, turnstileToken: "tok-ok-spot" }, "203.0.113.69", envTs);
      const jOkSpot = await rOkSpot.json();
      assert(rOkSpot.status === 200 && jOkSpot.ok === true && jOkSpot.mode === "github_prefill", `valid submit-spot failed: ${rOkSpot.status} ${JSON.stringify(jOkSpot)}`);

      // 6. Valid plaza -> 200 kv
      mockVerifyPayload = { success: true, action: "plaza_publish", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      const rOkPlaza = await postJson("/api/plaza", { ...plazaBody, turnstileToken: "tok-ok-plaza" }, "203.0.113.70", envTs);
      const jOkPlaza = await rOkPlaza.json();
      assert(rOkPlaza.status === 200 && jOkPlaza.ok === true && jOkPlaza.mode === "kv", `valid plaza failed: ${rOkPlaza.status} ${JSON.stringify(jOkPlaza)}`);

      // 7. Zero-secret fallback -> 200
      const rNoSec = await postJson("/api/submit-spot", spotBody, "203.0.113.71", {});
      const jNoSec = await rNoSec.json();
      assert(rNoSec.status === 200 && jNoSec.ok === true && jNoSec.mode === "github_prefill", `zero-secret fallback failed: ${rNoSec.status}`);

      // 8. SSR SEO page includes Web Analytics beacon
      const seoGuideHtml = await (await worker.fetch(new Request("https://jpgo.test/guide"), {}, {})).text();
      assert(seoGuideHtml.includes("static.cloudflareinsights.com/beacon.min.js") && seoGuideHtml.includes("3373cf1a518d437b81f09ea6d693c697"), "SSR /guide missing Web Analytics beacon");
    } finally {
      console.warn = origWarn;
      globalThis.fetch = origFetch;
    }

    v64Stats = {
      gscMetaOk: true,
      webAnalyticsBeaconOk: true,
      wranglerKvBindingOk: true,
      turnstileFrontendHooksOk: true,
      workerTurnstileSiteverifyStrictOk: true,
      workerZeroSecretFallbackOk: true,
      seoBeaconOk: true,
    };
  }

  // ============================================================
  // K. v65+ 2 UI Polish Fixes & 3 JPGO_KV Features (Short Links, Collab Room, Field Verify)
  // ============================================================
  let v65Stats = null;
  if (verNum >= 65) {
    // 1. Dark-mode .btn-primary contrast fix
    assert(!indexHtml.includes('[data-theme="dark"] .btn-primary { color: #082f49; }'), "Stale low-contrast dark-mode .btn-primary color remains");
    assert(/\[data-theme="dark"\]\s+\.btn-primary\s*\{[\s\S]*?color:\s*#ffffff/i.test(indexHtml), "Dark-mode .btn-primary must specify white text (#ffffff)");

    // 2. Non-Okinawa self-drive banner & concept summary fix
    app.state.planDrivePreset = "";
    getOrCreateEl("planDriveSelect").value = "";
    getOrCreateEl("planAreaSelect").value = "pref:大阪府";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "drive";
    app.state.planSource = "area";
    app.generateTripPlan();
    const osakaBanner = getOrCreateEl("planPassBanner").innerHTML;
    const osakaConcept = getOrCreateEl("planConceptCard").innerHTML;
    assert(osakaBanner.includes("大阪") && !/沖繩|Okinawa|沖縄/.test(osakaBanner), `Osaka drive banner wrongly showed Okinawa copy: ${osakaBanner}`);
    assert(!/沖繩|Okinawa|沖縄/.test(osakaConcept), `Osaka drive concept wrongly showed Okinawa copy: ${osakaConcept}`);

    getOrCreateEl("planAreaSelect").value = "pref:東京都";
    app.state.planDrivePreset = "";
    getOrCreateEl("planDriveSelect").value = "";
    app.generateTripPlan();
    const tokyoBanner = getOrCreateEl("planPassBanner").innerHTML;
    assert(!/沖繩|Okinawa|沖縄/.test(tokyoBanner), `Tokyo drive banner wrongly showed Okinawa copy: ${tokyoBanner}`);

    getOrCreateEl("planAreaSelect").value = "pref:沖繩縣";
    app.state.planDrivePreset = "";
    getOrCreateEl("planDriveSelect").value = "";
    app.generateTripPlan();
    const okinawaBanner = getOrCreateEl("planPassBanner").innerHTML;
    assert(/沖繩|Okinawa|沖縄/.test(okinawaBanner), `Okinawa drive banner should still show Okinawa copy: ${okinawaBanner}`);

    // 3. Frontend globals & Gold Shield badge render check
    assert(ctx.JpgoShortLink && ctx.JpgoCollabRoom && ctx.JpgoFieldVerify && ctx.JpgoTurnstile, "Missing v65 frontend globals");
    assert(indexHtml.includes('id="btnShortLink"') && indexHtml.includes('id="btnOpenCollabRoom"') && indexHtml.includes('id="planCollabBanner"'), "Missing v65 UI elements in web/index.html");
    const sampleSpot = app.PLACES[0];
    ctx.JpgoFieldVerify.setSummaryCache({ [String(sampleSpot.id)]: { c: 3, g: 1, s: "open_ok", t: "2027-01-01T00:00:00Z" } });
    app.openPlaceDetail(sampleSpot, false);
    const detHtml = getOrCreateEl("detailBody").innerHTML;
    assert(detHtml.includes("jpgo-gold-shield") && detHtml.includes(`btnDetailFieldVerify_${sampleSpot.id}`), "Place detail missing Gold Shield badge or verify button");
    ctx.JpgoFieldVerify.setSummaryCache({});

    // 4. Worker v65 KV route tests (/api/short-link, /s/:code, /api/room, /api/room/action, /api/verify-spot)
    const workerMod = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker = workerMod.default;
    const hJson65 = await (await worker.fetch(new Request("https://jpgo.test/api/health"), {}, {})).json();
    assert(hJson65.version === verTag, `Expected health version ${verTag}, got ${hJson65.version}`);
    for (const ep of ["/api/short-link", "/api/room", "/api/room/action", "/api/verify-spot"]) {
      assert(hJson65.endpoints.includes(ep), `Health missing endpoint ${ep}`);
    }

    const kvStore65 = new Map();
    const mockKv65 = {
      get: async k => (kvStore65.has(k) ? kvStore65.get(k) : null),
      put: async (k, v) => { kvStore65.set(k, String(v)); },
    };
    const origFetch65 = globalThis.fetch;
    const origWarn65 = console.warn;
    let mockTs65 = null;
    globalThis.fetch = async (url, init) => {
      if (String(url).includes("challenges.cloudflare.com/turnstile/v0/siteverify")) {
        return new Response(JSON.stringify(mockTs65), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return origFetch65(url, init);
    };
    console.warn = () => {};
    try {
      const env65 = { TURNSTILE_SECRET_KEY: "test-secret-65", JPGO_KV: mockKv65 };
      const post65 = (ep, body, ip, env = env65) => worker.fetch(new Request(`https://jpgo.test${ep}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: JSON.stringify(body),
      }), env, {});

      // Short links
      assert((await post65("/api/short-link", { query: "pref=京都府" }, "203.0.113.101")).status === 403, "short-link no token must 403");
      mockTs65 = { success: true, action: "wrong_action", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      assert((await post65("/api/short-link", { query: "pref=京都府", turnstileToken: "t" }, "203.0.113.102")).status === 403, "short-link wrong action must 403");
      mockTs65 = { success: true, action: "short_link", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      assert((await post65("/api/short-link", { query: "evil=1", turnstileToken: "t" }, "203.0.113.103")).status === 400, "short-link invalid query must 400");
      const slNoKv = await (await post65("/api/short-link", { query: "pref=京都府", turnstileToken: "t" }, "203.0.113.104", {})).json();
      assert(slNoKv.ok === true && slNoKv.mode === "stateless", `short-link zero-KV fallback failed: ${JSON.stringify(slNoKv)}`);
      const slRes = await post65("/api/short-link", { query: "?pref=京都府&evil=1&lang=zh", title: "Kyoto", turnstileToken: "t" }, "203.0.113.105");
      const slJson = await slRes.json();
      assert(slRes.status === 200 && slJson.ok === true && slJson.code.length === 5, `short-link create failed: ${JSON.stringify(slJson)}`);
      const redirRes = await worker.fetch(new Request(`https://jpgo.test/s/${slJson.code}`), env65, {});
      assert(redirRes.status === 302, `/s/${slJson.code} returned ${redirRes.status}`);
      const loc = redirRes.headers.get("Location") || "";
      assert(loc.includes("pref=") && loc.includes("lang=zh") && !loc.includes("evil="), `/s/ redirect location not sanitized: ${loc}`);
      const missRes = await worker.fetch(new Request("https://jpgo.test/s/ZZZZZ"), env65, {});
      assert(missRes.status === 404, `Missing short link returned ${missRes.status}`);

      // Collab rooms
      assert((await post65("/api/room", { days: [[1, 2]] }, "203.0.113.110")).status === 403, "room create no token must 403");
      mockTs65 = { success: true, action: "room_create", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      const rmRes = await post65("/api/room", { title: "Osaka Squad", host: "Min", days: [[10, 20], [30]], turnstileToken: "t" }, "203.0.113.111");
      const rmJson = await rmRes.json();
      assert(rmRes.status === 200 && rmJson.ok === true && rmJson.room?.id && rmJson.shortCode?.length === 5, `room create failed: ${JSON.stringify(rmJson)}`);
      const rmId = rmJson.room.id;
      const rmShortRedir = await worker.fetch(new Request(`https://jpgo.test/s/${rmJson.shortCode}`), env65, {});
      assert(rmShortRedir.status === 302 && (rmShortRedir.headers.get("Location") || "").includes(`room=${rmId}`), "room invite short link redirect failed");
      const rmGet = await (await worker.fetch(new Request(`https://jpgo.test/api/room?id=${rmId}`), env65, {})).json();
      assert(rmGet.ok === true && rmGet.room.title === "Osaka Squad", "GET /api/room failed");

      assert((await post65("/api/room/action", { roomId: rmId, action: "vote_up", stopId: 10 }, "203.0.113.112")).status === 403, "room action no token must 403");
      mockTs65 = { success: true, action: "wrong", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      assert((await post65("/api/room/action", { roomId: rmId, action: "vote_up", stopId: 10, turnstileToken: "t" }, "203.0.113.113")).status === 403, "room action wrong action must 403");
      mockTs65 = { success: true, action: "room_action", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      assert((await post65("/api/room/action", { roomId: rmId, action: "vote_up", stopId: 10, turnstileToken: "t" }, "203.0.113.114")).status === 200, "vote_up failed");
      assert((await post65("/api/room/action", { roomId: rmId, action: "vote_down", stopId: 20, turnstileToken: "t" }, "203.0.113.115")).status === 200, "vote_down failed");
      assert((await post65("/api/room/action", { roomId: rmId, action: "comment", stopId: 10, author: "Bob", text: "Go early!", turnstileToken: "t" }, "203.0.113.116")).status === 200, "comment failed");
      assert((await post65("/api/room/action", { roomId: rmId, action: "sync_days", days: [[10], [20, 30]], author: "Bob", turnstileToken: "t" }, "203.0.113.117")).status === 200, "sync_days failed");
      const rmAfter = await (await worker.fetch(new Request(`https://jpgo.test/api/room?id=${rmId}`), env65, {})).json();
      assert(rmAfter.room.votes["10"].up === 1 && rmAfter.room.votes["20"].down === 1 && rmAfter.room.comments.length === 1 && rmAfter.room.revision === 2 && rmAfter.room.days[0].length === 1, `Room state mismatch: ${JSON.stringify(rmAfter.room)}`);

      // Field verification (spot GPS guard + plaza)
      assert((await post65("/api/verify-spot", { kind: "spot", targetId: sampleSpot.id }, "203.0.113.120")).status === 403, "verify-spot no token must 403");
      mockTs65 = { success: true, action: "wrong", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      assert((await post65("/api/verify-spot", { kind: "spot", targetId: sampleSpot.id, turnstileToken: "t" }, "203.0.113.121")).status === 403, "verify-spot wrong action must 403");
      mockTs65 = { success: true, action: "verify_spot", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      const vNear = await (await post65("/api/verify-spot", {
        kind: "spot", targetId: sampleSpot.id, status: "open_ok", note: "No queue", author: "A",
        lat: 35.6595, lng: 139.7005, spotLat: 35.6602, spotLng: 139.7005, turnstileToken: "t",
      }, "203.0.113.122")).json();
      assert(vNear.ok === true && vNear.detail.count === 1 && vNear.detail.gpsCount === 1, `GPS near verify failed: ${JSON.stringify(vNear)}`);
      const vFar = await (await post65("/api/verify-spot", {
        kind: "spot", targetId: sampleSpot.id, status: "cash_only", note: "Remote", author: "B",
        lat: 35.6595, lng: 139.7005, spotLat: 36.1, spotLng: 139.7005, turnstileToken: "t",
      }, "203.0.113.123")).json();
      assert(vFar.ok === true && vFar.detail.count === 2 && vFar.detail.gpsCount === 1, `GPS far verify must not increment gpsCount: ${JSON.stringify(vFar)}`);
      const vSum = await (await worker.fetch(new Request("https://jpgo.test/api/verify-spot"), env65, {})).json();
      assert(vSum.ok === true && vSum.summary[String(sampleSpot.id)]?.c === 2 && vSum.summary[String(sampleSpot.id)]?.g === 1, "verify-spot summary failed");
      const vDet = await (await worker.fetch(new Request(`https://jpgo.test/api/verify-spot?id=${sampleSpot.id}`), env65, {})).json();
      assert(vDet.ok === true && vDet.detail?.recentNotes?.length === 2, "verify-spot detail failed");

      // Plaza verify
      mockKv65.put("plaza:index", JSON.stringify([{ id: "plz_test65", title: "Test Plaza", dayCount: 2, stopCount: 4, likes: 0, reports: 0 }]));
      const vPlz = await (await post65("/api/verify-spot", { kind: "plaza", targetId: "plz_test65", turnstileToken: "t" }, "203.0.113.124")).json();
      assert(vPlz.ok === true && vPlz.verifiedCount === 1, `plaza verify failed: ${JSON.stringify(vPlz)}`);
    } finally {
      console.warn = origWarn65;
      globalThis.fetch = origFetch65;
    }

    v65Stats = {
      darkBtnPrimaryContrastOk: true,
      nonOkinawaDriveBannerOk: true,
      frontendBadgeAndHooksOk: true,
      shortLinkKvAndSanitizeOk: true,
      collabRoomCrudVoteCommentSyncOk: true,
      fieldVerifyGpsGuardAndPlazaOk: true,
    };
  }

  // ============================================================
  // L. v66+ 5 Bug Fixes, 5 Visual/Hygiene Fixes, Grouped Action Bar & Per-Stop Bottom Sheet
  // ============================================================
  let v66Stats = null;
  if (verNum >= 66) {
    // 1. Worker fixes: room.shortCode persisted, GET /api/short-link?code= resolver, dynamic issue footers
    assert(!workerSrc.includes("v44 Spot Report") && !workerSrc.includes("v48 Spot Submission"), "Stale v44/v48 issue footer strings remain in src/worker.js");
    const workerMod66 = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const worker66 = workerMod66.default;
    const kv66 = new Map();
    const mockKv66 = {
      get: async k => (kv66.has(k) ? kv66.get(k) : null),
      put: async (k, v) => { kv66.set(k, String(v)); },
    };
    const origFetch66 = globalThis.fetch;
    const origWarn66 = console.warn;
    let mockTs66 = { success: true, action: "room_create", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
    globalThis.fetch = async (url, init) => {
      if (String(url).includes("challenges.cloudflare.com/turnstile/v0/siteverify")) {
        return new Response(JSON.stringify(mockTs66), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return origFetch66(url, init);
    };
    console.warn = () => {};
    try {
      const env66 = { TURNSTILE_SECRET_KEY: "test-secret-66", JPGO_KV: mockKv66 };
      const post66 = (ep, body, ip) => worker66.fetch(new Request(`https://jpgo.test${ep}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
        body: JSON.stringify(body),
      }), env66, {});

      const rmRes66 = await post66("/api/room", { title: "v66 Room", host: "A", days: [[10, 20]], turnstileToken: "t" }, "203.0.113.160");
      const rmJson66 = await rmRes66.json();
      assert(rmRes66.status === 200 && rmJson66.ok && rmJson66.room?.shortCode === rmJson66.shortCode, `room.shortCode not persisted: ${JSON.stringify(rmJson66)}`);

      const rmGet66 = await (await worker66.fetch(new Request(`https://jpgo.test/api/room?id=${rmJson66.room.id}`), env66, {})).json();
      assert(rmGet66.ok && rmGet66.room?.shortCode === rmJson66.shortCode, "GET /api/room did not return shortCode");

      const slResolveRoom = await worker66.fetch(new Request(`https://jpgo.test/api/short-link?code=${rmJson66.shortCode}`), env66, {});
      const slResolveRoomJson = await slResolveRoom.json();
      assert(
        slResolveRoom.status === 200 && slResolveRoomJson.ok && slResolveRoomJson.roomId === rmJson66.room.id && slResolveRoomJson.query === `room=${rmJson66.room.id}`,
        `GET /api/short-link room resolve failed: ${JSON.stringify(slResolveRoomJson)}`
      );

      assert((await worker66.fetch(new Request("https://jpgo.test/api/short-link?code=bad!"), env66, {})).status === 400, "GET /api/short-link bad code must 400");
      assert((await worker66.fetch(new Request("https://jpgo.test/api/short-link?code=ZZZZZ"), env66, {})).status === 404, "GET /api/short-link missing code must 404");

      mockTs66 = { success: true, action: "short_link", hostname: "jpgo-japan-map.jl-dev3702.workers.dev" };
      const slNonRoom = await (await post66("/api/short-link", { query: "pref=京都府&lang=zh", title: "Kyoto", turnstileToken: "t" }, "203.0.113.161")).json();
      const slResolveNonRoom = await (await worker66.fetch(new Request(`https://jpgo.test/api/short-link?code=${slNonRoom.code}`), env66, {})).json();
      assert(slResolveNonRoom.ok && slResolveNonRoom.roomId === "" && slResolveNonRoom.query.includes("pref="), `GET /api/short-link non-room failed: ${JSON.stringify(slResolveNonRoom)}`);
    } finally {
      console.warn = origWarn66;
      globalThis.fetch = origFetch66;
    }

    // 2. Frontend v65 bug fixes
    assert(ctx.JpgoCollabRoom.parseShortCodeFromInput("https://jpgo-japan-map.jl-dev3702.workers.dev/s/Ab3Cd") === "Ab3Cd", "parseShortCodeFromInput full URL failed");
    assert(ctx.JpgoCollabRoom.parseShortCodeFromInput("/s/Ab3Cd") === "Ab3Cd", "parseShortCodeFromInput path failed");
    assert(ctx.JpgoCollabRoom.parseShortCodeFromInput("Ab3Cd") === "Ab3Cd", "parseShortCodeFromInput bare code failed");
    assert(ctx.JpgoCollabRoom.parseShortCodeFromInput("abc") === "", "parseShortCodeFromInput must reject short invalid string");

    const derivedShort = ctx.JpgoCollabRoom.deriveRoomShortUrl({ id: "rmB", shortCode: "Xy9Zw" }, "https://evil/s/OLD11");
    assert(derivedShort.endsWith("/s/Xy9Zw") && !derivedShort.includes("OLD11"), `deriveRoomShortUrl leaked stale URL: ${derivedShort}`);

    // applyRoomDaysToApp restores ?p2= stop notes and recomputes continuity
    const noteSpot = app.PLACES[0];
    const testNoteMap = { [String(noteSpot.id)]: { resRef: "V66-REF", mustOrder: "Matcha", note: "RoomSync" } };
    const encodedP2 = vm.runInContext(`encodePlanCompactSync([[${noteSpot.id}]], ${JSON.stringify(testNoteMap)})`, ctx);
    assert(encodedP2.startsWith("b."), `Expected sync b. p2 payload, got ${encodedP2}`);
    ctx.JpgoStopNotes.deleteNote?.(noteSpot.id);
    const appliedOk = ctx.JpgoCollabRoom.applyRoomDaysToApp({
      id: "rmNote66",
      title: "Room With Note",
      days: [[noteSpot.id]],
      planQuery: `p2=${encodeURIComponent(encodedP2)}`,
    });
    assert(appliedOk === true, "applyRoomDaysToApp returned false");
    assert(ctx.JpgoStopNotes.getNote(noteSpot.id)?.resRef === "V66-REF", "applyRoomDaysToApp did not restore ?p2= stop notes");

    // clearActiveRoom & lifecycle hooks
    ctx.JpgoCollabRoom.clearActiveRoom();
    assert(ctx.sessionStorage.getItem("jpgo_active_room_v1") === null, "clearActiveRoom did not clear sessionStorage");
    assert(getOrCreateEl("planCollabBanner").style.display === "none", "clearActiveRoom did not hide #planCollabBanner");
    assert(indexHtml.includes("JpgoCollabRoom?.clearActiveRoom?.()"), "web/index.html #btnClearPlan missing clearActiveRoom hook");
    assert(indexHtml.includes("JpgoCollabRoom?.renderActiveBanner?.()"), "web/index.html boot missing renderActiveBanner hook");

    const kvModSrc = readUtf8("web/features/kv_collab_verify.js");
    assert(kvModSrc.includes("copyText(data.shortUrl,"), "kv_collab_verify.js must actually copy generated shortUrl");
    assert(kvModSrc.includes("actionBusy") && kvModSrc.includes("setActionBusy("), "kv_collab_verify.js missing vote/action concurrency lock");
    assert(kvModSrc.includes("JpgoSpotSubmit?.cleanupTurnstile?.()"), "kv_collab_verify.js missing cross-module Turnstile cleanup");
    assert(readUtf8("web/features/community_submit.js").includes("JpgoTurnstile?.cleanup?.()"), "community_submit.js missing cross-module Turnstile cleanup");
    assert(mainScript.slice(mainScript.indexOf("openFeatureModal:"), mainScript.indexOf("closeFeatureModal:")).includes("JpgoSpotSubmit?.cleanupTurnstile?.()"), "openFeatureModal missing Turnstile cleanup");

    // 3. Five visual & code hygiene fixes
    assert(indexHtml.includes('<span class="plan-stop-oh-ico"'), "Missing spaced .plan-stop-oh-ico markup in web/index.html");
    for (const lk of langs) {
      for (const k of ["btnOpenChatEdit", "chatEditModalTitle", "chatEditPreviewBtn"]) {
        assert(!String(i18nObj[lk][k] || "").includes("🪄"), `Found missing-glyph 🪄 in I18N.${lk}.${k}`);
      }
    }
    assert(!readUtf8("web/features/ai_booking_editor.js").includes("🪄"), "Found 🪄 in web/features/ai_booking_editor.js");
    assert(!readUtf8("web/features/poster_qr.js").includes("JPGO 黃金平衡版"), "Duplicate JPGO prefix remains in web/features/poster_qr.js");
    assert(/\.lang-select\s*\{[\s\S]*?line-height:\s*22px;[\s\S]*?box-sizing:\s*border-box;/.test(indexHtml), ".lang-select missing vertical-centering rules");
    const koSrc66 = readUtf8("web/features/i18n_ko_zhcn.js");
    assert((koSrc66.match(/toolboxToggleLabel:/g) || []).length === 1, "Duplicate toolboxToggleLabel key in i18n_ko_zhcn.js");
    assert(!swSrc.includes("unpkg.com"), "Stale unpkg.com branch remains in web/sw.js");

    // 4. Grouped 16-button action bar (all 16 original IDs intact)
    for (const id of [
      "btnPlanGroupShare", "btnPlanGroupEdit", "btnOpenLiveHud", "btnPlanGroupMore",
      "planMenuShare", "planMenuEdit", "planMenuMore",
      "btnShortLink", "btnOpenCollabRoom", "btnSharePlan", "btnSharePlanLine",
      "btnExportPoster", "btnExportAppleNotes", "btnCopyAiPrompt",
      "btnAddCustomStop", "btnPlanDice", "btnPlanTemplates", "btnPlanImport",
      "btnPlanOsrmToggle", "btnPlanMapOnly", "btnSavePlanToStar", "btnClearPlan",
    ]) {
      assert(indexHtml.includes(`id="${id}"`), `Missing grouped action bar id="${id}"`);
    }

    // 5. Per-stop ⋯ bottom action sheet + mobile swipe + Undo restore
    getOrCreateEl("planAreaSelect").value = "pref:京都府";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "6";
    app.state.planTravelMode = "pass";
    app.state.planSource = "area";
    app.generateTripPlan();
    const daysHtml66 = getOrCreateEl("planDaysContainer").innerHTML;
    assert(daysHtml66.includes("plan-stop-swipe-wrap") && daysHtml66.includes("plan-stop-more-btn") && daysHtml66.includes("openStopActionSheet("), "Stop rows missing v66 swipe/more-btn markup");
    assert(!daysHtml66.includes("plan-day-move-sel"), "Inline plan-day-move-sel should be replaced by ⋯ bottom action sheet");

    ctx.openStopActionSheet(0, 0, true);
    assert(getOrCreateEl("jpgoFeatureModal").classList.contains("is-bottom-sheet"), "openStopActionSheet must toggle is-bottom-sheet");
    const sheetHtml = getOrCreateEl("jpgoFeatureModalBody").innerHTML;
    assert(sheetHtml.includes("stop-sheet-day-pill") && sheetHtml.includes("planRemoveStopWithUndo(0, 0)"), "Bottom sheet missing day pills or undo remove button");
    app.closeFeatureModal();
    assert(!getOrCreateEl("jpgoFeatureModal").classList.contains("is-bottom-sheet"), "closeFeatureModal must remove is-bottom-sheet");

    const origDay0Len = app.state.plan.days[0].length;
    const origStop0Id = app.state.plan.days[0][0];
    ctx.planRemoveStopWithUndo(0, 0);
    assert(app.state.plan.days[0].length === origDay0Len - 1, "planRemoveStopWithUndo did not remove stop");
    assert(getOrCreateEl("toast").classList.contains("has-action"), "Undo toast missing has-action class");
    assert(ctx.undoLastRemovedStop() === true, "undoLastRemovedStop returned false");
    assert(app.state.plan.days[0].length === origDay0Len && app.state.plan.days[0][0] === origStop0Id, "undoLastRemovedStop did not restore exact stop");

    v66Stats = {
      workerShortLinkResolverAndRoomShortCodeOk: true,
      frontendV65FiveBugsFixedOk: true,
      visualAndHygieneFiveFixesOk: true,
      groupedActionBarAll16IdsOk: true,
      stopBottomSheetSwipeUndoOk: true,
    };
  }

  // ============================================================
  // M. v67+ Adaptive Journey Home, Command Bar (Ctrl/Cmd+K), Progressive 3-Field Planner & Smart Cards (Max 3)
  // ============================================================
  let v67Stats = null;
  if (verNum >= 67) {
    // 1. Adaptive Home 4-phase detection & render
    assert(ctx.JpgoAdaptiveHome && typeof ctx.JpgoAdaptiveHome.detectPhase === "function", "Missing JpgoAdaptiveHome");
    const savedPlan67 = app.state.plan;
    const savedStart67 = app.state.planStartDate;
    const savedSubTab67 = app.state.tripSubTab;
    const savedStarred67 = new Set(app.userState.starred);
    try {
      app.userState.starred.clear();
      app.state.plan = null;
      app.state.tripSubTab = "starred";
      ctx.JpgoAdaptiveHome.setPreviewPhase(null);
      assert(ctx.JpgoAdaptiveHome.detectPhase(null, "").phase === "empty", "detectPhase(null) must be empty");
      app.renderTripList();
      const emptyHtml67 = getOrCreateEl("tripList").innerHTML;
      assert(emptyHtml67.includes("phase-empty") && emptyHtml67.includes("btnHeroStartPlanner"), "Empty home missing phase-empty or #btnHeroStartPlanner");
      assert(getOrCreateEl("tripShareCard").style.display === "none", "#tripShareCard must be hidden when starred is empty");

      // Generate 3-day Kyoto plan
      getOrCreateEl("planAreaSelect").value = "pref:京都府";
      getOrCreateEl("planDaysSelect").value = "3";
      getOrCreateEl("planPaceSelect").value = "6";
      app.state.planTravelMode = "pass";
      app.state.planSource = "area";
      app.generateTripPlan();
      const todayIso67 = ctx.JpgoTodayMode.getJapanNowIso().iso;

      // pre phase (+10d)
      app.state.planStartDate = app.addDaysToIsoDate(todayIso67, 10).iso;
      assert(ctx.JpgoAdaptiveHome.detectPhase(app.state.plan, app.state.planStartDate, todayIso67).phase === "pre", "detectPhase(+10d) must be pre");
      app.renderTripList();
      const preHtml67 = getOrCreateEl("tripList").innerHTML;
      assert(preHtml67.includes("phase-pre") && preHtml67.includes("phase-readiness-strip") && preHtml67.includes("btnResumePlanDraft"), "Pre-trip home missing readiness strip or #btnResumePlanDraft");

      // live phase (today)
      app.state.planStartDate = todayIso67;
      assert(ctx.JpgoAdaptiveHome.detectPhase(app.state.plan, app.state.planStartDate, todayIso67).phase === "live", "detectPhase(today) must be live");
      app.renderTripList();
      const liveHtml67 = getOrCreateEl("tripList").innerHTML;
      assert(liveHtml67.includes("phase-live") && liveHtml67.includes("JpgoLiveHud?.open?.()") && liveHtml67.includes("delayToday"), "Live home missing Today Mode controls");

      // post phase (-10d)
      app.state.planStartDate = app.addDaysToIsoDate(todayIso67, -10).iso;
      assert(ctx.JpgoAdaptiveHome.detectPhase(app.state.plan, app.state.planStartDate, todayIso67).phase === "post", "detectPhase(-10d) must be post");
      app.renderTripList();
      const postHtml67 = getOrCreateEl("tripList").innerHTML;
      assert(postHtml67.includes("phase-post") && postHtml67.includes("JpgoPoster") && postHtml67.includes("JpgoRouteReplay") && postHtml67.includes("JpgoPhotoExif") && postHtml67.includes("JpgoWrapped") && postHtml67.includes("JpgoPlaza"), "Post-trip home missing memory/share CTAs");

      // Share card visibility toggles with starred set
      app.userState.starred.add(app.PLACES[0].id);
      app.renderTripList();
      assert(getOrCreateEl("tripShareCard").style.display === "flex", "#tripShareCard must show when starred has items");
      app.userState.starred.clear();
      app.renderTripList();
      assert(getOrCreateEl("tripShareCard").style.display === "none", "#tripShareCard must hide again after clearing starred");
    } finally {
      app.state.plan = savedPlan67;
      app.state.planStartDate = savedStart67;
      app.state.tripSubTab = savedSubTab67;
      app.userState.starred.clear();
      savedStarred67.forEach(id => app.userState.starred.add(id));
    }

    // 2. Universal Command Bar ("我想要…", Ctrl/Cmd+K)
    assert(ctx.JpgoCommandBar && typeof ctx.JpgoCommandBar.search === "function", "Missing JpgoCommandBar");
    for (const id of ["btnOpenCmdBar", "btnMobCmdBar", "jpgoCmdPalette", "jpgoCmdPanel"]) {
      assert(indexHtml.includes(`id="${id}"`), `Missing v67 command bar element id="${id}"`);
    }
    const allCmds = ctx.JpgoCommandBar.getCommands();
    assert(allCmds.length >= 36, `Expected >= 36 commands, got ${allCmds.length}`);
    const cmdIds = new Set(allCmds.map(c => c.id));
    for (const reqId of [
      "health", "collab", "booking", "chatedit", "stopnotes", "packing", "budget", "snapshots", "print", "group",
      "livehud", "taxfx", "shopbag", "split", "accessdiet", "wheel", "wallet", "coupons", "drivekit", "dining", "airportexpress",
      "photoexif", "replay", "embed", "shortlink", "plaza",
    ]) {
      assert(cmdIds.has(reqId), `Command bar missing toolbox command: ${reqId}`);
    }
    vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
    const searchChecks = [
      ["票券", "wallet"],
      ["健檢", "health"],
      ["tax", "taxfx"],
      ["予約", "dining"],
      ["할인", "coupons"],
      ["海報", "act_poster"],
      ["分帳", "split"],
      ["自駕", "drivekit"],
    ];
    for (const [q, expectedId] of searchChecks) {
      const hits = ctx.JpgoCommandBar.search(q);
      assert(hits.length > 0 && hits.slice(0, 3).some(h => h.id === expectedId), `Command search("${q}") expected ${expectedId} in top 3, got ${hits.slice(0, 3).map(h => h.id).join(",")}`);
    }

    // Ctrl+K open & Escape close via window keydown listener
    let prevDefCalled = false;
    windowListeners.get("keydown")?.forEach(fn => fn({ key: "k", ctrlKey: true, preventDefault() { prevDefCalled = true; }, stopPropagation() {} }));
    assert(prevDefCalled === true && ctx.JpgoCommandBar.isOpen() === true && getOrCreateEl("jpgoCmdPalette").classList.contains("open"), "Ctrl+K did not open command palette");
    windowListeners.get("keydown")?.forEach(fn => fn({ key: "Escape", preventDefault() {}, stopPropagation() {} }));
    assert(ctx.JpgoCommandBar.isOpen() === false && !getOrCreateEl("jpgoCmdPalette").classList.contains("open"), "Escape did not close command palette");

    assert(ctx.JpgoCommandBar.execute("health") === true, "Command bar execute(health) failed");
    assert(ctx.JpgoCommandBar.execute("wallet") === true, "Command bar execute(wallet) failed");
    app.closeFeatureModal();

    // 3. Progressive-disclosure planner form (Basic 3 fields + collapsed Advanced <details>)
    assert(indexHtml.includes('id="plannerBasicFields"') && indexHtml.includes('<details class="planner-adv-details" id="plannerAdvancedDetails">'), "Missing collapsed #plannerAdvancedDetails wrapper");
    const advOpenIdx = indexHtml.indexOf('id="plannerAdvancedDetails"');
    const advCloseIdx = indexHtml.indexOf("</details>", advOpenIdx);
    assert(advOpenIdx > 0 && advCloseIdx > advOpenIdx, "Could not locate #plannerAdvancedDetails bounds");
    for (const basicId of ["planAreaSelect", "planDaysSelect", "planPaceSelect"]) {
      const idx = indexHtml.indexOf(`id="${basicId}"`);
      assert(idx > 0 && idx < advOpenIdx, `Basic field ${basicId} must sit above #plannerAdvancedDetails`);
    }
    for (const advId of ["planWishInput", "planPassSelect", "planStyleSelect", "planArriveAirportSelect", "planArriveTimeInput", "planStayInput"]) {
      const idx = indexHtml.indexOf(`id="${advId}"`);
      assert(idx > advOpenIdx && idx < advCloseIdx, `Advanced field ${advId} must live inside #plannerAdvancedDetails`);
    }
    const savedArr67 = app.state.planArriveTime;
    const savedPass67 = app.state.planPassIds;
    app.state.planArriveTime = "14:00";
    app.state.planPassIds = ["tokyo_subway"];
    const advTags = ctx.JpgoSmartCards.updateAdvSummaryBadge();
    assert(advTags.length >= 2 && getOrCreateEl("plannerAdvBadge").classList.contains("is-custom"), `Adv summary badge failed to reflect overrides: ${advTags}`);
    app.state.planArriveTime = savedArr67;
    app.state.planPassIds = savedPass67;
    ctx.JpgoSmartCards.updateAdvSummaryBadge();

    // 4. Contextual Smart Cards (strict max 3 + drive/pass isolation + dismiss/restore)
    assert(ctx.JpgoSmartCards && typeof ctx.JpgoSmartCards.evaluate === "function", "Missing JpgoSmartCards");
    ctx.JpgoSmartCards.clearDismissed();
    app.state.planStartDate = "2026-11-10"; // Tuesday weekday
    app.state.planArriveTime = "";
    app.state.planDepartTime = "";
    getOrCreateEl("planAreaSelect").value = "pref:東京都";
    getOrCreateEl("planDaysSelect").value = "3";
    getOrCreateEl("planPaceSelect").value = "15";
    app.state.planTravelMode = "pass";
    app.state.planSource = "area";
    app.generateTripPlan();
    const passCards = ctx.JpgoSmartCards.evaluate(app.state.plan);
    assert(passCards.length >= 1 && passCards.length <= 3, `Smart cards count must be 1..3, got ${passCards.length}`);
    assert(!passCards.some(c => c.id === "snow"), "Pass mode must never emit winter drive snow card");
    const renderedSc = getOrCreateEl("jpgoSmartCards").innerHTML;
    assert(renderedSc.includes("data-smart-card="), "#jpgoSmartCards did not render smart card markup");

    // Dismiss & restore check
    const firstCardId = passCards[0].id;
    ctx.JpgoSmartCards.dismiss(firstCardId);
    assert(!ctx.JpgoSmartCards.evaluate(app.state.plan).some(c => c.id === firstCardId), "dismiss() did not hide card");
    ctx.JpgoSmartCards.clearDismissed();

    // Drive-mode winter Hokkaido plan -> snow alert possible, rush NEVER emitted
    app.state.planStartDate = "2027-01-15";
    getOrCreateEl("planAreaSelect").value = "pref:北海道";
    app.state.planTravelMode = "drive";
    app.state.planDrivePreset = "";
    getOrCreateEl("planDriveSelect").value = "";
    app.generateTripPlan();
    const driveWinterCards = ctx.JpgoSmartCards.evaluate(app.state.plan);
    assert(driveWinterCards.length <= 3, `Drive winter cards exceeded 3: ${driveWinterCards.length}`);
    assert(!driveWinterCards.some(c => c.id === "rush"), "Drive mode must never emit metro rush-hour card");

    // Reset clean test state
    app.state.planTravelMode = "pass";
    ctx.JpgoSmartCards.clearDismissed();

    v67Stats = {
      adaptiveHomeFourPhasesOk: true,
      commandBarCatalogAndFuzzySearchOk: true,
      commandBarKeyboardToggleOk: true,
      progressiveThreeFieldPlannerOk: true,
      smartCardsMax3AndModeIsolationOk: true,
    };
  }

  // ============================================================
  // N. v68+ Last-Train Guardian, Gap Filler, Weather Cross-Day Reschedule & Mobile Polish
  // ============================================================
  let v68Stats = null;
  if (verNum >= 68) {
    assert(ctx.JpgoLastTrain && ctx.JpgoGapFiller && ctx.JpgoWeatherReschedule, "Missing v68 JpgoLastTrain / JpgoGapFiller / JpgoWeatherReschedule globals");
    assert(typeof ctx.JpgoWeather?.setMockForecast === "function" && typeof ctx.JpgoWeather?.clearMockForecast === "function", "Missing JpgoWeather mock hooks");

    const savedPlan68 = app.state.plan;
    const savedStart68 = app.state.planStartDate;
    const savedTimes68 = JSON.parse(JSON.stringify(app.state.planCustomTimes || {}));
    const savedMode68 = app.state.planTravelMode;
    try {
      // Build 3-day Tokyo pass itinerary
      app.state.planStartDate = "2026-11-10";
      app.state.planCustomTimes = {};
      app.state.planTravelMode = "pass";
      app.state.planSource = "area";
      getOrCreateEl("planAreaSelect").value = "pref:東京都";
      getOrCreateEl("planDaysSelect").value = "3";
      getOrCreateEl("planPaceSelect").value = "6";
      app.generateTripPlan();
      assert(app.state.plan?.days?.length === 3, "v68 setup Tokyo 3-day plan failed");

      // 1. Last-Train Guardian: pass mode late alert, station/links, live JST check & undo
      const d0LastId = app.state.plan.days[0][app.state.plan.days[0].length - 1];
      app.state.planCustomTimes[`0:${d0LastId}`] = { startMin: 22 * 60 + 20, endMin: 23 * 60 + 25 };
      const ltLate = ctx.JpgoLastTrain.analyzeDay(app.state.plan, 0, { forceLiveCheck: true, nowJstMin: 23 * 60 + 5 });
      assert(ltLate.enabled === true && (ltLate.level === "danger" || ltLate.level === "warn"), `Expected late last-train warning, got ${JSON.stringify({ level: ltLate.level, margin: ltLate.marginMin })}`);
      assert(ltLate.yahooUrl.includes("transit.yahoo.co.jp") && ltLate.gmapsUrl.includes("google.com/maps/dir/"), "Last-train transit URLs invalid");
      assert(ltLate.liveMarginMin !== null && ltLate.liveUrgency !== "none", "Last-train live JST check did not compute urgency");
      const ltBanner = ctx.JpgoLastTrain.renderDayBannerHtml(0, null, app.state.plan, "pass");
      assert(ltBanner.includes("last-train-banner"), "Last-train day banner missing");
      const ltLive = ctx.JpgoLastTrain.renderLiveBannerHtml(app.state.plan, 0);
      assert(ltLive.includes("today-last-train-strip"), "Last-train live strip missing");

      const beforeShiftLen = app.state.plan.days[0].length;
      const beforeShiftEnd = app.state.planCustomTimes[`0:${d0LastId}`].endMin;
      assert(ctx.JpgoLastTrain.shiftDayEarlier(0, -30) === true && ctx.JpgoLastTrain.canUndo() === true, "shiftDayEarlier failed");
      assert(app.state.planCustomTimes[`0:${d0LastId}`].endMin < beforeShiftEnd, "shiftDayEarlier did not move endMin earlier");
      assert(ctx.JpgoLastTrain.undoMitigation() === true, "Last-train undoMitigation(shift) failed");
      assert(app.state.planCustomTimes[`0:${d0LastId}`].endMin === beforeShiftEnd, "undoMitigation did not restore endMin");

      assert(ctx.JpgoLastTrain.trimLastStop(0) === true, "trimLastStop failed");
      assert(app.state.plan.days[0].length === beforeShiftLen - 1, "trimLastStop did not shorten Day 0");
      assert(ctx.JpgoLastTrain.undoMitigation() === true && app.state.plan.days[0].length === beforeShiftLen, "undoMitigation did not restore trimmed stop");

      // Strict drive-mode isolation
      app.state.plan.travelMode = "drive";
      const ltDrive = ctx.JpgoLastTrain.analyzePlan(app.state.plan);
      assert(ltDrive.enabled === false && ltDrive.reason === "drive_mode", "Last-train must be disabled in drive mode");
      assert(ctx.JpgoLastTrain.renderDayBannerHtml(0, null, app.state.plan, "drive") === "", "Last-train banner leaked in drive mode");
      assert(ctx.JpgoLastTrain.renderLiveBannerHtml(app.state.plan, 0) === "", "Last-train live strip leaked in drive mode");
      const driveSc = ctx.JpgoSmartCards.evaluate(app.state.plan);
      assert(!driveSc.some(c => c.id === "lasttrain"), "Drive mode Smart Cards must never emit lasttrain");
      app.state.plan.travelMode = "pass";
      app.state.planCustomTimes = {};

      // 2. Free-Time Gap Filler: between + early_end detection, open filter, cafe filter, insert & undo
      const g0 = app.state.plan.days[0][0];
      const g1 = app.state.plan.days[0][1];
      app.state.planCustomTimes[`0:${g0}`] = { startMin: 9 * 60, endMin: 10 * 60 };
      app.state.planCustomTimes[`0:${g1}`] = { startMin: 13 * 60, endMin: 14 * 60 };
      const gapsBetween = ctx.JpgoGapFiller.detectDayGaps(app.state.plan, 0, { minGapMin: 45 });
      assert(gapsBetween.some(g => g.kind === "between"), "Gap filler failed to detect between-stop gap");

      // Force early finish day on Day 1 (2 stops ending at 12:30)
      app.state.plan.days[1] = app.state.plan.days[1].slice(0, 2);
      const d1s0 = app.state.plan.days[1][0];
      const d1s1 = app.state.plan.days[1][1];
      app.state.planCustomTimes[`1:${d1s0}`] = { startMin: 9 * 60, endMin: 10 * 60 };
      app.state.planCustomTimes[`1:${d1s1}`] = { startMin: 10 * 60 + 20, endMin: 11 * 60 + 20 };
      const gapsEarly = ctx.JpgoGapFiller.detectDayGaps(app.state.plan, 1, { minGapMin: 45 });
      assert(gapsEarly.some(g => g.kind === "early_end"), "Gap filler failed to detect early_end gap");

      const usedBefore = new Set(app.state.plan.days.flat());
      const betweenGap = gapsBetween.find(g => g.kind === "between");
      const recsAll = ctx.JpgoGapFiller.recommendForGap(betweenGap, { catGroup: "all", limit: 5, plan: app.state.plan });
      assert(recsAll.length >= 1, "Gap filler returned 0 nearby Tokyo recommendations");
      assert(recsAll.every(r => !usedBefore.has(r.place.id)), "Gap filler recommended an already-used stop");
      for (const r of recsAll) {
        if (r.place.oh && betweenGap.isoDate && ctx.JpgoHours?.checkStopScheduleConflict) {
          assert(!ctx.JpgoHours.checkStopScheduleConflict(r.place.oh, betweenGap.isoDate, betweenGap.startMin, betweenGap.endMin)?.conflict, "Gap filler recommended a closed/conflicting place");
        }
      }
      const recsCafe = ctx.JpgoGapFiller.recommendForGap(betweenGap, { catGroup: "cafe", limit: 5, plan: app.state.plan });
      assert(recsCafe.every(r => r.place.cat === "咖啡・甜點・烘焙"), "Gap filler cafe filter leaked non-cafe place");

      const d0LenBefore = app.state.plan.days[0].length;
      const pickInsert = recsAll[0];
      assert(ctx.JpgoGapFiller.insertIntoGap(0, betweenGap.insertIdx, pickInsert.place.id, betweenGap) === true, "Gap filler insertIntoGap failed");
      assert(app.state.plan.days[0].length === d0LenBefore + 1 && app.state.plan.days[0].includes(pickInsert.place.id), "Inserted place missing from Day 0");
      assert(ctx.JpgoGapFiller.undoLastInsert() === true && app.state.plan.days[0].length === d0LenBefore && !app.state.plan.days[0].includes(pickInsert.place.id), "Gap filler undoLastInsert failed");

      // 3. Weather Cross-Day Auto Re-Scheduler (dry-run non-mutation + apply + undo)
      const indoorSet68 = app.INDOOR_CATS;
      const kyotoOutdoor = app.PLACES.filter(p => p.pref === "京都府" && !indoorSet68.has(p.cat) && !p.oh).slice(0, 3);
      const kyotoIndoor = app.PLACES.filter(p => p.pref === "京都府" && indoorSet68.has(p.cat) && !p.oh).slice(0, 3);
      assert(kyotoOutdoor.length >= 2 && kyotoIndoor.length >= 2, "Missing Kyoto outdoor/indoor fixtures for v68 test");
      app.state.plan = {
        title: "Kyoto WX Test",
        days: [
          [kyotoOutdoor[0].id, kyotoOutdoor[1].id],
          [kyotoIndoor[0].id, kyotoIndoor[1].id],
          [kyotoOutdoor[2].id, kyotoIndoor[2].id],
        ],
        travelMode: "pass",
        passIds: [],
        resolvedPassIds: [],
        drivePreset: "",
      };
      app.state.planCustomTimes = {};
      const origSnapshot68 = JSON.stringify(app.state.plan.days);
      ctx.JpgoWeather.setMockForecast({
        0: { icon: "🌧️", label: "有雨", isRainy: true, pop: 85, text: "🌧️ 有雨 85%" },
        1: { icon: "☀️", label: "晴朗", isRainy: false, pop: 10, text: "☀️ 晴朗 10%" },
        2: { icon: "⛅", label: "多雲", isRainy: false, pop: 20, text: "⛅ 多雲 20%" },
      });
      const wxPreview = ctx.JpgoWeatherReschedule.planCrossDayReschedule(app.state.plan);
      assert(JSON.stringify(app.state.plan.days) === origSnapshot68, "planCrossDayReschedule mutated live plan during dry-run!");
      assert(wxPreview.ok === true && wxPreview.swaps.length >= 1 && wxPreview.afterRainyOutdoor < wxPreview.beforeRainyOutdoor, `Expected weather reschedule improvement, got ${JSON.stringify({ ok: wxPreview.ok, reason: wxPreview.reason, swaps: wxPreview.swaps.length, before: wxPreview.beforeRainyOutdoor, after: wxPreview.afterRainyOutdoor })}`);

      // Smart card picks up cross-day weather suggestion & stays <= 3
      const wxSc = ctx.JpgoSmartCards.evaluate(app.state.plan);
      assert(wxSc.length <= 3 && wxSc.some(c => c.id === "rain" && c.icon === "☀️"), "Smart card did not surface weather cross-day reschedule");

      const appliedWx = ctx.JpgoWeatherReschedule.applyReschedule(wxPreview);
      assert(appliedWx.applied === true && ctx.JpgoWeatherReschedule.canUndo() === true, "applyReschedule failed");
      assert(JSON.stringify(app.state.plan.days) !== origSnapshot68, "applyReschedule did not update plan.days");
      assert(ctx.JpgoWeatherReschedule.undoReschedule() === true && JSON.stringify(app.state.plan.days) === origSnapshot68, "undoReschedule failed to restore exact days");
      ctx.JpgoWeather.clearMockForecast();

      // 4. Command Bar (44 items + 5-lang search) & Mobile Polish / SW checks
      const cmds68 = ctx.JpgoCommandBar.getCommands();
      assert(cmds68.length >= 44, `Expected >= 44 commands in v68, got ${cmds68.length}`);
      for (const reqId of ["lasttrain", "gapfiller", "weatherreschedule"]) {
        assert(cmds68.some(c => c.id === reqId), `Command bar missing v68 tool: ${reqId}`);
      }
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
      for (const [q, expId] of [["末班", "lasttrain"], ["空檔", "gapfiller"], ["天氣", "weatherreschedule"], ["막차", "lasttrain"], ["終電", "lasttrain"]]) {
        const hits = ctx.JpgoCommandBar.search(q);
        assert(hits.length > 0 && hits.slice(0, 3).some(h => h.id === expId), `v68 cmd search("${q}") expected ${expId}, got ${hits.slice(0, 3).map(h => h.id).join(",")}`);
      }
      assert(ctx.JpgoCommandBar.execute("lasttrain") === true, "Command bar execute(lasttrain) failed");
      assert(ctx.JpgoCommandBar.execute("gapfiller") === true, "Command bar execute(gapfiller) failed");
      assert(ctx.JpgoCommandBar.execute("weatherreschedule") === true, "Command bar execute(weatherreschedule) failed");
      app.closeFeatureModal();

      // 5. Mobile polish & Service Worker hardening static guards
      assert(swSrc.includes("SKIP_WAITING") && swSrc.includes('cache: "reload"') && swSrc.includes('cache.put("./index.html"'), "web/sw.js missing v68 update hardening");
      for (const tok of ["jpgoApplySwUpdate", "ensureMobileSheetHealthy", "pageshow", ".planner-cta-tab:not(.active)", ".speed-yt-dock.is-compact .speed-yt-frame-wrap", "userCompact", 'id="btnOpenGapFiller"', 'id="btnOpenWeatherReschedule"', 'id="btnOpenLastTrain"']) {
        assert(indexHtml.includes(tok), `web/index.html missing v68 marker: ${tok}`);
      }
    } finally {
      ctx.JpgoWeather.clearMockForecast();
      app.state.plan = savedPlan68;
      app.state.planStartDate = savedStart68;
      app.state.planCustomTimes = savedTimes68;
      app.state.planTravelMode = savedMode68;
    }

    v68Stats = {
      lastTrainGuardianAndDriveIsolationOk: true,
      gapFillerBetweenEarlyOpenFilterUndoOk: true,
      weatherCrossDayDryRunApplyUndoOk: true,
      commandBar44ItemsOk: true,
      mobilePolishAndSwHardeningOk: true,
    };
  }

  // ============================================================
  // O. v69+ Mobile BGM 64x36 Cascade Fix, Exact undoLastRemovedStop, 5-Lang & A11y Contrast Audit
  // ============================================================
  let v69Stats = null;
  if (verNum >= 69) {
    // 1. Mobile BGM media query isolation & zero-transition 64x36 guard
    assert(!/@media\s*\(max-width:\s*860px\)\s*\{/.test(indexHtml), "Bare overlapping @media (max-width: 860px) still exists");
    const tabletIdx = indexHtml.indexOf("@media (max-width: 860px) and (min-width: 821px)");
    const mobBgmIdx = indexHtml.indexOf("/* v68 Mobile BGM compact flow & scroll safety */");
    assert(tabletIdx > 0 && mobBgmIdx > tabletIdx, "Tablet 821-860px media query must precede mobile <=820px BGM block");
    const mobBgmSlice = indexHtml.slice(mobBgmIdx, mobBgmIdx + 1200);
    assert(
      /\.speed-yt-dock\.is-compact\s+\.speed-yt-frame-wrap\s*\{[\s\S]*?width:\s*64px;[\s\S]*?height:\s*36px;[\s\S]*?transition:\s*none;/.test(mobBgmSlice),
      "Mobile <=820px compact BGM frame rule missing 64x36 or transition: none"
    );
    assert(
      /\.speed-yt-frame-wrap\s*\{[\s\S]*?width:\s*136px;[\s\S]*?height:\s*77px;[\s\S]*?transition:\s*none;/.test(mobBgmSlice),
      "Mobile <=820px expanded BGM frame rule missing transition: none"
    );

    // 2. Deterministic undoLastRemovedStop() exact-order & custom-time preservation stress test
    const undoFnSrc = String(ctx.undoLastRemovedStop);
    assert(!undoFnSrc.includes("recomputePlanContinuity"), "undoLastRemovedStop must NOT call recomputePlanContinuity");
    const savedPlan69 = app.state.plan;
    const savedStart69 = app.state.planStartDate;
    const savedTimes69 = JSON.parse(JSON.stringify(app.state.planCustomTimes || {}));
    const savedActive69 = app.state.planActiveDay;
    const savedMapOnly69 = app.state.planMapOnly;
    try {
      app.state.planStartDate = "2026-11-10";
      app.state.planTravelMode = "pass";
      app.state.planSource = "area";
      app.state.planCustomTimes = {};
      getOrCreateEl("planAreaSelect").value = "pref:京都府";
      getOrCreateEl("planDaysSelect").value = "3";
      getOrCreateEl("planPaceSelect").value = "6";
      app.generateTripPlan();
      assert(app.state.plan?.days?.length === 3 && app.state.plan.days[0].length >= 4, "v69 Kyoto fixture invalid");

      // Deliberately reverse Day 0 so any accidental optimizeDayOrder() immediately breaks exact equality!
      app.state.plan.days[0].reverse();
      const d0 = app.state.plan.days[0];
      const midIdx = Math.floor(d0.length / 2);
      const lastIdx = d0.length - 1;
      app.state.planCustomTimes[`0:${d0[0]}`] = { startMin: 9 * 60 + 15, endMin: 10 * 60 + 5 };
      app.state.planCustomTimes[`0:${d0[midIdx]}`] = { startMin: 13 * 60 + 10, endMin: 14 * 60 + 20 };
      app.state.planActiveDay = 0;

      const expDays = JSON.stringify(app.state.plan.days);
      const expTimes = JSON.stringify(app.state.planCustomTimes);
      const expStays = JSON.stringify(app.state.plan.nightStays || null);

      for (const rmIdx of [0, midIdx, lastIdx]) {
        const rmId = app.state.plan.days[0][rmIdx];
        ctx.planRemoveStopWithUndo(0, rmIdx);
        assert(!app.state.plan.days[0].includes(rmId), `Stop ${rmId} not removed at idx ${rmIdx}`);
        assert(!app.state.planCustomTimes[`0:${rmId}`], `Custom time for removed stop ${rmId} was not cleared`);
        assert(ctx.undoLastRemovedStop() === true, `undoLastRemovedStop failed for idx ${rmIdx}`);
        assert(JSON.stringify(app.state.plan.days) === expDays, `undoLastRemovedStop drifted day order at idx ${rmIdx}`);
        assert(JSON.stringify(app.state.planCustomTimes) === expTimes, `undoLastRemovedStop drifted customTimes at idx ${rmIdx}`);
        assert(JSON.stringify(app.state.plan.nightStays || null) === expStays, `undoLastRemovedStop drifted nightStays at idx ${rmIdx}`);
        assert(app.state.planActiveDay === 0, `undoLastRemovedStop drifted planActiveDay at idx ${rmIdx}`);
      }

      // Sole stop inside a 1-stop day of a multi-day trip
      app.state.plan.days = [[d0[0]], [d0[1], d0[2]]];
      const expSingleDayInMulti = JSON.stringify(app.state.plan.days);
      app.state.planActiveDay = 0;
      ctx.planRemoveStopWithUndo(0, 0);
      assert(app.state.plan.days.length === 1, "Removing sole stop in Day 0 should collapse empty day");
      assert(ctx.undoLastRemovedStop() === true && JSON.stringify(app.state.plan.days) === expSingleDayInMulti && app.state.planActiveDay === 0, "Undo failed to restore collapsed day exactly");

      // Sole stop of entire 1-day 1-stop trip
      app.state.plan.days = [[d0[0]]];
      const expSingleTrip = JSON.stringify(app.state.plan.days);
      ctx.planRemoveStopWithUndo(0, 0);
      assert(app.state.plan === null, "Removing sole stop of entire trip should null state.plan");
      assert(ctx.undoLastRemovedStop() === true && app.state.plan && JSON.stringify(app.state.plan.days) === expSingleTrip, "Undo failed to restore nulled single-stop trip");

      // 3. 5-language localization, ARIA modal labels & contrast audit across the 4 focus features
      const indoorSet69 = app.INDOOR_CATS;
      const kyOut69 = app.PLACES.filter(p => p.pref === "京都府" && !indoorSet69.has(p.cat) && !p.oh).slice(0, 3);
      const kyIn69 = app.PLACES.filter(p => p.pref === "京都府" && indoorSet69.has(p.cat) && !p.oh).slice(0, 3);
      app.state.plan = {
        title: "v69 5-Lang Audit",
        days: [[kyOut69[0].id, kyOut69[1].id], [kyIn69[0].id, kyIn69[1].id]],
        travelMode: "pass",
        passIds: [],
        resolvedPassIds: [],
        drivePreset: "",
      };
      app.state.planCustomTimes = {};
      app.state.planActiveDay = -1;
      const modalBody69 = getOrCreateEl("jpgoFeatureModalBody");
      const wxSlot0 = getOrCreateEl("planDayWeather_0");
      ctx.JpgoWeather.setMockForecast({
        0: ctx.JpgoWeather.wmoToBadge(61, 80, 18, 12),
        1: ctx.JpgoWeather.wmoToBadge(0, 10, 22, 13),
      });

      for (const lk of langs) {
        vm.runInContext(`applyLanguage(${JSON.stringify(lk)}, false, false, false)`, ctx);
        const w0 = ctx.JpgoWeather.getDayWeather(0, "2026-11-10");
        ctx.JpgoWeather.renderDayWeatherIntoDom(0, "2026-11-10");
        const wxDom = wxSlot0.innerHTML;
        if (lk !== "zh") assert(!wxDom.includes("一鍵換室內"), `Hardcoded 一鍵換室內 leaked in ${lk}`);
        if (lk === "en") assert(!/[\u4e00-\u9fff]/.test(w0.text), `CJK leaked in EN weather badge: ${w0.text}`);

        ctx.JpgoStopNotes.openEditor(0, kyOut69[0].id);
        assert(modalBody69.innerHTML.includes('id="jpgoFeatureModalTitle"') && modalBody69.innerHTML.includes("aria-label="), `StopNotes editor missing ARIA in ${lk}`);

        ctx.JpgoStopNotes.openAllNotesModal();
        assert(modalBody69.innerHTML.includes('id="jpgoFeatureModalTitle"') && modalBody69.innerHTML.includes("aria-label="), `StopNotes overview missing ARIA in ${lk}`);

        ctx.JpgoLastTrain.openModal(0);
        assert(modalBody69.innerHTML.includes('id="jpgoFeatureModalTitle"') && modalBody69.innerHTML.includes("aria-label="), `LastTrain modal missing ARIA in ${lk}`);
        if (lk === "en" || lk === "ja" || lk === "ko") {
          assert(!modalBody69.innerHTML.includes("GMap 末班"), `Hardcoded GMap 末班 leaked in ${lk}`);
        }

        ctx.JpgoGapFiller.openModal(0);
        assert(modalBody69.innerHTML.includes('id="jpgoFeatureModalTitle"') && modalBody69.innerHTML.includes("aria-label="), `GapFiller modal missing ARIA in ${lk}`);

        ctx.JpgoWeatherReschedule.openModal();
        assert(modalBody69.innerHTML.includes('id="jpgoFeatureModalTitle"') && modalBody69.innerHTML.includes("aria-label="), `WeatherReschedule modal missing ARIA in ${lk}`);
        if (lk !== "en") assert(!modalBody69.innerHTML.includes(" outdoor)"), `Hardcoded outdoor) leaked in ${lk}`);
      }
      app.closeFeatureModal();

      // Static CSS & ARIA tokens
      for (const tok of [
        "--text-muted: var(--muted);",
        'aria-labelledby="jpgoFeatureModalTitle"',
        ".swap-hrs-ok { color: #047857;",
        '[data-theme="dark"] .weather-rain-swap-btn',
        '[data-theme="dark"] .wx-swap-side.is-rain span',
        '[data-theme="dark"] .wx-swap-side.is-dry span',
        '[data-theme="dark"] .wx-summary-bar',
        "@media (max-width: 480px)",
        ".lt-metrics-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }",
        ".wx-swap-row { grid-template-columns: 1fr;",
        ":not(.stop-sheet-danger)",
        "body.jpgo-modal-open .speed-yt-dock",
        "body.jpgo-modal-open .speed-yt-frame-wrap",
      ]) {
        assert(indexHtml.includes(tok), `web/index.html missing v69 a11y/contrast token: ${tok}`);
      }
      assert(/\.stop-sheet-act\s*\{[\s\S]*?white-space:\s*normal;/.test(indexHtml), ".stop-sheet-act missing white-space: normal");
      assert(/\.btn\.stop-sheet-danger\s*\{[\s\S]*?#e11d48/.test(indexHtml), ".btn.stop-sheet-danger missing crimson gradient");

      ctx.openStopActionSheet(0, 0, true);
      assert(modalBody69.innerHTML.includes('id="jpgoFeatureModalTitle"') && modalBody69.innerHTML.includes("aria-label="), "openStopActionSheet missing ARIA title/close label");
      if (ctx.document?.body?.classList?.contains) {
        assert(ctx.document.body.classList.contains("jpgo-modal-open") === true, "openFeatureModal did not add body.jpgo-modal-open");
      }
      app.closeFeatureModal();
      if (ctx.document?.body?.classList?.contains) {
        assert(ctx.document.body.classList.contains("jpgo-modal-open") === false, "closeFeatureModal did not remove body.jpgo-modal-open");
      }
    } finally {
      ctx.JpgoWeather.clearMockForecast();
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
      app.state.plan = savedPlan69;
      app.state.planStartDate = savedStart69;
      app.state.planCustomTimes = savedTimes69;
      app.state.planActiveDay = savedActive69;
      app.state.planMapOnly = savedMapOnly69;
    }

    v69Stats = {
      mobileBgm64x36CascadeIsolatedOk: true,
      undoLastRemovedStopExactOrderOk: true,
      fiveLangAndAriaModalAuditOk: true,
      wcagContrastAndNarrowLayoutOk: true,
    };
  }

  // ============================================================
  // P. v70+ Stop-Sheet Emoji Hygiene, Mobile #langSelect Reachability & Rain Simulation Preview
  // ============================================================
  let v70Stats = null;
  if (verNum >= 70) {
    // 1. Mobile #langSelect overflow fixes & always-reachable #langSelectMobile
    assert(indexHtml.includes('id="langSelectMobile"'), "web/index.html missing #langSelectMobile");
    assert(indexHtml.includes('closest("#btnMobBgmToggle")'), "web/index.html missing literal closest(\"#btnMobBgmToggle\")");
    const langGuardMatches = indexHtml.match(/e\.target\.closest\("#langSelectMobile"\)/g) || [];
    assert(langGuardMatches.length >= 2, `Expected >=2 #langSelectMobile handle guards, got ${langGuardMatches.length}`);
    assert(/\.search-input-wrap input\s*\{[\s\S]*?min-width:\s*0;/.test(indexHtml), ".search-input-wrap input missing min-width: 0");
    assert(/\.top-search-pill \.lang-select\s*\{[\s\S]*?min-width:\s*0;/.test(indexHtml), ".top-search-pill .lang-select missing min-width: 0");
    assert(/\.lang-select-mob\s*\{/.test(indexHtml), "web/index.html missing .lang-select-mob CSS");
    assert(/@media\s*\(max-width:\s*430px\)\s*\{[\s\S]*?\.handle-hint\s*\{\s*display:\s*none;\s*\}/.test(indexHtml), "Missing <=430px .handle-hint hide rule");

    // 2. Liquid Glass specificity guard on .weather-cross-day-btn & simulation banner CSS
    const lgExcludeMatches = indexHtml.match(/:not\(\.weather-cross-day-btn\)/g) || [];
    assert(lgExcludeMatches.length >= 4, `Expected >=4 :not(.weather-cross-day-btn) Liquid Glass exclusions, got ${lgExcludeMatches.length}`);
    assert(/\.mini-btn\.weather-cross-day-btn\s*\{[\s\S]*?background:\s*linear-gradient[\s\S]*?color:\s*#ffffff\s*!important;/.test(indexHtml), ".mini-btn.weather-cross-day-btn missing crisp white-on-blue gradient");
    assert(indexHtml.includes(".wx-sim-banner") && indexHtml.includes(".wx-sim-tag"), "Missing .wx-sim-banner or .wx-sim-tag CSS");
    assert(!indexHtml.includes('title="Undo rain swap"'), "Hardcoded title=\"Undo rain swap\" still exists in web/index.html");

    // 3. Runtime checks across all 5 languages (stop-sheet emojis, #langSelectMobile sync, rain sim toggle)
    const savedPlan70 = app.state.plan;
    const savedStart70 = app.state.planStartDate;
    const savedTimes70 = JSON.parse(JSON.stringify(app.state.planCustomTimes || {}));
    const savedActive70 = app.state.planActiveDay;
    const indoorSet70 = app.INDOOR_CATS;
    const kyOut70 = app.PLACES.filter(p => p.pref === "京都府" && !indoorSet70.has(p.cat) && !p.oh).slice(0, 3);
    const kyIn70 = app.PLACES.filter(p => p.pref === "京都府" && indoorSet70.has(p.cat) && !p.oh).slice(0, 3);
    assert(kyOut70.length >= 2 && kyIn70.length >= 2, "Missing Kyoto fixtures for v70 checks");
    const customFlagOrig = kyOut70[0].isCustom;
    try {
      app.state.plan = {
        title: "v70 Audit",
        days: [[kyOut70[0].id, kyOut70[1].id], [kyIn70[0].id, kyIn70[1].id]],
        travelMode: "pass",
        passIds: [],
        resolvedPassIds: [],
        drivePreset: "",
      };
      app.state.planStartDate = "2026-11-10";
      app.state.planCustomTimes = {};
      app.state.planActiveDay = -1;

      const modalBody70 = getOrCreateEl("jpgoFeatureModalBody");
      const wxSlot0 = getOrCreateEl("planDayWeather_0");
      const langMobEl = getOrCreateEl("langSelectMobile");

      for (const lk of langs) {
        vm.runInContext(`applyLanguage(${JSON.stringify(lk)}, false, false, false)`, ctx);
        assert(langMobEl.value === lk, `#langSelectMobile.value expected ${lk}, got ${langMobEl.value}`);

        // Normal stop action sheet — single 🌧️ emoji only
        ctx.openStopActionSheet(0, 0, true);
        const sheetNormal = modalBody70.innerHTML;
        assert(!sheetNormal.includes("🌧️ 🌧️"), `Duplicate 🌧️ in stop sheet (${lk})`);
        assert(!sheetNormal.includes("🌍 🌍"), `Duplicate 🌍 in stop sheet (${lk})`);
        assert(sheetNormal.includes("🌧️"), `Missing 🌧️ in stop sheet (${lk})`);

        // Custom stop action sheet — single 🌍 emoji only
        kyOut70[0].isCustom = true;
        ctx.openStopActionSheet(0, 0, true);
        const sheetCustom = modalBody70.innerHTML;
        assert(!sheetCustom.includes("🌍 🌍"), `Duplicate 🌍 on custom stop sheet (${lk})`);
        assert(sheetCustom.includes("🌍"), `Missing 🌍 on custom stop sheet (${lk})`);
        kyOut70[0].isCustom = customFlagOrig;
      }
      app.closeFeatureModal();

      // Clear mock forecast -> #btnWxSimRain should appear in Weather Reschedule modal
      ctx.JpgoWeather.clearRainSimulation(app.state.plan, app.state.planStartDate);
      assert(ctx.JpgoWeather.isMockForecastActive() === false, "clearRainSimulation did not deactivate mock forecast");
      ctx.JpgoWeatherReschedule.openModal();
      assert(modalBody70.innerHTML.includes('id="btnWxSimRain"'), "Missing #btnWxSimRain when no forecast/rain");

      // Enable rain simulation -> check all 5 languages (day slot + modal)
      assert(ctx.JpgoWeather.enableRainSimulation(app.state.plan, app.state.planStartDate) === true, "enableRainSimulation failed");
      assert(ctx.JpgoWeather.isMockForecastActive() === true, "isMockForecastActive should be true during rain simulation");
      for (const lk of langs) {
        vm.runInContext(`applyLanguage(${JSON.stringify(lk)}, false, false, false)`, ctx);
        ctx.JpgoWeather.renderDayWeatherIntoDom(0, "2026-11-10");
        const slotHtml = wxSlot0.innerHTML;
        assert(slotHtml.includes("day-weather-pill is-rainy"), `Missing .day-weather-pill.is-rainy in ${lk}`);
        assert(slotHtml.includes("wx-sim-tag"), `Missing .wx-sim-tag in ${lk}`);
        assert(slotHtml.includes("weather-rain-swap-btn"), `Missing .weather-rain-swap-btn in ${lk}`);
        assert(slotHtml.includes("weather-cross-day-btn"), `Missing .weather-cross-day-btn in ${lk}`);
        if (lk !== "zh") assert(!slotHtml.includes("一鍵換室內"), `Hardcoded 一鍵換室內 leaked in ${lk}`);
        if (lk === "en") assert(!/[\u4e00-\u9fff]/.test(slotHtml.replace(/<[^>]+>/g, "")), `CJK leaked in EN day weather slot: ${slotHtml}`);

        ctx.JpgoWeatherReschedule.openModal();
        const wxModalHtml = modalBody70.innerHTML;
        assert(wxModalHtml.includes("wx-sim-banner"), `Missing .wx-sim-banner in ${lk}`);
        assert(wxModalHtml.includes('id="btnWxClearSim"'), `Missing #btnWxClearSim in ${lk}`);
        assert(wxModalHtml.includes("wx-summary-bar"), `Missing .wx-summary-bar in ${lk}`);
        assert(wxModalHtml.includes("wx-swap-row"), `Missing .wx-swap-row in ${lk}`);
        if (lk === "en") assert(!/[\u4e00-\u9fff]/.test(wxModalHtml.replace(/<strong>[\s\S]*?<\/strong>/g, "").replace(/<[^>]+>/g, "")), `CJK leaked in EN wx modal chrome`);
        if (lk === "zh-CN") assert(!/[減準緩乾]/.test(wxModalHtml.replace(/<strong>[\s\S]*?<\/strong>/g, "").replace(/<[^>]+>/g, "")), `Traditional chars leaked in zh-CN wx modal chrome`);
      }

      // Exit simulation -> confirm cleared
      ctx.JpgoWeather.clearRainSimulation(app.state.plan, app.state.planStartDate);
      assert(ctx.JpgoWeather.isMockForecastActive() === false, "clearRainSimulation failed to turn off mock flag");
      ctx.JpgoWeatherReschedule.openModal();
      assert(!modalBody70.innerHTML.includes("wx-sim-banner") && modalBody70.innerHTML.includes('id="btnWxSimRain"'), "Sim banner persisted after clearRainSimulation");
      app.closeFeatureModal();
    } finally {
      kyOut70[0].isCustom = customFlagOrig;
      ctx.JpgoWeather.clearMockForecast();
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
      app.state.plan = savedPlan70;
      app.state.planStartDate = savedStart70;
      app.state.planCustomTimes = savedTimes70;
      app.state.planActiveDay = savedActive70;
    }

    v70Stats = {
      stopSheetNoDuplicateEmojiOk: true,
      mobileLangSelectAndOverflowFixOk: true,
      weatherCrossDayContrastFixedOk: true,
      rainSimulation5LangToggleOk: true,
    };
  }

  // ============================================================
  // Q. v71+ Exhaustive zh-CN Whole-Dictionary Guard, Feature Chrome & WCAG AA Contrast CSS Audit
  // ============================================================
  let v71Stats = null;
  if (verNum >= 71) {
    // 1. T2S_DICT integrity & zero-identity guard
    const koZhcnSrc71 = readUtf8("web/features/i18n_ko_zhcn.js");
    const dictMatch71 = /const T2S_DICT = (\{[^\n]+\});/.exec(koZhcnSrc71);
    assert(dictMatch71, "Missing T2S_DICT in web/features/i18n_ko_zhcn.js");
    const t2sDict71 = JSON.parse(dictMatch71[1]);
    assert(t2sDict71["紛"] === "纷", `Expected T2S_DICT["紛"]==="纷", got ${t2sDict71["紛"]}`);
    assert(t2sDict71["勞"] === "劳", `Expected T2S_DICT["勞"]==="劳", got ${t2sDict71["勞"]}`);
    assert(!("栃" in t2sDict71), "Japanese kokuji 栃 must NOT be in T2S_DICT (Tochigi stays 栃木)");
    const identityKeys71 = Object.keys(t2sDict71).filter(k => t2sDict71[k] === k);
    assert(identityKeys71.length === 0, `Identity no-op entries found in T2S_DICT: ${identityKeys71.join(",")}`);
    for (const reqCh of "側刪廂彙敗湊滾紀維聖膽見訖訶讚購錯閘駐驅驟鬆") {
      assert(reqCh in t2sDict71, `Missing required v71 T2S_DICT entry: ${reqCh}`);
    }

    // 2. Whole-dictionary I18N["zh-CN"] Traditional-char regression guard across ALL 1,009 keys
    const tradGuardRe71 = new RegExp("[" + Object.keys(t2sDict71).join("") + "]");
    for (const [k, v] of Object.entries(i18nObj["zh-CN"])) {
      const cleaned = (Array.isArray(v) ? v.join("|") : String(v))
        .replace(/日本語/g, "")
        .replace(/繁中/g, "")
        .replace(/Yahoo!乗換案内/g, "");
      const hit = tradGuardRe71.exec(cleaned);
      assert(!hit, `Traditional char "${hit?.[0]}" leaked in I18N["zh-CN"].${k}: ${cleaned.slice(0, 80)}`);
    }
    assert(i18nObj["zh-CN"].tabAnime === "🎬 圣地", `Expected zh-CN tabAnime="🎬 圣地", got ${i18nObj["zh-CN"].tabAnime}`);
    assert(i18nObj["zh-CN"].phaseEmptyBadge.includes("步骤 1"), `Expected zh-CN phaseEmptyBadge to include 步骤 1, got ${i18nObj["zh-CN"].phaseEmptyBadge}`);
    assert(i18nObj["zh-CN"].shopBagTitle.includes("计算器"), `Expected zh-CN shopBagTitle to include 计算器, got ${i18nObj["zh-CN"].shopBagTitle}`);
    assert(i18nObj["zh-CN"].langToggleTitle.includes("繁中") && i18nObj["zh-CN"].langToggleTitle.includes("简中"), `Expected zh-CN langToggleTitle to mention both 繁中 and 简中, got ${i18nObj["zh-CN"].langToggleTitle}`);
    const cl64 = changelog.find(x => x.v === "v64");
    assert(cl64 && !cl64["zh-CN"].includes("自動"), "CHANGELOG_ITEMS v64 zh-CN still contains 自動");

    // 3. Runtime zh-CN feature chrome checks (while preserving Japanese phrases!)
    const savedPlan71 = app.state.plan;
    const savedStart71 = app.state.planStartDate;
    const savedActive71 = app.state.planActiveDay;
    try {
      vm.runInContext(`applyLanguage("zh-CN", false, false, false)`, ctx);
      app.state.planStartDate = "2026-11-10";
      app.state.planTravelMode = "pass";
      getOrCreateEl("planAreaSelect").value = "pref:京都府";
      getOrCreateEl("planDaysSelect").value = "3";
      getOrCreateEl("planPaceSelect").value = "6";
      app.generateTripPlan();

      const paceSelHtml = ctx.JpgoFlightHp.renderDayPaceSelectHtml(0);
      assert(!/[廢無礙負時間種調]/.test(paceSelHtml), `Traditional leaked in zh-CN pace select: ${paceSelHtml}`);
      const hpHtml = ctx.JpgoFlightHp.renderDayHpHtml(0, { hp: 10, recovery: 0, status: "critical" });
      assert(hpHtml.includes("膝盖") && hpHtml.includes("温泉"), `Expected Simplified knee HP in zh-CN: ${hpHtml}`);
      const emgHtml = ctx.JpgoEmergency.renderHudTab({ lat: 35.68, lng: 139.76 });
      assert(emgHtml.includes("紧急救援") && emgHtml.includes("救急車を呼んでください"), "zh-CN emergency HUD must simplify Chinese chrome AND keep Japanese phrase intact");

      const modalBody71 = getOrCreateEl("jpgoFeatureModalBody");
      ctx.JpgoWallet.openModal("coupons");
      assert(modalBody71.innerHTML.includes("免税核心规定") && !modalBody71.innerHTML.includes("免稅核心規定"), "zh-CN coupons modal leaked Traditional");
      ctx.JpgoDriveKit.openModal();
      assert(modalBody71.innerHTML.includes("油种对色") && modalBody71.innerHTML.includes("レギュラー"), "zh-CN driveKit modal must simplify Chinese AND keep Japanese fuel labels");
      ctx.JpgoPacking.openModal();
      assert(modalBody71.innerHTML.includes("完成进度") && !modalBody71.innerHTML.includes("完成進度"), "zh-CN packing modal leaked Traditional");
      ctx.JpgoBudget.openModal();
      assert(modalBody71.innerHTML.includes("现金携带建议") && !modalBody71.innerHTML.includes("現金攜帶建議"), "zh-CN budget modal leaked Traditional");
      ctx.JpgoTemplates.openModal();
      assert(modalBody71.innerHTML.includes("特种兵") && !modalBody71.innerHTML.includes("特種兵"), "zh-CN templates modal leaked Traditional");
      ctx.JpgoBadges.openModal();
      assert(modalBody71.innerHTML.includes("已解锁") && !modalBody71.innerHTML.includes("已解鎖"), "zh-CN badges modal leaked Traditional");
      ctx.JpgoSpotSubmit.openModal();
      assert(modalBody71.innerHTML.includes("经度 Lng") && !modalBody71.innerHTML.includes("經度 Lng"), "zh-CN spotSubmit modal leaked Traditional");
      ctx.JpgoCollabRoom.openModal();
      assert(modalBody71.innerHTML.includes("建立新协作房间") && !modalBody71.innerHTML.includes("建立新協作房間"), "zh-CN collabRoom modal leaked Traditional");
      app.closeFeatureModal();
    } finally {
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
      app.state.plan = savedPlan71;
      app.state.planStartDate = savedStart71;
      app.state.planActiveDay = savedActive71;
    }

    // 4. WCAG AA & dark-mode CSS static assertions
    for (const tok of [
      "--accent: #0369a1;",
      "--muted: #475569;",
      "--warn: #9a3412;",
      '[data-theme="dark"] .mini-btn:not(.active):not(.on-visited):not(.on-starred):not(.weather-cross-day-btn),',
      '[data-theme="dark"] .mini-btn:not(.active):not(.on-visited):not(.on-starred):not(.weather-cross-day-btn):hover,',
      '[data-theme="dark"] .plan-travel-mode .btn.active#planTravelPass',
      '[data-theme="dark"] .plan-pass-pill.active',
      '[data-theme="dark"] .plan-day-pill.active',
      '[data-theme="dark"] .gmaps-primary-cta',
      '[data-theme="dark"] .budget-cash-badge.is-high',
      ".fuel-reg",
      ".health-score-num.is-yellow",
    ]) {
      assert(indexHtml.includes(tok), `web/index.html missing v71 WCAG AA token: ${tok}`);
    }

    v71Stats = {
      t2sDictIntegrityAnd746EntriesOk: true,
      zhCnWholeDictZeroTradLeaksOk: true,
      zhCnFeatureModalsAndJaPreservedOk: true,
      wcagAaDarkLightCssTokensOk: true,
    };
  }

  // ============================================================
  // R. v72 Cross-Genre Pilgrimage Expansion & Main-Map Auto-Sync
  // ============================================================
  let v72Stats = null;
  if (verNum >= 72) {
    // 1. Pilgrimage dataset integrity: 36 works, exact kind distribution, 0 Oarai, tips, syncMain, Japan coords, >=80% photos
    const pilgSrc72 = readUtf8("web/pilgrimage_data.js");
    assert(!pilgSrc72.includes("大洗"), "pilgrimage_data.js must NOT contain 大洗");
    const pilgCtx72 = { window: {} };
    vm.runInNewContext(pilgSrc72, pilgCtx72);
    const works72 = pilgCtx72.window.OPEN_PILGRIMAGE_WORKS;
    assert(Array.isArray(works72) && works72.length >= 36, `Expected >=36 pilgrimage works, got ${works72?.length}`);
    const kindCounts72 = { anime: 0, drama: 0, subculture: 0, niche: 0, meme: 0 };
    let totalPts72 = 0;
    let photoPts72 = 0;
    let syncTrue72 = 0;
    for (const w of works72) {
      assert(w.kind in kindCounts72, `Unexpected work kind ${w.kind} on id=${w.id}`);
      kindCounts72[w.kind]++;
      assert(Array.isArray(w.points) && w.points.length >= 3, `Work ${w.id} has too few points`);
      for (const pt of w.points) {
        totalPts72++;
        assert(typeof pt.tip === "string" && pt.tip.trim().length >= 8, `Point ${pt.id} missing practical tip`);
        assert(typeof pt.syncMain === "boolean", `Point ${pt.id} syncMain must be boolean`);
        if (pt.syncMain) syncTrue72++;
        assert(Number.isFinite(pt.lat) && pt.lat >= 20 && pt.lat <= 46.5, `Invalid Japan lat on ${pt.id}: ${pt.lat}`);
        assert(Number.isFinite(pt.lng) && pt.lng >= 122 && pt.lng <= 154.5, `Invalid Japan lng on ${pt.id}: ${pt.lng}`);
        assert(typeof pt.originURL === "string" && pt.originURL.startsWith("https://"), `Invalid originURL on ${pt.id}`);
        if (typeof pt.image === "string" && pt.image.startsWith("https://")) photoPts72++;
      }
    }
    assert(
      kindCounts72.anime >= 21 && kindCounts72.drama === 6 && kindCounts72.subculture === 3 && kindCounts72.niche === 3 && kindCounts72.meme === 3,
      `Unexpected kind distribution: ${JSON.stringify(kindCounts72)}`
    );
    const photoPct72 = (100 * photoPts72) / totalPts72;
    assert(photoPct72 >= 80, `Expected >=80% Wikimedia Commons photos, got ${photoPct72.toFixed(1)}% (${photoPts72}/${totalPts72})`);

    // 2. Main-map sync CSV & master count check
    const syncCsvPath72 = path.join(ROOT, "data/extra_lists/pilgrimage_sync.csv");
    assert(fs.existsSync(syncCsvPath72), "Missing data/extra_lists/pilgrimage_sync.csv");
    const syncCsvText72 = fs.readFileSync(syncCsvPath72, "utf8").replace(/^\uFEFF/, "").trim();
    const syncLines72 = syncCsvText72.split(/\r?\n/);
    assert(syncLines72[0] === "地點名稱,Google Maps 連結,緯度,經度,自訂分類,筆記", `Bad pilgrimage_sync.csv header: ${syncLines72[0]}`);
    const validCats72 = new Set([
      "拉麵・麵類", "燒肉・肉料理・炸物", "壽司・海鮮・和食・餐酒", "咖啡・甜點・烘焙",
      "溫泉・住宿飯店", "神社・寺廟・城堡・文化", "自然風景・公園・展望",
      "購物・古著・選物・商圈", "交通・車站・機場・港", "其他待分類",
    ]);
    for (let i = 1; i < syncLines72.length; i++) {
      assert(syncLines72[i].includes("🎬 聖地："), `Sync CSV row ${i} missing 🎬 聖地： note`);
      const matchedCat = [...validCats72].some(c => syncLines72[i].includes(`,${c},`));
      assert(matchedCat, `Sync CSV row ${i} missing valid category: ${syncLines72[i]}`);
    }
    const master72 = JSON.parse(readUtf8("data/places_master.json"));
    assert(master72.length >= 3961 && app.PLACES.length === master72.length, `Expected >=3961 places after sync, got master=${master72.length}, app=${app.PLACES.length}`);
    assert(Buffer.byteLength(readUtf8("web/places_data.js")) < 350000, "web/places_data.js exceeded 350KB cold-boot budget");

    // 3. SEO 36 SSR routes & 📸 tip rendering
    const seoMod72 = await import(pathToFileURL(path.join(ROOT, "src/seo_catalog.js")).href);
    assert(Object.keys(seoMod72.SEO_ANIME).length >= 36, `Expected >=36 SEO_ANIME entries, got ${Object.keys(seoMod72.SEO_ANIME).length}`);
    const workerMod72 = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const mockEnv72 = { ASSETS: { fetch: async () => new Response("ok", { status: 200 }) } };
    for (const [slug, expectId] of [["gundam-uc", 900101], ["first-love", 900201], ["godzilla-tokyo", 900206]]) {
      const r72 = await workerMod72.default.fetch(new Request(`https://jpgo.test/guide/anime/${slug}`), mockEnv72, {});
      const h72 = await r72.text();
      assert(r72.status === 200 && h72.includes("📸") && h72.includes(`/?anime=${expectId}`), `SSR route /guide/anime/${slug} failed tip or deep-link check`);
    }
    const siteXml72 = await (await workerMod72.default.fetch(new Request("https://jpgo.test/sitemap.xml"), mockEnv72, {})).text();
    for (const slug of ["gundam-uc", "first-love", "godzilla-tokyo"]) {
      assert(siteXml72.includes(`/guide/anime/${slug}`), `Sitemap missing /guide/anime/${slug}`);
    }

    // 4. Node VM UI: 6-tab counts, cross-category multi-select, lazy thumbnails, tips & balanced JpgoAnimeMix
    const savedActive72 = new Map(app.animeState.active);
    const savedKind72 = app.animeState.selectedKind;
    const savedPlan72 = app.state.plan;
    try {
      app.animeState.active.clear();
      const presetsEl72 = getOrCreateEl("animePresets");
      const kindTabsEl72 = getOrCreateEl("animeKindTabs");
      const expectedCounts72 = { all: works72.length, ...kindCounts72 };
      for (const [k, exp] of Object.entries(expectedCounts72)) {
        app.animeState.selectedKind = k;
        kindTabsEl72.children.length = 0;
        presetsEl72.children.length = 0;
        vm.runInContext(`renderAnimeKindTabs(); initAnitabiPresets();`, ctx);
        assert(kindTabsEl72.children.length === 6, `Expected 6 kind tabs, got ${kindTabsEl72.children.length}`);
        assert(presetsEl72.children.length === exp, `Kind "${k}" expected ${exp} preset chips, got ${presetsEl72.children.length}`);
        if (k !== "all") {
          assert(presetsEl72.children.every(ch => ch.dataset.kind === k), `Stale chip leaked into kind "${k}"`);
        }
      }

      // Activate 3 works from 3 different categories (anime + drama + meme)
      const cardsEl72 = getOrCreateEl("animeSpotCards");
      cardsEl72.children.length = 0;
      await app.toggleAnimeWork(328609, "", "", false);
      cardsEl72.children.length = 0;
      await app.toggleAnimeWork(900201, "", "", false);
      cardsEl72.children.length = 0;
      await app.toggleAnimeWork(900501, "", "", false);
      assert(app.animeState.active.size === 3, `Expected 3 cross-category active works, got ${app.animeState.active.size}`);
      assert(cardsEl72.children.length > 0, "Expected .anime-spot-card elements for active works");
      const firstCardHtml72 = cardsEl72.children[0].innerHTML || "";
      assert(firstCardHtml72.includes('loading="lazy"') && firstCardHtml72.includes('decoding="async"') && firstCardHtml72.includes("anime-tip-box"), `Spot card missing lazy img or tip: ${firstCardHtml72.slice(0, 200)}`);

      // openAnimeDetail shows lazy img + tip
      const wG = app.animeState.active.get(900501);
      vm.runInContext(`openAnimeDetail(animeState.active.get(900501), animeState.active.get(900501).points[1], "900501:${wG.points[1].id}", false)`, ctx);
      const heroHtml72 = getOrCreateEl("detailHeroMedia").innerHTML || "";
      const bodyHtml72 = getOrCreateEl("detailBody").innerHTML || "";
      assert(heroHtml72.includes('loading="lazy"') && heroHtml72.includes('decoding="async"'), "openAnimeDetail hero img missing lazy/async");
      assert(bodyHtml72.includes("anime-tip-box") && bodyHtml72.includes("📸"), "openAnimeDetail missing photo tip box");
      vm.runInContext(`closeDetailSheet()`, ctx);

      // JpgoAnimeMix cross-category round-robin plan
      const mixOk72 = ctx.JpgoAnimeMix.generateFromActiveAnime();
      assert(mixOk72 === true && app.state.plan?.days?.length >= 1, "JpgoAnimeMix failed across 3 categories");
      const mixFlat72 = app.state.plan.days.flat();
      const mixNotes72 = mixFlat72.map(id => app.placeById.get(id)?.note || "").join(" | ");
      assert(mixNotes72.includes("孤獨搖滾") && mixNotes72.includes("First Love") && mixNotes72.includes("爆紅打卡迷因"), "JpgoAnimeMix did not balance across all 3 active works");
    } finally {
      app.animeState.active.clear();
      for (const [k, v] of savedActive72.entries()) app.animeState.active.set(k, v);
      app.animeState.selectedKind = savedKind72;
      app.state.plan = savedPlan72;
      vm.runInContext(`renderAnimeKindTabs(); initAnitabiPresets(); renderAnimeUI();`, ctx);
    }

    // 5. zh-CN zero Traditional leaks across ALL 36 works + ANIME_WORK_ZHCN + v72 changelog
    const koZhcnSrc72 = readUtf8("web/features/i18n_ko_zhcn.js");
    const dict72 = JSON.parse(/const T2S_DICT = (\{[^\n]+\});/.exec(koZhcnSrc72)[1]);
    assert(Object.keys(dict72).length >= 867 && !("栃" in dict72), "T2S_DICT v72 regression");
    const tradRe72 = new RegExp("[" + Object.keys(dict72).join("") + "]");
    for (const [id, o] of Object.entries(ctx.JPGO_I18N_EXTRA.ANIME_WORK_ZHCN)) {
      for (const f of ["title", "area"]) {
        const hit = tradRe72.exec(o[f]);
        assert(!hit, `ANIME_WORK_ZHCN[${id}].${f} leaked ${hit?.[0]}: ${o[f]}`);
      }
    }
    for (const w of works72) {
      for (const raw of [w.title, w.area, ...w.points.flatMap(p => [p.cn, p.scene, p.tip])]) {
        const conv = ctx.JPGO_I18N_EXTRA.toZhCn(raw || "");
        const hit = tradRe72.exec(conv);
        assert(!hit, `Work ${w.id} zh-CN leaked ${hit?.[0]}: ${conv}`);
      }
    }
    const cl72 = changelog.find(x => x.v === "v72");
    assert(cl72 && cl72["zh-CN"], "Missing v72 changelog entry");
    const clHit72 = tradRe72.exec(cl72["zh-CN"].replace(/日本語/g, "").replace(/繁中/g, ""));
    assert(!clHit72, `v72 zh-CN changelog leaked Traditional char ${clHit72?.[0]}: ${cl72["zh-CN"].slice(0, 120)}`);

    v72Stats = {
      works: works72.length,
      kindCounts: kindCounts72,
      totalPoints: totalPts72,
      withPhoto: photoPts72,
      photoPct: Number(photoPct72.toFixed(1)),
      syncCandidates: syncTrue72,
      syncCsvRows: syncLines72.length - 1,
      masterPlaces: master72.length,
      seoAnimePages: Object.keys(seoMod72.SEO_ANIME).length,
      t2sEntries: Object.keys(dict72).length,
      crossCategoryMixOk: true,
      zhCnZeroLeaksOk: true,
    };
  }

  // ============================================================
  // S. v73 Personal Anime Masterpieces Pack (50 Themes / 246 Spots / 3,999 Places)
  // ============================================================
  let v73Stats = null;
  if (verNum >= 73) {
    // 1. Dataset integrity: exact 50 works, all 14 new IDs, 246 pts, 0 Oarai, tips, syncMain, Japan coords, >=80% photos, <260KB
    const pilgSrc73 = readUtf8("web/pilgrimage_data.js");
    assert(!pilgSrc73.includes("大洗"), "pilgrimage_data.js must NOT contain 大洗");
    const pilgBytes73 = Buffer.byteLength(pilgSrc73);
    assert(pilgBytes73 < 260000, `web/pilgrimage_data.js exceeded 260KB: ${pilgBytes73}`);
    const pilgCtx73 = { window: {} };
    vm.runInNewContext(pilgSrc73, pilgCtx73);
    const works73 = pilgCtx73.window.OPEN_PILGRIMAGE_WORKS;
    assert(Array.isArray(works73) && works73.length === 50, `Expected 50 pilgrimage works, got ${works73?.length}`);
    const ids73 = new Set(works73.map(w => w.id));
    for (let id = 900106; id <= 900119; id++) {
      assert(ids73.has(id), `Missing v73 anime work id=${id}`);
    }
    const kindCounts73 = { anime: 0, drama: 0, subculture: 0, niche: 0, meme: 0 };
    let totalPts73 = 0;
    let photoPts73 = 0;
    for (const w of works73) {
      kindCounts73[w.kind] = (kindCounts73[w.kind] || 0) + 1;
      for (const pt of w.points) {
        totalPts73++;
        assert(typeof pt.tip === "string" && pt.tip.trim().length >= 8, `Point ${pt.id} missing practical tip`);
        assert(typeof pt.syncMain === "boolean", `Point ${pt.id} syncMain must be boolean`);
        assert(Number.isFinite(pt.lat) && pt.lat >= 20 && pt.lat <= 46.5, `Invalid Japan lat on ${pt.id}`);
        assert(Number.isFinite(pt.lng) && pt.lng >= 122 && pt.lng <= 154.5, `Invalid Japan lng on ${pt.id}`);
        if (typeof pt.image === "string" && pt.image.startsWith("https://")) photoPts73++;
      }
    }
    assert(
      kindCounts73.anime === 35 && kindCounts73.drama === 6 && kindCounts73.subculture === 3 && kindCounts73.niche === 3 && kindCounts73.meme === 3,
      `Unexpected v73 kind counts: ${JSON.stringify(kindCounts73)}`
    );
    assert(totalPts73 === 246, `Expected 246 total pilgrimage points, got ${totalPts73}`);
    const photoPct73 = (100 * photoPts73) / totalPts73;
    assert(photoPct73 >= 80, `Expected >=80% photos in v73, got ${photoPct73.toFixed(1)}%`);

    // 2. Main-map count & size budget
    const master73 = JSON.parse(readUtf8("data/places_master.json"));
    assert(master73.length === 3999 && app.PLACES.length === 3999, `Expected 3999 places in v73, got master=${master73.length}, app=${app.PLACES.length}`);
    assert(Buffer.byteLength(readUtf8("web/places_data.js")) < 350000, "web/places_data.js exceeded 350KB budget");

    // 3. SEO 50 anime SSR pages + all 14 new slugs in sitemap.xml
    const seoMod73 = await import(pathToFileURL(path.join(ROOT, "src/seo_catalog.js")).href);
    assert(Object.keys(seoMod73.SEO_ANIME).length === 50, `Expected 50 SEO_ANIME entries, got ${Object.keys(seoMod73.SEO_ANIME).length}`);
    const workerMod73 = await import(pathToFileURL(path.join(ROOT, "src/worker.js")).href);
    const mockEnv73 = { ASSETS: { fetch: async () => new Response("ok", { status: 200 }) } };
    for (const [slug, expectId] of [
      ["ghibli-inspiration", 900106],
      ["steins-gate", 900109],
      ["summer-time-rendering", 900110],
      ["demon-slayer-real", 900119],
    ]) {
      const r73 = await workerMod73.default.fetch(new Request(`https://jpgo.test/guide/anime/${slug}`), mockEnv73, {});
      const h73 = await r73.text();
      assert(r73.status === 200 && h73.includes("📸") && h73.includes(`/?anime=${expectId}`), `SSR /guide/anime/${slug} check failed`);
    }
    const newSlugs73 = [
      "ghibli-inspiration", "blue-box", "after-the-rain", "steins-gate", "summer-time-rendering",
      "dangers-in-my-heart", "your-lie-in-april", "nagi-no-asukara", "higurashi-shirakawago",
      "my-dress-up-darling", "anohana-chichibu", "grand-blue-izu", "dandadan", "demon-slayer-real",
    ];
    const siteXml73 = await (await workerMod73.default.fetch(new Request("https://jpgo.test/sitemap.xml"), mockEnv73, {})).text();
    for (const slug of newSlugs73) {
      assert(siteXml73.includes(`/guide/anime/${slug}`), `Sitemap missing /guide/anime/${slug}`);
    }

    // 4. Node VM UI: 6-tab counts (50/35/6/3/3/3), v73 cross-select, lazy cards, detail, JpgoAnimeMix & #animeStatus live lang re-render
    const savedActive73 = new Map(app.animeState.active);
    const savedKind73 = app.animeState.selectedKind;
    const savedPlan73 = app.state.plan;
    const koZhcnSrc73 = readUtf8("web/features/i18n_ko_zhcn.js");
    const dict73 = JSON.parse(/const T2S_DICT = (\{[^\n]+\});/.exec(koZhcnSrc73)[1]);
    for (const reqK of ["磯", "謊", "蟬", "黨", "竈", "襲", "釣", "脇"]) {
      assert(reqK in dict73, `T2S_DICT missing required v73 key ${reqK}`);
    }
    for (const badK of ["栃", "喫", "菓", "驒"]) {
      assert(!(badK in dict73), `T2S_DICT must NOT contain Japanese/proper char ${badK}`);
    }
    for (const [k, v] of Object.entries(dict73)) {
      assert(k !== v, `T2S_DICT identity pair: ${k}`);
    }
    const tradRe73 = new RegExp("[" + Object.keys(dict73).join("") + "]");
    try {
      app.animeState.active.clear();
      const presetsEl73 = getOrCreateEl("animePresets");
      const kindTabsEl73 = getOrCreateEl("animeKindTabs");
      const expected73 = { all: 50, anime: 35, drama: 6, subculture: 3, niche: 3, meme: 3 };
      for (const [k, exp] of Object.entries(expected73)) {
        app.animeState.selectedKind = k;
        kindTabsEl73.children.length = 0;
        presetsEl73.children.length = 0;
        vm.runInContext(`renderAnimeKindTabs(); initAnitabiPresets();`, ctx);
        assert(kindTabsEl73.children.length === 6, `v73 expected 6 kind tabs`);
        assert(presetsEl73.children.length === exp, `v73 kind "${k}" expected ${exp} chips, got ${presetsEl73.children.length}`);
      }

      const cardsEl73 = getOrCreateEl("animeSpotCards");
      for (const wid of [900106, 900109, 900119, 900201]) {
        cardsEl73.children.length = 0;
        await app.toggleAnimeWork(wid, "", "", false);
      }
      assert(app.animeState.active.size === 4, `Expected 4 active works, got ${app.animeState.active.size}`);
      const card0Html73 = cardsEl73.children[0]?.innerHTML || "";
      assert(card0Html73.includes('loading="lazy"') && card0Html73.includes('decoding="async"') && card0Html73.includes("anime-tip-box"), "v73 spot card missing lazy/tip");

      // Check #animeStatus live re-render when switching zh -> zh-CN
      const statusBefore73 = getOrCreateEl("animeStatus").textContent || "";
      assert(statusBefore73.includes("已載入") || statusBefore73.includes("First Love"), `Expected zh #animeStatus, got: ${statusBefore73}`);
      vm.runInContext(`applyLanguage("zh-CN", false, false, false)`, ctx);
      const statusAfter73 = getOrCreateEl("animeStatus").textContent || "";
      assert(statusAfter73.includes("已载入"), `Expected zh-CN live-updated #animeStatus, got: ${statusAfter73}`);
      const stHit73 = tradRe73.exec(statusAfter73);
      assert(!stHit73, `zh-CN #animeStatus leaked Traditional char ${stHit73?.[0]}: ${statusAfter73}`);
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);

      // openAnimeDetail + balanced JpgoAnimeMix
      const wGhib = app.animeState.active.get(900106);
      vm.runInContext(`openAnimeDetail(animeState.active.get(900106), animeState.active.get(900106).points[0], "900106:${wGhib.points[0].id}", false)`, ctx);
      assert((getOrCreateEl("detailBody").innerHTML || "").includes("anime-tip-box"), "v73 openAnimeDetail missing tip box");
      vm.runInContext(`closeDetailSheet()`, ctx);

      const mixOk73 = ctx.JpgoAnimeMix.generateFromActiveAnime();
      assert(mixOk73 === true && app.state.plan?.days?.length >= 1, "v73 JpgoAnimeMix failed");
      const mixNotes73 = app.state.plan.days.flat().map(id => app.placeById.get(id)?.note || "").join(" | ");
      assert(mixNotes73.includes("吉卜力") && mixNotes73.includes("命運石之門") && mixNotes73.includes("鬼滅之刃") && mixNotes73.includes("First Love"), "v73 JpgoAnimeMix did not balance across all 4 works");
    } finally {
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
      app.animeState.active.clear();
      for (const [k, v] of savedActive73.entries()) app.animeState.active.set(k, v);
      app.animeState.selectedKind = savedKind73;
      app.state.plan = savedPlan73;
      app.animeState.lastStatus = null;
      vm.runInContext(`renderAnimeKindTabs(); initAnitabiPresets(); renderAnimeUI();`, ctx);
    }

    // 5. All 50 work IDs present across EN/JA/KO/ZHCN & zero Trad leaks in zh-CN
    const enWorks73 = vm.runInContext("ANIME_WORK_EN", ctx);
    const jaWorks73 = vm.runInContext("ANIME_WORK_JA", ctx);
    const koWorks73 = ctx.JPGO_I18N_EXTRA.ANIME_WORK_KO;
    const scWorks73 = ctx.JPGO_I18N_EXTRA.ANIME_WORK_ZHCN;
    for (const w of works73) {
      assert(enWorks73[w.id], `Missing ANIME_WORK_EN[${w.id}]`);
      assert(jaWorks73[w.id], `Missing ANIME_WORK_JA[${w.id}]`);
      assert(koWorks73[w.id], `Missing ANIME_WORK_KO[${w.id}]`);
      assert(scWorks73[w.id], `Missing ANIME_WORK_ZHCN[${w.id}]`);
      for (const f of ["title", "area"]) {
        const hit = tradRe73.exec(scWorks73[w.id][f]);
        assert(!hit, `ANIME_WORK_ZHCN[${w.id}].${f} leaked ${hit?.[0]}: ${scWorks73[w.id][f]}`);
      }
      for (const raw of [w.title, w.area, ...w.points.flatMap(p => [p.cn, p.scene, p.tip])]) {
        const conv = ctx.JPGO_I18N_EXTRA.toZhCn(raw || "");
        const hit = tradRe73.exec(conv);
        assert(!hit, `v73 work ${w.id} zh-CN leaked ${hit?.[0]}: ${conv}`);
      }
    }
    for (const [k, v] of Object.entries(i18nObj["zh-CN"])) {
      const cleaned = (Array.isArray(v) ? v.join("|") : String(v))
        .replace(/日本語/g, "").replace(/繁中/g, "").replace(/Yahoo!乗換案内/g, "");
      const hit = tradRe73.exec(cleaned);
      assert(!hit, `v73 I18N["zh-CN"].${k} leaked ${hit?.[0]}`);
    }
    const cl73 = changelog.find(x => x.v === "v73");
    assert(cl73 && cl73["zh-CN"], "Missing v73 changelog entry");
    const clHit73 = tradRe73.exec(cl73["zh-CN"].replace(/日本語/g, "").replace(/繁中/g, ""));
    assert(!clHit73, `v73 zh-CN changelog leaked ${clHit73?.[0]}`);

    v73Stats = {
      works: works73.length,
      kindCounts: kindCounts73,
      totalPoints: totalPts73,
      withPhoto: photoPts73,
      photoPct: Number(photoPct73.toFixed(1)),
      pilgrimageBytes: pilgBytes73,
      masterPlaces: master73.length,
      seoAnimePages: Object.keys(seoMod73.SEO_ANIME).length,
      t2sEntries: Object.keys(dict73).length,
      animeStatusLiveLangSyncOk: true,
      zhCnZeroLeaksOk: true,
    };
  }

  // ============================================================
  // T. v74 Dynamic Catalog 5-Language / zh-CN Localization & Pilgrimage Photo Precision
  // ============================================================
  let v74Stats = null;
  if (verNum >= 74) {
    // 1. Pilgrimage photo coverage (>=97%) & precision overrides + 18 backfilled spots
    const pilgSrc74 = readUtf8("web/pilgrimage_data.js");
    const pilgBytes74 = Buffer.byteLength(pilgSrc74);
    assert(pilgBytes74 < 260000, `web/pilgrimage_data.js exceeded 260KB: ${pilgBytes74}`);
    const pilgCtx74 = { window: {} };
    vm.runInNewContext(pilgSrc74, pilgCtx74);
    const works74 = pilgCtx74.window.OPEN_PILGRIMAGE_WORKS;
    const allPts74 = works74.flatMap(w => w.points || []);
    const byPtId74 = new Map(allPts74.map(p => [p.id, p]));
    const withPhoto74 = allPts74.filter(p => typeof p.image === "string" && p.image.startsWith("https://")).length;
    const photoPct74 = (100 * withPhoto74) / allPts74.length;
    assert(photoPct74 >= 97.0, `v74 expected >=97% pilgrimage photo coverage, got ${photoPct74.toFixed(1)}% (${withPhoto74}/${allPts74.length})`);

    const shelterPt74 = byPtId74.get("btr-shelter");
    assert(shelterPt74 && shelterPt74.image.startsWith("https://") && shelterPt74.originURL.includes("SHELTER.jpg") && !shelterPt74.originURL.includes("panoramio_(224)"), `btr-shelter photo override failed: ${JSON.stringify(shelterPt74)}`);

    const ginzanPt74 = byPtId74.get("gb-ginzan");
    assert(ginzanPt74 && ginzanPt74.image.startsWith("https://") && ginzanPt74.originURL.includes("Ginzan_Onsen") && !ginzanPt74.originURL.includes("32198320313"), `gb-ginzan photo override failed: ${JSON.stringify(ginzanPt74)}`);

    const backfilled18 = [
      "sd-kugenuma", "mg-omokage", "gbc-kawasaki-sta", "atr-minatomirai", "sg-ochanomizu", "bk-shibuya",
      "nagi-hatasu", "hg-wada", "hg-deai", "mdd-kamakura", "ano-bridge", "ano-jorinji",
      "ddd-higashimurayama", "aa-hikari", "qm-hage", "qm-koiyamagata", "qm-atama", "bm-gcan",
    ];
    for (const pid of backfilled18) {
      const pt = byPtId74.get(pid);
      assert(pt && typeof pt.image === "string" && pt.image.startsWith("https://"), `v74 backfilled spot missing HTTPS image: ${pid}`);
    }

    const master74 = JSON.parse(readUtf8("data/places_master.json"));
    assert(master74.length === 3999 && app.PLACES.length === 3999, `v74 must keep exact 3999 main-map places, got master=${master74.length}, app=${app.PLACES.length}`);

    // 2. T2S_DICT & Korean catalog maps completeness
    const koZhcnSrc74 = readUtf8("web/features/i18n_ko_zhcn.js");
    const dict74 = JSON.parse(/const T2S_DICT = (\{[^\n]+\});/.exec(koZhcnSrc74)[1]);
    assert(dict74["釧"] === "钏", `Expected T2S_DICT["釧"]==="钏", got ${dict74["釧"]}`);
    for (const badK of ["栃", "喫", "菓", "驒"]) {
      assert(!(badK in dict74), `T2S_DICT must NOT contain ${badK}`);
    }
    for (const [k, v] of Object.entries(dict74)) {
      assert(k !== v, `T2S_DICT identity pair: ${k}`);
    }
    const tradRe74 = new RegExp("[" + Object.keys(dict74).join("") + "]");
    const hanRe74 = /[\u4e00-\u9fff]/;

    const ex74 = ctx.JPGO_I18N_EXTRA;
    const airports74 = app.JAPAN_AIRPORTS;
    const passes74 = app.JAPAN_PASSES;
    const drives74 = app.SELF_DRIVE_PRESETS;
    const gmaps74 = vm.runInContext("GOOGLE_MAPS_LISTS", ctx);
    assert(airports74.length === 24 && Object.keys(ex74.AIRPORT_NAME_KO).length === 24, "AIRPORT_NAME_KO must cover all 24 airports");
    for (const ap of airports74) assert(ex74.AIRPORT_NAME_KO[ap.code], `Missing AIRPORT_NAME_KO[${ap.code}]`);
    assert(passes74.length === 29 && Object.keys(ex74.PASS_NOTE_KO).length === 29, "PASS_NOTE_KO must cover all 29 passes");
    for (const ps of passes74) assert(ex74.PASS_NOTE_KO[ps.id], `Missing PASS_NOTE_KO[${ps.id}]`);
    assert(drives74.length === 8 && Object.keys(ex74.DRIVE_ETC_KO).length === 8 && Object.keys(ex74.DRIVE_TIP_KO).length === 8, "DRIVE_ETC_KO / DRIVE_TIP_KO must cover all 8 presets");
    for (const d of drives74) assert(ex74.DRIVE_ETC_KO[d.id] && ex74.DRIVE_TIP_KO[d.id], `Missing DRIVE_*_KO[${d.id}]`);
    assert(gmaps74.length === 12 && Object.keys(ex74.GMAPS_LABEL_KO).length === 12, "GMAPS_LABEL_KO must cover all 12 Google Maps lists");
    for (const g of gmaps74) assert(ex74.GMAPS_LABEL_KO[g.id], `Missing GMAPS_LABEL_KO[${g.id}]`);

    // 3. Dynamic <select> 5-language & zero-leak runtime audit
    const selIds74 = ["planAreaSelect", "planPassSelect", "planDriveSelect", "planArriveAirportSelect", "planDepartAirportSelect"];
    const collectSelectTexts74 = sel => {
      const texts = [];
      const walk = node => {
        if (!node) return;
        if (node.tagName === "OPTGROUP" && node.label) texts.push(String(node.label));
        if (node.tagName === "OPTION" && node.textContent) texts.push(String(node.textContent));
        if (Array.isArray(node.children)) node.children.forEach(walk);
      };
      walk(sel);
      if (sel.innerHTML) {
        const reOpt = /<option[^>]*>([^<]+)<\/option>/g;
        let m;
        while ((m = reOpt.exec(sel.innerHTML)) !== null) texts.push(m[1]);
      }
      return texts;
    };

    try {
      for (const lk of ["zh", "zh-CN", "en", "ja", "ko"]) {
        for (const sid of selIds74) {
          const el = getOrCreateEl(sid);
          el.innerHTML = "";
          el.children.length = 0;
          el.options.length = 0;
        }
        vm.runInContext(`applyLanguage(${JSON.stringify(lk)}, false, false, false)`, ctx);
        const bySel = Object.fromEntries(selIds74.map(sid => [sid, collectSelectTexts74(getOrCreateEl(sid))]));
        const allSelText = Object.values(bySel).flat().join(" | ");

        if (lk === "zh-CN") {
          for (const txt of Object.values(bySel).flat()) {
            const hit = tradRe74.exec(txt.replace(/日本語/g, "").replace(/繁中/g, ""));
            assert(!hit, `zh-CN select leaked Trad "${hit?.[0]}": ${txt}`);
          }
          for (const ap of airports74) {
            const nm = app.displayAirportName(ap);
            assert(!tradRe74.exec(nm), `zh-CN displayAirportName(${ap.code}) leaked Trad: ${nm}`);
          }
          assert(app.displayAirportName("CTS") === "CTS 北海道新千岁机场", `Expected CTS zh-CN name, got ${app.displayAirportName("CTS")}`);
          let sawShoryudo = false;
          let sawKushiro = false;
          for (const ps of passes74) {
            const pn = vm.runInContext(`displayPassName(JAPAN_PASSES.find(x => x.id === ${JSON.stringify(ps.id)}))`, ctx);
            const pt = vm.runInContext(`displayPassNote(JAPAN_PASSES.find(x => x.id === ${JSON.stringify(ps.id)}))`, ctx);
            if (pn.includes("升龙道")) sawShoryudo = true;
            if (pt.includes("钏路")) sawKushiro = true;
            assert(!tradRe74.exec(pn), `zh-CN displayPassName(${ps.id}) leaked Trad: ${pn}`);
            assert(!tradRe74.exec(pt), `zh-CN displayPassNote(${ps.id}) leaked Trad: ${pt}`);
          }
          assert(sawShoryudo && sawKushiro, `zh-CN pass check missed 升龙道 (${sawShoryudo}) or 钏路 (${sawKushiro})`);
          for (const d of drives74) {
            const dn = vm.runInContext(`displayDriveName(SELF_DRIVE_PRESETS.find(x => x.id === ${JSON.stringify(d.id)}))`, ctx);
            const de = vm.runInContext(`displayDriveEtc(SELF_DRIVE_PRESETS.find(x => x.id === ${JSON.stringify(d.id)}))`, ctx);
            const dt = vm.runInContext(`displayDriveTip(SELF_DRIVE_PRESETS.find(x => x.id === ${JSON.stringify(d.id)}))`, ctx);
            for (const s of [dn, de, dt]) assert(!tradRe74.exec(s), `zh-CN drive(${d.id}) leaked Trad: ${s}`);
          }
          assert(bySel.planAreaSelect.includes("日本大区域") && bySel.planAreaSelect.includes("都道府县"), "zh-CN #planAreaSelect optgroups missing");
          assert(bySel.planArriveAirportSelect.some(x => x.includes("CTS 北海道新千岁机场")), "zh-CN #planArriveAirportSelect missing CTS");
        } else if (lk === "ko") {
          assert(bySel.planAreaSelect.includes("일본 권역") && bySel.planAreaSelect.includes("도도부현"), `ko #planAreaSelect optgroups mismatch: ${bySel.planAreaSelect.slice(0, 6).join(",")}`);
          assert(bySel.planArriveAirportSelect.some(x => x.includes("CTS 홋카이도 신치토세 공항")), "ko #planArriveAirportSelect missing CTS");
          assert(!hanRe74.test(allSelText), `ko selects leaked Han char: ${allSelText.match(/.{0,10}[\u4e00-\u9fff].{0,10}/)?.[0]}`);
          for (const ps of passes74) {
            const pt = vm.runInContext(`displayPassNote(JAPAN_PASSES.find(x => x.id === ${JSON.stringify(ps.id)}))`, ctx);
            assert(!hanRe74.test(pt), `ko displayPassNote(${ps.id}) leaked Han: ${pt}`);
          }
          for (const d of drives74) {
            const de = vm.runInContext(`displayDriveEtc(SELF_DRIVE_PRESETS.find(x => x.id === ${JSON.stringify(d.id)}))`, ctx);
            const dt = vm.runInContext(`displayDriveTip(SELF_DRIVE_PRESETS.find(x => x.id === ${JSON.stringify(d.id)}))`, ctx);
            assert(!hanRe74.test(de) && !hanRe74.test(dt), `ko drive(${d.id}) leaked Han: ${de} / ${dt}`);
          }
        } else if (lk === "en") {
          assert(bySel.planAreaSelect.includes("Regions") && bySel.planAreaSelect.includes("Prefectures"), "en #planAreaSelect optgroups missing");
          assert(bySel.planArriveAirportSelect.some(x => x.includes("CTS Sapporo New Chitose")), "en #planArriveAirportSelect missing CTS");
          assert(!hanRe74.test(allSelText), `en selects leaked Han char: ${allSelText.match(/.{0,10}[\u4e00-\u9fff].{0,10}/)?.[0]}`);
        } else if (lk === "ja") {
          assert(bySel.planAreaSelect.includes("エリア") && bySel.planAreaSelect.includes("都道府県"), "ja #planAreaSelect optgroups missing");
          assert(bySel.planArriveAirportSelect.some(x => x.includes("CTS 新千歳空港（札幌）")), "ja #planArriveAirportSelect missing CTS");
        }
      }
    } finally {
      vm.runInContext(`applyLanguage("zh", false, false, false)`, ctx);
    }

    // 4. v74 changelog completeness & zero Trad leaks in zh-CN
    const cl74 = changelog[0];
    assert(cl74 && cl74.v === "v74", `Expected CHANGELOG_ITEMS[0].v==="v74", got ${cl74?.v}`);
    for (const lk of langs) assert(typeof cl74[lk] === "string" && cl74[lk].length > 40, `v74 changelog missing ${lk}`);
    const clHit74 = tradRe74.exec(cl74["zh-CN"].replace(/日本語/g, "").replace(/繁中/g, ""));
    assert(!clHit74, `v74 zh-CN changelog leaked Trad char "${clHit74?.[0]}": ${cl74["zh-CN"].slice(0, 120)}`);

    v74Stats = {
      totalPoints: allPts74.length,
      withPhoto: withPhoto74,
      photoPct: Number(photoPct74.toFixed(1)),
      pilgrimageBytes: pilgBytes74,
      masterPlaces: master74.length,
      t2sEntries: Object.keys(dict74).length,
      shelterAndGinzanFixedOk: true,
      backfilled18Ok: true,
      dynamicSelects5LangZeroLeaksOk: true,
    };
  }

  assert(fatalErrors.length === 0, `Fatal async errors:\n${fatalErrors.join("\n")}`);

  const summary = {
    version: verTag,
    places: app.PLACES.length,
    features: featureFiles.length,
    i18nKeys: zhKeys.length,
    i18nLangs: langs.length,
    combosTested: comboCount,
    v50: v50Stats,
    v51: v51Stats,
    v52: verNum >= 52 ? { lazyCount: lazyFiles.length, osmAccess: osmAccessStats } : null,
    v57: v57Stats,
    v59: v59Stats,
    v61: v61Stats,
    v62: v62Stats,
    v63: v63Stats,
    v64: v64Stats,
    v65: v65Stats,
    v66: v66Stats,
    v67: v67Stats,
    v68: v68Stats,
    v69: v69Stats,
    v70: v70Stats,
    v71: v71Stats,
    v72: v72Stats,
    v73: v73Stats,
    v74: v74Stats,
  };
  console.log("VERIFY_ALL_PASSED " + JSON.stringify(summary));
  process.exit(0);
}

run().catch(err => {
  console.error("VERIFY_ALL_FAILED:", err?.stack || err);
  process.exit(1);
});
