/**
 * Lightweight offline Service Worker for Nooshinpaz (نوشین‌پز) PWA.
 *
 * Caching strategy:
 * - Static app shell (`./`, icons, manifest): pre-cached on install + stale-while-revalidate
 * - Vazirmatn Google Fonts: cache-first in `FONT_CACHE_NAME` for offline Persian legibility
 * - HTML navigations: network-first with `./index.html` cache fallback
 *
 * GitHub Pages rule: all paths are strictly relative (`./`) so the SW works cleanly
 * under any subpath such as `https://<username>.github.io/<repo>/`.
 * Bump `CACHE_NAME` whenever shipping breaking static shell updates.
 */

const CACHE_NAME = 'nooshinpaz-shell-v2';
const FONT_CACHE_NAME = 'nooshinpaz-fonts-v1';

const APP_SHELL_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './pwa-192x192.png',
  './pwa-512x512.png',
  './apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== FONT_CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cache-first for Google Fonts (Vazirmatn) so Persian typography stays crisp offline
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.open(FONT_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const response = await fetch(request);
          if (response.ok || response.type === 'opaque') {
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Only handle same-origin app assets
  if (url.origin !== self.location.origin) return;

  // Network-first with cache fallback for HTML navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('./index.html');
          return cached || caches.match('./');
        })
    );
    return;
  }

  // Stale-while-revalidate for JS, CSS, SVG, PNG, and bundled assets
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => undefined);

      return cached || (await networkFetch) || Response.error();
    })
  );
});
