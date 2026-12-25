import { useEffect, useRef, useState } from 'react'
import { medicalApi } from '../medicalApi.js'
import { medicalFilesApi } from '../medicalFilesApi.js'
import { useLang } from '../i18n/index.js'

// As a ref: moves focus to the element when it appears, so it is not lost with the control that was there.
const focusOnMount = (el) => el?.focus()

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

function Doctor({ doctor, onRemoved }) {
  const { t, tr } = useLang()
  const m = t.medAdmin
  const [asking, setAsking] = useState(false)  // waiting for "yes"
  const [asked, setAsked] = useState(false)  // the Remove button takes focus back after "Back"
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const who = doctor.name || doctor.email
  const clinic = tr(doctor.clinic_name ?? {})

  const back = () => {
    setAsked(true)
    setAsking(false)
  }

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await medicalFilesApi.removeDoctor(doctor.id)
      onRemoved(doctor.id)
    } catch (e) {
      setError(e.message)
      setBusy(false)
      back()
    }
  }

  return (
    <article className="listing">
      <h2 className="med-name"><bdi>{who}</bdi></h2>
      {doctor.name && <span><bdi dir="ltr">{doctor.email}</bdi></span>}
      <span className="muted">{m.doctors.clinic}: <bdi>{clinic}</bdi></span>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {asking ? (
        <div className="stack-tight cancel-ask" role="group" aria-label={m.doctors.remove} onKeyDown={(e) => e.key === 'Escape' && !busy && back()}>
          <p className="note" id={`remove-doctor-${doctor.id}`}>{m.doctors.whatRemove}</p>
          <div className="two">
            <button type="button" className="outline" autoFocus disabled={busy} onClick={back}>{t.adminBack}</button>
            <button type="button" className="button" disabled={busy} aria-describedby={`remove-doctor-${doctor.id}`} onClick={remove}>{t.adminSure}: {m.doctors.remove}</button>
          </div>
        </div>
      ) : (
        <button type="button" className="outline" aria-label={`${m.doctors.remove}: ${who}, ${clinic}`} autoFocus={asked} onClick={() => setAsking(true)}>{m.doctors.remove}</button>
      )}
    </article>
  )
}

/** A link just made. It cannot be shown again, so copying and sharing are right here. */
function NewLink({ link }) {
  const { t } = useLang()
  const m = t.medAdmin.doctors
  const [copied, setCopied] = useState(false)
  const url = `${window.location.origin}${window.location.pathname}#/medical-invite?token=${encodeURIComponent(link.token)}`
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      // No clipboard (plain http): the link is in the box to copy by hand.
    }
  }
  return (
    <div className="listing stack">
      <p className="note" role="status" tabIndex={-1} ref={focusOnMount}>{m.ready} <bdi>{link.name}</bdi></p>
      <label>{m.link}
        <input className="field" dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} />
      </label>
      <button type="button" className="outline" onClick={copy}>{copied ? m.copied : m.copy}</button>
      <a className="outline button-link" href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">{m.share}</a>
    </div>
  )
}

/** The admin's list of doctors: who may read the reports of which clinic's trips (docs/medical-reports.md). */
export default function MedicalDoctors() {
  const { t, tr, lang } = useLang()
  const m = t.medAdmin
  const [doctors, setDoctors, doctorsError] = useList(medicalFilesApi.doctors)
  const [invites, setInvites, invitesError] = useList(medicalFilesApi.invites)
  const [clinics, , clinicsError] = useList(medicalApi.adminClinics)
  const [name, setName] = useState('')
  const [clinicId, setClinicId] = useState('')  // chosen by hand: a wrong clinic would show a doctor other patients' files
  const [link, setLink] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)  // a doctor was removed
  const nameInput = useRef(null)

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setDone(false)
    try {
      const clinic = clinics.find((c) => String(c.id) === clinicId)
      const made = await medicalFilesApi.invite({ name: name.trim(), clinic_id: clinic.id })
      setLink(made)
      setInvites((list) => [made, ...(list ?? [])])
      setName('')
      setClinicId('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function withdraw(invite) {
    setError('')
    try {
      await medicalFilesApi.withdrawInvite(invite.id)
    } catch (err) {
      if (err.message !== 'invite_invalid') return setError(err.message)  // already gone is what was wanted
    }
    setInvites((list) => list.filter((i) => i.id !== invite.id))
    if (link?.id === invite.id) setLink(null)
    nameInput.current?.focus()
  }

  function removed(doctorId) {
    setDoctors((list) => list.filter((d) => d.id !== doctorId))
    setDone(true)
    nameInput.current?.focus()  // its card is gone
  }

  const loadError = doctorsError || invitesError || clinicsError
  const day = (iso) => new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang, { day: 'numeric', month: 'short', timeZone: 'Asia/Damascus' })

  return (
    <div className="stack">
      {loadError && <p className="note error" role="alert">{t.errors[loadError] ?? t.errors.server}</p>}
      <form className="listing stack" onSubmit={create}>
        <h2>{m.doctors.add}</h2>
        <p className="muted" id="med-doctor-hint">{m.doctors.hint} {m.doctors.after}</p>
        <label>{m.doctors.name}
          <input className="field" autoComplete="off" required maxLength={80} aria-describedby="med-doctor-hint"
            ref={nameInput} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>{m.doctors.clinic}
          <select className="field" required value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
            <option value="">{m.doctors.choose}</option>
            {clinics?.map((c) => <option key={c.id} value={c.id}>{tr(c.name)}{c.status === 'hidden' ? ` (${m.hidden})` : ''}</option>)}
          </select>
        </label>
        {clinics?.length === 0 && <p className="note">{m.noClinics}</p>}
        {error && <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{t.errors[error] ?? t.errors.server}</p>}
        <button className="button" disabled={busy || !clinics?.length}>{m.doctors.create}</button>
      </form>
      {link && <NewLink key={link.id} link={link} />}
      {invites?.length > 0 && <h2>{m.doctors.pending}</h2>}
      {invites?.map((i) => (
        <article className="listing" key={i.id}>
          <h3 className="med-name"><bdi>{i.name}</bdi></h3>
          <span className="muted">{m.doctors.clinic}: <bdi>{tr(i.clinic_name ?? {})}</bdi> · {m.doctors.expires} {day(i.expires_at)}</span>
          <button type="button" className="outline" aria-label={`${m.doctors.withdraw}: ${i.name}`} onClick={() => withdraw(i)}>{m.doctors.withdraw}</button>
        </article>
      ))}
      <p role="status">{done && m.doctors.removed}</p>
      {doctors === null && !doctorsError && <p>{t.loading}</p>}
      {doctors?.length === 0 && <p className="note">{m.doctors.none}</p>}
      {doctors?.map((d) => <Doctor key={d.id} doctor={d} onRemoved={removed} />)}
    </div>
  )
}
