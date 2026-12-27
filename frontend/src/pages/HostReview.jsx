import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { LANGUAGES, money, useLang } from '../i18n/index.js'
import { Card } from '../components/Card.jsx'
import Cover from '../components/Cover.jsx'
import { trustApi } from '../trustApi.js'

export default function HostReview({ placeId }) {
  const { t, tr } = useLang()
  const [place, setPlace] = useState(null)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  const [trust, setTrust] = useState(null) // phone and tick: publishing needs both, so the list shows them too

  useEffect(() => {
    api.hostPlace(placeId).then(setPlace).catch((e) => setError(e.message))
    trustApi.mine().then(setTrust).catch(() => setTrust(null))
  }, [placeId])

  if (!place) return error ? <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p> : <p>{t.loading}</p>

  const checks = [
    [t.checkName, Object.values(place.name).some(Boolean)],
    [t.checkPlace, Boolean(place.type && place.city)],
    [t.checkPrice, Boolean(place.price)],
    ...(trust ? [
      [t.checkPhone, trust.steps.phone, '#/account', t.fixPhone],
      [t.checkTick, trust.status === 'verified', '#/hosting/verify', t.fixTick],
    ] : []),
  ]
  const missing = Object.entries(LANGUAGES).filter(([code]) => !place.name[code]).map(([, { label }]) => label)

  async function publish() {
    setSending(true)
    setError('')
    try {
      setPlace(await api.publishPlace(place.id))
    } catch (e) {
      setError(e.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="narrow stack">
      <a className="back" href={`#/host/edit/${place.id}`}>{t.editDetails}</a>
      <span className="muted">{t.stepReview}</span>
      <h1>{t.reviewTitle}</h1>
      <Card className="stack">
        <Cover place={place} area={false} full />
        <span className="between">
          <strong>{tr(place.name) || t.untitled}</strong>
          {place.price && <span><strong>{money(place.price)}</strong> <span className="muted">{t.night}</span></span>}
        </span>
        <span className="muted">{tr(place.where)} · {t.guests}: {place.max_guests} · {t.bedrooms}: {place.bedrooms}</span>
      </Card>
      <h2>{t.beforePublish}</h2>
      <ul className="checklist">
        {checks.map(([label, ok, href, fix]) => (
          <li key={label} className={ok ? 'ok' : 'todo'}>{label}{!ok && href && <> · <a href={href}>{fix}</a></>}</li>
        ))}
        <li className={place.photos.length ? 'ok' : 'todo'}>{t.checkPhotos}</li>
        {missing.length > 0 && <li className="todo">{t.missingText} {missing.join(', ')}</li>}
      </ul>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {error === 'phone_not_verified' && <a href="#/account">{t.verifyPhoneLink}</a>}
      {place.status === 'live' ? (
        <>
          <p className="note" role="status">{t.published}</p>
          <a className="button" href="#/host">{t.yourListings}</a>
        </>
      ) : (
        <div className="two">
          <a className="outline" href="#/host">{t.saveDraft}</a>
          <button type="button" className="button" disabled={sending || !checks.every(([, ok]) => ok)} onClick={publish}>{t.publish}</button>
        </div>
      )}
    </section>
  )
}
