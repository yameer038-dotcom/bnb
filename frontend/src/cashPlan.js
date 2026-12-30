/**
 * The money of "Cash for your trip": what was paid online, what is handed over in cash, to whom and on which day.
 * Sums are made in cents. A booking's split is the server's own (total and pay_now); only a trip that is not sent yet
 * has no server split, and there split() mirrors the server's (backend/app/features/services/bookings.py).
 */

export const FEE_PERCENT = 10

const cents = (dollars) => Math.round(dollars * 100)
const known = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0

/** [paid online, paid in cash] for a price, as the server splits it. */
export function split(total) {
  const now = cents(Math.round(total * FEE_PERCENT) / 100)
  return [now / 100, (cents(total) - now) / 100]
}

const RECIPIENTS = { car_rental: 'car', transport: 'driver', guides: 'guide', events: 'door', restaurants: 'restaurant' }
const LEG_RECIPIENTS = { stay: 'host', car: 'car', ride: 'driver', guide: 'guide', event: 'door', table: 'restaurant' }
const ACTIVE = ['pending', 'accepted']

/** A request from /api/trips or /api/services/trips as a line; null when nothing is to be paid any more. */
export function lineFromBooking(item, today) {
  if (!ACTIVE.includes(item.status) || item.check_in < today) return null // cancelled, declined, or already arrived
  const base = {
    key: item.reference, date: item.check_in, title: item.place_name, to: item.service ? RECIPIENTS[item.service] ?? 'provider' : 'host',
    waiting: item.status === 'pending', rejected: item.status === 'pending' && item.payment_status === 'rejected', forName: item.for_name || null,
  }
  if (item.service === 'restaurants' || item.kind === 'table') {
    return { ...base, to: 'restaurant', meal: true, listingId: item.listing_id, people: item.details?.people ?? 0, estimate: null }
  }
  if (!known(item.total) || !known(item.pay_now) || item.total === 0) return null // a free event: nothing to pay
  return { ...base, meal: false, online: item.pay_now, cash: (cents(item.total) - cents(item.pay_now)) / 100 }
}

/** The lines of the guest's upcoming bookings. */
export const linesFromBookings = (items, today) => items.map((item) => lineFromBooking(item, today)).filter(Boolean)

/** The restaurants' price per person ({listing id: dollars}) put on the meal lines that still have no estimate. */
export function withMealPrices(lines, prices) {
  return lines.map((line) => {
    const price = line.meal ? prices[line.listingId] : undefined
    return known(price) && price > 0 && line.people > 0 ? { ...line, estimate: price * line.people } : line
  })
}

const legDate = (leg, item) => ({ stay: leg.check_in, ride: leg.date, car: leg.start, guide: leg.date, event: item.date, table: item.date })[leg.kind]

/** The lines of a trip that is being reviewed: the steps with a choice (skipped steps cost nothing). */
export function linesFromPicks(legs, picks, travellers) {
  return legs.flatMap((leg, i) => {
    const pick = picks?.[i]
    if (!pick?.item) return []
    const { item } = pick
    const base = { key: `leg-${i}`, date: legDate(leg, item), title: item.title ?? item.name, to: LEG_RECIPIENTS[leg.kind] ?? 'provider' }
    if (leg.kind === 'table') {
      const estimate = item.estimate ?? (known(item.price_per_person) ? item.price_per_person * travellers : null)
      return [{ ...base, meal: true, estimate: estimate > 0 ? estimate : null }]
    }
    if (!known(pick.price) || pick.price === 0) return []
    const [online, cash] = split(pick.price)
    return [{ ...base, meal: false, online, cash }]
  })
}

/** Lines by day, with the day's cash and the trip's totals. Meal estimates are added up on their own. */
export function cashPlan(lines) {
  const sum = (list, field) => list.reduce((total, line) => total + cents(line[field] ?? 0), 0) / 100
  const sorted = [...lines].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const byDate = new Map()
  for (const line of sorted) byDate.set(line.date, [...(byDate.get(line.date) ?? []), line])
  const firm = sorted.filter((line) => !line.meal)
  const meals = sorted.filter((line) => line.meal)
  const online = sum(firm, 'online')
  const cash = sum(firm, 'cash')
  const estimate = sum(meals, 'estimate')
  return {
    days: [...byDate].map(([date, list]) => ({
      date, lines: list, cash: sum(list.filter((l) => !l.meal), 'cash'), estimate: sum(list.filter((l) => l.meal), 'estimate'),
    })),
    online, cash, total: (cents(online) + cents(cash)) / 100, estimate,
    cashWithMeals: (cents(cash) + cents(estimate)) / 100,
    unknownMeals: meals.filter((line) => line.estimate == null).length,
    waiting: sorted.filter((line) => line.waiting).length,
  }
}

// Since January 2026 the Syrian pound has two zeros fewer (100 old = 1 new). The admin types a bare number and the app
// does not say in which pounds. One dollar is about a hundred-odd new pounds or over ten thousand old ones, so the
// size of the number says which was meant.
export const OLD_POUND_RATE_FROM = 1000

/** A dollar amount in new Syrian pounds (whole pounds); null without a usable rate. */
export function newPounds(dollars, rate) {
  if (!known(rate) || rate === 0 || !known(dollars)) return null
  return Math.round(dollars * (rate >= OLD_POUND_RATE_FROM ? rate / 100 : rate))
}
