import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// homeSearch.js imports a JSON file, which plain node needs spelled out: copied, as homeSearch.test.js does.
const here = path.dirname(fileURLToPath(import.meta.url))
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'))
for (const name of ['homeSearch.js', 'planAnything.js', 'specialties.js', 'treatmentWords.json']) {
  const code = fs.readFileSync(path.join(here, name), 'utf8').replace("from './treatmentWords.json'", "from './treatmentWords.json' with { type: 'json' }")
  fs.writeFileSync(path.join(dir, name), code)
}
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}')
const { detect, legsFrom } = await import(pathToFileURL(path.join(dir, 'planAnything.js')))

const meta = { cities: { damascus: { name: { en: 'Damascus', ar: 'دمشق' } }, latakia: { name: { en: 'Latakia', ar: 'اللاذقية' } } }, types: {}, aliases: { cities: {}, types: {} } }
const on = (text) => Object.entries(detect(text, meta).wanted).filter(([, v]) => v).map(([k]) => k)

test('one need switches on only what it asks for', () => {
  assert.deepEqual(on('I want to go to a party'), ['event'])
  assert.deepEqual(on('a birthday party'), ['event', 'table'])
  assert.deepEqual(on('بدي حفلة عيد ميلاد'), ['event', 'table'])
  assert.deepEqual(on('بدي روح على حفلة'), ['event'])
  assert.deepEqual(on('rent a car in Damascus'), ['car'])
  assert.deepEqual(on('I want to rent'), ['stay', 'car'])
  assert.deepEqual(on('a table for dinner'), ['table'])
  assert.deepEqual(on('I need a guide'), ['guide'])
  assert.deepEqual(on('taxi from the airport'), ['ride'])
  assert.deepEqual(on('dental implants'), ['medical'])
  assert.deepEqual(on('xyz'), [])
})

test('a whole trip switches on everything but the car and the clinic', () => {
  const found = detect('a family holiday in Latakia, 4 people, 3 nights', meta)
  assert.deepEqual(Object.keys(found.wanted).filter((k) => found.wanted[k]), ['stay', 'ride', 'guide', 'event', 'table'])
  assert.deepEqual([found.city, found.people, found.nights], ['latakia', 4, 3])
})

test('numbers said in words count', () => {
  const counted = (text) => { const found = detect(text, meta); return [found.people, found.nights] }
  assert.deepEqual(counted('بدي حفلة عيد ميلاد بالشام لعشرين شخص'), [20, 0])
  assert.deepEqual(counted('شاليه تلات ليالي لستة أشخاص'), [6, 3])
  assert.deepEqual(counted('a house for four nights, ten people'), [10, 4])
  assert.deepEqual(counted('المستشفى يوم الأحد'), [0, 0])
})

test('the steps follow the switches', () => {
  const wanted = { stay: true, ride: true, car: false, guide: false, event: true, table: false }
  assert.deepEqual(legsFrom({ wanted, city: 'latakia', nights: 2, airport: 'damascus' }).map((l) => l.kind), ['ride', 'stay', 'event'])
  const party = legsFrom({ wanted: { event: true, table: true }, city: 'damascus', nights: 7, airport: '' })
  assert.deepEqual(party.map((l) => [l.kind, l.days]), [['event', 7], ['table', 7]])
  assert.deepEqual(legsFrom({ wanted: {}, city: 'damascus', nights: 1, airport: '' }), [])
})
