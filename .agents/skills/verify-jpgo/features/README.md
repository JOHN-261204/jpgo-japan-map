# JPGO verification map

This directory is the maintained source for verifying the user-facing behavior of **JPGO｜日本玩爆地圖**. Read this index before driving the app, then follow the matching feature file as the recipe.

## Baseline preconditions

- Launch an isolated local instance with `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs launch --run-id <run-id>`.
- Capture the returned `http://127.0.0.1:<port>` URL and keep `<run-id>` consistent across `doctor`, `http-check`, evidence paths, and `stop`.
- Confirm `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs doctor --run-id <run-id>` returns `ok: true` with matching `version` across `src/worker.js`, `web/index.html`, and `web/sw.js`.
- Verify from a clean origin (`127.0.0.1:<port>` starts with empty `localStorage` and no Service Worker cache).
- Never drive an instance or kill a PID that was not started by this verification run.

## Driving conventions

- Start every recipe from the baseline default landing state (`#paneTrip.active`, `#subTabStarred.active`, `html[data-speed-mode="off"]`) unless its preconditions state otherwise.
- Prefer stable DOM IDs, ARIA attributes (`aria-expanded`, `aria-label`, `role`), and `data-*` attributes over coordinates or CSS hierarchy depth.
- Treat every CLI command as literal in Windows PowerShell 5.1 (use `;`, never `&&` or `||`).
- Drive web UI flows through Antigravity's `browser` subagent (`Model: "flash"`).
- Drive Worker HTTP/SSR/API flows through `node .agents/skills/verify-jpgo/scripts/jpgo_verify.mjs http-check`.
- Restore or clear mutated browser state when needed; **never delete `.verify-runs/<run-id>/evidence/` during cleanup**.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes action-by-action assertions, console/JS error count, and a screenshot verified via **`BROWSER_HOST_FACTS`** (copied into `.verify-runs/<run-id>/evidence/`).
- HTTP/API proof includes method, path, HTTP status, and key response assertions saved as JSON in `.verify-runs/<run-id>/evidence/`.
- Mutation/lazy-load proof verifies the side effect (`localStorage` draft survival across reload, or network fetch of lazy script `?v=N` returning HTTP `200`).
- Record the feature ID and entry point used with every proof artifact.
- Report any unreachable path or local stand-in difference explicitly; never report a skipped entry point as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior, followed by exactly four H2 sections in this order:

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with verify-jpgo` starts with `Preconditions:` and uses labeled bullets pairing each user action with exact selector/command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation internals out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Auto-Plan & Pace Modes](./auto-plan-and-pace.md) covers default blue landing, hero pace chooser, direct planner form, generated day cards, reload draft resume, and clear.
- [Three-Stage Travel Toolbox](./travel-toolbox.md) covers `#planToolkitBar` collapsed quick-access row, expandable 3-stage drawer (14 tools), multilingual keyword search, and lazy-loaded modal verification.
- [Explore, Filters & Place Detail](./explore-and-search.md) covers the Explore tab, global search, region/prefecture/Open-Now/accessibility-diet filters, reset, and place detail sheet.
- [Live HUD, Safety & `.ics` Export](./live-hud-and-safety.md) covers all 3 Live HUD entry points, 5 HUD tabs (including 14 survival phrases), and `.ics` calendar export guide controls.
- [SSR SEO Pages & Worker API](./ssr-seo-and-worker-api.md) covers `/api/health`, dynamic SSR guides (`/guide`, `/kyoto`, anime, pass), `/sitemap.xml`, `/robots.txt`, `/api/client-error`, `/api/plaza`, and `/cal/:id.ics` fallback.
