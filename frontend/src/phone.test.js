import assert from 'node:assert/strict'
import { test } from 'node:test'
import { waDigits } from './phone.js'

// The same table is in backend/tests/test_bug_fixes.py (test_phone_numbers...): the server and the browser must agree.
export const CASES = [
  ['+963 933 123 456', '963933123456'],
  ['00963933123456', '963933123456'],
  ['0933123456', '963933123456'], // a Syrian mobile written the Syrian way
  ['٠٩٣٣١٢٣٤٥٦', '963933123456'], // Arabic-keyboard digits
  ['+49 176 1234567', '491761234567'],
  ['0049 176 1234567', '491761234567'],
  ['0176 1234567', null], // German: must NOT become +963176…
  ['01761234567', null],
  ['030 1234567', null], // a landline of another country
  ['06 12 34 56 78', null], // French
  ['0912345678901', null], // too long for a Syrian mobile
  ['12345', null], // too short to be a number
  ['', null],
  [null, null],
]

test('a number is international digits, or nothing when the country is unclear', () => {
  for (const [input, expected] of CASES) assert.equal(waDigits(input), expected, String(input))
})
