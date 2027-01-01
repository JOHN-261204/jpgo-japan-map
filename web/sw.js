const CACHE_NAME = "jpgo-map-app-v65";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./vendor/leaflet/leaflet.css",
  "./vendor/leaflet/leaflet.js",
  "./vendor/markercluster/MarkerCluster.css",
  "./vendor/markercluster/MarkerCluster.Default.css",
  "./vendor/markercluster/leaflet.markercluster.js",
  "./vendor/leaflet-heat/leaflet-heat.js",
  "./places_data.js?v=65",
  "./pilgrimage_data.js?v=65",
  "./features/subway_corridor.js?v=65",
  "./features/vrptw_solver.js?v=65",
  "./features/trip_doctor.js?v=65",
  "./features/today_shop_tools.js?v=65",
  "./features/wallet_drive_tools.js?v=65",
  "./features/ai_booking_editor.js?v=65",
  "./features/stop_notes_transit.js?v=65",
  "./features/kv_collab_verify.js?v=65",
  "./features/jp_pref_svg.js?v=65",
  "./features/osm_hours_pass_roi.js?v=65",
  "./features/poster_qr.js?v=65",
  "./features/live_hud_and_extras.js?v=65",
  "./features/quiz_wrapped.js?v=65",
  "./features/season_astro_dice.js?v=65",
  "./features/flight_hp_multiday.js?v=65",
  "./features/import_templates.js?v=65",
  "./features/weather_quake_safety.js?v=65",
  "./features/packing_print_budget.js?v=65",
  "./features/photo_replay_badges.js?v=65",
  "./features/group_diet_access.js?v=65",
  "./features/i18n_ko_zhcn.js?v=65",
  "./features/embed_integrations.js?v=65",
  "./features/community_submit.js?v=65",
  "./manifest.json",
  "./icon.svg?v=10",
  "./icon-192.png?v=10",
  "./icon-512.png?v=10",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.all(CORE_ASSETS.map(url =>
        fetch(new Request(url, { cache: "no-cache" })).then(res => (res && res.ok ? cache.put(url, res) : null))
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/cal/") ||
    url.pathname.startsWith("/s/") ||
    url.pathname === "/sitemap.xml" ||
    url.pathname === "/robots.txt" ||
    url.pathname === "/guide" ||
    url.pathname.startsWith("/guide/")
  )) return;

  // Same-origin caching: fast-timeout Network-First for HTML navigations, Stale-While-Revalidate for heavy data/assets
  if (url.origin === self.location.origin) {
    const isHtmlNav = req.mode === "navigate" || url.pathname === "/" || url.pathname.endsWith("/index.html");
    if (isHtmlNav) {
      event.respondWith(
        caches.open(CACHE_NAME).then(cache => {
          const freshReq = new Request(req, { cache: "no-cache" });
          const networkPromise = fetch(freshReq).then(res => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
          const timeoutFallback = new Promise((resolve, reject) => {
            setTimeout(() => {
              cache.match(req).then(hit => (hit ? resolve(hit) : networkPromise.then(resolve, reject)));
            }, 2500);
          });
          return Promise.race([networkPromise, timeoutFallback]).catch(() =>
            cache.match(req).then(hit => hit || cache.match("./index.html"))
          );
        })
      );
      return;
    }

    // Stale-While-Revalidate for places_data.js, pilgrimage_data.js, icons, manifest
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(req).then(cached => {
          const fetchAndUpdate = fetch(req)
            .then(res => {
              if (res && res.ok) {
                cache.put(req, res.clone()).catch(() => {});
              }
              return res;
            })
            .catch(() => cached);
          if (cached) {
            event.waitUntil(fetchAndUpdate);
            return cached;
          }
          return fetchAndUpdate;
        })
      )
    );
    return;
  }

  // Cache-first for static CDN libraries (Leaflet / plugins)
  if (url.hostname === "unpkg.com") {
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
  }
});
