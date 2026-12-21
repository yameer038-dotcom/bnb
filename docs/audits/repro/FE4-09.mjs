// FE4-09: public/sw.js networkFirst() saves ANY successful answer to a page navigation as the app shell ('/'):
// `if (response.ok) cache.put('/', response.clone())` (line 50). A tab opened on /manifest.json or /icons/icon.svg, or a
// café Wi-Fi sign-in page that answers 200 to every address, replaces the saved app. The next start without a network
// then shows that file instead of the app. (Also: there is no time limit, so on a very slow line the saved copy is not used.)
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { frontend } from './_fe4_bundle.mjs'

const handlers = {}
const stores = new Map()
const key = (r) => new URL(typeof r === 'string' ? r : r.url, 'https://app.example').href
const cacheFor = (name) => {
  if (!stores.has(name)) stores.set(name, new Map())
  const store = stores.get(name)
  return {
    match: async (r) => store.get(key(r))?.clone(),
    put: async (r, response) => { store.set(key(r), response) },
    add: async (r) => { store.set(key(r), await fetch(r)) },
    addAll: async (list) => { for (const r of list) store.set(key(r), await fetch(r)) },
  }
}
globalThis.self = { addEventListener: (type, fn) => { handlers[type] = fn }, location: new URL('https://app.example/'), skipWaiting: () => {}, clients: { claim: async () => {} } }
globalThis.caches = { open: async (name) => cacheFor(name), keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) }
await import(pathToFileURL(path.join(frontend, 'public', 'sw.js')).href)

const html = (body) => new Response(body, { status: 200, headers: { 'content-type': 'text/html' } })
const ask = (url, mode = 'navigate') => new Promise((resolve) => handlers.fetch({ request: { method: 'GET', url, mode }, respondWith: (p) => resolve(p) }))

// 1. The app was installed and is saved.
globalThis.fetch = async (r) => (key(r).endsWith('/') ? html('<div id="root">THE APP</div>') : new Response('x', { status: 200 }))
await caches.open('syriabnb-shell-v2').then((c) => c.put('/', html('<div id="root">THE APP</div>')))

// 2. Someone opens /manifest.json in a tab while online.
globalThis.fetch = async () => new Response('{"name":"SYRIAbnb demo"}', { status: 200, headers: { 'content-type': 'application/json' } })
await (await ask('https://app.example/manifest.json'))

// 3. Later, no network: the person opens the app.
globalThis.fetch = async () => { throw new TypeError('offline') }
const shown = await (await ask('https://app.example/')).text()
console.log('offline start shows:', JSON.stringify(shown))

// 4. And on a line so slow that fetch never answers, is the saved copy used?
await caches.open('syriabnb-shell-v2').then((c) => c.put('/', html('<div id="root">THE APP</div>')))
globalThis.fetch = () => new Promise(() => {})
const waited = await Promise.race([ask('https://app.example/').then(() => 'answered'), new Promise((r) => setTimeout(() => r('still waiting after 300 ms (the saved copy is not used)'), 300))])
console.log('very slow network:', waited)

const bad = !shown.includes('THE APP')
console.log(bad ? 'FAIL: the saved app was replaced by a file that is not the app' : 'PASS')
process.exit(bad ? 1 : 0)
