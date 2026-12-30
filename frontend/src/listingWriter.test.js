import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyDraft, factsKey, overwrites, writerFacts } from './listingWriter.js'

const form = { type: 'farm', city: 'hama', price: '40', max_guests: 4, bedrooms: 2, amenities: [], power_hours: '', photos: [], name: { en: 'My farm' }, about: {}, where: {} }
const draft = { name: { en: 'Farm in Hama', ar: 'مزرعة بحماة' }, about: { en: 'A farm.', ar: 'مزرعة.' } }

test('the host’s own words stay unless they choose to replace them', () => {
  assert.equal(overwrites(form, draft), true)
  const filled = applyDraft(form, draft)
  assert.equal(filled.name.en, 'My farm')
  assert.equal(filled.name.ar, 'مزرعة بحماة')
  assert.equal(filled.about.en, 'A farm.')
  assert.equal(applyDraft(form, draft, true).name.en, 'Farm in Hama')
  assert.equal(form.name.ar, undefined)
  assert.equal(overwrites({ ...form, name: {} }, draft), false)
})

test('the price is never sent, only that there is one', () => {
  const facts = writerFacts(form)
  assert.equal(facts.has_price, true)
  assert.equal('price' in facts, false)
  assert.equal(facts.power_hours, null)
})

test('a draft goes out of date when a fact changes, not when a photo is added', () => {
  assert.notEqual(factsKey(form), factsKey({ ...form, amenities: ['pool'] }))
  assert.equal(factsKey(form), factsKey({ ...form, photos: ['a.jpg'] }))
})
