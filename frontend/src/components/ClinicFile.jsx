// The verified clinic file: what was checked about a clinic and when, and as openly what was not.
// <ClinicFile clinicId /> for patients; <ClinicFileAdmin clinicId /> records and removes checks.
import { useEffect, useState } from 'react'
import { send } from '../api.js'
import { DEMO } from '../demo.js'
import { useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { today } from '../stayDates.js'
import { isoInDays } from '../syriaDate.js'
import { fill } from '../talkApi.js'

const id = encodeURIComponent

function useDay() {
  const { lang } = useLang()
  return (iso) => new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T00:00:00`))
}

function Line({ entry }) {
  const { t } = useLang()
  const day = useDay()
  const c = t.mc
  return (
    <li className={`clinic-check ${entry.status}`}>
      <strong>{c.items[entry.item]}</strong>
      {entry.status === 'checked' && <span dir="auto">{entry.detail}</span>}
      <span className="muted">
        {entry.status === 'checked' ? `✓ ${fill(c.checked, { date: day(entry.checked_on) })} · ${fill(c.until, { date: day(entry.expires_on) })}`
          : entry.status === 'expired' ? fill(c.expired, { date: day(entry.checked_on) }) : c.notChecked}
      </span>
    </li>
  )
}

export default function ClinicFile({ clinicId }) {
  const { t } = useLang()
  const [file, setFile] = useState(null)
  useEffect(() => {
    if (DEMO || !clinicId) return
    let stale = false
    send('GET', `/medical/clinics/${id(clinicId)}/file`).then((found) => !stale && setFile(found)).catch(() => {})
    return () => { stale = true }
  }, [clinicId])
  if (!file) return null
  return (
    <section className="clinic-file">
      <h2>{t.mc.title}</h2>
      <p className="muted">{t.mc.intro}</p>
      <ul>{file.map((entry) => <Line key={entry.item} entry={entry} />)}</ul>
    </section>
  )
}

export function ClinicFileAdmin({ clinicId }) {
  const { t } = useLang()
  const c = t.mc
  const [file, setFile] = useState(null)
  const [item, setItem] = useState('licence')
  const [form, setForm] = useState(() => ({ detail: '', evidence: '', checked_on: today(), expires_on: isoInDays(180) }))
  const [error, setError] = useState('')
  const [asked, setAsked] = useState(0)
  const url = `/admin/medical/clinics/${id(clinicId)}/checks`
  useEffect(() => { send('GET', url).then(setFile).catch((e) => setError(e.message)) }, [url, asked])
  const field = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }))
  const act = (run) => run().then(() => { setError(''); setAsked((n) => n + 1) }).catch((e) => setError(e.message))

  return (
    <div className="stack">
      <ul>
        {file?.map((entry) => (
          <div key={entry.item} className="between">
            <Line entry={entry} />
            {entry.status !== 'not_checked' && <button type="button" className="link danger" aria-label={`${c.remove}: ${c.items[entry.item]}`} onClick={() => act(() => send('DELETE', `${url}/${entry.item}`))}>{c.remove}</button>}
          </div>
        ))}
      </ul>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); act(() => send('PUT', `${url}/${item}`, form).then(() => setForm((f) => ({ ...f, detail: '', evidence: '' })))) }}>
        <h3>{c.record}</h3>
        <select className="field" aria-label={c.record} value={item} onChange={(e) => setItem(e.target.value)}>
          {Object.entries(c.items).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <label>{c.detail}<input className="field" dir="auto" required minLength={3} maxLength={300} value={form.detail} onChange={field('detail')} /></label>
        <label>{c.evidence}<input className="field" dir="auto" maxLength={1000} value={form.evidence} onChange={field('evidence')} /></label>
        <div className="two">
          <label>{c.on}<input className="field" type="date" required max={today()} value={form.checked_on} onChange={field('checked_on')} /></label>
          <label>{c.expires}<input className="field" type="date" required min={form.checked_on} value={form.expires_on} onChange={field('expires_on')} /></label>
        </div>
        {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
        <button className="button">{c.save}</button>
      </form>
    </div>
  )
}
