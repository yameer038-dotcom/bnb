import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sypAmount, sypRate } from './price.js'

// The rate the server sends is always in new pounds (backend features/exchange_rate.py): nothing is converted here.
test('pounds are grouped and rounded to whole pounds', () => {
  assert.equal(sypAmount(45, 148, 'en'), '6,660')
  assert.equal(sypAmount(13.5, 148.5, 'en'), '2,005') // 2004.75
  assert.equal(sypAmount(45, 148, 'de'), '6.660')
  assert.equal(sypAmount(1, 148.5, 'en'), '149')
  assert.equal(sypAmount(0, 148, 'en'), '0')
})

test('the rate itself keeps its decimals', () => {
  assert.equal(sypRate(148.5, 'en'), '148.5')
  assert.equal(sypRate(148, 'en'), '148')
  assert.equal(sypRate(148.25, 'de'), '148,25')
  assert.equal(sypRate(null, 'en'), null)
})

test('Arabic keeps Western digits with grouping', () => {
  assert.match(sypAmount(45, 148, 'ar'), /^6.660$/)
})

test('no rate, no pounds', () => {
  assert.equal(sypAmount(45, null), null)
  assert.equal(sypAmount(45, 0), null)
  assert.equal(sypAmount(null, 148), null)
})

test('other currencies beside the dollar', async () => {
  const { otherAmount } = await import('./price.js')
  assert.equal(otherAmount(45, 'eur', 0.92, 'en'), '€41.4')
  assert.equal(otherAmount(45, 'try', 34.5, 'en').replace(/\s/g, ' '), 'TRY 1,553')
  assert.equal(otherAmount(45, 'syp', 150, 'en'), '6,750')
  assert.equal(otherAmount(45, 'aed', null, 'en'), null)
  assert.equal(otherAmount(45, 'none', 1, 'en'), null)
  assert.match(otherAmount(10, 'sar', 3.75, 'ar'), /37\.5/)  // Western digits in Arabic too
})
