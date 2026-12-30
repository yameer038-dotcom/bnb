import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'

// Node wants `with { type: 'json' }` for a JSON import and Vite does not: the module is tested with the words written into it.
const here = import.meta.dirname
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'home-search-'))
const code = fs.readFileSync(path.join(here, 'homeSearch.js'), 'utf8')
  .replace("import words from './treatmentWords.json'", `const words = ${fs.readFileSync(path.join(here, 'treatmentWords.json'), 'utf8')}`)
fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}')
fs.writeFileSync(path.join(dir, 'homeSearch.js'), code)
fs.copyFileSync(path.join(here, 'specialties.js'), path.join(dir, 'specialties.js'))
const { clinicsFor, travelResults, treatmentIn, understand } = await import(pathToFileURL(path.join(dir, 'homeSearch.js')))

const meta = {
  cities: { damascus: { name: { en: 'Damascus', ar: 'دمشق' } }, latakia: { name: { en: 'Latakia', ar: 'اللاذقية' } }, hama: { name: { en: 'Hama', ar: 'حماة' } } },
  types: { sea: { name: { en: 'Sea', ar: 'بحر' } }, farm: { name: { en: 'Farm', ar: 'مزرعة' } } },
  aliases: { cities: { damascus: ['sham', 'الشام'] }, types: { sea: ['beach'] } },
}

test('a treatment opens the medical side, also while the word is still being typed and in Arabic', () => {
  const u = understand('veneers in damascus', meta)
  assert.deepEqual([u.side, u.procedure, u.specialty, u.city], ['medical', 'dental_veneers', 'dental', 'damascus'])
  assert.equal(understand('venee', meta).procedure, 'dental_veneers')
  assert.equal(understand('زراعة الأسنان بالشام', meta).procedure, 'dental_implants')
  assert.equal(understand('زراعة الأسنان بالشام', meta).city, 'damascus')
  assert.equal(treatmentIn('hair implants'), 'hair_transplant')
})

test('a complaint opens the medical side but names no treatment', () => {
  const u = understand('my tooth hurts', meta)
  assert.deepEqual([u.side, u.procedure, u.specialty], ['medical', '', 'dental'])
})

test('places, services and stays near a clinic open the travel side', () => {
  const beach = understand('a beach week in Latakia', meta)
  assert.deepEqual([beach.side, beach.type, beach.city], ['traverse', 'sea', 'latakia'])
  assert.equal(travelResults(beach)[0].href, '#/browse?city=latakia&type=sea')
  assert.equal(understand('a flat near a dental clinic', meta).side, 'traverse')
  assert.equal(travelResults(understand('taxi from damascus airport', meta))[0].href, '#/transport?start=airport_damascus&end=damascus')
  assert.equal(travelResults(understand('taxi in hama', meta))[0].href, '#/transport')
  assert.equal(understand('car', meta).service, 'car_rental')
  const ride = (words) => travelResults(understand(words, meta))[0].href
  assert.equal(ride('taxi to damascus airport'), '#/transport?start=damascus&end=airport_damascus')
  assert.equal(ride('taxi to the airport from damascus'), '#/transport?start=damascus&end=airport_damascus')
  assert.equal(ride('taxi in damascus'), '#/transport', 'no way was said')
  assert.equal(ride('taxi from damascus airport to latakia'), '#/transport', 'two cities: not guessed')
  assert.equal(ride('تاكسي من مطار دمشق'), '#/transport?start=airport_damascus&end=damascus')
  assert.equal(ride('تاكسي على مطار دمشق'), '#/transport?start=damascus&end=airport_damascus')
  assert.equal(ride('تاكسي للمطار دمشق'), '#/transport?start=damascus&end=airport_damascus')
  assert.equal(ride('hotel'), '#/browse?all=1', 'every place, not the last search')
  assert.equal(understand('carpet', meta).side, null)
  assert.equal(understand('xyz', meta).side, null)
})

test('the clinics of the city, and how many are elsewhere', () => {
  const clinics = [
    { id: 'a', city: 'damascus', procedures: [{ key: 'dental_veneers', price: 900, nights: 7 }, { key: 'lasik', price: 1, nights: 1 }] },
    { id: 'b', city: 'latakia', procedures: [{ key: 'dental_veneers', price: 850, nights: 7 }] },
  ]
  const found = clinicsFor(understand('veneers damascus', meta), clinics)
  assert.deepEqual([found.here.length, found.elsewhere, found.from, found.nights], [1, 1, 900, 7])
  assert.equal(clinicsFor(understand('veneers hama', meta), clinics).here.length, 0)
})
