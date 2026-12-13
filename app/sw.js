/*
  Service worker.
  - Guscio dell'app: precache all'installazione, strategia cache first.
  - Tile OpenStreetMap: cache a runtime con limite di numero (le più vecchie vengono eliminate).
  Quando modifichi un file dell'app, incrementa VERSION per aggiornare la cache.
  VERSION è nella forma major.minor: minor per le modifiche ordinarie, major per i cambiamenti importanti.
*/

const VERSION = '1.8';
const SHELL_CACHE = `parcheggio-shell-${VERSION}`;
const TILE_CACHE = 'parcheggio-tiles';   /* senza versione: i tile sopravvivono agli aggiornamenti */
const TILE_LIMIT = 250;

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/storage.js',
  './js/geo.js',
  './js/map.js',
  './js/address.js',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/leaflet.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      /*
        cache: 'reload' scavalca la cache HTTP del browser: il server invia JS, CSS e icone con
        max-age di un anno, e senza questa opzione la nuova versione salverebbe i file vecchi.
      */
      .then((cache) => cache.addAll(SHELL_FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('parcheggio-shell-') && key !== SHELL_CACHE)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

/* La pagina chiede la versione per mostrarla in fondo al pannello */
self.addEventListener('message', (event) => {
  if (event.data === 'get-version' && event.ports[0]) {
    event.ports[0].postMessage(VERSION);
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.hostname.endsWith('tile.openstreetmap.org')) {
    event.respondWith(tileStrategy(event));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(shellStrategy(request));
  }
});

async function shellStrategy(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;

  try {
    return await fetch(request);
  } catch (err) {
    if (request.mode === 'navigate') {
      const fallback = await caches.match('./index.html');
      if (fallback) return fallback;
    }
    throw err;
  }
}

async function tileStrategy(event) {
  const cache = await caches.open(TILE_CACHE);
  const hit = await cache.match(event.request);
  if (hit) return hit;

  try {
    const response = await fetch(event.request);
    if (response.ok) {
      event.waitUntil(
        cache.put(event.request, response.clone()).then(() => trimCache(cache, TILE_LIMIT))
      );
    }
    return response;
  } catch (err) {
    /* Offline e tile non in cache: Leaflet lascia semplicemente vuoto il riquadro */
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

/* Le chiavi della cache sono in ordine di inserimento: si eliminano le più vecchie */
async function trimCache(cache, max) {
  const keys = await cache.keys();
  const extra = keys.length - max;
  for (let i = 0; i < extra; i++) {
    await cache.delete(keys[i]);
  }
}
