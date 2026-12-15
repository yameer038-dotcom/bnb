import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sypAmount } from './price.js'

test('pounds are grouped and rounded', () => {
  assert.equal(sypAmount(45, 15000, 'en'), '675,000')
  assert.equal(sypAmount(13.5, 14500.5, 'en'), '195,757')
  assert.equal(sypAmount(45, 15000, 'de'), '675.000')
})

test('Arabic keeps Western digits with grouping', () => {
  const text = sypAmount(45, 15000, 'ar')
  assert.match(text, /^675.000$/)
})

test('no rate, no pounds', () => {
  assert.equal(sypAmount(45, null), null)
  assert.equal(sypAmount(null, 15000), null)
})

test('other currencies beside the dollar', async () => {
  const { otherAmount } = await import('./price.js')
  assert.equal(otherAmount(45, 'eur', 0.92, 'en'), '€41.4')
  assert.equal(otherAmount(45, 'try', 34.5, 'en').replace(/\s/g, ' '), 'TRY 1,553')
  assert.equal(otherAmount(45, 'syp', 15000, 'en'), '675,000')
  assert.equal(otherAmount(45, 'aed', null, 'en'), null)
  assert.equal(otherAmount(45, 'none', 1, 'en'), null)
  assert.match(otherAmount(10, 'sar', 3.75, 'ar'), /37\.5/)  // Western digits in Arabic too
})
