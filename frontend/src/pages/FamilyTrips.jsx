import { useEffect, useState } from 'react'
import { signInHref } from '../signInLink.js'
import { clearDraft, useDraft } from '../drafts.js'
import { intlLocale } from '../intlLocale.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { fill, talkApi } from '../talkApi.js'
import { groupTrips, tripItems } from '../familyGroup.js'
import Cover from '../components/Cover.jsx'
import { usePointName } from '../components/ServiceParts.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { Chip, firstName, isoToday, waDigits } from './HostingHome.jsx'
import { initials } from '../names.js'
import { openJourneyFor } from '../journeyLink.js'
import BackLink from '../components/BackLink.jsx'

// #/family: the guest's "Family trips", for people abroad who book for family in Syria.
// Bookings made "for someone else" are grouped by that person, and by dates that run
// on from each other, into one trip each, shown as a timeline. Own bookings too.

const PEOPLE_KEY = 'family-people'
const PAID = ['card', 'confirmed']
const ICONS = { transport: 'transport', car_rental: 'car', guides: 'guide', events: 'ticket', stay: 'home' }
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000)
// initials: names.js

function loadPeople() {
  try {
    return JSON.parse(localStorage.getItem(PEOPLE_KEY) ?? '[]')
  } catch {
    return []
  }
}

function useFamilyData(user) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!user) return
    let stale = false
    let broken = false
    const must = (call) => call.catch(() => { broken = true; return [] })  // the trips themselves must load
    Promise.all([must(api.trips()), must(servicesApi.trips()), api.saved().catch(() => [])])
      .then(([stays, services, saved]) => {
        if (stale) return
        setFailed(broken)
        // After a failure keep the last good list instead of showing "no trips".
        setData((before) => (broken && before ? before : { trips: groupTrips(tripItems(stays, services, isoToday())), saved }))
      })
    return () => { stale = true }
  }, [user?.id, round])
  return { data, failed, retry: () => setRound((n) => n + 1) }
}

/** The steps of one trip in order: pickups, check-ins, other services, check-outs. */
function steps(trip) {
  const out = []
  for (const r of trip.items) {
    if (r.kind === 'stay' && r.stayKind === 'day') {
      out.push({ at: `${r.check_in} 10`, r, type: 'dayVisit' })  // one step: no check-out, no "ride home" the next day
    } else if (r.kind === 'stay') {
      out.push({ at: `${r.check_in} 14`, r, type: 'checkIn' })
      out.push({ at: `${r.check_out} 11`, r, type: 'checkOut' })
    } else {
      out.push({ at: `${r.check_in} ${(r.details?.time ?? '09:00').slice(0, 2)}`, r, type: r.kind })
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at))
}

function statusChip(t, r) {
  if (r.status === 'accepted') return <Chip tone="mint">{t.statusNames.accepted}</Chip>  /* the same word as My trips */
  if (r.payment_status === 'rejected') return <Chip tone="red">{t.gd.chips.paymentRejected}</Chip>
  if (!PAID.includes(r.payment_status ?? 'unpaid')) return <Chip tone="amber">{t.gd.chips.waitingPayment}</Chip>
  return <Chip tone="amber">{t.gd.chips.waitingHost}</Chip>
}

function TripCard({ trip, meta }) {
  const { t, tr, lang, arrow } = useLang()
  const point = usePointName(meta)
  const [error, setError] = useState('')
  const g = t.gd
  const today = isoToday()
  const own = trip.person === 'me'
  // Where they stay; for a trip of services only, where the rides go (or the service's city).
  const stayCities = trip.items.filter((r) => r.kind === 'stay').map((r) => r.city)
  const otherCities = trip.items.map((r) => (r.kind === 'transport' && !r.details?.end?.startsWith('airport_') ? r.details?.end : r.city))
  const cities = [...new Set((stayCities.length ? stayCities : otherCities).filter(Boolean))].map((c) => point(c))
  const cityText = cities.join(g.and)
  const until = daysBetween(today, trip.start)
  const when = trip.start <= today ? g.onNow : until === 1 ? g.startsTomorrow : fill(g.startsIn, { n: until })
  const total = trip.items.reduce((s, r) => s + r.total, 0)
  const hasStay = trip.items.some((r) => r.kind === 'stay')
  const hasOther = trip.items.some((r) => r.kind !== 'stay')
  const fmt = (iso, opts) => new Intl.DateTimeFormat(intlLocale(lang), opts).format(new Date(`${iso}T00:00:00`))
  const list = steps(trip)
  const stayToMessage = trip.items.find((r) => r.kind === 'stay' && PAID.includes(r.payment_status ?? 'unpaid'))

  function label(step) {
    const r = step.r
    const name = tr(r.place_name)
    if (step.type === 'dayVisit') return `${t.cal.dayUse}: ${name}`
    if (step.type === 'checkIn') return fill(g.checkIn, { place: name })
    if (step.type === 'checkOut') return fill(g.checkOut, { place: name })
    if (step.type === 'transport') return fill(own ? g.pickupOwn : g.pickup, { from: point(r.details?.start), to: point(r.details?.end) })
    if (step.type === 'car_rental') return fill(g.car, { name })
    if (step.type === 'guides') return fill(g.guide, { name })
    return fill(g.event, { name })
  }

  // A plain-text summary for WhatsApp, to send to the person travelling.
  const summary = [g.detailsIntro, ...list.map((s) => `• ${fmt(s.at.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })}${s.r.details?.time && s.type !== 'checkIn' && s.type !== 'checkOut' ? ` ${s.r.details.time}` : ''}: ${label(s)}`)].join('\n')
  const digits = waDigits(trip.phone)

  async function messageHost() {
    setError('')
    try {
      const conversation = await talkApi.startConversation(stayToMessage.place_id)
      window.location.hash = `#/messages/${conversation.id}`
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <section className="dash-card trip">
      <div className="trip-head">
        <div>
          <span className="trip-when">{when}</span>
          <h2>{own ? fill(g.tripOwn, { city: cityText }) : fill(g.tripFor, { who: trip.name, city: cityText })}</h2>
        </div>
        <div className="trip-total">
          <strong>{money(total)}</strong>
          <span>{hasStay && hasOther ? g.stayAndMore : hasStay ? g.stayOnly : g.servicesOnly}</span>
        </div>
      </div>
      <ol className="trip-steps">
        {list.map((step, i) => {
          const r = step.r
          const rideHome = step.type === 'checkOut' && !trip.items.some((x) => x.kind === 'transport' && x.check_in === r.check_out)
          const dot = step.type === 'checkOut' ? 'grey' : r.status === 'accepted' ? 'green' : 'amber'
          return (
            <li key={`${r.reference}-${step.type}-${i}`}>
              <span className={`trip-dot ${dot}`} aria-hidden="true" />
              <div className="trip-step">
                <div>
                  <span className="trip-time">
                    {fmt(step.at.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })}
                    {r.details?.time && step.type !== 'checkOut' && step.type !== 'checkIn' && <> · <bdi dir="ltr">{r.details.time}</bdi></>}
                  </span>
                  <strong><ServiceIcon name={ICONS[['checkIn', 'checkOut', 'dayVisit'].includes(step.type) ? 'stay' : step.type] ?? 'home'} size={16} /> {label(step)}</strong>
                </div>
                <div>
                  {step.type !== 'checkOut' && statusChip(t, r)}
                  {rideHome && (
                    <a className="ride-home" href={`#/transport?${new URLSearchParams({ start: r.city ?? '', date: r.check_out, passengers: String(r.guests || 1) })}`}>
                      {g.addRideHome} {arrow}
                    </a>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <div className="dash-actions trip-actions">
        {own
          ? <a className="pill primary" href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noreferrer">{g.shareDetails}</a>
          : digits && <a className="pill primary" href={`https://wa.me/${digits}?text=${encodeURIComponent(summary)}`} target="_blank" rel="noreferrer">{fill(g.sendDetails, { name: trip.name })}</a>}
        {stayToMessage && <button type="button" className="pill" onClick={messageHost}>{g.messageHost}</button>}
      </div>
    </section>
  )
}

function AddPerson({ meta, onSave, onCancel }) {
  const { t, tr } = useLang()
  const [form, setForm] = useDraft('family-add', { name: '', phone: '', city: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <form className="dash-card add-person" onSubmit={(e) => { e.preventDefault(); clearDraft('family-add'); onSave({ ...form, name: form.name.trim(), phone: form.phone.trim() }) }}>
      <strong>{t.gd.addTitle}</strong>
      <div className="add-person-fields">
        <label>{t.gd.name}<input className="field" required maxLength={80} value={form.name} onChange={set('name')} /></label>
        <label>{t.gd.phone}<input className="field" type="tel" dir="ltr" maxLength={32} placeholder="+963 9xx xxx xxx" value={form.phone} onChange={set('phone')} /></label>
        <label>{t.gd.city}
          <select className="field" value={form.city} onChange={set('city')}>
            <option value="">…</option>
            {Object.entries(meta.cities).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
          </select>
        </label>
      </div>
      <div className="dash-actions">
        <button className="pill primary">{t.gd.save}</button>
        <button type="button" className="pill" onClick={() => { clearDraft('family-add'); onCancel() }}>{t.gd.cancel}</button>
      </div>
    </form>
  )
}

export default function FamilyTrips({ meta }) {
  const { t, tr, lang } = useLang()
  const { user } = useUser()
  const { data, failed, retry } = useFamilyData(user)
  const point = usePointName(meta)
  const [people, setPeople] = useState(loadPeople)
  const [adding, setAdding] = useState(false)
  const [only, setOnly] = useState(null)
  const [ask, setAsk] = useState('')
  const g = t.gd

  if (user === undefined || !meta) return <p>{t.loading}</p>
  if (!user) return <div className="dash narrow"><div className="dash-card dash-empty">{g.signIn} <a href={signInHref()}>{t.signIn}</a></div></div>
  if (!data) return <p>{t.loading}</p>

  const today = isoToday()
  const { trips, saved } = data
  const loadFailed = failed && (
    <p className="note error" role="alert">{g.loadFailed} <button type="button" className="link" onClick={retry}>{g.retry}</button></p>
  )
  // Everyone they book for: from their bookings, then people they added by hand.
  const known = new Map()
  for (const trip of trips) {
    const key = trip.person
    const city = (trip.items.find((r) => r.kind === 'stay') ?? trip.items[0]).city
    const p = known.get(key) ?? { key, name: trip.person === 'me' ? g.you : trip.name, phone: trip.phone, city, trips: 0, me: trip.person === 'me' }
    p.trips += 1
    known.set(key, p)
  }
  for (const p of people) {
    const key = `${p.name}|${p.phone ?? ''}`
    if (!known.has(key) && ![...known.values()].some((k) => k.name === p.name)) known.set(key, { key, ...p, trips: 0 })
  }
  const chips = [...known.values()].sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || b.trips - a.trips)
  const familyTrips = trips.filter((x) => x.person !== 'me')
  const shown = only ? trips.filter((x) => x.person === only) : (familyTrips.length ? familyTrips : trips)
  const ownNext = trips.find((x) => x.person === 'me')
  const first = trips[0]
  const whenText = (iso) => {
    const n = daysBetween(today, iso)
    if (n <= 0) return g.when.today
    if (n === 1) return g.when.tomorrow
    if (n < 7) return fill(g.when.on, { day: new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long' }).format(new Date(`${iso}T00:00:00`)) })
    return fill(g.when.in, { n })
  }
  const cityOf = (trip) => point((trip.items.find((r) => r.kind === 'stay') ?? trip.items[0]).city ?? '')
  const nextLine = !first ? g.noTrips
    : first.start <= today && first.person !== 'me' ? fill(g.nowFor, { who: first.name, city: cityOf(first) })
    : first.person === 'me' ? fill(g.nextOwn, { city: cityOf(first), when: whenText(first.start) })
    : fill(g.nextFor, { who: first.name, city: cityOf(first), when: whenText(first.start) })

  function savePerson(p) {
    const next = [...people.filter((x) => x.name !== p.name), p]
    setPeople(next)
    try { localStorage.setItem(PEOPLE_KEY, JSON.stringify(next)) } catch { /* not saved */ }
    setAdding(false)
  }

  function sendAsk(e) {
    e.preventDefault()
    if (!ask.trim()) return
    try { sessionStorage.setItem('assistant-ask', ask.trim()) } catch { /* the assistant opens empty */ }
    window.location.hash = '#/'
  }

  return (
    <div className="dash">
      <BackLink />
      <h1 className="dash-hello">{fill(g.hi, { name: firstName(user.name) })}</h1>
      <p className="dash-sub">{nextLine}</p>
      {loadFailed}

      <form className="dash-card ask-box" onSubmit={sendAsk}>
        <label>{g.askLabel}
          <textarea rows={2} dir="auto" maxLength={500} placeholder={g.askPlaceholder} value={ask} onChange={(e) => setAsk(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) sendAsk(e) }} />
        </label>
        <button className="ask-send" aria-label={g.send} disabled={!ask.trim()}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
        </button>
      </form>

      <section className="dash-section">
        <h2>{g.people}</h2>
        <div className="people-chips">
          {chips.map((p) => (
            <button key={p.key} type="button" className={`person-chip${only === p.key ? ' on' : ''}`} aria-pressed={only === p.key}
              onClick={() => (p.trips ? setOnly(only === p.key ? null : p.key) : openJourneyFor({ name: p.name, phone: p.phone, city: p.city }))}>
              <span className={`avatar-initials${p.me ? ' blue' : ' amber'}`} aria-hidden="true">{initials(p.me ? user.name : p.name)}</span>
              <span>
                <strong><bdi>{p.name}</bdi></strong>
                <span className="muted-line">{p.city ? `${point(p.city)} · ` : ''}{p.trips === 0 ? fill(g.planFor, { name: firstName(p.name) }) : p.trips === 1 ? g.tripOne : fill(g.tripsN, { n: p.trips })}</span>
              </span>
            </button>
          ))}
          {!adding && <button type="button" className="person-add" onClick={() => setAdding(true)}>+ {g.add}</button>}
        </div>
        {adding && <AddPerson meta={meta} onSave={savePerson} onCancel={() => setAdding(false)} />}
      </section>

      <div className="dash-grid">
        <div className="dash-main">
          {shown.length === 0 && <div className="dash-card dash-empty">{g.noFamilyTrips}</div>}
          {shown.map((trip) => <TripCard key={`${trip.person}-${trip.start}`} trip={trip} meta={meta} />)}
        </div>
        <aside className="dash-side">
          {ownNext && familyTrips.length > 0 && !only && (
            <OwnTrip trip={ownNext} meta={meta} />
          )}
          <div className="dash-card">
            <h2>{g.savedTitle}</h2>
            {saved.length === 0 && <p className="muted-line">{g.noSaved}</p>}
            <ul className="saved-list">
              {saved.slice(0, 4).map((p) => (
                <li key={p.id}><a href={`#/place/${p.id}`}><bdi>{tr(p.name)}</bdi><span className="muted-line">, {point(p.city)}</span></a><strong>{money(p.price)}</strong></li>
              ))}
            </ul>
            {saved.length > 4 && <a href="#/saved">{g.seeAll}</a>}
          </div>
        </aside>
      </div>
    </div>
  )
}

/** The guest's own next trip, beside the family's. */
function OwnTrip({ trip, meta }) {
  const { t, tr, lang } = useLang()
  const point = usePointName(meta)
  const stay = trip.items.find((r) => r.kind === 'stay')
  const [place, setPlace] = useState(null)
  useEffect(() => {
    if (stay) api.place(stay.place_id).then(setPlace).catch(() => {})
  }, [stay?.place_id])
  const fmt = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
  return (
    <a className="dash-card own-trip" href={stay ? `#/place/${stay.place_id}` : '#/trips'}>
      <span className="own-trip-photo">{place && <Cover place={place} area={false} />}</span>
      <span className="own-trip-body">
        <span className="muted-line">{t.gd.ownTrip}</span>
        <strong><bdi>{stay ? tr(stay.place_name) : point(trip.items[0].city)}</bdi></strong>
        <span className="muted-line">{fmt(trip.start)} – {fmt(trip.end)}</span>
      </span>
    </a>
  )
}
