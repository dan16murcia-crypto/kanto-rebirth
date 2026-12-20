/* =====================================================================
   sw.js — Service Worker de Kanto Rebirth
   ---------------------------------------------------------------------
   · Archivos del juego (mismo origen): NETWORK-FIRST.
       Siempre intenta descargar la versión más nueva (así ves al instante
       los cambios que subas a GitHub Pages) y guarda una copia para
       poder jugar sin conexión.
   · Sprites de PokéAPI: CACHE-FIRST (no cambian nunca).
   · Fuentes de Google: se sirven de caché y se actualizan en segundo plano.
   Si cambias algo importante de este archivo, sube el número de VERSION.
   ===================================================================== */
const VERSION = 'kanto-rebirth-v5.0.0';
const APP_CACHE = `app-${VERSION}`;
const SPRITE_CACHE = 'pokeapi-sprites-v1';
const FONT_CACHE = 'fonts-v1';
const SPRITE_LIMIT = 1500;

const APP_FILES = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './game.js',
  './dungeon.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => Promise.all(APP_FILES.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('app-') && k !== APP_CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* ---------- Estrategias ---------- */
async function networkFirst(request) {
  const cache = await caches.open(APP_CACHE);
  try {
    // 'no-cache' obliga a preguntar al servidor (evita la caché HTTP de 10 min de GitHub Pages)
    const fresh = await fetch(new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' }));
    if (fresh && fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const shell = await cache.match('./index.html');
      if (shell) return shell;
    }
    throw err;
  }
}

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const resp = await fetch(request);
  // Las imágenes de otro origen pueden llegar "opacas" (status 0): también se guardan
  if (resp && (resp.ok || resp.type === 'opaque')) {
    cache.put(request, resp.clone()).then(() => trimCache(cacheName, SPRITE_LIMIT));
  }
  return resp;
}

async function staleWhileRevalidate(event, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const update = fetch(event.request)
    .then((resp) => {
      if (resp && (resp.ok || resp.type === 'opaque')) cache.put(event.request, resp.clone());
      return resp;
    })
    .catch(() => cached);
  if (cached) { event.waitUntil(update); return cached; }
  return update;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
  } else if (url.hostname === 'raw.githubusercontent.com' && url.pathname.includes('/PokeAPI/sprites/')) {
    event.respondWith(cacheFirst(req, SPRITE_CACHE));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(event, FONT_CACHE));
  }
});
