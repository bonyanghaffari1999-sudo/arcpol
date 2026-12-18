const SHELL_CACHE = 'arcpol-shell-v2'
const ASSET_CACHE = 'arcpol-assets-v2'
const PAGE_CACHE = 'arcpol-pages-v2'
const CONTENT_CACHE = 'arcpol-content-v2'
const CACHE_NAMES = [SHELL_CACHE, ASSET_CACHE, PAGE_CACHE, CONTENT_CACHE]
const SHELL_FILES = ['/', '/offline.html', '/manifest.webmanifest', '/favicon.svg', '/icons/arcpol-app.svg', '/icons/arcpol-app-180.png', '/icons/arcpol-app-192.png', '/icons/arcpol-app-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('arcpol-') && !CACHE_NAMES.includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

async function savePage(request, response) {
  if (!response.ok || response.type !== 'basic' || !response.headers.get('content-type')?.includes('text/html')) return response
  if (/\bno-store\b/i.test(response.headers.get('cache-control') || '') || response.headers.get('vary') === '*') return response
  try {
    const cache = await caches.open(PAGE_CACHE)
    await cache.put(request, response.clone())
    const keys = await cache.keys()
    while (keys.length > 40) await cache.delete(keys.shift())
  } catch { /* Offline support must not block a successful network response. */ }
  return response
}

async function loadNavigation(request) {
  try { return await savePage(request, await fetch(request)) }
  catch { return (await caches.match(request)) || (await caches.match('/offline.html')) }
}

async function loadNetworkFirst(request, cacheName, limit) {
  try {
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') {
      try {
        const cache = await caches.open(cacheName)
        await cache.put(request, response.clone())
        const keys = await cache.keys()
        while (keys.length > limit) await cache.delete(keys.shift())
      } catch { /* Storage quota must not block a successful network response. */ }
    }
    return response
  } catch {
    return (await caches.match(request)) || (await caches.match('/offline.html'))
  }
}

async function loadCachedResource(request, cacheName, limit) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok && response.type === 'basic') {
    if (/\bno-store\b/i.test(response.headers.get('cache-control') || '')) return response
    try {
      await cache.put(request, response.clone())
      const keys = await cache.keys()
      while (keys.length > limit) await cache.delete(keys.shift())
    } catch { /* Storage quota must not block a successful network response. */ }
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return

  const { pathname } = new URL(request.url)
  if (pathname === '/api' || pathname.startsWith('/api/') || pathname === '/admin' || pathname.startsWith('/admin/') || pathname.startsWith('/.')) return

  if (request.mode === 'navigate') {
    event.respondWith(loadNavigation(request))
    return
  }

  if (pathname === '/manifest.webmanifest' || pathname === '/favicon.svg' || pathname.startsWith('/icons/')) {
    event.respondWith(loadNetworkFirst(request, ASSET_CACHE, 80))
    return
  }

  if (pathname.startsWith('/assets/') || pathname.startsWith('/fonts/')) {
    event.respondWith(loadCachedResource(request, ASSET_CACHE, 80))
    return
  }

  if (/^\/content\/[a-f0-9]{16}\/(?:bootstrap|archive|archive-en)\.json$/.test(pathname)) {
    event.respondWith(loadCachedResource(request, CONTENT_CACHE, 8))
  }
})
