import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isWeekend, monthGrid, nightsBetween, weekday } from './monthGrid.js'

test('January 2027 starts on a Friday', () => {
  assert.equal(weekday('2027-01-01'), 5)
  assert.equal(isWeekend('2027-01-01'), true)
  assert.equal(isWeekend('2027-01-03'), false)
})

test('rows of seven, with empty cells before the 1st', () => {
  const sunday = monthGrid('2027-01')
  assert.equal(sunday.length, 6)
  assert.ok(sunday.every((row) => row.length === 7))
  assert.deepEqual(sunday[0].slice(0, 5), [null, null, null, null, null])
  assert.equal(sunday[0][5].day, 1)
  const saturday = monthGrid('2027-01', { weekStart: 6 })
  assert.equal(saturday[0][6].day, 1)
  assert.equal(saturday.flat().filter(Boolean).length, 31)
})

test('a stay marks its first and last days and the nights between', () => {
  const cells = monthGrid('2027-01', { checkIn: '2027-01-03', checkOut: '2027-01-06', booked: ['2027-01-14'], today: '2027-01-02' }).flat().filter(Boolean)
  const byDay = (d) => cells.find((c) => c.day === d)
  assert.equal(byDay(3).start, true)
  assert.equal(byDay(6).end, true)
  assert.equal(byDay(4).inRange && byDay(5).inRange, true)
  assert.equal(byDay(7).inRange, false)
  assert.equal(byDay(14).booked, true)
  assert.equal(byDay(1).past, true)
  assert.equal(byDay(2).past, false)
})

test('nights between two dates, across a month end', () => {
  assert.equal(nightsBetween('2027-01-03', '2027-01-06'), 3)
  assert.equal(nightsBetween('2026-12-30', '2027-01-02'), 3)
  assert.equal(nightsBetween('2027-01-06', '2027-01-03'), 0)
  assert.equal(nightsBetween('2027-01-03', ''), 0)
})

test('February in a leap year has 29 days', () => {
  assert.equal(monthGrid('2028-02').flat().filter(Boolean).length, 29)
})
