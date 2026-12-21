// FE4-07: the static demo (demo.js) skips three date rules the real server enforces:
//   - a stay is at most 90 nights (stay_too_long)                        main.py refuse_unreasonable_dates
//   - nothing is booked more than 730 days ahead (too_far_ahead)         booking_rules.refuse_too_far
//   - a trip plan is at most 30 nights (bad_dates)                       trips.py plan_trip; demo allows 60 (too_long)
// So the demo shows prices and plans for trips the real app refuses.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadDemo, isoPlus } from './_fe4_demo.mjs'

const { demoRequest } = await loadDemo()
const places = await demoRequest('/places')
const drivers = await demoRequest('/transport')
const cars = await demoRequest('/cars')
const place = places.find((p) => p.max_guests >= 2)
const driver = drivers.find((d) => d.in_city_price)
const car = cars[0]

const tryDemo = async (call) => { try { const r = await call(); return `accepted (${JSON.stringify(r).slice(0, 60)}…)` } catch (e) { return e.message } }
const demo = {
  stay_120_nights: await tryDemo(() => demoRequest('/quotes', { method: 'POST', body: JSON.stringify({ place_id: place.id, check_in: isoPlus(10), check_out: isoPlus(130), guests: 2 }) })),
  start_800_days_ahead: await tryDemo(() => demoRequest('/cars/quote', { method: 'POST', body: JSON.stringify({ car_id: car.id, start: isoPlus(800), end: isoPlus(803) }) })),
  trip_plan_40_nights: await tryDemo(() => demoRequest(`/trip-plan?city=damascus&start=${isoPlus(10)}&end=${isoPlus(50)}`)),
}

const python = process.env.PYTHON || 'C:/Users/yamee/OneDrive/Documents/GitHub/bnb/backend/.venv/Scripts/python.exe'
const here = path.dirname(fileURLToPath(import.meta.url))
const run = spawnSync(python, [path.join(here, 'FE4-07-server.py')], { encoding: 'utf8' })
if (run.status !== 0) { console.log(run.stderr); process.exit(2) }
const server = JSON.parse(run.stdout.trim().split('\n').pop())

let bad = 0
for (const key of Object.keys(server)) {
  const same = demo[key].startsWith('accepted') === (server[key] === 'accepted')
  if (!same) bad += 1
  console.log(`${key.padEnd(22)} server: ${String(server[key]).padEnd(16)} demo: ${demo[key]}`)
}
console.log(bad ? `FAIL: demo and server disagree on ${bad} of 3` : 'PASS')
process.exit(bad ? 1 : 0)
