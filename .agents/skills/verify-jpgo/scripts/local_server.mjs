#!/usr/bin/env node
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(__dirname, "../../../..");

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

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ics": "text/calendar; charset=utf-8",
};

function writeAtomic(filePath, content) {
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, "utf8");
  fs.renameSync(tmp, filePath);
}

function createAssetsBinding(webDir) {
  const resolvedRoot = path.resolve(webDir);
  return {
    async fetch(request) {
      const method = (request.method || "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      const url = new URL(request.url);
      let decodedPath;
      try {
        decodedPath = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Bad Request", { status: 400 });
      }
      if (decodedPath === "/" || decodedPath.endsWith("/")) {
        decodedPath = `${decodedPath}index.html`;
      }
      const rel = decodedPath.replace(/^\/+/, "");
      const candidate = path.resolve(resolvedRoot, rel);
      const relFromRoot = path.relative(resolvedRoot, candidate);
      if (relFromRoot.startsWith("..") || path.isAbsolute(relFromRoot)) {
        return new Response("Forbidden", { status: 403 });
      }
      if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
        return new Response("Not Found", { status: 404 });
      }
      const ext = path.extname(candidate).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      const headers = new Headers({
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      });
      if (method === "HEAD") {
        headers.set("Content-Length", String(fs.statSync(candidate).size));
        return new Response(null, { status: 200, headers });
      }
      const data = fs.readFileSync(candidate);
      return new Response(data, { status: 200, headers });
    },
  };
}

function readNodeBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const port = args.port !== undefined ? Number(args.port) : 0;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid --port: ${args.port}`);
  }
  if (!args["run-dir"]) {
    throw new Error("Missing required --run-dir <path>");
  }
  const runDir = path.resolve(args["run-dir"]);
  const repoRoot = args["repo-root"] ? path.resolve(args["repo-root"]) : DEFAULT_REPO_ROOT;
  const webDir = path.join(repoRoot, "web");
  const workerPath = path.join(repoRoot, "src/worker.js");

  if (!fs.existsSync(workerPath)) {
    throw new Error(`Worker entrypoint not found: ${workerPath}`);
  }
  if (!fs.existsSync(webDir)) {
    throw new Error(`Assets directory not found: ${webDir}`);
  }

  const runtimeDir = path.join(runDir, "runtime");
  const evidenceDir = path.join(runDir, "evidence");
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.mkdirSync(evidenceDir, { recursive: true });

  const workerMod = await import(pathToFileURL(workerPath).href);
  const worker = workerMod.default;
  if (!worker || typeof worker.fetch !== "function") {
    throw new Error(`Invalid worker export in ${workerPath}`);
  }

  const assetsBinding = createAssetsBinding(webDir);
  const env = { ASSETS: assetsBinding };
  const ctx = {
    waitUntil(promise) {
      Promise.resolve(promise).catch(() => {});
    },
    passThroughOnException() {},
  };

  const server = http.createServer(async (req, res) => {
    try {
      const addr = server.address();
      const host = req.headers.host || `127.0.0.1:${addr && typeof addr === "object" ? addr.port : port}`;
      const fullUrl = new URL(req.url || "/", `http://${host}`);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) headers.append(k, item);
        } else {
          headers.set(k, v);
        }
      }
      if (!headers.has("cf-connecting-ip")) {
        headers.set("cf-connecting-ip", "127.0.0.1");
      }

      const method = (req.method || "GET").toUpperCase();
      const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
      const bodyBuf = hasBody ? await readNodeBody(req) : undefined;
      const webReq = new Request(fullUrl.href, {
        method,
        headers,
        body: hasBody && bodyBuf && bodyBuf.length > 0 ? bodyBuf : undefined,
      });

      const resp = await worker.fetch(webReq, env, ctx);
      res.statusCode = resp.status;
      const setCookies = typeof resp.headers.getSetCookie === "function" ? resp.headers.getSetCookie() : [];
      resp.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") return;
        res.setHeader(key, value);
      });
      if (setCookies.length > 0) {
        res.setHeader("set-cookie", setCookies);
      }
      if (method === "HEAD") {
        res.end();
        return;
      }
      const outBuf = Buffer.from(await resp.arrayBuffer());
      res.end(outBuf);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) }));
    }
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve());
  });

  const addr = server.address();
  const boundPort = typeof addr === "object" && addr ? addr.port : port;
  const info = {
    pid: process.pid,
    port: boundPort,
    url: `http://127.0.0.1:${boundPort}`,
    repoRoot,
    startedAt: new Date().toISOString(),
  };

  writeAtomic(path.join(runtimeDir, "server.pid"), `${process.pid}\n`);
  writeAtomic(path.join(runtimeDir, "server.json"), `${JSON.stringify(info, null, 2)}\n`);
  console.log(`JPGO_LOCAL_SERVER_READY ${JSON.stringify({ url: info.url, pid: info.pid, port: info.port })}`);
}

main().catch(err => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
