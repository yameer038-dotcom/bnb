import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { AIRPORT_POINTS, DriverCard, usePointName } from '../components/ServiceParts.jsx'
import BackLink from '../components/BackLink.jsx'

const KEYS = ['start', 'end', 'date', 'time', 'passengers', 'vehicle']

function readFilters() {
  const p = hashParams()
  return { ...Object.fromEntries(KEYS.map((key) => [key, p[key] ?? ''])), passengers: p.passengers ?? '2' }
}

/** The query for a driver page: the ride asked for here. */
export function rideQuery(f) {
  const q = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && KEYS.includes(k)))
  return q.size ? `?${q}` : ''
}

/** Cities and airports, for the From and To lists. */
export function PointOptions({ meta }) {
  const name = usePointName(meta)
  return (
    <>
      {AIRPORT_POINTS.map((key) => <option key={key} value={key}>{name(key)}</option>)}
      {Object.keys(meta?.cities ?? {}).map((key) => <option key={key} value={key}>{name(key)}</option>)}
    </>
  )
}

/** #/transport: drivers for a route, cheapest first. */
export default function Transport({ meta }) {
  const { t } = useLang()
  const [filters, setFilters] = useState(readFilters)
  const [drivers, setDrivers] = useState(null)
  const [error, setError] = useState('')
  const set = (changes) => setFilters((f) => ({ ...f, ...changes }))
  const key = JSON.stringify(filters)
  const routed = filters.start && filters.end

  useEffect(() => {
    window.history.replaceState(null, '', `#/transport${rideQuery(filters)}`)
    let stale = false
    setError('')
    const params = routed ? { start: filters.start, end: filters.end } : {}
    servicesApi.drivers({ ...params, passengers: filters.passengers, vehicle: filters.vehicle })
      .then((list) => !stale && setDrivers(list))
      .catch((e) => !stale && (setDrivers([]), setError(e.message)))
    return () => { stale = true }
  }, [key])

  return (
    <section className="cars-page">
      <BackLink />
      <h1>{t.more.ridesTitle}</h1>
      <p className="muted">{t.more.ridesIntro}</p>

      <form className="car-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>{t.more.from}
          <select className="field" value={filters.start} onChange={(e) => set({ start: e.target.value })}>
            <option value="">…</option>
            <PointOptions meta={meta} />
          </select>
        </label>
        <label>{t.more.to}
          <select className="field" value={filters.end} onChange={(e) => set({ end: e.target.value })}>
            <option value="">…</option>
            <PointOptions meta={meta} />
          </select>
        </label>
        <label>{t.more.date}
          <input className="field" type="date" min={today()} value={filters.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label>{t.more.passengers}
          <input className="field" type="number" min="1" max="30" value={filters.passengers} onChange={(e) => set({ passengers: e.target.value })} />
        </label>
      </form>

      <div className="car-filters">
        <div className="chips" role="group" aria-label={t.more.vehicle}>
          <button type="button" className="chip" aria-pressed={!filters.vehicle} onClick={() => set({ vehicle: '' })}>{t.more.anyVehicle}</button>
          {Object.entries(t.more.vehicles).map(([k, label]) => (
            <button type="button" key={k} className="chip" aria-pressed={filters.vehicle === k} onClick={() => set({ vehicle: filters.vehicle === k ? '' : k })}>{label}</button>
          ))}
        </div>
      </div>

      {!routed && <p className="muted">{t.more.pickRoute}</p>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {drivers === null && !error && <p>{t.loading}</p>}
      {drivers?.length > 0 && <h2 className="results-title" aria-live="polite">{drivers.length === 1 ? t.more.foundOneDriver : fill(t.more.foundDrivers, { n: drivers.length })}</h2>}
      {drivers?.length === 0 && !error && <p className="note">{t.more.noDrivers}</p>}
      <div className="grid">
        {drivers?.map((d) => <DriverCard key={d.id} driver={d} query={rideQuery(filters)} />)}
      </div>
    </section>
  )
}
