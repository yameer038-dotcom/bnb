// The view-only demo website: no server. Reads go to saved data (demo-data/*.json,
// written by tools/build_demo_data.py); anything that would change data says it's a demo.
// Built with VITE_DEMO=1 (npm run build:demo).

export const DEMO = import.meta.env.VITE_DEMO === '1'

let data
const load = () => {
  const base = import.meta.env.BASE_URL
  data ??= Promise.all(['meta', 'places'].map((name) => fetch(`${base}demo-data/${name}.json`).then((r) => r.json())))
    .then(([meta, places]) => ({ meta, places }))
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
function withTotals(places, p) {
  if (!p.check_in || !p.check_out) return places
  const start = new Date(`${p.check_in}T00:00:00`)
  const nights = Math.round((new Date(`${p.check_out}T00:00:00`) - start) / 86400000)
  if (nights < 1) return places
  return places.filter((x) => !x.min_nights || nights >= x.min_nights).map((x) => {
    let total = 0
    for (let i = 0; i < nights; i++) {
      const day = new Date(start.getTime() + i * 86400000).getDay()
      total += (day === 5 || day === 6) && x.weekend_price ? x.weekend_price : x.price
    }
    return { ...x, stay_total: total, stay_nights: nights }
  })
}

const fail = (code) => {
  throw new Error(code)
}

export async function demoRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const [route, query = ''] = path.split('?')
  const params = Object.fromEntries(new URLSearchParams(query))
  const { meta, places } = await load()

  if (method === 'POST' && route === '/quotes') {
    const stay = JSON.parse(options.body)
    const place = places.find((x) => x.id === stay.place_id) ?? fail('place_not_found')
    const day = stay.kind === 'day'
    const nights = day ? 1 : Math.round((new Date(stay.check_out) - new Date(stay.check_in)) / 86400000)
    if (nights < 1) fail('bad_dates')
    if (stay.guests > place.max_guests) fail('too_many_guests')
    const total = day ? place.day_use_price ?? fail('no_day_use') : nights * place.price
    const pay_now = Math.round(total * 10) / 100
    return { nights, price: day ? total : place.price, total, pay_now, pay_on_arrival: total - pay_now, kind: stay.kind ?? 'night', breakdown: [] }
  }
  if (method === 'POST' && route === '/assistant') {
    const message = JSON.parse(options.body).message
    const f = understand(message, meta)
    const found = filter(places, { ...f, amenities: f.amenities.join(',') })
    return { conversation_id: null, fallback: true, reply: '', places: found.slice(0, 6), booking: null, service: 'stays' }
  }
  if (method !== 'GET') fail('demo_only')

  if (route === '/meta') return meta
  if (route === '/places') return withTotals(filter(places, params), params)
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
