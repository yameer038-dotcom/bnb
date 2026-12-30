import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'

// A browser that blocks site data throws when window.localStorage is read, not only when it is used.
const NAMES = ['localStorage', 'sessionStorage']
const before = NAMES.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))

beforeEach(() => NAMES.forEach((name) => Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error('SecurityError') } })))
afterEach(() => NAMES.forEach((name, i) => (before[i] ? Object.defineProperty(globalThis, name, before[i]) : delete globalThis[name])))

test('the side is still known until the page is reloaded', async () => {
  const { readSide, saveSide, sideOf } = await import('./platform.js')
  assert.equal(readSide(), null)
  assert.equal(sideOf('medical'), 'medical')
  assert.equal(sideOf('place'), 'medical')
  saveSide('traverse')
  assert.equal(readSide(), 'traverse')
})

test('the data saver loads, switched off', async () => {
  const { isDataSaver, setDataSaver } = await import('./dataSaver.js')
  assert.equal(isDataSaver(), false)
  setDataSaver(true)
  assert.equal(isDataSaver(), true)
})

test('forms and signing out work', async () => {
  const { clearDraft, loadDraft, saveDraft } = await import('./drafts.js')
  const { clearPrivateData } = await import('./privacy.js')
  assert.deepEqual(loadDraft('x', { a: 1 }), { a: 1 })
  assert.doesNotThrow(() => { saveDraft('x', { a: 2 }); clearDraft('x'); clearPrivateData() })
})
