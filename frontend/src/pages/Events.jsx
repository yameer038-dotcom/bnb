import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { EventCard } from '../components/EventParts.jsx'
import BackLink from '../components/BackLink.jsx'

const KEYS = ['city', 'start', 'end', 'category', 'family']
const CATEGORIES = ['music', 'heritage', 'food', 'festival', 'family', 'sport', 'art']

/** #/events: events by city, dates and kind, soonest first. */
export default function Events({ meta }) {
  const { t, tr } = useLang()
  const [filters, setFilters] = useState(() => {
    const p = hashParams()
    return Object.fromEntries(KEYS.map((key) => [key, p[key] ?? '']))
  })
  const [events, setEvents] = useState(null)
  const [error, setError] = useState('')
  const set = (changes) => setFilters((f) => ({ ...f, ...changes }))
  const key = JSON.stringify(filters)

  useEffect(() => {
    const shown = Object.entries(filters).filter(([, v]) => v)
    window.history.replaceState(null, '', `#/events${shown.length ? `?${new URLSearchParams(shown)}` : ''}`)
    let stale = false
    setError('')
    servicesApi.events({ ...filters, family: filters.family === '1' ? 'true' : '' })
      .then((list) => !stale && setEvents(list))
      .catch((e) => !stale && (setEvents([]), setError(e.message)))
    return () => { stale = true }
  }, [key])

  // With dates chosen, each card opens on the first of its dates in that range.
  const query = (e) => (filters.start && e.upcoming[0] ? `?date=${e.upcoming[0].date}` : '')

  return (
    <section className="cars-page">
      <BackLink />
      <h1>{t.ev.title}</h1>
      <p className="muted">{t.ev.intro}</p>
      <form className="car-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>{t.more.city}
          <select className="field" value={filters.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">{t.more.anyCity}</option>
            {Object.entries(meta?.cities ?? {}).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
          </select>
        </label>
        <label>{t.ev.when}
          <input className="field" type="date" min={today()} value={filters.start} onChange={(e) => set({ start: e.target.value, end: filters.end && filters.end >= e.target.value ? filters.end : '' })} />
        </label>
        <label>{t.ev.until}
          <input className="field" type="date" min={filters.start || today()} value={filters.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
        <label className="check event-family">
          <input type="checkbox" checked={filters.family === '1'} onChange={(e) => set({ family: e.target.checked ? '1' : '' })} /> {t.ev.familyOnly}
        </label>
      </form>
      <div className="car-filters">
        <div className="chips" role="group" aria-label={t.ev.title}>
          <button type="button" className="chip" aria-pressed={!filters.category} onClick={() => set({ category: '' })}>{t.ev.allKinds}</button>
          {CATEGORIES.map((c) => (
            <button type="button" key={c} className="chip" aria-pressed={filters.category === c} onClick={() => set({ category: filters.category === c ? '' : c })}>{t.ev.categories[c]}</button>
          ))}
        </div>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {events === null && !error && <p>{t.loading}</p>}
      {events?.length > 0 && <h2 className="results-title" aria-live="polite">{events.length === 1 ? t.ev.foundOne : fill(t.ev.foundN, { n: events.length })}</h2>}
      {events?.length === 0 && !error && <p className="note">{t.ev.noEvents}</p>}
      <div className="grid">{events?.map((e) => <EventCard key={e.id} event={e} query={query(e)} />)}</div>
    </section>
  )
}
