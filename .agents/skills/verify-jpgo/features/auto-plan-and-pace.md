# Auto-Plan & Pace Modes

Auto-Plan lets a user pick a travel pace (from lazy 0-stop warning to 30-stop shadow-clone mode), choose a prefecture or pass, generate a multi-day routed Japan itinerary, resume it after reload, and clear it back to empty state.

## Sub-features

- `plan-landing-blue` lands on `#paneTrip.active` / `#subTabStarred.active` with default blue UI (`data-speed-mode="off"`).
- `plan-hero-chooser` toggles the 5-button `#paceModeChooser` from `#btnHeroStartPlanner` (including `.mode-lazy`, `.mode-easy`, `.mode-worth`, `.mode-march`, `.mode-gigachad`).
- `plan-theme-switch` applies olive M65 styling when selecting pace `10`/`15` and red-orange styling when selecting pace `20` (after clicking, never before).
- `plan-generate-3d` generates a 3-day Kyoto route from `#subTabPlanner` with populated `.plan-stop-row` cards inside `#planDaysContainer`.
- `plan-draft-resume` persists the generated itinerary in `localStorage` and shows `#btnResumePlanDraft` after reload.
- `plan-clear` clears the active itinerary via `#btnClearPlan`.
- `plan-subway-corridor` renders `.plan-subway-pill` line/station/transfer summaries and `.plan-stop-station-tag` walk-minute tags in pass/metro mode (e.g., Tokyo Subway) and hides them completely in self-drive mode.

## How to get to it (user POV)

- Click the hero CTA button `✨ 點我一鍵自動規劃日本行程 →` (`#btnHeroStartPlanner`) on the default **Trip → Starred** landing view to open the 5-mode pace chooser.
- Click the **Auto-Plan** sub-tab (`#subTabPlanner`) inside the Trip tab (`#paneTrip`) to open the planner form directly.
- After reloading a page with a saved draft, click `#btnResumePlanDraft` inside the Starred view.

## Driving it with verify-jpgo

Preconditions:

- Local JPGO instance launched via `jpgo_verify.mjs launch --run-id <run-id>` and passing `doctor`.
- Clean browser origin (`localStorage` empty so `#btnResumePlanDraft` is initially absent).

- **Landing blue state.** Open `http://127.0.0.1:<port>/`. Confirm `document.documentElement.getAttribute("data-speed-mode")` is `"off"`, `#paneTrip` has class `active`, `#subTabStarred` has class `active`, and `#btnHeroStartPlanner` is visible with `0` console errors.
- **Open pace chooser.** Click `#btnHeroStartPlanner`. `#paceModeChooser` appears containing `.mode-lazy`, `.mode-easy`, `.mode-worth`, `.mode-march`, and `.mode-gigachad`.
- **Verify pace theme before/after.** Click `.mode-march` (`10` stops/day). The planner sub-tab (`#subTabPlanner`) opens with `#planPaceSelect` set to `"10"` and the march olive theme activates only after clicking.
- **Direct planner generation.** Ensure `#subTabPlanner` is active. Select value `"pref:京都府"` in `#planAreaSelect`, select `"3"` in `#planDaysSelect`, and click `#btnGeneratePlan`. `#planDaysContainer` renders day cards containing `.plan-stop-row` stops and `#planToolkitBar` becomes visible.
- **Subway corridor check.** In Pass mode, select `"tokyo_subway"` in `#planPassSelect`, select `"3"` in `#planDaysSelect`, and click `#btnGeneratePlan`. Confirm `.plan-subway-pill` and `.plan-stop-station-tag` appear with line dots and station order. Switch to `#planTravelDrive`, click `#btnGeneratePlan`, and confirm `.plan-subway-pill` count is `0`.
- **Confirm draft persistence.** Reload the page (`http://127.0.0.1:<port>/`). On `#paneTrip` → `#subTabStarred`, `#btnResumePlanDraft` appears; clicking it restores the 3-day Kyoto plan inside `#planDaysContainer`.
- **Clear plan.** Click `#btnClearPlan` and confirm the active plan clears from `#planDaysContainer`.
- **Proof.** Capture console error count, `data-speed-mode`, generated `.plan-stop-row` count, reload draft resume result, and a host-verified screenshot saved to `.verify-runs/<run-id>/evidence/`.

## Gotchas

- The default landing UI MUST remain blue (`data-speed-mode="off"`). If an olive or red theme appears before clicking a pace option, treat it as a real regression.
- Clicking `.mode-lazy` triggers the humorous stay-home alert/modal (`請回家躺好`) rather than generating stops.
- Clicking pace `10`, `15`, `20`, `30`, `1`, `2`, `4`, `6`, or `8` arms background YouTube BGM UI docks; in headless/browser verification autoplay may be blocked, which is expected and non-fatal.
- `generateTripPlan()` triggers background OSRM street-line requests and optional `/api/trip-summary`; transient aborted background fetches during fast navigation are non-blocking, while uncaught JS errors are failures.
