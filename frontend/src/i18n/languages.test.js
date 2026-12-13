import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LANGUAGES, localized, pickLang } from './languages.js'

// Every key and list position, such as "errors.bad_dates" or "how.2".
const keys = (value, prefix = '') =>
  typeof value === 'string'
    ? [prefix]
    : Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key))

test('every language has the same texts, none empty', () => {
  const expected = keys(LANGUAGES.en.strings).sort()
  for (const [code, { strings }] of Object.entries(LANGUAGES)) {
    assert.deepEqual(keys(strings).sort(), expected, code)
    for (const path of expected) {
      const text = path.split('.').reduce((node, key) => node[key], strings)
      assert.ok(text.trim(), `${code}: ${path}`)
    }
  }
})

test('picks the saved language, then the browser language, then Arabic', () => {
  assert.equal(pickLang('de', ['fr-FR']), 'de')
  assert.equal(pickLang(null, ['es-ES', 'fr-CA', 'en-US']), 'fr')
  assert.equal(pickLang('xx', ['zh-CN']), 'ar')
})

test('listing text falls back when a language is missing', () => {
  assert.equal(localized({ en: 'House', ar: 'بيت' }, 'fr'), 'House')
  assert.equal(localized({ ar: 'بيت' }, 'de'), 'بيت')
  assert.equal(localized({ en: '', ar: 'بيت' }, 'en'), 'بيت')
})
