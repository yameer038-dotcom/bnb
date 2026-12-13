import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n.js'
import { CityScene, PlacePicture } from '../components/Art.jsx'

function Chips({ table, value, allLabel, onPick }) {
  const { lang } = useLang()
  const options = [['', allLabel], ...Object.entries(table).map(([k, row]) => [k, row.name[lang]])]
  return (
    <div className="chips">
      {options.map(([key, label]) => (
        <button type="button" key={key} className="chip" aria-pressed={value === key} onClick={() => onPick(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export default function Home({ meta, filters, setFilters }) {
  const { lang, t } = useLang()
  const { q, type, city } = filters
  const [places, setPlaces] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const params = Object.fromEntries(Object.entries({ q, type, city }).filter(([, v]) => v))
    api
      .places(params, controller.signal)
      .then((list) => {
        setPlaces(list)
        setError(false)
      })
      .catch((e) => e.name !== 'AbortError' && setError(true))
    return () => controller.abort()
  }, [q, type, city])

  const town = meta.cities[city]
  const sceneLabel = town ? `${town.name[lang]} · ${town.landmark[lang]}` : t.tagline

  return (
    <>
      <section className="hero">
        <CityScene city={city} label={sceneLabel} />
        <p className="hero-label">{sceneLabel}</p>
      </section>
      <input
        className="field search"
        type="search"
        value={q}
        placeholder={t.search}
        aria-label={t.searchLabel}
        onChange={(e) => setFilters({ q: e.target.value, type: '', city: '' })}
      />
      <Chips table={meta.types} value={type} allLabel={t.all} onPick={(k) => setFilters({ ...filters, q: '', type: k })} />
      <Chips table={meta.cities} value={city} allLabel={t.anywhere} onPick={(k) => setFilters({ ...filters, q: '', city: k })} />

      {error && <p className="note error" role="alert">{t.errors.server}</p>}
      {!error && places === null && <p>{t.loading}</p>}
      {places?.length === 0 && <p className="note">{t.none}</p>}
      <div className="grid">
        {places?.map((p) => (
          <a key={p.id} className="card" href={`#/place/${p.id}`}>
            <PlacePicture type={p.type} />
            <span className="between">
              <strong>{p.name[lang]}</strong>
              <span><strong>{money(p.price)}</strong> <span className="muted">{t.night}</span></span>
            </span>
            <span className="muted">{p.where[lang]}</span>
          </a>
        ))}
      </div>
    </>
  )
}
