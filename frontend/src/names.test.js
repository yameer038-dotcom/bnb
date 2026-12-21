import test from 'node:test'
import assert from 'node:assert/strict'
import { firstName, initials } from './names.js'

test('a first name stays alone', () => {
  assert.equal(firstName('Layla Haddad'), 'Layla')
  assert.equal(firstName('  Maher '), 'Maher')
  assert.equal(firstName(''), '')
  assert.equal(firstName(undefined), '')
})

test('Um / Abu / Abd keep the name that follows (they are not names on their own)', () => {
  assert.equal(firstName('أم خالد'), 'أم خالد')
  assert.equal(firstName('أبو سامر العلي'), 'أبو سامر')
  assert.equal(firstName('Um Khaled'), 'Um Khaled')
  assert.equal(firstName('abu samer'), 'abu samer')
  assert.equal(firstName('Abdul Rahman Said'), 'Abdul Rahman')
})

test('a bracketed note is left out', () => {
  assert.equal(firstName('Hiba (host)'), 'Hiba')
})

test('initials are whole characters, never half an emoji', () => {
  assert.equal(initials('😀 Sam'), '😀S')
  assert.equal(initials('Um Khaled (guest)'), 'UK')
  assert.equal(initials(''), '?')
  assert.equal(initials('layla'), 'L')
})

test('a missing name is an empty name, not an error', () => {
  assert.equal(firstName(null), '')
  assert.equal(initials(null), '?')
})
