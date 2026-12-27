import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PLATFORMS, platformFor, platformHref } from './platform.js'

test('pages fall into the three platforms', () => {
  assert.equal(platformFor(''), 'traverse')
  assert.equal(platformFor('browse'), 'traverse')
  assert.equal(platformFor('place'), 'traverse')
  assert.equal(platformFor('medical'), 'medical')
  assert.equal(platformFor('medical-doctor'), 'medical')
  assert.equal(platformFor('medical-invite'), 'medical')
  assert.equal(platformFor('hosting', { hosting: true }), 'hostlers')
  assert.equal(platformFor('messages', { hosting: true }), 'hostlers')
})

test('the medical admin is an admin page, not the medical platform', () => {
  assert.equal(platformFor('medical-admin'), 'traverse')
})

test('the hosting switch sends each kind of person to the right place', () => {
  assert.equal(platformHref('hostlers', null), '#/signup?as=host')
  assert.equal(platformHref('hostlers', { role: 'guest' }), '#/become-host')
  assert.equal(platformHref('hostlers', { role: 'host' }), '#/hosting')
  assert.equal(platformHref('traverse', { role: 'host' }), '#/')
  assert.equal(platformHref('medical', null), '#/medical')
})

test('there are exactly three platforms', () => {
  assert.deepEqual(PLATFORMS, ['traverse', 'hostlers', 'medical'])
})
