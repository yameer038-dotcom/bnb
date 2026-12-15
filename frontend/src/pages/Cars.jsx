import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, nextDay, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import CarCard from '../components/CarCard.jsx'
import BackLink from '../components/BackLink.jsx'

const KEYS = ['city', 'start', 'end', 'driver', 'category', 'seats', 'gearbox', 'delivery']
const CATEGORIES = ['small', 'family', 'suv', 'van', 'luxury']
const DELIVERIES = ['pickup', 'airport', 'airport_damascus', 'airport_aleppo', 'airport_latakia', 'stay']

/** What to search for, kept in the address so it can be shared (#/cars?city=aleppo&start=...). */
function readFilters() {
  const p = hashParams()
  return Object.fromEntries(KEYS.map((key) => [key, p[key] ?? '']))
}

/** The query for a car page: the dates, driver and delivery chosen here. */
function carQuery(f) {
  if (!f.start || !f.end) return ''
  const q = new URLSearchParams({ start: f.start, end: f.end })
  if (f.driver === '1') q.set('driver', '1')
  if (f.delivery && f.delivery !== 'airport') q.set('delivery', f.delivery)
  return `?${q}`
}

/** #/cars: search cars by city and dates, with filters; totals for the dates. */
export default function Cars({ meta }) {
  const { t, tr } = useLang()
  const [filters, setFilters] = useState(readFilters)
  const [cars, setCars] = useState(null)
  const [error, setError] = useState('')
  const set = (changes) => setFilters((f) => ({ ...f, ...changes }))
  const key = JSON.stringify(filters)

  useEffect(() => {
    const shown = Object.entries(filters).filter(([, v]) => v)
    window.history.replaceState(null, '', `#/cars${shown.length ? `?${new URLSearchParams(shown)}` : ''}`)
    const { driver, start, end, ...rest } = filters
    const dated = start && end && end > start ? { start, end } : {}
    let stale = false
    setError('')
    servicesApi.cars({ ...rest, ...dated, with_driver: driver })
      .then((list) => !stale && setCars(list))
      .catch((e) => !stale && (setCars([]), setError(e.message)))
    return () => { stale = true }
  }, [key])

  const cities = Object.entries(meta?.cities ?? {})
  const filtered = ['category', 'seats', 'gearbox', 'delivery'].some((k) => filters[k])
  const dated = filters.start && filters.end

  return (
    <section className="cars-page">
      <BackLink />
      <h1>{t.svc.carsTitle}</h1>
      <p className="muted">{t.svc.carsIntro}</p>

      <form className="car-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>{t.svc.pickupCity}
          <select className="field" value={filters.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">{t.svc.anyCity}</option>
            {cities.map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
          </select>
        </label>
        <label>{t.svc.pickupDate}
          <input className="field" type="date" min={today()} value={filters.start}
            onChange={(e) => set({ start: e.target.value, end: filters.end && filters.end > e.target.value ? filters.end : '' })} />
        </label>
        <label>{t.svc.dropoffDate}
          <input className="field" type="date" min={filters.start ? nextDay(filters.start) : today()} value={filters.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
        <label>{t.svc.driver}
          <select className="field" value={filters.driver} onChange={(e) => set({ driver: e.target.value })}>
            <option value="">{t.svc.driverAny}</option>
            <option value="1">{t.svc.withDriver}</option>
            <option value="0">{t.svc.selfDrive}</option>
          </select>
        </label>
      </form>

      <div className="car-filters" role="group" aria-label={t.searchUi.filters}>
        <div className="chips" role="group" aria-label={t.svc.category}>
          <button type="button" className="chip" aria-pressed={!filters.category} onClick={() => set({ category: '' })}>{t.svc.anyCategory}</button>
          {CATEGORIES.map((c) => (
            <button type="button" key={c} className="chip" aria-pressed={filters.category === c} onClick={() => set({ category: filters.category === c ? '' : c })}>{t.svc.categories[c]}</button>
          ))}
        </div>
        <div className="car-selects">
          <select className="field" aria-label={t.svc.seats} value={filters.seats} onChange={(e) => set({ seats: e.target.value })}>
            <option value="">{t.svc.seats}: {t.svc.any}</option>
            {[4, 5, 7, 9].map((n) => <option key={n} value={n}>{fill(t.svc.seatsMin, { n })}</option>)}
          </select>
          <select className="field" aria-label={t.svc.gearbox} value={filters.gearbox} onChange={(e) => set({ gearbox: e.target.value })}>
            <option value="">{t.svc.gearbox}: {t.svc.any}</option>
            {Object.entries(t.svc.gearboxes).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <select className="field" aria-label={t.svc.delivery} value={filters.delivery} onChange={(e) => set({ delivery: e.target.value })}>
            <option value="">{t.svc.delivery}: {t.svc.any}</option>
            {DELIVERIES.map((k) => <option key={k} value={k}>{k === 'airport' ? t.svc.anyAirport : t.svc.deliveries[k]}</option>)}
          </select>
          {filtered && <button type="button" className="link" onClick={() => set({ category: '', seats: '', gearbox: '', delivery: '' })}>{t.svc.clear}</button>}
        </div>
      </div>

      {!dated && <p className="muted">{t.svc.datesHint}</p>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {cars === null && !error && <p>{t.loading}</p>}
      {cars?.length > 0 && <h2 className="results-title" aria-live="polite">{cars.length === 1 ? t.svc.foundOne : fill(t.svc.found, { n: cars.length })}</h2>}
      {cars?.length === 0 && !error && <p className="note">{t.svc.noCars}</p>}
      <div className="grid">
        {cars?.map((car) => <CarCard key={car.id} car={car} query={carQuery(filters)} />)}
      </div>
    </section>
  )
}
