---
name: verify-jpgo
description: "Project-local verification runbook for JPGO｜日本玩爆地圖 (Web PWA in web/index.html + Cloudflare Worker in src/worker.js). Use when verifying UI changes, auto-planner flows, the v53 travel toolbox, Live HUD, Worker SSR SEO pages, API routes, or pre-deploy smoke checks."
---

# Verify JPGO (`verify-jpgo`)

Scripted, reproducible verification for **JPGO｜日本玩爆地圖** (`D:\Projects\japan-map`).

## Overview & Surfaces

- **Primary surfaces:**
  - **Web PWA (`web/index.html`)**: 3,714 curated Japan spots, 18 modular features (`11` sync + `7` lazy-loaded in `LAZY_FEATURE_FILES`), 5 languages (`zh`, `zh-CN`, `en`, `ja`, `ko`), default blue landing UI (`data-speed-mode="off"`).
  - **Cloudflare Worker (`src/worker.js`)**: 283 dynamic SSR SEO pages (`/guide`, `/:pref`, `/:pref/:cat`, `/guide/anime/:slug`, `/guide/pass/:id`), `/sitemap.xml`, `/robots.txt`, and 14 API endpoints (`/api/health`, `/api/client-error`, `/api/plaza`, `/cal/:id.ics`, etc.).
- **Secondary automated regression suite:** `scripts/verify_all.mjs` (syntax, `?v=N` parity, 5-language I18N parity, 270 full-app VM combinations, Worker route checks; runs ~6.5–8.5 minutes).

## Launch

Start an isolated local server running the **real** `src/worker.js` entrypoint backed by `web/` assets on `127.0.0.1` with an OS-assigned ephemeral port:

```powershell
# Standard terminal or single-shell session (launch + doctor + http-check + stop in one command)
node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs launch --run-id <run-id>

# Antigravity Windows cross-turn browser verification (MUST run as a daemon: IsDaemon=true)
# Windows Job Objects terminate detached child processes when a non-daemon run_command exits.
node .agents/skills/verify-jpgo/scripts/local_server.mjs --port 0 --run-dir "D:\Projects\japan-map\.verify-runs\<run-id>" --repo-root "D:\Projects\japan-map"
```

Wait until `runtime/server.json` appears (or stdout logs `JPGO_LOCAL_SERVER_READY`), then run `doctor` to verify all readiness probes before driving the browser.

- **Readiness criteria** (checked automatically by `launch`):
  1. `GET <url>/api/health` → HTTP `200`, JSON `ok: true`.
  2. `GET <url>/` → HTTP `200`, HTML containing `id="appSheet"` and `APP_VERSION_NUM`.
  3. `GET <url>/places_data.js` → HTTP `200`, non-empty body containing `window.JAPAN_PLACES`.
- **Parallel isolation:** Each `--run-id` gets its own `.verify-runs/<run-id>/` directory (`runtime/` + `evidence/`) and its own `127.0.0.1:<port>` origin, isolating browser `localStorage`, drafts, and Service Worker caches. `launch` refuses to double-drive a `--run-id` whose `runtime/server.pid` is still alive.
- **No external dev server required:** `wrangler` is not installed locally; `local_server.mjs` uses pure Node 26 ES modules with zero dependencies.
- **Local stand-in vs Cloudflare production differences:**
  - `env.AI` is unbound locally (AI routes fall back to deterministic/local logic instead of Workers AI).
  - `env.JPGO_KV`, `env.GITHUB_REPORT_TOKEN`, and `env.TURNSTILE_SECRET_KEY` are unbound locally (matching current production default; `/api/plaza` reports `kvConfigured: false`, `/cal/:id.ics` returns `503`).
  - Static assets are served with `Cache-Control: no-store` instead of Cloudflare edge caching.
  - `cf-connecting-ip` defaults to `127.0.0.1`.
  - No Cloudflare Workers Builds pipeline, observability log tailing, or real TLS/custom domain headers.

## Doctor

Read-only check confirming the instance is alive, owns the expected PID, matches the repo version across `src/worker.js`, `web/index.html`, and `web/sw.js`, and serves core assets:

```powershell
# Local instance
node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs doctor --run-id <run-id> --evidence .verify-runs/<run-id>/evidence/doctor.json

# Production smoke check (read-only)
node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs doctor --url https://jpgo-japan-map.jl-dev3702.workers.dev --evidence .verify-runs/<run-id>/evidence/doctor-prod.json
```

Run `doctor` first whenever any browser or HTTP check behaves unexpectedly.

## Drive

1. **Web UI (primary):** Delegate to Antigravity's `browser` subagent (`Model: "flash"`, fresh instance per verification task) targeting the exact `http://127.0.0.1:<port>/` URL returned by `launch` (or production URL when explicitly requested). Use the stable selectors and step recipes in `features/`.
2. **Worker HTTP / SSR / API routes:**
   ```powershell
   node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs http-check --run-id <run-id> --evidence .verify-runs/<run-id>/evidence/http-check.json
   ```
3. **Full-app headless regression suite (pre-deploy):**
   ```powershell
   node scripts/verify_all.mjs
   ```
   Allow ~6.5–8.5 minutes (`NotificationTimeoutSeconds: 600` in background runs).

## Evidence

- Store all proof artifacts under **`.verify-runs/<run-id>/evidence/`** (gitignored via `.gitignore`, preserved across `stop`).
- **Proof standards:**
  - Exercise the **real user path** (clicks, selects, typing, real HTTP requests) — never call `window.JPGO_APP` setters or internal helpers to skip UI steps.
  - Capture the **action and the resulting state**, not just a final screenshot.
  - Verify **side effects** alongside visible DOM: lazy-loaded network script HTTP `200` (`packing_print_budget.js?v=N`), `localStorage` draft persistence across reload, API status codes and JSON payloads.
  - For browser subagent runs, verify `visited_origins` and `latest_screenshot` against the host-emitted **`BROWSER_HOST_FACTS`** message before citing them. Inspect screenshots with `read_file` and copy verified screenshots into `.verify-runs/<run-id>/evidence/`.
  - Record feature ID, entry point used, console error count, and any unverified local-vs-prod gaps in `.verify-runs/<run-id>/evidence/proof-summary.md`.

## Cleanup

Tear down only the process started for `<run-id>`:

```powershell
node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs stop --run-id <run-id>
```

- Sends `SIGTERM` to the exact numeric PID in `.verify-runs/<run-id>/runtime/server.pid` (falls back to `taskkill /PID <pid> /T /F` on Windows only if still alive after 2 seconds).
- **Never kill `node.exe` by process name.**
- Deletes only `.verify-runs/<run-id>/runtime/`. **Never deletes `.verify-runs/<run-id>/evidence/`.**
- Verify after cleanup that `stop` reports `aliveAfterStop: false` and lists surviving evidence files.

## Helpers

| Script | Invocation | Purpose |
| :--- | :--- | :--- |
| `scripts/jpgo_verify.mjs` | `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs launch --run-id <id> [--port <n>] [--run-dir <path>]` | Start isolated local Worker+assets server and wait for 3 readiness probes |
| `scripts/jpgo_verify.mjs` | `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs doctor (--run-id <id> \| --url <url>) [--evidence <file>]` | Read-only PID, repo version parity, `/api/health`, `/`, `/places_data.js`, `/sw.js` check |
| `scripts/jpgo_verify.mjs` | `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs http-check (--run-id <id> \| --url <url>) [--evidence <file>]` | Exercise real SSR SEO, sitemap, robots, health, client-error, plaza, and calendar routes |
| `scripts/jpgo_verify.mjs` | `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs stop --run-id <id> [--run-dir <path>]` | Stop exact server PID, delete `runtime/`, preserve `evidence/` |
| `scripts/local_server.mjs` | Spawned by `jpgo_verify.mjs launch` (or `node .agents/skills/verify-jpgo/scripts/local_server.mjs --run-dir <dir> [--port <n>] [--repo-root <path>]`) | Zero-dependency Node 26 HTTP wrapper around `src/worker.js` and `env.ASSETS` (`web/`) |

## Feature Map

Read [features/README.md](./features/README.md) before driving features. Seeded journeys:

- [Auto-Plan & Pace Modes](./features/auto-plan-and-pace.md)
- [Three-Stage Travel Toolbox](./features/travel-toolbox.md)
- [Explore, Filters & Place Detail](./features/explore-and-search.md)
- [Live HUD, Safety & `.ics` Export](./features/live-hud-and-safety.md)
- [SSR SEO Pages & Worker API](./features/ssr-seo-and-worker-api.md)

## Maintenance

Use `/maintain-verification-skill` to keep the feature map honest whenever routes, selectors, I18N keys, or feature modules change.
