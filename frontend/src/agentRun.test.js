import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyEvent, emptyRun, picksOf, splitEvents } from './agentRun.js'

test('events arrive in pieces and are read only when whole', () => {
  const first = splitEvents('data: {"type":"done"}\n\ndata: {"ty')
  assert.deepEqual(first.events, [{ type: 'done' }])
  assert.deepEqual(splitEvents(`${first.rest}pe":"error","code":"server"}\n\n`).events, [{ type: 'error', code: 'server' }])
})

test('the checker’s cheaper choices replace the specialists’ picks', () => {
  const dear = { item: { id: 'a' }, price: 300, reason: 'nice' }
  const cheap = { item: { id: 'b' }, price: 100 }
  const run = [
    { type: 'planner', status: 'working' },
    { type: 'planner', status: 'done', legs: [{ kind: 'stay' }, { kind: 'guide' }], start: '2030-01-01', travellers: 2 },
    { type: 'step', index: 0, status: 'done', pick: dear, by: 'agent' },
    { type: 'step', index: 1, status: 'nothing' },
    { type: 'checker', status: 'working' },
    { type: 'checker', status: 'done', swaps: [{ index: 0, pick: cheap, saved: 200 }], total: 100, over: 0, missing: [1] },
    { type: 'done' },
  ].reduce(applyEvent, emptyRun())
  assert.equal(run.finished, true)
  assert.deepEqual(picksOf(run), { 0: cheap })
})
