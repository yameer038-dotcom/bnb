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
