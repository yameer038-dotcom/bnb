import { useEffect, useRef, useState } from 'react'
import { DEMO } from '../demo.js'
import { readEvents } from '../agentRun.js'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { handOver, handedOver } from '../medicalAsk.js'
import { medicalApi } from '../medicalApi.js'
import { specialtyOf } from '../specialties.js'
import { hashParams, today } from '../stayDates.js'
import { isoInDays } from '../syriaDate.js'
import { fill } from '../talkApi.js'
import BackLink from '../components/BackLink.jsx'
import Button from '../components/Button.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { usePointName } from '../components/ServiceParts.jsx'

// #/medical/agents: the person writes what they want, and the agents put the trip together, each saying why (the design's screen 18,
// backend/app/features/medical_agents.py). They find and compare; which treatment is for the person and the clinic to say.
// The words themselves never go in the address (it stays in the browser's history): only what was read from them does.

const ORDER = ['planner', 'clinic', 'stay', 'rides', 'budget']
const FIELDS = ['procedure', 'clinic_id', 'city', 'start', 'guests', 'budget', 'airport']
export const tripQuery = (trip) => new URLSearchParams(Object.entries(trip).filter(([k, v]) => v || (k === 'airport' && v != null)))

export default function MedicalAgents({ meta }) {
  const { t, tr, lang } = useLang()
  const a = t.ma
  const name = usePointName(meta)
  const [asked, setAsked] = useState(() => {
    const p = hashParams()
    // airport= (empty) is a choice too: no airport rides
    const message = handedOver() || (p.q ?? '')  // q: an old link
    return message || p.procedure ? { message, ...Object.fromEntries(FIELDS.filter((k) => p[k] || (k === 'airport' && p[k] != null)).map((k) => [k, p[k]])) } : null
  })
  const [words, setWords] = useState(asked?.message ?? '')
  const [extra, setExtra] = useState({ start: asked?.start ?? '', budget: asked?.budget ?? '' })
  const [run, setRun] = useState({ steps: {}, error: '', trip: null, seen: null })
  const [procedures, setProcedures] = useState([])
  const top = useRef(null)

  useEffect(() => handOver(''), [])
  useEffect(() => { if (!DEMO) medicalApi.procedures().then(setProcedures).catch(() => {}) }, [])
  useEffect(() => {
    if (!asked || DEMO) return
    const { message, ...fields } = asked
    const show = (known) => window.history.replaceState(null, '', `#/medical/agents?${tripQuery(known)}`)
    show(fields)
    const stop = new AbortController()
    setRun({ steps: {}, error: '', trip: null, seen: null })
    const body = { message, lang, ...fields, ...(fields.guests && { guests: Number(fields.guests) }), ...(fields.budget && { budget: Number(fields.budget) }) }
    readEvents('/api/medical/agents/plan', body, (e) => {
      // What was read, so that a reload or Back plans the same trip again.
      if (e.type === 'planner' && e.status === 'done') show({ ...fields, ...Object.fromEntries(FIELDS.filter((k) => e[k] && !e.assumed.includes(k)).map((k) => [k, e[k]])) })
      setRun((r) => {
        if (e.type === 'done') return { ...r, trip: e.trip }
        if (e.type === 'error') return { ...r, error: e.code, seen: e.asked ?? r.seen }
        return { ...r, steps: { ...r.steps, [e.type]: e } }
      })
    }, stop.signal).catch((e) => !stop.signal.aborted && setRun((r) => ({ ...r, error: e.message })))
    return () => stop.abort()
  }, [asked])

  // The same words with another date or budget: what was picked for them (the treatment, the clinic) stays. Other words start again.
  const same = Boolean(asked) && words.trim() === asked.message
  const canAsk = words.trim().length >= 2 || (same && Boolean(asked.procedure))
  const submit = (event) => {
    event.preventDefault()
    if (!canAsk) return
    top.current?.focus()
    const { start, budget: before, message, ...picked } = asked ?? {}  // eslint-disable-line no-unused-vars
    if (run.error === 'clinic_gone') delete picked.clinic_id  // the others are compared instead
    setAsked({ message: words.trim(), ...(same ? picked : {}), ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) })
  }
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T00:00:00`))
  const procedureName = (key) => tr(procedures.find((p) => p.key === key)?.name ?? {})
  const { planner, clinic, stay, rides, budget } = run.steps
  const plan = planner?.status === 'done' ? planner : null
  const people = (n) => (n === 1 ? a.personOne : fill(a.peopleN, { n }))
  const finished = ORDER.filter((k) => ['done', 'nothing'].includes(run.steps[k]?.status)).length

  // What each agent says once it has finished: [text, why].
  const said = {
    planner: () => [fill(a.readAs, { what: [procedureName(plan.procedure), plan.city && name(plan.city), people(plan.guests), plan.budget && money(plan.budget)].filter(Boolean).join(', ') }),
      plan.assumed.length > 0 && fill(a.assumed, { what: plan.assumed.map((k) => (k === 'start' ? day(plan.start) : people(plan.guests))).join(', ') })],
    clinic: () => [`${tr(clinic.clinic.name)}, ${tr(clinic.clinic.area)} · ${name(clinic.clinic.city)}. ${money(clinic.offer.price)}, ${fill(a.visitDays, { days: clinic.visits.join(', ') })}`,
      fill(a.why.clinic[clinic.why], { city: plan?.city ? name(plan.city) : '', n: clinic.compared })],
    stay: () => [`${tr(stay.stay.name)}, ${fill(t.med.nightsN, { n: stay.nights })} · ${money(stay.stay.stay_total)} · ${fill(t.med.distance, { n: stay.stay.distance_km })}`, a.why.stay],
    rides: () => [[rides.airport_price > 0 && `${a.airportRides}: ${money(rides.airport_price)}`, rides.clinic_price > 0 && `${fill(a.clinicRidesN, { n: rides.clinic_rides })}: ${money(rides.clinic_price)}`].filter(Boolean).join(' · '), a.why.rides],
    budget: () => [`${t.med.total}: ${money(budget.total)}${budget.budget ? ` · ${budget.over ? fill(a.over, { amount: money(budget.over) }) : fill(a.under, { amount: money(budget.left) })}` : ''}`,
      [budget.swap && fill(a.swapped, { name: tr(budget.swap.stay.name), saved: money(budget.swap.saved) }), budget.missing.length > 0 && `${t.med.incomplete} ${budget.missing.map((k) => t.med.cost[k]).join(', ')}`, !budget.budget && a.noBudget].filter(Boolean).join(' ')],
  }
  const icon = { planner: 'list', clinic: specialtyOf(plan?.procedure)?.icon ?? 'medical', stay: 'bed', rides: 'car', budget: 'wallet' }

  return (
    <section className="medical-side medical-agents">
      <BackLink />
      <h1 ref={top} tabIndex={-1}>{a.title}</h1>
      <p className="muted">{a.intro}</p>
      {DEMO ? <p className="note">{t.errors.demo_only}</p> : (
        <form className="agents-ask box" onSubmit={submit}>
          <label className="agents-words"><ServiceIcon name="spark" size={20} />
            <textarea rows={2} maxLength={500} dir="auto" value={words} placeholder={a.placeholder} aria-label={a.label} onChange={(e) => setWords(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e) }} />
          </label>
          {plan && (
            <p className="agents-chips">
              {[fill(a.starts, { date: day(plan.start) }), people(plan.guests), plan.budget && fill(a.budgetChip, { amount: money(plan.budget) }), run.trip?.airport && fill(a.flyInto, { city: name(run.trip.airport) })]
                .filter(Boolean).map((x) => <span key={x}>{x}</span>)}
            </p>
          )}
          <div className="agents-more">
            <label>{t.med.arrive}<input className="field" type="date" min={today()} max={isoInDays(690)} value={extra.start} onChange={(e) => setExtra({ ...extra, start: e.target.value })} /></label>
            <label>{t.jr.agents.budget}<input className="field" type="number" min={1} max={1000000} inputMode="numeric" value={extra.budget} onChange={(e) => setExtra({ ...extra, budget: e.target.value })} /></label>
            <Button type="submit" disabled={!canAsk}>{asked ? a.again : a.go}</Button>
          </div>
        </form>
      )}

      {run.error === 'treatment_needed' && (
        <div className="note" role="alert">
          <p><strong>{a.needTitle}</strong></p>
          <p>{a.needText}</p>
          <div className="chips wrap">
            {procedures.map((p) => (
              <button key={p.key} type="button" className="chip" onClick={() => setAsked({
                message: asked.message, ...Object.fromEntries(Object.entries(run.seen ?? {}).filter(([, v]) => v)), ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)), procedure: p.key,
              })}>{tr(p.name)}</button>
            ))}
          </div>
        </div>
      )}
      {run.error && run.error !== 'treatment_needed' && <p className="note error" role="alert">{a.problems[run.error] ?? t.errors[run.error] ?? t.errors.server}</p>}

      {asked && !DEMO && !['treatment_needed', 'date_needed', 'dollars_needed'].includes(run.error) && (
        <>
          <div className="agents-progress">
            <h2>{run.trip ? a.ready : a.planning}</h2>
            <progress max={ORDER.length} value={finished} aria-label={a.planning} />
            <span className="muted">{fill(a.ofN, { n: finished, total: ORDER.length })}</span>
          </div>
          {plan?.exam && (
            <div className="note" role="status">
              <p><strong>{a.examText}</strong></p>
              {plan.mentioned.length > 0 && <p>{fill(a.mentioned, { what: plan.mentioned.map((k) => a.said[k]).join(' · ') })}</p>}
              {plan.child && <p>{a.child}</p>}
              {plan.urgent && <p><strong>{a.urgent}</strong></p>}
            </div>
          )}
          <ol className="agent-list" aria-live="polite">
            {ORDER.map((key) => {
              const state = run.steps[key]?.status ?? 'next'
              const [text, why] = state === 'done' ? said[key]() : [state === 'nothing' ? (key === 'stay' ? t.med.noneFree.stay : key === 'clinic' ? t.med.noClinics : t.med.noneFree.arrival) : a.doing[key], '']
              return (
                <li key={key} className={`agent ${state}`}>
                  <span className="tile-icon"><ServiceIcon name={icon[key]} size={20} /></span>
                  <span className="stack-tight">
                    <strong>{a.names[key]}</strong>
                    <span dir="auto">{text}</span>
                    {why && <span className="agent-why"><b>{key === 'planner' || key === 'budget' ? a.note : a.whyLabel}</b> {why}</span>}
                  </span>
                  <span className="agent-mark" aria-hidden="true">{state === 'done' ? '✓' : state === 'nothing' ? '—' : state === 'working' ? '…' : ''}</span>
                </li>
              )
            })}
          </ol>
          {run.trip && <Button className="agents-see" href={`#/medical/trip?${tripQuery(run.trip)}`}>{a.see}</Button>}
        </>
      )}
      <p className="agents-promise"><ServiceIcon name="shield" size={20} /><span>{a.promise}</span></p>
      <p className="note warn" role="note">{t.med.disclaimer}</p>
    </section>
  )
}
