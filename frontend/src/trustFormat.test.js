import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cancelDates, dateText, freeCancellation, monthYear, timeText } from './trustFormat.js'

test('Arabic uses Syrian month names and Arabic-Indic digits', () => {
  assert.equal(dateText('2027-01-03', 'ar'), '3 كانون الثاني')
  assert.equal(monthYear('2026-11-20', 'ar'), 'تشرين الثاني 2026')
  assert.equal(dateText('2027-01-03', 'en'), 'Jan 3')
})

test('times are written the way people say them', () => {
  assert.equal(timeText('14:00', 'en'), '2:00 pm')
  assert.equal(timeText('12:00', 'en'), '12:00 noon')
  assert.equal(timeText('14:00', 'ar'), '2:00 ظهراً')
  assert.equal(timeText('23:00', 'ar'), '11:00 ليلاً')
  assert.equal(timeText('14:00', 'de'), '14:00 Uhr')
})

test('cancellation dates follow the rule', () => {
  assert.deepEqual(cancelDates('moderate', '2027-01-08'), { rule: 'moderate', freeUntil: '2027-01-03', halfUntil: '2027-01-08' })
  assert.deepEqual(cancelDates('firm', '2027-01-20'), { rule: 'firm', freeUntil: '2027-01-06', halfUntil: '2027-01-13' })
  assert.equal(cancelDates(null, '2027-01-08').rule, 'moderate')
})

test('the card shows free cancellation only while it is possible', () => {
  assert.equal(freeCancellation('moderate', '2027-01-08', '2027-01-03'), true)
  assert.equal(freeCancellation('moderate', '2027-01-08', '2027-01-04'), false)
  assert.equal(freeCancellation('firm', null, '2027-01-01'), false)
  assert.equal(freeCancellation('flexible', null, '2027-01-01'), true)
})

test('a call time is shown in Damascus time, whatever the browser\'s time zone is (FE3-04)', async () => {
  const { dateText } = await import('./trustFormat.js')
  assert.equal(dateText('2027-01-12T07:00:00Z', 'en', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Damascus' }), '10:00 AM')
})
