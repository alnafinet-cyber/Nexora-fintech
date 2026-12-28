const CACHE_NAME = 'nexora-fintech-v2';
const APP_SHELL = ['/', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  const isNavigate = request.mode === 'navigate';

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          const isHtmlResponse = contentType.includes('text/html');
          // Never cache HTML fallback responses under non-navigation (JS/CSS/image) URLs
          if (isNavigate || !isHtmlResponse) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => {
          if (cached) return cached;
          return isNavigate ? caches.match('/') : Response.error();
        })
      )
  );
});
