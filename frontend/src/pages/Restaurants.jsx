import { useEffect, useState } from 'react'
import { useUser } from '../auth.js'
import BackLink from '../components/BackLink.jsx'
import ReportListing from '../components/ReportListing.jsx'
import { RestaurantCard, RestaurantPicture } from '../components/RestaurantParts.jsx'
import SignInToBook from '../components/SignInToBook.jsx'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, today } from '../stayDates.js'
import { fill } from '../talkApi.js'

const KEYS = ['city', 'cuisine', 'day', 'people']
const CUISINES = ['syrian', 'grill', 'seafood', 'cafe', 'sweets', 'international']

/** #/restaurants: by city, food, day and number of people. */
export default function Restaurants({ meta }) {
  const { t, tr } = useLang()
  const [filters, setFilters] = useState(() => {
    const p = hashParams()
    return Object.fromEntries(KEYS.map((key) => [key, p[key] ?? '']))
  })
  const [found, setFound] = useState(null)
  const [error, setError] = useState('')
  const set = (changes) => setFilters((f) => ({ ...f, ...changes }))
  const key = JSON.stringify(filters)

  useEffect(() => {
    const shown = Object.entries(filters).filter(([, v]) => v)
    window.history.replaceState(null, '', `#/restaurants${shown.length ? `?${new URLSearchParams(shown)}` : ''}`)
    let stale = false
    setError('')
    servicesApi.restaurants(filters)
      .then((list) => !stale && setFound(list))
      .catch((e) => !stale && (setFound([]), setError(e.message)))
    return () => { stale = true }
  }, [key])

  const chosen = Object.entries({ date: filters.day, people: filters.people }).filter(([, v]) => v)
  const query = chosen.length ? `?${new URLSearchParams(chosen)}` : ''
  return (
    <section className="cars-page">
      <BackLink />
      <h1>{t.rs.title}</h1>
      <p className="muted">{t.rs.intro}</p>
      <form className="car-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label>{t.more.city}
          <select className="field" value={filters.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">{t.more.anyCity}</option>
            {Object.entries(meta?.cities ?? {}).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
          </select>
        </label>
        <label>{t.rs.date}<input className="field" type="date" min={today()} value={filters.day} onChange={(e) => set({ day: e.target.value })} /></label>
        <label>{t.rs.people}<input className="field" type="number" min={1} max={20} value={filters.people} onChange={(e) => set({ people: e.target.value })} /></label>
      </form>
      <div className="car-filters">
        <div className="chips" role="group" aria-label={t.rs.cuisine}>
          <button type="button" className="chip" aria-pressed={!filters.cuisine} onClick={() => set({ cuisine: '' })}>{t.rs.anyCuisine}</button>
          {CUISINES.map((c) => (
            <button type="button" key={c} className="chip" aria-pressed={filters.cuisine === c} onClick={() => set({ cuisine: filters.cuisine === c ? '' : c })}>{t.rs.cuisines[c]}</button>
          ))}
        </div>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {found === null && !error && <p>{t.loading}</p>}
      {found?.length === 0 && !error && <p className="note">{t.rs.none}</p>}
      <div className="grid">{found?.map((r) => <RestaurantCard key={r.id} restaurant={r} query={query} />)}</div>
    </section>
  )
}

/** #/restaurant/:id?date=&time=&people= */
export function Restaurant({ id }) {
  const { t } = useLang()
  const [state, setState] = useState({ restaurant: null, error: '' })
  useEffect(() => {
    let stale = false
    servicesApi.restaurant(id).then((restaurant) => !stale && setState({ restaurant, error: '' })).catch((e) => !stale && setState({ restaurant: null, error: e.message }))
    return () => { stale = true }
  }, [id])
  if (state.error) return <p className="note error" role="alert">{t.errors[state.error] ?? t.errors.server}</p>
  if (!state.restaurant) return <p>{t.loading}</p>
  return <TableForm restaurant={state.restaurant} />
}

function TableForm({ restaurant: r }) {
  const { t, tr, lang } = useLang()
  const { user } = useUser()
  const p = hashParams()
  const [date, setDate] = useState(p.date >= today() ? p.date : today())
  const [typed, setTyped] = useState(String(Math.min(20, Math.max(1, Number(p.people) || 2))))  // may be empty while typing
  const people = Math.min(20, Math.max(1, Number(typed) || 1))
  const [time, setTime] = useState(p.time ?? '')
  const [note, setNote] = useState('')
  const [times, setTimes] = useState(null)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(null)
  const [busy, setBusy] = useState(false)
  const [round, setRound] = useState(0)

  useEffect(() => {
    let stale = false
    setTimes(null)
    servicesApi.restaurantTimes(r.id, { day: date, people })
      .then((list) => !stale && setTimes(list))
      .catch((e) => !stale && (setTimes([]), setError(e.message)))
    return () => { stale = true }
  }, [r.id, date, people, round])

  // In the address, so that signing in (and coming back here) or a reload keeps what was chosen.
  useEffect(() => {
    window.history.replaceState(null, '', `#/restaurant/${r.id}?${new URLSearchParams(Object.entries({ date, people, time }).filter(([, v]) => v))}`)
  }, [r.id, date, people, time])

  const change = (setter) => (value) => { setter(value); setSent(null); setError('') }
  const chosen = times?.includes(time) ? time : ''

  async function reserve(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      setSent(await servicesApi.bookTable({ restaurant_id: r.id, date, time: chosen, people, note, pay_method: 'card' }))
    } catch (e) {
      setError(e.message)
      setRound((n) => n + 1)  // that time may have just gone
    }
    setBusy(false)
  }

  return (
    <article className="place car-page">
      <a className="back" href={`#/restaurants?city=${r.city}`}>{t.rs.all}</a>
      <h1><bdi className="wrap">{tr(r.title)}</bdi></h1>
      <p className="muted">{t.rs.cuisines[r.cuisine]} · {tr(r.area)} · {fill(t.rs.hours, { from: r.opens, to: r.closes })}</p>
      <div className="car-hero"><RestaurantPicture label={tr(r.title)} /></div>
      <div className="place-body">
        <div className="place-main">
          {tr(r.about) && <p className="event-about">{tr(r.about)}</p>}
          <p><strong>{fill(t.rs.perPerson, { price: money(r.price_per_person) })}</strong></p>
          {r.closed_days.length > 0 && <p className="muted">{t.rs.closed}: {r.closed_days.map((n) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + n)))).join(' · ')}</p>}
          {r.provider_name && <p className="muted"><bdi>{r.provider_name}</bdi></p>}
        </div>
        <div className="place-side">
          <aside className="car-reserve" id="reserve">
            {sent ? (
              <div className="stack">
                <p className="note" role="status">{t.rs.sent} <bdi dir="ltr">{sent.reference}</bdi></p>
                <a className="button" href="#/bookings">{t.rs.seeBookings}</a>
              </div>
            ) : (
              <form className="stack" onSubmit={reserve}>
                <label>{t.rs.date}<input className="field" type="date" required min={today()} value={date} onChange={(e) => e.target.value >= today() && change(setDate)(e.target.value)} /></label>
                <label>{t.rs.people}<input className="field" type="number" required min={1} max={20} value={typed} onChange={(e) => change(setTyped)(e.target.value)} onBlur={() => setTyped(String(people))} /></label>
                <fieldset>
                  <legend>{t.rs.time}</legend>
                  {times === null && <p>{t.loading}</p>}
                  {times?.length === 0 && <p className="note">{t.rs.noTimes}</p>}
                  <div className="chips wrap">
                    {times?.map((x) => <button type="button" key={x} className="chip" aria-pressed={chosen === x} onClick={() => change(setTime)(x)}><bdi dir="ltr">{x}</bdi></button>)}
                  </div>
                </fieldset>
                <label>{t.rs.note}<input className="field" dir="auto" maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                <p className="muted">{t.rs.free} {fill(t.rs.estimate, { price: money(r.price_per_person * people), n: people })}</p>
                {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
                {user === null && <SignInToBook />}
                <button type="submit" className="button" disabled={!user || !chosen || busy}>{t.rs.reserve}</button>
              </form>
            )}
            <ReportListing placeId={r.id} service />
          </aside>
        </div>
      </div>
    </article>
  )
}
