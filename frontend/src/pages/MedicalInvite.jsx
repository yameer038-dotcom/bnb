import { useEffect, useState } from 'react'
import { medicalFilesApi } from '../medicalFilesApi.js'
import { useUser } from '../auth.js'
import { useLang } from '../i18n/index.js'
import { signInHref } from '../signInLink.js'
import { hashParams } from '../stayDates.js'
import { fill } from '../talkApi.js'

/** #/medical-invite?token=...: the one-time link that makes the person who opens it a clinic's doctor. */
export default function MedicalInvite() {
  const { t, tr } = useLang()
  const m = t.medDoc.invite
  const { user } = useUser()
  const [token] = useState(() => hashParams().token ?? '')  // after "#", so it never reaches a server log
  const [clinic, setClinic] = useState(null)
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const say = (code) => (code === 'invite_invalid' ? m.invalid : t.errors[code] ?? t.errors.server)

  useEffect(() => {
    if (!user || !token) return
    let stale = false
    setError('')
    medicalFilesApi.readInvite(token)
      .then((r) => !stale && setClinic(r.clinic_name))
      .catch((e) => !stale && setError(e.message))
    return () => { stale = true }
  }, [user?.id, token])

  async function accept() {
    setBusy(true)
    setError('')
    try {
      setClinic((await medicalFilesApi.acceptInvite(token)).clinic_name)
      setAccepted(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const name = tr(clinic ?? {})
  return (
    <section className="narrow stack">
      <h1>{m.title}</h1>
      {!token ? <p className="note">{m.noLink}</p>
        : user === undefined ? <p>{t.loading}</p>
          : !user ? (
            <>
              <p>{m.signInFirst}</p>
              <a className="button button-link" href={signInHref()}>{m.signIn}</a>
              <a className="outline button-link" href={signInHref('signup')}>{m.signUp}</a>
            </>
          ) : accepted ? (
            <>
              <p className="note" role="status">{fill(m.done, { clinic: name })}</p>
              <a className="button button-link" href="#/medical-doctor">{m.open}</a>
            </>
          ) : (
            <>
              {error && <p className="note error" role="alert">{say(error)}</p>}
              {!clinic && !error && <p>{t.loading}</p>}
              {clinic && (
                <>
                  <h2>{fill(m.offer, { clinic: name })}</h2>
                  <p>{m.what}</p>
                  <p className="muted"><bdi>{fill(m.as, { email: user.email })}</bdi></p>
                  <button type="button" className="button" disabled={busy} onClick={accept}>{m.accept}</button>
                </>
              )}
            </>
          )}
    </section>
  )
}
