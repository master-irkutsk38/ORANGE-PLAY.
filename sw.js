/* Мастер+ PWA service worker: lightweight cache + offline fallback. */
const CACHE_PREFIX = 'master-plus-pwa-';
const CACHE_NAME = 'master-plus-pwa-v5-custom-svg-icons';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([OFFLINE_URL, '/icons/site-icons.svg', '/icons/site-icons.css', '/icons/brand-mark-v5.webp', '/icons/brand-master-plus.svg', '/pwa/icon-192-v5.png', '/pwa/icon-512-v5.png', '/pwa/icon-maskable-512-v5.png']);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/send.php' || url.pathname.startsWith('/api/')) return;

  const isNavigation = request.mode === 'navigate';
  const isStaticAsset = /\.(?:css|js|png|jpe?g|webp|svg|ico|woff2?|json)$/i.test(url.pathname);
  if (!isNavigation && !isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      // Network-first keeps the site and its design current after updates.
      const response = await fetch(request);
      if (response && response.ok && response.type === 'basic') {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (isNavigation) {
        const offline = await cache.match(OFFLINE_URL);
        if (offline) return offline;
      }
      return new Response('Нет подключения к интернету.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
