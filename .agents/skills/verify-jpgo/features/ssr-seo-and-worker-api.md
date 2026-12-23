# SSR SEO Pages & Worker API

The Cloudflare Worker (`src/worker.js`) serves 283 dynamic SSR SEO landing pages (47 prefectures, 191 category combos, 16 anime pilgrimages, 29 transit passes), `sitemap.xml`, `robots.txt`, and API endpoints including `/api/health`, `/api/client-error`, `/api/plaza`, and `/cal/:id.ics`.

## Sub-features

- `worker-health` returns `200` JSON with `ok: true`, matching `version`, and `seoPageCount: 283`.
- `seo-guide-index` serves HTML index at `/guide`.
- `seo-pref-page` serves prefecture SSR HTML (e.g., `/kyoto`) with `og:image` and `application/ld+json`.
- `seo-anime-pass-pages` serve `/guide/anime/bocchi-the-rock` (`/?anime=` deep link) and `/guide/pass/tokyo_subway` (`/?pass=` deep link).
- `seo-sitemap-robots` serve valid `/sitemap.xml` (containing anime & pass URLs) and `/robots.txt` (`Sitemap:`).
- `api-client-error` handles CORS preflight `OPTIONS` (`204`) and `POST` error beacons (`200`, `ok: true`).
- `api-plaza-cal-fallback` returns graceful unbound-KV responses (`GET /api/plaza` → `200`, `GET /cal/:id.ics` → `503` when KV is unbound, `404` when KV is bound and ID is absent).

## How to get to it (user POV)

- Open `/guide`, `/kyoto`, `/guide/anime/bocchi-the-rock`, `/guide/pass/tokyo_subway`, `/sitemap.xml`, or `/robots.txt` directly in a browser or HTTP client.
- Open `/api/health` to inspect active Worker version, SEO page count, and bound services (`workersAiBound`, `kvBound`, `githubReportConfigured`, `turnstileConfigured`).
- Triggered automatically by the frontend: `POST /api/client-error` (error beacon) and `GET /api/plaza` (Public Itinerary Plaza modal).

## Driving it with verify-jpgo

Preconditions:

- Local JPGO instance launched via `jpgo_verify.mjs launch --run-id <run-id>` (or pass `--url https://jpgo-japan-map.jl-dev3702.workers.dev` for read/probe checks against production).

- **Run full Worker HTTP sweep.** Execute `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs http-check --run-id <run-id> --evidence .verify-runs/<run-id>/evidence/http-check.json`. Confirm exit code `0`, `ok: true`, and `passedChecks === totalChecks` (`11/11`).
- **Verify key assertions inside `http-check.json`.** Confirm `/api/health` reports `seoPageCount: 283` and repo-matching `version`, `/kyoto` contains both `og:image` and `application/ld+json`, anime/pass pages contain `/?anime=` and `/?pass=`, `OPTIONS /api/client-error` is `204`, `POST /api/client-error` is `200`, `GET /api/plaza` is `200`, and `GET /cal/nonexistent_probe_id.ics` matches KV-bound status (`503` unbound / `404` bound).
- **Proof.** Retain `.verify-runs/<run-id>/evidence/http-check.json`; `stop` preserves it.

## Gotchas

- `local_server.mjs` does **not** bind `env.AI`, so AI-backed POST endpoints (`/api/trip-summary`, `/api/parse-wish`, `/api/extract-spots`, etc.) cannot exercise Workers AI locally; verify AI behavior only on Cloudflare production or note it as unverified locally.
- `/api/health` uses field name `seoPageCount` (not `seoPages`).
- `POST /api/client-error` rate-limits per IP (`10` req / window); running `http-check` back-to-back more than 10 times within the window returns `429`.
- Never send fake destructive mutations to production `POST` endpoints when testing against `--url`.
