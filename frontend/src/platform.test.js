import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SIDES, SIDE_KEY, platformFor, readSide, sideOf } from './platform.js'
import { PRIVATE_LOCAL_KEYS } from './privacy.js'

const memory = () => {
  const kept = new Map()
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }
}

test('a traveller has two sides', () => assert.deepEqual(SIDES, ['traverse', 'medical']))

test('travel pages, medical pages and the hosting side have their own look', () => {
  assert.equal(platformFor(''), 'traverse')
  assert.equal(platformFor('cars'), 'traverse')
  for (const page of ['medical', 'medical-doctor', 'medical-invite']) assert.equal(platformFor(page), 'medical')
  assert.equal(platformFor('medical-admin'), 'traverse')
  assert.equal(platformFor('hosting', { hosting: true }), 'hostlers')
  assert.equal(platformFor('messages', { hosting: true, side: 'medical' }), 'hostlers')
})

test('a stay or a ride opened from the medical side stays on it; travel-only pages do not', () => {
  for (const page of ['place', 'book', 'browse', 'ride', 'transport', 'messages']) {
    assert.equal(platformFor(page, { side: 'medical' }), 'medical', page)
    assert.equal(platformFor(page, { side: 'traverse' }), 'traverse', page)
  }
  for (const page of ['cars', 'events', 'guides', 'family', 'medical-admin']) assert.equal(platformFor(page, { side: 'medical' }), 'traverse', page)
})

test('the pick is remembered, and only the two home pages change it', () => {
  const storage = memory()
  assert.equal(readSide(storage), null)
  assert.equal(sideOf('place', storage), 'traverse')
  assert.equal(readSide(storage), null, 'looking at a place is not a pick')
  assert.equal(sideOf('medical', storage), 'medical')
  assert.equal(sideOf('browse', storage), 'medical')
  assert.equal(sideOf('', storage), 'traverse')
  assert.equal(sideOf('browse', storage), 'traverse')
  storage.setItem(SIDE_KEY, 'nonsense')
  assert.equal(readSide(storage), null)
})

test('blocked storage does not break it', () => {
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(sideOf('medical', blocked), 'medical')
  assert.equal(sideOf('place', blocked), 'medical')
})

test('signing out forgets the side', () => assert.ok(PRIVATE_LOCAL_KEYS.includes(SIDE_KEY)))
