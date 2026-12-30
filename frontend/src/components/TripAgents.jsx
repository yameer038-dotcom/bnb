// "Let the agents plan it": the planner reads the trip, a specialist picks each step, the checker keeps it in budget.
// The server sends one event after another (backend/app/features/trip_agents.py); this shows each agent as it works.
import { useEffect, useRef, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { applyEvent, emptyRun, readEvents } from '../agentRun.js'
import { ServiceIcon } from './ServiceIcons.jsx'
import { usePointName } from './ServiceParts.jsx'

const ICONS = { stay: 'home', ride: 'transport', car: 'car', guide: 'guide', event: 'ticket', table: 'plate' }

export default function TripAgents({ meta, request, onDone, onClose, onMedical, onHealth }) {
  const { t, tr, lang, arrow } = useLang()
  const a = t.jr.agents
  const name = usePointName(meta)
  const [run, setRun] = useState(emptyRun)
  const top = useRef(null)

  useEffect(() => {
    const stop = new AbortController()
    setRun(emptyRun())
    top.current?.focus()
    readEvents('/api/trip-agents/plan', { ...request, lang }, (event) => setRun((r) => applyEvent(r, event)), stop.signal)
      .catch((e) => !stop.signal.aborted && setRun((r) => ({ ...r, error: e.message })))
    return () => stop.abort()
  }, [request]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (run.route === 'medical') onHealth?.() }, [run.route]) // eslint-disable-line react-hooks/exhaustive-deps
  const where = (leg) => (leg.kind === 'ride' ? `${name(leg.from_place)} ${arrow} ${name(leg.to_place)}` : name(leg.city))
  const row = (key, icon, title, state, text, extra) => (
    <li key={key} className={`agent ${state}`}>
      <span className="timeline-icon"><ServiceIcon name={icon} size={18} /></span>
      <span className="stack-tight">
        <strong>{title}</strong>
        <span className={state === 'nothing' ? 'note' : 'muted'}>{text}</span>
        {extra}
      </span>
      <span className="agent-mark" aria-hidden="true">{state === 'done' ? '✓' : state === 'nothing' ? '—' : '…'}</span>
    </li>
  )

  if (run.route === 'medical') return <MedicalHandover onGo={onMedical} onBack={onClose} />

  return (
    <section className="journey agents">
      <h1 ref={top} tabIndex={-1}>{a.title}</h1>
      <p className="muted">{a.intro}</p>
      <ol className="agent-list" aria-live="polite">
        {row('planner', 'trip', a.planner, run.legs ? 'done' : 'working',
          run.legs ? fill(a.plannerDone, { n: run.legs.length }) : a.plannerWorking,
          run.suggested && <span className="agent-why">{a.suggested}</span>)}
        {run.legs?.map((leg, i) => {
          const step = run.steps[i]
          const skipped = step?.status === 'skipped'
          const state = step?.status === 'done' ? 'done' : step?.status === 'nothing' || skipped ? 'nothing' : 'working'
          const pick = step?.pick
          return row(i, ICONS[leg.kind], `${a.specialists[leg.kind]} · ${where(leg)}`, state,
            state === 'done' ? <><bdi>{tr(pick.item.title ?? pick.item.name)}</bdi> · {leg.kind === 'table' ? a.free : money(pick.price)}</> : skipped ? t.jr.skipped : state === 'nothing' ? (step.reason === 'too_many' ? a.tooMany : a.nothing) : fill(a.searching, { where: where(leg) }),
            state === 'done' && <span className="agent-why" dir="auto">{pick.reason || (step.by === 'rules' ? a.byRules : '')}</span>)
        })}
        {run.legs && row('checker', 'cash', a.checker, run.check ? 'done' : 'working',
          run.check ? <>{t.jr.tripTotal}: <strong>{money(run.check.total)}</strong></> : a.checking,
          run.check && (
            <>
              {run.check.swaps.length > 0 && <span className="agent-why">{fill(a.swapped, { n: run.check.swaps.length })}</span>}
              {run.check.no_cheaper && <span className="note">{a.noCheaper}</span>}
              {run.check.over > 0 && <span className="note">{fill(a.over, { amount: money(run.check.over) })}</span>}
              {run.check.budget && run.check.over === 0 && run.check.missing.length === 0 && <span className="agent-why">{a.within}</span>}
              {run.check.missing.length > 0 && <span className="note">{fill(a.missing, { n: run.check.missing.length })}</span>}
            </>
          ))}
      </ol>
      {run.error && <p className="note error" role="alert">{t.errors[run.error] ?? t.errors.server}</p>}
      <div className="step-nav">
        <button type="button" className="outline" onClick={onClose}>{t.jr.back}</button>
        {run.finished && <button type="button" className="button" onClick={() => onDone(run)}>{a.see} {arrow}</button>}
      </div>
    </section>
  )
}

/** The words are about health: the medical agents take over, and no AI has seen them. */
export function MedicalHandover({ onGo, onBack }) {
  const { t, arrow } = useLang()
  const a = t.jr.agents
  const button = useRef(null)
  useEffect(() => { button.current?.focus() }, [])
  return (
    <section className="journey agents">
      <h1>{a.medicalTitle}</h1>
      <p className="note" role="status">{a.medicalText}</p>
      <div className="step-nav">
        <button type="button" className="outline" onClick={onBack}>{t.jr.back}</button>
        <button type="button" className="button" ref={button} onClick={onGo}>{a.medicalGo} {arrow}</button>
      </div>
    </section>
  )
}
