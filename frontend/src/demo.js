// The view-only demo website: no server. Reads go to saved data (demo-data/*.json,
// written by tools/build_demo_data.py); anything that would change data says it's a demo.
// Built with VITE_DEMO=1 (npm run build:demo).

import { isoInDays, syriaToday } from './syriaDate.js'

export const DEMO = import.meta.env.VITE_DEMO === '1'

let data
const load = () => {
  const base = import.meta.env.BASE_URL
  const read = (name, fallback) => fetch(`${base}demo-data/${name}.json`).then((r) => r.json()).catch(() => fallback)
  data ??= Promise.all([read('meta'), read('places'), read('cars', []), read('services', []), read('transport', []), read('guides', []), read('events', []), read('restaurants', [])])
    .then(([meta, places, cars, services, drivers, guides, events, restaurants]) => {
      // Without its cities and places the demo cannot work: do not keep this failure, ask again next time (FE4-15).
      if (!meta || !places) { data = null; throw new Error('server') }
      return { meta, places, cars, services, drivers, guides, events, restaurants }
    })
  return data
}

const normalize = (text) =>
  text.toLowerCase().normalize('NFKD').replace(/[̀-ًͯ-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')

function understand(q, meta) {
  const query = ` ${normalize(q)} `
  const find = (table) => Object.keys(table).find((key) => table[key].some((word) => query.includes(normalize(word)))) ?? null
  const guests = query.match(/(\d+)\s*(people|persons?|guests?|ppl|personnes?|personen|اشخاص|شخص|ضيوف|نفر)/)
  const price = query.match(/(?:under|below|max|less than|moins de|unter|اقل من|تحت)\s*\$?\s*(\d+)|\$\s*(\d+)|(\d+)\s*\$/)
  return {
    city: find(meta.aliases.cities),
    type: find(meta.aliases.types),
    guests: guests ? Number(guests[1]) : null,
    max_price: price ? Number(price[1] ?? price[2] ?? price[3]) : null,
    amenities: ['pool', 'wifi', 'solar'].filter((a) => query.includes(a) || (a === 'pool' && query.includes('مسبح'))),
    min_bedrooms: null,
    keywords: [],
  }
}

function filter(places, p) {
  const amenities = (p.amenities || '').split(',').filter(Boolean)
  return places.filter((x) =>
    (!p.type || x.type === p.type) &&
    (!p.city || x.city === p.city) &&
    (!p.guests || x.max_guests >= Number(p.guests)) &&
    (!p.max_price || x.price <= Number(p.max_price)) &&
    amenities.every((a) => x.amenities.includes(a)) &&
    (p.families !== '1' || x.families_only) &&
    (p.power24 !== '1' || x.power_hours === 24 || x.generator || x.amenities.includes('solar')) &&
    (p.day_use !== '1' || x.day_use_price))
}

/** Like the server: each night at its price (Friday and Saturday at the weekend price). */
/** What the nights cost: the weekend price (Friday and Saturday nights) when the place has one. */
function nightsTotal(place, start, nights) {
  let total = 0
  for (let i = 0; i < nights; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i).getDay() // calendar days: a clock change is not a day of 23 or 25 hours
    total += (day === 5 || day === 6) && place.weekend_price ? place.weekend_price : place.price
  }
  return total
}

function withTotals(places, p) {
  if (!p.check_in || !p.check_out) return places
  const start = new Date(`${p.check_in}T00:00:00`)
  const nights = Math.round((new Date(`${p.check_out}T00:00:00`) - start) / 86400000)
  if (nights < 1) return places
  return places.filter((x) => !x.min_nights || nights >= x.min_nights).map((x) => {
    return { ...x, stay_total: nightsTotal(x, start, nights), stay_nights: nights }
  })
}

// Car rental, priced like the server (app/features/services/cars.py).
const DAY = 86400000
const isoToday = () => new Date(`${syriaToday()}T00:00:00`)  // Syria's date, like the server
const MAX_NIGHTS = 90  // the server's limits: stay_too_long, too_far_ahead, and a trip plan of at most 30 nights
const MAX_AHEAD_DAYS = 730
const MAX_PLAN_NIGHTS = 30
const tooFar = (iso) => (iso > isoInDays(MAX_AHEAD_DAYS) ? fail('too_far_ahead') : iso)
function rentalDays(start, end) {
  const first = new Date(`${start}T00:00:00`)
  const days = Math.round((new Date(`${end}T00:00:00`) - first) / DAY)
  if (first < isoToday()) fail('past_date')
  tooFar(start)
  if (!(days >= 1)) fail('bad_dates')
  if (days > 60) fail('too_long')
  return days
}

function deliveryFee(car, delivery) {
  if (!delivery || delivery === 'pickup') return 0
  const fee = delivery === 'stay' ? car.stay_fee : car.airport_fees[delivery.replace('airport_', '')]
  return fee ?? fail('no_delivery')
}

function priceRental(car, days, withDriver, delivery) {
  if (withDriver && !car.driver_price) fail('no_driver')
  const carTotal = days * car.price
  const driverTotal = withDriver ? days * car.driver_price : 0
  const fee = deliveryFee(car, delivery)
  return { days, price: car.price, car_total: carTotal, with_driver: withDriver, driver_price: withDriver ? car.driver_price : null,
    driver_total: driverTotal, delivery: delivery || 'pickup', delivery_fee: fee, total: carTotal + driverTotal + fee }
}

function searchCars(cars, p) {
  const found = cars.filter((c) =>
    (!p.city || c.city === p.city) &&
    (!p.category || c.category === p.category) &&
    (!p.seats || c.seats >= Number(p.seats)) &&
    (!p.gearbox || c.gearbox === p.gearbox) &&
    (p.with_driver !== '1' || c.driver_price) &&
    (p.delivery !== 'airport' || Object.keys(c.airport_fees).length) &&
    (!p.delivery?.startsWith('airport_') || p.delivery.replace('airport_', '') in c.airport_fees) &&
    (p.delivery !== 'stay' || c.stay_fee != null))
  let results = found
  if (p.start && p.end) {
    const days = rentalDays(p.start, p.end)
    const fee = ['stay', 'airport_damascus', 'airport_aleppo', 'airport_latakia'].includes(p.delivery) ? p.delivery : 'pickup'
    results = found.map((c) => ({ ...c, rental_days: days, rental_total: priceRental(c, days, p.with_driver === '1', fee).total }))
    if (p.sort === 'total') results.sort((a, b) => a.rental_total - b.rental_total)
  } else if (p.sort === 'total') results = [...found].sort((a, b) => a.price - b.price)
  return p.limit ? results.slice(0, Number(p.limit)) : results
}

// Transport and guides, priced like the server (transport.py, guides.py).
function routePrice(d, start, end) {
  if (start === end) return start === d.city ? d.in_city_price : null
  for (const [here, there] of [[start, end], [end, start]]) {
    if (here !== d.city) continue
    return (there.startsWith('airport_') ? d.airport_prices[there.slice(8)] : d.city_prices[there]) ?? null
  }
  return null
}

function searchDrivers(drivers, p) {
  const routed = p.start && p.end
  const found = drivers
    .filter((d) => (!p.passengers || d.seats >= Number(p.passengers)) && (!p.vehicle || d.vehicle === p.vehicle) && (!p.city || d.city === p.city))
    .map((d) => ({ ...d, ride_price: routed ? routePrice(d, p.start, p.end) : null }))
    .filter((d) => !routed || d.ride_price != null)
  if (routed) found.sort((a, b) => a.ride_price - b.ride_price)
  return p.limit ? found.slice(0, Number(p.limit)) : found
}

const guideCities = (g) => [g.city, ...g.cities.filter((c) => c !== g.city)]
function searchGuides(guides, p) {
  const found = guides.filter((g) => (!p.city || guideCities(g).includes(p.city)) && (!p.language || g.languages.includes(p.language)) &&
    (!p.specialty || g.specialties.includes(p.specialty)) && (!p.people || g.max_group >= Number(p.people)))
  if (p.city) found.sort((a, b) => (a.city !== p.city) - (b.city !== p.city))
  return p.limit ? found.slice(0, Number(p.limit)) : found
}

const split = (total) => {
  const now = Math.round(total * 10) / 100
  return [now, Math.round((total - now) * 100) / 100]
}
const notPast = (iso) => (new Date(`${iso}T00:00:00`) < isoToday() ? fail('past_date') : tooFar(iso))

function planTrip({ places, cars, drivers, guides }, p) {
  const guests = Math.max(1, Number(p.guests) || 2)
  if (Math.round((new Date(`${p.end}T00:00:00`) - new Date(`${p.start}T00:00:00`)) / DAY) > MAX_PLAN_NIGHTS) fail('bad_dates')
  const nights = rentalDays(p.start, p.end)
  const stays = withTotals(filter(places, { city: p.city, guests }), { check_in: p.start, check_out: p.end, guests })
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.stay_total - b.stay_total).slice(0, 3)
  const plan = { city: p.city, start: p.start, end: p.end, guests, nights, car: p.car ?? '', airport: p.airport ?? '', guide: p.guide ?? '',
    stays, cars: [], arrival_rides: [], departure_rides: [], guides: [] }
  if (p.car) {
    const delivery = p.airport ? `airport_${p.airport}` : ''
    plan.cars = searchCars(cars, { city: p.city, start: p.start, end: p.end, seats: guests, with_driver: p.car === 'driver' ? '1' : '', delivery, sort: 'total', limit: 3 })
    plan.car_delivery = delivery || 'pickup'
  }
  if (p.airport && !p.car) {
    const point = `airport_${p.airport}`
    plan.arrival_rides = searchDrivers(drivers, { start: point, end: p.city, passengers: guests, limit: 3 })
    plan.departure_rides = searchDrivers(drivers, { start: p.city, end: point, passengers: guests, limit: 3 })
  }
  if (p.guide) {
    const day = new Date(`${p.start}T00:00:00`)
    if (nights > 1) day.setDate(day.getDate() + 1)
    plan.guide_day = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
    plan.guides = searchGuides(guides, { city: p.city, language: p.language, people: guests, limit: 3 })
      .map((g) => ({ ...g, tour_price: p.guide === 'full' ? g.price : g.half_day_price }))
  }
  return plan
}

// Table times like the server (restaurants.py): every half hour until an hour before closing, none on a closed day.
function tableTimes(r, day) {
  if (!day || r.closed_days.includes((new Date(`${day}T00:00:00`).getDay() + 6) % 7)) return []
  const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  const out = []
  const now = new Date()
  const passed = day === now.toLocaleDateString('en-CA') ? now.getHours() * 60 + now.getMinutes() : -1
  if (day < now.toLocaleDateString('en-CA')) return []
  for (let m = minutes(r.opens); m <= (minutes(r.closes) || 1440) - 60; m += 30) if (m > passed) out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  return out
}

// Events, dated like the server (events.py): one-off dates and weekly days; every seat is free in the demo.
const isoDay = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
function eventDays(e, start, end) {
  const days = new Set(e.dates.filter((d) => d >= start && d <= end))
  if (e.weekdays.length) {
    const first = e.first_day && e.first_day > start ? e.first_day : start
    const last = e.last_day && e.last_day < end ? e.last_day : end
    for (let d = new Date(`${first}T00:00:00`); isoDay(d) <= last; d.setDate(d.getDate() + 1)) {
      if (e.weekdays.includes((d.getDay() + 6) % 7)) days.add(isoDay(d))
    }
  }
  return [...days].sort()
}
function withDates(e, start, end, limit) {
  return { ...e, upcoming: eventDays(e, start, end).slice(0, limit).map((date) => ({ date, seats_left: e.capacity })) }
}
function searchEvents(events, p) {
  const start = p.start && p.start > syriaToday() ? p.start : syriaToday()
  const end = p.end || isoInDays(120, start)  // 120 days from the chosen start, like the server
  const found = events
    .filter((e) => (!p.city || e.city === p.city) && (!p.category || e.category === p.category) && (p.family !== 'true' || e.family))
    .map((e) => withDates(e, start, end, 4)).filter((e) => e.upcoming.length)
    .sort((a, b) => a.upcoming[0].date.localeCompare(b.upcoming[0].date))
  return p.limit ? found.slice(0, Number(p.limit)) : found
}

const fail = (code) => {
  throw new Error(code)
}

export async function demoRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const [route, query = ''] = path.split('?')
  const params = Object.fromEntries(new URLSearchParams(query))
  const all = await load()
  const { meta, places, cars, services, drivers, guides, events, restaurants } = all

  if (method === 'POST' && route === '/events/quote') {
    const r = JSON.parse(options.body)
    const e = events.find((x) => x.id === r.event_id) ?? fail('event_not_found')
    notPast(r.date)
    if (!eventDays(e, r.date, r.date).length) fail('not_on_that_day')
    const lines = Object.entries(r.tickets).filter(([, n]) => n).map(([type, count]) => {
      if (!(type in e.tickets)) fail('no_such_ticket')
      return { type, count, price: e.tickets[type], total: count * e.tickets[type] }
    })
    const count = lines.reduce((s, l) => s + l.count, 0)
    if (count > e.capacity) fail('not_enough_seats')
    const total = lines.reduce((s, l) => s + l.total, 0)
    const [payNow, later] = split(total)
    return { lines, count, time: e.time, total, pay_now: payNow, pay_at_door: later, seats_left: e.capacity }
  }

  if (method === 'POST' && route === '/transport/quote') {
    const r = JSON.parse(options.body)
    const d = drivers.find((x) => x.id === r.driver_id) ?? fail('driver_not_found')
    notPast(r.date)
    if (r.passengers > d.seats) fail('too_many_passengers')
    const price = routePrice(d, r.start, r.end) ?? fail('no_route')
    const [payNow, later] = split(price)
    return { price, total: price, pay_now: payNow, pay_on_ride: later }
  }
  if (method === 'POST' && route === '/guides/quote') {
    const r = JSON.parse(options.body)
    const g = guides.find((x) => x.id === r.guide_id) ?? fail('guide_not_found')
    notPast(r.date)
    const city = r.city || g.city
    if (!guideCities(g).includes(city)) fail('not_in_city')
    if (r.people > g.max_group) fail('group_too_big')
    const total = r.length === 'half' ? g.half_day_price : g.price
    const [payNow, later] = split(total)
    return { length: r.length, city, total, pay_now: payNow, pay_on_tour: later }
  }

  if (method === 'POST' && route === '/cars/quote') {
    const r = JSON.parse(options.body)
    const car = cars.find((c) => c.id === r.car_id) ?? fail('car_not_found')
    if (r.delivery === 'stay') fail('sign_in')
    const priced = priceRental(car, rentalDays(r.start, r.end), Boolean(r.with_driver), r.delivery)
    const payNow = Math.round(priced.total * 10) / 100
    return { ...priced, pay_now: payNow, pay_on_pickup: priced.total - payNow, deposit: car.deposit, delivery_address: null, stay_reference: null }
  }

  if (method === 'POST' && route === '/quotes') {
    const stay = JSON.parse(options.body)
    const place = places.find((x) => x.id === stay.place_id) ?? fail('place_not_found')
    const day = stay.kind === 'day'
    const from = new Date(`${stay.check_in}T00:00:00`)
    const nights = day ? 1 : Math.round((new Date(`${stay.check_out}T00:00:00`) - from) / 86400000)
    if (!(nights >= 1)) fail('bad_dates')
    if (nights > MAX_NIGHTS) fail('stay_too_long')
    notPast(stay.check_in)
    if (!day && place.min_nights && nights < place.min_nights) fail('min_nights')
    if (stay.guests > place.max_guests) fail('too_many_guests')
    const total = day ? place.day_use_price ?? fail('no_day_use') : nightsTotal(place, from, nights)
    const pay_now = Math.round(total * 10) / 100
    return { nights, price: day ? total : Math.round(total / nights), total, pay_now, pay_on_arrival: total - pay_now, kind: stay.kind ?? 'night', breakdown: [] }
  }
  if (method === 'POST' && route === '/assistant') {
    const message = JSON.parse(options.body).message
    const f = understand(message, meta)
    const found = filter(places, { ...f, amenities: f.amenities.join(',') })
    return { conversation_id: null, fallback: true, reply: '', places: found.slice(0, 6), booking: null, service: 'stays' }
  }
  if (method !== 'GET') fail('demo_only')

  if (route === '/meta') return meta
  if (route === '/services') return services.filter((s) => s.key !== 'medical')  // needs the server
  if (route.startsWith('/medical/')) fail('demo_only')
  if (route === '/cars') return searchCars(cars, params)
  if (route === '/transport') return searchDrivers(drivers, params)
  if (route === '/guides') return searchGuides(guides, params)
  if (route === '/trip-plan') return planTrip(all, params)
  if (route === '/events') return searchEvents(events, params)
  if (route === '/restaurants') {
    const p = Object.fromEntries(new URLSearchParams(params))
    return restaurants.filter((r) => (!p.city || r.city === p.city) && (!p.cuisine || r.cuisine === p.cuisine) && (!p.people || Number(p.people) <= Math.min(r.seats, 20)) && (!p.day || tableTimes(r, p.day).length > 0))
  }
  const oneRestaurant = route.match(/^\/restaurants\/([^/]+)(\/times)?$/)
  if (oneRestaurant) {
    const r = restaurants.find((x) => x.id === decodeURIComponent(oneRestaurant[1])) ?? fail('restaurant_not_found')
    return oneRestaurant[2] ? tableTimes(r, Object.fromEntries(new URLSearchParams(params)).day) : r
  }
  const oneEvent = route.match(/^\/events\/([^/]+)$/)
  if (oneEvent) {
    const e = events.find((x) => x.id === decodeURIComponent(oneEvent[1])) ?? fail('event_not_found')
    return withDates(e, syriaToday(), isoInDays(120), 60)
  }
  const driver = route.match(/^\/transport\/([^/]+)$/)
  if (driver) return drivers.find((d) => d.id === decodeURIComponent(driver[1])) ?? fail('driver_not_found')
  const guide = route.match(/^\/guides\/([^/]+)$/)
  if (guide) return guides.find((g) => g.id === decodeURIComponent(guide[1])) ?? fail('guide_not_found')
  const car = route.match(/^\/cars\/([^/]+)$/)
  if (car && car[1] !== 'my-stays') return cars.find((c) => c.id === decodeURIComponent(car[1])) ?? fail('car_not_found')
  if (route === '/places') {
    let p = params
    if (p.q?.trim()) {  // the search text names a city or a type, or nothing matches (like the server, FE4-02)
      const f = understand(p.q, meta)
      if (!f.type && !f.city) return []
      p = { ...p, type: p.type || f.type || '', city: p.city || f.city || '' }
    }
    return withTotals(filter(places, p), p)
  }
  if (route === '/search') {
    const f = understand(params.q ?? '', meta)
    const found = filter(places, { ...params, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), amenities: [params.amenities, ...f.amenities].filter(Boolean).join(',') })
    return { service: 'stays', source: 'rules', filters: f, places: withTotals(found, params) }
  }
  const one = route.match(/^\/places\/([^/]+)$/)
  if (one) return places.find((x) => x.id === decodeURIComponent(one[1])) ?? fail('place_not_found')
  if (/^\/places\/[^/]+\/reviews$/.test(route)) return []
  return fail('sign_in')
}
