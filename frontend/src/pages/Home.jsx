import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { CityScene } from '../components/Art.jsx'
import Cover from '../components/Cover.jsx'
import { SearchIcon, SunIcon, categoryIcons } from '../components/Icons.jsx'

export default function Home({ meta, filters, setFilters }) {
  const { t, tr } = useLang()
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
  const types = [['', t.all], ...Object.entries(meta.types).map(([k, row]) => [k, tr(row.name)])]
  const cities = [['', t.anywhere], ...Object.entries(meta.cities).map(([k, row]) => [k, tr(row.name)])]

  return (
    <>
      <form className="searchbar" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>
          <span className="searchbar-label">{t.where}</span>
          <input
            type="search"
            value={q}
            placeholder={t.search}
            aria-label={t.searchLabel}
            onChange={(e) => setFilters({ q: e.target.value, type: '', city: '' })}
          />
        </label>
        <button className="searchbar-go" aria-label={t.searchSubmit}><SearchIcon size={20} /></button>
      </form>

      <nav className="categories" aria-label={t.typeOfPlace}>
        {types.map(([key, label]) => {
          const CategoryIcon = categoryIcons[key]
          return (
            <button type="button" key={key} className="category" aria-pressed={type === key} onClick={() => setFilters({ ...filters, q: '', type: key })}>
              <CategoryIcon />
              <span>{label}</span>
            </button>
          )
        })}
      </nav>

      <div className="chips" role="group" aria-label={t.city}>
        {cities.map(([key, label]) => (
          <button type="button" key={key} className="chip" aria-pressed={city === key} onClick={() => setFilters({ ...filters, q: '', city: key })}>
            {label}
          </button>
        ))}
      </div>

      {town && (
        <section className="banner">
          <CityScene city={city} label={`${tr(town.name)} · ${tr(town.landmark)}`} />
          <p><strong>{tr(town.name)}</strong> <span>{tr(town.landmark)}</span></p>
        </section>
      )}

      {error && <p className="note error" role="alert">{t.errors.server}</p>}
      {!error && places === null && <p>{t.loading}</p>}
      {places?.length === 0 && <p className="note">{t.none}</p>}
      <div className="grid">
        {places?.map((p) => (
          <a key={p.id} className="card" href={`#/place/${p.id}`}>
            <span className="card-photo">
              <Cover place={p} />
              {p.amenities.includes('solar') && <span className="badge"><SunIcon size={16} />{t.amenityNames.solar}</span>}
            </span>
            <span className="card-title">{tr(p.name)}</span>
            <span className="muted">{t.typeIn.replace('{type}', tr(meta.types[p.type].name)).replace('{city}', tr(meta.cities[p.city].name))}</span>
            <span className="muted">{tr(p.where)}</span>
            <span className="card-price"><strong>{money(p.price)}</strong> {t.night}</span>
          </a>
        ))}
      </div>
    </>
  )
}
