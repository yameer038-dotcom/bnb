import assert from 'node:assert/strict'
import { test } from 'node:test'
import { busiestCity, comingWeekend } from './weekend.js'

test('the weekend is the next Friday for two nights, also across a year', () => {
  assert.deepEqual(comingWeekend('2026-12-27'), { check_in: '2027-01-01', check_out: '2027-01-03' })  // a Sunday
  assert.deepEqual(comingWeekend('2027-01-01'), { check_in: '2027-01-01', check_out: '2027-01-03' })  // that Friday
  assert.deepEqual(comingWeekend('2027-01-02'), { check_in: '2027-01-08', check_out: '2027-01-10' })  // Saturday: the next one
})

test('the city with the most free places is shown, Latakia first when equal, and nothing without places', () => {
  const at = (city, n) => Array.from({ length: n }, (_, i) => ({ id: `${city}${i}`, city }))
  assert.equal(busiestCity([...at('hama', 2), ...at('homs', 3)]).city, 'homs')
  assert.equal(busiestCity([...at('hama', 2), ...at('latakia', 2)]).city, 'latakia')
  assert.equal(busiestCity(at('hama', 9)).places.length, 4)
  assert.deepEqual(busiestCity([]), { city: '', places: [] })
})
