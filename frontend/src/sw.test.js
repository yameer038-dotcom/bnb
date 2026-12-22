// The service worker (public/sw.js) run in Node with a fake cache: it keeps the app so it can start offline. It must keep the
// real page only (FE4-09), not wait for ever on a slow line, and not keep the files of old deploys for ever.
import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const handlers = {}
const stores = new Map()
const key = (r) => new URL(typeof r === 'string' ? r : r.url, 'https://app.example').href
const cacheFor = (name) => {
  if (!stores.has(name)) stores.set(name, new Map())
  const store = stores.get(name)
  return {
    match: async (r) => store.get(key(r))?.clone(),
    put: async (r, response) => { store.set(key(r), response) },
    add: async (r) => { store.set(key(r), await globalThis.fetch(r)) },
    addAll: async (list) => { for (const r of list) store.set(key(r), await globalThis.fetch(r)) },
    keys: async () => [...store.keys()].map((url) => ({ url })),
    delete: async (r) => store.delete(key(r)),
  }
}
globalThis.self = { addEventListener: (type, fn) => { handlers[type] = fn }, location: new URL('https://app.example/'), skipWaiting: () => {}, clients: { claim: async () => {} } }
globalThis.caches = { open: async (name) => cacheFor(name), keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) }
await import(pathToFileURL(path.join(here, '..', 'public', 'sw.js')).href)

const html = (body) => new Response(body, { status: 200, headers: { 'content-type': 'text/html' } })
const ask = (url, mode = 'navigate') => new Promise((resolve) => handlers.fetch({ request: { method: 'GET', url, mode }, respondWith: (p) => resolve(p) }))
const saved = () => caches.open('syriabnb-shell-v2')

test('a file opened in a tab does not replace the saved app', async () => {
  await (await saved()).put('/', html('<div id="root">THE APP</div>'))
  globalThis.fetch = async () => new Response('{"name":"SYRIAbnb demo"}', { status: 200, headers: { 'content-type': 'application/json' } })
  await (await ask('https://app.example/manifest.json'))
  globalThis.fetch = async () => { throw new TypeError('offline') }
  assert.match(await (await ask('https://app.example/')).text(), /THE APP/)
})

test('on a very slow line the saved copy opens after a few seconds', async () => {
  await (await saved()).put('/', html('<div id="root">THE APP</div>'))
  globalThis.fetch = () => new Promise(() => {})  // never answers
  const text = await Promise.race([(await ask('https://app.example/')).text(), new Promise((resolve) => setTimeout(() => resolve('too slow'), 6000))])
  assert.match(text, /THE APP/)
})

test('installing a new version drops the built files the new page no longer uses', async () => {
  const cache = await saved()
  await cache.put('/assets/old-aaaa.js', new Response('old', { status: 200 }))
  await cache.put('/assets/kept-bbbb.js', new Response('kept', { status: 200 }))
  globalThis.fetch = async (r) => {
    const url = key(r)
    if (url.endsWith('/')) return html('<script src="/assets/kept-bbbb.js"></script><link href="/assets/new-cccc.css" rel="stylesheet">')
    return new Response('body', { status: 200, headers: { 'content-type': 'text/javascript' } })
  }
  let done
  handlers.install({ waitUntil: (p) => { done = p } })
  await done
  const urls = (await cache.keys()).map((r) => new URL(r.url).pathname)
  assert.ok(urls.includes('/assets/kept-bbbb.js') && urls.includes('/assets/new-cccc.css'))
  assert.ok(!urls.includes('/assets/old-aaaa.js'))
})
