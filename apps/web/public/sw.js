/* BRAVO ERP 2027 — Offline-First Service Worker (PWA) */
const STATIC_CACHE = 'bravo-erp-static-v1';
const SHELL_CACHE = 'bravo-erp-shell-v1';
const API_CACHE = 'bravo-erp-api-v1';

const PRECACHE_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/icon.svg',
  '/images/dept-detergents.jpg',
  '/images/dept-cosmetics.jpg',
  '/images/dept-perfumes.jpg',
  '/images/hero-lab.png',
];

const NEVER_CACHE_API = [
  '/api/v1/realtime',
  '/api/v1/auth',
  '/api/v1/health',
  '/api/v1/reports/export',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((url) =>
            fetch(url, { cache: 'no-cache' })
              .then((res) => {
                if (res && res.ok) return cache.put(url, res);
              })
              .catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([STATIC_CACHE, SHELL_CACHE, API_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data.type === 'CLEAR_API_CACHE') {
    event.waitUntil(
      caches.delete(API_CACHE).then(() => {
        if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true });
      })
    );
    return;
  }
  if (data.type === 'CACHE_STATUS') {
    event.waitUntil(
      Promise.all([
        caches.open(STATIC_CACHE).then((c) => c.keys()),
        caches.open(SHELL_CACHE).then((c) => c.keys()),
        caches.open(API_CACHE).then((c) => c.keys()),
      ]).then(([st, sh, ap]) => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({
            staticCount: st.length,
            shellCount: sh.length,
            apiCount: ap.length,
            version: STATIC_CACHE,
          });
        }
      })
    );
  }
});

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/images/') ||
    pathname === '/icon.svg' ||
    pathname === '/manifest.webmanifest' ||
    /\.(woff2?|ttf|otf|png|jpe?g|webp|svg|ico|css|js)$/i.test(pathname)
  );
}

function shouldCacheApi(pathname) {
  if (!pathname.startsWith('/api/v1/')) return false;
  return !NEVER_CACHE_API.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept live SSE streams
  if (url.pathname.startsWith('/api/v1/realtime') || req.headers.get('accept') === 'text/event-stream') {
    return;
  }

  // 1. Immutable Next.js chunks, fonts, CSS, and local department images -> Cache-First with network update
  if (isStaticAsset(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.ok && res.status === 200) {
              const clone = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, clone)).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached);
        return cached || net;
      })
    );
    return;
  }

  // 2. HTML page navigations -> Network-First with offline cached shell fallback (survives Refresh offline!)
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.status === 200) {
            const clone = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put('/', clone)).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((m) => m || caches.match('/', { ignoreSearch: true }).then((r) => r || caches.match('/')))
        )
    );
    return;
  }

  // 3. Safe tenant GET API endpoints -> Network-First with scoped offline fallback (keyed by URL + world header)
  if (shouldCacheApi(url.pathname)) {
    const world = req.headers.get('x-bravo-world') || 'all';
    const scopedKey = new Request(`${url.href}${url.search ? '&' : '?'}__sw_w=${encodeURIComponent(world)}`, {
      method: 'GET',
    });
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok && res.status === 200) {
            const clone = res.clone();
            caches.open(API_CACHE).then((c) => c.put(scopedKey, clone)).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches.match(scopedKey).then(
            (cached) =>
              cached ||
              new Response(
                JSON.stringify({
                  error: {
                    code: 'OFFLINE_NO_CACHE',
                    message: 'أنت تعمل أوفلاين ولا توجد نسخة مخبأة لهذا الطلب بعد.',
                  },
                }),
                { status: 503, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
              )
          )
        )
    );
  }
});
