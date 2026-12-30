import assert from 'node:assert/strict'
import { test } from 'node:test'
import { needsReplacement, replaceStep, summary, tracked } from './tripTracking.js'

const results = { 0: { reference: 'BNB-1' }, 1: { reference: 'SVC-2' }, 2: { error: 'sold_out' }, 3: { reference: 'SVC-4' } }

test('each sent step has its answer; one not listed yet is still waiting', () => {
  const rows = tracked(results, [[{ reference: 'BNB-1', status: 'accepted' }], [{ reference: 'SVC-2', status: 'declined' }]])
  assert.deepEqual(rows.map((r) => [r.index, r.status]), [[0, 'accepted'], [1, 'declined'], [3, 'pending']])
  assert.deepEqual(summary(rows), { waiting: 1, accepted: 1, refused: 1 })
  assert.deepEqual(rows.filter(needsReplacement).map((r) => r.index), [1])
  assert.deepEqual(tracked(undefined, [[], []]), [])
})

test('replacing a refused step keeps the rest and remembers who said no, every time', () => {
  const journey = { picks: { 0: { item: { id: 'a' } }, 1: { item: { id: 'b' } } }, results, step: 'done', declined: { 1: ['z'] } }
  const next = replaceStep(journey, 1)
  assert.equal(next.step, 1)
  assert.deepEqual(Object.keys(next.picks), ['0'])
  assert.equal(next.results[1], undefined)
  assert.equal(next.results[0].reference, 'BNB-1')
  assert.deepEqual(next.declined[1], ['z', 'b'])
  assert.equal(journey.picks[1].item.id, 'b', 'the old journey is not changed')
})
