import { useEffect, useState } from 'react'
import { signInHref } from '../signInLink.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { medicalApi } from '../medicalApi.js'
import { servicesApi } from '../servicesApi.js'
import { fill, talkApi } from '../talkApi.js'
import { syriaDateOf, syriaToday, isoInDays } from '../syriaDate.js'
import { dateText, timeText } from '../trustFormat.js'
import { FIND_ANOTHER, canMessage, cityNames, clearedMark, forgetPlan, loadBookings, loadPlan, savePlan, timeline } from '../tripDay.js'
import BackLink from '../components/BackLink.jsx'
import Button from '../components/Button.jsx'
import ContactHost from '../components/ContactHost.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { Chip } from './HostingHome.jsx'
import { statusChip } from './FamilyTrips.jsx'

// #/days: what happens each day, from the guest's upcoming bookings (src/tripDay.js). Without a connection the last
// loaded plan is shown, with the day it was saved.

const APIS = { api, servicesApi, medicalApi, talkApi }
const ICONS = { stay: 'home', car_rental: 'car', transport: 'transport', guides: 'guide', events: 'ticket', restaurants: 'plate', medical: 'medical' }

/** { view: 'loading' | 'signin' | 'plan', plan, live, busy, warn } */
function usePlan(meta) {
  const { user, setUser } = useUser()
  const [state, setState] = useState({ view: 'loading' })
  const [round, setRound] = useState(0)

  useEffect(() => {
    const again = () => setRound((n) => n + 1)
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [])

  useEffect(() => {
    let stale = false
    const show = (next) => { if (!stale) setState(next) }
    const saved = (plan) => ({ view: 'plan', plan, live: false })
    async function run() {
      if (user === undefined) {
        if (navigator.onLine === false) show(saved(loadPlan()))
        return
      }
      if (user === null) {
        // Signed out, or only unreachable? The app cannot tell, so ask: null is a real "not signed in".
        let me
        try {
          me = await api.me()
        } catch {
          return show(saved(loadPlan()))
        }
        if (stale) return
        if (me) return setUser(me)
        forgetPlan()
        return show({ view: 'signin' })
      }
      const before = loadPlan(user.id)
      if (before) show({ ...saved(before), busy: true })  // something to read while the line is slow
      const mark = clearedMark()
      const found = await loadBookings(APIS, { before: before?.bookings })
      if (stale) return
      if (found.signedOut) {
        forgetPlan()
        setUser(null)
        return
      }
      if (found.failed && before) return show({ ...saved(before), warn: 'offline' })
      // An incomplete list is shown, with a warning, but never kept as the plan.
      const keep = found.failed ? null : { user: user.id, mark }
      show({ view: 'plan', live: true, keep, warn: found.failed || found.medicalFailed ? 'partial' : null, plan: { bookings: found.bookings, cities: before?.cities ?? {} } })
    }
    run()
    return () => { stale = true }
  }, [user?.id, user === undefined, round])

  // Apart from loading: the app's city names can arrive after the bookings, and they are kept with the plan.
  useEffect(() => {
    if (!state.keep) return
    const { bookings, cities } = state.plan
    savePlan({ ...state.keep, bookings, cities: cityNames(bookings, meta, cities) })
  }, [state, meta])

  const remove = () => { forgetPlan(); setState({ view: 'plan', plan: null, live: false }) }
  return { ...state, retry: () => setRound((n) => n + 1), remove }
}

function Step({ step, plan, live }) {
  const { t, tr, lang, arrow } = useLang()
  const { r, type } = step
  const d = t.days
  const point = (key) => (!key ? '' : key.startsWith('airport_') ? t.more.airports[key.slice(8)] ?? key : plan.cities[key] ? tr(plan.cities[key]) : key)
  const name = tr(r.title ?? {})
  const labels = {
    checkIn: () => fill(t.gd.checkIn, { place: name }),
    checkOut: () => fill(t.gd.checkOut, { place: name }),
    dayVisit: () => `${t.cal.dayUse}: ${name}`,
    transport: () => fill(r.for_name ? t.gd.pickup : t.gd.pickupOwn, { from: point(r.details.start), to: point(r.details.end) }),
    car_rental: () => fill(t.gd.car, { name }),
    carReturn: () => fill(d.carReturn, { name }),
    guides: () => fill(t.gd.guide, { name }),
    events: () => fill(t.gd.event, { name }),
    restaurants: () => fill(d.table, { name }),
    ongoing: () => fill(d.ongoing, { name }),
    medical_arrive: () => fill(d.arrive, { name }),
    medical_visit: () => fill(d.visit, { name }),
    medical_depart: () => fill(d.depart, { name }),
    gone: () => (r.kind === 'transport' ? `${point(r.details.start)} ${arrow} ${point(r.details.end)}` : name),
  }
  const gone = type === 'gone'
  const at = [r.details?.meeting, r.area && tr(r.area), r.kind !== 'transport' && point(r.city)].filter(Boolean)
  const chip = gone
    ? <Chip tone="red">{r.status === 'cancelled' ? t.statusCancelled : t.statusNames[r.status]}</Chip>
    : r.kind === 'medical'
      ? <Chip tone={r.status === 'accepted' ? 'mint' : 'amber'}>{r.status === 'accepted' ? t.gd.chips.confirmed : d.waiting}</Chip>
      : statusChip(t, r)
  return (
    <li className={gone ? 'gone' : undefined}>
      <span className={`trip-dot ${gone ? 'grey' : r.status === 'accepted' ? 'green' : 'amber'}`} aria-hidden="true" />
      <div className="trip-step">
        <div>
          {step.time && <span className="trip-time">{timeText(step.time, lang)}</span>}
          <strong><ServiceIcon name={ICONS[r.kind] ?? 'home'} size={16} /> <bdi>{(labels[type] ?? labels.gone)()}</bdi></strong>
          {at.length > 0 && <span className="muted-line"><bdi>{at.join(' · ')}</bdi></span>}
          {r.details?.flight && <span className="muted-line">{d.flight}: <bdi dir="ltr">{r.details.flight}</bdi></span>}
          {r.for_name && <span className="muted-line">{t.cal.bookedFor}: <bdi>{r.for_name}</bdi></span>}
          <span className="muted-line">{d.reference}: <bdi dir="ltr">{r.reference}</bdi></span>
          {r.contact && !gone && (
            <span className="muted-line">
              {r.contact.name && <><bdi>{r.contact.name}</bdi>: </>}
              <a href={`tel:${r.contact.phone.replace(/[^\d+]/g, '')}`} dir="ltr">{r.contact.phone}</a>
              {r.contact.whatsapp && <> · <a href={`https://wa.me/${r.contact.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp</a></>}
            </span>
          )}
          {gone && <a className="ride-home" href={FIND_ANOTHER[r.kind] ?? '#/services'}>{d.findAnother} {arrow}</a>}
        </div>
        <div className="day-side">
          {chip}
          {live && type === 'checkIn' && canMessage(r) && <ContactHost placeId={r.listing} />}
        </div>
      </div>
    </li>
  )
}

export default function Days({ meta }) {
  const { t, lang } = useLang()
  const { view, plan, live, busy, warn, retry, remove } = usePlan(meta)
  const d = t.days
  if (view === 'loading') return <p>{t.loading}</p>
  if (view === 'signin') return <div className="dash narrow"><div className="dash-card dash-empty">{d.signIn} <a href={signInHref()}>{t.signIn}</a></div></div>

  const today = syriaToday()
  const tomorrow = isoInDays(1, today)
  const days = plan ? timeline(plan.bookings, today) : []
  const date = (iso) => dateText(iso, lang, { weekday: 'long', day: 'numeric', month: 'long' })
  const names = live && meta ? Object.fromEntries(Object.entries(meta.cities).map(([k, c]) => [k, c.name])) : {}
  const shown = plan && { ...plan, cities: { ...plan.cities, ...names } }
  return (
    <div className="dash narrow days">
      <BackLink />
      <h1 className="dash-hello">{d.title}</h1>
      <p className="dash-sub">{d.syriaTime}</p>
      {busy && <p role="status">{t.loading}</p>}
      {!live && !busy && (
        <div className="note days-saved" role="status">
          {plan ? (
            <>
              <strong>{fill(d.savedOn, { date: dateText(syriaDateOf(new Date(plan.savedAt)), lang, { day: 'numeric', month: 'long', year: 'numeric' }) })}</strong>
              <span>{d.savedNote}</span>
              <span>{d.medicalNotSaved}</span>
            </>
          ) : <span>{d.nothingSaved}</span>}
        </div>
      )}
      {!busy && (!live || warn) && (
        <div className="dash-actions">
          {warn === 'partial' && <p className="note error" role="alert">{t.gd.loadFailed}</p>}
          <Button kind="secondary" onClick={retry}>{t.gd.retry}</Button>
          {!live && plan && <Button kind="secondary" onClick={remove}>{d.remove}</Button>}
        </div>
      )}
      {plan && days.length === 0 && <div className="dash-card dash-empty">{d.empty} <a href="#/">{d.planTrip}</a></div>}
      {days.map((day) => (
        <section key={day.date} className="dash-card day">
          <h2>{day.date === today ? `${d.today} · ` : day.date === tomorrow ? `${d.tomorrow} · ` : ''}{date(day.date)}</h2>
          <ol className="trip-steps">
            {day.steps.map((step, i) => <Step key={`${step.r.reference}-${step.type}-${i}`} step={step} plan={shown} live={live} />)}
          </ol>
        </section>
      ))}
      {live && days.length > 0 && <p className="muted-line"><a href="#/bookings">{d.manage}</a></p>}
    </div>
  )
}
