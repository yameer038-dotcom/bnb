import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearPrivateData } from './privacy.js'

const store = (entries) => {
  const data = new Map(Object.entries(entries))
  return { removeItem: (k) => data.delete(k), has: (k) => data.has(k) }
}

test('signing out removes relatives and the trip plan but keeps language and currency', () => {
  const local = store({ 'family-people': '[{"name":"Lina"}]', journey: '{}', lang: 'ar', currency: 'EUR' })
  const session = store({ 'assistant-ask': 'a flat for my mother', side: 'hosting' })
  clearPrivateData(local, session)
  assert.equal(local.has('family-people'), false)
  assert.equal(local.has('journey'), false)
  assert.equal(session.has('assistant-ask'), false)
  assert.equal(local.has('lang'), true)
  assert.equal(local.has('currency'), true)
  assert.equal(session.has('side'), true)
})

test('blocked storage does not break signing out', () => {
  const blocked = { removeItem: () => { throw new Error('blocked') } }
  assert.doesNotThrow(() => clearPrivateData(blocked, blocked))
})

test('signing out also removes half-typed forms', () => {
  const data = new Map([['draft:booking:p1:tx', '"40512"'], ['side', 'hosting']])
  const session = { removeItem: (k) => data.delete(k), key: (i) => [...data.keys()][i] ?? null, get length() { return data.size } }
  clearPrivateData(store({}), session)
  assert.equal(data.has('draft:booking:p1:tx'), false)
  assert.equal(data.has('side'), true)
})
