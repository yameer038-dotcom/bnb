// Around a treatment: the fixed quote, the take-home record, check-ins, complaints and the review. The patient sees it on
// the trip (<TripCare reference />), the doctor in the work list (<DoctorWork />), an admin the complaints.
import { useEffect, useState } from 'react'
import { send } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { today } from '../stayDates.js'
import { isoInDays } from '../syriaDate.js'
import { fill } from '../talkApi.js'

const id = encodeURIComponent
const at = (reference, tail) => `/medical/trips/${id(reference)}${tail}`

function useDay() {
  const { lang } = useLang()
  return (iso) => new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T00:00:00`))
}

/** Run a change, then load again; the server's short code on failure. */
function useAct(reload) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const act = async (run) => {
    setBusy(true)
    setError('')
    try {
      await run()
      reload()
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  return { error, busy, act }
}

const Problem = ({ code }) => {
  const { t } = useLang()
  return code ? <p className="note error" role="alert">{t.errors[code] ?? t.errors.server}</p> : null
}

/** A text area with its own send button; cleared once it is sent. */
function Write({ label, button, min = 3, max = 1500, busy, onSend }) {
  const [text, setText] = useState('')
  return (
    <form className="stack-tight" onSubmit={async (e) => { e.preventDefault(); if (await onSend(text.trim())) setText('') }}>
      <label>{label}<textarea className="field" rows={2} dir="auto" required minLength={min} maxLength={max} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button className="outline" disabled={busy || text.trim().length < min}>{button}</button>
    </form>
  )
}

function Quote({ quote }) {
  const { t } = useLang()
  const c = t.care
  const day = useDay()
  return (
    <>
      <ul className="care-lines">
        {quote.lines.map((l, i) => <li key={i} className="between"><span dir="auto">{l.label}</span><span>{money(l.amount)}</span></li>)}
        <li className="between"><strong>{c.total}</strong><strong>{money(quote.total)}</strong></li>
      </ul>
      {quote.included && <p dir="auto"><b>{c.included}:</b> {quote.included}</p>}
      {quote.excluded && <p dir="auto"><b>{c.excluded}:</b> {quote.excluded}</p>}
      <p dir="auto"><b>{c.complications}:</b> {quote.complications}</p>
      <p className="muted">{fill(c.validUntil, { date: day(quote.valid_until) })}</p>
    </>
  )
}

function Record({ record }) {
  const { t } = useLang()
  const c = t.care
  const day = useDay()
  return (
    <div className="care-record">
      <p><b>{c.performed}:</b> {day(record.performed_on)} · <b>{c.doctor}:</b> <bdi>{record.doctor_name}</bdi></p>
      <p dir="auto"><b>{c.done}:</b> {record.done}</p>
      {record.materials.length > 0 && (
        <ul>{record.materials.map((m, i) => <li key={i} dir="auto">{m.name}{m.maker && ` · ${c.maker}: ${m.maker}`}{m.lot && ` · ${c.lot}: ${m.lot}`}</li>)}</ul>
      )}
      {record.medicines && <p dir="auto"><b>{c.medicines}:</b> {record.medicines}</p>}
      {record.instructions && <p dir="auto"><b>{c.instructions}:</b> {record.instructions}</p>}
    </div>
  )
}

/** Print only the record: the rest of the page is hidden while it prints (styles.css). */
function printRecord(event) {
  const box = event.currentTarget.closest('.care-section')
  box.classList.add('printing')
  document.body.classList.add('print-record')
  window.addEventListener('afterprint', () => { box.classList.remove('printing'); document.body.classList.remove('print-record') }, { once: true })
  window.print()
}

export function TripCare({ reference }) {
  const { t } = useLang()
  const c = t.care
  const day = useDay()
  const [care, setCare] = useState(null)
  const [round, setRound] = useState(0)
  const [open, setOpen] = useState(false)
  const [stars, setStars] = useState(5)
  const { error, busy, act } = useAct(() => setRound((n) => n + 1))
  useEffect(() => {
    if (!open) return
    let stale = false
    send('GET', at(reference, '/care')).then((found) => !stale && setCare(found)).catch(() => {})
    return () => { stale = true }
  }, [reference, open, round])
  return (
    <details className="care" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{c.title}</summary>
      {care && (
        <div className="stack">
          {care.documents && care.role === 'patient' && <p className="note warn">{t.remind.documents[care.documents]}</p>}
          <section className="care-section">
            <h3>{c.quote}</h3>
            {care.quote ? <Quote quote={care.quote} /> : <p className="muted">{c.noQuote}</p>}
            {care.quote?.accepted && <p className="note">{c.accepted}</p>}
            {care.quote?.expired && <p className="note warn">{c.expired}</p>}
            {care.quote && !care.quote.accepted && !care.quote.expired && (
              <button type="button" className="button" disabled={busy} onClick={() => act(() => send('POST', at(reference, '/quotes/accept'), { version: care.quote.version }))}>{c.accept}</button>
            )}
          </section>
          {care.record && (
            <section className="care-section">
              <h3>{c.record}</h3>
              <p className="muted">{c.recordHint}</p>
              <Record record={care.record} />
              <button type="button" className="outline no-print" onClick={printRecord}>{c.print}</button>
            </section>
          )}
          {care.follow_ups.length > 0 && (
            <section className="care-section">
              <h3>{c.followUps}</h3>
              <p className="muted">{c.followIntro}</p>
              <ul className="care-steps">
                {care.follow_ups.map((f) => (
                  <li key={f.milestone}>
                    <b>{c.milestones[f.milestone]}</b>
                    {f.note ? (
                      <>
                        <p dir="auto">{f.note}</p>
                        <p className="muted" dir="auto">{f.reply ? `${c.reply}: ${f.reply}` : c.waiting}</p>
                      </>
                    ) : f.open ? <Write label={c.yourNote} button={c.send} busy={busy} onSend={(note) => act(() => send('POST', at(reference, `/follow-ups/${f.milestone}`), { note }))} />
                      : <span className="muted"> · {fill(c.opens, { date: day(f.due) })}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {care.may_review && (
            <section className="care-section">
              <h3>{c.review}</h3>
              <label>{c.stars}
                <select className="field" value={stars} onChange={(e) => setStars(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select>
              </label>
              <Write label={c.reviewText} button={c.send} min={0} max={1000} busy={busy} onSend={(text) => act(() => send('POST', at(reference, '/review'), { stars, text }))} />
            </section>
          )}
          {care.review && <p className="note">{c.thanks}</p>}
          <section className="care-section">
            <h3>{c.complaints}</h3>
            {care.complaints.map((x, i) => (
              <div key={i} className="stack-tight">
                <p dir="auto">{x.text}</p>
                <p className="muted" dir="auto">{x.reply ? `${c.reply}: ${x.reply}` : fill(c.answerBy, { date: day(x.due_on) })}</p>
              </div>
            ))}
            <p className="muted">{c.complainHint}</p>
            <Write label={c.yourComplaint} button={c.send} min={10} max={2000} busy={busy} onSend={(text) => act(() => send('POST', at(reference, '/complaints'), { text }))} />
          </section>
          <Problem code={error} />
        </div>
      )}
    </details>
  )
}

const rows = (list, set, i, key) => (e) => set(list.map((x, j) => (j === i ? { ...x, [key]: e.target.value } : x)))

function QuoteForm({ reference, onDone }) {
  const { t, tr } = useLang()
  const c = t.care
  const [drafted, setDrafted] = useState('')
  const [lines, setLines] = useState([{ label: '', amount: '' }])
  const [form, setForm] = useState(() => ({ included: '', excluded: '', complications: '', valid_until: isoInDays(14) }))
  const { error, busy, act } = useAct(onDone)
  const field = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const draft = () => send('GET', at(reference, '/quotes/draft')).then((found) => {
    if (found.lines.length) setLines(found.lines.map((l) => ({ label: typeof l.label === 'string' ? l.label : tr(l.label), amount: l.amount })))
    setForm((f) => ({ ...f, included: found.included, excluded: found.excluded, complications: found.complications }))
    setDrafted(found.source)
  }).catch(() => {})
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); act(() => send('POST', at(reference, '/quotes'), { ...form, lines: lines.map((l) => ({ label: l.label, amount: Number(l.amount) })) })) }}>
      <h3>{c.quoteTitle}</h3>
      <button type="button" className="chip" onClick={draft}>{t.remind.draft}</button>
      {drafted && <p className="note" role="status">{t.remind.from[drafted]}</p>}
      {lines.map((l, i) => (
        <div key={i} className="two">
          <label>{c.line}<input className="field" dir="auto" required maxLength={120} value={l.label} onChange={rows(lines, setLines, i, 'label')} /></label>
          <label>{c.amount}<input className="field" type="number" required min={0} max={100000} step={1} value={l.amount} onChange={rows(lines, setLines, i, 'amount')} /></label>
        </div>
      ))}
      <button type="button" className="chip" onClick={() => setLines((x) => [...x, { label: '', amount: '' }])}>+ {c.addLine}</button>
      <label>{c.included}<input className="field" dir="auto" maxLength={1000} value={form.included} onChange={field('included')} /></label>
      <label>{c.excluded}<input className="field" dir="auto" maxLength={1000} value={form.excluded} onChange={field('excluded')} /></label>
      <label>{c.complications}<textarea className="field" dir="auto" required minLength={10} maxLength={1500} value={form.complications} onChange={field('complications')} /></label>
      <label>{fill(c.validUntil, { date: '' })}<input className="field" type="date" required min={today()} max={isoInDays(360)} value={form.valid_until} onChange={field('valid_until')} /></label>
      <Problem code={error} />
      <button className="button" disabled={busy}>{c.saveQuote}</button>
    </form>
  )
}

function RecordForm({ reference, onDone }) {
  const { t } = useLang()
  const c = t.care
  const [form, setForm] = useState(() => ({ performed_on: today(), doctor_name: '', done: '', medicines: '', instructions: '' }))
  const [materials, setMaterials] = useState([])
  const { error, busy, act } = useAct(onDone)
  const field = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); act(() => send('POST', at(reference, '/record'), { ...form, materials })) }}>
      <h3>{c.record}</h3>
      <label>{c.performed}<input className="field" type="date" required max={today()} value={form.performed_on} onChange={field('performed_on')} /></label>
      <label>{c.doctor}<input className="field" dir="auto" required minLength={3} maxLength={80} value={form.doctor_name} onChange={field('doctor_name')} /></label>
      <label>{c.done}<textarea className="field" dir="auto" required minLength={10} maxLength={3000} value={form.done} onChange={field('done')} /></label>
      {materials.map((m, i) => (
        <div key={i} className="two">
          <label>{c.materialName}<input className="field" dir="auto" required maxLength={80} value={m.name} onChange={rows(materials, setMaterials, i, 'name')} /></label>
          <label>{c.maker}<input className="field" dir="auto" maxLength={80} value={m.maker} onChange={rows(materials, setMaterials, i, 'maker')} /></label>
          <label>{c.lot}<input className="field" dir="ltr" maxLength={60} value={m.lot} onChange={rows(materials, setMaterials, i, 'lot')} /></label>
        </div>
      ))}
      <button type="button" className="chip" onClick={() => setMaterials((x) => [...x, { name: '', maker: '', lot: '' }])}>+ {c.addMaterial}</button>
      <label>{c.medicines}<input className="field" dir="auto" maxLength={1000} value={form.medicines} onChange={field('medicines')} /></label>
      <label>{c.instructions}<textarea className="field" dir="auto" maxLength={2000} value={form.instructions} onChange={field('instructions')} /></label>
      <Problem code={error} />
      <button className="button" disabled={busy}>{c.saveRecord}</button>
    </form>
  )
}

function FollowUps({ reference, onDone }) {
  const { t } = useLang()
  const c = t.care
  const [care, setCare] = useState(null)
  const [round, setRound] = useState(0)
  const { error, busy, act } = useAct(() => { setRound((n) => n + 1); onDone() })
  useEffect(() => { send('GET', at(reference, '/care')).then(setCare).catch(() => {}) }, [reference, round])
  return (
    <div className="stack">
      {care?.follow_ups.filter((f) => f.note && !f.reply).map((f) => (
        <div key={f.milestone} className="stack-tight">
          <b>{c.milestones[f.milestone]}</b>
          <p dir="auto">{f.note}</p>
          <Write label={c.reply} button={c.send} busy={busy} onSend={(note) => act(() => send('POST', at(reference, `/follow-ups/${f.milestone}/reply`), { note }))} />
        </div>
      ))}
      <Problem code={error} />
    </div>
  )
}

const WORK = { needs_quote: QuoteForm, arriving: null, needs_record: RecordForm, follow_ups: FollowUps, needs_documents: null }

/** The clinic's tools: what waits for this doctor. */
export function DoctorWork() {
  const { t } = useLang()
  const c = t.care
  const day = useDay()
  const [work, setWork] = useState(null)
  const [round, setRound] = useState(0)
  const [open, setOpen] = useState('')
  const [done, setDone] = useState(false)
  useEffect(() => { send('GET', '/medical/doctor/worklist').then(setWork).catch(() => {}) }, [round])
  if (!work) return null
  const finished = () => { setDone(true); setOpen(''); setRound((n) => n + 1) }
  const parts = Object.keys(WORK).filter((key) => work[key].length > 0)
  return (
    <section className="stack">
      <h2>{c.worklist}</h2>
      {done && <p className="note" role="status">{c.sent}</p>}
      {parts.length === 0 && <p className="note">{c.nothing}</p>}
      {parts.map((key) => {
        const Form = WORK[key]
        return (
          <div key={key} className="stack-tight">
            <h3>{c[key]} ({work[key].length})</h3>
            {work[key].map((row) => (
              <div key={row.reference} className="listing">
                <span><bdi>{row.patient_name}</bdi> · {day(row.start)} – {day(row.end)} · <bdi dir="ltr">{row.reference}</bdi></span>
                {Form && <button type="button" className="outline" aria-expanded={open === key + row.reference} aria-label={`${c[key]}: ${row.patient_name} (${row.reference})`} onClick={() => { setDone(false); setOpen(open === key + row.reference ? '' : key + row.reference) }}>{c[key]}</button>}
                {Form && open === key + row.reference && <Form reference={row.reference} onDone={finished} />}
              </div>
            ))}
          </div>
        )
      })}
    </section>
  )
}

export function Complaints() {
  const { t } = useLang()
  const c = t.care
  const day = useDay()
  const [list, setList] = useState(null)
  const [round, setRound] = useState(0)
  const { error, busy, act } = useAct(() => setRound((n) => n + 1))
  useEffect(() => { send('GET', '/admin/medical/complaints').then(setList).catch(() => setList([])) }, [round])
  return (
    <div className="stack">
      {list?.length === 0 && <p className="note">{c.noComplaints}</p>}
      {list?.map((x) => (
        <article key={x.id} className="listing">
          <div className="between"><bdi dir="ltr">{x.reference}</bdi><span className={`status ${x.status === 'answered' ? 'accepted' : 'pending'}`}>{x.late ? c.late : fill(c.answerBy, { date: day(x.due_on) })}</span></div>
          <p dir="auto">{x.text}</p>
          {x.reply ? <p className="muted" dir="auto">{c.reply}: {x.reply}</p> : <Write label={c.reply} button={c.send} min={10} max={2000} busy={busy} onSend={(text) => act(() => send('POST', `/admin/medical/complaints/${x.id}`, { text }))} />}
        </article>
      ))}
      <Problem code={error} />
    </div>
  )
}

export function ClinicReviews({ clinicId }) {
  const { t } = useLang()
  const c = t.care
  const [found, setFound] = useState(null)
  useEffect(() => { send('GET', `/medical/clinics/${id(clinicId)}/reviews`).then(setFound).catch(() => {}) }, [clinicId])
  if (!found) return null
  return (
    <section className="clinic-file">
      <h2>{c.reviewsTitle}</h2>
      {found.count === 0 ? <p className="muted">{c.noReviews}</p> : <p><strong>{found.average != null ? fill(c.average, { average: found.average, n: found.count }) : fill(c.needed, { n: found.needed })}</strong></p>}
      {found.reviews.map((r, i) => <p key={i} dir="auto"><span aria-label={`${r.stars}/5`}>{'★'.repeat(r.stars)}</span> {r.text}</p>)}
    </section>
  )
}
