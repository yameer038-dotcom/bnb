import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { CityScene } from '../components/Art.jsx'
import Cover from '../components/Cover.jsx'
import { SearchIcon, SunIcon, categoryIcons } from '../components/Icons.jsx'
import { PriceMap } from '../components/MapView.jsx'

// Short searches ("Damascus", "chalet latakia") update as you type, for free.
// Longer ones wait for Enter and go to smart search, which may ask Claude Haiku.
const isShort = (text) => text.trim().split(/\s+/).filter(Boolean).length < 3

export default function Home({ meta, filters, setFilters }) {
  const { t, tr } = useLang()
  const { q, type, city, smart } = filters
  const [text, setText] = useState(smart?.query ?? q)
  const [places, setPlaces] = useState(null)
  const [error, setError] = useState(false)
  const [searching, setSearching] = useState(false)
  // The map starts open on wide screens; on phones it replaces the list when opened.
  const [showMap, setShowMap] = useState(() => window.innerWidth > 900)
  const [followMap, setFollowMap] = useState(true)
  const [bounds, setBounds] = useState(null)
  const [activeId, setActiveId] = useState(null)

  useEffect(() => {
    if (smart) return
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
  }, [q, type, city, smart])

  function type_(value) {
    setText(value)
    if (isShort(value)) setFilters({ q: value, type: '', city: '' })
  }

  async function submit(event) {
    event.preventDefault()
    if (isShort(text)) return setFilters({ q: text, type: '', city: '' })
    setSearching(true)
    try {
      const result = await api.search(text)
      setFilters({ q: '', type: '', city: '', smart: { query: text, ...result } })
      setError(false)
    } catch {
      setError(true)
    } finally {
      setSearching(false)
    }
  }

  function pick(next) {
    setText('')
    setFilters({ q: '', type, city, ...next, smart: null })
  }

  const town = meta.cities[city]
  const types = [['', t.all], ...Object.entries(meta.types).map(([k, row]) => [k, tr(row.name)])]
  const cities = [['', t.anywhere], ...Object.entries(meta.cities).map(([k, row]) => [k, tr(row.name)])]
  const shown = smart ? smart.places : places
  const visible = showMap && followMap && bounds && shown ? shown.filter((p) => p.lat != null && bounds.contains([p.lat, p.lng])) : shown

  function popup(p) {
    // Built as elements, not HTML text, so a host's listing name can't inject markup.
    const link = document.createElement('a')
    link.href = `#/place/${p.id}`
    link.className = 'map-popup'
    const name = document.createElement('strong')
    name.textContent = tr(p.name)
    const price = document.createElement('span')
    price.textContent = `${money(p.price)} ${t.night}`
    link.append(name, price)
    return link
  }

  // What smart search understood, as short labels.
  const f = smart?.filters
  const understood = f ? [
    f.type && tr(meta.types[f.type].name),
    f.city && tr(meta.cities[f.city].name),
    f.guests && t.guestsMin.replace('{n}', f.guests),
    f.min_bedrooms && t.bedroomsMin.replace('{n}', f.min_bedrooms),
    f.max_price && t.upTo.replace('{n}', money(f.max_price)),
    ...f.amenities.map((a) => t.amenityNames[a]),
    ...f.keywords,
  ].filter(Boolean) : []

  return (
    <>
      <form className="searchbar" role="search" onSubmit={submit}>
        <label>
          <span className="searchbar-label">{t.where}</span>
          <input type="search" value={text} placeholder={t.search} aria-label={t.searchLabel} onChange={(e) => type_(e.target.value)} />
        </label>
        <button className="searchbar-go" aria-label={t.searchSubmit} disabled={searching}><SearchIcon size={20} /></button>
      </form>
      {!smart && !isShort(text) && <p className="search-hint muted">{searching ? t.searching : t.pressEnter}</p>}

      <nav className="categories" aria-label={t.typeOfPlace}>
        {types.map(([key, label]) => {
          const CategoryIcon = categoryIcons[key]
          return (
            <button type="button" key={key} className="category" aria-pressed={!smart && type === key} onClick={() => pick({ type: key })}>
              <CategoryIcon />
              <span>{label}</span>
            </button>
          )
        })}
      </nav>

      <div className="chips" role="group" aria-label={t.city}>
        {cities.map(([key, label]) => (
          <button type="button" key={key} className="chip" aria-pressed={!smart && city === key} onClick={() => pick({ city: key })}>
            {label}
          </button>
        ))}
      </div>

      {smart && (
        <div className="understood" role="status">
          {smart.source === 'ai' && <span className="smart-label">{t.smartLabel}</span>}
          <span>{t.understood}</span>
          {understood.length ? understood.map((label) => <span key={label} className="pill">{label}</span>) : <span className="pill">{t.all}</span>}
          <button type="button" className="link" onClick={() => pick({ type: '', city: '' })}>{t.clearSearch}</button>
        </div>
      )}
      {smart?.service === 'other' && <p className="note">{t.otherService}</p>}

      {!smart && town && (
        <section className="banner">
          <CityScene city={city} label={`${tr(town.name)} · ${tr(town.landmark)}`} />
          <p><strong>{tr(town.name)}</strong> <span>{tr(town.landmark)}</span></p>
        </section>
      )}

      {error && <p className="note error" role="alert">{t.errors.server}</p>}
      {!error && shown === null && <p>{t.loading}</p>}
      {shown?.length === 0 && smart?.service !== 'other' && <p className="note">{t.none}</p>}
      <div className={`results${showMap ? ' with-map' : ''}`}>
      <div className="results-list">
      {showMap && shown?.length > 0 && (
        <div className="map-bar">
          <label className="check-inline"><input type="checkbox" checked={followMap} onChange={(e) => setFollowMap(e.target.checked)} /> {t.searchAsMove}</label>
          {followMap && visible && <span className="muted">{t.placesInArea.replace('{n}', visible.length)}</span>}
        </div>
      )}
      <div className="grid">
        {visible?.map((p) => (
          <a key={p.id} className={`card${activeId === p.id ? ' active' : ''}`} href={`#/place/${p.id}`} onMouseEnter={() => setActiveId(p.id)} onMouseLeave={() => setActiveId(null)} onFocus={() => setActiveId(p.id)} onBlur={() => setActiveId(null)}>
            <span className="card-photo">
              <Cover place={p} tag />
              {p.amenities.includes('solar') && <span className="badge"><SunIcon size={16} />{t.amenityNames.solar}</span>}
            </span>
            <span className="card-title">{tr(p.name)}</span>
            <span className="muted">{t.typeIn.replace('{type}', tr(meta.types[p.type].name)).replace('{city}', tr(meta.cities[p.city].name))}</span>
            <span className="muted">{tr(p.where)}</span>
            <span className="card-price"><strong>{money(p.price)}</strong> {t.night}</span>
          </a>
        ))}
      </div>
      </div>
      {showMap && shown && (
        <div className="results-map">
          <PriceMap places={shown} label={t.mapLabel} activeId={activeId} onBounds={setBounds} popup={popup} onPinHover={setActiveId} cityLabel={(c) => tr(meta.cities[c].name)} />
        </div>
      )}
      </div>
      <button type="button" className="map-toggle" onClick={() => setShowMap(!showMap)}>{showMap ? t.showList : t.showMap}</button>
    </>
  )
}
