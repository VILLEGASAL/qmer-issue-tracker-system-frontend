/* eslint-disable no-restricted-globals */
/**
 * QMeR System Support — Security-First Service Worker
 *
 * Security guarantees (EMR / OWASP):
 * 1. NEVER caches /api/*, /ws/*, Authorization-bearing requests, or non-GET requests.
 * 2. NEVER caches cross-origin resources.
 * 3. Only caches public, static, non-sensitive app shell assets (/assets/*, icons, manifest, audio, offline page).
 * 4. HTML navigations are strictly network-first, falling back only to /offline.html when offline.
 */

const STATIC_CACHE = 'qmer-static-v2';
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/qmer-system-support-logo.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/notification_sound.wav',
];

const STATIC_PATH_PREFIXES = ['/assets/', '/icons/'];
const STATIC_EXACT_PATHS = new Set(PRECACHE_URLS);

function isCacheableStaticAsset(url) {
  if (STATIC_EXACT_PATHS.has(url.pathname)) return true;
  return STATIC_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests or requests carrying auth credentials
  if (request.method !== 'GET') return;
  if (request.headers.has('authorization')) return;

  const url = new URL(request.url);

  // Strictly same-origin only
  if (url.origin !== self.location.origin) return;

  // Strictly bypass all API, WebSocket, and attachment endpoints (zero PHI/auth caching)
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) {
    return;
  }

  // HTML page navigations: always try network first; show offline.html only when unreachable
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline.html'))
    );
    return;
  }

  // Static app shell assets only: cache-first with safe background fill
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
  }
});
