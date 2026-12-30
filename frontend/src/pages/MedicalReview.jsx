import { useEffect, useRef, useState } from 'react'
import { useUser } from '../auth.js'
import { DEMO } from '../demo.js'
import { asciiDigits } from '../digits.js'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { medicalApi } from '../medicalApi.js'
import { specialtyOf } from '../specialties.js'
import { hashParams, today } from '../stayDates.js'
import { isoInDays } from '../syriaDate.js'
import { fill } from '../talkApi.js'
import ClinicFile from '../components/ClinicFile.jsx'
import BackLink from '../components/BackLink.jsx'
import { EventsDuring } from '../components/EventParts.jsx'
import BottomSheet from '../components/BottomSheet.jsx'
import Button from '../components/Button.jsx'
import { Card } from '../components/Card.jsx'
import { Approx } from '../components/Price.jsx'
import { GuestStepper } from '../components/SearchBar.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { usePointName } from '../components/ServiceParts.jsx'
import SignInToBook from '../components/SignInToBook.jsx'
import { HomeFit, LandBorderNote, ReturnNote } from '../components/TravelFit.jsx'
import TripDetails from '../components/TripDetails.jsx'
import { tripQuery } from './MedicalAgents.jsx'
import { BookingLinks, Meta } from './MedicalTrip.jsx'

// #/medical/trip: the whole medical trip with one total, every part to change, sent only with the button (the design's screen 19).
// The choices live in the address, so signing in or a look at a stay and back keeps them. Prices are always the server's.

const PARTS = ['stay_id', 'arrival_driver', 'departure_driver', 'shuttle_driver']
// What was picked by hand goes, to be chosen again; what was left out stays left out.
const pickAgain = (trip) => Object.fromEntries(PARTS.map((k) => [k, trip[k] === 'none' ? 'none' : '']))
const focusOnMount = (el) => el?.focus()
const AIRPORTS = ['damascus', 'aleppo', 'latakia']

function readTrip() {
  const p = hashParams()
  return { clinic_id: p.clinic_id ?? '', procedure: p.procedure ?? '', start: p.start ?? '', guests: Number(p.guests) || 1, airport: p.airport ?? '', budget: Number(p.budget) || 0, asked: p.asked ?? '',
    ...Object.fromEntries(PARTS.map((k) => [k, p[k] ?? ''])) }
}

/** A list to choose one thing from, in a sheet: name, a line about it, its price. */
function Options({ items, chosen, onPick }) {
  return (
    <ul className="sheet-options">
      {items.map((x) => (
        <li key={x.id}>
          <button type="button" aria-pressed={x.id === chosen} onClick={() => onPick(x.id)}>
            <span className="stack-tight"><b dir="auto">{x.name}</b>{x.text && <span className="muted">{x.text}</span>}</span>
            {x.price != null && <strong>{money(x.price)}</strong>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export default function MedicalReview({ meta }) {
  const { t, tr, lang } = useLang()
  const m = t.med
  const a = t.ma
  const g = t.mg
  const { user } = useUser()
  const name = usePointName(meta)
  const [trip, setTrip] = useState(readTrip)
  const [plan, setPlan] = useState(null)
  const [planFor, setPlanFor] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [note, setNote] = useState('')
  const [clinics, setClinics] = useState([])
  const [sheet, setSheet] = useState('')
  const [busy, setBusy] = useState(false)
  const [cheapest, setCheapest] = useState('')  // the stay "Make it cheaper" picked, to say why
  const [phone, setPhone] = useState('')
  const [sent, setSent] = useState(null)
  const [sendError, setSendError] = useState('')
  const phoneRef = useRef(null)
  const set = (changes) => { setNote(''); setTrip((x) => ({ ...x, ...changes })) }
  const { budget, asked: mentioned, ...asked } = trip
  const key = JSON.stringify(asked)
  const complete = Boolean(trip.clinic_id && trip.procedure && trip.start)
  const fresh = plan && planFor === key  // the price on screen is for the trip on screen

  useEffect(() => { if (user?.phone) setPhone((p) => p || user.phone) }, [user?.phone])
  useEffect(() => { if (trip.procedure && !DEMO) medicalApi.clinics({ procedure: trip.procedure }).then(setClinics).catch(() => {}) }, [trip.procedure])
  useEffect(() => { window.history.replaceState(null, '', `#/medical/trip?${tripQuery(trip)}`) }, [trip])
  useEffect(() => {
    if (!complete || DEMO) return
    const abort = new AbortController()
    setError('')
    setSent(null)
    setSendError('')
    medicalApi.plan(asked, abort.signal).then((next) => { if (!abort.signal.aborted) { setPlan(next); setPlanFor(key) } }).catch((e) => {
      if (abort.signal.aborted) return
      // A stay or a driver that is no longer free: choose again, and say so.
      const gone = e.message === 'stay_not_available' && trip.stay_id ? { stay_id: '' }
        : e.message === 'driver_not_found' && PARTS.slice(1).some((k) => trip[k] && trip[k] !== 'none') ? { ...pickAgain(trip), stay_id: trip.stay_id }
          // Planned before signing in, with the person's own home or car in it.
          : e.message === 'own_listing' && PARTS.some((k) => trip[k] && trip[k] !== 'none') ? pickAgain(trip) : null
      if (gone) { setTrip((x) => ({ ...x, ...gone })); setNote(e.message === 'own_listing' ? a.ownChanged : t.errors[e.message]) } else setError(e.message)
    })
    return () => abort.abort()
  }, [key, attempt])

  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))

  /** "Make it cheaper" and "Closer to the clinic": the first stay of that order, or a word that this is it already. */
  async function otherStay(prefer) {
    setBusy(true)
    setNote('')
    try {
      const { stays } = await medicalApi.plan({ ...asked, stay_id: '', prefer })
      const now = plan.stays.find((p) => p.id === plan.selected.stay_id)
      const better = stays[0] && (!now || (prefer === 'price' ? stays[0].stay_total < now.stay_total : stays[0].distance_km < now.distance_km))
      if (prefer === 'price') setCheapest(better ? stays[0].id : now?.id ?? '')
      if (better) { set({ stay_id: stays[0].id }); setNote(fill(prefer === 'price' ? a.nowCheaper : a.nowCloser, { name: tr(stays[0].name) })) }
      else setNote(prefer === 'price' ? a.cheapestAlready : a.closestAlready)
    } catch (e) {
      setNote(t.errors[e.message] ?? t.errors.server)
    }
    setBusy(false)
  }

  async function send(event) {
    event.preventDefault()
    setBusy(true)
    setSendError('')
    try {
      // What is on screen is what is asked for: a part with nothing in it is left out, not filled in by the server.
      const picks = Object.fromEntries(PARTS.map((k) => [k, plan.selected[k] ?? 'none']))
      setSent(await medicalApi.request({ clinic_id: trip.clinic_id, procedure: trip.procedure, start: trip.start, guests: trip.guests, airport: trip.airport, ...picks, ...(mentioned && { asked: mentioned.split(',').filter((k) => k in a.said) }), phone: asciiDigits(phone).trim() }))
    } catch (e) {
      setSendError(e.message)
      if (['stay_not_available', 'driver_not_found', 'own_listing'].includes(e.message)) { setTrip((x) => ({ ...x, ...pickAgain(x) })); setAttempt((n) => n + 1) }
      phoneRef.current?.focus()
    }
    setBusy(false)
  }

  if (DEMO) return <section className="medical-side"><BackLink /><h1>{a.title}</h1><p className="note">{t.errors.demo_only}</p></section>
  if (!complete || (error && !plan)) {
    return (
      <section className="medical-side">
        <BackLink />
        <h1>{a.title}</h1>
        {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
        <div className="offer-actions"><Button href="#/medical/agents">{a.go}</Button>{error && <Button kind="secondary" onClick={() => setAttempt((n) => n + 1)}>{m.retry}</Button>}</div>
      </section>
    )
  }
  if (!plan) return <section className="medical-side"><BackLink /><p role="status">{t.loading}</p></section>

  const { cost, selected, schedule } = plan
  const stay = plan.stays.find((p) => p.id === selected.stay_id)
  const visits = schedule.filter((row) => row.kind === 'visit').length
  const treatment = tr(plan.procedure.name)
  const close = () => setSheet('')
  const pick = (changes) => { set(changes); close() }
  const leaveOut = (part) => ({ id: 'none', name: a.leaveOut[part] })
  const drivers = (list) => list.map((d) => ({ id: d.id, name: tr(d.title), text: `${t.more.vehicles[d.vehicle]} · ${fill(t.more.seatsUpTo, { n: d.seats })}`, price: d.ride_price }))
  // What a line's "Full details" show: the same facts and the server's split, opened in place so the trip stays as it is.
  const ride = (part, date, from, to, label) => {
    const driver = plan[`${part}_rides`].find((d) => d.id === selected[`${part}_driver`])
    return driver && (
      <TripDetails key={part} kind="ride" item={driver} price={cost[part]} split={plan.splits[part]} label={label}
        reason={driver.id === plan[`${part}_rides`][0].id ? g.cheapestRide : ''}
        query={`?${new URLSearchParams({ date, start: from, end: to, passengers: plan.guests, time: '12:00' })}`} />
    )
  }
  const point = `airport_${plan.airport}`
  const { city } = plan.clinic
  const details = {
    clinic: <TripDetails kind="clinic" item={plan.clinic} price={cost.treatment} split={plan.splits.clinic}
      query={`?${new URLSearchParams({ procedure: trip.procedure, start: plan.start, guests: plan.guests, airport: plan.airport })}`} />,
    stay: stay && (
      <>
        <HomeFit place={stay} />
        <TripDetails kind="stay" item={stay} price={cost.stay} split={plan.splits.stay}
          reason={stay.id === cheapest ? g.cheapest : stay.id === plan.stays[0].id ? g.closest : ''}
          query={`?${new URLSearchParams({ check_in: plan.start, check_out: plan.end, guests: plan.guests })}`} />
      </>
    ),
    airport: <>{ride('arrival', plan.start, point, city, m.cost.arrival)}{ride('departure', plan.end, city, point, m.cost.departure)}</>,
    shuttle: ride('shuttle', schedule.find((row) => row.kind === 'visit')?.date, city, city),
  }
  const lines = [
    ['clinic', specialtyOf(trip.procedure)?.icon ?? 'medical', treatment, `${tr(plan.clinic.name)}, ${tr(plan.clinic.area)}`, cost.treatment],
    ['stay', 'bed', stay ? tr(stay.name) : m.cost.stay, stay ? `${fill(m.nightsN, { n: plan.nights })} · ${fill(m.distance, { n: stay.distance_km })}` : trip.stay_id === 'none' ? a.leftOut : m.noneFree.stay, stay && cost.stay],
    ['airport', 'plane', a.airportRides, trip.airport ? (cost.arrival || cost.departure ? name(`airport_${trip.airport}`) : [trip.arrival_driver, trip.departure_driver].every((x) => x === 'none') ? a.leftOut : m.noneFree.arrival) : m.noAirport, cost.arrival + cost.departure],
    ...(visits ? [['shuttle', 'car', a.clinicRides, cost.shuttle ? fill(a.ridesForVisits, { rides: visits * 2, visits }) : trip.shuttle_driver === 'none' ? a.leftOut : m.noneFree.shuttle, cost.shuttle]] : []),
  ]
  const over = budget && cost.total > budget
  const sheets = {
    clinic: () => <Options chosen={trip.clinic_id} items={clinics.map((c) => ({ id: c.id, name: tr(c.name), text: `${tr(c.area)} · ${name(c.city)}`, price: c.procedures.find((p) => p.key === trip.procedure)?.price }))}
      onPick={(id) => { const { city } = clinics.find((c) => c.id === id); pick({ clinic_id: id, ...pickAgain(trip), airport: trip.airport && AIRPORTS.includes(city) ? city : trip.airport }) }} />,
    stay: () => (
      <>
        <Options chosen={trip.stay_id === 'none' ? 'none' : selected.stay_id} items={[...plan.stays.map((p) => ({ id: p.id, name: tr(p.name), text: `${tr(p.where)} · ${fill(m.distance, { n: p.distance_km })}`, price: p.stay_total })), leaveOut('stay')]} onPick={(id) => pick({ stay_id: id })} />
        {stay && <a href={`#/place/${stay.id}?${new URLSearchParams({ check_in: plan.start, check_out: plan.end, guests: plan.guests })}`}>{fill(a.look, { name: tr(stay.name) })}</a>}
      </>
    ),
    airport: () => (
      <>
        <label className="stack-tight">{m.airport}
          <select className="field" value={trip.airport} onChange={(e) => set({ airport: e.target.value, arrival_driver: '', departure_driver: '' })}>
            <option value="">{m.noAirport}</option>
            {AIRPORTS.map((x) => <option key={x} value={x}>{t.more.airports[x]}</option>)}
          </select>
        </label>
        {trip.airport && [['arrival', plan.arrival_rides], ['departure', plan.departure_rides]].map(([part, list]) => (
          <section key={part}><h3>{m.cost[part]}</h3>
            <Options chosen={trip[`${part}_driver`] === 'none' ? 'none' : selected[`${part}_driver`]} items={[...drivers(list), leaveOut('ride')]} onPick={(id) => set({ [`${part}_driver`]: id })} />
          </section>
        ))}
      </>
    ),
    shuttle: () => <Options chosen={trip.shuttle_driver === 'none' ? 'none' : selected.shuttle_driver} items={[...drivers(plan.shuttle_rides), leaveOut('ride')]} onPick={(id) => pick({ shuttle_driver: id })} />,
    dates: () => (
      <div className="stack">
        <label>{m.arrive}<input className="field" type="date" min={today()} max={isoInDays(690)} value={trip.start} onChange={(e) => e.target.value >= today() && set({ start: e.target.value, ...pickAgain(trip) })} /></label>
        <div className="between"><span>{m.guests}</span><GuestStepper value={trip.guests} onChange={(guests) => set({ guests, ...pickAgain(trip) })} /></div>
      </div>
    ),
  }
  const titles = { clinic: m.clinic, stay: m.stayPart, airport: a.airportRides, shuttle: a.clinicRides, dates: a.otherDates }

  return (
    <Meta.Provider value={meta}>
      <section className="medical-side medical-review" aria-busy={!fresh}>
        <BackLink />
        <h1>{fill(a.yourTrip, { treatment })}</h1>
        <p className="muted">{day(plan.start)} – {day(plan.end)} · {fill(m.nightsN, { n: plan.nights })} · {plan.guests === 1 ? a.personOne : fill(a.peopleN, { n: plan.guests })}</p>

        <div className="review-total" aria-live="polite">
          <span>{a.oneTotal}</span>
          <p><strong>{money(cost.total)}</strong> <Approx amount={cost.total} /></p>
          {budget > 0 && (
            <>
              <span className="review-bar" aria-hidden="true"><i className={over ? 'over' : ''} style={{ width: `${Math.min(100, (cost.total / budget) * 100)}%` }} /></span>
              <span className="between"><span>{over ? fill(a.over, { amount: money(cost.total - budget) }) : fill(a.under, { amount: money(budget - cost.total) })}</span><span>{fill(a.budgetChip, { amount: money(budget) })}</span></span>
            </>
          )}
          <small>{m.onePatient}</small>
        </div>
        {plan.missing.length > 0 && <p className="note warn" role="alert">{m.incomplete} {plan.missing.map((k) => m.cost[k]).join(', ')}</p>}
        {note && <p className="note" role="status">{note}</p>}
        {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}

        <Card as="ul" className="review-lines">
          {lines.map(([part, icon, title, text, price]) => (
            <li key={part}>
              <span className="tile-icon"><ServiceIcon name={icon} size={20} /></span>
              <div className="stack-tight review-what"><b dir="auto">{title}</b><span className="muted">{text}</span>{details[part]}</div>
              <span className="review-price">
                <strong>{price ? money(price) : '—'}</strong>
                {!sent && <button type="button" className="link" disabled={busy} aria-label={`${a.change}: ${title}`} onClick={() => setSheet(part)}>{a.change}</button>}
              </span>
            </li>
          ))}
        </Card>

        <Card className="review-days">
          <h2>{a.yourDays}</h2>
          <ol>{schedule.map((row, i) => <li key={row.date} className={`day-${row.kind}`}><small>{fill(a.dayN, { n: i })}</small><span title={day(row.date)}>{a.kinds[row.kind]}</span></li>)}</ol>
          {plan.nights !== plan.procedure.nights && <p className="muted">{fill(m.fridayNote, { n: plan.procedure.nights })}</p>}
        </Card>

        <ReturnNote plan={plan} />
        {!plan.airport && <LandBorderNote />}

        {!sent && (
          <div className="chips">
            <button type="button" className="chip" disabled={busy || !fresh} onClick={() => otherStay('price')}><ServiceIcon name="wallet" size={16} /> {a.cheaper}</button>
            <button type="button" className="chip" disabled={busy || !fresh} onClick={() => otherStay('near')}><ServiceIcon name="map" size={16} /> {a.closer}</button>
            <button type="button" className="chip" disabled={busy} onClick={() => setSheet('dates')}><ServiceIcon name="today" size={16} /> {a.otherDates}</button>
          </div>
        )}

        <ClinicFile clinicId={trip.clinic_id} />
        <p className="note warn" role="note">{m.disclaimer}</p>
        {sent ? (
          <Card className="stack">
            <p className="note" role="status" tabIndex={-1} ref={focusOnMount}>{m.sent} <bdi dir="ltr">{sent.reference}</bdi></p>
            <Button href="#/medical/trips">{m.seeTrips}</Button>
            <BookingLinks selected={sent.package.selected} start={sent.start} end={sent.end} guests={sent.guests} airport={sent.package.airport} city={sent.city} schedule={sent.package.schedule} />
          </Card>
        ) : (
          <form className="review-send stack" onSubmit={send}>
            <label>{m.phone}
              <input ref={phoneRef} className="field" required type="tel" maxLength={32} dir="ltr" autoComplete="tel" placeholder="+963 9xx xxx xxx" aria-invalid={sendError === 'bad_phone' || undefined}
                aria-describedby="review-note" value={phone} onChange={(e) => { setPhone(e.target.value); setSendError('') }} />
            </label>
            {sendError && <p className="note error" role="alert">{sendError === 'bad_phone' ? m.phoneHint : sendError === 'lost_answer' ? m.lostAnswer : t.errors[sendError] ?? t.errors.server}</p>}
            {user === null && <SignInToBook />}
            <p id="review-note" className="muted">{a.beforeSend}</p>
            <Button type="submit" disabled={!user || !fresh || busy}>{a.send}</Button>
          </form>
        )}
        <EventsDuring city={plan.clinic.city} start={plan.start} end={plan.end} meta={meta} />
        {sheet && <BottomSheet title={titles[sheet]} onClose={close} footer={['airport', 'dates'].includes(sheet) ? <Button onClick={close}>{t.gd.save}</Button> : null}>{sheets[sheet]()}</BottomSheet>}
      </section>
    </Meta.Provider>
  )
}
