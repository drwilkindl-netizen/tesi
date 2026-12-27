const CACHE_NAME = 'wtesis-v4';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      const oldKeys = keys.filter((k) => k !== CACHE_NAME);
      await Promise.all(oldKeys.map((k) => caches.delete(k)));
      await self.clients.claim();
      if (oldKeys.length > 0) {
        const windowClients = await self.clients.matchAll({ type: 'window' });
        for (const client of windowClients) {
          if ('navigate' in client && client.url) {
            client.navigate(client.url).catch(() => {});
          }
        }
      }
    })
  );
});

// Network-first: always load latest index.html and assets when online;
// fall back to cache only when offline.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const isNav = event.request.mode === 'navigate' || reqUrl.pathname.endsWith('.html');
  const fetchPromise = fetch(event.request, isNav ? { cache: 'no-store' } : undefined)
    .then((response) => {
      if (response && response.status === 200 && response.type === 'basic') {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
      }
      return response;
    })
    .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')));

  event.respondWith(fetchPromise);
});
