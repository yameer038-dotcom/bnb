import { useEffect, useState } from 'react'
import { onlyDigits } from '../digits.js'
import { api } from '../api.js'
import { DEMO } from '../demo.js'
import { clearPrivateData } from '../privacy.js'
import { intlLocale } from '../intlLocale.js'
import { useLang } from '../i18n/index.js'
import BackLink from '../components/BackLink.jsx'

/** #/account: name, email, and adding and verifying a phone number. */
export default function AccountSettings() {
  const { t } = useLang()
  const [account, setAccount] = useState(null)
  const [phone, setPhone] = useState('')
  const [channel, setChannel] = useState('whatsapp')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.account().then((a) => { setAccount(a); setPhone(a.phone ?? '') }).catch((e) => setError(e.message))
  }, [])

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const savePhone = (event) => {
    event.preventDefault()
    run(async () => {
      const updated = await api.setPhone(phone)
      if (updated.phone !== account.phone) setSent(false)
      setAccount(updated)
      setPhone(updated.phone)
    })
  }
  const sendCode = () => run(async () => { await api.sendPhoneCode(channel); setSent(true); setCode('') })
  const verify = (event) => {
    event.preventDefault()
    run(async () => { setAccount(await api.verifyPhone(code)); setSent(false) })
  }

  const errorNote = error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  if (!account) return error ? <div className="narrow">{errorNote}</div> : <p>{t.loading}</p>

  return (
    <section className="narrow stack account-page">
      <BackLink />
      <h1>{t.accountTitle}</h1>
      <dl className="account-facts">
        <dt>{t.nameLabel}</dt>
        <dd><bdi>{account.name}</bdi></dd>
        <dt>{t.email}</dt>
        <dd dir="ltr">{account.email}</dd>
      </dl>

      <h2>{t.phoneTitle}</h2>
      <p className="muted">{t.phoneWhy}</p>
      <p>
        {account.phone ? <span dir="ltr">{account.phone}</span> : t.noPhoneYet}{' '}
        {account.phone && (
          <span className={`status ${account.phone_verified ? 'accepted' : 'pending'}`}>
            {account.phone_verified ? t.phoneVerified : t.phoneNotVerified}
          </span>
        )}
      </p>

      <form className="stack" onSubmit={savePhone}>
        <label>{t.phoneLabel}
          <input className="field" type="tel" dir="ltr" required maxLength={40} autoComplete="tel"
            value={phone} onChange={(e) => setPhone(e.target.value)} aria-describedby="phone-hint" />
          <span id="phone-hint" className="muted">{t.phoneHint}</span>
        </label>
        <button className="outline" disabled={busy}>{t.savePhone}</button>
      </form>

      {account.phone && !account.phone_verified && (
        <div className="stack">
          <fieldset>
            <legend>{t.sendBy}</legend>
            <div className="two">
              {['whatsapp', 'sms'].map((c) => (
                <button type="button" key={c} className="pay" aria-pressed={channel === c} onClick={() => setChannel(c)}>
                  {t[`channel_${c}`]}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" className={sent ? 'outline' : 'button'} disabled={busy} onClick={sendCode}>
            {sent ? t.sendAgain : t.sendCode}
          </button>
          {sent && (
            <form className="stack" onSubmit={verify}>
              <p className="note" role="status">{t.codeSent}</p>
              <label>{t.codeLabel}
                <input className="field code-field" inputMode="numeric" autoComplete="one-time-code" dir="ltr"
                  required pattern="[0-9]{6}" maxLength={6} value={code}
                  onChange={(e) => setCode(onlyDigits(e.target.value))} />
              </label>
              <button className="button" disabled={busy}>{t.verify}</button>
            </form>
          )}
        </div>
      )}
      {account.phone_verified && <p className="note" role="status">{t.phoneDone}</p>}
      {errorNote}
      {!DEMO && <DataControls onEmail={(email) => setAccount((a) => ({ ...a, email }))} />}
    </section>
  )
}

/** Change the password, download my data, delete my account (LEGAL-02). Not in the static demo. */
function DataControls({ onEmail }) {
  const { t, lang } = useLang()
  const [form, setForm] = useState({ old: '', next: '' })
  const [done, setDone] = useState(false)
  const [emailForm, setEmailForm] = useState({ email: '', password: '' })
  const [emailDone, setEmailDone] = useState(false)
  const [sessions, setSessions] = useState(null)
  const loadSessions = () => api.sessions().then(setSessions).catch(() => setSessions([]))
  useEffect(() => { loadSessions() }, [])
  // One error per form, printed under its own button (FE3-06): a wrong password used to show its message at the very bottom.
  const [errors, setErrors] = useState({})
  const setError = (form, code) => setErrors((e) => ({ ...e, [form]: code }))
  const [asking, setAsking] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const note = (form) => errors[form] && <p className="note error" role="alert">{t.errors[errors[form]] ?? t.errors.server}</p>

  async function changePassword(event) {
    event.preventDefault()
    setBusy(true)
    setError('password', '')
    setDone(false)
    try {
      await api.changePassword(form.old, form.next)
      setForm({ old: '', next: '' })
      setDone(true)
    } catch (e) {
      setError('password', e.message)
    } finally {
      setBusy(false)
    }
  }

  async function changeEmail(event) {
    event.preventDefault()
    setBusy(true)
    setError('email', '')
    setEmailDone(false)
    try {
      const changed = await api.changeEmail(emailForm.password, emailForm.email)
      setEmailForm({ email: '', password: '' })
      setEmailDone(true)
      if (changed?.email) onEmail?.(changed.email)  // the address at the top of the page changes too
      loadSessions()
    } catch (e) {
      setError('email', e.message)
    } finally {
      setBusy(false)
    }
  }

  async function endSession(id) {
    setError('sessions', '')
    try {
      if (id) await api.endSession(id)
      else await api.endOtherSessions()
      loadSessions()
    } catch (e) {
      setError('sessions', e.message)
    }
  }

  async function deleteAccount(event) {
    event.preventDefault()
    setBusy(true)
    setError('delete', '')
    try {
      await api.deleteAccount(password)
      clearPrivateData()
      window.location.hash = '#/'
      window.location.reload()
    } catch (e) {
      setError('delete', e.message)
      setBusy(false)
    }
  }

  return (
    <>
      <h2>{t.acctEmailTitle}</h2>
      <form className="stack" onSubmit={changeEmail}>
        <label>{t.acctNewEmail}
          <input className="field" type="email" required dir="ltr" autoComplete="email" maxLength={254} value={emailForm.email} onChange={(e) => setEmailForm({ ...emailForm, email: e.target.value })} />
        </label>
        <label>{t.acctEmailPassword}
          <input className="field" type="password" required autoComplete="current-password" maxLength={200} value={emailForm.password} onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })} />
        </label>
        <button className="outline" disabled={busy}>{t.acctEmailButton}</button>
        {emailDone && <p className="note" role="status">{t.acctEmailDone}</p>}
        {note('email')}
      </form>

      <h2>{t.acctPasswordTitle}</h2>
      <form className="stack" onSubmit={changePassword}>
        <label>{t.acctOldPassword}
          <input className="field" type="password" required autoComplete="current-password" maxLength={200} value={form.old} onChange={(e) => setForm({ ...form, old: e.target.value })} />
        </label>
        <label>{t.acctNewPassword}
          <input className="field" type="password" required minLength={8} maxLength={200} autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
        </label>
        <button className="outline" disabled={busy}>{t.acctPasswordButton}</button>
        {done && <p className="note" role="status">{t.acctPasswordDone}</p>}
        {note('password')}
      </form>

      <h2>{t.acctSessionsTitle}</h2>
      <p className="muted">{t.acctSessionsText}</p>
      {sessions?.map((s) => (
        <div key={s.id} className="between">
          <span>{s.current ? <strong>{t.acctThisBrowser}</strong> : t.acctOtherBrowser} <span className="muted">· {new Date(s.started_at).toLocaleDateString(intlLocale(lang))}</span></span>
          {!s.current && <button type="button" className="link danger" onClick={() => endSession(s.id)}>{t.acctSignOutThere}</button>}
        </div>
      ))}
      {sessions?.some((s) => !s.current) && <button type="button" className="outline" onClick={() => endSession(null)}>{t.acctSignOutOthers}</button>}
      {note('sessions')}

      <h2>{t.acctDataTitle}</h2>
      <p className="muted">{t.acctDataText}</p>
      <a className="outline button-link" href="/api/account/export" download>{t.acctDataButton}</a>

      <h2>{t.acctDeleteTitle}</h2>
      <p className="muted">{t.acctDeleteText}</p>
      {!asking ? (
        <button type="button" className="link danger" onClick={() => setAsking(true)}>{t.acctDeleteAsk}</button>
      ) : (
        <form className="stack" onSubmit={deleteAccount}>
          <label>{t.acctDeletePassword}
            <input className="field" type="password" required autoComplete="current-password" maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="button danger-button" disabled={busy}>{t.acctDeleteConfirm}</button>
          {note('delete')}
        </form>
      )}
    </>
  )
}

