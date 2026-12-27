/**
 * DRESS-PICU – Service Worker
 * App shell gyorsítótárazás offline megnyitáshoz.
 * A Google Apps Script hálózati kéréseket SOHA nem gyorsítótárazza.
 */

const CACHE_NAME = 'dress-picu-shell-v16';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css?v=16',
  './config.js?v=16',
  './app.js?v=16',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Csak GET kéréseket kezelünk; POST / külső API hívások mindig közvetlenül mennek
  if (request.method !== 'GET') {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  // Network-first stratégia cache fallbackkel: online mindig frissül (pl. config.js),
  // gyenge hálózaton / offline pedig azonnal betölt a gyorsítótárból.
  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          if (request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('Offline – az erőforrás nem érhető el.', {
            status: 503,
            statusText: 'Service Unavailable'
          });
        })
      )
  );
});
