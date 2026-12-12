const APP_VERSION = '3.2.0';
const APP_BUILD = '20261212.1';
const CACHE_NAME = 'pdf-editor-studio-v3.2.0';

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css',
  '/js/pwa-boot.js',
  '/js/config.js',
  '/js/editor-core.js',
  '/js/editor-tools.js',
  '/js/pdf-export.js',
  '/js/converters.js',
  '/js/app.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-192.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png'
];

const CDN_PRECACHE = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/marked/11.1.1/marked.min.js',
  'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdn.jsdelivr.net/npm/lucide@0.344.0/dist/umd/lucide.min.js'
];

const CDN_HOSTS = [
  'cdnjs.cloudflare.com',
  'cdn.jsdelivr.net',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

async function cleanResponseForCache(res) {
  if (!res || !res.redirected) return res;
  const body = await res.clone().arrayBuffer();
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: new Headers(res.headers)
  });
}

async function precacheShellAndCdns() {
  const cache = await caches.open(CACHE_NAME);
  await Promise.allSettled(
    APP_SHELL.map((url) =>
      fetch(url, { cache: 'reload' })
        .then(async (res) => {
          if (res && res.ok) {
            const clean = await cleanResponseForCache(res);
            return cache.put(url, clean);
          }
        })
        .catch(() => {})
    )
  );
  // Pre-warm all client-side PDF/Office engines so offline mode works immediately after WebAPK install
  await Promise.allSettled(
    CDN_PRECACHE.map((url) =>
      fetch(url, { mode: 'cors' })
        .then((res) => {
          if (res && (res.status === 200 || res.type === 'opaque')) {
            return cache.put(url, res);
          }
        })
        .catch(() => {})
    )
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheShellAndCdns());
  // Activate immediately on initial install so WebAPK eligibility starts right away;
  // subsequent updates wait cleanly for { type: 'SKIP_WAITING' } from boot/update flow.
  if (!self.registration || !self.registration.active) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'REFRESH_SHELL') {
    event.waitUntil(precacheShellAndCdns());
  }
});

async function fetchWithTimeout(req, timeoutMs = 2500) {
  if (self.navigator && self.navigator.onLine === false) {
    throw new Error('Offline');
  }
  if (typeof AbortController === 'undefined') {
    return fetch(req);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(req, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isCdnAsset = CDN_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host));

  // Never serve stale /version.json from cache so version checks always probe the live server
  if (isSameOrigin && url.pathname === '/version.json') {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(
        () =>
          new Response(JSON.stringify({ offline: true, version: APP_VERSION, build: APP_BUILD }), {
            status: 503,
            statusText: 'Offline',
            headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
          })
      )
    );
    return;
  }

  // Navigation requests (launching installed WebAPK offline/online across /, /?source=pwa, /index.html, /?view=editor, /?view=tools)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetchWithTimeout(req, 2500)
        .then(async (res) => {
          if (res && res.status === 200) {
            const clean = await cleanResponseForCache(res.clone());
            const cache = await caches.open(CACHE_NAME);
            await Promise.allSettled([
              cache.put('/', clean.clone()),
              cache.put('/index.html', clean)
            ]);
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(req, { ignoreSearch: true })) ||
            (await cache.match('/', { ignoreSearch: true })) ||
            (await cache.match('/index.html', { ignoreSearch: true }))
          );
        })
    );
    return;
  }

  // Same-origin assets: network-first with timeout, fallback to cache offline
  if (isSameOrigin) {
    event.respondWith(
      fetchWithTimeout(req, 2500)
        .then(async (res) => {
          if (res && res.status === 200) {
            const clean = await cleanResponseForCache(res.clone());
            caches.open(CACHE_NAME).then((c) => c.put(req, clean));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req, { ignoreSearch: true });
          if (cached) return cached;
          if (url.pathname === '/' || url.pathname === '/index.html') {
            return (
              (await caches.match('/', { ignoreSearch: true })) ||
              caches.match('/index.html', { ignoreSearch: true })
            );
          }
          return Response.error();
        })
    );
    return;
  }

  // External CDN libraries & fonts: cache-first for fast offline loading
  if (isCdnAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && (res.status === 200 || res.type === 'opaque')) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, clone));
            }
            return res;
          })
          .catch(() => cached || Response.error());
      })
    );
  }
});
