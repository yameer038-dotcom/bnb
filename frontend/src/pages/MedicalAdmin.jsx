import { useEffect, useRef, useState } from 'react'
import { signInHref } from '../signInLink.js'
import { medicalApi } from '../medicalApi.js'
import { asciiDigits } from '../digits.js'
import { syriaToday } from '../syriaDate.js'
import { servicesApi } from '../servicesApi.js'
import { useUser } from '../auth.js'
import { ClinicFileAdmin } from '../components/ClinicFile.jsx'
import { Complaints } from '../components/MedicalCare.jsx'
import { WaitingAnswers } from '../components/Coordinator.jsx'
import Reminders from '../components/MedicalReminders.jsx'
import { money, useLang } from '../i18n/index.js'
import BackLink from '../components/BackLink.jsx'
import MedicalDoctors from '../components/MedicalDoctors.jsx'
import { usePointName } from '../components/ServiceParts.jsx'
import { useMeta } from '../components/ServiceRequest.jsx'

const LANGS = ['ar', 'en', 'fr', 'de']
const PROCEDURES = ['dental_exam', 'dental_implants', 'dental_veneers', 'teeth_whitening', 'lasik', 'hair_transplant', 'health_checkup']
const COSTS = ['treatment', 'stay', 'arrival', 'departure', 'shuttle']
const STATUS_CLASS = { requested: 'pending', confirmed: 'accepted', declined: 'declined', cancelled: 'cancelled' }

// As a ref: moves focus to the element when it appears, so it is not lost with the control that was there.
const focusOnMount = (el) => el?.focus()

function ErrorNote({ error }) {
  const { t } = useLang()
  return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : null
}

/** Loads a list once; returns [list, setList, error]. */
function useList(load) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let stale = false
    load().then((d) => !stale && setList(d)).catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [load])
  return [list, setList, error]
}

function Trip({ trip, drivers, onDecided }) {
  const { t, tr } = useLang()
  const m = t.medAdmin
  const point = usePointName(useMeta())
  const [asking, setAsking] = useState('')  // the decision waiting for "yes"
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cost = trip.package?.cost ?? {}
  const stay = trip.package?.stay_name
  const who = trip.guest_name || trip.guest_email || m.noName
  const airport = trip.package?.airport
  const visits = (trip.package?.schedule ?? []).filter((row) => row.kind === 'visit').map((row) => row.date)
  // The request keeps the driver's id; the name comes from the drivers' list (a driver gone since keeps the id).
  const driver = (part) => {
    const id = trip.package?.selected?.[`${part}_driver`]
    const found = drivers?.find((d) => d.id === id)
    return id && (found ? tr(found.title) : id)
  }
  const [returnTo, setReturnTo] = useState('')  // the button that opened the question takes focus back
  const article = useRef(null)
  const decided = useRef(false)

  // After a decision the buttons are gone and the card moves down the list: keep the keyboard on it.
  useEffect(() => {
    if (decided.current) article.current?.focus()
    decided.current = false
  }, [trip.status])

  const back = () => {
    setReturnTo(asking)
    setAsking('')
  }

  async function decide(status) {
    setBusy(true)
    setError('')
    try {
      const updated = await medicalApi.decide(trip.reference, status)
      decided.current = true
      onDecided(updated)
    } catch (e) {
      setError(e.message)
      setReturnTo(status)
      // Refused because the request changed meanwhile (the guest cancelled it): show what it is now.
      const fresh = (await medicalApi.adminTrips().catch(() => [])).find((x) => x.reference === trip.reference)
      if (fresh && fresh.status !== trip.status) {
        decided.current = true
        onDecided(fresh)
      }
    } finally {
      setBusy(false)
      setAsking('')
    }
  }

  return (
    <article className="listing" ref={article} tabIndex={-1}>
      <div className="between">
        <h2 className="med-name"><bdi>{who}</bdi></h2>
        <span className={`status ${STATUS_CLASS[trip.status] ?? ''}`}>{m.statuses[trip.status] ?? trip.status}</span>
      </div>
      <span>{m.phone}: <a href={`tel:${trip.phone}`}><bdi dir="ltr">{trip.phone}</bdi></a></span>
      {trip.guest_email && <span><bdi>{trip.guest_email}</bdi></span>}
      <span>{tr(trip.procedure_name ?? {}) || m.procedures[trip.procedure] || trip.procedure} · <bdi>{tr(trip.clinic_name ?? {})}</bdi>{trip.city && <> · {point(trip.city)}</>}</span>
      <span className="muted">
        <bdi>{trip.reference}</bdi> · <bdi>{trip.start}</bdi> – <bdi>{trip.end}</bdi> · {m.people}: {trip.guests}
      </span>
      {airport && <span>{m.airport}: {point(`airport_${airport}`)}</span>}
      {visits.length > 0 && <span>{m.visits}: {visits.map((date, i) => <span key={date}>{i > 0 && ', '}<bdi>{date}</bdi></span>)}</span>}
      <span>{m.stay}: {stay ? <bdi>{typeof stay === 'string' ? stay : tr(stay)}</bdi> : m.none}</span>
      <dl className="car-lines">
        {COSTS.filter((key) => cost[key] > 0).map((key) => (
          <div key={key} className="between"><dt>{m.costs[key]}{driver(key) && <> · <bdi>{driver(key)}</bdi></>}</dt><dd>{money(cost[key])}</dd></div>
        ))}
        <div className="between"><dt><strong>{m.total}</strong></dt><dd><strong>{money(trip.total)}</strong></dd></div>
      </dl>
      <ErrorNote error={error} />
      {trip.status === 'requested' && (asking ? (
        <div className="stack-tight cancel-ask" role="group" aria-label={asking === 'confirmed' ? m.confirm : m.decline} onKeyDown={(e) => e.key === 'Escape' && back()}>
          <p className="note" id={`what-${trip.reference}`}>{asking === 'confirmed' ? m.whatConfirm : m.whatDecline}</p>
          <div className="two">
            <button type="button" className="outline" autoFocus disabled={busy} onClick={back}>{t.adminBack}</button>
            <button type="button" className="button" disabled={busy} aria-describedby={`what-${trip.reference}`} onClick={() => decide(asking)}>{t.adminSure}: {asking === 'confirmed' ? m.confirm : m.decline}</button>
          </div>
        </div>
      ) : (
        <div className="two">
          <button type="button" className="outline" aria-label={`${m.decline}: ${who}`} autoFocus={returnTo === 'declined'} onClick={() => setAsking('declined')}>{m.decline}</button>
          {trip.start >= syriaToday() && <button type="button" className="button" aria-label={`${m.confirm}: ${who}`} autoFocus={returnTo === 'confirmed'} onClick={() => setAsking('confirmed')}>{m.confirm}</button>}
        </div>
      ))}
    </article>
  )
}

function Trips() {
  const { t } = useLang()
  const [trips, setTrips, error] = useList(medicalApi.adminTrips)
  const [drivers] = useList(servicesApi.drivers)  // for their names
  // The ones waiting for an answer first.
  const sorted = trips && [...trips].sort((a, b) => (a.status !== 'requested') - (b.status !== 'requested'))
  return (
    <div className="stack">
      <ErrorNote error={error} />
      {trips === null && !error && <p>{t.loading}</p>}
      {trips?.length === 0 && <p className="note">{t.medAdmin.noTrips}</p>}
      {sorted?.map((trip) => (
        <Trip key={trip.reference} trip={trip} drivers={drivers}
          onDecided={(updated) => setTrips((list) => list.map((x) => (x.reference === trip.reference ? { ...x, ...updated } : x)))} />
      ))}
    </div>
  )
}

const texts = (value) => Object.fromEntries(LANGS.map((code) => [code, value?.[code] ?? '']))
const filled = (value) => Object.fromEntries(Object.entries(value).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v))

function formOf(clinic, cities) {
  return {
    name: texts(clinic?.name), area: texts(clinic?.area), about: texts(clinic?.about),
    city: clinic?.city ?? cities[0] ?? '',
    status: clinic?.status ?? 'live',
    procedures: Object.fromEntries((clinic?.procedures ?? []).map((p) => [p.key, {
      price: String(p.price), nights: String(p.nights), visit_days: (p.visit_days ?? []).join(', '), second_visit_months: String(p.second_visit_months ?? ''),
    }])),
  }
}

/** The body to send, or the key of the message that says what is wrong. */
function bodyOf(form) {
  const name = filled(form.name)
  if (!Object.keys(name).length) return { problem: 'needName' }
  const procedures = []
  for (const key of PROCEDURES) {
    const row = form.procedures[key]
    if (!row) continue
    const price = Number(row.price), nights = Number(row.nights)
    // "1, 3, 5", with Latin or Arabic commas.
    const visit_days = asciiDigits(row.visit_days).split(/[\s,،]+/).filter(Boolean).map(Number)
    if (price > 100000) return { problem: 'highPrice' }
    if (!Number.isInteger(price) || price < 1 || !Number.isInteger(nights) || nights < 1 || nights > 60) return { problem: 'badNumbers' }
    if (visit_days.some((d) => !Number.isInteger(d) || d < 1 || d >= nights)) return { problem: 'badVisits' }
    const later = asciiDigits(row.second_visit_months ?? '').trim()
    if (later && !(Number.isInteger(Number(later)) && Number(later) >= 1 && Number(later) <= 24)) return { problem: 'badSecondVisit' }
    procedures.push({ key, price, nights, visit_days: [...new Set(visit_days)].sort((a, b) => a - b), second_visit_months: later ? Number(later) : null })
  }
  if (!procedures.length) return { problem: 'needProcedure' }
  return { body: { name, area: filled(form.area), about: filled(form.about), city: form.city, status: form.status, procedures } }
}

function ClinicForm({ clinic, onSaved, onClose }) {
  const { t, tr } = useLang()
  const m = t.medAdmin
  const meta = useMeta()
  const cities = Object.keys(meta?.cities ?? {})
  const [form, setForm] = useState(() => formOf(clinic, cities))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [error, setError] = useState('')
  const city = form.city || cities[0] || ''  // the cities may arrive after the form opened

  const setText = (field, code) => (e) => setForm((f) => ({ ...f, [field]: { ...f[field], [code]: e.target.value } }))
  const setRow = (key, changes) => setForm((f) => ({ ...f, procedures: { ...f.procedures, [key]: { ...f.procedures[key], ...changes } } }))
  const offer = (key, on) => setForm((f) => {
    const procedures = { ...f.procedures }
    if (on) procedures[key] = { price: '', nights: '3', visit_days: '1', second_visit_months: '' }
    else delete procedures[key]
    return { ...f, procedures }
  })

  async function save(e) {
    e.preventDefault()
    setError('')
    const { body, problem: wrong } = bodyOf({ ...form, city })
    setProblem(wrong ?? '')
    if (wrong) return
    setBusy(true)
    try {
      onSaved(await (clinic ? medicalApi.editClinic(clinic.id, body) : medicalApi.addClinic(body)))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="listing stack" onSubmit={save}>
      <h2 tabIndex={-1} ref={focusOnMount}>{clinic ? m.editClinic : m.addClinic}</h2>
      {['name', 'area', 'about'].map((field) => (
        <fieldset key={field} className="stack-tight">
          <legend>{m.fields[field]}</legend>
          {LANGS.map((code) => (
            <label key={code}>{m.langs[code]}
              {field === 'about'
                ? <textarea className="field" rows="3" maxLength={2000} lang={code} dir={code === 'ar' ? 'rtl' : 'ltr'} value={form[field][code]} onChange={setText(field, code)} />
                : <input className="field" maxLength={80} lang={code} dir={code === 'ar' ? 'rtl' : 'ltr'} value={form[field][code]} onChange={setText(field, code)} />}
            </label>
          ))}
        </fieldset>
      ))}
      <label>{m.city}
        <select className="field" value={city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}>
          {cities.map((key) => <option key={key} value={key}>{tr(meta.cities[key].name)}</option>)}
        </select>
      </label>
      <label>{m.visibility}
        <select className="field" value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
          <option value="live">{m.live}</option>
          <option value="hidden">{m.hidden}</option>
        </select>
      </label>
      <fieldset className="stack-tight">
        <legend>{m.offered}</legend>
        <p className="muted" id="med-visit-hint">{m.visitHint}</p>
        <p className="muted" id="med-travel-hint">{t.mg.travelHint}</p>
        {PROCEDURES.map((key) => {
          const row = form.procedures[key]
          return (
            <div key={key} className="stack-tight">
              <label className="check"><input type="checkbox" checked={Boolean(row)} onChange={(e) => offer(key, e.target.checked)} /> {m.procedures[key]}</label>
              {row && (
                <div className="admin-filters" role="group" aria-label={m.procedures[key]}>
                  <label>{m.price}
                    <input className="field" type="text" inputMode="numeric" dir="ltr" required value={row.price} onChange={(e) => setRow(key, { price: asciiDigits(e.target.value).trim() })} />
                  </label>
                  <label>{m.nights}
                    <input className="field" type="text" inputMode="numeric" dir="ltr" required value={row.nights} onChange={(e) => setRow(key, { nights: asciiDigits(e.target.value).trim() })} />
                  </label>
                  <label>{m.visitDays}
                    <input className="field" dir="ltr" aria-describedby="med-visit-hint" value={row.visit_days} onChange={(e) => setRow(key, { visit_days: e.target.value })} />
                  </label>
                  <label>{t.mg.secondVisitLabel}
                    <input className="field" type="text" inputMode="numeric" dir="ltr" aria-describedby="med-travel-hint" value={row.second_visit_months ?? ''} onChange={(e) => setRow(key, { second_visit_months: e.target.value })} />
                  </label>
                </div>
              )}
            </div>
          )
        })}
      </fieldset>
      {problem && <p className="note error" role="alert">{problem === 'badSecondVisit' ? t.mg.badSecondVisit : m.problems[problem]}</p>}
      {error && <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{t.errors[error] ?? t.errors.server}</p>}
      <div className="two">
        <button type="button" className="outline" onClick={onClose}>{m.close}</button>
        <button className="button" disabled={busy || !city}>{m.save}</button>
      </div>
    </form>
  )
}

function Clinics() {
  const { t, tr } = useLang()
  const m = t.medAdmin
  const point = usePointName(useMeta())
  const [clinics, setClinics, error] = useList(medicalApi.adminClinics)
  const [editing, setEditing] = useState(null)  // null: the list; 'new'; or the clinic's id
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState(null)  // { id, code }
  const [returnTo, setReturnTo] = useState('')  // 'new' (the Add button) or a clinic's id, once its form has closed

  function close() {
    setReturnTo(editing)
    setEditing(null)
  }

  const update = (clinic) => setClinics((list) => (list.some((c) => c.id === clinic.id) ? list.map((c) => (c.id === clinic.id ? clinic : c)) : [...list, clinic]))

  // The open form was saved. (Hide and Show only update their card: a form being typed stays open.)
  function saved(clinic) {
    update(clinic)
    setReturnTo(clinic.id)
    setEditing(null)
  }

  async function toggle(clinic) {
    setBusy(clinic.id)
    setFailed(null)
    try {
      // The clinic as it is now, so that another admin's edit since the list was loaded is not undone.
      const { id, name, area, about, city, procedures } = (await medicalApi.adminClinics()).find((c) => c.id === clinic.id) ?? clinic
      update(await medicalApi.editClinic(id, { name, area, about, city, procedures, status: clinic.status === 'hidden' ? 'live' : 'hidden' }))
      document.getElementById(`clinic-${id}`)?.focus()  // its button was disabled meanwhile
    } catch (e) {
      setFailed({ id: clinic.id, code: e.message })
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="stack">
      <ErrorNote error={error} />
      {clinics === null && !error && <p>{t.loading}</p>}
      {clinics && editing !== 'new' && <button type="button" className="button" ref={returnTo === 'new' ? focusOnMount : undefined} disabled={editing !== null} onClick={() => setEditing('new')}>{m.addClinic}</button>}
      {editing === 'new' && <ClinicForm onSaved={saved} onClose={close} />}
      {clinics?.length === 0 && <p className="note">{m.noClinics}</p>}
      {clinics?.map((c) => (editing === c.id ? <ClinicForm key={c.id} clinic={c} onSaved={saved} onClose={close} /> : (
        <article key={c.id} id={`clinic-${c.id}`} className="listing" tabIndex={-1} ref={returnTo === c.id ? focusOnMount : undefined}>
          <div className="between">
            <strong><bdi>{tr(c.name)}</bdi></strong>
            <span className={`status ${c.status === 'hidden' ? 'draft' : 'live'}`}>{c.status === 'hidden' ? m.hidden : m.live}</span>
          </div>
          <span className="muted">{point(c.city)}{tr(c.area ?? {}) && <> · <bdi>{tr(c.area)}</bdi></>}</span>
          {c.procedures.map((p) => (
            <span key={p.key}>{m.procedures[p.key] ?? p.key}: {money(p.price)} · {m.nights}: {p.nights} · {m.visitDays}: <bdi dir="ltr">{p.visit_days.join(', ')}</bdi>{p.second_visit_months && <> · {t.mg.secondVisitLabel}: {p.second_visit_months}</>}</span>
          ))}
          <details>
            <summary>{t.mc.title}</summary>
            <ClinicFileAdmin clinicId={c.id} />
          </details>
          {failed?.id === c.id && <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{t.errors[failed.code] ?? t.errors.server}</p>}
          <div className="two">
            <button type="button" className="outline" aria-label={`${c.status === 'hidden' ? m.show : m.hide}: ${tr(c.name)}`} disabled={busy === c.id} onClick={() => toggle(c)}>{c.status === 'hidden' ? m.show : m.hide}</button>
            <button type="button" className="outline" aria-label={`${m.edit}: ${tr(c.name)}`} disabled={editing !== null || busy === c.id} onClick={() => setEditing(c.id)}>{m.edit}</button>
          </div>
        </article>
      )))}
    </div>
  )
}

/** #/medical-admin: the medical trip coordinator's requests, clinics and doctors (docs/medical-trips.md). */
export default function MedicalAdmin() {
  const { t } = useLang()
  const { user } = useUser()
  const [tab, setTab] = useState('trips')

  if (!user) return <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  if (user.role !== 'admin') return <p className="narrow note error" role="alert">{t.errors.admins_only}</p>

  return (
    <section className="admin medical-admin stack">
      <BackLink />
      <h1>{t.medAdmin.title}</h1>
      <div className="admin-tabs" role="tablist">
        {['trips', 'clinics', 'doctors', 'complaints', 'links', 'reminders'].map((name) => (
          <button key={name} type="button" role="tab" className="tab" aria-selected={tab === name} onClick={() => setTab(name)}>{name === 'complaints' ? t.care.complaintsTab : name === 'links' ? t.co.linksTab : name === 'reminders' ? t.remind.tab : t.medAdmin.tabs[name]}</button>
        ))}
      </div>
      {tab === 'trips' && <Trips />}
      {tab === 'clinics' && <Clinics />}
      {tab === 'doctors' && <MedicalDoctors />}
      {tab === 'complaints' && <Complaints />}
      {tab === 'links' && <WaitingAnswers />}
      {tab === 'reminders' && <Reminders />}
    </section>
  )
}
