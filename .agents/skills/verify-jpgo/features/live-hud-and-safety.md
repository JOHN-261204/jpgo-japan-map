# Live HUD, Safety & `.ics` Export

Live HUD provides an on-the-ground Japan rescue console with 5 tabs (Next Stop Radar, Queue Replacement, Rainy Backup, 14 five-language Japanese Survival Phrases, and Emergency 110/119), paired with `.ics` calendar export and import instructions in the planner.

## Sub-features

- `hud-entry-points` opens the Live HUD modal from `#btnTopLiveHud`, `#btnOpenLiveHud`, and `#btnQuickLiveHud`.
- `hud-tabs` switches between `radar`, `queue`, `rain`, `phrase`, and `emergency` inside `#jpgoFeatureModalBody`.
- `hud-phrase-cards` displays all 14 Japanese survival phrase cards in the `phrase` tab.
- `hud-emergency-tab` displays police `110` / ambulance `119` and emergency guidance in the `emergency` tab.
- `ics-help-toggle` toggles the inline `#planIcsGuide` instructions via `#btnIcsHelpToggle`.
- `ics-export-controls` exposes `#planStartDateInput` and `#btnExportPlanIcs` for generating `.ics` downloads with `VALARM` reminders.

## How to get to it (user POV)

- Click the floating top 🚨 button (`#btnTopLiveHud`) from anywhere in the app.
- After generating an itinerary, click `#btnOpenLiveHud` in the planner bar OR `#btnQuickLiveHud` in the pinned toolbox quick row.
- In the planner calendar bar (`#planCalendarBar`), set `#planStartDateInput`, click `#btnIcsHelpToggle` for instructions, or click `#btnExportPlanIcs` to download `.ics`.

## Driving it with verify-jpgo

Preconditions:

- Local JPGO instance launched via `jpgo_verify.mjs launch --run-id <run-id>` and passing `doctor`.
- For `#btnOpenLiveHud`, `#btnQuickLiveHud`, and `#planCalendarBar`, first generate a 3-day Kyoto plan via `#subTabPlanner`.

- **Top entry point.** Click `#btnTopLiveHud`. `#jpgoFeatureModal` opens with `#jpgoFeatureModalBody` showing `.hud-tab-grid` and `.hud-gps-pill`.
- **Switch to Phrase tab.** Click the `phrase` tab button (`🗣️ 日文救命卡`) inside `.hud-tab-grid`. Count the selectable phrase buttons and assert **14** phrase cards render.
- **Switch to Emergency tab.** Click the `emergency` tab button (`🆘 緊急求助`). Confirm `110` and `119` emergency details appear. Close the modal via its `✕` button.
- **Toolbox quick entry.** After generating a plan, click `#btnQuickLiveHud` inside `#planToolkitBar`. Confirm the same Live HUD modal opens cleanly. Close it.
- **Planner bar entry.** Click `#btnOpenLiveHud`. Confirm the Live HUD modal opens cleanly. Close it.
- **Calendar guide toggle.** Click `#btnIcsHelpToggle` inside `#planCalendarBar`. Confirm `#planIcsGuide` becomes visible with iPhone/Mac, Google Calendar, and `Asia/Tokyo` instructions.
- **Proof.** Record all 3 HUD entry points tested, phrase button count (`14`), emergency text check, `#planIcsGuide` visibility, console error count (`0`), and a host-verified screenshot saved to `.verify-runs/<run-id>/evidence/`.

## Gotchas

- Browser geolocation outside Japan intentionally falls back to simulated preview coordinates (`isSimulated: true`) and displays a toast explaining preview mode; this is expected behavior, not a failure.
- Speech synthesis (`speechSynthesis.speak`) may be silent or unavailable in headless browsers; clicking a phrase button must still not throw uncaught JS errors.
- Test all 3 Live HUD entry points when touching HUD wiring—never assume `#btnQuickLiveHud` proves `#btnTopLiveHud` or `#btnOpenLiveHud`.
