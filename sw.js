// Eerst het netwerk (zo verschijnen nieuwe modules vanzelf), anders de bewaarde kopie.
const CACHE = 'sietselingo-1';
const FILES = ['./', 'style.css', 'logic.js', 'app.js', 'manifest.webmanifest',
  'fonts/lexend.woff2', 'fonts/schrift.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'modules/index.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('sietselingo-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request.url, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
      if (res.ok) await cache.put(e.request.url, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request.url, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
