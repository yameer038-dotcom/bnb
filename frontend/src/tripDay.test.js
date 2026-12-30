import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bookingsFrom, canMessage, cityNames, clearedMark, forgetPlan, hasPlan, loadBookings, loadPlan, PLAN_KEY, savePlan, timeline } from './tripDay.js'
import { clearPrivateData } from './privacy.js'
import { syriaDateOf } from './syriaDate.js'

const TODAY = '2026-12-30'
const stay = (over = {}) => ({ reference: 'S1', place_id: 'p1', place_name: { en: 'Flat' }, city: 'damascus', check_in: '2026-12-31', check_out: '2027-01-02', guests: 2, status: 'accepted', payment_status: 'card', kind: 'night', ...over })
const service = (over = {}) => ({ reference: 'R1', service: 'transport', place_id: 'd1', place_name: { en: 'Driver' }, city: 'damascus', check_in: '2026-12-31', check_out: '2027-01-01', status: 'pending', payment_status: 'unpaid', kind: 'ride', details: { time: '16:30', start: 'airport_damascus', end: 'damascus', note: 'secret' }, ...over })
const medical = (over = {}) => ({ reference: 'MED-1', status: 'requested', start: '2027-01-01', end: '2027-01-03', city: 'damascus', clinic_name: { en: 'Smile Clinic' }, procedure: 'dental_implant', phone: '+963900000000', package: { schedule: [{ date: '2027-01-01', kind: 'arrive' }, { date: '2027-01-02', kind: 'rest' }, { date: '2027-01-03', kind: 'depart' }] }, ...over })

const memory = () => {
  const data = new Map()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data }
}
const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
const short = (days) => days.map((d) => [d.date, d.steps.map((s) => `${s.type}:${s.r.reference}`)])

test('days are in order, across a new year, with times in order inside a day', () => {
  const list = bookingsFrom([stay()], [service(), service({ reference: 'T1', service: 'restaurants', kind: 'table', details: { time: '09:30' } })], [], TODAY)
  assert.deepEqual(short(timeline(list, TODAY)), [
    ['2026-12-31', ['restaurants:T1', 'checkIn:S1', 'transport:R1']],
    ['2027-01-02', ['checkOut:S1']],
  ])
})

test('past bookings are left out; a stay that already began still shows today', () => {
  const list = bookingsFrom([stay({ check_in: '2026-12-28' }), stay({ reference: 'OLD', check_in: '2026-12-01', check_out: '2026-12-29' })], [], [], TODAY)
  assert.deepEqual(short(timeline(list, TODAY)), [[TODAY, ['ongoing:S1']], ['2027-01-02', ['checkOut:S1']]])
})

test('a car has a return day, a day visit is one day', () => {
  const list = bookingsFrom([stay({ kind: 'day', check_in: TODAY, check_out: '2026-12-31' })],
    [service({ reference: 'C1', service: 'car_rental', kind: 'night', check_in: TODAY, check_out: '2027-01-02', details: {} })], [], TODAY)
  assert.deepEqual(short(timeline(list, TODAY)), [[TODAY, ['car_rental:C1', 'dayVisit:S1']], ['2027-01-02', ['carReturn:C1']]])
})

test('declined, cancelled and expired show once, as gone', () => {
  const list = bookingsFrom([stay({ status: 'declined' }), stay({ reference: 'S2', status: 'expired', check_in: '2026-12-29' })], [service({ status: 'cancelled' })], [], TODAY)
  assert.deepEqual(short(timeline(list, TODAY)), [[TODAY, ['gone:S2']], ['2026-12-31', ['gone:S1', 'gone:R1']]])
})

test('a medical trip shows its arrival, visits and last day', () => {
  const list = bookingsFrom([], [], [medical()], TODAY)
  assert.deepEqual(short(timeline(list, TODAY)), [['2027-01-01', ['medical_arrive:MED-1']], ['2027-01-03', ['medical_depart:MED-1']]])
})

test('"today" is Syria\'s day, wherever the phone is', () => {
  const lateInNewYork = new Date('2026-12-30T21:30:00-05:00')
  assert.equal(syriaDateOf(lateInNewYork), '2026-12-31')
  const list = bookingsFrom([stay({ check_in: '2026-12-29', check_out: '2026-12-30' })], [], [], syriaDateOf(lateInNewYork))
  assert.deepEqual(list, [])
})

test('the saved copy has no medical trips, notes or relatives\' phones', () => {
  const storage = memory()
  const list = bookingsFrom([stay({ for_name: 'Lina', for_phone: '+963911111111' })], [service()], [medical()], TODAY)
  savePlan({ user: 7, bookings: list }, storage)
  const text = storage.data.get(PLAN_KEY)
  for (const word of ['MED-1', 'Smile', 'dental', 'secret', '963911111111', '963900000000']) assert.equal(text.includes(word), false, word)
  assert.equal(loadPlan(7, storage).bookings.length, 2)
  assert.equal(loadPlan(null, storage).user, 7)
  assert.equal(loadPlan(8, storage), null, 'never another person\'s')
})

test('signing out removes the copy, and a load still on its way does not bring it back', () => {
  const storage = memory()
  const mark = clearedMark(storage)
  savePlan({ user: 7, bookings: [] , mark }, storage)
  clearPrivateData(storage, memory())
  assert.equal(hasPlan(storage), false)
  assert.equal(savePlan({ user: 7, bookings: [], mark }, storage), null)
  assert.equal(hasPlan(storage), false)
  assert.notEqual(savePlan({ user: 8, bookings: [], mark: clearedMark(storage) }, storage), null)
})

test('blocked, missing or broken storage is no saved plan, never a crash', () => {
  for (const storage of [blocked, null]) {
    assert.equal(savePlan({ user: 1, bookings: [] }, storage), null)
    assert.equal(loadPlan(null, storage), null)
    assert.doesNotThrow(() => forgetPlan(storage))
  }
  for (const text of ['{', 'null', '{"bookings":1}', '{"bookings":[],"savedAt":"x"}']) {
    const storage = memory()
    storage.setItem(PLAN_KEY, text)
    assert.equal(loadPlan(null, storage), null, text)
  }
})

const fail = (message = 'server') => () => Promise.reject(new Error(message))
const apis = (over = {}) => ({
  api: { trips: async () => [stay()], place: async () => ({ where: { en: 'Old City' }, check_in_time: '15:00' }) },
  servicesApi: { trips: async () => [], handover: async () => [] },
  medicalApi: { trips: async () => [] },
  talkApi: { handover: async () => [{ reference: 'S1', role: 'guest', name: 'Host', phone: '+963933333333', whatsapp: '963933333333' }, { reference: 'S1', role: 'host', phone: '+1' }] },
  ...over,
})

test('loading adds the area, the check-in time and the contact', async () => {
  const found = await loadBookings(apis(), { today: TODAY })
  assert.equal(found.failed, false)
  assert.deepEqual(found.bookings[0].area, { en: 'Old City' })
  assert.equal(found.bookings[0].check_in_time, '15:00')
  assert.equal(found.bookings[0].contact.phone, '+963933333333')
})

test('a failed list is said, details that cannot be asked again are kept, and a 401 signs out', async () => {
  const good = (await loadBookings(apis(), { today: TODAY })).bookings
  const bad = await loadBookings(apis({ api: { trips: async () => [stay()], place: fail() }, talkApi: { handover: fail() }, servicesApi: { trips: async () => [], handover: fail(), driver: fail() } }), { today: TODAY, before: good })
  assert.equal(bad.bookings[0].contact.phone, '+963933333333')
  assert.deepEqual(bad.bookings[0].area, { en: 'Old City' })
  assert.equal((await loadBookings(apis({ servicesApi: { trips: fail(), handover: async () => [] } }), { today: TODAY })).failed, true)
  const noMedical = await loadBookings(apis({ medicalApi: { trips: fail() } }), { today: TODAY })
  assert.deepEqual([noMedical.failed, noMedical.medicalFailed], [false, true])
  assert.equal((await loadBookings(apis({ medicalApi: { trips: fail('sign_in') } }), { today: TODAY })).signedOut, true)
})

test('a phone is not kept once the booking is no longer accepted', async () => {
  const before = (await loadBookings(apis(), { today: TODAY })).bookings
  const after = await loadBookings(apis({ api: { trips: async () => [stay({ status: 'cancelled' })] } }), { today: TODAY, before })
  assert.equal(after.bookings[0].contact, undefined)
})

test('messaging needs a paid stay; city names are kept for reading offline', () => {
  assert.equal(canMessage({ kind: 'stay', status: 'pending', payment_status: 'card' }), true)
  assert.equal(canMessage({ kind: 'stay', status: 'pending', payment_status: 'unpaid' }), false)
  assert.equal(canMessage({ kind: 'stay', status: 'declined', payment_status: 'card' }), false)
  const meta = { cities: { damascus: { name: { en: 'Damascus' } } } }
  assert.deepEqual(cityNames([{ city: 'damascus', details: { start: 'airport_damascus' } }], meta), { damascus: { en: 'Damascus' } })
  assert.deepEqual(cityNames([{ city: 'damascus' }], null, { damascus: { en: 'Damascus' } }), { damascus: { en: 'Damascus' } })
})
