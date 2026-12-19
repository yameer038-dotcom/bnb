import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trapTarget } from './focusTrap.js'

const [a, b, c] = ['a', 'b', 'c']

test('Tab on the last control wraps to the first, Shift+Tab on the first to the last', () => {
  assert.equal(trapTarget([a, b, c], c, false), a)
  assert.equal(trapTarget([a, b, c], a, true), c)
})

test('Tab in the middle is left to the browser', () => {
  assert.equal(trapTarget([a, b, c], b, false), null)
  assert.equal(trapTarget([a, b, c], b, true), null)
})

test('focus that left the dialog is brought back, and an empty dialog is ignored', () => {
  assert.equal(trapTarget([a, b, c], 'outside', false), a)
  assert.equal(trapTarget([a, b, c], 'outside', true), c)
  assert.equal(trapTarget([], 'x', false), null)
})
