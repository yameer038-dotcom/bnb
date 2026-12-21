// The static demo imitates the server in the browser. Its rules must be the server's (prices, limits, search), so they
// are tested here with the same inputs as the backend tests. demo.js reads Vite's import.meta.env, which Node does not
// have: the file is copied with those two values filled in.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isoInDays, syriaToday } from './syriaDate.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const dataFolder = path.join(here, '..', 'public', 'demo-data')
// The demo data is generated (tools/build_demo_data.py) and not in git: without it these tests are skipped, not failed.
const skip = !fs.existsSync(path.join(dataFolder, 'meta.json')) && 'demo data not generated here'

globalThis.fetch = async (url) => {
  const name = String(url).split('/demo-data/')[1]
  const body = fs.readFileSync(path.join(dataFolder, name), 'utf8')
  return { json: async () => JSON.parse(body) }
}

async function loadDemo() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-test-'))
  fs.copyFileSync(path.join(here, 'syriaDate.js'), path.join(folder, 'syriaDate.js'))
  const source = fs.readFileSync(path.join(here, 'demo.js'), 'utf8')
    .replace(/import\.meta\.env\.VITE_DEMO/g, '"1"').replace(/import\.meta\.env\.BASE_URL/g, '"/"')
  const file = path.join(folder, 'demo.mjs')
  fs.writeFileSync(file, source)
  return import(pathToFileURL(file).href)
}

const demo = await loadDemo()
const get = (route) => demo.demoRequest(route, { method: 'GET' })
const post = (route, body) => demo.demoRequest(route, { method: 'POST', body: JSON.stringify(body) })
const code = async (promise) => promise.then(() => 'accepted', (e) => e.message)

test('the search text names a city, like the server: "Latakia" gives Latakia, nonsense gives nothing', { skip }, async () => {
  const all = await get('/places')
  const latakia = await get('/places?q=Latakia')
  assert.ok(latakia.length > 0 && latakia.length < all.length)
  assert.ok(latakia.every((p) => p.city === 'latakia'))
  assert.deepEqual(await get('/places?q=zzzzzz'), [])
})

test('a stay of more than 90 nights, or more than 730 days ahead, is refused like on the server', { skip }, async () => {
  const [place] = await get('/places')
  const start = isoInDays(10)
  const stay = (nights, from = start) => ({ place_id: place.id, kind: 'night', check_in: from, check_out: isoInDays(nights, from), guests: 1 })
  assert.equal(await code(post('/quotes', stay(120))), 'stay_too_long')
  assert.equal(await code(post('/quotes', stay(2, isoInDays(800)))), 'too_far_ahead')
  assert.equal(await code(post('/quotes', { ...stay(2), check_in: isoInDays(-3), check_out: isoInDays(-1) })), 'past_date')
})

test('a trip plan of more than 30 nights is refused', { skip }, async () => {
  const plan = (nights) => get(`/trip-plan?${new URLSearchParams({ city: 'damascus', start: isoInDays(10), end: isoInDays(10 + nights), guests: '2' })}`)
  assert.equal(await code(plan(40)), 'bad_dates')
  assert.notEqual(await code(plan(5)), 'bad_dates')
})

test('events from a far start date still show their dates (120 days from the chosen start)', { skip }, async () => {
  const far = isoInDays(200)
  const events = await get(`/events?start=${far}`)
  assert.ok(events.length > 0)
  assert.ok(events.every((e) => e.upcoming.every((u) => u.date >= far)))
})

test('"today" is Syria\'s date', { skip }, async () => {
  const events = await get('/events')
  assert.ok(events.every((e) => e.upcoming.every((u) => u.date >= syriaToday())))
})
