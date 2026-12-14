import { useEffect, useState } from 'react'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { datesText, hashParams, nextDay, today } from '../stayDates.js'
import { fill } from '../talkApi.js'

// Shared pieces of the car rental pages: the drawn car, driver languages, the rental
// options (dates, driver, delivery, the guest's stay) and the server's quote for them.

const wheel = (x, r = 18) => (
  <g key={x}>
    <circle cx={x} cy={150 - r} r={r} style={{ fill: 'var(--deep)' }} />
    <circle cx={x} cy={150 - r} r={r * 0.45} fill="#fff7e8" />
  </g>
)

// Side views drawn for this app, one per category: no brands, no logos.
const SHAPES = {
  small: {
    body: 'M70 132V108Q70 96 84 94L112 90L138 66Q144 60 154 60H214Q224 60 230 70L244 92Q250 96 250 108V132Z',
    windows: ['M118 90L142 68H178V90Z', 'M184 68H212Q220 68 224 76L234 90H184Z'],
    wheels: [108, 214], front: 244, back: 72, light: 100,
  },
  family: {
    body: 'M40 132V112Q40 100 54 98L100 92L130 66Q136 60 146 60H206Q216 60 222 66L248 92L270 96Q280 98 280 110V132Z',
    windows: ['M108 92L134 68H172V92Z', 'M178 68H204Q212 68 216 74L234 92H178Z'],
    wheels: [86, 234], front: 274, back: 42, light: 104,
  },
  suv: {
    body: 'M40 134V96Q40 86 52 84L78 82L98 52Q102 46 112 46H244Q256 46 260 56L272 84Q280 88 280 100V134Z',
    windows: ['M88 82L104 56H160V82Z', 'M166 56H210V82H166Z', 'M216 56H244Q250 56 252 62L260 82H216Z'],
    wheels: [92, 232], r: 21, front: 274, back: 42, light: 92, rack: true,
  },
  van: {
    body: 'M30 134V80Q30 70 40 66L64 44Q70 38 80 38H276Q290 38 290 52V134Z',
    windows: ['M44 72L68 48H104V72Z', 'M112 48H164V72H112Z', 'M172 48H224V72H172Z', 'M232 48H280V72H232Z'],
    wheels: [80, 246], r: 19, front: 34, back: 284, light: 84, flip: true,
  },
  luxury: {
    body: 'M28 132V114Q28 104 42 102L96 96L130 70Q138 64 150 64H206Q218 64 226 72L256 96L280 100Q292 102 292 114V132Z',
    windows: ['M106 96L134 72H176V96Z', 'M182 72H204Q214 72 220 78L238 96H182Z'],
    wheels: [82, 240], front: 286, back: 30, light: 108, stripe: true,
  },
}

/** A drawn car for its category, in the page's colours. */
export function CarPicture({ category = 'family', label }) {
  const s = SHAPES[category] ?? SHAPES.family
  const lightY = s.light
  return (
    <svg className="picture car-picture" viewBox="0 0 320 180" role="img" aria-label={label} aria-hidden={label ? undefined : true}>
      {/* Sky and road reach past the drawing, so wide or tall frames stay filled. */}
      <rect x="-1000" y="-1000" width="2320" height="1150" style={{ fill: 'var(--sky)' }} />
      <circle cx="262" cy="40" r="16" fill="#f7dfb8" />
      <rect x="-1000" y="150" width="2320" height="1000" fill="#e6dfd0" />
      <path d={Array.from({ length: 30 }, (_, i) => `M${i * 80 - 1180} 166h40`).join('')} stroke="#fff" strokeWidth="4" />
      <ellipse cx="160" cy="151" rx="132" ry="6" fill="rgba(29,36,32,0.15)" />
      {/* Every car faces the same way; the van is drawn facing the other way, so it is mirrored. */}
      <g transform={s.flip ? 'translate(320 0) scale(-1 1)' : undefined}>
        {s.rack && <rect x="114" y="39" width="118" height="5" rx="2" style={{ fill: 'var(--deep)' }} />}
        <path d={s.body} style={{ fill: 'var(--main)' }} />
        {s.windows.map((d) => <path key={d} d={d} fill="#fff7e8" opacity="0.9" />)}
        {s.stripe && <path d="M40 112H284" stroke="#fff7e8" strokeWidth="2" opacity="0.6" />}
        <rect x={s.front - 6} y={lightY} width="12" height="7" rx="3" fill="#e9a23b" />
        <rect x={s.back - 4} y={lightY} width="8" height="7" rx="3" fill="#c0392b" />
        {s.wheels.map((x) => wheel(x, s.r))}
      </g>
    </svg>
  )
}

// Languages a driver may speak, each in its own language.
const LANGUAGE_NAMES = { ar: 'العربية', en: 'English', fr: 'Français', de: 'Deutsch', ru: 'Русский', tr: 'Türkçe', ku: 'Kurdî' }
export const DRIVER_LANGUAGES = Object.keys(LANGUAGE_NAMES)
export const languageName = (code) => LANGUAGE_NAMES[code] ?? code

/** The driver's languages as small chips, each written in that language. */
export function DriverLanguages({ codes }) {
  const { t } = useLang()
  if (!codes?.length) return null
  return (
    <ul className="lang-chips" aria-label={t.svc.driverLangs}>
      {codes.map((code) => (
        <li key={code} lang={code} dir={code === 'ar' ? 'rtl' : 'ltr'}>
          <span className="lang-code" aria-hidden="true">{code.toUpperCase()}</span>{LANGUAGE_NAMES[code] ?? code}
        </li>
      ))}
    </ul>
  )
}

export const daysText = (t, n) => (n === 1 ? t.svc.daysOne : fill(t.svc.daysN, { n }))

/** "Kia Rio · 2019" style facts as short labels. */
export function carFacts(t, car) {
  return [
    t.svc.categories[car.category],
    fill(t.svc.seatCount, { n: car.seats }),
    t.svc.gearboxes[car.gearbox],
    t.svc.fuels[car.fuel],
    car.ac && t.svc.ac,
  ].filter(Boolean)
}

/** Delivery choices a car offers, with their fees: pick-up (free), airports, the guest's stay. */
export function deliveryOptions(car) {
  return [
    ['pickup', 0],
    ...Object.entries(car.airport_fees ?? {}).map(([airport, fee]) => [`airport_${airport}`, fee]),
    ...(car.stay_fee != null ? [['stay', car.stay_fee]] : []),
  ]
}

const inDays = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

/** The rental chosen so far, from the address (for example from the cars search or a place page). */
export function readRental(car) {
  const p = hashParams()
  const start = p.start || inDays(7)
  const end = p.end && p.end > start ? p.end : nextDay(nextDay(nextDay(start)))
  const delivery = deliveryOptions(car).some(([key]) => key === p.delivery) ? p.delivery : 'pickup'
  return { start, end, driver: p.driver === '1' && Boolean(car.driver_price), delivery, stay: p.stay ?? '' }
}

export function rentalQuery({ start, end, driver, delivery, stay }) {
  const q = new URLSearchParams({ start, end })
  if (driver) q.set('driver', '1')
  if (delivery && delivery !== 'pickup') q.set('delivery', delivery)
  if (delivery === 'stay' && stay) q.set('stay', stay)
  return `?${q}`
}

export const rentalBody = (carId, { start, end, driver, delivery, stay }) => ({
  car_id: carId, start, end, with_driver: driver, delivery, stay_reference: delivery === 'stay' ? stay || null : null,
})

/** The server's price for the rental; none while a stay is still to be picked. */
export function useCarQuote(car, rental) {
  const [state, setState] = useState({ quote: null, error: '' })
  const waiting = rental.delivery === 'stay' && !rental.stay
  const key = JSON.stringify(rentalBody(car.id, rental))
  useEffect(() => {
    let stale = false
    setState({ quote: null, error: '' })
    if (waiting) return
    servicesApi.quote(JSON.parse(key))
      .then((quote) => !stale && setState({ quote, error: '' }))
      .catch((e) => !stale && setState({ quote: null, error: e.message }))
    return () => { stale = true }
  }, [key, waiting])
  return { ...state, waiting }
}

/** Delivery to the guest's stay: pick one of their booked stays in the car's city that overlaps the rental. */
function StayPicker({ car, rental, onChange }) {
  const { t, tr, lang } = useLang()
  const { user } = useUser()
  const [stays, setStays] = useState(null)
  useEffect(() => {
    if (!user) return
    let stale = false
    setStays(null)
    servicesApi.myStays(rental.start, rental.end)
      .then((list) => {
        if (stale) return
        const here = list.filter((s) => s.city === car.city)
        setStays(here)
        if (!here.some((s) => s.reference === rental.stay)) onChange({ stay: here[0]?.reference ?? '' })
      })
      .catch(() => !stale && setStays([]))
    return () => { stale = true }
  }, [user?.id, rental.start, rental.end, car.city])

  if (user === undefined) return null
  if (!user) return <p className="note">{t.svc.signInForStay} <a href="#/signin">{t.signIn}</a></p>
  if (stays === null) return <p className="muted">{t.loading}</p>
  if (!stays.length) return <p className="note">{t.svc.noStays}</p>
  const chosen = stays.find((s) => s.reference === rental.stay)
  return (
    <>
      <label>{t.svc.chooseStay}
        <select className="field" value={rental.stay} onChange={(e) => onChange({ stay: e.target.value })}>
          {stays.map((s) => (
            <option key={s.reference} value={s.reference}>{tr(s.place_name)} · {datesText(s.check_in, s.check_out, lang)}</option>
          ))}
        </select>
      </label>
      {chosen && <p className="muted">{t.svc.deliverTo}: <bdi>{tr(chosen.area)}</bdi></p>}
    </>
  )
}

/** Dates, driver and delivery for one car. */
export function RentalOptions({ car, rental, onChange }) {
  const { t } = useLang()
  const set = (changes) => onChange({ ...rental, ...changes })
  return (
    <div className="stack rental-options">
      <div className="two">
        <label>{t.svc.pickupDate}
          <input className="field" type="date" required min={today()} value={rental.start}
            onChange={(e) => set({ start: e.target.value, end: rental.end > e.target.value ? rental.end : nextDay(e.target.value) })} />
        </label>
        <label>{t.svc.dropoffDate}
          <input className="field" type="date" required min={nextDay(rental.start)} value={rental.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
      </div>
      {car.driver_price ? (
        <label className="check">
          <input type="checkbox" checked={rental.driver} onChange={(e) => set({ driver: e.target.checked })} />
          <span>{fill(t.svc.includeDriver, { price: money(car.driver_price) })}</span>
        </label>
      ) : null}
      <label>{t.svc.delivery}
        <select className="field" value={rental.delivery} onChange={(e) => set({ delivery: e.target.value })}>
          {deliveryOptions(car).map(([key, fee]) => (
            <option key={key} value={key}>{t.svc.deliveries[key]} · {fee ? `\u2066+${money(fee)}\u2069` : t.svc.free}</option>
          ))}
        </select>
      </label>
      {rental.delivery === 'stay' && <StayPicker car={car} rental={rental} onChange={set} />}
    </div>
  )
}

/** The price lines of a quote. */
export function CarPriceLines({ quote }) {
  const { t } = useLang()
  return (
    <dl className="car-lines">
      <div className="between"><dt>{daysText(t, quote.days)} × {money(quote.price)}</dt><dd>{money(quote.car_total)}</dd></div>
      {quote.with_driver && <div className="between"><dt>{t.svc.driver}: {daysText(t, quote.days)} × {money(quote.driver_price)}</dt><dd>{money(quote.driver_total)}</dd></div>}
      {quote.delivery_fee > 0 && <div className="between"><dt>{t.svc.deliveries[quote.delivery]}</dt><dd>{money(quote.delivery_fee)}</dd></div>}
      <div className="between total"><dt>{t.svc.total}</dt><dd>{money(quote.total)}</dd></div>
      <div className="between"><dt>{t.payNow}</dt><dd>{money(quote.pay_now)}</dd></div>
      <div className="between"><dt>{t.svc.payPickup}</dt><dd>{money(quote.pay_on_pickup)}</dd></div>
      {quote.deposit ? <div className="between muted"><dt>{t.svc.depositLine}</dt><dd>{money(quote.deposit)}</dd></div> : null}
    </dl>
  )
}
