import { useCallback, useEffect, useRef, useState } from 'react'
import BackLink from '../components/BackLink.jsx'
import { useUser } from '../auth.js'
import { DEMO } from '../demo.js'
import { asciiDigits } from '../digits.js'
import { clearDraft, loadDraft, useDraft } from '../drafts.js'
import { DoctorWork } from '../components/MedicalCare.jsx'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { medicalFilesApi } from '../medicalFilesApi.js'
import { signInHref } from '../signInLink.js'
import { fill } from '../talkApi.js'

// #/medical-doctor: the doctor's screen (docs/medical-reports.md). The trip cases of the doctor's own clinics,
// their files, and the answer: suitable, more information needed, or not suitable. An answer never confirms a trip.

const DECISIONS = ['suitable', 'more_info', 'not_suitable']
const DECISION_CLASS = { suitable: 'accepted', more_info: 'pending', not_suitable: 'declined' }

// As a ref: moves focus to the element when it appears, so it is not lost with the control that was there.
const focusOnMount = (el) => el?.focus()

// The server says which cases wait for an answer: none yet, or a file the answer has not seen.
const waits = (trip) => trip.awaiting ?? !trip.review

// Cases waiting for an answer first, then the nearest arrival.
const inOrder = (trips) => [...trips].sort((a, b) => waits(b) - waits(a) || a.start.localeCompare(b.start))

/** The price as typed (Arabic digits and thousands marks allowed): a whole number, null when empty, NaN when wrong. */
function priceOf(text) {
  const plain = asciiDigits(text).trim().replace(/[\s,.٬](?=\d{3}(\D|$))/g, '')
  if (!plain) return null
  const n = /^\d+$/.test(plain) ? Number(plain) : NaN
  return n >= 1 && n <= 100000 ? n : NaN
}

function useDay() {
  const { lang } = useLang()
  const options = { day: 'numeric', month: 'short', year: 'numeric' }
  const plain = new Intl.DateTimeFormat(intlLocale(lang), options)
  const syria = new Intl.DateTimeFormat(intlLocale(lang), { ...options, timeZone: 'Asia/Damascus' })
  // A date (the trip's days) is shown as it is; a time (a file, an answer) as the day it was in Syria.
  return (iso) => (iso.length === 10 ? plain.format(new Date(`${iso}T00:00:00`)) : syria.format(new Date(iso)))
}

function useSize() {
  const { lang } = useLang()
  return (bytes) => {
    const [unit, n] = bytes >= 1024 * 1024 ? ['megabyte', bytes / 1024 / 1024] : ['kilobyte', Math.max(1, bytes / 1024)]
    return new Intl.NumberFormat(intlLocale(lang), { style: 'unit', unit, maximumFractionDigits: 1 }).format(n)
  }
}

// The server's short code, in the doctor's words where the shared text is written for patients.
function useProblem() {
  const { t } = useLang()
  return (code) => t.medDoc.problems[code] ?? t.errors[code] ?? t.errors.server
}

function Files({ reference, version, onSeen }) {
  const { t } = useLang()
  const m = t.medDoc
  const day = useDay()
  const size = useSize()
  const problem = useProblem()
  const [files, setFiles] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const headingRef = useRef(null)

  // `version` changes with every refresh of the cases: a replaced file leaves their number the same.
  useEffect(() => {
    let stale = false
    setError('')
    medicalFilesApi.files(reference)
      .then((found) => { if (!stale) { setFiles(found); onSeen(found.map((f) => f.id)) } })
      .catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [reference, version, attempt])

  return (
    <section className="stack">
      <h3 ref={headingRef} tabIndex={-1}>{m.files}</h3>
      {error && (
        <>
          <p className="note error" role="alert">{problem(error)}</p>
          <button type="button" className="outline" onClick={() => { headingRef.current?.focus(); setAttempt((n) => n + 1) }}>{m.retry}</button>
        </>
      )}
      {files === null && !error && <p>{t.loading}</p>}
      {files?.length === 0 && <p className="note">{m.noFiles}</p>}
      {files?.map((file) => {
        const open = file.media_type === 'application/pdf' ? m.download : m.view
        return (
          <div key={file.id} className="between">
            <span className="stack-tight">
              <strong><bdi>{file.name}</bdi></strong>
              <span className="muted">{m.kinds[file.kind] ?? m.kinds.other} · {size(file.size)} · {day(file.created_at)}</span>
            </span>
            <a className="outline" href={medicalFilesApi.fileUrl(reference, file.id)} target="_blank" rel="noopener noreferrer"
              aria-label={`${open}: ${file.name}`}>{open}</a>
          </div>
        )
      })}
    </section>
  )
}

// What is typed for a case is kept in this tab until it is sent: changing case or page does not lose it.
const draftKey = (reference) => `medreview:${reference}`
const fieldsOf = (review) => ({ decision: review?.decision ?? '', note: review?.note ?? '', price: String(review?.price_estimate ?? '') })

function AnswerForm({ trip, seen, onAnswered, onNewFiles }) {
  const { t } = useLang()
  const m = t.medDoc
  const problem = useProblem()
  const stamp = trip.review?.created_at ?? ''
  const [draft, setDraft] = useDraft(draftKey(trip.reference), null)  // null until something is typed
  const { decision, note, price } = draft ?? fieldsOf(trip.review)
  const overtaken = draft !== null && draft.base !== stamp  // another answer arrived while this one was being written
  const [wrong, setWrong] = useState('')  // what is missing or badly typed
  const [error, setError] = useState('')  // the server's refusal
  const [confirming, setConfirming] = useState(null)  // the answer shown back before it is sent
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)  // a second press before the screen is drawn again
  const [sent, setSent] = useState(null)  // { n, stamp } of the last answer sent from here
  const name = `decision-${trip.reference}`
  const priced = decision !== 'not_suitable'
  const fields = { decision: useRef(null), note: useRef(null), price: useRef(null) }
  const wrongId = `wrong-${trip.reference}`
  const confirmId = `confirm-${trip.reference}`
  const noteHint = `note-hint-${trip.reference}`
  const priceHint = `price-hint-${trip.reference}`
  const described = (field, hint) => [wrong === field && wrongId, hint].filter(Boolean).join(' ') || undefined

  // Anything changed: the confirm step and the "sent" message no longer describe what is on screen.
  const change = (field) => (e) => {
    const { value } = e.target
    setDraft((old) => ({ ...(old ?? { ...fieldsOf(trip.review), base: stamp }), [field]: value }))
    setWrong('')
    setError('')
    setConfirming(null)
    setSent(null)
  }

  function check(event) {
    event.preventDefault()
    if (sending.current) return
    const amount = priced ? priceOf(price) : null
    const missing = !decision ? 'decision' : decision === 'more_info' && !note.trim() ? 'note' : Number.isNaN(amount) ? 'price' : ''
    setWrong(missing)
    setError('')
    setSent(null)
    if (missing) {
      fields[missing].current?.focus()
      return
    }
    setConfirming({ decision, note: note.trim(), price_estimate: amount })
  }

  async function send() {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    try {
      const saved = await medicalFilesApi.review(trip.reference, { ...confirming, seen_files: seen.current })
      const review = { ...confirming, created_at: new Date().toISOString(), ...saved }
      clearDraft(draftKey(trip.reference))  // also if the doctor has left the page meanwhile
      setDraft(null)
      setSent((old) => ({ n: (old?.n ?? 0) + 1, stamp: review.created_at }))
      onAnswered(trip.reference, review)
    } catch (e) {
      setError(e.message)
      if (e.message === 'new_files') onNewFiles()  // show them; what was typed stays
    }
    setConfirming(null)
    setBusy(false)
    sending.current = false
  }

  function back() {
    setConfirming(null)
    ;(fields.price.current ?? fields.note.current)?.focus()
  }

  return (
    <form className="stack" onSubmit={check} noValidate>
      <h3>{trip.review ? m.newAnswer : m.yourAnswer}</h3>
      <fieldset className="stack-tight">
        <legend>{m.decisionLabel}</legend>
        {DECISIONS.map((value, i) => (
          <label key={value} className="check">
            <input ref={i === 0 ? fields.decision : undefined} type="radio" name={name} value={value} checked={decision === value}
              disabled={busy} aria-describedby={described('decision')} onChange={change('decision')} /> {m.decisions[value]}
          </label>
        ))}
      </fieldset>
      <div className="stack-tight">
        <label>{decision === 'more_info' ? m.noteNeeded : m.note}
          <textarea ref={fields.note} className="field" rows="4" maxLength={1000} dir={note ? 'auto' : undefined} value={note} readOnly={busy}
            aria-invalid={wrong === 'note'} aria-describedby={described('note', noteHint)} onChange={change('note')} />
        </label>
        <small id={noteHint} className="muted">{m.noteHint}</small>
      </div>
      {priced && (
        <div className="stack-tight">
          <label>{m.price}
            <input ref={fields.price} className="field" type="text" inputMode="numeric" dir="ltr" autoComplete="off" value={price} readOnly={busy}
              aria-invalid={wrong === 'price'} aria-describedby={described('price', priceHint)} onChange={change('price')} />
          </label>
          <small id={priceHint} className="muted">{m.priceHint}</small>
        </div>
      )}
      {overtaken && <p className="note warn" role="alert">{m.overtaken}</p>}
      {wrong && <p id={wrongId} className="note error" role="alert">{m.missing[wrong]}</p>}
      {error && <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{problem(error)}</p>}
      {sent && sent.stamp === stamp && <p key={sent.n} className="note" role="status" tabIndex={-1} ref={focusOnMount}>{m.sent}</p>}
      <p className="muted">{m.notConfirm}</p>
      {confirming ? (
        <div className="note warn stack-tight" role="group" aria-labelledby={confirmId} tabIndex={-1} ref={focusOnMount}>
          <div id={confirmId} className="stack-tight">
            <strong>{m.confirmTitle}</strong>
            <span>{m.decisions[confirming.decision]}</span>
            <span>{confirming.price_estimate == null ? m.noPrice : <>{m.estimate}: <strong>{money(confirming.price_estimate)}</strong></>}</span>
          </div>
          <button type="button" className="button" aria-disabled={busy} onClick={send}>{busy ? t.loading : m.confirmSend}</button>
          <button type="button" className="outline" aria-disabled={busy} onClick={() => !busy && back()}>{m.back}</button>
        </div>
      ) : <button className="button">{m.send}</button>}
    </form>
  )
}

function Case({ trip, version, onAnswered, onNewFiles }) {
  const seen = useRef([])  // the files on screen: the answer is about these
  const { t, tr } = useLang()
  const m = t.medDoc
  const day = useDay()
  // A case with a half-written answer comes back open.
  const [open, setOpen] = useState(() => loadDraft(draftKey(trip.reference), null) !== null)
  const [opened, setOpened] = useState(open)  // stays mounted once opened: closing keeps a half-written answer
  const { review } = trip
  const newFiles = Boolean(review) && waits(trip)
  const patient = trip.patient_name || m.noName
  const panel = `case-${trip.reference}`

  return (
    <article className="listing">
      <div className="between">
        <h2 className="med-name"><bdi>{patient}</bdi></h2>
        <span className={`status ${newFiles ? 'pending' : review ? DECISION_CLASS[review.decision] : 'draft'}`}>
          {newFiles ? m.newFiles : review ? m.decisions[review.decision] : m.unanswered}
        </span>
      </div>
      <span>{tr(trip.procedure_name)} · <bdi>{tr(trip.clinic_name)}</bdi></span>
      <span className="muted">{day(trip.start)} – {day(trip.end)} · {m.travellers}: {trip.guests} · <bdi dir="ltr">{trip.reference}</bdi></span>
      {trip.asked?.length > 0 && <span className="note">{fill(t.ma.mentioned, { what: trip.asked.map((k) => t.ma.said[k]).join(' · ') })}</span>}
      <span className="muted">{m.statuses[trip.status] ?? trip.status} · {fill(m.fileCount, { n: trip.files })}</span>
      <button type="button" className="outline" aria-expanded={open} aria-controls={opened ? panel : undefined}
        aria-label={`${open ? m.close : m.open}: ${patient} (${trip.reference})`}
        onClick={() => { setOpen(!open); setOpened(true) }}>
        {open ? m.close : m.open}
      </button>
      {opened && (
        <div id={panel} hidden={!open}>  {/* no class here: .stack's display would beat hidden */}
          <div className="stack">
            <Files reference={trip.reference} version={version} onSeen={(ids) => { seen.current = ids }} />
            {review && (
              <section className="note stack-tight">
                <strong>{m.current}: {m.decisions[review.decision]}</strong>
                <span className="muted">
                  {day(review.created_at)}
                  {review.price_estimate != null && <> · {m.estimate}: {money(review.price_estimate)}</>}
                </span>
                {review.note && <p className="plain" dir="auto">{review.note}</p>}
              </section>
            )}
            <AnswerForm trip={trip} seen={seen} onAnswered={onAnswered} onNewFiles={onNewFiles} />
          </div>
        </div>
      )}
    </article>
  )
}

function NotDoctor() {
  const { t } = useLang()
  const m = t.medDoc
  const { user } = useUser()
  return (
    <section className="admin medical-admin stack">
      <BackLink />
      <h1>{m.title}</h1>
      <p className="note">{m.notDoctor}</p>
      <p><a href="#/medical">{m.toTrips}</a></p>
      {user?.role === 'admin' && <p><a href="#/medical-admin">{m.toAdmin}</a></p>}
    </section>
  )
}

function Cases() {
  const { t, tr } = useLang()
  const m = t.medDoc
  const problem = useProblem()
  const [clinics, setClinics] = useState(null)
  const [trips, setTrips] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [version, setVersion] = useState(0)  // how many times the cases arrived

  const load = useCallback(async (stale = () => false) => {
    setLoading(true)
    try {
      const me = await medicalFilesApi.me()
      const found = me.clinics.length ? await medicalFilesApi.doctorTrips() : []
      if (stale()) return
      setClinics(me.clinics)
      setTrips(inOrder(found))
      setError('')  // kept until now, so that the Refresh button does not vanish under the keyboard
      setVersion((n) => n + 1)
    } catch (e) {
      if (stale()) return
      if (e.message === 'not_a_doctor') setClinics([])
      else setError(e.message)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let stale = false
    load(() => stale)
    return () => { stale = true }
  }, [load])

  const answered = (reference, review) => setTrips((list) => list.map((x) => (x.reference === reference ? { ...x, review, awaiting: false } : x)))

  if (clinics?.length === 0) return <NotDoctor />

  const waiting = trips?.filter(waits).length
  return (
    <section className="admin medical-admin stack">
      <BackLink />
      <h1>{m.title}</h1>
      {clinics && <p className="muted">{clinics.map((c) => tr(c.name)).join(' · ')}</p>}
      <p className="note warn" role="note">{m.privacy}</p>
      {error && <p className="note error" role="alert">{problem(error)}</p>}
      {loading && <p>{t.loading}</p>}
      {trips?.length === 0 && !error && <p className="note">{m.empty}</p>}
      {trips?.length > 0 && <p aria-live="polite">{waiting ? fill(m.waiting, { n: waiting }) : m.allAnswered}</p>}
      {clinics && <DoctorWork />}
      {trips?.map((trip) => <Case key={trip.reference} trip={trip} version={version} onAnswered={answered} onNewFiles={() => load()} />)}
      {(trips || error) && <button type="button" className="outline" aria-disabled={loading} onClick={() => !loading && load()}>{m.refresh}</button>}
    </section>
  )
}

export default function MedicalDoctor() {
  const { t } = useLang()
  const { user } = useUser()
  if (DEMO) return <p className="narrow note">{t.errors.demo_only}</p>
  if (!user) return <p className="narrow note">{t.errors.sign_in} <a href={signInHref()}>{t.signIn}</a></p>
  return <Cases key={user.id} />
}
