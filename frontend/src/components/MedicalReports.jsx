import { useEffect, useId, useRef, useState } from 'react'
import Price from './Price.jsx'
import { intlLocale } from '../intlLocale.js'
import { useLang } from '../i18n/index.js'
import { medicalFilesApi } from '../medicalFilesApi.js'
import { today } from '../stayDates.js'
import { fill } from '../talkApi.js'

// Reports for one medical trip (docs/medical-reports.md): the patient's files and the doctor's answer.

const KINDS = ['report', 'xray', 'photo', 'other']
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024
const MAX_FILES = 10
const MAX_NAME = 120

// The server keeps names of up to 120 characters: shorten a longer one, keeping its ending.
function shortName(file) {
  if (file.name.length <= MAX_NAME) return file
  const dot = file.name.lastIndexOf('.')
  const ending = dot > 0 && file.name.length - dot <= 10 ? file.name.slice(dot) : ''
  const start = Array.from(file.name.slice(0, file.name.length - ending.length))
  while (start.join('').length + ending.length > MAX_NAME) start.pop()
  return new File([file], start.join('') + ending, { type: file.type })
}

// Uploads on their way, by trip. Kept here and not in the component: the request goes on when the person moves to
// another page of the app, and they find it again on coming back. Closing or reloading the page would cut it.
const uploads = new Map()  // reference -> { name, done: the error code, '' when it arrived }
let inFlight = 0
const warn = (e) => {
  e.preventDefault()
  e.returnValue = ''
}

function startUpload(reference, file, kind) {
  if (inFlight++ === 0) window.addEventListener('beforeunload', warn)
  const done = medicalFilesApi.upload(reference, shortName(file), kind)
    .then(() => '', (e) => e.message)
    .finally(() => { if (--inFlight === 0) window.removeEventListener('beforeunload', warn) })
  const job = { name: file.name, done }
  uploads.set(reference, job)
  return job
}

/** Brings the reports of a trip into view and focus. False when they are not on the page. */
export function goToReports(reference) {
  const heading = document.getElementById(`medfile-${reference}`)
  heading?.scrollIntoView({ block: 'start' })
  heading?.focus({ preventScroll: true })
  return Boolean(heading)
}

function useFormats() {
  const { lang } = useLang()
  const locale = intlLocale(lang)
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Damascus' })
  return {
    // The day it was in Syria. A time without a zone is the server's UTC.
    day: (iso) => date.format(new Date(/(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : `${iso}Z`)),
    size: (bytes) => {
      const [unit, n] = bytes >= 1024 * 1024 ? ['megabyte', bytes / 1024 / 1024] : ['kilobyte', Math.max(1, bytes / 1024)]
      return new Intl.NumberFormat(locale, { style: 'unit', unit, maximumFractionDigits: 1 }).format(n)
    },
  }
}

// A file name inside a sentence, isolated so that its direction does not reorder the words around it.
const named = (text, name) => fill(text, { name: `\u2068${name}\u2069` })

// As a ref: moves focus to the element when it appears, so it is not lost with the control that was there.
const focusOnMount = (el) => el?.focus()

function Review({ review }) {
  const { t } = useLang()
  const f = t.medFiles
  const { day } = useFormats()
  return (
    <div className={`medfile-review ${review.decision}`}>
      <p><strong>{f.decisions[review.decision] ?? review.decision}</strong> <span className="muted">· {day(review.created_at)}</span></p>
      {review.note && <p className="medfile-note" dir="auto">{review.note}</p>}
      {review.price_estimate != null && (
        <p>{f.estimate}: <Price amount={review.price_estimate} strong /> <small className="muted">{f.estimateNote}</small></p>
      )}
    </div>
  )
}

export default function MedicalReports({ trip, onAnswer }) {
  const { t, tr } = useLang()
  const f = t.medFiles
  const { day, size } = useFormats()
  const id = useId()
  const ref = trip.reference
  const [files, setFiles] = useState(null)
  const [reviews, setReviews] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [kind, setKind] = useState('report')
  const [file, setFile] = useState(null)
  const [consent, setConsent] = useState(false)
  const [job, setJob] = useState(() => uploads.get(ref))  // the upload on its way, or one that ended meanwhile
  const sending = job?.name ?? ''
  const [uploadError, setUploadError] = useState('')
  const [deleting, setDeleting] = useState([])  // ids on their way out
  const [deleteError, setDeleteError] = useState('')
  const [done, setDone] = useState('')  // said to screen readers and shown
  const inputRef = useRef(null)
  const consentRef = useRef(null)
  const titleRef = useRef(null)
  // Files can be added to a requested or confirmed trip that has not ended: no doctor is shown an ended one.
  const open = (trip.status === 'requested' || trip.status === 'confirmed') && trip.end >= today()
  // A closed or past trip keeps its files (to see and delete them), folded away and not asked for until opened.
  const folded = !open
  const [expanded, setExpanded] = useState(false)
  const wanted = !folded || expanded

  useEffect(() => {
    if (!wanted) return
    let stale = false
    setLoadError('')
    const failed = (e) => !stale && setLoadError(e.message)
    medicalFilesApi.files(ref).then((found) => !stale && setFiles(found)).catch(failed)
    medicalFilesApi.reviews(ref).then((found) => !stale && setReviews(found)).catch(failed)
    return () => { stale = true }
  }, [ref, attempt, wanted])

  const reload = () => medicalFilesApi.files(ref)
    .then((found) => {
      setFiles(found)
      if (reviews !== null) setLoadError('')  // with no answers yet, "Try again" is still needed
      return found
    })
    .catch((e) => setLoadError(e.message))
  const message = (code) => f.errors[code] ?? t.errors[code] ?? t.errors.server
  const full = files !== null && files.length >= MAX_FILES
  const formShown = open && wanted && files !== null && !full

  // The file input is lost with the form: do not keep a file it no longer shows, or the consent given for it.
  useEffect(() => {
    if (formShown) return
    setFile(null)
    setConsent(false)
    setUploadError('')
  }, [formShown])

  useEffect(() => {
    if (!job) return
    let stale = false
    job.done.then(async (code) => {
      if (stale) return  // the person has left: the outcome is told when they are back
      if (uploads.get(ref) === job) uploads.delete(ref)
      if (code) setUploadError(code)
      else {
        setFile(null)
        setConsent(false)  // asked again for every file
        if (inputRef.current) inputRef.current.value = ''
        setDone(named(f.uploaded, job.name))
      }
      const found = await reload()  // also after an error: the answer may be lost although the file was saved
      setJob(undefined)
      if (found?.length >= MAX_FILES) titleRef.current?.focus()  // the form is gone
    })
    return () => { stale = true }
  }, [job])

  function pick(event) {
    setDone('')
    const next = event.target.files[0] ?? null
    const problem = !next ? '' : next.type && !TYPES.includes(next.type) ? 'bad_file_type'
      : next.size > MAX_BYTES ? 'file_too_large' : next.size === 0 ? 'bad_file' : ''
    setUploadError(problem)
    setFile(problem ? null : next)
    if (problem) event.target.value = ''
  }

  function upload(event) {
    event.preventDefault()
    if (sending) return
    setDone('')
    if (!file) {
      setUploadError('no_file')
      inputRef.current?.focus()
      return
    }
    if (!consent) {
      setUploadError('consent_needed')
      consentRef.current?.focus()
      return
    }
    setUploadError('')
    setJob(startUpload(ref, file, kind))
  }

  async function remove(item) {
    if (deleting.includes(item.id) || !window.confirm(named(f.deleteAsk, item.name))) return
    setDone('')
    setDeleteError('')
    setDeleting((ids) => [...ids, item.id])
    try {
      await medicalFilesApi.remove(ref, item.id)
      setFiles((list) => list.filter((x) => x.id !== item.id))
      setDone(named(f.deleted, item.name))
      titleRef.current?.focus()  // its delete button is gone
    } catch (e) {
      setDeleteError(e.message)
      await reload()
    }
    setDeleting((ids) => ids.filter((x) => x !== item.id))
  }

  const [latest, ...older] = [...(reviews ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))

  useEffect(() => {
    if (latest) onAnswer?.(latest.decision)  // the trip card says so too
  }, [latest?.decision])

  const fileWrong = ['no_file', 'bad_file_type', 'file_too_large', 'bad_file'].includes(uploadError)
  const consentWrong = uploadError === 'consent_needed'
  const title = <>{f.title}<span className="medfile-sr">: {tr(trip.procedure_name)}, {ref}</span></>

  const body = (
    <>
      {open && <p className="medfile-hint">{f.privacy}</p>}

      {loadError && (
        <div className="note error" role="alert">
          <p>{message(loadError)}</p>
          <button type="button" className="outline" onClick={() => { titleRef.current?.focus(); setAttempt((n) => n + 1) }}>{f.retry}</button>
        </div>
      )}
      {(files === null || reviews === null) && !loadError && <p role="status">{t.loading}</p>}

      {reviews !== null && (
        <div className="medfile-answer">
          <h5>{f.answer}</h5>
          {latest ? <Review review={latest} /> : <p className="muted">{f.noAnswer}</p>}
          {older.length > 0 && (
            <details>
              <summary>{fill(f.earlier, { n: older.length })}</summary>
              {older.map((review) => <Review key={review.created_at} review={review} />)}
            </details>
          )}
        </div>
      )}

      {files?.length === 0 && <p className="muted">{f.none}</p>}
      {files?.length > 0 && (
        <ul className="medfile-list" aria-label={f.title}>
          {files.map((item) => (
            <li key={item.id}>
              <div className="medfile-what">
                <bdi className="medfile-name">{item.name}</bdi>
                <small className="muted">{f.kinds[item.kind] ?? item.kind} · {size(item.size)} · {day(item.created_at)}</small>
              </div>
              <a className="medfile-action" href={medicalFilesApi.fileUrl(ref, item.id)} target="_blank" rel="noopener noreferrer"
                aria-label={`${f.view}: ${item.name}`}>{f.view}</a>
              <button type="button" className="link danger medfile-action" aria-disabled={deleting.includes(item.id)}
                aria-label={`${f.delete}: ${item.name}`} onClick={() => remove(item)}>{f.delete}</button>
            </li>
          ))}
        </ul>
      )}
      {deleteError && <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{message(deleteError)}</p>}

      {open && files !== null && (full ? <p className="note">{t.errors.too_many_files}</p> : (
        <form className="medfile-form" onSubmit={upload} noValidate aria-busy={Boolean(sending)}>
          <label>{f.kind}
            <select className="field" value={kind} disabled={Boolean(sending)} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map((key) => <option key={key} value={key}>{f.kinds[key]}</option>)}
            </select>
          </label>
          <div className="medfile-field">
            <label>{f.file}
              <input ref={inputRef} className="field" type="file" accept={TYPES.join(',')} disabled={Boolean(sending)}
                aria-invalid={fileWrong || undefined} aria-describedby={`${fileWrong ? `${id}-error ` : ''}${id}-limits`} onChange={pick} />
            </label>
            <small id={`${id}-limits`} className="muted">{f.limits}</small>
          </div>
          <label className="medfile-consent">
            <input ref={consentRef} type="checkbox" checked={consent} disabled={Boolean(sending)}
              aria-invalid={consentWrong || undefined} aria-describedby={consentWrong ? `${id}-error` : undefined}
              onChange={(e) => { setConsent(e.target.checked); if (uploadError === 'consent_needed') setUploadError('') }} />
            <span>{f.consent}</span>
          </label>
          {uploadError && <p id={`${id}-error`} className="note error" role="alert">{message(uploadError)}</p>}
          {sending && <progress className="medfile-progress" aria-label={named(f.uploading, sending)} />}
          <button type="submit" className="outline" aria-disabled={Boolean(sending)}>{f.add}</button>
        </form>
      ))}
      <p className="medfile-status" role="status">{sending ? `${named(f.uploading, sending)} ${f.keepOpen}` : done}</p>
    </>
  )

  return folded ? (
    <details className="medfile" onToggle={(e) => e.target === e.currentTarget && setExpanded(e.currentTarget.open)}>
      <summary ref={titleRef}>{title}</summary>
      {expanded && body}
    </details>
  ) : (
    <section className="medfile" aria-labelledby={`medfile-${ref}`}>
      <h4 id={`medfile-${ref}`} ref={titleRef} tabIndex={-1}>{title}</h4>
      {body}
    </section>
  )
}
