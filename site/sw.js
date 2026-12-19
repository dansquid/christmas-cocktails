// Network first, so stock changes show up; the saved copy is used offline or on slow wifi.
const CACHE = 'cocktails-v10';
const FILES = ['./', 'app.js', 'logic.js', 'art.js', 'live.js', 'add.js', 'style.css', 'manifest.webmanifest',
  'vendor/js-yaml.mjs', 'vendor/fraunces.woff2', 'icons/icon-192.png', 'icons/icon.svg',
  'data/ingredients.yaml', 'data/inventory.yaml', 'data/recipes.yaml', 'data/credits.yaml'];

// Every bottle photo named in the stock file, so Our bar works offline.
const photos = async () => {
  const text = await (await fetch('data/inventory.yaml', { cache: 'no-cache' })).text();
  return [...new Set([...text.matchAll(/image: *"?([a-z0-9-]+)/g)].map((m) => `img/bottles/${m[1]}.webp`))];
};

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES).then(photos).then((p) => c.addAll(p))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cocktails-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const fresh = fetch(e.request.url, { cache: 'no-cache' }).then(async (res) => {
    if (res.ok) await (await caches.open(CACHE)).put(e.request.url, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const saved = await caches.match(e.request.url, { ignoreSearch: true });
    if (!saved) return fresh;
    const slow = new Promise((resolve) => setTimeout(resolve, 3000, saved));
    return Promise.race([fresh.then((res) => (res.ok ? res : saved), () => saved), slow]);
  })());
});
