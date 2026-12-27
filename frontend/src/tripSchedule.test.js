import assert from 'node:assert/strict'
import { test } from 'node:test'
import { routePoints, schedule } from './tripSchedule.js'

const EXAMPLE = [
  { kind: 'stay', city: 'tartus', nights: 2 },
  { kind: 'ride', from_place: 'tartus', to_place: 'aleppo' },
  { kind: 'stay', city: 'aleppo', nights: 3 },
  { kind: 'ride', from_place: 'aleppo', to_place: 'airport_damascus' },
]

test('stays follow each other and rides leave on check-out day', () => {
  const { legs, end } = schedule(EXAMPLE, '2027-01-08')
  assert.deepEqual([legs[0].check_in, legs[0].check_out], ['2027-01-08', '2027-01-10'])
  assert.equal(legs[1].date, '2027-01-10')
  assert.deepEqual([legs[2].check_in, legs[2].check_out], ['2027-01-10', '2027-01-13'])
  assert.equal(legs[3].date, '2027-01-13')
  assert.equal(end, '2027-01-13')
})

test('a car and a guide fall inside the stay in their city', () => {
  const { legs } = schedule([
    { kind: 'stay', city: 'latakia', nights: 4 },
    { kind: 'car', city: 'latakia', days: 2 },
    { kind: 'guide', city: 'latakia', length: 'full' },
  ], '2027-03-01')
  assert.deepEqual([legs[1].start, legs[1].end], ['2027-03-01', '2027-03-03'])
  assert.equal(legs[2].date, '2027-03-02')
})

test('a car asked for before its stay belongs to that stay', () => {
  const { legs } = schedule([{ kind: 'car', city: 'homs', days: 1 }, { kind: 'stay', city: 'homs', nights: 2 }], '2027-03-01')
  assert.equal(legs[0].start, '2027-03-01')
  assert.equal(legs[1].check_in, '2027-03-01')
})

test('a long trip across many cities keeps going', () => {
  const cities = ['damascus', 'homs', 'hama', 'aleppo', 'latakia', 'tartus', 'palmyra', 'damascus', 'hama', 'aleppo', 'homs']
  const legs = cities.flatMap((city, i) => [{ kind: 'stay', city, nights: 1 }, ...(i < cities.length - 1 ? [{ kind: 'ride', from_place: city, to_place: cities[i + 1] }] : [])])
  const { end } = schedule(legs, '2027-05-30')
  assert.equal(end, '2027-06-10')
  assert.equal(routePoints(legs).length, 11)
})

test('the same dates as the trip agents on the server (backend/tests/test_trip_agents.py)', async () => {
  const { readFileSync } = await import('node:fs')
  for (const c of JSON.parse(readFileSync(new URL('./tripSchedule.cases.json', import.meta.url)))) {
    const out = schedule(c.legs, c.start)
    assert.deepEqual(out.legs.map((leg, i) => Object.fromEntries(Object.keys(c.dates[i]).map((k) => [k, leg[k]]))), c.dates)
  }
})
