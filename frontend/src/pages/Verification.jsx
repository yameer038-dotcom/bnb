import { waDigits } from '../phone.js'
import { useEffect, useState } from 'react'
import { intlLocale } from '../intlLocale.js'
import { useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { usePointName } from '../components/ServiceParts.jsx'
import { useMeta } from '../components/ServiceRequest.jsx'
import { trustApi } from '../trustApi.js'
import { dateText, num } from '../trustFormat.js'
import { Tick } from '../components/TrustParts.jsx'
import { WhatsAppButton } from '../components/TrustParts.jsx'

// The verified tick, for hosts (#/hosting/verify and a card on Today) and for the
// admin's review (a tab on the admin page). See backend/app/features/verification.py.

const STEP_KEYS = ['phone', 'id', 'proof', 'call']
const PROOF_SLOTS = { home: ['home_proof'], car: ['car_registration', 'car_insurance', 'car_photo'], driver: ['driving_licence'], guide: ['guide_card'] }
const HOME_TYPES = ['title_deed', 'court_ruling', 'registered_lease', 'utility_bill']

export function useVerification() {
  const [state, setState] = useState(null)
  useEffect(() => { trustApi.mine().then(setState).catch(() => setState(false)) }, [])
  return [state, setState]
}

function whenText(iso, lang) {
  // Always Damascus time: the slot buttons are in Damascus time too, and the admin calls then, wherever the host is.
  return dateText(iso, lang, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Damascus' })
}

/** Status lines: waiting, needs a fix (with the reason), removed, verified. */
function StatusNote({ v }) {
  const { t, lang } = useLang()
  const vf = t.vf
  const reason = vf.reasons[v.reason] ?? v.reason
  if (v.status === 'waiting') {
    return <p className="note">{vf.waitingText}{v.call_slot && <><br />{fill(vf.callAt, { when: whenText(v.call_slot, lang) })}</>}</p>
  }
  if (v.status === 'needs_fix') return <p className="note warn" role="alert">{fill(vf.fixText, { reason })}</p>
  if (v.status === 'removed') return <p className="note error" role="alert">{fill(vf.removedText, { reason })}</p>
  if (v.status === 'verified' && v.expires_at) return <p className="note">{fill(vf.verifiedText, { date: dateText(v.expires_at, lang, { day: 'numeric', month: 'long', year: 'numeric' }) })}</p>
  return null
}

/** The Today card: "Get your verified tick", until the host has it. */
export function VerifyCard() {
  const { t, lang } = useLang()
  const [v] = useVerification()
  if (!v || (v.status === 'verified' && v.reason !== 'expired')) return null
  const vf = t.vf
  const home = v.offers.includes('home')
  const next = STEP_KEYS.find((k) => !v.steps[k])
  const editable = ['not_started', 'needs_fix'].includes(v.status)
  return (
    <section className="dash-card verify-card">
      <div className="verify-head">
        <h2>{vf.getTick}</h2>
        {v.status !== 'not_started' && <span className={`dash-chip ${v.status === 'waiting' ? 'blue' : 'amber'}`}>{vf.status[v.status]}</span>}
      </div>
      <p className="muted-line">{fill(home ? vf.progressHome : vf.progressOther, { done: num(v.done, lang) })}</p>
      <div className="verify-bar" role="progressbar" aria-valuemin="0" aria-valuemax="4" aria-valuenow={v.done}><i style={{ width: `${(v.done / 4) * 100}%` }} /></div>
      <ol className="verify-steps">
        {STEP_KEYS.map((k, i) => (
          <li key={k} className={v.steps[k] ? 'done' : k === next ? 'next' : ''}>
            <span className="verify-dot" aria-hidden="true">{v.steps[k] ? '✓' : num(i + 1, lang)}</span>
            <span>{k === 'proof' && !home ? vf.steps.proofOther : vf.steps[k]}</span>
          </li>
        ))}
      </ol>
      <StatusNote v={v} />
      {editable && <a className="pill primary" href="#/hosting/verify">{next === 'call' ? vf.pickTime : vf.continue}</a>}
    </section>
  )
}

function Upload({ slot, have, disabled, why, onDone }) {
  const { t } = useLang()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    setError('')
    try {
      onDone(await trustApi.upload(slot, file))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={`upload-slot${have ? ' have' : ''}`}>
      <span className="upload-name">{have && <Tick size={18} />}{t.vf.slots[slot]}</span>
      <label className={`pill upload${have ? '' : ' primary'}${disabled || busy ? ' disabled' : ''}`}>
        {busy ? t.loading : have ? t.vf.replace : t.vf.upload}
        {/* Not `hidden`: a hidden input cannot be reached with the keyboard. It lies, transparent, over its label (.upload). */}
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture={slot === 'selfie' ? 'user' : undefined} aria-label={`${t.vf.slots[slot]}: ${have ? t.vf.replace : t.vf.upload}`} disabled={disabled || busy} onChange={pick} />
      </label>
      {disabled && why && <span className="muted">{why}</span>}
      {error && <span className="note error" role="alert">{t.errors[error] ?? t.errors.server}</span>}
    </div>
  )
}

/** #/hosting/verify: the 4 steps, then send. */
export default function Verification() {
  const { t, lang } = useLang()
  const [v, setV] = useVerification()
  const [slots, setSlots] = useState(null)
  const [day, setDay] = useState(null)
  const [error, setError] = useState('')
  const vf = t.vf
  useEffect(() => {
    if (v?.call_needed && !slots) trustApi.slots().then((list) => { setSlots(list); setDay(list[0]?.slice(0, 10)) }).catch(() => setSlots([]))
  }, [v?.call_needed])

  if (v === null) return <p>{t.loading}</p>
  if (v === false) return <p className="note error">{t.errors.server}</p>
  const editable = ['not_started', 'needs_fix'].includes(v.status)
  const have = new Set(v.have)
  const run = async (call, reloadSlots) => {
    setError('')
    try { setV(await call()) } catch (e) {
      setError(e.message)
      if (reloadSlots) trustApi.slots().then((list) => setSlots(list)).catch(() => {}) // the list was out of date
    }
  }
  const days = slots ? [...new Set(slots.map((s) => s.slice(0, 10)))] : []
  const home = v.offers.includes('home')
  const done = (k) => v.steps[k]

  return (
    <div className="dash narrow verify-page">
      <a className="back" href="#/hosting">{t.hd.nav.today}</a>
      <h1 className="dash-hello">{vf.title}</h1>
      <p className="dash-sub">{vf.intro}</p>
      <StatusNote v={v} />
      {editable && !v.consent && (
        <label className="check note">
          <input type="checkbox" checked={false} onChange={(e) => e.target.checked && run(() => trustApi.consent())} />
          <span>{t.legal.consentId} <a href="#/privacy" target="_blank" rel="noreferrer">{t.legal.footerPrivacy}</a></span>
        </label>
      )}

      <ol className="verify-flow">
        <li className={done('phone') ? 'done' : ''}>
          <h2><span className="verify-dot">{done('phone') ? '✓' : num(1, lang)}</span>{vf.steps.phone}</h2>
          {done('phone') ? <p className="muted-line">{vf.phoneDone}</p> : (
            <><p>{vf.phoneHelp}</p><a className="pill primary" href="#/account">{vf.phoneButton}</a></>
          )}
        </li>
        <li className={done('id') ? 'done' : ''}>
          <h2><span className="verify-dot">{done('id') ? '✓' : num(2, lang)}</span>{vf.steps.id}</h2>
          <p>{vf.idHelp}</p>
          {['id_front', 'id_back', 'selfie'].map((s) => <Upload key={s} slot={s} have={have.has(s)} disabled={!editable || !v.consent} why={editable ? vf.needConsent : null} onDone={setV} />)}
        </li>
        <li className={done('proof') ? 'done' : ''}>
          <h2><span className="verify-dot">{done('proof') ? '✓' : num(3, lang)}</span>{home ? vf.steps.proof : vf.steps.proofOther}</h2>
          {home && (
            <fieldset className="proof-types">
              <legend>{vf.proofHelpHome}</legend>
              {HOME_TYPES.map((type) => (
                <label key={type} className="rule-choice">
                  <input type="radio" name="proof" disabled={!editable} checked={v.home_proof_type === type} onChange={() => run(() => trustApi.proofType(type))} />
                  <span>{vf.proofTypes[type]}</span>
                </label>
              ))}
            </fieldset>
          )}
          {v.offers.flatMap((o) => PROOF_SLOTS[o]).map((s) => <Upload key={s} slot={s} have={have.has(s)} disabled={!editable || !v.consent} why={editable ? vf.needConsent : null} onDone={setV} />)}
        </li>
        <li className={done('call') ? 'done' : ''}>
          <h2><span className="verify-dot">{done('call') && v.call_needed ? '✓' : num(4, lang)}</span>{vf.steps.call}</h2>
          {!v.call_needed ? <p className="muted-line">{vf.noCall}</p> : (
            <>
              <p>{home ? vf.callHelpHome : vf.callHelp}</p>
              {v.call_slot && <p className="note">{fill(vf.callAt, { when: whenText(v.call_slot, lang) })}</p>}
              {editable && slots && (
                <>
                  <div className="dash-tabs" role="tablist" aria-label={vf.pickTime}>
                    {days.map((d) => (
                      <button key={d} type="button" role="tab" aria-selected={day === d} className={day === d ? 'on' : ''} onClick={() => setDay(d)}>
                        {dateText(d, lang, { weekday: 'short', day: 'numeric', month: 'short' })}
                      </button>
                    ))}
                  </div>
                  <div className="slot-grid">
                    {slots.filter((s) => s.slice(0, 10) === day).map((s) => (
                      <button key={s} type="button" className={`slot${v.call_slot && new Date(v.call_slot).getTime() === new Date(s).getTime() ? ' on' : ''}`}
                        onClick={() => run(() => trustApi.pickCall(s), true)}>
                        {new Intl.DateTimeFormat(intlLocale(lang), { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Damascus' }).format(new Date(s))}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </li>
      </ol>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {editable && (
        <>
          <button type="button" className="pill primary verify-send" disabled={v.done < 4} onClick={() => run(trustApi.send)}>{vf.send}</button>
          {v.done < 4 && <p className="muted-line">{fill(vf.sendNeeds, { n: 4 - v.done })}</p>}
        </>
      )}
      <p className="muted-line">{vf.privacy}</p>
    </div>
  )
}

// ---- the admin's review ----

const CHECKS = ['name_matches', 'face_matches', 'proof_matches', 'call_done']
const PHOTO_ORDER = ['id_front', 'selfie', 'id_back', 'home_proof', 'car_registration', 'car_insurance', 'car_photo', 'driving_licence', 'guide_card']

function AdminDetail({ userId, onDecided }) {
  const { t, lang } = useLang()
  const a = t.vf.admin
  const point = usePointName(useMeta())  // the city's name, not its key (E2E-23)
  const [d, setD] = useState(null)
  const [checked, setChecked] = useState([])
  const [licensed, setLicensed] = useState(false)
  const [reason, setReason] = useState('')
  const [removeWhy, setRemoveWhy] = useState('fake_photos')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setD(null)
    setChecked([])
    setReason('')
    setResult(null)
    trustApi.detail(userId).then(setD).catch((e) => setError(e.message))
  }, [userId])
  if (!d) return error ? <p className="note error">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>

  const needsCall = d.offers.some((o) => ['home', 'driver', 'guide'].includes(o))
  const required = CHECKS.filter((c) => c !== 'call_done' || needsCall)
  const complete = required.every((c) => checked.includes(c))
  const first = d.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()

  async function decide(action) {
    setError('')
    try {
      const out = await trustApi.decide(userId, { action, reason, checked, licensed_guide: licensed })
      setD(out)
      setResult({ action, reason })
      onDecided()
    } catch (e) {
      setError(e.message)
    }
  }
  async function reopen() {
    setError('')
    try {
      setD(await trustApi.reopen(userId))
      onDecided()
    } catch (e) {
      setError(e.message)
    }
  }
  async function remove() {
    const why = removeWhy === 'other' ? reason : `${a.removeReasons[removeWhy]}${reason ? `: ${reason}` : ''}`
    setError('')
    try {
      const out = await trustApi.remove(userId, why)
      setResult({ action: 'remove', reason: why, ...out })
      onDecided()
    } catch (e) {
      setError(e.message)
    }
  }
  const hostDigits = waDigits(d.phone)

  return (
    <div className="verify-detail">
      <h2>{first}{d.listing && <span className="muted-line"> · <bdi className="wrap">{d.listing}</bdi>{d.city ? `, ${point(d.city)}` : ''}</span>}</h2>
      <p className="muted-line">{d.email} · <bdi dir="ltr">{d.phone}</bdi> · {d.offers.map((o) => a.offers[o]).join(', ')}</p>
      {d.call_slot && <p className="note">{fill(t.vf.callAt, { when: whenText(d.call_slot, lang) })}</p>}
      {Object.keys(d.files).length === 0 ? <p className="muted-line">{a.noPhotos}</p> : (
        <div className="id-photos">
          {PHOTO_ORDER.filter((s) => d.files[s]).map((s) => (
            <figure key={s}>
              <a href={d.files[s]} target="_blank" rel="noreferrer"><img src={d.files[s]} alt={t.vf.slots[s]} /></a>
              <figcaption>{t.vf.slots[s]}{s === 'home_proof' && d.home_proof_type ? ` · ${t.vf.proofTypes[d.home_proof_type]}` : ''}</figcaption>
            </figure>
          ))}
        </div>
      )}
      {d.status === 'waiting' && (
        <>
          <fieldset className="checklist">
            {required.map((c) => (
              <label key={c} className="check">
                <input type="checkbox" checked={checked.includes(c)} onChange={(e) => setChecked((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))} />
                {a.checklist[c]}
              </label>
            ))}
            {d.offers.includes('guide') && (
              <label className="check"><input type="checkbox" checked={licensed} onChange={(e) => setLicensed(e.target.checked)} />{a.licensedGuide}</label>
            )}
          </fieldset>
          <label>{a.reason}<textarea className="field" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          <div className="dash-actions">
            <button type="button" className="pill primary" disabled={!complete} onClick={() => decide('approve')}>{a.approve}</button>
            <button type="button" className="pill" disabled={!reason.trim()} onClick={() => decide('fix')}>{a.fix}</button>
            <button type="button" className="pill danger-pill" disabled={!reason.trim()} onClick={() => decide('reject')}>{a.reject}</button>
          </div>
        </>
      )}
      {d.status === 'removed' && !result && (
        <button type="button" className="pill" onClick={reopen}>{a.reopen}</button>
      )}
      {d.status === 'verified' && !result && (
        <div className="remove-tick">
          <label>{a.removeTick}
            <select className="field" value={removeWhy} onChange={(e) => setRemoveWhy(e.target.value)}>
              {Object.entries(a.removeReasons).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <textarea className="field" rows={2} maxLength={400} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={a.reason} />
          <button type="button" className="pill danger-pill" disabled={removeWhy === 'other' && reason.trim().length < 3} onClick={remove}>{a.removeTick}</button>
        </div>
      )}
      {result && (
        <div className="note" role="status">
          <p>{a.decided}</p>
          {result.reason && hostDigits && (
            <WhatsAppButton digits={hostDigits} text={fill(a.hostMsg, { name: first, reason: result.reason })}>{a.tellHost}</WhatsAppButton>
          )}
          {result.action === 'remove' && (
            <>
              <p>{fill(a.removed, { n: result.offline.length })}</p>
              <ul className="guests-to-tell">
                {result.guests.map((g) => (
                  <li key={g.reference}>
                    <bdi>{g.name}</bdi> · <bdi>{g.listing}</bdi> · {g.check_in}{' '}
                    {waDigits(g.phone) && <WhatsAppButton digits={waDigits(g.phone)} text={fill(a.guestMsg, { name: g.name, listing: g.listing, date: g.check_in })}>{a.tellGuest}</WhatsAppButton>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {d.history.length > 0 && (
        <details className="history">
          <summary>{a.history}</summary>
          <ul>{d.history.map((h, i) => <li key={i}>{h.at.slice(0, 10)} · {a.actions?.[h.action] ?? h.action}{h.by_name ? ` · ${h.by_name}` : ''}{h.reason ? ` · ${h.reason}` : ''}</li>)}</ul>
        </details>
      )}
    </div>
  )
}

/** The admin's tab: "Waiting for you (n)", the verified hosts, and one application at a time. */
export function VerifyAdmin() {
  const { t, lang } = useLang()
  const a = t.vf.admin
  const [queue, setQueue] = useState(null)
  const [verified, setVerified] = useState([])
  const [removed, setRemoved] = useState([])
  const [open, setOpen] = useState(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const load = () => {
    setLoadFailed(false)
    trustApi.queue().then((q) => { setQueue(q); setOpen((o) => o ?? q[0]?.user_id ?? null) }).catch(() => { setLoadFailed(true); setQueue([]) })
    trustApi.verified().then(setVerified).catch(() => {})
    trustApi.removed().then(setRemoved).catch(() => {})
  }
  useEffect(load, [])
  if (!queue) return <p>{t.loading}</p>
  const ago = (iso) => (iso ? dateText(iso, lang, { day: 'numeric', month: 'short' }) : '')
  const item = (x) => (
    <button key={x.user_id} type="button" className={`queue-item${open === x.user_id ? ' on' : ''}`} onClick={() => setOpen(x.user_id)}>
      <strong>{x.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()}</strong> · <bdi className="wrap">{x.listing ?? x.offers.map((o) => a.offers[o]).join(', ')}</bdi>
      <span className="muted-line">{x.status === 'waiting' ? fill(a.sent, { when: ago(x.sent_at) }) : t.vf.status[x.status]}</span>
    </button>
  )
  return (
    <div className="verify-admin">
      <div className="verify-queue">
        <h2>{fill(a.queue, { n: queue.length })}</h2>
        {loadFailed && <p className="note error" role="alert">{t.errors.server}</p>}
        {queue.length === 0 && !loadFailed && <p className="muted-line">{a.nothing}</p>}
        {queue.map(item)}
        <h2>{a.verifiedList}</h2>
        {verified.map(item)}
        {removed.length > 0 && <h2>{a.removedList}</h2>}
        {removed.map(item)}
      </div>
      {open && <AdminDetail key={open} userId={open} onDecided={load} />}
    </div>
  )
}
