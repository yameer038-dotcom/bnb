import { useState } from 'react'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { hashParams } from '../stayDates.js'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import BackLink from '../components/BackLink.jsx'

/** Sign up starts here: book, or host and offer services. Each leads to its own side of the app. */
/** "?next=...&why=..." from the current address, to carry over when the person switches between Sign in and Sign up (FE3-09). */
function keptQuery() {
  const { next, why } = hashParams()
  const keep = new URLSearchParams()
  if (next) keep.set('next', next)
  if (why) keep.set('why', why)
  return keep.toString()
}

function ChooseSide() {
  const { t } = useLang()
  const keep = keptQuery()
  return (
    <section className="narrow stack choose-side">
      <BackLink />
      <h1>{t.hm.chooseTitle}</h1>
      <p className="muted">{t.hm.chooseIntro}</p>
      {[['guest', 'search'], ['host', 'home']].map(([role, icon]) => (
        <a key={role} className={`side-card ${role}`} href={`#/signup?as=${role}${keep ? `&${keep}` : ''}`}>
          <span className="service-icon"><ServiceIcon name={icon} size={34} /></span>
          <span className="stack-tight">
            <strong>{t.hm[role].title}</strong>
            <span className="muted">{t.hm[role].about}</span>
          </span>
        </a>
      ))}
      <p className="muted">{t.haveAccount} <a href={`#/signin${keep ? `?${keep}` : ''}`}>{t.signIn}</a></p>
    </section>
  )
}

/** Sign in, or create an account when mode is "signup" (after choosing a side: #/signup?as=guest|host). */
export default function Account({ mode }) {
  const { t } = useLang()
  const { setUser } = useUser()
  const signup = mode === 'signup'
  const as = hashParams().as
  const role = as === 'host' ? 'host' : 'guest'
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [accepted, setAccepted] = useState(false)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  async function submit(event) {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      const user = signup ? await api.signup({ ...form, role, accept_terms: accepted }) : await api.login({ email: form.email, password: form.password })
      setUser(user)
      const back = hashParams().next  // a page inside the app, e.g. the booking the guest came from
      window.location.hash = back?.startsWith('#/') ? back : user.role === 'host' ? '#/hosting' : user.role === 'admin' ? '#/' : '#/welcome'  // a traveller picks Travel or Medical tourism
    } catch (e) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  if (signup && as !== 'guest' && as !== 'host') return <ChooseSide />

  return (
    <form className="narrow stack" onSubmit={submit}>
      <BackLink />
      <h1>{signup ? t.signUp : t.signIn}</h1>
      {hashParams().why === 'save' && <p className="note" role="status">{t.signInToSave}</p>}
      {signup && (
        <p className="side-chosen">
          <span className="muted">{t.hm.creatingAs}</span> <strong>{t.hm[role].title}</strong> <a href={`#/signup${keptQuery() ? `?${keptQuery()}` : ''}`}>{t.hm.change}</a>
        </p>
      )}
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
        <label className="check">
          <input type="checkbox" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>{t.legal.acceptPrefix} <a href="#/terms" target="_blank" rel="noreferrer">{t.legal.acceptTerms}</a> {t.legal.acceptAnd} <a href="#/privacy" target="_blank" rel="noreferrer">{t.legal.acceptPrivacy}</a></span>
        </label>
      )}
      {!signup && <a href="#/forgot">{t.forgotLink}</a>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <button className="button" disabled={sending}>{signup ? t.signUp : t.signIn}</button>
      <p className="muted">
        {signup ? t.haveAccount : t.noAccount}{' '}
        <a href={`${signup ? '#/signin' : '#/signup'}${keptQuery() ? `?${keptQuery()}` : ''}`}>{signup ? t.signIn : t.signUp}</a>
      </p>
    </form>
  )
}
