import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupTrips, tripItems } from './familyGroup.js'

const stay = { reference: 'S1', status: 'accepted', check_in: '2030-06-10', check_out: '2030-06-13' }
const car = { reference: 'C1', service: 'car_rental', status: 'accepted', check_in: '2030-06-10', check_out: '2030-06-15' }
const ride = { reference: 'R1', service: 'transport', status: 'pending', check_in: '2030-06-10', check_out: '2030-06-10' }

test('a car rental stays in the list until its last day, a ride only for its day', () => {
  const during = tripItems([], [car, ride], '2030-06-12')
  assert.deepEqual(during.map((r) => r.reference), ['C1'])
  assert.equal(tripItems([], [car], '2030-06-15').length, 1)
  assert.equal(tripItems([], [car], '2030-06-16').length, 0)
})

test('finished, declined and expired bookings are left out', () => {
  const items = tripItems([{ ...stay, status: 'expired' }, { ...stay, reference: 'S2', status: 'declined' }, stay], [], '2030-06-01')
  assert.deepEqual(items.map((r) => r.reference), ['S1'])
})

test('a stay and its car rental are one trip, and the trip runs to the end of the rental', () => {
  const [trip] = groupTrips(tripItems([stay], [car], '2030-06-01'))
  assert.equal(trip.items.length, 2)
  assert.equal(trip.end, '2030-06-15')
})

test('bookings for someone else are grouped by that person', () => {
  const trips = groupTrips(tripItems([{ ...stay, for_name: 'Lina', for_phone: '0933' }, { ...stay, reference: 'S3' }], [], '2030-06-01'))
  assert.deepEqual(trips.map((x) => x.person).sort(), ['Lina|0933', 'me'])
})

test('a day visit is a one-day trip: it ends on its day, with no night after it', () => {
  const visit = { reference: 'D1', kind: 'day', status: 'accepted', check_in: '2030-06-10', check_out: '2030-06-11' }
  const [trip] = groupTrips(tripItems([visit], [], '2030-06-10'))
  assert.equal(trip.end, '2030-06-10')
  assert.equal(tripItems([visit], [], '2030-06-11').length, 0)  // gone the day after
})
