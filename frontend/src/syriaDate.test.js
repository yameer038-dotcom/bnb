import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isoInDays, syriaDateOf } from './syriaDate.js'

test('the date is Syria\'s, whatever the browser\'s time zone is', () => {
  assert.equal(syriaDateOf(new Date('2027-01-05T21:30:00-05:00')), '2027-01-06')  // New York evening = next morning in Syria
  assert.equal(syriaDateOf(new Date('2027-01-05T20:59:00Z')), '2027-01-05')
  assert.equal(syriaDateOf(new Date('2027-01-05T21:00:00Z')), '2027-01-06')  // UTC+3: midnight in Damascus
})

test('days ahead cross month and year ends', () => {
  assert.equal(isoInDays(1, '2026-12-31'), '2027-01-01')
  assert.equal(isoInDays(30, '2027-01-30'), '2027-03-01')
  assert.equal(isoInDays(0, '2027-02-28'), '2027-02-28')
  assert.equal(isoInDays(-1, '2027-03-01'), '2027-02-28')
})
