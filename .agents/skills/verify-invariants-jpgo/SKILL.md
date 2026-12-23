---
name: verify-invariants-jpgo
description: Formal invariant and exhaustive property verification for JPGO (flights, scheduling, subway corridors, ICS export, route optimizer, and Worker SSRF/rate-limit guards).
---

# verify-invariants-jpgo

Zero-dependency formal invariant & exhaustive property checker for JPGO (`D:\Projects\japan-map`). It executes **real production code** inside a Node.js VM (plus direct ESM import of `src/worker.js`) with real `web/places_data.js` (3,714 places).

- **Tooling rationale**: No external solver/model-checker binaries (`z3`, `tlc`, `java`, `lean`, `dafny`, `cbmc`, `alloy`, `spin`, Python `z3`/`hypothesis`) are installed in this environment. Rather than duplicating specs in toy pseudocode that drifts, `formal_check.mjs` directly falsifies the real JS modules with exhaustive domains (all 1,440 minutes, multi-day flight grids) and deterministic seeded property trials.
- **Sync commit**: `2bd0e5b`
- **Maintenance**: After modifying any covered module, rerun this skill or invoke `/maintain-formal-verification-skill` to keep invariants and coverage aligned.

## Rerun Command

```powershell
node .agents/skills/verify-invariants-jpgo/scripts/formal_check.mjs
# JSON + saved evidence:
node .agents/skills/verify-invariants-jpgo/scripts/formal_check.mjs --json --evidence .verify-runs/fv-latest/evidence/fv.json
# Single property subset:
node .agents/skills/verify-invariants-jpgo/scripts/formal_check.mjs --only P1,P2
```

Exit code `0` means all selected invariants passed; `1` means at least one property failed with concrete counterexamples printed.

## Invariants (`P1`–`P7`)

| ID | Plain-sentence property | Harm prevented | Cases |
| --- | --- | --- | --- |
| `P1` | For every minute `00:00..23:59`, `adjustScheduleForFlights` emits `0 <= arriveStartMin < arriveEndMin <= 1439` and `0 <= departAirportByMin < departFlightMin <= 1439`. | Negative/zero-length airport events and invalid `DTEND <= DTSTART` calendar exports on late-night or midnight flights. | 2,880 |
| `P2` | Across `n ∈ {1,2,3,5,7}`, sizes `[1,2,4,6,8,10,12,15,20,30]`, and edge flight times, `computeDayStopCap` scales monotonically with `basePace` (`pace=20/30` strictly `> pace=6` on `10:00`/`18:00`); `applyFlightCapsToBuckets` produces unique valid IDs, keeps empty flight times exact, strictly conserves stops for `n >= 3` when `preserveAll: true` (starred mode), caps middle days at `<= basePace` when `preserveAll: false` (area mode), respects the 1-day intersection window, and never overflows a capped departure day for `n === 2`. | Silent spot loss, middle-day stop floods (`[2, 27, 1]`), pace-blind `[2, 1]` collapse across `pace=2..30`, or pushing Day 1 overflow onto a capped departure morning. | 4,918 |
| `P3` | Across 150 random subsets spanning all 10 metro prefectures (`東京都`/`大阪府`/`京都府`/`愛知縣`/`福岡縣`/`北海道`/`神奈川縣`/`兵庫縣`/`宮城縣`/`沖繩縣`), `clusterByCorridors` returns either a valid bijection with non-empty buckets or `null` strictly when `n <= kDays` or `<50%` of spots snap; `transitCostKm` is finite, non-negative, and symmetric; `isSubwayContext` is always `false` in `drive` mode. | Dropped/duplicated stops, empty days, asymmetric 2-opt costs, or subway routing leaking into self-drive trips. | 160 |
| `P4` | Across pace/flight/anchor combinations on feasible calendar windows, `scheduleDayEvents` outputs strictly monotonic `0 <= startMin < endMin <= 1439` events, non-overlapping stops, and finishes stops at or before `endEvent.startMin` whenever `departAirportByMin >= 660`. | Stops piling up/overlapping at `23:15–23:30` or running past mandatory airport check-in deadlines. | 639 |
| `P5` | Across transit on/off, capped edge flights, and special characters (`; , \ \n`), `buildPlanIcsContent` emits RFC 5545 strict `\r\n`, balanced `VCALENDAR`/`VEVENT`/`VALARM`, unique UIDs, matching event counts, and `DTSTART < DTEND` in `Asia/Tokyo`. | Corrupted `.ics` files rejected by Apple Calendar or Google Calendar. | 40 |
| `P6` | Across 150 randomized arrays (`n = 1..30`, anchors on/off, `subwayAware` on/off), `optimizeDayOrder` returns an exact permutation with total route cost `<= inputCost + 1e-6`. | Lost/duplicated stops or 2-opt optimization making a route worse than its input. | 150 |
| `P7` | `POST /api/resolve-stay-url` rejects 27 SSRF/URL-confusion payloads (including `user:pass@`, non-443 ports, IP literals, metadata hosts, and non-HTTPS schemes) with `ok: false` and `0` outbound fetches; `POST /api/client-error` handles 2,500 distinct IPs without throwing (bounded map eviction) and enforces HTTP `429` on repeat bursts. | SSRF/URL-confusion bypasses and unbounded memory growth / flooding on the Worker. | 2,538 |

## Coverage Map

| File | Functions covered | Properties |
| --- | --- | --- |
| `web/features/flight_hp_multiday.js` | `computeDayStopCap`, `applyFlightCapsToBuckets`, `adjustScheduleForFlights` | `P1`, `P2`, `P5` |
| `web/features/subway_corridor.js` | `isSubwayContext`, `snapPlace`, `clusterByCorridors`, `transitCostKm` | `P3`, `P6` |
| `web/index.html` (inline script) | `formatIcsDateTime`, `scheduleDayEvents`, `buildPlanIcsContent`, `optimizeDayOrder` | `P4`, `P5`, `P6` |
| `src/worker.js` | `isAllowedGoogleMapsHost`, `handleResolveStayUrl`, `checkRateLimit`, `handleClientError` | `P7` |

## Bounds & Non-Coverage

- **Not proved**: Visual layout/CSS/rendering, live third-party APIs (OSRM, Open-Meteo, Gemini, Cloudflare KV/AI bindings), real-browser Service Worker lifecycle, and HTTP redirect hops inside `handleResolveStayUrl` beyond rejecting non-allowlisted initial URLs (outbound fetches are stubbed to fail hard in `P7`).
- **Preconditions**:
  - `P4` checks overlap and departure-deadline invariants on mathematically feasible calendar windows (`arrEnd + nStops <= 1439` and, when `depBy >= 660`, `arrEnd + nStops <= depBy`).
  - `P5` pipes raw days through `applyFlightCapsToBuckets` before building `.ics`, matching real `generateTripPlan()` execution.
- **Note on `P7` memory bound**: `RATE_LIMIT_MAP` is module-private inside `src/worker.js`, so `P7` verifies 2,500 unique IPs succeed without error/timeout rather than reading `RATE_LIMIT_MAP.size` directly.

## Historical Evidence Summary (`v54` → `v55`)

- **`v54` baseline** (`.verify-runs/fv-baseline-v54/evidence/fv-v54.json`): caught real counterexamples on `P1` (`41` failures: `dep=00:00` → `0 == 0`, `arr=23:20..23:59` → `endMin <= startMin`), `P2` (`513` failures: 1-day intersection window mismatch & 2-day departure overflow), `P4` (`422` failures: stops running past departure check-in), `P5` (`10` failures: `DTEND <= DTSTART` inherited from `P1`), and `P7` (`2` failures: `https://google.com:8443/` & `https://user:pass@maps.google.com/` accepted).
- **`v55` pass** (`.verify-runs/fv-v55/evidence/fv-pass.json`): `7/7 PASS` (`8,367` total cases in ~`1.0 s`).
- **`v56` pass** (`.verify-runs/fv-v56/evidence/fv-pass.json`): `7/7 PASS` (`11,325` total cases in `1,094 ms`; `P2` strengthened for pace-aware caps + area-mode middle-day bound + mutation proof catching `1,248` failures).
