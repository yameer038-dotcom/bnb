import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cashPlan, lineFromBooking, linesFromBookings, linesFromPicks, newPounds, split, withMealPrices } from './cashPlan.js'

const TODAY = '2027-01-10'
const stay = (more) => ({ reference: 'S1', place_name: { en: 'Home' }, check_in: '2027-02-01', total: 135, pay_now: 13.5,
  status: 'accepted', kind: 'night', payment_status: 'card', ...more })

test('the split is the server\'s: 10% online, the rest in cash, to the cent', () => {
  assert.deepEqual(split(45), [4.5, 40.5])
  assert.deepEqual(split(0), [0, 0])
  assert.deepEqual(split(1), [0.1, 0.9])
  assert.deepEqual(split(333), [33.3, 299.7])
  for (let total = 1; total <= 5000; total++) {
    const [now, later] = split(total)
    assert.equal(Math.round(now * 100) + Math.round(later * 100), total * 100)
  }
})

test('a booking keeps the split the server stored, not one worked out again', () => {
  const line = lineFromBooking(stay({ total: 100, pay_now: 12 }), TODAY)
  assert.deepEqual([line.online, line.cash, line.to, line.waiting], [12, 88, 'host', false])
})

test('cancelled, declined, expired, past and free bookings ask for no cash', () => {
  const gone = [stay({ status: 'cancelled' }), stay({ status: 'declined' }), stay({ status: 'expired' }),
    stay({ check_in: '2027-01-09' }), stay({ total: 0, pay_now: 0 })]
  assert.deepEqual(linesFromBookings(gone, TODAY), [])
  assert.equal(lineFromBooking(stay({ check_in: TODAY }), TODAY).cash, 121.5)
})

test('who is paid depends on the service; a waiting or rejected request is marked', () => {
  const to = (service) => lineFromBooking(stay({ service }), TODAY).to
  assert.deepEqual(['car_rental', 'transport', 'guides', 'events'].map(to), ['car', 'driver', 'guide', 'door'])
  const line = lineFromBooking(stay({ status: 'pending', payment_status: 'rejected', for_name: 'Sami' }), TODAY)
  assert.deepEqual([line.waiting, line.rejected, line.forName], [true, true, 'Sami'])
})

test('a meal is an estimate, kept apart from the firm cash', () => {
  const table = stay({ reference: 'T1', service: 'restaurants', kind: 'table', listing_id: 'r1', total: 0, pay_now: 0, details: { people: 3 } })
  const lines = linesFromBookings([stay(), table], TODAY)
  let plan = cashPlan(lines)
  assert.deepEqual([plan.cash, plan.estimate, plan.unknownMeals], [121.5, 0, 1])
  plan = cashPlan(withMealPrices(lines, { r1: 12 }))
  assert.deepEqual([plan.total, plan.cash, plan.estimate, plan.cashWithMeals, plan.unknownMeals], [135, 121.5, 36, 157.5, 0])
})

test('days are in order, each with its own cash', () => {
  const plan = cashPlan(linesFromBookings([
    stay({ reference: 'B', check_in: '2027-02-03', total: 10, pay_now: 1 }),
    stay({ reference: 'A', total: 0.3, pay_now: 0.03 }),
    stay({ reference: 'C', total: 0.6, pay_now: 0.06 }),
  ], TODAY))
  assert.deepEqual(plan.days.map((d) => [d.date, d.cash, d.lines.length]), [['2027-02-01', 0.81, 2], ['2027-02-03', 9, 1]])
  assert.equal(plan.cash, 9.81) // no 0.1 + 0.2 tails
  assert.deepEqual([cashPlan([]).cash, cashPlan([]).days.length], [0, 0])
})

test('a reviewed trip: skipped steps and free tickets cost nothing, every kind has its day', () => {
  const legs = [
    { kind: 'stay', check_in: '2027-03-01' }, { kind: 'ride', date: '2027-03-01' }, { kind: 'car', start: '2027-03-02' },
    { kind: 'guide', date: '2027-03-03' }, { kind: 'event' }, { kind: 'table' }, { kind: 'stay', check_in: '2027-03-05' },
  ]
  const picks = {
    0: { item: { title: 'Home' }, price: 90 }, 1: { item: { name: 'Driver' }, price: 25 }, 2: { item: { title: 'Car' }, price: 0 },
    3: { item: { title: 'Guide' }, price: 40 }, 4: { item: { title: 'Show', date: '2027-03-04' }, price: 0 },
    5: { item: { title: 'Table', date: '2027-03-04', price_per_person: 9 }, price: 0 },
  }
  const plan = cashPlan(linesFromPicks(legs, picks, 2))
  assert.deepEqual(plan.days.map((d) => d.date), ['2027-03-01', '2027-03-03', '2027-03-04'])
  assert.deepEqual([plan.total, plan.online, plan.cash, plan.estimate], [155, 15.5, 139.5, 18])
  assert.deepEqual(linesFromPicks(legs, {}, 2), [])
})

test('pounds: an old-pound rate and a new-pound rate give the same new pounds', () => {
  assert.equal(newPounds(45, 13000), 5850)
  assert.equal(newPounds(45, 130), 5850)
  assert.equal(newPounds(40.5, 118.5), 4799)
  assert.equal(newPounds(0, 130), 0)
})

test('pounds: no rate, or a broken one, gives nothing', () => {
  for (const rate of [null, undefined, 0, -5, NaN, Infinity]) assert.equal(newPounds(45, rate), null)
  assert.equal(newPounds(undefined, 130), null)
})
