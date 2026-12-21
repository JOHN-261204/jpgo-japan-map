const CACHE_NAME = "jpgo-map-app-v44";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./places_data.js",
  "./pilgrimage_data.js",
  "./features/jp_pref_svg.js",
  "./features/osm_hours_pass_roi.js",
  "./features/poster_qr.js",
  "./features/live_hud_and_extras.js",
  "./features/quiz_wrapped.js",
  "./features/season_astro_dice.js",
  "./features/flight_hp_multiday.js",
  "./features/import_templates.js",
  "./features/weather_quake_safety.js",
  "./features/packing_print_budget.js",
  "./features/photo_replay_badges.js",
  "./features/group_diet_access.js",
  "./features/i18n_ko_zhcn.js",
  "./features/embed_integrations.js",
  "./manifest.json",
  "./icon.svg?v=10",
  "./icon-192.png?v=10",
  "./icon-512.png?v=10",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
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
          const networkPromise = fetch(req).then(res => {
            if (res && res.ok) {
              cache.put(req, res.clone()).catch(() => {});
            }
            return res;
          });
          const timeoutFallback = new Promise((resolve, reject) => {
            setTimeout(() => {
              cache.match(req).then(hit => (hit ? resolve(hit) : networkPromise.then(resolve, reject)));
            }, 1800);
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
