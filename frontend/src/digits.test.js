import assert from 'node:assert/strict'
import { test } from 'node:test'
import { asciiDigits, onlyDigits } from './digits.js'

test('Arabic-Indic and Persian digits become 0-9', () => {
  assert.equal(asciiDigits('١٢٣٤٥٦'), '123456')
  assert.equal(asciiDigits('۱۲۳'), '123')
  assert.equal(asciiDigits('A٣b4'), 'A3b4')
})

test('a code field keeps only digits, from either keyboard', () => {
  assert.equal(onlyDigits('١٢٣ ٤٥٦'), '123456')
  assert.equal(onlyDigits('12a34'), '1234')
  assert.equal(onlyDigits(undefined), '')
})
