// A small service worker: keeps the app shell so the app can start offline.
// Pages: network first, falling back to the saved page. Built files (hashed names
// under /assets/) and icons: saved copy first. The API and uploads are never cached.
// Registered only in production builds (see src/main.jsx).

const CACHE = 'syriabnb-shell-v2'
const SHELL = ['/', '/manifest.json', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png']

// The page plus every built script and style it needs: the ones it links to, and the page files those
// load on demand (the app is split into one file per page, PERF-01). Saved once, so any page opens offline.
async function saveShell() {
  const cache = await caches.open(CACHE)
  await cache.addAll(SHELL)
  const page = await (await cache.match('/')).text()
  const todo = [...new Set([...page.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1]))]
  const seen = new Set()
  const wanted = new Set(todo)
  while (todo.length) {
    const path = todo.pop()
    if (seen.has(path)) continue
    seen.add(path)
    try {
      await cache.add(path)
      if (!/\.(js|css)$/.test(path)) continue
      const text = await (await cache.match(path)).text()
      for (const match of text.matchAll(/assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g)) todo.push(`/${match[0]}`)
      for (const match of text.matchAll(/\.\/([A-Za-z0-9_.-]+\.(?:js|css))/g)) todo.push(`/assets/${match[1]}`) // a sibling file
    } catch {
      // a file that cannot be saved now is saved when it is first used (cacheFirst below)
    }
  }
  // Built files of earlier deploys that the new page no longer uses are dropped: they only piled up (a few hundred KB per deploy).
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/assets/') && !seen.has(path) && !wanted.has(path)) await cache.delete(request)
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(saveShell().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

async function networkFirst(request) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match('/')
  try {
    // With a saved copy, a very slow line does not keep the person waiting: after 4 seconds the copy opens (FE4-09).
    const answer = fetch(request)
    const response = saved ? await Promise.race([answer, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), 4000))]) : await answer
    // Only the page itself replaces the saved copy, never a manifest or an image someone opened in a tab.
    if (response.ok && response.headers.get('content-type')?.includes('text/html')) cache.put('/', response.clone())
    return response
  } catch {
    return saved ?? Response.error()
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const saved = await cache.match(request)
  if (saved) return saved
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return
  if (request.mode === 'navigate') event.respondWith(networkFirst(request))
  else if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.json') {
    event.respondWith(cacheFirst(request))
  }
})
