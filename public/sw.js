/*
 * LionBet service worker. Deliberately small.
 *
 * It caches ONLY the offline page and the app icons, so the installed app can show a clear
 * "you're offline" screen. It never caches pages, odds, balances, bet slips or any API or
 * GraphQL response: a betting customer must never see a stale price or balance.
 * It runs only in the customer's browser; there is no server-side worker (see AGENTS.md).
 */
const CACHE = 'lionbet-shell-v1'
const OFFLINE_URL = '/offline.html'
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('lionbet-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Page loads always go to the network. Only if the network fails, show the offline page.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)))
    return
  }

  // App icons: served from the cache when present. Everything else is left to the browser untouched.
  if (PRECACHE.includes(url.pathname) && url.pathname !== OFFLINE_URL) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request)))
  }
})
