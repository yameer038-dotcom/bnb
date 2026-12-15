import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import Cover from '../components/Cover.jsx'
import SaveButton from '../components/SaveButton.jsx'
import { FamiliesBadge } from '../components/PowerWater.jsx'
import BackLink from '../components/BackLink.jsx'

/** The signed-in user's saved places. Unsaving keeps a place here until the page is left. */
export default function Saved() {
  const { t, tr } = useLang()
  const [places, setPlaces] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.saved().then(setPlaces).catch((e) => setError(e.message))
  }, [])

  if (error) return <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  if (!places) return <p>{t.loading}</p>

  return (
    <section className="saved-page">
      <BackLink />
      <h1>{t.savedTitle}</h1>
      {places.length === 0 ? (
        <p className="muted">{t.savedEmpty}</p>
      ) : (
        <ul className="saved-grid">
          {places.map((p) => (
            <li key={p.id} className="saved-card">
              <div className="saved-photo">
                <a href={`#/place/${p.id}`} tabIndex={-1} aria-hidden="true"><Cover place={p} tag /></a>
                <SaveButton placeId={p.id} name={tr(p.name)} />
              </div>
              <a className="saved-title" href={`#/place/${p.id}`}>{tr(p.name)}</a>
              <span className="muted">{tr(p.where)}</span>
              <FamiliesBadge place={p} />
              {p.price != null && <span><strong>{money(p.price)}</strong> {t.night}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
