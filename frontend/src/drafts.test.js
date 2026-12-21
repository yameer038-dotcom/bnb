import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearAllDrafts, clearDraft, loadDraft, saveDraft } from './drafts.js'

const store = () => {
  const data = new Map()
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k),
    key: (i) => [...data.keys()][i] ?? null, get length() { return data.size },
  }
}

test('a draft comes back after a reload, and is gone once cleared', () => {
  const session = store()
  saveDraft('booking:p1', { name: 'Lina', phone: '0933' }, session)
  assert.deepEqual(loadDraft('booking:p1', { name: '', phone: '' }, session), { name: 'Lina', phone: '0933' })
  clearDraft('booking:p1', session)
  assert.deepEqual(loadDraft('booking:p1', { name: '', phone: '' }, session), { name: '', phone: '' })
})

test('a draft from an older form keeps the fields the form has now', () => {
  const session = store()
  saveDraft('f', { name: 'Lina' }, session)
  assert.deepEqual(loadDraft('f', { name: '', phone: '', city: '' }, session), { name: 'Lina', phone: '', city: '' })
})

test('plain text drafts work, and a broken or blocked store gives the fallback', () => {
  const session = store()
  saveDraft('tx', '40512', session)
  assert.equal(loadDraft('tx', '', session), '40512')
  session.setItem('draft:bad', '{not json')
  assert.equal(loadDraft('bad', 'x', session), 'x')
  const blocked = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } }
  assert.equal(loadDraft('tx', 'fallback', blocked), 'fallback')
  assert.doesNotThrow(() => saveDraft('tx', 'v', blocked))
})

test('clearAllDrafts removes every draft and nothing else', () => {
  const session = store()
  saveDraft('a', 1, session); saveDraft('b', 2, session); session.setItem('side', 'hosting')
  clearAllDrafts(session)
  assert.equal(session.getItem('draft:a'), null)
  assert.equal(session.getItem('draft:b'), null)
  assert.equal(session.getItem('side'), 'hosting')
})
