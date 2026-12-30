import { useEffect, useRef, useState } from 'react'
import { clampWhole } from '../numbers.js'
import { intlLocale } from '../intlLocale.js'
import { KEY, emptyJourney } from '../journeyLink.js'
import { useUser } from '../auth.js'
import SignInToBook from '../components/SignInToBook.jsx'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { api, send } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { addDays, routePoints, schedule } from '../tripSchedule.js'
import PlaceCard from '../components/PlaceCard.jsx'
import CarCard from '../components/CarCard.jsx'
import { useTiles } from '../components/MapView.jsx'
import { DriverCard, GuideCard, usePointName } from '../components/ServiceParts.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { RestaurantCard } from '../components/RestaurantParts.jsx'
import { EventCard, EventsDuring } from '../components/EventParts.jsx'
import FamilyLink from '../components/FamilyLink.jsx'
import BackLink from '../components/BackLink.jsx'
import CashPlan from '../components/CashPlan.jsx'
import { DEMO } from '../demo.js'
import { picksOf } from '../agentRun.js'
import { needsReplacement, replaceStep, summary, tracked } from '../tripTracking.js'
import TripDetails from '../components/TripDetails.jsx'
import TripAgents, { MedicalHandover } from '../components/TripAgents.jsx'
import { handOver } from '../medicalAsk.js'
import { saveSide } from '../platform.js'

// #/journey: the trip builder. The person writes a whole trip; the AI lays it out as
// legs (backend/app/features/trip_builder.py); then one step per leg shows real choices
// for its dates; then a review sends every request at once; then a goodbye.
// The trip is kept in the browser, so it survives a look at a place and a reload.

const ICONS = { stay: 'home', ride: 'transport', car: 'car', guide: 'guide', event: 'ticket', table: 'plate' }
const AIRPORT_SPOTS = { airport_damascus: [33.411, 36.516], airport_aleppo: [36.181, 37.224], airport_latakia: [35.401, 35.949] }


function loadJourney() {
  try {
    const saved = { ...emptyJourney(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    saved.results = Object.fromEntries(Object.entries(saved.results ?? {}).filter(([, r]) => !r.sending))  // the page closed while sending
    if (Object.values(saved.results).some((r) => r.reference)) return saved  // sent: keep its references, whatever the date
    // A saved trip with a missing, broken or past start date comes back with fresh dates: its prices are old too.
    if (!/^\d{4}-\d\d-\d\d$/.test(saved.start) || saved.start < today()) {
      return { ...saved, start: addDays(today(), 7), picks: {}, results: {}, step: 'plan' }
    }
    return saved
  } catch {
    return emptyJourney()
  }
}

function point(meta, key) {
  if (AIRPORT_SPOTS[key]) return AIRPORT_SPOTS[key]
  return meta?.cities?.[key]?.centre ?? null
}

function distanceKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h)) * 1.25
}

/** The route across Syria: numbered stops joined by a dashed line. */
function RouteMap({ meta, legs, done = 0 }) {
  const name = usePointName(meta)
  const { arrow } = useLang()
  const element = useRef(null)
  const map = useRef(null)
  const stops = routePoints(legs).map((key) => [key, point(meta, key)]).filter(([, p]) => p)
  const key = stops.map(([k]) => k).join('>')

  // Made before the tiles are added (effects run in order).
  useEffect(() => {
    if (!element.current) return
    map.current = L.map(element.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false })
    return () => { map.current.remove(); map.current = null }
  }, [])
  const tilesButton = useTiles(map, key)
  useEffect(() => {
    const m = map.current
    if (!m) return
    const layer = L.layerGroup().addTo(m)
    const line = stops.map(([, p]) => p)
    if (line.length > 1) {
      L.polyline(line, { color: '#1f3a2e', weight: 6, opacity: 0.18 }).addTo(layer)
      L.polyline(line, { color: '#2f6b4f', weight: 3, dashArray: '8 8', className: 'route-dash' }).addTo(layer)
    }
    stops.forEach(([k, p], i) => {
      const icon = L.divIcon({ className: 'route-stop-wrap', html: `<span class="route-stop${i < done ? ' done' : ''}">${i + 1}</span>`, iconSize: [28, 28], iconAnchor: [14, 14] })
      L.marker(p, { icon, title: name(k) }).addTo(layer).bindTooltip(name(k), { direction: 'top', offset: [0, -12] })
    })
    // No animation: the plan can be left while an animated move is still running (E2E-05).
    if (line.length) m.fitBounds(L.latLngBounds(line).pad(0.3), { maxZoom: 9, animate: false })
    else m.setView([34.8, 38.0], 6, { animate: false })
    return () => layer.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- redraw when the route changes, not on every render
  }, [key, done])
  return (
    <div className="route-map-wrap">
      <div ref={element} className="route-map" role="img" aria-label={stops.map(([k]) => name(k)).join(` ${arrow} `)} />
      {tilesButton}
    </div>
  )
}

/** The trip's legs as a list: icon, what, when. */
function Timeline({ meta, legs, picks = {}, current, onJump }) {
  const { t, tr, lang } = useLang()
  const name = usePointName(meta)
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
  return (
    <ol className="timeline">
      {legs.map((leg, i) => {
        const pick = picks[i]
        return (
          <li key={i} className={`${pick ? 'picked' : ''}${current === i ? ' current' : ''}`}>
            <span className="timeline-icon"><ServiceIcon name={ICONS[leg.kind]} size={18} /></span>
            <button type="button" className="timeline-body" onClick={onJump ? () => onJump(i) : undefined} disabled={!onJump}>
              <strong>{legTitle(t, leg, name)}</strong>
              <span className="muted">{legWhen(t, leg, day)}</span>
              {pick && <span className="timeline-pick">✓ <bdi>{tr(pick.item.title ?? pick.item.name)}</bdi> · {leg.kind === 'table' ? t.jr.agents.free : money(pick.price)}</span>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function legTitle(t, leg, name) {
  if (leg.kind === 'stay') return fill(t.jr.stayIn, { city: name(leg.city) })
  if (leg.kind === 'ride') return fill(t.jr.rideFromTo, { from: name(leg.from_place), to: name(leg.to_place) })
  if (leg.kind === 'car') return fill(t.jr.carIn, { city: name(leg.city) })
  if (leg.kind === 'event') return fill(t.jr.eventIn, { city: name(leg.city) })
  if (leg.kind === 'table') return fill(t.jr.tableIn, { city: name(leg.city) })
  return fill(t.jr.guideIn, { city: name(leg.city) })
}

function legWhen(t, leg, day) {
  if (leg.kind === 'stay') return `${day(leg.check_in)} – ${day(leg.check_out)} · ${leg.nights === 1 ? t.jr.nightOne : fill(t.jr.nightsN, { n: leg.nights })}`
  if (leg.kind === 'car') return `${day(leg.start)} – ${day(leg.end)}${leg.with_driver ? ` · ${t.svc.withDriverShort}` : ''}`
  if (leg.kind === 'event' || leg.kind === 'table') return `${day(leg.start)} – ${day(leg.end)}`
  if (leg.kind === 'guide') return `${day(leg.date)} · ${leg.length === 'half' ? t.more.halfDay : t.more.fullDay}`
  return day(leg.date)
}

/** One leg's editable fields on the plan screen. */
function LegEditor({ meta, leg, onChange, onRemove }) {
  const { t, tr } = useLang()
  const name = usePointName(meta)
  const set = (changes) => onChange({ ...leg, ...changes })
  const cities = Object.keys(meta.cities)
  const points = [...Object.keys(AIRPORT_SPOTS), ...cities]
  const citySelect = (value, onSet, options = cities) => (
    <select className="field" value={value ?? ''} onChange={(e) => onSet(e.target.value)}>
      {options.map((k) => <option key={k} value={k}>{name(k)}</option>)}
    </select>
  )
  return (
    <div className="leg-editor">
      <span className="timeline-icon"><ServiceIcon name={ICONS[leg.kind]} size={18} /></span>
      <div className="leg-fields">
        {leg.kind === 'stay' && (
          <>
            <label>{t.more.city}{citySelect(leg.city, (city) => set({ city }))}</label>
            <label>{t.jr.nights}<input className="field" type="number" min={1} max={30} value={leg.nights} onChange={(e) => set({ nights: e.target.value === '' ? '' : clampWhole(e.target.value, 1, 30) })} onBlur={() => leg.nights === '' && set({ nights: 1 })} /></label>
            <label>{t.jr.type}
              <select className="field" value={leg.stay_type ?? ''} onChange={(e) => set({ stay_type: e.target.value || null })}>
                <option value="">{t.jr.anyType}</option>
                {Object.entries(meta.types).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
              </select>
            </label>
          </>
        )}
        {leg.kind === 'ride' && (
          <>
            <label>{t.more.from}{citySelect(leg.from_place, (from_place) => set({ from_place }), points)}</label>
            <label>{t.more.to}{citySelect(leg.to_place, (to_place) => set({ to_place }), points)}</label>
          </>
        )}
        {leg.kind === 'car' && (
          <>
            <label>{t.more.city}{citySelect(leg.city, (city) => set({ city }))}</label>
            <label>{t.jr.days}<input className="field" type="number" min={1} max={60} value={leg.days} onChange={(e) => set({ days: e.target.value === '' ? '' : clampWhole(e.target.value, 1, 60) })} onBlur={() => leg.days === '' && set({ days: 1 })} /></label>
            <label className="check"><input type="checkbox" checked={Boolean(leg.with_driver)} onChange={(e) => set({ with_driver: e.target.checked })} /> {t.svc.withDriverShort}</label>
          </>
        )}
        {(leg.kind === 'event' || leg.kind === 'table') && <label>{t.more.city}{citySelect(leg.city, (city) => set({ city }))}</label>}
        {leg.kind === 'guide' && (
          <>
            <label>{t.more.city}{citySelect(leg.city, (city) => set({ city }))}</label>
            <label>{t.more.length}
              <select className="field" value={leg.length} onChange={(e) => set({ length: e.target.value })}>
                <option value="full">{t.more.fullDay}</option>
                <option value="half">{t.more.halfDay}</option>
              </select>
            </label>
          </>
        )}
      </div>
      <button type="button" className="link danger" aria-label={t.jr.remove} title={t.jr.remove} onClick={onRemove}>✕</button>
    </div>
  )
}

/** The choices for one leg, from each service's own search, priced for the leg's dates. */
function useChoices(leg, travellers) {
  const [state, setState] = useState({ items: null, error: '', fallback: false })
  const key = JSON.stringify([leg, travellers])
  useEffect(() => {
    let stale = false
    setState({ items: null, error: '', fallback: false })
    const done = (items, fallback = false) => !stale && setState({ items, error: '', fallback })
    const failed = (e) => !stale && setState({ items: [], error: e.message, fallback: false })
    if (leg.kind === 'stay') {
      const params = { city: leg.city, check_in: leg.check_in, check_out: leg.check_out, guests: String(travellers) }
      api.places(leg.stay_type ? { ...params, type: leg.stay_type } : params)
        .then((list) => (list.length || !leg.stay_type ? done(rankStays(list)) : api.places(params).then((all) => done(rankStays(all), true))))
        .catch(failed)
    } else if (leg.kind === 'ride') {
      servicesApi.drivers({ start: leg.from_place, end: leg.to_place, passengers: travellers }).then((list) => done(list.slice(0, 6))).catch(failed)
    } else if (leg.kind === 'car') {
      servicesApi.cars({ city: leg.city, start: leg.start, end: leg.end, with_driver: leg.with_driver ? '1' : '', seats: travellers, sort: 'total' })
        .then((list) => done(list.slice(0, 6))).catch(failed)
    } else if (leg.kind === 'event') {
      const last = addDays(leg.end, -1)
      const params = { city: leg.city, start: leg.start, end: last }
      // Each with the first of those days that has seats for everyone, priced for everyone.
      const open = (list) => list.map((e) => ({ ...e, date: e.upcoming.find((d) => d.date >= leg.start && d.date <= last && d.seats_left >= travellers)?.date }))
        .filter((e) => e.date).map((e) => ({ ...e, ticket_total: e.tickets.standard * travellers })).slice(0, 6)
      servicesApi.events(leg.category ? { ...params, category: leg.category } : params)
        .then((list) => (open(list).length || !leg.category ? done(open(list)) : servicesApi.events(params).then((all) => done(open(all)))))
        .catch(failed)
    } else if (leg.kind === 'table' && travellers > 20) {
      done([])  // no restaurant takes a larger table online
    } else if (leg.kind === 'table') {
      // Each with the first evening that has room, at the time nearest to seven.
      const days = []
      for (let d = leg.start; d < leg.end && days.length < 7; d = addDays(d, 1)) days.push(d)
      const nearest = (times) => [...times].sort((a, b) => Math.abs(minutes(a) - 1140) - Math.abs(minutes(b) - 1140))[0]
      const table = async (r) => {
        for (const date of days) {
          const time = nearest(await servicesApi.restaurantTimes(r.id, { day: date, people: travellers }))
          if (time) return { ...r, date, time, table_price: 0, estimate: r.price_per_person * travellers }
        }
        return null
      }
      const search = (params) => servicesApi.restaurants(params).then((list) => Promise.all(list.slice(0, 6).map(table))).then((list) => list.filter(Boolean))
      const params = { city: leg.city, people: Math.min(20, travellers) }
      search(leg.cuisine ? { ...params, cuisine: leg.cuisine } : params)
        .then((list) => (list.length || !leg.cuisine ? done(list) : search(params).then(done)))
        .catch(failed)
    } else {
      servicesApi.guides({ city: leg.city, day: leg.date, people: travellers }).then((list) => done(list.slice(0, 6))).catch(failed)
    }
    return () => { stale = true }
  }, [key])
  return state
}

// A pick-up time belongs to its ride, not to the ride's place in the list.
const legKey = (leg) => `${leg.kind}:${leg.from_place ?? leg.city}:${leg.to_place ?? ''}`
const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const rankStays = (list) => [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.stay_total - b.stay_total).slice(0, 6)

function priceOf(leg, item) {
  if (leg.kind === 'stay') return item.stay_total
  if (leg.kind === 'ride') return item.ride_price
  if (leg.kind === 'car') return item.rental_total
  if (leg.kind === 'event') return item.ticket_total
  if (leg.kind === 'table') return item.table_price
  return leg.length === 'half' ? item.half_day_price : item.price
}

/** One step: the leg, its choices, and choosing moves on to the next step. */
function Step({ meta, journey, legs, index, onPick, onSkip, onBack, onJump, onTime }) {
  const refused = journey.declined?.[index] ?? []  // they said no to this step: not offered again
  const { t } = useLang()
  const name = usePointName(meta)
  const leg = legs[index]
  const choices = useChoices(leg, journey.travellers)
  const { error, fallback } = choices
  const items = choices.items && choices.items.filter((x) => !refused.includes(x.id))
  const [flash, setFlash] = useState('')
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const picked = journey.picks[index]
  const total = legs.length
  const titles = {
    stay: fill(t.jr.chooseStay, { city: name(leg.city) }),
    ride: fill(t.jr.chooseRide, { from: name(leg.from_place), to: name(leg.to_place) }),
    car: fill(t.jr.chooseCar, { city: name(leg.city) }),
    guide: fill(t.jr.chooseGuide, { city: name(leg.city) }),
    event: fill(t.jr.chooseEvent, { city: name(leg.city) }),
    table: fill(t.jr.chooseTable, { city: name(leg.city) }),
  }
  const { lang: language } = useLang()
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(language), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${iso}T00:00:00`))

  function choose(item) {
    setFlash(item.id)
    timer.current = setTimeout(() => onPick(index, { item, price: priceOf(leg, item) }), 650)
  }

  function card(item) {
    const dates = { check_in: leg.check_in, check_out: leg.check_out, guests: journey.travellers }
    if (leg.kind === 'stay') return <PlaceCard place={item} meta={meta} dates={dates} onActive={() => {}} />
    if (leg.kind === 'car') return <CarCard car={item} />
    if (leg.kind === 'event') return <><EventCard event={item} query={`?date=${item.date}`} /><p className="muted">{day(item.date)} · {item.time}</p></>
    if (leg.kind === 'table') return <><RestaurantCard restaurant={item} query={`?date=${item.date}&time=${item.time}`} /><p className="muted">{day(item.date)} · <bdi dir="ltr">{item.time}</bdi></p></>
    if (leg.kind === 'guide') return <GuideCard guide={{ ...item, tour_price: priceOf(leg, item) }} />
    return <DriverCard driver={item} />
  }

  return (
    <div className="journey-layout">
      <section className="journey-step">
        <div className="step-progress" aria-label={fill(t.jr.stepOf, { n: index + 1, total })}>
          {legs.map((_, i) => <span key={i} className={i < index || journey.picks[i] ? 'done' : i === index ? 'now' : ''} />)}
        </div>
        <p className="muted step-count">{fill(t.jr.stepOf, { n: index + 1, total })}</p>
        <h1><ServiceIcon name={ICONS[leg.kind]} size={26} /> {titles[leg.kind]}</h1>
        <p className="step-when">{legWhen(t, leg, day)} · {fill(t.more.passengersN, { n: journey.travellers })}</p>
        {leg.kind === 'ride' && (
          <label className="step-time">{t.jr.pickupTime}
            <input className="field" type="time" value={journey.times[legKey(leg)] ?? '10:00'} onChange={(e) => onTime(index, e.target.value)} />
          </label>
        )}
        {refused.length > 0 && <p className="note">{t.jr.agents.replacing}</p>}
        {fallback && <p className="note">{t.jr.typeFallback}</p>}
        {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
        {items === null && <p>{t.loading}</p>}
        {items?.length === 0 && !error && <p className="note">{leg.kind === 'table' && journey.travellers > 20 ? t.jr.agents.tooMany : t.jr.nothing}</p>}
        <div className="grid plan-choices">
          {items?.map((item) => {
            const on = picked?.item.id === item.id || flash === item.id
            return (
              <div key={item.id} className={`plan-choice${on ? ' on' : ''}${flash === item.id ? ' flash' : ''}`}>
                {card(item)}
                <button type="button" className={on ? 'button' : 'outline'} aria-pressed={on} onClick={() => choose(item)} disabled={Boolean(flash)}>
                  {flash === item.id ? `✓ ${t.jr.added}` : on ? `✓ ${t.more.chosen}` : `${t.more.choose} · ${leg.kind === 'table' ? t.jr.agents.free : money(priceOf(leg, item))}`}
                </button>
              </div>
            )
          })}
        </div>
        <div className="step-nav">
          <button type="button" className="outline" onClick={onBack} disabled={Boolean(flash)}>{t.jr.back}</button>
          <button type="button" className="link" onClick={() => onSkip(index)} disabled={Boolean(flash)}>{t.jr.skip}</button>
        </div>
        {leg.kind === 'stay' && !legs.some((l) => l.kind === 'event' && l.city === leg.city) && <EventsDuring city={leg.city} start={leg.check_in} end={leg.check_out} meta={meta} />}
      </section>
      <aside className="journey-side">
        <h2>{t.jr.soFar}</h2>
        <RouteMap meta={meta} legs={legs} done={routePoints(legs.slice(0, index)).length} />
        <Timeline meta={meta} legs={legs} picks={journey.picks} current={index} onJump={onJump} />
      </aside>
    </div>
  )
}

/** Where each request has got to, asked from the server when the page opens and on "Check again". */
function Tracking({ meta, journey, legs, onReplace }) {
  const { t } = useLang()
  const a = t.jr.agents
  const name = usePointName(meta)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [asked, setAsked] = useState(0)
  useEffect(() => {
    let stale = false
    setError('')
    Promise.all([api.trips(), servicesApi.trips()])
      .then((lists) => !stale && setRows(tracked(journey.results, lists)))
      .catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [asked, journey.results])
  const counts = summary(rows ?? [])
  return (
    <section className="journey-tracking" aria-live="polite">
      <h2>{a.trackTitle}</h2>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {rows && <p className="muted">{fill(a.trackSummary, counts)}</p>}
      <ul>
        {rows?.map((row) => (
          <li key={row.reference}>
            <ServiceIcon name={ICONS[legs[row.index]?.kind]} size={16} />
            <span className="stack-tight">
              <span>{legs[row.index] && legTitle(t, legs[row.index], name)}</span>
              <span className={needsReplacement(row) ? 'note error' : 'muted'}>{a.states[row.status] ?? row.status}</span>
            </span>
            {needsReplacement(row) && legs[row.index] && <button type="button" className="outline" onClick={() => onReplace(row.index)}>{a.replace}</button>}
          </li>
        ))}
      </ul>
      <button type="button" className="link" onClick={() => setAsked((n) => n + 1)}>{a.checkAgain}</button>
    </section>
  )
}

/** "Make it cheaper", "no guide", "add a concert": the agents change the plan and keep the rest. */
function ChangePlan({ onChange }) {
  const { t } = useLang()
  const a = t.jr.agents
  const [words, setWords] = useState('')
  return (
    <form className="journey-change" onSubmit={(e) => { e.preventDefault(); if (words.trim().length > 1) onChange(words) }}>
      <label>{a.changeLabel}
        <input className="field" dir="auto" maxLength={300} placeholder={a.changePlaceholder} value={words} onChange={(e) => setWords(e.target.value)} />
      </label>
      <div className="chips wrap">
        <button type="submit" className="outline" disabled={words.trim().length < 2}>{a.changeGo}</button>
        <button type="button" className="chip" onClick={() => onChange('cheaper')}>{a.cheaper}</button>
      </div>
    </form>
  )
}

/** What a step's own page needs to open on the same dates. */
function detailQuery(leg, item, travellers) {
  const q = leg.kind === 'stay' ? { check_in: leg.check_in, check_out: leg.check_out, guests: travellers }
    : leg.kind === 'ride' ? { date: leg.date, start: leg.from_place, end: leg.to_place, passengers: travellers }
    : leg.kind === 'car' ? { start: leg.start, end: leg.end }
    : leg.kind === 'guide' ? { date: leg.date, length: leg.length, people: travellers, city: leg.city }
    : leg.kind === 'table' ? { date: item.date, time: item.time, people: travellers }
    : { date: item.date }
  return `?${new URLSearchParams(q)}`
}

/** The request each pick sends, to its own service. */
function requestFor(leg, pick, journey, index, pay) {
  const people = journey.travellers
  const item = pick.item
  if (leg.kind === 'stay') return () => api.book({ place_id: item.id, check_in: leg.check_in, check_out: leg.check_out, guests: people, kind: 'night', ...pay })
  if (leg.kind === 'ride') {
    return () => servicesApi.bookRide({ driver_id: item.id, date: leg.date, time: journey.times[legKey(leg)] ?? '10:00', start: leg.from_place, end: leg.to_place, passengers: people, ...pay })
  }
  if (leg.kind === 'car') return () => servicesApi.book({ car_id: item.id, start: leg.start, end: leg.end, with_driver: Boolean(leg.with_driver), delivery: 'pickup', ...pay })
  if (leg.kind === 'event') return () => servicesApi.bookTickets({ event_id: item.id, date: item.date, tickets: { standard: people }, ...pay })
  if (leg.kind === 'table') return () => servicesApi.bookTable({ restaurant_id: item.id, date: item.date, time: item.time, people, ...pay })
  return () => servicesApi.bookTour({ guide_id: item.id, date: leg.date, length: leg.length, people, city: leg.city, ...pay })
}

export default function Journey({ meta }) {
  const { t, arrow } = useLang()
  const { user } = useUser()
  const [journey, setJourney] = useState(loadJourney)
  const [reading, setReading] = useState(false)
  const [note, setNote] = useState('')
  const [method, setMethod] = useState('card')
  const [tx, setTx] = useState('')
  const [other, setOther] = useState(() => (journey.forPerson?.name ? { on: true, ...journey.forPerson } : { on: false, name: '', phone: '' }))
  const [sending, setSending] = useState(false)
  const update = (changes) => setJourney((j) => ({ ...j, ...changes }))
  const [budget, setBudget] = useState('')
  const [agents, setAgents] = useState(null) // what the agents were asked, while they work
  // Sent here from "What do you need?" with the services already chosen: the agents start at once.
  useEffect(() => {
    if (!meta || !journey.auto || DEMO) return
    update({ auto: false })
    setAgents({ message: journey.text, legs: journey.legs, start: journey.start, travellers: Number(journey.travellers) || 1, budget: null })
  }, [meta, journey.auto]) // eslint-disable-line react-hooks/exhaustive-deps
  const [medical, setMedical] = useState(false) // the words turned out to be about health
  const health = useRef('')  // those words: in memory only

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(journey))
    } catch {
      // Not saved.
    }
  }, [journey])
  useEffect(() => { window.scrollTo(0, 0) }, [journey.step])

  if (!meta) return <p>{t.loading}</p>
  const { legs, end } = schedule(journey.legs, journey.start)

  // Changing the plan clears picks made for other dates.
  const setLegs = (next) => update({ legs: next, picks: {}, results: {}, declined: {}, skipped: [] })
  const setStart = (start) => {
    if (/^\d{4}-\d\d-\d\d$/.test(start)) update({ start, picks: {}, results: {} })  // ignore a cleared date
  }

  async function layOut() {
    setReading(true)
    setNote('')
    try {
      const trip = await send('POST', '/trip-builder/parse', { message: journey.text })
      update({ legs: trip.legs, picks: {}, results: {}, ...(trip.travellers ? { travellers: trip.travellers } : {}), ...(trip.start_date ? { start: trip.start_date } : {}) })
    } catch (e) {
      if (e.message === 'medical_request') { health.current = journey.text; update({ text: '' }); setMedical(true); return }
      setNote(e.message === 'trip_not_understood' ? t.jr.notUnderstood : t.jr.aiOff)
    } finally {
      setReading(false)
    }
  }

  const addLeg = (kind) => {
    const last = [...journey.legs].reverse().find((l) => l.city || l.to_place)
    const city = last?.city ?? (last?.to_place && !last.to_place.startsWith('airport_') ? last.to_place : 'damascus')
    const fresh = {
      stay: { kind: 'stay', city, nights: 2, stay_type: null },
      ride: { kind: 'ride', from_place: city, to_place: Object.keys(meta.cities).find((c) => c !== city) },
      car: { kind: 'car', city, days: 2, with_driver: false },
      guide: { kind: 'guide', city, length: 'full' },
      event: { kind: 'event', city, category: null },
      table: { kind: 'table', city, cuisine: null },
    }[kind]
    setLegs([...journey.legs, fresh])
  }

  const askAgents = (givenLegs, more = {}) => {
    health.current = more.change || journey.text  // what goes to the medical agents, if it turns out to be about health
    setAgents({ message: journey.text, legs: givenLegs, start: journey.start, travellers: Number(journey.travellers) || 1, budget: Number(budget) || null, ...more })
  }
  // A change to the plan on screen: what each step has now goes along, so that only what was asked for changes.
  const changePlan = (words) => askAgents(journey.legs, {
    message: '', change: words.trim().slice(0, 300), keep: journey.legs.map((_, i) => journey.picks[i]?.item.id ?? (journey.skipped?.includes(i) ? 'skip' : null)),
    avoid: Object.values(journey.declined ?? {}).flat(),
    total: journey.legs.reduce((sum, _, i) => sum + (journey.picks[i]?.price ?? 0), 0),
  })
  const takeTrip = (run) => {
    const skipped = Object.entries(run.steps).filter(([, s]) => s.status === 'skipped').map(([i]) => Number(i))
    update({ legs: run.legs, start: run.start, travellers: run.travellers, picks: picksOf(run), results: {}, declined: {}, skipped, step: 'review' })
    setAgents(null)
  }
  // The words go to the medical agents, and are not kept with the trip.
  const toMedical = () => {
    handOver(health.current.slice(0, 500))
    saveSide('medical')
    window.location.hash = '#/medical/agents'
  }
  if (medical) return <MedicalHandover onGo={toMedical} onBack={() => setMedical(false)} />
  if (agents) return <TripAgents meta={meta} request={agents} onDone={takeTrip} onClose={() => setAgents(null)} onMedical={toMedical} onHealth={() => update({ text: '' })} />

  const goStep = (step) => update({ step })
  // A step that has been sent is not opened again. After a replacement in a sent trip: back to what is left to do.
  const next = (index) => setJourney((j) => {
    if (Object.values(j.results).some((r) => r.reference)) {
      const unsent = legs.some((_, i) => j.picks[i] && !j.results[i]?.reference)
      return { ...j, step: unsent ? 'review' : 'done' }
    }
    return { ...j, step: index + 1 < legs.length ? index + 1 : 'review' }
  })

  // ---- the plan ----
  if (journey.step === 'plan' || !legs.length) {
    const points = routePoints(legs).map((k) => point(meta, k)).filter(Boolean)
    const km = Math.round(points.slice(1).reduce((sum, p, i) => sum + distanceKm(points[i], p), 0) / 10) * 10
    return (
      <section className="journey">
        <BackLink />
        <h1>{t.jr.title}</h1>
        <p className="muted">{t.jr.intro}</p>
        <div className="journey-ask">
          <textarea className="field" rows={3} dir="auto" maxLength={2000} aria-label={t.jr.describe} placeholder={t.jr.placeholder}
            value={journey.text} onChange={(e) => update({ text: e.target.value })} />
          <div className="journey-agents-row">
            {!DEMO && (
              <>
                <label>{t.jr.agents.budget}
                  <input className="field" type="number" min={1} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />
                </label>
                <button type="button" className="button" disabled={journey.text.trim().length < 3} onClick={() => askAgents([])}>{t.jr.agents.go}</button>
              </>
            )}
            <button type="button" className={DEMO ? 'button' : 'outline'} disabled={reading || journey.text.trim().length < 3} onClick={layOut}>
              {reading ? t.jr.reading : t.jr.layOut}
            </button>
          </div>
        </div>
        {note && <p className="note">{note}</p>}

        <div className="journey-layout">
          <section>
            <div className="two journey-basics">
              <label>{t.jr.start}<input className="field" type="date" min={today()} value={journey.start} onChange={(e) => setStart(e.target.value)} /></label>
              <label>{t.jr.travellers}<input className="field" type="number" min={1} max={30} value={journey.travellers} onChange={(e) => update({ travellers: e.target.value === '' ? '' : clampWhole(e.target.value, 1, 30), picks: {} })} onBlur={() => journey.travellers === '' && update({ travellers: 1 })} /></label>
            </div>
            <h2>{t.jr.yourTrip}{legs.length > 0 && <span className="muted"> · {fill(t.jr.stepsN, { n: legs.length })}</span>}</h2>
            {journey.legs.map((leg, i) => (
              <LegEditor key={i} meta={meta} leg={leg} onChange={(changed) => setLegs(journey.legs.map((l, j) => (j === i ? changed : l)))}
                onRemove={() => setLegs(journey.legs.filter((_, j) => j !== i))} />
            ))}
            <div className="chips wrap journey-add">
              {Object.entries(t.jr.add).map(([kind, label]) => <button type="button" key={kind} className="chip" onClick={() => addLeg(kind)}>{label}</button>)}
            </div>
            <button type="button" className="button journey-begin" disabled={!legs.length} onClick={() => goStep(0)}>{t.jr.begin} {arrow}</button>
            {!DEMO && legs.length > 0 && <button type="button" className="outline journey-begin" onClick={() => askAgents(journey.legs)}>{t.jr.agents.choose}</button>}
            <p><a href="#/plan">{t.jr.oneCity}</a></p>
          </section>
          <aside className="journey-side">
            <RouteMap meta={meta} legs={legs} />
            {km > 0 && <p className="muted route-km">{fill(t.jr.kmAcross, { km })}</p>}
            <Timeline meta={meta} legs={legs} />
          </aside>
        </div>
      </section>
    )
  }

  // ---- one step at a time ----
  if (typeof journey.step === 'number') {
    const index = Math.min(journey.step, legs.length - 1)
    return (
      <Step key={`${index}:${JSON.stringify(legs[index])}`} meta={meta} journey={journey} legs={legs} index={index}
        onPick={(i, pick) => { setJourney((j) => ({ ...j, picks: { ...j.picks, [i]: pick }, skipped: (j.skipped ?? []).filter((x) => x !== i) })); next(i) }}
        onSkip={(i) => { setJourney((j) => { const picks = { ...j.picks }; delete picks[i]; return { ...j, picks, skipped: [...(j.skipped ?? []).filter((x) => x !== i), i] } }); next(i) }}
        onBack={() => goStep(index > 0 ? index - 1 : 'plan')}
        onJump={(i) => goStep(i)}
        onTime={(i, time) => setJourney((j) => ({ ...j, times: { ...j.times, [legKey(legs[i])]: time } }))} />
    )
  }

  const chosen = legs.map((leg, i) => [leg, journey.picks[i], i])
  const total = chosen.reduce((sum, [, pick]) => sum + (pick?.price ?? 0), 0)
  const payNow = chosen.reduce((sum, [, pick]) => sum + (pick ? Math.round(pick.price * 10) / 100 : 0), 0)
  const toSend = chosen.filter(([, pick, i]) => pick && !journey.results[i]?.reference)

  async function sendAll() {
    setSending(true)
    // Booking the whole trip for someone else: every host and provider sees who is coming.
    const forOther = other.on ? { for_name: other.name.trim(), for_phone: other.phone.trim() } : {}
    const pay = { pay_method: method, transaction_number: method === 'card' ? '' : tx, ...forOther }
    for (const [leg, pick, i] of toSend) {
      setJourney((j) => ({ ...j, results: { ...j.results, [i]: { sending: true } } }))
      try {
        const booking = await requestFor(leg, pick, journey, i, pay)()
        setJourney((j) => ({ ...j, results: { ...j.results, [i]: { reference: booking.reference } } }))
      } catch (e) {
        setJourney((j) => ({ ...j, results: { ...j.results, [i]: { error: e.message } } }))
      }
    }
    setSending(false)
    // Kept with the trip: a replacement sent later is for the same person.
    setJourney((j) => ({ ...j, sentFor: other.on ? other.name.trim() : '', forPerson: other.on ? { name: other.name.trim(), phone: other.phone.trim() } : null }))
    setJourney((j) => (chosen.every(([, pick, i]) => !pick || j.results[i]?.reference) ? { ...j, step: 'done' } : j))
  }

  // ---- goodbye ----
  if (journey.step === 'done') {
    return (
      <section className="journey journey-done">
        <p className="done-mark" aria-hidden="true">✈</p>
        <h1>{t.jr.doneTitle}</h1>
        <p className="muted">{t.jr.doneIntro}</p>
        <RouteMap meta={meta} legs={legs} done={99} />
        <Timeline meta={meta} legs={legs} picks={journey.picks} />
        {!DEMO && user && <Tracking meta={meta} journey={journey} legs={legs} onReplace={(i) => setJourney((j) => replaceStep(j, i))} />}
        <ul className="done-refs">
          {chosen.filter(([, pick]) => pick).map(([leg, , i]) => (
            <li key={i}><ServiceIcon name={ICONS[leg.kind]} size={16} /> <bdi>{journey.results[i]?.reference}</bdi></li>
          ))}
        </ul>
        <FamilyLink name={journey.sentFor} />
        <div className="two">
          <a className="button" href="#/bookings">{t.jr.seeBookings}</a>
          <button type="button" className="outline" onClick={() => setJourney(emptyJourney())}>{t.jr.another}</button>
        </div>
      </section>
    )
  }

  // ---- review and send ----
  const failed = chosen.some(([, , i]) => journey.results[i]?.error)
  return (
    <div className="journey-layout journey">
      <section>
        <h1>{t.jr.review}</h1>
        {journey.medical && <p className="note">{t.any.medicalAfter} <a href="#/medical/agents">{t.any.medicalNext}</a></p>}
        <p className="muted">{t.jr.reviewIntro}</p>
        <ul className="trip-review">
          {chosen.map(([leg, pick, i]) => {
            const result = journey.results[i] ?? {}
            return (
              <li key={i} className={pick ? '' : 'skipped'}>
                <span className="timeline-icon"><ServiceIcon name={ICONS[leg.kind]} size={18} /></span>
                <div className="stack-tight">
                  <ReviewLine meta={meta} leg={leg} pick={pick} />
                  {pick && <TripDetails kind={leg.kind} item={pick.item} price={pick.price} query={detailQuery(leg, pick.item, journey.travellers)} />}
                  {result.reference && <span className="sent">✓ {t.jr.sent} · <bdi>{result.reference}</bdi></span>}
                  {result.sending && <span className="muted">{t.jr.sending}</span>}
                  {result.error && <span className="note error">{t.jr.failed}: {t.errors[result.error] ?? t.errors.server}</span>}
                </div>
                <span className="review-end">
                  {pick ? <strong>{leg.kind === 'table' ? t.jr.agents.free : money(pick.price)}</strong> : <span className="muted">{t.jr.skipped}</span>}
                  {!result.reference && <button type="button" className="link" onClick={() => goStep(i)}>{t.jr.change}</button>}
                </span>
              </li>
            )
          })}
        </ul>
        <CashPlan trip={{ legs, picks: journey.picks, travellers: Number(journey.travellers) || 1 }} />
        {!DEMO && !chosen.some(([, , i]) => journey.results[i]?.reference) && <ChangePlan onChange={changePlan} />}
        <fieldset>
          <legend><h2>{t.payWith}</h2></legend>
          <div className="two">
            {Object.entries(t.pays).map(([k, label]) => <button type="button" key={k} className="pay" aria-pressed={method === k} onClick={() => setMethod(k)}>{label}</button>)}
          </div>
        </fieldset>
        {method !== 'card' && <label>{t.tx}<input className="field" inputMode="numeric" value={tx} onChange={(e) => setTx(e.target.value)} /></label>}
        <label className="check">
          <input type="checkbox" checked={other.on} onChange={(e) => setOther((o) => ({ ...o, on: e.target.checked }))} /> {t.svc.forSomeoneElse}
        </label>
        {other.on && (
          <>
            <div className="two">
              <label>{t.cal.theirName}
                <input className="field" required maxLength={80} autoComplete="off" value={other.name} onChange={(e) => setOther((o) => ({ ...o, name: e.target.value }))} />
              </label>
              <label>{t.cal.theirPhone}
                <input className="field" required type="tel" maxLength={32} dir="ltr" autoComplete="off" placeholder="+963 9xx xxx xxx" value={other.phone} onChange={(e) => setOther((o) => ({ ...o, phone: e.target.value }))} />
              </label>
            </div>
            <p className="muted">{t.jr.forOtherHint}</p>
          </>
        )}
        {failed && <p className="note error" role="alert">{t.jr.someFailed}</p>}
        <div className="step-nav">
          <button type="button" className="outline" onClick={() => goStep(legs.length - 1)}>{t.jr.back}</button>
          {user === null && <SignInToBook />}
          <button type="button" className="button" disabled={!user || sending || !toSend.length || (other.on && !(other.name.trim() && other.phone.trim()))} onClick={sendAll}>
            {sending ? t.jr.sending : fill(t.jr.sendAll, { n: toSend.length })}
          </button>
        </div>
      </section>
      <aside className="journey-side summary-card">
        <RouteMap meta={meta} legs={legs} done={99} />
        <dl className="car-lines">
          <div className="between total"><dt>{t.jr.tripTotal}</dt><dd>{money(total)}</dd></div>
          <div className="between"><dt>{t.jr.payNow}</dt><dd>{money(payNow)}</dd></div>
          <div className="between"><dt>{t.jr.payLater}</dt><dd>{money(Math.round((total - payNow) * 100) / 100)}</dd></div>
        </dl>
        <TripDates start={journey.start} end={end} />
      </aside>
    </div>
  )
}

function ReviewLine({ meta, leg, pick }) {
  const { t, tr, lang } = useLang()
  const name = usePointName(meta)
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
  return (
    <>
      <strong>{legTitle(t, leg, name)}</strong>
      <span className="muted">{legWhen(t, leg, day)}</span>
      {pick && <span><bdi>{tr(pick.item.title ?? pick.item.name)}</bdi></span>}
      {pick?.reason && <span className="agent-why" dir="auto">{pick.reason}</span>}
    </>
  )
}

function TripDates({ start, end }) {
  const { lang } = useLang()
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'long' }).format(new Date(`${iso}T00:00:00`))
  return <p className="muted">{day(start)} – {day(end)}</p>
}
