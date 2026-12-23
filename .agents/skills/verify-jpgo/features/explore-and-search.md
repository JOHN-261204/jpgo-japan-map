# Explore, Filters & Place Detail

Explore lets a user browse all 3,714 Japan places, search by keyword, filter by region, prefecture, Open Now, or accessibility/dietary tags (real OSM tags), reset filters, and open a place's detail sheet.

## Sub-features

- `explore-open` switches to `#paneExplore.active` from desktop or mobile tab bars and shows `#filteredCount` and `#placeList`.
- `explore-search` filters places via `#searchInput` and clears via `#searchClear`.
- `explore-region-pref` narrows results via `#regionSelect` and `#prefSelect`.
- `explore-open-now` filters places using Japan time OSM opening hours via `#tgOpenNow`.
- `explore-access-diet` opens the accessibility/dietary filter modal from `#btnAccessDietFilter` backed by real OSM `wc`/`vg`/`hl`/`ch` tags.
- `explore-reset` restores the unfiltered count via `#btnReset`.
- `explore-detail-sheet` opens `#detailSheet.open` when clicking a place card and closes it via `#btnCloseDetail`.

## How to get to it (user POV)

- Click `🗺️ 探索` (`#desktopTabBar .seg-btn[data-tab="explore"]` on desktop or `#mobileTabBar .mob-tab[data-tab="explore"]` on mobile).
- Type directly into the floating top search bar `#searchInput` from any view.

## Driving it with verify-jpgo

Preconditions:

- Local JPGO instance launched via `jpgo_verify.mjs launch --run-id <run-id>` and passing `doctor`.
- Clean browser origin at `http://127.0.0.1:<port>/`.

- **Open Explore tab.** Click `#desktopTabBar .seg-btn[data-tab="explore"]`. `#paneExplore` becomes active and `#filteredCount` reads `3714` (or current total place count matching `window.JAPAN_PLACES.length`).
- **Filter by prefecture.** Select `"京都府"` in `#prefSelect`. `#filteredCount` drops significantly below total and `#placeList` cards belong to Kyoto.
- **Keyword search & clear.** Type `"拉麵"` into `#searchInput`. `#filteredCount` narrows further; click `#searchClear` and confirm `#searchInput` is empty and the Kyoto count restores.
- **Open accessibility/diet modal.** Click `#btnAccessDietFilter`. `#jpgoFeatureModal` opens showing wheelchair (`wc`), vegetarian (`vg`), halal (`hl`), and baby-changing (`ch`) filter options. Close `#jpgoFeatureModal`.
- **Reset filters.** Click `#btnReset`. `#prefSelect` resets to `""` and `#filteredCount` returns to total count.
- **Open and close detail sheet.** Click the first place card inside `#placeList`. `#detailSheet` gains class `open` displaying title, actions, and comparison/link controls. Click `#btnCloseDetail` and confirm `#detailSheet` no longer has class `open`.
- **Proof.** Record total, filtered, searched, and reset `#filteredCount` values, confirm `0` console errors, and save a host-verified screenshot to `.verify-runs/<run-id>/evidence/`.

## Gotchas

- `#searchInput` sits in the floating header (`#topFloatBar`), so typing there applies across map markers and Explore list results simultaneously.
- `#tgOpenNow` evaluates against current Japan Standard Time (`Asia/Tokyo`), so exact matching counts vary by time of day and weekday.
- OSM tags are sparse on older entries (`wc=282`, `vg=15`, `hl=1`, `ch=1`); small nonzero counts for halal/baby-changing are real data, not a filter bug.
