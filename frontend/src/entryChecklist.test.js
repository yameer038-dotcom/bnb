import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CATEGORIES, GROUPS, ITEMS, POINTS, SOURCES, STATUSES, checklistFor } from './entryChecklist.js'
import * as texts from './i18n/features/entry-checklist.js'

const ids = (group, point) => Object.values(checklistFor(group, point)).flat().map((item) => item.id)

test('every group and point of entry gets passport and document items', () => {
  for (const group of GROUPS) {
    for (const point of POINTS) {
      const list = checklistFor(group, point)
      assert.ok(list.passport.length, `${group} ${point}: passport`)
      assert.ok(list.documents.length, `${group} ${point}: documents`)
      if (group !== 'syrian') assert.ok(list.visa.length, `${group} ${point}: visa`)
    }
  }
})

test('an unknown group or point of entry gets nothing', () => {
  for (const [group, point] of [['', ''], ['syrian', ''], ['', 'jordan'], ['martian', 'jordan'], ['syrian', 'mars'], [undefined, undefined]]) {
    assert.deepEqual(ids(group, point), [], `${group} ${point}`)
  }
})

test('each item has a category, a status, a checked date and an https source', () => {
  for (const item of ITEMS) {
    assert.ok(CATEGORIES.includes(item.category), item.id)
    assert.ok(STATUSES.includes(item.status), item.id)
    assert.match(item.checked, /^\d{4}-\d{2}-\d{2}$/, item.id)
    assert.ok(item.sources.length, item.id)
    for (const key of item.sources) assert.ok(SOURCES[key]?.url.startsWith('https://'), `${item.id}: ${key}`)
  }
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length)
})

test('every source is used', () => {
  const used = new Set(ITEMS.flatMap((i) => i.sources))
  assert.deepEqual(Object.keys(SOURCES).filter((key) => !used.has(key)), [])
})

test('people only see what applies to them', () => {
  assert.ok(ids('dual', 'turkey').includes('dual_turkey'))
  assert.ok(!ids('dual', 'jordan').includes('dual_turkey'))
  assert.ok(ids('dual', 'jordan').includes('dual_other'))
  assert.ok(!ids('dual', 'turkey').includes('dual_other'))
  assert.ok(ids('foreign', 'lebanon').includes('transit_lebanon'))
  assert.ok(!ids('foreign', 'damascus').includes('transit_lebanon'))
  for (const point of POINTS) {
    assert.ok(!ids('foreign', point).some((id) => id.startsWith('syr_') || id.startsWith('dual_')), point)
    assert.ok(!ids('syrian', point).some((id) => id.startsWith('for_') || id.startsWith('dual_')), point)
  }
})

test('every item, source, group and point has text in all four languages', () => {
  for (const code of ['en', 'ar', 'fr', 'de']) {
    const t = texts[code].entry
    for (const item of ITEMS) assert.ok(t.items[item.id]?.title && t.items[item.id]?.body, `${code}: ${item.id}`)
    for (const key of Object.keys(SOURCES)) assert.ok(t.sources[key], `${code}: source ${key}`)
    for (const key of GROUPS) assert.ok(t.groups[key], `${code}: ${key}`)
    for (const key of POINTS) assert.ok(t.points[key], `${code}: ${key}`)
    for (const key of CATEGORIES) assert.ok(t.categories[key], `${code}: ${key}`)
    for (const key of STATUSES) assert.ok(t.statuses[key], `${code}: ${key}`)
    assert.deepEqual(Object.keys(t.items).sort(), ITEMS.map((i) => i.id).sort(), code)
  }
})
