// The trip builder's dates: from a start date and the trip's legs in order
// (see backend/app/features/trip_builder.py), the dates of each leg.
//
// - stay: from the day the trip has reached, for its nights; the trip moves on to check-out day.
// - ride: on the day the trip has reached (leaving after one stay, before the next).
// - car, guide and event: during the stay in the same city next to them (just before or after);
//   without one, from the day reached (a car then moves the trip on by its days). An event may be on any of those days.

export function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

export function schedule(legs, start) {
  let day = start
  const out = []
  legs.forEach((leg, i) => {
    if (leg.kind === 'stay') {
      const nights = Math.max(1, Number(leg.nights) || 1)
      out.push({ ...leg, check_in: day, check_out: addDays(day, nights) })
      day = addDays(day, nights)
      return
    }
    if (leg.kind === 'ride') {
      out.push({ ...leg, date: day })
      return
    }
    // A car or guide belongs to the stay in its city right before it, or right after it.
    const before = out.slice().reverse().find((x) => x.kind === 'stay')
    const next = legs.slice(i + 1).find((x) => x.kind === 'stay')
    let stay = null
    if (before && before.city === leg.city && before.check_out === day) stay = before
    else if (next && next.city === leg.city) stay = { check_in: day, check_out: addDays(day, Math.max(1, Number(next.nights) || 1)) }
    if (leg.kind === 'guide') {
      const date = stay ? (stay.check_out > addDays(stay.check_in, 1) ? addDays(stay.check_in, 1) : stay.check_in) : day
      out.push({ ...leg, date })
      return
    }
    if (leg.kind === 'event' || leg.kind === 'table') {
      out.push({ ...leg, start: stay ? stay.check_in : day, end: stay ? stay.check_out : addDays(day, Math.max(1, Number(leg.days) || 1)) })
      return
    }
    const days = Math.max(1, Number(leg.days) || 1)
    const from = stay ? stay.check_in : day
    out.push({ ...leg, start: from, end: addDays(from, days) })
    if (!stay) day = addDays(day, days)
  })
  return { legs: out, end: day }
}

/** The places the trip passes through, in order, for the route map: cities and airports. */
export function routePoints(legs) {
  const points = []
  const add = (p) => { if (p && points[points.length - 1] !== p) points.push(p) }
  for (const leg of legs) {
    if (leg.kind === 'ride') { add(leg.from_place); add(leg.to_place) } else add(leg.city)
  }
  return points
}
