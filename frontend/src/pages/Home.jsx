import { Suspense, lazy, useRef, useState } from 'react'
import { areaPhotosFor } from '../areaPhotos.js'
import { money, useLang } from '../i18n/index.js'
import { panelCount } from '../search.js'
import { CityScene } from '../components/Art.jsx'
import FiltersPanel from '../components/FiltersPanel.jsx'
import PlaceCard from '../components/PlaceCard.jsx'
import { datesText } from '../stayDates.js'
import { guestsText } from '../components/SearchBar.jsx'
import { SunIcon, categoryIcons } from '../components/Icons.jsx'
// The map library is large: it loads only when the map is shown (PERF-01).
const PriceMap = lazy(() => import('../components/MapView.jsx').then((m) => ({ default: m.PriceMap })))
import BackLink from '../components/BackLink.jsx'

const FiltersIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" />
  </svg>
)

// The phone's bottom sheet positions. Their heights are in styles.css (.sheet-*).
const SHEET = ['peek', 'half', 'full']

/** Drag or tap the handle to move the bottom sheet between peek, half and full. */
function useSheet() {
  const [position, setPosition] = useState('peek')
  const [drag, setDrag] = useState(null)  // height in px while dragging
  const start = useRef(null)
  const sheet = useRef(null)

  const heights = () => {
    const box = sheet.current?.parentElement?.getBoundingClientRect().height ?? window.innerHeight
    return { peek: Math.min(440, box * 0.55), half: box * 0.62, full: box - 76 }
  }
  const handle = {
    onPointerDown(e) {
      start.current = { y: e.clientY, height: sheet.current.getBoundingClientRect().height, moved: false, now: null }
      e.currentTarget.setPointerCapture?.(e.pointerId)
    },
    onPointerMove(e) {
      const s = start.current
      if (!s) return
      const dy = s.y - e.clientY
      if (Math.abs(dy) > 6) s.moved = true
      if (!s.moved) return
      s.now = Math.max(80, Math.min(heights().full, s.height + dy))
      setDrag(s.now)
    },
    onPointerUp() {
      const s = start.current
      if (!s?.moved) return  // a tap: the click below moves the sheet
      const h = heights()
      setPosition(SHEET.reduce((best, name) => (Math.abs(h[name] - s.now) < Math.abs(h[best] - s.now) ? name : best), 'peek'))
      setDrag(null)
    },
    onPointerCancel() {
      start.current = null
      setDrag(null)
    },
    onClick() {
      // A tap, Enter or Space moves to the next position; the end of a drag does not.
      const dragged = start.current?.moved
      start.current = null
      if (!dragged) setPosition(SHEET[(SHEET.indexOf(position) + 1) % SHEET.length])
    },
    onKeyDown(e) {
      const step = { ArrowUp: 1, ArrowDown: -1 }[e.key]
      if (!step) return
      e.preventDefault()
      setPosition(SHEET[Math.max(0, Math.min(SHEET.length - 1, SHEET.indexOf(position) + step))])
    },
  }
  return { position, drag, sheet, handle }
}

export default function Home({ meta, search }) {
  const { t, tr, lang } = useLang()
  const { filters, smart, city, places: shown } = search
  const [followMap, setFollowMap] = useState(true)
  const [bounds, setBounds] = useState(null)
  const [hoverId, setHoverId] = useState(null)
  const [selectedId, setSelectedId] = useState(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const { position, drag, sheet, handle } = useSheet()

  const town = !smart && city ? meta.cities[city] : null
  const categories = [
    ['', t.all],
    ...Object.entries(meta.types).map(([k, row]) => [k, tr(row.name)]),
    ['solar', t.searchUi.solar],
  ]
  // The map always fits the results, so before it first moves they are all in its area.
  const inArea = followMap
  const visible = inArea && bounds && shown ? shown.filter((p) => p.lat != null && bounds.contains([p.lat, p.lng])) : shown
  const activeId = hoverId ?? selectedId
  const count = visible?.length ?? 0
  const heading = (inArea
    ? (count === 1 ? t.searchUi.stayOneInArea : t.searchUi.staysInArea)
    : (count === 1 ? t.searchUi.stayOne : t.searchUi.stays)).replace('{n}', count)
  const filterCount = panelCount(filters)

  function popup(p) {
    // Built as elements, never HTML text, so a host's listing text can't inject markup.
    const el = (tag, className, text) => {
      const node = document.createElement(tag)
      if (className) node.className = className
      if (text != null) node.textContent = text
      return node
    }
    const link = el('a', 'map-preview')
    link.href = `#/place/${encodeURIComponent(p.id)}`
    link.dir = document.documentElement.dir || 'ltr'
    const src = p.photos?.[0] ?? areaPhotosFor(p, 1)[0]?.url
    if (src) {
      const img = el('img')
      img.src = src
      img.alt = ''
      link.append(img)
    }
    const body = el('span', 'map-preview-body')
    body.append(
      el('strong', null, tr(p.name)),
      el('span', 'muted', `${tr(p.where)} · ${guestsText(t, p.max_guests)}`),
      el('span', 'map-preview-price', p.stay_total != null ? `${money(p.stay_total)} ${t.totals.total}` : `${money(p.price)} ${t.night}`),
    )
    link.append(body)
    return link
  }

  // What smart search understood, as short labels.
  const f = smart?.filters
  const understood = f ? [
    f.type && tr(meta.types[f.type]?.name ?? {}),
    f.city && tr(meta.cities[f.city]?.name ?? {}),
    f.guests && t.guestsMin.replace('{n}', f.guests),
    f.min_bedrooms && t.bedroomsMin.replace('{n}', f.min_bedrooms),
    f.max_price && t.upTo.replace('{n}', money(f.max_price)),
    ...(f.amenities ?? []).map((a) => t.amenityNames[a]),
    ...(f.keywords ?? []),
  ].filter(Boolean) : []

  const typeName = search.category === 'solar' ? t.searchUi.solar
    : filters.type ? tr(meta.types[filters.type]?.name ?? {}) : t.searchUi.anyType
  const filtersButton = (className) => (
    <button type="button" className={className} aria-label={t.searchUi.filters} aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)}>
      <FiltersIcon />
      <span className="filters-label">{t.searchUi.filters}</span>
      {filterCount > 0 && <span className="count-badge">{filterCount}</span>}
    </button>
  )

  return (
    <div className="home">
      <div className="home-tools">
        <nav className="categories" aria-label={t.searchUi.categories}>
          {categories.map(([key, label]) => {
            const CategoryIcon = key === 'solar' ? SunIcon : categoryIcons[key]
            return (
              <button type="button" key={key} className="category" aria-pressed={!smart && search.category === key} onClick={() => search.pickCategory(key)}>
                <CategoryIcon />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>
        {filtersButton('filters-button')}
      </div>
      {filtersOpen && <FiltersPanel meta={meta} search={search} onClose={() => setFiltersOpen(false)} />}

      <form className="phone-search" role="search" onSubmit={search.submit}>
        <label>
          <input type="search" value={search.text} placeholder={t.searchUi.where} aria-label={t.searchLabel} onChange={(e) => search.onText(e.target.value)} />
          <span className="muted">{typeName} · {filters.check_in && filters.check_out ? <bdi>{datesText(filters.check_in, filters.check_out, lang)}</bdi> : t.totals.addDates} · {filters.guests ? guestsText(t, filters.guests) : t.searchUi.addGuests}</span>
        </label>
        {filtersButton('round-button phone-filters')}
      </form>

      <div className="results">
        <section
          className={`results-list sheet-${position}${drag != null ? ' dragging' : ''}`}
          style={drag != null ? { '--sheet-h': `${drag}px` } : undefined}
          ref={sheet}
          aria-label={heading}
        >
          <button type="button" className="sheet-handle" aria-label={t.searchUi.sheet} {...handle}><span /></button>
          <div className="sheet-scroll">
            {search.waiting && <p className="search-hint muted">{search.searching ? t.searching : t.pressEnter}</p>}
            {smart && (
              <div className="understood" role="status">
                <span className="smart-label">{t.smartLabel}</span>
                <span>{t.understood}</span>
                {understood.length ? understood.map((label) => <span key={label} className="pill">{label}</span>) : <span className="pill">{t.all}</span>}
                <button type="button" className="link" onClick={search.clearSmart}>{t.clearSearch}</button>
              </div>
            )}
            <BackLink />
            {smart?.service === 'other' && <p className="note">{t.otherService}</p>}

            {town && (
              <section className="banner">
                <CityScene city={city} label={`${tr(town.name)} · ${tr(town.landmark)}`} />
                <p><strong>{tr(town.name)}</strong> <span>{tr(town.landmark)}</span></p>
              </section>
            )}

            {shown && (
              <div className="results-head">
                <h1 className="results-title" aria-live="polite">{heading}</h1>
                <button type="button" className="switch" aria-pressed={followMap} onClick={() => setFollowMap(!followMap)}>
                  <span className="switch-track" aria-hidden="true"><span /></span>
                  {t.searchAsMove}
                </button>
              </div>
            )}
            {search.error && <p className="note error" role="alert">{t.errors[search.error] ?? t.errors.server}</p>}
            {!search.error && shown === null && <p>{t.loading}</p>}
            {shown?.length === 0 && smart?.service !== 'other' && <p className="note">{t.none}</p>}
            <div className="grid">
              {visible?.map((p) => (
                <PlaceCard key={p.id} place={p} meta={meta} active={activeId === p.id} onActive={setHoverId} dates={filters} />
              ))}
            </div>
          </div>
        </section>
        <div className="results-map">
          {shown && (
            <Suspense fallback={<p className="muted">{t.loading}</p>}><PriceMap places={shown} label={t.mapLabel} activeId={activeId} onBounds={setBounds} popup={popup} onPinHover={setHoverId} onPinSelect={setSelectedId} cityLabel={(c) => tr(meta.cities[c]?.name ?? {})} /></Suspense>
          )}
        </div>
      </div>
    </div>
  )
}
