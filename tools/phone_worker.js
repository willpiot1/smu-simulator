// The web build supplies version and files. Scope cache names and navigation
// paths to this game even if several projects share a hosting origin.
const base = self.registration.scope;
const prefix = 'smu-phone:' + base;
const cacheName = prefix + version;
const shell = new URL('index.html', base).href;
const urls = new Set(files.map(path => new URL(path, base).href));

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  // A failed update must not take over from a working release. Reuse HTTP
  // cache entries from the running game and limit parallel image decodes.
  const queue = [...urls];
  async function fill() {
    while (queue.length) {
      const url = queue.pop();
      await cache.add(new Request(url, { cache: 'force-cache', credentials: 'same-origin' }));
    }
  }
  await Promise.all([cache.add(new Request(shell, { cache: 'no-cache' })), fill(), fill(), fill()]);
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName && !key.slice(prefix.length).includes('/')) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const nav = req.mode === 'navigate' && [base, shell].includes(req.url.split(/[?#]/, 1)[0]);
  if (!nav && !urls.has(req.url)) return;
  event.respondWith((async () => {
    const response = await caches.match(nav ? shell : req.url, { cacheName });
    return response || fetch(req);
  })());
});
