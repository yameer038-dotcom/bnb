import { useState } from 'react'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'

/** Sign in, or create an account when mode is "signup". */
export default function Account({ mode }) {
  const { t } = useLang()
  const { setUser } = useUser()
  const signup = mode === 'signup'
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'guest' })
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  async function submit(event) {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      const user = signup ? await api.signup(form) : await api.login({ email: form.email, password: form.password })
      setUser(user)
      window.location.hash = user.role === 'host' ? '#/host' : '#/'
    } catch (e) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="narrow stack" onSubmit={submit}>
      <h1>{signup ? t.signUp : t.signIn}</h1>
      {signup && (
        <label>{t.yourName}
          <input className="field" required maxLength={80} autoComplete="name" value={form.name} onChange={update('name')} />
        </label>
      )}
      <label>{t.email}
        <input className="field" type="email" required autoComplete="email" dir="ltr" value={form.email} onChange={update('email')} />
      </label>
      <label>{t.password}
        <input
          className="field"
          type="password"
          required
          minLength={signup ? 8 : undefined}
          autoComplete={signup ? 'new-password' : 'current-password'}
          value={form.password}
          onChange={update('password')}
          aria-describedby={signup ? 'password-hint' : undefined}
        />
        {signup && <span id="password-hint" className="muted">{t.passwordHint}</span>}
      </label>
      {signup && (
        <fieldset>
          <legend>{t.roleQuestion}</legend>
          <div className="two">
            {['guest', 'host'].map((role) => (
              <button type="button" key={role} className="pay" aria-pressed={form.role === role} onClick={() => setForm({ ...form, role })}>
                {role === 'guest' ? t.roleGuest : t.roleHost}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {!signup && <a href="#/forgot">{t.forgotLink}</a>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <button className="button" disabled={sending}>{signup ? t.signUp : t.signIn}</button>
      <p className="muted">
        {signup ? t.haveAccount : t.noAccount}{' '}
        <a href={signup ? '#/signin' : '#/signup'}>{signup ? t.signIn : t.signUp}</a>
      </p>
    </form>
  )
}
