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

/** The admin's list of doctors: who may read the reports of which clinic's trips (docs/medical-reports.md). */
export default function MedicalDoctors() {
  const { t, tr } = useLang()
  const m = t.medAdmin
  const [doctors, setDoctors, doctorsError] = useList(medicalFilesApi.doctors)
  const [clinics, , clinicsError] = useList(medicalApi.adminClinics)
  const [email, setEmail] = useState('')
  const [clinicId, setClinicId] = useState('')  // chosen by hand: a wrong clinic would show a doctor other patients' files
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')  // 'added' or 'removed'
  const emailInput = useRef(null)

  async function add(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setDone('')
    try {
      const clinic = clinics.find((c) => String(c.id) === clinicId)
      const added = await medicalFilesApi.addDoctor({ email: email.trim(), clinic_id: clinic.id })
      setDoctors((list) => [...(list ?? []).filter((d) => d.id !== added.id), added])
      setEmail('')
      setClinicId('')
      setDone('added')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
      emailInput.current?.focus()
    }
  }

  function removed(doctorId) {
    setDoctors((list) => list.filter((d) => d.id !== doctorId))
    setDone('removed')
    emailInput.current?.focus()  // its card is gone
  }

  const loadError = doctorsError || clinicsError

  return (
    <div className="stack">
      {loadError && <p className="note error" role="alert">{t.errors[loadError] ?? t.errors.server}</p>}
      <form className="listing stack" onSubmit={add}>
        <h2>{m.doctors.add}</h2>
        <p className="muted" id="med-doctor-hint">{m.doctors.hint}</p>
        <label>{m.doctors.email}
          <input className="field" type="email" dir="ltr" autoComplete="off" required maxLength={254} aria-describedby="med-doctor-hint"
            ref={emailInput} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>{m.doctors.clinic}
          <select className="field" required value={clinicId} onChange={(e) => setClinicId(e.target.value)}>
            <option value="">{m.doctors.choose}</option>
            {clinics?.map((c) => <option key={c.id} value={c.id}>{tr(c.name)}{c.status === 'hidden' ? ` (${m.hidden})` : ''}</option>)}
          </select>
        </label>
        {clinics?.length === 0 && <p className="note">{m.noClinics}</p>}
        {error && <p className="note error" role="alert" tabIndex={-1} ref={focusOnMount}>{t.errors[error] ?? t.errors.server}</p>}
        <button className="button" disabled={busy || !clinics?.length}>{m.doctors.add}</button>
      </form>
      <p role="status">{done && m.doctors[done]}</p>
      {doctors === null && !doctorsError && <p>{t.loading}</p>}
      {doctors?.length === 0 && <p className="note">{m.doctors.none}</p>}
      {doctors?.map((d) => <Doctor key={d.id} doctor={d} onRemoved={removed} />)}
    </div>
  )
}
