/* GTI Dashboard service worker.
   Caches ONLY the app shell + static assets. Never caches API responses,
   dashboard pages (they carry signed-in record data), or anything with
   credentials — those always go to the network. */
const VERSION = 'gti-pwa-v1';
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;
const PRECACHE = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/card-logos/gti-shield.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
  // No skipWaiting here: the page shows an "Update ready" prompt and
  // posts SKIP_WAITING only when the user taps it.
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isSensitive(url) {
  return url.pathname.startsWith('/dashboard/api/')
    || url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/dashboard/records/')
    || url.searchParams.has('token');
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isSensitive(url)) return; // network only, never stored

  // Page navigations: network first (live, signed-in data), offline
  // fallback page when there is no connection. Pages are not cached.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html', { ignoreSearch: true }))
    );
    return;
  }

  // Static assets (JS/CSS/fonts/images): stale-while-revalidate.
  const isStatic = url.pathname.startsWith('/_next/static/')
    || url.pathname.startsWith('/icons/')
    || url.pathname.startsWith('/card-logos/')
    || /\.(?:png|jpg|jpeg|svg|webp|woff2?|css|js)$/.test(url.pathname);
  if (isStatic) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request).then((res) => {
          if (res.ok) cache.put(request, res.clone());
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
  }
  // Everything else: default network behaviour.
});
