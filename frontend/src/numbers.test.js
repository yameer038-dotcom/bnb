import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clampWhole } from './numbers.js'

test('a number stays inside its limits and is whole', () => {
  assert.equal(clampWhole('-3', 1, 30), 1)
  assert.equal(clampWhole('45', 1, 30), 30)
  assert.equal(clampWhole('2.5', 1, 30), 2)
  assert.equal(clampWhole('', 1, 30), 1)
  assert.equal(clampWhole('abc', 1, 30), 1)
  assert.equal(clampWhole('7', 1, 30), 7)
})
