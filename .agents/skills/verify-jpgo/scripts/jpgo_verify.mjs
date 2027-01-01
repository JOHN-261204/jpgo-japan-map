#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");
const LOCAL_SERVER_SCRIPT = path.join(__dirname, "local_server.mjs");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      out[key] = next;
      i++;
    } else {
      out[key] = "true";
    }
  }
  return out;
}

function defaultRunId() {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return `run-${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

function resolveRunDir(args, requireId = true) {
  if (args["run-dir"]) {
    const dir = path.resolve(args["run-dir"]);
    return { runId: args["run-id"] || path.basename(dir), runDir: dir };
  }
  const runId = args["run-id"] || (requireId ? defaultRunId() : "");
  return {
    runId,
    runDir: runId ? path.join(REPO_ROOT, ".verify-runs", runId) : "",
  };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === "EPERM";
  }
}

function readPidFile(pidPath) {
  if (!fs.existsSync(pidPath)) return null;
  const raw = fs.readFileSync(pidPath, "utf8").trim();
  const pid = Number(raw);
  return Number.isInteger(pid) && pid > 0 ? pid : null;
}

function readJsonFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function writeEvidenceIfRequested(evidencePath, obj) {
  if (!evidencePath) return;
  const abs = path.resolve(evidencePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, `${JSON.stringify(obj, null, 2)}\n`, "utf8");
}

function readRepoVersions() {
  const workerSrc = fs.readFileSync(path.join(REPO_ROOT, "src/worker.js"), "utf8");
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, "web/index.html"), "utf8");
  const swSrc = fs.readFileSync(path.join(REPO_ROOT, "web/sw.js"), "utf8");

  const workerVer = /const\s+CACHE_VERSION\s*=\s*"(v\d+)"/.exec(workerSrc)?.[1] || null;
  const indexNum = /const\s+APP_VERSION_NUM\s*=\s*(\d+)/.exec(indexHtml)?.[1] || null;
  const swVer = /const\s+CACHE_NAME\s*=\s*"jpgo-map-app-(v\d+)"/.exec(swSrc)?.[1] || null;
  const indexVer = indexNum ? `v${indexNum}` : null;
  const consistent = Boolean(workerVer && indexVer && swVer && workerVer === indexVer && workerVer === swVer);
  return { workerVer, indexNum: indexNum ? Number(indexNum) : null, indexVer, swVer, consistent };
}

function terminateExactPid(pid) {
  if (!isPidAlive(pid)) return { wasAlive: false, method: "none" };
  let method = "SIGTERM";
  try {
    process.kill(pid, "SIGTERM");
  } catch {}
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (!isPidAlive(pid)) return { wasAlive: true, method };
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 80);
  }
  if (process.platform === "win32") {
    method = "taskkill";
    try {
      execFileSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    } catch {}
  } else {
    method = "SIGKILL";
    try {
      process.kill(pid, "SIGKILL");
    } catch {}
  }
  const hardDeadline = Date.now() + 2000;
  while (Date.now() < hardDeadline) {
    if (!isPidAlive(pid)) return { wasAlive: true, method };
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 80);
  }
  return { wasAlive: true, method, stillAlive: isPidAlive(pid) };
}

function readLogTail(logPath, maxLines = 40) {
  if (!fs.existsSync(logPath)) return "";
  const lines = fs.readFileSync(logPath, "utf8").split(/\r?\n/);
  return lines.slice(-maxLines).join("\n");
}

function resolveTarget(args) {
  if (args.url) {
    return { mode: "url", url: String(args.url).replace(/\/+$/, ""), runId: args["run-id"] || null, runDir: null };
  }
  const { runId, runDir } = resolveRunDir(args, false);
  if (!runDir) throw new Error("Provide either --run-id <id>, --run-dir <path>, or --url <url>");
  const runtimeDir = path.join(runDir, "runtime");
  const info = readJsonFile(path.join(runtimeDir, "server.json"));
  const pid = readPidFile(path.join(runtimeDir, "server.pid"));
  if (!info || !info.url) {
    throw new Error(`No running server metadata found at ${path.join(runtimeDir, "server.json")}`);
  }
  return { mode: "local", url: info.url.replace(/\/+$/, ""), runId, runDir, runtimeDir, info, pid };
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function cmdLaunch(args) {
  const { runId, runDir } = resolveRunDir(args, true);
  const runtimeDir = path.join(runDir, "runtime");
  const evidenceDir = path.join(runDir, "evidence");
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.mkdirSync(evidenceDir, { recursive: true });

  const pidPath = path.join(runtimeDir, "server.pid");
  const infoPath = path.join(runtimeDir, "server.json");
  const logPath = path.join(runtimeDir, "server.log");

  const existingPid = readPidFile(pidPath);
  if (existingPid && isPidAlive(existingPid)) {
    throw new Error(`Refusing to double-drive run-id "${runId}": PID ${existingPid} is already alive (${pidPath}). Run stop first or pick another --run-id.`);
  }
  if (fs.existsSync(pidPath)) fs.rmSync(pidPath, { force: true });
  if (fs.existsSync(infoPath)) fs.rmSync(infoPath, { force: true });

  const port = args.port !== undefined ? String(args.port) : "0";
  const logFd = fs.openSync(logPath, "a");
  const child = spawn(
    process.execPath,
    [LOCAL_SERVER_SCRIPT, "--port", port, "--run-dir", runDir, "--repo-root", REPO_ROOT],
    {
      detached: true,
      stdio: ["ignore", logFd, logFd],
      windowsHide: true,
    }
  );
  child.unref();
  fs.closeSync(logFd);

  const deadline = Date.now() + 10000;
  let info = null;
  let health = null;
  let lastErr = "Timed out waiting for server.json";

  while (Date.now() < deadline) {
    if (!isPidAlive(child.pid)) {
      lastErr = `Server process ${child.pid} exited early`;
      break;
    }
    if (fs.existsSync(infoPath)) {
      try {
        info = readJsonFile(infoPath);
        if (info?.url) {
          const [hRes, idxRes, placesRes] = await Promise.all([
            fetchWithTimeout(`${info.url}/api/health`),
            fetchWithTimeout(`${info.url}/`),
            fetchWithTimeout(`${info.url}/places_data.js`),
          ]);
          if (hRes.ok && idxRes.ok && placesRes.ok) {
            const hJson = await hRes.json();
            const idxText = await idxRes.text();
            const placesText = await placesRes.text();
            if (
              hJson?.ok === true &&
              idxText.includes('id="appSheet"') &&
              idxText.includes("APP_VERSION_NUM") &&
              placesText.includes("window.JAPAN_PLACES")
            ) {
              health = hJson;
              break;
            }
            lastErr = "Readiness payload assertions not satisfied yet";
          } else {
            lastErr = `Readiness HTTP statuses: health=${hRes.status}, index=${idxRes.status}, places=${placesRes.status}`;
          }
        }
      } catch (err) {
        lastErr = err?.message || String(err);
      }
    }
    await sleep(120);
  }

  if (!health || !info) {
    terminateExactPid(child.pid);
    fs.rmSync(pidPath, { force: true });
    fs.rmSync(infoPath, { force: true });
    const tail = readLogTail(logPath);
    console.error(`Launch failed for run-id "${runId}": ${lastErr}`);
    if (tail) console.error(`--- server.log tail ---\n${tail}`);
    process.exit(1);
  }

  const result = {
    ok: true,
    runId,
    runDir,
    evidenceDir,
    pid: info.pid,
    port: info.port,
    url: info.url,
    health,
  };
  console.log(JSON.stringify(result, null, 2));
}

async function readExpectedSeoCount() {
  const seoMod = await import(pathToFileURL(path.join(REPO_ROOT, "src/seo_catalog.js")).href);
  return (
    Object.keys(seoMod.SEO_PREFS).length +
    Object.keys(seoMod.SEO_COMBOS).length +
    Object.keys(seoMod.SEO_ANIME).length +
    Object.keys(seoMod.SEO_PASSES).length
  );
}

async function cmdDoctor(args) {
  const target = resolveTarget(args);
  const repoVersions = readRepoVersions();
  const expectedSeoCount = await readExpectedSeoCount();
  const checks = [];
  const addCheck = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail });

  addCheck("repo_version_parity", repoVersions.consistent, repoVersions);

  if (target.mode === "local") {
    const alive = isPidAlive(target.pid);
    const pidMatches = Boolean(target.pid && target.info && target.pid === target.info.pid);
    addCheck("local_pid_alive", alive, { pid: target.pid, url: target.url });
    addCheck("local_pid_matches_metadata", pidMatches, { pidFile: target.pid, metaPid: target.info?.pid });
  }

  let health = null;
  try {
    const hRes = await fetchWithTimeout(`${target.url}/api/health`);
    const body = await hRes.json();
    health = body;
    addCheck("api_health_ok", hRes.status === 200 && body?.ok === true, { status: hRes.status, ok: body?.ok });
    addCheck(
      "api_health_version_match",
      body?.version === repoVersions.workerVer,
      { actual: body?.version, expected: repoVersions.workerVer }
    );
    addCheck(
      "api_health_seo_count",
      expectedSeoCount >= 283 && body?.seoPageCount === expectedSeoCount,
      { actual: body?.seoPageCount, expected: expectedSeoCount }
    );
  } catch (err) {
    addCheck("api_health_ok", false, { error: err?.message || String(err) });
  }

  try {
    const idxRes = await fetchWithTimeout(`${target.url}/`);
    const html = await idxRes.text();
    const expectedLine = repoVersions.indexNum !== null ? `APP_VERSION_NUM = ${repoVersions.indexNum}` : "";
    addCheck(
      "index_html_ready",
      idxRes.status === 200 && html.includes('id="appSheet"') && Boolean(expectedLine) && html.includes(expectedLine),
      { status: idxRes.status, hasAppSheet: html.includes('id="appSheet"'), expectedLine }
    );
  } catch (err) {
    addCheck("index_html_ready", false, { error: err?.message || String(err) });
  }

  try {
    const pRes = await fetchWithTimeout(`${target.url}/places_data.js`);
    const buf = Buffer.from(await pRes.arrayBuffer());
    const textHead = buf.toString("utf8");
    addCheck(
      "places_data_ready",
      pRes.status === 200 && buf.byteLength > 100000 && textHead.includes("window.JAPAN_PLACES"),
      { status: pRes.status, byteLength: buf.byteLength }
    );
  } catch (err) {
    addCheck("places_data_ready", false, { error: err?.message || String(err) });
  }

  try {
    const swRes = await fetchWithTimeout(`${target.url}/sw.js`);
    const swText = await swRes.text();
    const expectedCache = `jpgo-map-app-${repoVersions.swVer}`;
    addCheck(
      "sw_version_match",
      swRes.status === 200 && swText.includes(expectedCache),
      { status: swRes.status, expectedCache }
    );
  } catch (err) {
    addCheck("sw_version_match", false, { error: err?.message || String(err) });
  }

  const ok = checks.every(c => c.pass);
  const report = {
    ok,
    checkedAt: new Date().toISOString(),
    mode: target.mode,
    url: target.url,
    runId: target.runId,
    pid: target.mode === "local" ? target.pid : null,
    expectedVersion: repoVersions.workerVer,
    health,
    checks,
  };
  writeEvidenceIfRequested(args.evidence, report);
  console.log(JSON.stringify(report, null, 2));
  if (!ok) process.exit(1);
}

async function cmdHttpCheck(args) {
  const target = resolveTarget(args);
  const repoVersions = readRepoVersions();
  const expectedSeoCount = await readExpectedSeoCount();
  const checks = [];
  let kvBound = false;

  async function runCheck(method, routePath, init, verifyFn) {
    const url = `${target.url}${routePath}`;
    try {
      const res = await fetchWithTimeout(url, { method, ...init });
      const text = method === "OPTIONS" ? "" : await res.text();
      const { pass, detail } = verifyFn(res, text);
      checks.push({ method, path: routePath, status: res.status, pass: Boolean(pass), detail });
    } catch (err) {
      checks.push({ method, path: routePath, status: 0, pass: false, detail: { error: err?.message || String(err) } });
    }
  }

  await runCheck("GET", "/api/health", {}, (res, text) => {
    let json = null;
    try { json = JSON.parse(text); } catch {}
    kvBound = Boolean(json?.kvBound);
    return {
      pass: res.status === 200 && json?.ok === true && expectedSeoCount >= 283 && json?.seoPageCount === expectedSeoCount,
      detail: { ok: json?.ok, version: json?.version, seoPageCount: json?.seoPageCount, expectedSeoCount, kvBound },
    };
  });

  await runCheck("GET", "/guide", {}, (res, text) => ({
    pass: res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && text.includes("JPGO"),
    detail: { contentType: res.headers.get("content-type"), length: text.length },
  }));

  await runCheck("GET", "/kyoto", {}, (res, text) => ({
    pass:
      res.status === 200 &&
      (res.headers.get("content-type") || "").includes("text/html") &&
      text.includes("og:image") &&
      text.includes("application/ld+json"),
    detail: { hasOgImage: text.includes("og:image"), hasJsonLd: text.includes("application/ld+json") },
  }));

  await runCheck("GET", "/guide/anime/bocchi-the-rock", {}, (res, text) => ({
    pass: res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && text.includes("/?anime="),
    detail: { hasDeepLink: text.includes("/?anime=") },
  }));

  await runCheck("GET", "/guide/pass/tokyo_subway", {}, (res, text) => ({
    pass: res.status === 200 && (res.headers.get("content-type") || "").includes("text/html") && text.includes("/?pass="),
    detail: { hasDeepLink: text.includes("/?pass=") },
  }));

  await runCheck("GET", "/sitemap.xml", {}, (res, text) => ({
    pass:
      res.status === 200 &&
      (res.headers.get("content-type") || "").includes("xml") &&
      text.includes("/guide/anime/") &&
      text.includes("/guide/pass/"),
    detail: { hasAnime: text.includes("/guide/anime/"), hasPass: text.includes("/guide/pass/"), urlCount: (text.match(/<url>/g) || []).length },
  }));

  await runCheck("GET", "/robots.txt", {}, (res, text) => ({
    pass: res.status === 200 && text.includes("Sitemap:"),
    detail: { bodyPreview: text.trim().slice(0, 120) },
  }));

  await runCheck("OPTIONS", "/api/client-error", {}, res => ({
    pass: res.status === 204,
    detail: { allowMethods: res.headers.get("access-control-allow-methods") },
  }));

  await runCheck(
    "POST",
    "/api/client-error",
    {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        v: repoVersions.workerVer || "v0",
        kind: "verify-probe",
        msg: "jpgo_verify smoke check",
        src: "jpgo_verify.mjs",
        line: 0,
        col: 0,
        lang: "zh",
        path: "/",
        ua: "jpgo_verify",
      }),
    },
    (res, text) => {
      let json = null;
      try { json = JSON.parse(text); } catch {}
      return {
        pass: res.status === 200 && json?.ok === true,
        detail: json,
      };
    }
  );

  await runCheck("GET", "/api/plaza", {}, (res, text) => {
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return {
      pass: res.status === 200 && json?.ok === true && typeof json?.kvConfigured === "boolean",
      detail: { ok: json?.ok, kvConfigured: json?.kvConfigured, itemCount: Array.isArray(json?.items) ? json.items.length : null },
    };
  });

  await runCheck("GET", "/cal/nonexistent_probe_id.ics", {}, (res, text) => {
    const expectedStatus = kvBound ? 404 : 503;
    return {
      pass: res.status === expectedStatus,
      detail: { expectedStatus, kvBound, bodyPreview: text.slice(0, 120) },
    };
  });

  const ok = checks.every(c => c.pass);
  const report = {
    ok,
    checkedAt: new Date().toISOString(),
    mode: target.mode,
    url: target.url,
    runId: target.runId,
    totalChecks: checks.length,
    passedChecks: checks.filter(c => c.pass).length,
    checks,
  };
  writeEvidenceIfRequested(args.evidence, report);
  console.log(JSON.stringify(report, null, 2));
  if (!ok) process.exit(1);
}

async function cmdStop(args) {
  const { runId, runDir } = resolveRunDir(args, false);
  if (!runDir) throw new Error("Provide --run-id <id> or --run-dir <path>");
  const runtimeDir = path.join(runDir, "runtime");
  const evidenceDir = path.join(runDir, "evidence");
  const pidPath = path.join(runtimeDir, "server.pid");

  const pid = readPidFile(pidPath);
  const stopInfo = pid ? terminateExactPid(pid) : { wasAlive: false, method: "none" };
  const aliveAfterStop = pid ? isPidAlive(pid) : false;

  if (fs.existsSync(runtimeDir)) {
    fs.rmSync(runtimeDir, { recursive: true, force: true });
  }

  const evidenceFiles = fs.existsSync(evidenceDir)
    ? fs.readdirSync(evidenceDir).sort()
    : [];

  const result = {
    ok: !aliveAfterStop,
    runId,
    runDir,
    pid,
    stopMethod: stopInfo.method,
    wasAlive: stopInfo.wasAlive,
    aliveAfterStop,
    runtimeRemoved: !fs.existsSync(runtimeDir),
    evidenceDir,
    evidencePreserved: true,
    evidenceFiles,
  };
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) process.exit(1);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (cmd === "launch") return cmdLaunch(args);
  if (cmd === "doctor") return cmdDoctor(args);
  if (cmd === "http-check") return cmdHttpCheck(args);
  if (cmd === "stop") return cmdStop(args);
  console.error("Usage: node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs <launch|doctor|http-check|stop> [options]");
  process.exit(2);
}

main().catch(err => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
