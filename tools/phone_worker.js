// The web build supplies version and files. Scope cache names and navigation
// paths to this game even if several projects share a hosting origin.
const base = self.registration.scope;
const prefix = 'smu-phone:' + base;
const cacheName = prefix + version;
// Cache the directory URL itself: hosts such as Cloudflare Pages redirect
// index.html to ./ with a 308, and Safari refuses a navigation response that
// a service worker serves from a redirect. index.html stays a navigation alias.
const shell = base;
const indexShell = new URL('index.html', base).href;

// Rebuild a followed-redirect response so response.redirected is false.
async function cleanResponse(res) {
  if (res && res.redirected) {
    return new Response(await res.arrayBuffer(), { status: res.status, statusText: res.statusText, headers: res.headers });
  }
  return res;
}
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
  async function shellCache() {
    const res = await cleanResponse(await fetch(new Request(base, { cache: 'no-cache', credentials: 'same-origin' })));
    if (!res || !res.ok) throw new Error('App shell unavailable');
    await cache.put(shell, res);
  }
  await Promise.all([shellCache(), fill(), fill(), fill()]);
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName && !key.slice(prefix.length).includes('/')) await caches.delete(key);
  }
  await self.clients.claim();
})()));

const onDemand = new Set(optional.map(path => new URL(path, base).href));
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const nav = req.mode === 'navigate' && [base, indexShell].includes(req.url.split(/[?#]/, 1)[0]);
  if (nav) {
    event.respondWith((async () => {
      try {
        const res = await cleanResponse(await fetch(new Request(base, { cache: 'no-cache', credentials: 'same-origin' })));
        if (res && res.ok) {
          const cache = await caches.open(cacheName);
          await cache.put(shell, res.clone()).catch(() => {});
          return res;
        }
      } catch {}
      const cached = await caches.match(shell, { cacheName });
      if (cached) return cleanResponse(cached);
      return cleanResponse(await fetch(req));
    })());
    return;
  }
  if (onDemand.has(req.url)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(req);
      if (hit) return hit;
      const response = await fetch(req);
      if (response.ok) await cache.put(req, response.clone()).catch(() => {});
      return response;
    })());
    return;
  }
  if (!urls.has(req.url)) return;
  event.respondWith((async () => {
    return await caches.match(req.url, { cacheName }) || await fetch(req);
  })());
});
