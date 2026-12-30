import { useEffect, useState } from 'react'
import { useUser } from '../auth.js'
import { DEMO } from '../demo.js'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { medicalApi } from '../medicalApi.js'
import { signInHref } from '../signInLink.js'
import { SPECIALTIES, specialtyOf } from '../specialties.js'
import { hashParams, today } from '../stayDates.js'
import { isoInDays } from '../syriaDate.js'
import { fill } from '../talkApi.js'
import { ClinicReviews } from '../components/MedicalCare.jsx'
import ClinicFile from '../components/ClinicFile.jsx'
import { HomeFit, ReturnNote } from '../components/TravelFit.jsx'
import BackLink from '../components/BackLink.jsx'
import Button from '../components/Button.jsx'
import { Card } from '../components/Card.jsx'
import PlaceCard from '../components/PlaceCard.jsx'
import { Approx } from '../components/Price.jsx'
import { SearchIcon } from '../components/Icons.jsx'
import { GuestStepper } from '../components/SearchBar.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { DriverCard, usePointName } from '../components/ServiceParts.jsx'
import { SideSwitch } from '../components/SideSwitch.jsx'
import { MedicalTrips } from './MedicalTrip.jsx'
import MedicalAgents from './MedicalAgents.jsx'
import MedicalReview from './MedicalReview.jsx'

// The medical side (docs/medical-trips.md): its home, a page per specialty and per clinic, and My trips. A clinic's page
// shows the usual stays near it and the usual drivers, for the dates of the treatment; the trip builder
// (#/medical/plan) puts them together with one total.

const AIRPORT_CITIES = ['damascus', 'aleppo', 'latakia']
const query = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null))

/** The treatments and the live clinics, loaded together. */
function useCatalogue() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let stale = false
    setError('')
    Promise.all([medicalApi.procedures(), medicalApi.clinics()])
      .then(([procedures, clinics]) => !stale && setData({ procedures, clinics }))
      .catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [attempt])
  return { data, error, retry: () => setAttempt((n) => n + 1) }
}

function Loading({ error, retry }) {
  const { t } = useLang()
  if (!error) return <p role="status">{t.loading}</p>
  return (
    <div className="note error" role="alert">
      <p>{t.errors[error] ?? t.errors.server}</p>
      <Button kind="secondary" onClick={retry}>{t.med.retry}</Button>
    </div>
  )
}

const MadeUp = () => <p className="note warn" role="note">{useLang().t.med.disclaimer}</p>

/** A clinic in a list: where it is, what it treats and the lowest price (of `only`, the treatments of one specialty). */
function ClinicCard({ clinic, procedures, meta, only }) {
  const { t, tr } = useLang()
  const name = usePointName(meta)
  const offers = clinic.procedures.filter((p) => !only || only.includes(p.key))
  const specialty = specialtyOf(offers[0]?.key)
  const names = offers.map((p) => tr(procedures.find((x) => x.key === p.key)?.name ?? {})).filter(Boolean)
  return (
    <li>
      <Card as="article" className="clinic-card">
        <span className="service-icon"><ServiceIcon name={specialty?.icon ?? 'medical'} size={22} /></span>
        <span className="stack-tight">
          <a className="clinic-name" href={`#/medical/clinic/${encodeURIComponent(clinic.id)}${only && offers[0] ? `?procedure=${offers[0].key}` : ''}`}><bdi>{tr(clinic.name)}</bdi></a>
          <span className="muted">{tr(clinic.area)} · {name(clinic.city)}</span>
          <span className="muted">{names.join(' · ')}</span>
          {offers.length > 0 && <strong>{fill(t.med.fromPrice, { price: money(Math.min(...offers.map((p) => p.price))) })}</strong>}
        </span>
        {specialty && <span className="clinic-tag">{t.ms.short[specialty.key]}</span>}
      </Card>
    </li>
  )
}

// "implants" finds "Dental implants", in any language of the listing; every word typed has to be there.
const plain = (text) => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
const everyWord = (text, typed) => plain(typed).split(/\s+/).every((word) => plain(text).includes(word))

function Home({ meta }) {
  const { t } = useLang()
  const { user } = useUser()
  const m = t.ms
  const { data, error, retry } = useCatalogue()
  const [typed, setTyped] = useState('')
  const live = (s) => data?.procedures.some((p) => s.procedures.includes(p.key))
  const wordsOf = (clinic) => [
    ...[clinic.name, clinic.area, meta?.cities?.[clinic.city]?.name, ...clinic.procedures.map((p) => data.procedures.find((x) => x.key === p.key)?.name)]
      .flatMap((texts) => Object.values(texts ?? {})),
    ...clinic.procedures.map((p) => m.names[specialtyOf(p.key)?.key]),
  ].filter(Boolean).join(' ')
  const clinics = data?.clinics.filter((c) => !typed.trim() || everyWord(wordsOf(c), typed.trim())) ?? []
  return (
    <section className="medical-side medical-home">
      <SideSwitch current="medical" />
      <h1>{t.hc.medTitle}</h1>
      <label className="home-search medical-search">
        <SearchIcon size={20} />
        <input type="search" value={typed} placeholder={t.hc.medSearch} aria-label={t.hc.medSearch} onChange={(e) => setTyped(e.target.value)} />
      </label>
      {!data ? <Loading error={error} retry={retry} /> : (
        <>
          <ul className="tiles specialties" aria-label={m.specialties}>
            {SPECIALTIES.map((s) => {
              const inside = <><span className="tile-icon"><ServiceIcon name={s.icon} size={22} /></span>{m.short[s.key]}</>
              return (
                <li key={s.key}>
                  {live(s)
                    ? <a className="tile specialty" href={`#/medical/specialty/${s.key}`}>{inside}</a>
                    : <div className="tile specialty soon">{inside}<small>{t.svc.soon}</small></div>}
                </li>
              )
            })}
          </ul>
          <h2>{m.clinics}</h2>
          <div role="status">{clinics.length === 0 && <p className="note">{data.clinics.length ? t.hc.medNone : t.med.noClinics}</p>}</div>
          <ul className="clinic-list">{clinics.map((c) => <ClinicCard key={c.id} clinic={c} procedures={data.procedures} meta={meta} />)}</ul>
          <MadeUp />
          <Card className="medical-steps">
            <h2>{m.howTitle}</h2>
            <ol>
              {t.hc.steps.map((step, i) => (
                <li key={step}><span className="step-icon"><ServiceIcon name={['medical', 'home', 'car', 'cash'][i]} size={20} /></span>{i + 1}. {step}</li>
              ))}
            </ol>
            <div className="offer-actions">
              <Button href="#/medical/plan">{m.planWhole}</Button>
              <Button kind="secondary" href="#/medical/agents"><ServiceIcon name="spark" size={18} />{t.hs.plan}</Button>
              {user && <Button kind="secondary" href="#/medical/trips">{t.med.myTrips}</Button>}
            </div>
          </Card>
        </>
      )}
      {user?.role === 'admin' && <p><a href="#/medical-admin">{t.med.adminLink}</a></p>}
    </section>
  )
}

function Specialty({ id, meta }) {
  const { t, tr } = useLang()
  const m = t.ms
  const { data, error, retry } = useCatalogue()
  const specialty = SPECIALTIES.find((s) => s.key === id)
  if (!specialty) return <NotFound text={t.pageNotFound} />
  const treatments = data?.procedures.filter((p) => specialty.procedures.includes(p.key)) ?? []
  const clinics = data?.clinics.filter((c) => c.procedures.some((p) => specialty.procedures.includes(p.key))) ?? []
  return (
    <section className="medical-side">
      <BackLink />
      <h1 className="with-icon"><ServiceIcon name={specialty.icon} size={30} /> {m.names[id]}</h1>
      <MadeUp />
      {!data ? <Loading error={error} retry={retry} /> : (
        <>
          <h2>{m.treatments}</h2>
          {treatments.length === 0 && <p className="note">{t.med.noClinics}</p>}
          <ul className="treatments box">
            {treatments.map((p) => (
              <li key={p.key}>
                <span className="stack-tight"><strong>{tr(p.name)}</strong><span className="muted">{fill(t.med.nightsN, { n: p.nights })}</span></span>
                <span>{fill(t.med.fromPrice, { price: money(p.from_price) })}<Approx amount={p.from_price} /></span>
              </li>
            ))}
          </ul>
          <h2>{m.clinics}</h2>
          <ul className="clinic-list">{clinics.map((c) => <ClinicCard key={c.id} clinic={c} procedures={data.procedures} meta={meta} only={specialty.procedures} />)}</ul>
        </>
      )}
    </section>
  )
}

function NotFound({ text }) {
  const { t } = useLang()
  return (
    <section className="narrow stack">
      <BackLink />
      <h1>{text}</h1>
      <Button href="#/medical">{t.ms.title}</Button>
    </section>
  )
}

function ClinicPage({ id, meta }) {
  const { t } = useLang()
  const { data, error, retry } = useCatalogue()
  if (!data) return <section className="medical-side"><BackLink /><Loading error={error} retry={retry} /></section>
  const clinic = data.clinics.find((c) => c.id === id)
  return clinic ? <Clinic clinic={clinic} procedures={data.procedures} meta={meta} /> : <NotFound text={t.errors.clinic_not_found} />
}

function Clinic({ clinic, procedures, meta }) {
  const { t, tr, lang } = useLang()
  const m = t.ms
  const name = usePointName(meta)
  const [form, setForm] = useState(() => {
    const p = hashParams()
    return {
      procedure: clinic.procedures.some((x) => x.key === p.procedure) ? p.procedure : clinic.procedures[0]?.key ?? '',
      start: p.start >= today() ? p.start : isoInDays(14),
      guests: Math.min(16, Math.max(1, Number(p.guests) || 2)),
      airport: AIRPORT_CITIES.includes(p.airport) ? p.airport : AIRPORT_CITIES.includes(clinic.city) ? clinic.city : 'damascus',
    }
  })
  const [plan, setPlan] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const set = (changes) => setForm((f) => ({ ...f, ...changes }))
  const key = JSON.stringify(form)
  const ready = Boolean(form.procedure) && form.start >= today()  // not while a year is still being typed
  useEffect(() => {
    // In the address, so that a look at a stay or a driver and back keeps the choices.
    window.history.replaceState(null, '', `#/medical/clinic/${encodeURIComponent(clinic.id)}?${query(form)}`)
    setPlan(null)
    setError('')
    if (!ready) return
    const abort = new AbortController()
    const timer = setTimeout(() => medicalApi.plan({ ...form, clinic_id: clinic.id }, abort.signal)
      .then((next) => !abort.signal.aborted && setPlan(next))
      .catch((e) => !abort.signal.aborted && setError(e.message)), 250)
    return () => { clearTimeout(timer); abort.abort() }
  }, [key, attempt])

  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
  const city = name(clinic.city)
  const point = `airport_${form.airport}`
  const visit = plan?.schedule.find((row) => row.kind === 'visit')?.date
  const ride = (date, start, end) => `?${query({ date, start, end, passengers: form.guests, time: '12:00' })}`
  const dates = plan ? { check_in: plan.start, check_out: plan.end, guests: form.guests } : {}
  return (
    <section className="medical-side">
      <BackLink />
      <h1><bdi>{tr(clinic.name)}</bdi></h1>
      <p className="muted">{tr(clinic.area)} · {city}</p>
      <p>{tr(clinic.about)}</p>
      <MadeUp />

      <h2>{m.treatments}</h2>
      <fieldset className="treatments box">
        <legend className="sr-only">{t.med.pickProcedure}</legend>
        {clinic.procedures.map((p) => (
          <label key={p.key}>
            <input type="radio" name="treatment" checked={form.procedure === p.key} onChange={() => set({ procedure: p.key })} />
            <span className="stack-tight">
              <strong>{tr(procedures.find((x) => x.key === p.key)?.name ?? {})}</strong>
              <span className="muted">{fill(t.med.nightsN, { n: p.nights })} · {fill(m.visitsN, { n: p.visit_days.length })}</span>
            </span>
            <span><strong>{money(p.price)}</strong><Approx amount={p.price} /></span>
          </label>
        ))}
      </fieldset>

      <h2>{m.when}</h2>
      <div className="car-search clinic-dates">
        <label>{t.med.arrive}
          <input className="field" type="date" min={today()} max={isoInDays(690)} value={form.start} onChange={(e) => set({ start: e.target.value })} />
        </label>
        <div className="clinic-guests"><span>{t.med.guests}</span><GuestStepper value={form.guests} onChange={(guests) => set({ guests })} /></div>
        <label>{t.med.airport}
          <select className="field" value={form.airport} onChange={(e) => set({ airport: e.target.value })}>
            {AIRPORT_CITIES.map((a) => <option key={a} value={a}>{t.more.airports[a]}</option>)}
          </select>
        </label>
      </div>
      {error && (
        <div className="note error" role="alert">
          <p>{t.errors[error] ?? t.errors.server}</p>
          <Button kind="secondary" onClick={() => setAttempt((n) => n + 1)}>{t.med.retry}</Button>
        </div>
      )}
      {!plan && !error && ready && <p role="status">{t.loading}</p>}

      {plan && (
        <>
          <Card className="clinic-total">
            <span className="stack-tight">
              <strong>{day(plan.start)} – {day(plan.end)} · {fill(t.med.nightsN, { n: plan.nights })}</strong>
              {plan.missing.length === 0
                ? <span className="muted">{m.totalNote}</span>
                : <span className="med-short">{t.med.incomplete} {plan.missing.map((part) => t.med.cost[part]).join(' · ')}</span>}
            </span>
            <span><strong className="big">{money(plan.cost.total)}</strong><Approx amount={plan.cost.total} /></span>
            <Button href={`#/medical/plan?${query({ ...form, clinic_id: clinic.id })}`}>{m.planWhole}</Button>
          </Card>

          <ReturnNote plan={plan} />

          <section id="stays">
            <div className="between"><h2>{m.staysNear}</h2><a href={`#/browse?${query({ city: clinic.city, ...dates })}`}>{fill(m.allStays, { city })}</a></div>
            {plan.stays.length === 0 && <p className="note">{t.med.noneFree.stay}</p>}
            <div className="grid medical-grid">
              {meta && plan.stays.map((p) => (
                <div key={p.id}>
                  <PlaceCard place={p} meta={meta} dates={dates} onActive={() => {}} thumb />
                  {p.distance_km != null && <span className="muted">{fill(t.med.distance, { n: p.distance_km })}</span>}
                  <HomeFit place={p} />
                </div>
              ))}
            </div>
          </section>

          {[['arrival', m.fromAirport, plan.arrival_rides, [plan.start, point, clinic.city]],
            ['shuttle', m.fromStay, plan.shuttle_rides, [visit ?? plan.start, clinic.city, clinic.city]]].map(([part, title, rides, route]) => (
            <section key={part} id={part}>
              <div className="between"><h2>{title}</h2><a href={`#/transport${ride(...route)}`}>{m.allDrivers}</a></div>
              {part === 'arrival' && form.airport !== clinic.city && (
                <p className="note warn">{fill(t.med.farAirport, { airport: name(point), city })}</p>
              )}
              {rides.length === 0 && <p className="note">{t.med.noneFree[part]}</p>}
              <div className="grid medical-grid">{rides.map((d) => <DriverCard key={d.id} driver={d} query={ride(...route)} />)}</div>
            </section>
          ))}
        </>
      )}
      <ClinicFile clinicId={clinic.id} />
      <ClinicReviews clinicId={clinic.id} />
    </section>
  )
}

// The view-only demo has no server to price a trip or list clinics.
function DemoNote() {
  const { t } = useLang()
  return (
    <section className="medical-side">
      <SideSwitch current="medical" />
      <h1>{t.ms.title}</h1>
      <p className="muted">{t.ms.intro}</p>
      <MadeUp />
      <p className="note">{t.errors.demo_only}</p>
    </section>
  )
}

/** `view` is the part of the address after #/medical/: none for the home, "specialty", "clinic", "agents", "trip" or "trips". */
export default function MedicalSide({ view, id, meta }) {
  const { t } = useLang()
  const { user } = useUser()
  if (DEMO) return <DemoNote />
  if (!view) return <Home meta={meta} />
  if (view === 'specialty' && id) return <Specialty id={id} meta={meta} />
  if (view === 'clinic' && id) return <ClinicPage id={decodeURIComponent(id)} meta={meta} />
  if (view === 'agents') return <MedicalAgents meta={meta} />
  if (view === 'trip') return <MedicalReview meta={meta} />
  if (view === 'trips') {
    if (user === undefined) return <p>{t.loading}</p>
    if (!user) return <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
    return <MedicalTrips meta={meta} />
  }
  return <NotFound text={t.pageNotFound} />
}
