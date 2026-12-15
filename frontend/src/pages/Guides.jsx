import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { DRIVER_LANGUAGES, languageName } from '../components/CarParts.jsx'
import { GuideCard } from '../components/ServiceParts.jsx'
import BackLink from '../components/BackLink.jsx'

const KEYS = ['city', 'day', 'language', 'specialty', 'people']

export function tourQuery(f) {
  const q = new URLSearchParams()
  if (f.day || f.date) q.set('date', f.day || f.date)
  if (f.people) q.set('people', f.people)
  if (f.city) q.set('city', f.city)
  if (f.length) q.set('length', f.length)
  return q.size ? `?${q}` : ''
}

/** #/guides: tourist guides by city, day, language and interest. */
export default function Guides({ meta }) {
  const { t, tr } = useLang()
  const [filters, setFilters] = useState(() => {
    const p = hashParams()
    return Object.fromEntries(KEYS.map((key) => [key, p[key] ?? '']))
  })
  const [guides, setGuides] = useState(null)
  const [error, setError] = useState('')
  const set = (changes) => setFilters((f) => ({ ...f, ...changes }))
  const key = JSON.stringify(filters)

  useEffect(() => {
    const shown = Object.entries(filters).filter(([, v]) => v)
    window.history.replaceState(null, '', `#/guides${shown.length ? `?${new URLSearchParams(shown)}` : ''}`)
    let stale = false
    setError('')
    servicesApi.guides(filters)
      .then((list) => !stale && setGuides(list))
      .catch((e) => !stale && (setGuides([]), setError(e.message)))
    return () => { stale = true }
  }, [key])

  return (
    <section className="cars-page">
      <BackLink />
      <h1>{t.more.guidesTitle}</h1>
      <p className="muted">{t.more.guidesIntro}</p>

      <form className="car-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>{t.more.city}
          <select className="field" value={filters.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">{t.more.anyCity}</option>
            {Object.entries(meta?.cities ?? {}).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
          </select>
        </label>
        <label>{t.more.day}
          <input className="field" type="date" min={today()} value={filters.day} onChange={(e) => set({ day: e.target.value })} />
        </label>
        <label>{t.more.language}
          <select className="field" value={filters.language} onChange={(e) => set({ language: e.target.value })}>
            <option value="">{t.more.anyLanguage}</option>
            {DRIVER_LANGUAGES.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
          </select>
        </label>
        <label>{t.more.people}
          <input className="field" type="number" min="1" max="60" value={filters.people} onChange={(e) => set({ people: e.target.value })} />
        </label>
      </form>

      <div className="car-filters">
        <div className="chips" role="group" aria-label={t.more.specialty}>
          <button type="button" className="chip" aria-pressed={!filters.specialty} onClick={() => set({ specialty: '' })}>{t.more.anySpecialty}</button>
          {Object.entries(t.more.specialties).map(([k, label]) => (
            <button type="button" key={k} className="chip" aria-pressed={filters.specialty === k} onClick={() => set({ specialty: filters.specialty === k ? '' : k })}>{label}</button>
          ))}
        </div>
      </div>

      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {guides === null && !error && <p>{t.loading}</p>}
      {guides?.length > 0 && <h2 className="results-title" aria-live="polite">{guides.length === 1 ? t.more.foundOneGuide : fill(t.more.foundGuides, { n: guides.length })}</h2>}
      {guides?.length === 0 && !error && <p className="note">{t.more.noGuides}</p>}
      <div className="grid">
        {guides?.map((g) => <GuideCard key={g.id} guide={g} query={tourQuery(filters)} />)}
      </div>
    </section>
  )
}
