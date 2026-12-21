import { useEffect, useState } from 'react'
import { intlLocale } from '../intlLocale.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, nextDay, stayQuery, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import PlaceCard from '../components/PlaceCard.jsx'
import CarCard from '../components/CarCard.jsx'
import { DRIVER_LANGUAGES, languageName, rentalQuery } from '../components/CarParts.jsx'
import { DriverCard, GuideCard, usePointName } from '../components/ServiceParts.jsx'
import BackLink from '../components/BackLink.jsx'

const KEYS = ['city', 'start', 'end', 'guests', 'car', 'airport', 'guide', 'language']
const PARTS = ['stay', 'car', 'arrive', 'depart', 'guide']

function readForm() {
  const p = hashParams()
  return { ...Object.fromEntries(KEYS.map((key) => [key, p[key] ?? ''])), guests: p.guests || '2', airport: p.airport ?? 'damascus', guide: p.guide ?? 'full' }
}

/** Each part of the plan: its choices, the price of one, and where to send its request. */
function partsOf(plan) {
  const ride = (start, end, date) => (d) =>
    `#/ride/${d.id}?${new URLSearchParams({ date, start, end, passengers: plan.guests, time: '12:00' })}`
  const airport = `airport_${plan.airport}`
  return {
    stay: { items: plan.stays, price: (p) => p.stay_total, href: (p) => `#/book/${p.id}${stayQuery({ check_in: plan.start, check_out: plan.end, guests: plan.guests })}` },
    car: { items: plan.cars, price: (c) => c.rental_total,
      href: (c) => `#/car/${c.id}/book${rentalQuery({ start: plan.start, end: plan.end, driver: plan.car === 'driver', delivery: plan.car_delivery })}` },
    arrive: { items: plan.arrival_rides, price: (d) => d.ride_price, href: ride(airport, plan.city, plan.start) },
    depart: { items: plan.departure_rides, price: (d) => d.ride_price, href: ride(plan.city, airport, plan.end) },
    guide: { items: plan.guides, price: (g) => g.tour_price,
      href: (g) => `#/guide/${g.id}?${new URLSearchParams({ date: plan.guide_day, length: plan.guide, people: plan.guests, city: plan.city })}` },
  }
}

/** #/plan: Book a trip. A stay, a car or rides, and a guide for one city and dates, with one total. */
export default function TripPlanner({ meta }) {
  const { t, tr, lang, arrow } = useLang()
  const m = t.more
  const name = usePointName(meta)
  const [form, setForm] = useState(readForm)
  const [plan, setPlan] = useState(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState({})
  const set = (changes) => setForm((f) => ({ ...f, ...changes }))
  const ready = form.city && form.start && form.end && form.end > form.start
  const key = JSON.stringify(form)

  useEffect(() => {
    // "No airport" and "No guide" are empty on purpose: keep them in the address, or a reload would bring the defaults back.
    const shown = Object.entries(form).filter(([k, v]) => v || k === 'airport' || k === 'guide')
    window.history.replaceState(null, '', `#/plan${shown.length ? `?${new URLSearchParams(shown)}` : ''}`)
    if (!ready) { setPlan(null); return }
    let stale = false
    setError('')
    setPlan('loading')
    servicesApi.plan(form)
      .then((next) => {
        if (stale) return
        setPlan(next)
        const parts = partsOf(next)
        setPicked(Object.fromEntries(PARTS.map((part) => [part, parts[part].items[0]?.id ?? null])))
      })
      .catch((e) => !stale && (setPlan(null), setError(e.message)))
    return () => { stale = true }
  }, [key])

  const loaded = plan && plan !== 'loading'
  const parts = loaded ? partsOf(plan) : {}
  const chosen = loaded ? PARTS.map((part) => [part, parts[part].items.find((x) => x.id === picked[part])]).filter(([, x]) => x) : []
  const total = chosen.reduce((sum, [part, x]) => sum + parts[part].price(x), 0)
  const payNow = chosen.reduce((sum, [part, x]) => sum + Math.round(parts[part].price(x) * 10) / 100, 0)
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))

  const titles = loaded ? {
    stay: m.stayPart, car: m.carPart,
    arrive: `${m.arrivalPart}: ${name(`airport_${plan.airport}`)} ${arrow} ${name(plan.city)}`,
    depart: `${m.departurePart}: ${name(plan.city)} ${arrow} ${name(`airport_${plan.airport}`)}`,
    guide: plan.guide_day ? fill(m.guidePart, { date: day(plan.guide_day) }) : '',
  } : {}
  const asked = loaded ? { stay: true, car: Boolean(plan.car), arrive: plan.airport && !plan.car, depart: plan.airport && !plan.car, guide: Boolean(plan.guide) } : {}

  function card(part, x) {
    const dates = { check_in: plan.start, check_out: plan.end, guests: plan.guests }
    if (part === 'stay') return <PlaceCard place={x} meta={meta} dates={dates} onActive={() => {}} />
    if (part === 'car') return <CarCard car={x} query={rentalQuery({ start: plan.start, end: plan.end, driver: plan.car === 'driver', delivery: plan.car_delivery })} />
    if (part === 'guide') return <GuideCard guide={x} />
    return <DriverCard driver={x} />
  }

  return (
    <section className="cars-page trip-planner">
      <BackLink />
      <h1>{m.planTitle}</h1>
      <p className="muted">{m.planIntro} <a href="#/journey">{t.jr.title} {arrow}</a></p>

      <form className="car-search plan-form" onSubmit={(e) => e.preventDefault()}>
        <label>{m.where}
          <select className="field" value={form.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">…</option>
            {Object.entries(meta?.cities ?? {}).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
          </select>
        </label>
        <label>{m.arrive}
          <input className="field" type="date" min={today()} value={form.start}
            onChange={(e) => set({ start: e.target.value, end: !e.target.value || form.end > e.target.value ? form.end : nextDay(nextDay(nextDay(e.target.value))) })} />
        </label>
        <label>{m.leave}
          <input className="field" type="date" min={form.start ? nextDay(form.start) : today()} value={form.end} onChange={(e) => set({ end: e.target.value })} />
        </label>
        <label>{m.guests}
          <input className="field" type="number" min="1" max="30" value={form.guests} onChange={(e) => set({ guests: e.target.value })} />
        </label>
        <label>{m.airport}
          <select className="field" value={form.airport} onChange={(e) => set({ airport: e.target.value })}>
            <option value="">{m.noAirport}</option>
            {Object.entries(m.airports).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label>{m.getAround}
          <select className="field" value={form.car} onChange={(e) => set({ car: e.target.value })}>
            {Object.entries(m.around).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label>{m.guide}
          <select className="field" value={form.guide} onChange={(e) => set({ guide: e.target.value })}>
            {Object.entries(m.guideOptions).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        {form.guide && (
          <label>{m.guideLanguage}
            <select className="field" value={form.language} onChange={(e) => set({ language: e.target.value })}>
              <option value="">{m.anyLanguage}</option>
              {DRIVER_LANGUAGES.map((code) => <option key={code} value={code}>{languageName(code)}</option>)}
            </select>
          </label>
        )}
      </form>

      {!ready && <p className="muted">{m.planHint}</p>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {plan === 'loading' && <p>{t.loading}</p>}

      {loaded && (
        <div className="plan-body">
          <div className="plan-parts">
            {PARTS.filter((part) => asked[part]).map((part) => (
              <section key={part} className="plan-part">
                <div className="between">
                  <h2>{titles[part]}</h2>
                  {picked[part] && <button type="button" className="link" onClick={() => setPicked((p) => ({ ...p, [part]: null }))}>{m.skip}</button>}
                </div>
                {parts[part].items.length === 0 && <p className="note">{m.noneFree}</p>}
                <div className="grid plan-choices">
                  {parts[part].items.map((x) => (
                    <div key={x.id} className={`plan-choice${picked[part] === x.id ? ' on' : ''}`}>
                      {card(part, x)}
                      <button type="button" className={picked[part] === x.id ? 'button' : 'outline'} aria-pressed={picked[part] === x.id}
                        onClick={() => setPicked((p) => ({ ...p, [part]: x.id }))}>
                        {picked[part] === x.id ? `✓ ${m.chosen}` : `${m.choose} · ${money(parts[part].price(x))}`}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>

          <aside className="summary-card plan-summary">
            <h2>{m.summary}</h2>
            <p className="muted">{name(plan.city)} · {day(plan.start)} – {day(plan.end)} · {t.assistant.guestsN.replace('{n}', plan.guests)}</p>
            <dl className="car-lines">
              {chosen.map(([part, x]) => (
                <div key={part} className="between"><dt>{part === 'stay' || part === 'car' ? titles[part] : titles[part].split(':')[0]}: <bdi>{tr(x.title ?? x.name)}</bdi></dt><dd>{money(parts[part].price(x))}</dd></div>
              ))}
              <div className="between total"><dt>{m.tripTotal}</dt><dd>{money(total)}</dd></div>
              <div className="between"><dt>{m.payNowAll}</dt><dd>{money(payNow)}</dd></div>
              <div className="between"><dt>{m.payLaterAll}</dt><dd>{money(Math.round((total - payNow) * 100) / 100)}</dd></div>
            </dl>
            {chosen.length > 0 && (
              <>
                <p className="muted">{m.sendEach}</p>
                <ol className="plan-links">
                  {chosen.map(([part, x]) => (
                    <li key={part}><a className="outline plan-link" href={parts[part].href(x)}><span>{m.review}</span> <bdi>{tr(x.title ?? x.name)}</bdi></a></li>
                  ))}
                </ol>
              </>
            )}
          </aside>
        </div>
      )}
    </section>
  )
}
