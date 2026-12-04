// Offline support for the Home Screen app: keeps a copy of the site on the
// phone so it opens instantly, even without internet. Updates are fetched in
// the background and used on the next launch.
const CACHE = 'lilies-v1';
const FILES = [
  './', 'index.html', 'css/style.css', 'dist/app.js', 'manifest.webmanifest',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Leave the other sites in this folder (/sunflower/, /custom/) and video range requests alone.
  if (/\/(sunflower|custom)\//.test(url.pathname) || e.request.headers.has('range')) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request)
      .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; })
      .catch(() => saved);
    return saved || fresh;
  }));
});
