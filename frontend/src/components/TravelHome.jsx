import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { comingWeekend, busiestCity } from '../weekend.js'
import { fill } from '../talkApi.js'
import PlaceCard from './PlaceCard.jsx'
import { SearchIcon } from './Icons.jsx'
import { ServiceIcon } from './ServiceIcons.jsx'
import { PAGES, travelServices } from '../pages/Services.jsx'

// The parts of the Travel home (the design's screen 11): the search card, the service tiles, and this weekend's stays.

/** "Where to?" opens the map search; under it is the assistant's box, passed in as `children`. */
export function SearchCard({ children }) {
  const { t, arrow } = useLang()
  const h = t.hc
  return (
    <div className="home-search">
      <a className="plan-any" href="#/start"><b>{t.any.link}</b><span>{t.any.linkHint}</span></a>
      <a className="home-where" href="#/browse">
        <SearchIcon size={20} />
        <span className="stack-tight"><b>{h.where}</b><span className="muted">{h.whereHint}</span></span>
        <span className="home-go" aria-hidden="true">{arrow}</span>
      </a>
      {children}
    </div>
  )
}

const ICONS = { car_rental: 'car', transport: 'transport', guides: 'guide', events: 'ticket', restaurants: 'plate', trip_planner: 'trip' }

/** Stays and every open service, as a row of small tiles. */
export function ServiceTiles() {
  const { t, tr } = useLang()
  const [services, setServices] = useState([])
  useEffect(() => { servicesApi.services().then((all) => setServices(travelServices(all))).catch(() => setServices([])) }, [])
  const live = services.filter((s) => s.status === 'live' && PAGES[s.key])
  return (
    <nav className="tiles assistant-services" aria-label={t.assistant.servicesLabel}>
      <a className="tile service" href="#/browse"><span className="tile-icon"><ServiceIcon name="home" size={22} /></span>{t.assistant.services.stays}</a>
      {live.map((s) => (
        <a key={s.key} className="tile service" href={PAGES[s.key]}><span className="tile-icon"><ServiceIcon name={ICONS[s.key] ?? s.icon} size={22} /></span>{t.hc.tiles[s.key] ?? tr(s.name)}</a>
      ))}
    </nav>
  )
}

/** Places free this weekend, in the city that has the most of them, with the price of the two nights. */
export function WeekendStays({ meta }) {
  const { t, tr } = useLang()
  const [found, setFound] = useState(null)
  const [hover, setHover] = useState(null)
  const [dates] = useState(comingWeekend)
  useEffect(() => {
    const abort = new AbortController()
    api.places(dates, abort.signal).then((places) => setFound(busiestCity(places))).catch(() => {})  // the home works without them
    return () => abort.abort()
  }, [])
  const city = found?.city
  if (!meta || !city) return null
  return (
    <section className="home-weekend">
      <div className="between">
        <h2>{fill(t.hc.weekend, { city: tr(meta.cities[city]?.name ?? {}) || city })}</h2>
        <a href={`#/browse?${new URLSearchParams({ city, ...dates })}`}>{t.hc.seeAll}</a>
      </div>
      <div className="grid">
        {found.places.map((p) => <PlaceCard key={p.id} place={p} meta={meta} dates={dates} active={hover === p.id} onActive={setHover} thumb />)}
      </div>
    </section>
  )
}
