import { useState } from 'react'
import { onlyDigits } from '../digits.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import BackLink from '../components/BackLink.jsx'

/** #/forgot: ask for a reset code by email, then set a new password with it. */
export default function ForgotPassword() {
  const { t } = useLang()
  const { setUser } = useUser()
  const [step, setStep] = useState('email') // email, code, done
  const [form, setForm] = useState({ email: '', code: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const update = (field) => (e) => setForm({ ...form, [field]: field === 'code' ? onlyDigits(e.target.value) : e.target.value })

  async function run(event, action) {
    event.preventDefault()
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

  const ask = (event) => run(event, async () => {
    await api.forgotPassword(form.email)
    setStep('code')
  })
  const reset = (event) => run(event, async () => {
    await api.resetPassword(form)
    setUser(null) // every session was ended
    setStep('done')
  })

  const errorNote = error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>

  if (step === 'done') {
    return (
      <section className="narrow stack">
        <BackLink />
        <h1>{t.forgotTitle}</h1>
        <p className="note" role="status">{t.resetDone}</p>
        <a className="button" href="#/signin">{t.signIn}</a>
      </section>
    )
  }

  return step === 'email' ? (
    <form className="narrow stack" onSubmit={ask}>
      <BackLink />
      <h1>{t.forgotTitle}</h1>
      <p className="muted">{t.forgotIntro}</p>
      <label>{t.email}
        <input className="field" type="email" required autoComplete="email" dir="ltr" value={form.email} onChange={update('email')} />
      </label>
      {errorNote}
      <button className="button" disabled={busy}>{t.sendResetCode}</button>
      <a href="#/signin">{t.signIn}</a>
    </form>
  ) : (
    <form className="narrow stack" onSubmit={reset}>
      <BackLink />
      <h1>{t.forgotTitle}</h1>
      <p className="note" role="status">{t.resetSent}</p>
      <label>{t.codeLabel}
        <input className="field code-field" inputMode="numeric" autoComplete="one-time-code" dir="ltr" required
          pattern="[0-9]{6}" maxLength={6} value={form.code} onChange={update('code')} />
      </label>
      <label>{t.newPassword}
        <input className="field" type="password" required minLength={8} maxLength={200} autoComplete="new-password"
          value={form.password} onChange={update('password')} aria-describedby="new-password-hint" />
        <span id="new-password-hint" className="muted">{t.passwordHint}</span>
      </label>
      {errorNote}
      <button className="button" disabled={busy}>{t.setPassword}</button>
      <button type="button" className="link-button" onClick={() => { setStep('email'); setError('') }}>{t.otherEmail}</button>
    </form>
  )
}
