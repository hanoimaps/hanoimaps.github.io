const CACHE_NAME = "hanoi-main-map-cache-v5";
const urlsToCache = [
  "/",
  "/index.html",
  "/style.css",
  "/app.js",
  "/shared.js",
  "/favicon.ico",
  "/og-image.png",
  "https://unpkg.com/maplibre-gl@^5.9.0/dist/maplibre-gl.css",
  "https://unpkg.com/maplibre-gl@^5.9.0/dist/maplibre-gl.js",
];

const TILE_MAP_URLS = [
  "services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/",
];

// --- 1. Pre-cache static assets ---
self.addEventListener("install", (event) => {
  console.log("Main Service Worker: Installing assets...");
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(urlsToCache).catch((error) => {
        console.error("Failed to pre-cache some assets:", error);
      });
    }),
  );
  self.skipWaiting(); // Force activation immediately
});

// --- 2. Clean up old caches ---
self.addEventListener("activate", (event) => {
  console.log("Main Service Worker: Activating and cleaning old caches...");
  const cacheWhitelist = [CACHE_NAME];

  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            console.log(`Main Service Worker: Deleting old cache ${cacheName}`);
            return caches.delete(cacheName);
          }
        }),
      );
    }),
  );
  return self.clients.claim();
});

// --- 3. Fetch Handler (Cache-First & Tile Caching) ---
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (
    requestUrl.origin !== self.location.origin &&
    !urlsToCache.includes(event.request.url)
  ) {
    return;
  }

  // Use a cache-first strategy for map tiles because historical maps never change.
  if (requestUrl.pathname.startsWith("/maps-tiles/")) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse.ok) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        });
      }),
    );
    return;
  }

  // Use a stale-while-revalidate strategy for all other assets (images, json, js, etc.)
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.match(event.request).then((cachedResponse) => {
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse.ok) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cachedResponse || Response.error()); // Fallback to cache if network fails entirely

        return cachedResponse || fetchPromise;
      });
    }),
  );
});
