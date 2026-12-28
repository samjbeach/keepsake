// Keepsake service worker. The build prepends VERSION and PRECACHE.
// The whole app is cached so it opens offline; your wishlist itself lives in
// IndexedDB on this device, not in this cache.
const CACHE = 'keepsake-shell-' + VERSION;
const SCOPE = self.registration.scope;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECACHE.map(path => new Request(new URL(path, SCOPE), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('keepsake-shell-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Every page in scope (including shares like ./?url=…) is the same app shell.
    const cached = request.mode === 'navigate' ? await cache.match(SCOPE) : await cache.match(request);
    if (cached) return cached;
    try { return await fetch(request); }
    catch { return new Response('Keepsake is offline and this file is not cached.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
  })());
});
