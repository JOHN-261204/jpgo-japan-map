# Three-Stage Travel Toolbox

The Three-Stage Travel Toolbox (`#planToolkitBar`) keeps the planner compact by pinning 3 high-frequency actions on top and tucking 14 specialized tools into a collapsible drawer organized by trip stage (`pre`, `live`, `post`) with live multilingual keyword search.

## Sub-features

- `toolbox-collapsed-default` shows `#btnOpenHealthCheck`, `#btnOpenTaxFx`, and `#btnQuickLiveHud` while keeping `#planToolboxDrawer` hidden (`aria-expanded="false"`).
- `toolbox-expand-collapse` toggles `#planToolboxDrawer.open`, flips `aria-expanded`, swaps `#toolboxArrow` between `▾` and `▴`, and displays 3 stages totaling 14 `.toolbox-tile` buttons (`6 + 4 + 4`).
- `toolbox-search-match` filters `.toolbox-tile` items by text and `data-tool-q` multilingual keywords while hiding empty `.toolbox-stage` groups.
- `toolbox-search-empty` hides all 3 `.toolbox-stage` groups when no tool matches the query.
- `toolbox-search-clear` restores all 3 stages and all 14 visible `.toolbox-tile` buttons when `#toolboxSearchInput` is cleared.
- `toolbox-lazy-modal` lazy-loads `packing_print_budget.js?v=N` on first click of `#btnOpenPacking` and opens `#jpgoFeatureModal` with the Packing Checklist.

## How to get to it (user POV)

- Generate any itinerary inside **Trip → Auto-Plan** (`#subTabPlanner` → `#btnGeneratePlan`); `#planToolkitBar` appears directly below the planner action buttons.
- Click one of the 3 pinned buttons (`🩺 行程健檢`, `💴 退稅匯率`, `🚨 現場模式`) directly, or click `#btnToolboxToggle` (`🧰 更多旅行百寶箱（14 工具）`) to expand all 14 tools.

## Driving it with verify-jpgo

Preconditions:

- Local JPGO instance launched via `jpgo_verify.mjs launch --run-id <run-id>` and passing `doctor`.
- Clean browser origin at `http://127.0.0.1:<port>/` with `0` console errors.

- **Generate prerequisite plan.** Click `#subTabPlanner`, select `"pref:京都府"` in `#planAreaSelect` and `"3"` in `#planDaysSelect`, then click `#btnGeneratePlan`. `#planDaysContainer` renders `.plan-stop-row` cards and `#planToolkitBar` is visible.
- **Verify collapsed default.** Assert `#btnOpenHealthCheck`, `#btnOpenTaxFx`, and `#btnQuickLiveHud` are all visible. Assert `#btnToolboxToggle` has `aria-expanded="false"`, `#toolboxArrow` reads `"▾"`, `#planToolboxDrawer` lacks class `open` and is hidden, and `#planToolkitBar` rendered height is compact (`< 95 px`).
- **Expand drawer.** Click `#btnToolboxToggle`. Assert `aria-expanded="true"`, `#toolboxArrow` reads `"▴"`, `#planToolboxDrawer` has class `open`, and `[data-toolbox-stage="pre"]`, `[data-toolbox-stage="live"]`, `[data-toolbox-stage="post"]` are all visible with `6`, `4`, and `4` `.toolbox-tile` buttons (`14` total).
- **Search match.** Type `"分帳"` into `#toolboxSearchInput` (dispatching `input`). Assert `#btnOpenSplit` (`💸 旅伴分帳`) and `[data-toolbox-stage="live"]` remain visible while `pre` and `post` stages are hidden (`display: none`).
- **Search empty state.** Replace `#toolboxSearchInput` value with `"zzzz-no-match"` (dispatching `input`). Assert all 3 `.toolbox-stage` groups are hidden (`display: none`).
- **Clear search.** Clear `#toolboxSearchInput` to `""` (dispatching `input`). Assert all 3 stages and all `14` `.toolbox-tile` buttons are visible again.
- **Verify lazy-load side effect.** Before clicking `#btnOpenPacking`, confirm `performance.getEntriesByType("resource")` does not include `packing_print_budget.js`. Click `#btnOpenPacking`. Confirm `packing_print_budget.js?v=<N>` loads with HTTP `200` and `#jpgoFeatureModal` opens showing the Packing Checklist (`#jpgoFeatureModalBody`).
- **Proof.** Capture screenshot via the browser subagent, verify via `BROWSER_HOST_FACTS`, copy it to `.verify-runs/<run-id>/evidence/travel-toolbox-proof.png`, and record action→result checks plus console error count in `proof-summary.md`.

## Gotchas

- Never click `#btnToolboxToggle` before verifying the collapsed default height and `aria-expanded="false"` state, otherwise the collapsed invariant is untested.
- Do not call `window.JpgoPacking.openModal()` directly; proof must exercise `#btnOpenPacking` so lazy-loading is genuinely verified.
- All 7 lazy modules (`jp_pref_svg.js`, `photo_replay_badges.js`, `poster_qr.js`, `quiz_wrapped.js`, `packing_print_budget.js`, `i18n_ko_zhcn.js`, `community_submit.js`) must remain unloaded on cold boot of the default Trip tab (`zh`/`en`/`ja`). `jp_pref_svg.js` and `photo_replay_badges.js` load on demand only when opening `#paneStats` (or triggering badge/EXIF actions), and `packing_print_budget.js` loads only when opening Packing, Budget, Split, or Print/Offline.
- Switching languages updates `span[data-i18n="toolboxToggleLabel"]` inside `#btnToolboxToggle` without removing `#toolboxArrow`; verify `#toolboxArrow` survives if testing language switches.
