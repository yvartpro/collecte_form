/**
 * Service Worker (Phase 1 stub).
 * A full offline caching strategy is implemented in Phase 4.
 * This minimal worker allows the PWA to be installable and establishes
 * the update lifecycle early.
 */
const SW_VERSION = 'v0.1.0-foundation';

self.addEventListener('install', (event) => {
  // Activate the new worker immediately during development.
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Pass-through for now. Phase 4 adds precache + runtime caching.
  return;
});
