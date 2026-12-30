// <TripCoordinator reference />: one confirmation requests the stay and every ride of a medical trip, and offers the next
// free one after a "no". <Respond />: #/respond?token=…, a host or driver answers without signing in.
// <WaitingAnswers />: the admin's list of links to pass on.
import { useEffect, useState } from 'react'
import { send } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { hashParams } from '../stayDates.js'
import { fill } from '../talkApi.js'

const at = (reference) => `/medical/trips/${encodeURIComponent(reference)}/bookings`
const DONE = ['pending', 'accepted']

function useDay() {
  const { lang } = useLang()
  return (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
}

const nameOfPart = (c, part) => c.parts[part.startsWith('shuttle:') ? part.split(':')[2] : part]

export function TripCoordinator({ reference }) {
  const { t, tr } = useLang()
  const c = t.co
  const day = useDay()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState(null)
  const [round, setRound] = useState(0)
  const [method, setMethod] = useState('card')
  const [tx, setTx] = useState('')
  const [times, setTimes] = useState({ arrival_time: '12:00', departure_time: '12:00', clinic_time: '09:00', back_time: '13:00' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [failed, setFailed] = useState([])
  useEffect(() => {
    if (!open) return
    let stale = false
    send('GET', at(reference)).then((found) => !stale && setRows(found)).catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [reference, open, round])

  const offers = (rows ?? []).filter((r) => r.offer)
  const total = offers.reduce((sum, r) => sum + r.offer.price, 0)
  const rides = offers.some((r) => r.part !== 'stay')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setFailed([])
    try {
      const out = await send('POST', at(reference), { pay_method: method, transaction_number: method === 'card' ? '' : tx, ...times, parts: Object.fromEntries(offers.map((r) => [r.part, r.offer.id])) })
      setRows(out.parts)
      setFailed(out.failed)
    } catch (e) {
      setError(e.message)
      setRound((n) => n + 1)
    }
    setBusy(false)
  }
  const clock = (key, label) => <label>{label}<input className="field" type="time" required value={times[key]} onChange={(e) => setTimes((x) => ({ ...x, [key]: e.target.value }))} /></label>

  return (
    <details className="care coordinator" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{c.title}</summary>
      {open && rows && (
        <form className="stack" onSubmit={submit}>
          <p className="muted">{c.intro}</p>
          <ul className="care-steps">
            {rows.map((r) => (
              <li key={r.part} className="between">
                <span className="stack-tight">
                  <b>{nameOfPart(c, r.part)} · {day(r.date)}</b>
                  <bdi>{tr((r.offer ?? r).name ?? {})}</bdi>
                  {r.offer && r.status !== 'none' && <span className="note">{c.state[r.status]} · {c.instead}</span>}
                  {!r.offer && !DONE.includes(r.status) && <span className="note">{c.nobody}</span>}
                </span>
                <span className="stack-tight">
                  <strong>{money(r.offer ? r.offer.price : r.price ?? 0)}</strong>
                  {!r.offer && <span className={`status ${r.status === 'accepted' ? 'accepted' : r.status === 'pending' ? 'pending' : 'draft'}`}>{c.state[r.status]}</span>}
                </span>
              </li>
            ))}
          </ul>
          {offers.length === 0 ? <p className="note" role="status">{c.allSent}</p> : (
            <>
              {rides && (
                <div className="two">
                  {offers.some((r) => r.part === 'arrival') && clock('arrival_time', c.arrivalTime)}
                  {offers.some((r) => r.part === 'departure') && clock('departure_time', c.departureTime)}
                  {offers.some((r) => r.part.endsWith(':there')) && clock('clinic_time', c.clinicTime)}
                  {offers.some((r) => r.part.endsWith(':back')) && clock('back_time', c.backTime)}
                </div>
              )}
              <fieldset>
                <legend>{t.payWith}</legend>
                <div className="two">
                  {Object.entries(t.pays).map(([k, label]) => <button type="button" key={k} className="pay" aria-pressed={method === k} onClick={() => setMethod(k)}>{label}</button>)}
                </div>
              </fieldset>
              {method !== 'card' && <label>{t.tx}<input className="field" inputMode="numeric" required value={tx} onChange={(e) => setTx(e.target.value)} /></label>}
              <p className="between"><span>{c.total}</span><strong>{money(total)}</strong></p>
              <button className="button" disabled={busy}>{busy ? c.sending : fill(c.send, { n: offers.length })}</button>
            </>
          )}
          {failed.length > 0 && <p className="note error" role="alert">{c.someFailed} {failed.map((f) => `${nameOfPart(c, f.part)}: ${t.errors[f.error] ?? t.errors.server}`).join(' · ')}</p>}
          {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
        </form>
      )}
    </details>
  )
}

export function Respond({ meta }) {
  const { t, tr, arrow } = useLang()
  const c = t.co
  const day = useDay()
  const token = hashParams().token ?? ''
  const [request, setRequest] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  useEffect(() => {
    send('POST', '/respond/info', { token }).then(setRequest).catch((e) => setError(e.message))
  }, [token])
  const place = (key) => (key?.startsWith('airport_') ? t.more.airports[key.slice(8)] : tr(meta?.cities?.[key]?.name ?? {}) || key)

  async function answer(word) {
    setBusy(true)
    setError('')
    try {
      setRequest(await send('POST', `/respond/${word}`, { token }))
      setDone(word)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  return (
    <section className="narrow stack">
      <h1>{c.respondTitle}</h1>
      {!request && !error && <p>{t.loading}</p>}
      {error && <p className="note error" role="alert">{error === 'not_pending' ? c.closed : t.errors[error] ?? t.errors.server}</p>}
      {request && (
        <article className="listing">
          <strong><bdi>{tr(request.name)}</bdi></strong>
          <span>{day(request.start)}{request.kind === 'stay' && ` – ${day(request.end)}`}{request.time && <> · <bdi dir="ltr">{request.time}</bdi></>}</span>
          {request.from && <span>{place(request.from)} {arrow} {place(request.to)}</span>}
          {request.people && <span>{fill(c.who, { n: request.people })}</span>}
          {request.total > 0 && <span><strong>{money(request.total)}</strong></span>}
          <span className="muted"><bdi dir="ltr">{request.reference}</bdi></span>
          {done && <p className="note" role="status">{done === 'accept' ? c.accepted : c.declined}</p>}
          {!done && request.status !== 'pending' && <p className="note">{c.closed}</p>}
          {!done && request.status === 'pending' && (
            <>
              {!request.paid_checked && <p className="note warn">{c.checking}</p>}
              <div className="two">
                <button type="button" className="button" disabled={busy || !request.paid_checked} onClick={() => answer('accept')}>{c.accept}</button>
                <button type="button" className="outline" disabled={busy} onClick={() => answer('decline')}>{c.decline}</button>
              </div>
            </>
          )}
        </article>
      )}
    </section>
  )
}

export function WaitingAnswers() {
  const { t, tr } = useLang()
  const c = t.co
  const day = useDay()
  const [list, setList] = useState(null)
  const [copied, setCopied] = useState('')
  useEffect(() => { send('GET', '/admin/respond-links').then(setList).catch(() => setList([])) }, [])
  const full = (link) => (link.startsWith('http') ? link : `${window.location.origin}${window.location.pathname}${link}`)
  return (
    <div className="stack">
      <p className="muted">{c.linksIntro}</p>
      {list?.length === 0 && <p className="note">{c.nothing}</p>}
      {list?.map((x) => (
        <article key={x.reference} className="listing">
          <strong><bdi>{tr(x.name)}</bdi></strong>
          <span>{day(x.start)} · <bdi dir="ltr">{x.reference}</bdi></span>
          {x.link ? (
            <>
              <span className="muted"><bdi>{x.owner}</bdi> <bdi dir="ltr">{x.phone}</bdi></span>
              <input className="field" readOnly dir="ltr" aria-label={x.reference} value={full(x.link)} onFocus={(e) => e.target.select()} />
              <button type="button" className="outline" onClick={() => navigator.clipboard?.writeText(full(x.link)).then(() => setCopied(x.reference))}>{copied === x.reference ? c.copied : c.copy}</button>
            </>
          ) : <span className="muted">{c.noOwner}</span>}
        </article>
      ))}
    </div>
  )
}
