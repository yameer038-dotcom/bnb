import { useState } from 'react'
import BackLink from '../components/BackLink.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { DEMO } from '../demo.js'
import { useLang } from '../i18n/index.js'
import { KEY, emptyJourney } from '../journeyLink.js'
import { handOver } from '../medicalAsk.js'
import { saveSide } from '../platform.js'
import { AIRPORTS, SERVICES, detect, legsFrom } from '../planAnything.js'
import { today } from '../stayDates.js'
import { isoInDays } from '../syriaDate.js'

const ICONS = { stay: 'home', ride: 'transport', car: 'car', guide: 'guide', event: 'ticket', table: 'plate', medical: 'medical' }

/** #/start: "What do you need?". Words switch services on; the person has the last word with the switches. */
export default function PlanAnything({ meta }) {
  const { t, tr, arrow } = useLang()
  const a = t.any
  const [text, setText] = useState('')
  const [switched, setSwitched] = useState({})  // what the person switched by hand wins over the words
  const [typed, setTyped] = useState({})  // the same for the city, people and nights
  const [start, setStart] = useState(() => isoInDays(7))
  const found = detect(text, meta)
  const wanted = Object.fromEntries(SERVICES.map((k) => [k, switched[k] ?? found.wanted[k]]))
  const city = typed.city ?? (found.city || 'damascus')
  const nights = typed.nights ?? (found.nights || 2)
  const people = typed.people ?? (found.people || 2)
  const from = typed.from ?? (found.airport || 'damascus')
  const travel = SERVICES.filter((k) => k !== 'medical' && wanted[k])
  const any = travel.length > 0 || wanted.medical
  const set = (changes) => setTyped((x) => ({ ...x, ...changes }))
  const number = (value, max) => Math.min(max, Math.max(1, Number(value) || 1))

  function go(auto) {
    if (!travel.length) {  // only treatment: the medical agents take the words, which stay in memory
      handOver(text.slice(0, 500))
      saveSide('medical')
      window.location.hash = '#/medical/agents'
      return
    }
    const legs = legsFrom({ wanted, city, nights: number(nights, 30), airport: from })
    const journey = { ...emptyJourney(), legs, start, travellers: number(people, 30), text: wanted.medical ? '' : text.slice(0, 500), medical: wanted.medical, auto, step: auto ? 'plan' : 0 }
    try {
      localStorage.setItem(KEY, JSON.stringify(journey))
    } catch {
      // Not saved: the trip page starts empty.
    }
    saveSide('traverse')
    window.location.hash = '#/journey'
  }

  return (
    <section className="journey plan-anything">
      <BackLink />
      <h1>{a.title}</h1>
      <label>{a.label}
        <textarea className="field" rows={3} dir="auto" maxLength={500} placeholder={a.placeholder} value={text} onChange={(e) => { setText(e.target.value); setSwitched({}) }} />
      </label>
      <div className="chips wrap">
        {a.examples.map((x) => <button type="button" key={x} className="chip" onClick={() => { setText(x); setSwitched({}) }}>{x}</button>)}
      </div>

      <h2>{a.choose}</h2>
      <ul className="service-switches">
        {SERVICES.map((k) => (
          <li key={k}>
            <button type="button" className={`service-switch${wanted[k] ? ' on' : ''}`} aria-pressed={wanted[k]} onClick={() => setSwitched((x) => ({ ...x, [k]: !wanted[k] }))}>
              <ServiceIcon name={ICONS[k]} size={24} />
              <span className="stack-tight"><b>{a.names[k]}</b><span className="muted">{a.about[k]}</span></span>
              <span className="switch-mark" aria-hidden="true">{wanted[k] ? '✓' : '+'}</span>
            </button>
          </li>
        ))}
      </ul>

      {!any && <p className="note">{a.none}</p>}
      {travel.length > 0 && (
        <div className="two">
          <label>{a.city}
            <select className="field" value={city} onChange={(e) => set({ city: e.target.value })}>
              {Object.entries(meta?.cities ?? {}).map(([k, row]) => <option key={k} value={k}>{tr(row.name)}</option>)}
            </select>
          </label>
          <label>{a.date}<input className="field" type="date" min={today()} value={start} onChange={(e) => e.target.value >= today() && setStart(e.target.value)} /></label>
          <label>{a.nights}<input className="field" type="number" min={1} max={30} value={nights} onChange={(e) => set({ nights: e.target.value })} /></label>
          <label>{a.people}<input className="field" type="number" min={1} max={30} value={people} onChange={(e) => set({ people: e.target.value })} /></label>
          {wanted.ride && (
            <label>{a.from}
              <select className="field" value={from} onChange={(e) => set({ from: e.target.value })}>
                {AIRPORTS.map((x) => <option key={x} value={x}>{t.more.airports[x]}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {wanted.medical && travel.length > 0 && <p className="note">{a.medicalAfter}</p>}
      {DEMO && <p className="note">{t.errors.demo_only}</p>}
      <div className="step-nav">
        {travel.length > 0 && <button type="button" className="outline" onClick={() => go(false)}>{a.myself}</button>}
        <button type="button" className="button" disabled={!any || DEMO} onClick={() => go(true)}>{a.agents} {arrow}</button>
      </div>
    </section>
  )
}
