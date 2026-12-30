import { addDays } from './tripSchedule.js'

/** Bookings grouped into trips: one person, dates that run on from each other. */
export function groupTrips(items) {
  const trips = []
  for (const item of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    const trip = trips.find((x) => x.person === item.person && item.start <= addDays(x.end, 1))
    if (trip) {
      trip.items.push(item)
      if (item.end > trip.end) trip.end = item.end
    } else {
      trips.push({ person: item.person, name: item.name, phone: item.phone, start: item.start, end: item.end, items: [item] })
    }
  }
  return trips.sort((a, b) => a.start.localeCompare(b.start))
}

/**
 * The bookings that still matter, shaped for the trip list. A car rental runs from its first to its
 * last day; rides, tours and tickets are one day (UX-03).
 */
export function tripItems(stays, services, today, statuses = ['pending', 'accepted']) {
  return [
    // A day visit is stored as check_in..check_in+1 (that blocks the calendar), but for the person it is one day.
    ...stays.map((r) => ({ ...r, stayKind: r.kind, kind: 'stay', start: r.check_in, end: r.kind === 'day' ? r.check_in : r.check_out })),
    ...services.map((r) => ({ ...r, kind: r.service, start: r.check_in, end: r.service === 'car_rental' ? (r.check_out ?? r.check_in) : r.check_in })),
  ]
    .filter((r) => statuses.includes(r.status) && r.end >= today)
    .map((r) => ({ ...r, person: r.for_name ? `${r.for_name}|${r.for_phone ?? ''}` : 'me', name: r.for_name, phone: r.for_phone }))
}

/** The steps of one trip in order: pickups, check-ins, other services, check-outs. */
export function steps(trip) {
  const out = []
  for (const r of trip.items) {
    if (r.kind === 'stay' && r.stayKind === 'day') {
      out.push({ at: `${r.check_in} 10`, r, type: 'dayVisit' })  // one step: no check-out, no "ride home" the next day
    } else if (r.kind === 'stay') {
      out.push({ at: `${r.check_in} 14`, r, type: 'checkIn' })
      out.push({ at: `${r.check_out} 11`, r, type: 'checkOut' })
    } else {
      out.push({ at: `${r.check_in} ${(r.details?.time ?? '09:00').slice(0, 2)}`, r, type: r.kind })
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at))
}
