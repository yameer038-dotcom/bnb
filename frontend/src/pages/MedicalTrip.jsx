import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useUser } from '../auth.js'
import Price, { Approx } from '../components/Price.jsx'
import { asciiDigits, onlyDigits } from '../digits.js'
import { isoInDays } from '../syriaDate.js'
import { intlLocale } from '../intlLocale.js'
import { TripCare } from '../components/MedicalCare.jsx'
import { TripCoordinator } from '../components/Coordinator.jsx'
import { money, useLang } from '../i18n/index.js'
import { DEMO } from '../demo.js'
import { medicalApi } from '../medicalApi.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, stayQuery, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import PlaceCard from '../components/PlaceCard.jsx'
import { DriverCard, usePointName } from '../components/ServiceParts.jsx'
import SignInToBook from '../components/SignInToBook.jsx'
import BackLink from '../components/BackLink.jsx'
import { HomeFit } from '../components/TravelFit.jsx'
import StepBar from '../components/StepBar.jsx'
import MedicalReports, { goToReports } from '../components/MedicalReports.jsx'

// #/medical/plan: a trip for a treatment (docs/medical-trips.md). Procedure and clinic, then the server's plan:
// days, a day-by-day schedule, places near the clinic, rides and one total. The choices live in the address,
// so going to a place or a driver and back keeps them.

const PICKS = { stay: 'stay_id', arrival: 'arrival_driver', departure: 'departure_driver', shuttle: 'shuttle_driver' }
const KEYS = ['procedure', 'clinic_id', 'start', 'guests', 'airport', ...Object.values(PICKS)]
const LISTS = { stay_id: 'stays', arrival_driver: 'arrival_rides', departure_driver: 'departure_rides', shuttle_driver: 'shuttle_rides' }
const tripOf = (f) => JSON.stringify([f.procedure, f.clinic_id, f.start, f.guests, f.airport])  // without the choices
const NO_PICKS = { stay_id: '', arrival_driver: '', departure_driver: '', shuttle_driver: '' }

// Also reads a link from the assistant: a named clinic with no airport means no airport rides.
function readForm() {
  const p = hashParams()
  return { ...Object.fromEntries(KEYS.map((key) => [key, p[key] ?? ''])), guests: p.guests || '2', airport: p.airport ?? (p.clinic_id ? '' : 'damascus') }
}

// As a ref: moves focus to the element when it appears, so it is not lost with the control that was there.
const focusOnMount = (el) => el?.focus()
const showOnMount = (el) => el?.scrollIntoView({ block: 'nearest' })

function useDay() {
  const { lang } = useLang()
  const format = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
  return (iso) => format.format(new Date(`${iso}T00:00:00`))
}

// The page's meta, for city names in the pieces below.
export const Meta = createContext(null)

/** Where to send the request for each chosen part: the stay and every ride has its own host or driver. */
export function BookingLinks({ selected, start, end, guests, airport, city, schedule }) {
  const { t } = useLang()
  const m = t.med
  const name = usePointName(useContext(Meta))
  const day = useDay()
  const ride = (driver, date, from, to, time = '12:00') =>
    `#/ride/${driver}?${new URLSearchParams({ date, start: from, end: to, passengers: guests, time })}`
  const point = airport ? `airport_${airport}` : ''
  const stay = selected.stay_id && start >= today() && `#/book/${selected.stay_id}${stayQuery({ check_in: start, check_out: end, guests })}`
  // One group for each day with a ride: [short text, full name, address].
  const days = []
  if (selected.arrival_driver && point) days.push({ date: start, links: [[m.bookArrival, m.bookArrival, ride(selected.arrival_driver, start, point, city)]] })
  if (selected.shuttle_driver) {
    const title = fill(m.bookShuttle, { city: name(city) })
    for (const visit of schedule.filter((row) => row.kind === 'visit')) {
      // Two requests with different times: the server takes the same driver, date, time and route for one request sent twice.
      days.push({ date: visit.date, title, links: [[m.shuttleThere, '09:00'], [m.shuttleBack, '13:00']]
        .map(([way, time]) => [way, `${title}: ${way}`, ride(selected.shuttle_driver, visit.date, city, city, time)]) })
    }
  }
  if (selected.departure_driver && point) days.push({ date: end, links: [[m.bookDeparture, m.bookDeparture, ride(selected.departure_driver, end, city, point)]] })
  const coming = days.filter((group) => group.date >= today())
  if (!stay && !coming.length) return null
  return (
    <>
      <p className="muted">{m.sendEach}</p>
      <div className="plan-links">
        {stay && <a className="outline plan-link" href={stay}><span>{m.bookStay}</span></a>}
        {coming.map((group) => (
          <div key={group.date} className="med-day">
            <p><strong>{day(group.date)}</strong>{group.title && <span className="muted"> · {group.title}</span>}</p>
            <div className="med-pair">
              {group.links.map(([text, label, href]) => (
                <a key={href} className="outline plan-link" href={href} aria-label={`${label} (${day(group.date)})`}><span>{text}</span></a>
              ))}
            </div>
          </div>
        ))}
      </div>
      {selected.shuttle_driver && <p className="muted">{m.shuttleTwoWays}</p>}
    </>
  )
}

function CostLines({ cost }) {
  const { t } = useLang()
  const m = t.med
  return (
    <>
    <dl className="car-lines">
      {['treatment', 'stay', 'arrival', 'departure', 'shuttle'].filter((part) => cost[part]).map((part) => (
        <div key={part} className="between"><dt>{m.cost[part]}</dt><dd>{money(cost[part])}</dd></div>
      ))}
      <div className="between total" aria-live="polite" aria-atomic="true"><dt>{m.total}</dt><dd><Price amount={cost.total} /></dd></div>
      <div className="between"><dt>{m.payNow}</dt><dd><Price amount={cost.pay_now} /></dd></div>
      <div className="between"><dt>{m.payLater}</dt><dd><Price amount={cost.pay_later} /></dd></div>
    </dl>
      {cost.treatment > 0 && <p className="med-one muted">{m.onePatient}</p>}
      </>
  )
}

function Schedule({ rows }) {
  const { t } = useLang()
  const day = useDay()
  return (
    <ol className="med-schedule">
      {rows.map((row) => (
        <li key={row.date} className={row.kind}>
          <span className="med-date">{day(row.date)}</span>
          <span>{t.med.kinds[row.kind]}</span>
        </li>
      ))}
    </ol>
  )
}

/** Where a request has got to: sent, confirmed, arrived, done. A declined or cancelled one has no line. */
export function TripProgress({ trip }) {
  const p = useLang().t.ms.progress
  const confirmed = trip.status === 'confirmed'
  if (!confirmed && trip.status !== 'requested') return null
  const steps = [['sent', true], ['answer', confirmed], ['arrive', confirmed && trip.start <= today()], ['done', confirmed && trip.end < today()]]
  const now = steps.filter(([, done]) => done).length - 1
  return (
    <ol className="trip-progress" aria-label={p.label}>
      {steps.map(([key, done], i) => <li key={key} className={done ? 'done' : ''} aria-current={i === now ? 'step' : undefined}>{p[key]}</li>)}
    </ol>
  )
}

/** #/medical/trips: the person's own medical trips, with their reports. */
export function MedicalTrips({ meta }) {
  const { t } = useLang()
  const [version, setVersion] = useState(0)
  return (
    <Meta.Provider value={meta}>
      <section className="medical-page medical-side">
        <BackLink />
        <MyTrips version={version} onCancelled={() => setVersion((v) => v + 1)} level="h1" />
        <p><a href="#/medical/plan">{t.ms.planWhole}</a></p>
      </section>
    </Meta.Provider>
  )
}

function MyTrips({ version, onCancelled, level: Heading = 'h2' }) {
  const { t, tr } = useLang()
  const m = t.med
  const day = useDay()
  const [trips, setTrips] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [refused, setRefused] = useState(null)  // { reference, code }
  const [answers, setAnswers] = useState({})  // reference -> the doctor's current decision
  const load = () => medicalApi.trips().then(setTrips).catch((e) => setError(e.message))
  useEffect(() => {
    let stale = false
    medicalApi.trips()
      .then((next) => !stale && (setTrips(next), setError('')))
      .catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [version])

  async function cancel(reference) {
    if (!window.confirm(m.cancelAsk)) return
    setRefused(null)
    setBusy(reference)
    try {
      await medicalApi.cancel(reference)
      onCancelled(reference)
    } catch (e) {
      await load()
      setBusy('')
      setRefused({ reference, code: e.message })  // shown in the card, and focused there
      return
    }
    await load()
    setBusy('')
    document.getElementById(`med-${reference}`)?.focus()  // its cancel button is gone
  }

  return (
    <section className="med-trips">
      <Heading tabIndex={-1}>{m.myTrips}</Heading>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {trips === null && !error && <p>{t.loading}</p>}
      {trips?.length === 0 && <p className="muted">{m.noTrips}</p>}
      {trips?.map((trip) => {
        const open = trip.status === 'requested' || trip.status === 'confirmed'
        const started = trip.start < today()  // too late to cancel; rides still to come can be booked
        return (
          <article key={trip.reference} id={`med-${trip.reference}`} tabIndex={-1} className="med-trip">
            <div className="between">
              <h3>{tr(trip.procedure_name)} · <bdi>{tr(trip.clinic_name)}</bdi></h3>
              <span className={`tag med-status ${trip.status}`}>{m.statuses[trip.status]}</span>
            </div>
            <TripProgress trip={trip} />
            {answers[trip.reference] && (
              <button type="button" className="link medfile-answered" onClick={() => goToReports(trip.reference)}>
                {t.medFiles.answered}: {t.medFiles.decisions[answers[trip.reference]]}
              </button>
            )}
            <p className="muted">{day(trip.start)} – {day(trip.end)} · {`${m.guests}: ${trip.guests}`} · {money(trip.total)} · <bdi dir="ltr">{trip.reference}</bdi></p>
            {refused?.reference === trip.reference && (
              <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{t.errors[refused.code] ?? t.errors.server}</p>
            )}
            {open && (
              <details>
                <summary>{m.details}</summary>
                <Schedule rows={trip.package.schedule} />
                <CostLines cost={trip.package.cost} />
                {trip.end >= today() && (
                  <BookingLinks selected={trip.package.selected} start={trip.start} end={trip.end} guests={trip.guests}
                    airport={trip.package.airport ?? trip.airport} city={trip.city} schedule={trip.package.schedule} />
                )}
                {!started && <button type="button" className="link" disabled={busy === trip.reference} onClick={() => cancel(trip.reference)}>{m.cancel}</button>}
              </details>
            )}
            {open && <TripCoordinator reference={trip.reference} />}
            <TripCare reference={trip.reference} />
            <MedicalReports trip={trip}
              onAnswer={(decision) => setAnswers((all) => ({ ...all, [trip.reference]: decision }))} />
          </article>
        )
      })}
    </section>
  )
}

// The view-only demo has no server to price a trip: say so, rather than show a form that cannot work.
function DemoNote() {
  const { t } = useLang()
  return (
    <section className="cars-page trip-planner medical-page">
      <BackLink />
      <h1>{t.med.title}</h1>
      <p className="muted">{t.med.intro}</p>
      <p className="note warn" role="note">{t.med.disclaimer}</p>
      <p className="note">{t.errors.demo_only}</p>
    </section>
  )
}

export default function MedicalTrip({ meta }) {
  return DEMO ? <DemoNote /> : <Builder meta={meta} />
}

function Builder({ meta }) {
  const { t, tr } = useLang()
  const m = t.med
  const { user } = useUser()
  const name = usePointName(meta)
  const day = useDay()
  const [form, setForm] = useState(readForm)
  const [procedures, setProcedures] = useState(null)
  const [clinics, setClinics] = useState(null)
  const [clinicError, setClinicError] = useState('')
  const [clinicAttempt, setClinicAttempt] = useState(0)
  const [plan, setPlan] = useState(null)
  const [loading, setLoading] = useState(false)
  const [planKey, setPlanKey] = useState('')  // the form the plan on screen was made for
  const [planError, setPlanError] = useState('')
  const [attempt, setAttempt] = useState(0)  // Retry
  const phoneRef = useRef(null)
  const [trips, setTrips] = useState([])
  const retried = useRef(false)  // move focus to the plan when it arrives
  const daysRef = useRef(null)
  const typed = useRef(false)  // the last change was typed: wait for the rest before asking
  const [error, setError] = useState('')
  const [phone, setPhone] = useState('')
  const [sent, setSent] = useState(null)
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const failedSend = useRef(false)
  const [version, setVersion] = useState(0)
  const [dropped, setDropped] = useState('')  // why a kept choice was let go

  // A change to the trip starts the choices again; a change of choice keeps the trip.
  const set = (changes) => {
    setDropped('')
    setForm((f) => ({ ...f, ...NO_PICKS, ...changes }))
  }
  const choose = (pick, value) => {
    setDropped('')
    setForm((f) => ({ ...f, [pick]: value }))
  }
  // A half-typed year is a date in the past: wait for the rest instead of saying so.
  const ready = Boolean(form.procedure && form.clinic_id && form.start >= today() && Number(form.guests) >= 1)
  const key = JSON.stringify(form)
  const keyRef = useRef(key)  // the trip on screen now, for an answer that arrives late
  keyRef.current = key
  // A whole date that has gone by (from an old link), not a year still being typed.
  const pastDate = form.start >= '2000' && form.start < today()

  // Which hand-made choices an answer of "no longer free" is about.
  const goneKind = (code) => (code === 'stay_not_available' ? ['stay_id']
    : code === 'driver_not_found' ? ['arrival_driver', 'departure_driver', 'shuttle_driver']
      : code === 'own_listing' ? Object.values(PICKS) : [])
  const handPicked = (code) => goneKind(code).filter((pick) => form[pick] && form[pick] !== 'none')

  // Let those choices go and say why. A driver still listed stays chosen, unless every chosen one is (then the route is the trouble).
  async function letGo(code) {
    setDropped(code)
    let lost = handPicked(code)
    if (code === 'driver_not_found' && lost.length > 1) {
      const live = await servicesApi.drivers().catch(() => null)
      const missing = live ? lost.filter((pick) => !live.some((d) => d.id === form[pick])) : []
      if (missing.length) lost = missing
    }
    setForm((f) => ({ ...f, ...Object.fromEntries(lost.filter((pick) => f[pick] === form[pick]).map((pick) => [pick, ''])) }))
  }

  useEffect(() => { medicalApi.procedures().then(setProcedures).catch((e) => setError(e.message)) }, [])
  useEffect(() => { if (user?.phone) setPhone((p) => p || user.phone) }, [user?.phone])

  useEffect(() => {
    if (!form.procedure) return
    let stale = false
    setClinics(null)
    setClinicError('')
    medicalApi.clinics({ procedure: form.procedure })
      .then((found) => {
        if (stale) return
        setClinics(found)
        if (!found.some((c) => c.id === form.clinic_id)) set({ clinic_id: found[0]?.id ?? '' })
      })
      .catch((e) => !stale && setClinicError(e.message))
    return () => { stale = true }
  }, [form.procedure, clinicAttempt])

  useEffect(() => {
    // "No airport" is empty on purpose: keep it in the address, or a reload would bring the default back.
    const shown = Object.entries(form).filter(([k, v]) => v || k === 'airport')
    window.history.replaceState(null, '', `#/medical/plan?${new URLSearchParams(shown)}`)
    setSent(null)
    setSendError('')
    setError('')
    setPlanError('')
    const wait = typed.current ? 400 : 0
    typed.current = false
    if (!ready) { setPlan(null); setLoading(false); return }
    let stale = false
    const abort = new AbortController()
    setLoading(true)
    const timer = setTimeout(() => medicalApi.plan(form, abort.signal)
      .then((next) => !stale && (setPlan(next), setPlanKey(key), setLoading(false)))
      .catch((e) => {
        if (stale) return
        // Plan again without the choice that went away, so there is something to choose.
        if (handPicked(e.message).length) {
          letGo(e.message)
          return
        }
        // The old plan stays, marked out of date, with a way to try again.
        setLoading(false)
        setPlanError(e.message)
      }), wait)
    return () => {
      stale = true
      clearTimeout(timer)
      abort.abort()
    }
  }, [key, attempt])

  useEffect(() => {
    if (!user) { setTrips([]); return }
    let stale = false
    medicalApi.trips().then((found) => !stale && setTrips(found)).catch(() => {})  // My medical trips shows the error
    return () => { stale = true }
  }, [user?.id, version])

  const outdated = Boolean(plan) && planKey !== key  // the plan on screen is for an earlier form

  // An open request for this trip; a different choice of place or driver is a different request.
  const earlier = plan && !outdated && trips.find((trip) => (trip.status === 'requested' || trip.status === 'confirmed')
    && trip.clinic_id === form.clinic_id && trip.procedure === form.procedure && trip.start === form.start
    && trip.guests === Number(form.guests) && (trip.package.airport ?? '') === form.airport
    && Object.values(PICKS).every((pick) => {
      const saved = trip.package.selected[pick] ?? null
      if (form[pick]) return (form[pick] === 'none' ? null : form[pick]) === saved
      // Not chosen by hand: the same first choice, or the saved one is no longer offered (its booking was accepted).
      return saved === (plan.selected[pick] ?? null) || (saved !== null && !plan[LISTS[pick]].some((x) => x.id === saved))
    }))
  const shownRequest = sent || earlier  // the request shown in place of the form
  // Dates and days: the request's own when one is shown (the clinic may have changed since), else the plan's.
  const view = shownRequest && plan ? {
    start: shownRequest.start, end: shownRequest.end, guests: shownRequest.guests,
    schedule: shownRequest.package.schedule, airport: shownRequest.package.airport ?? plan.airport,
    nights: shownRequest.package.schedule.length - 1,
  } : plan

  async function send(event) {
    event.preventDefault()
    const asked = key
    setSendError('')
    setSending(true)
    // What is on screen is what is asked for: a part with nothing chosen is left out, not filled in by the server.
    const picks = Object.fromEntries(Object.values(PICKS).map((pick) => [pick, plan.selected[pick] ?? 'none']))
    try {
      const trip = await medicalApi.request({
        clinic_id: form.clinic_id, procedure: form.procedure, start: form.start, guests: Number(form.guests),
        airport: form.airport, ...picks, phone: asciiDigits(phone).trim(),
      })
      // Changed while sending: the request is under My medical trips, and is not the trip on screen.
      if (keyRef.current === asked) setSent(trip)
      setVersion((v) => v + 1)
    } catch (e) {
      if (e.message === 'lost_answer') setVersion((v) => v + 1)  // it may be saved: look
      // Changed meanwhile: still say it was not sent.
      if (keyRef.current === asked && goneKind(e.message).length) {
        // Gone since the price was shown: get the plan again, with what is free now.
        retried.current = true
        await letGo(e.message)
        setAttempt((n) => n + 1)
      } else {
        failedSend.current = true
        setSendError(e.message)
      }
    } finally {
      setSending(false)
    }
  }

  const clinic = clinics?.find((c) => c.id === form.clinic_id)
  const city = plan?.clinic.city  // of the plan on screen
  const visits = plan ? plan.schedule.filter((row) => row.kind === 'visit') : []
  useEffect(() => {
    if (retried.current && plan && !loading && !planError) {
      retried.current = false
      daysRef.current?.focus()
    }
  }, [plan, loading, planError])

  // The send button was disabled while sending: put the keyboard back by the message.
  useEffect(() => {
    if (failedSend.current && !sending) {
      failedSend.current = false
      phoneRef.current?.focus()
    }
  }, [sending, sendError])

  const skipped = (part) => form[PICKS[part]] === 'none'
  // A plan for another trip: its choices do not belong to this one (a changed choice alone does not count).
  const otherTrip = Boolean(plan && planKey) && tripOf(JSON.parse(planKey)) !== tripOf(form)

  function choices(part, items) {
    if (part !== 'stay' && part !== 'shuttle' && !plan.airport) return null
    const pick = PICKS[part]
    const chosen = skipped(part) ? null : form[pick] || plan.selected[pick]  // at once, before the new price arrives
    const title = part === 'stay' ? m.stayPart
      : part === 'shuttle' ? fill(m.shuttlePart, { n: visits.length * 2 })
        : part === 'arrival' ? `${m.arrivalPart}: ${name(`airport_${plan.airport}`)} · ${name(city)}`
          : `${m.departurePart}: ${name(city)} · ${name(`airport_${plan.airport}`)}`
    const dates = { check_in: plan.start, check_out: plan.end, guests: plan.guests }
    const route = part === 'arrival' ? [plan.start, `airport_${plan.airport}`, city]
      : part === 'departure' ? [plan.end, city, `airport_${plan.airport}`] : [visits[0]?.date ?? plan.start, city, city]
    const query = part === 'stay' ? '' : `?${new URLSearchParams({ date: route[0], start: route[1], end: route[2], passengers: plan.guests, time: '12:00' })}`
    return (
      <section className="plan-part">
        <div className="between">
          <h2>{title}</h2>
          {/* One button that stays put while the plan reloads, so the keyboard does not lose its place. */}
          {(items.length > 0 || skipped(part)) && (
            <button type="button" className="link" aria-label={`${skipped(part) ? m.addBack : m.skip}: ${title}`}
              disabled={otherTrip} onClick={() => choose(pick, skipped(part) ? '' : 'none')}>
              {skipped(part) ? m.addBack : m.skip}
            </button>
          )}
        </div>
        {items.length === 0 && !skipped(part) && <p className="note">{m.noneFree[part]}</p>}
        <div className="grid plan-choices">
          {items.map((x) => (
            <div key={x.id} className={`plan-choice${chosen === x.id ? ' on' : ''}`}>
              {part === 'stay'
                ? meta && <PlaceCard place={x} meta={meta} dates={dates} onActive={() => {}} thumb />
                : <DriverCard driver={x} query={query} />}
              {part === 'stay' && x.distance_km != null && <span className="muted">{fill(m.distance, { n: x.distance_km })}</span>}
              {part === 'stay' && <HomeFit place={x} />}
              <button type="button" className={chosen === x.id ? 'button' : 'outline'} aria-pressed={chosen === x.id}
                aria-label={`${chosen === x.id ? m.chosen : m.choose}: ${tr(x.name ?? x.title)} (${title})`}
                disabled={otherTrip} onClick={() => choose(pick, x.id)}>
                {chosen === x.id ? <><span aria-hidden="true">✓</span>{m.chosen}</> : m.choose}
              </button>
            </div>
          ))}
        </div>
      </section>
    )
  }

  return (
    <Meta.Provider value={meta}>
    <section className="cars-page trip-planner medical-page">
      <BackLink />
      <h1>{m.title}</h1>
      <p className="muted">{m.intro}</p>
      <p className="note warn" role="note">{m.disclaimer}</p>
      <StepBar step={shownRequest ? 4 : plan ? 3 : form.procedure ? 2 : 1} total={4} labels={['treatment', 'clinic', 'parts', 'request'].map((k) => t.ms.steps[k])} />
      {user?.role === 'admin' && <p><a href="#/medical-admin">{m.adminLink}</a></p>}

      <fieldset className="med-procedures">
        <legend><h2>{m.pickProcedure}</h2></legend>
        {procedures === null && !error && <p>{t.loading}</p>}
        {procedures?.map((p) => (
          <button type="button" key={p.key} className="med-procedure" aria-pressed={form.procedure === p.key}
            onClick={() => form.procedure !== p.key && set({ procedure: p.key, clinic_id: '' })}>
            <strong>{tr(p.name)}</strong>
            <span className="muted">{fill(m.fromPrice, { price: money(p.from_price) })}<Approx amount={p.from_price} /></span>
            <span className="muted">{fill(m.nightsN, { n: p.nights })}</span>
          </button>
        ))}
      </fieldset>

      {form.procedure && (
        <form className="car-search plan-form" onSubmit={(e) => e.preventDefault()}>
          <label>{m.clinic}
            <select className="field" value={form.clinic_id} onChange={(e) => set({ clinic_id: e.target.value })}>
              {clinics === null && <option value={form.clinic_id}>…</option>}
              {clinics?.map((c) => <option key={c.id} value={c.id}>{tr(c.name)} · {name(c.city)}</option>)}
            </select>
          </label>
          <label>{m.arrive}
            <input className="field" type="date" min={today()} max={isoInDays(730 - (plan?.nights ?? procedures?.find((p) => p.key === form.procedure)?.nights ?? 30) - 2)} value={form.start} onChange={(e) => { typed.current = true; set({ start: e.target.value }) }} />
          </label>
          <label>{m.guests}
            <input className="field" type="text" inputMode="numeric" autoComplete="off" value={form.guests} onChange={(e) => { typed.current = true; set({ guests: onlyDigits(e.target.value).slice(0, 2) }) }} />
            <small className="muted">{m.onePatient}</small>
          </label>
          <label>{m.airport}
            <select className="field" value={form.airport} onChange={(e) => set({ airport: e.target.value })}>
              <option value="">{m.noAirport}</option>
              {Object.entries(t.more.airports).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        </form>
      )}
      {clinicError && (
        <div className="note error" role="alert">
          <p>{t.errors[clinicError] ?? t.errors.server}</p>
          <button type="button" className="outline" onClick={() => { retried.current = true; setClinicAttempt((n) => n + 1) }}>{m.retry}</button>
        </div>
      )}
      {clinics?.length === 0 && <p className="note">{m.noClinics}</p>}
      {clinic && (
        <p className="muted med-clinic"><bdi>{tr(clinic.name)}</bdi> · {tr(clinic.area)} · {tr(clinic.about)}</p>
      )}
      {!ready && <p className="muted">{m.hint}</p>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {pastDate && <p className="note error" role="alert">{t.errors.past_date}</p>}
      {dropped && <p className="note warn" role="alert">{t.errors[dropped] ?? t.errors.server}</p>}
      {loading && <p role="status">{t.loading}</p>}
      {plan && !shownRequest && (
        <button type="button" className="link med-jump" onClick={() => { phoneRef.current?.scrollIntoView({ block: 'center' }); phoneRef.current?.focus({ preventScroll: true }) }}>{m.goToRequest}</button>
      )}
      {planError && (
        <div className="note error" role="alert">
          <p>{planError === 'too_many_guests' ? m.maxGuests : t.errors[planError] ?? t.errors.server}{plan && ` ${m.outdated}`}</p>
          <button type="button" className="outline" onClick={() => { retried.current = true; setAttempt((n) => n + 1) }}>{m.retry}</button>
        </div>
      )}

      {plan && (
        <div className={`plan-body${outdated ? ' med-outdated' : ''}`} aria-busy={loading}>
          <div className="plan-parts">
            <section className="plan-part">
              <h2 ref={daysRef} tabIndex={-1}>{fill(m.days, { days: view.nights + 1, nights: view.nights })}</h2>
              {!shownRequest && plan.nights !== plan.procedure.nights && <p className="muted">{fill(m.fridayNote, { n: plan.procedure.nights })}</p>}
              {plan.airport && plan.airport !== city && (
                <p className="note warn">{fill(m.farAirport, { airport: name(`airport_${plan.airport}`), city: name(city) })}</p>
              )}
              <Schedule rows={view.schedule} />
            </section>
            {choices('stay', plan.stays)}
            {choices('arrival', plan.arrival_rides)}
            {visits.length > 0 && choices('shuttle', plan.shuttle_rides)}
            {choices('departure', plan.departure_rides)}
          </div>

          <aside className="summary-card plan-summary">
            <h2>{m.summary}</h2>
            <p className="muted">{name(city)} · {day(view.start)} – {day(view.end)} · {`${m.guests}: ${view.guests}`}</p>
            {plan.missing.length > 0 && <p className="note warn" role="alert">{m.incomplete} {plan.missing.map((part) => m.cost[part]).join(' · ')}</p>}
            <CostLines cost={shownRequest?.package?.cost ?? plan.cost} />
            {shownRequest ? (
              <>
                <p className="note" role="status" tabIndex={-1} ref={sent ? focusOnMount : undefined}>{sent ? m.sent : m.already} <bdi dir="ltr">{shownRequest.reference}</bdi></p>
                {shownRequest.end >= today() && (
                  <button type="button" className="button" onClick={() => goToReports(shownRequest.reference) || document.querySelector('.med-trips h2')?.focus()}>
                    {t.medFiles.addYours}
                  </button>
                )}
                <button type="button" className="link" onClick={() => document.querySelector('.med-trips h2')?.focus()}>{m.seeTrips}</button>
                <BookingLinks selected={shownRequest.package?.selected ?? plan.selected} start={view.start} end={view.end} guests={view.guests}
                  airport={view.airport} city={shownRequest.city ?? city} schedule={view.schedule} />
              </>
            ) : (
              <form className="stack" onSubmit={send}>
                <label>{m.phone}
                  <input ref={phoneRef} className="field" required type="tel" maxLength={32} dir="ltr" autoComplete="tel" placeholder="+963 9xx xxx xxx"
                    aria-invalid={sendError === 'bad_phone' || sendError === 'phone_country_needed' || undefined} aria-describedby={sendError ? 'med-send-error' : undefined}
                    value={phone} onChange={(e) => { setPhone(e.target.value); setSendError('') }} />
                </label>
                {sendError && (
                  <p id="med-send-error" ref={showOnMount} className="note error" role="alert">
                    {sendError === 'bad_phone' || sendError === 'phone_country_needed' ? m.phoneHint : sendError === 'lost_answer' ? m.lostAnswer : t.errors[sendError] ?? t.errors.server}
                  </p>
                )}
                <p className="muted">{m.phoneHint}</p>
                <p className="muted">{m.requestNote}</p>
                {user === null && <SignInToBook />}
                <button type="submit" className="button" disabled={!user || loading || outdated || sending}>{m.send}</button>
              </form>
            )}
          </aside>
        </div>
      )}

      {plan && !shownRequest && (
        <div className={`reserve-bar${outdated ? ' med-outdated' : ''}`}>
          <span>
            {m.total}: <Price amount={plan.cost.total} strong />
            {plan.missing.length > 0 && <small className="med-short">{m.incomplete} {plan.missing.map((part) => m.cost[part]).join(' · ')}</small>}
          </span>
          <button type="button" className="button" onClick={() => { phoneRef.current?.scrollIntoView({ block: 'center' }); phoneRef.current?.focus({ preventScroll: true }) }}>{m.toRequest}</button>
        </div>
      )}

      {user && <MyTrips version={version} onCancelled={(reference) => {
        if (sent?.reference === reference) setSent(null)
        setVersion((v) => v + 1)
      }} />}
    </section>
    </Meta.Provider>
  )
}
