/*
 * Keeps the app itself on the device, so it opens without a connection. The
 * build fills in the 2 constants below (see `offline` in vite.config.ts).
 * Habits never pass through here; they live in IndexedDB.
 */
const FILES = __FILES__;
const VERSION = __VERSION__;
const CACHE = `tendril-${VERSION}`;
const PAGES = ['/', '/year', '/reflect', '/settings', '/about', '/habit/offline', '/sign-in', '/sign-up', '/forgot-password'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([...FILES, ...PAGES].map((path) => new Request(path, { cache: 'reload', credentials: 'omit' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith('tendril-') && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim())
  );
});

const pageFor = (path) => (path.startsWith('/habit/') ? '/habit/offline' : path);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    const page = pageFor(url.pathname);
    if (!PAGES.includes(page)) return;
    // Pages hold no personal data, so the saved copy opens at once. A new
    // version arrives with the next worker.
    event.respondWith(caches.open(CACHE).then((cache) => cache.match(page)).then((saved) => saved ?? fetch(request)));
    return;
  }
  if (!FILES.includes(url.pathname)) return;
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(url.pathname)).then((saved) => saved ?? fetch(request)));
});
