import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import Cover from '../components/Cover.jsx'
import BackLink from '../components/BackLink.jsx'

export default function HostListings() {
  const { t, tr } = useLang()
  const [places, setPlaces] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.hostPlaces().then(setPlaces).catch((e) => setError(e.message))
  }, [])

  return (
    <section className="narrow stack">
      <BackLink />
      <h1>{t.yourListings}</h1>
      <div className="two">
        <a className="outline" href="#/host/requests">{t.requests}</a>
        <a className="button" href="#/host/new">{t.addListing}</a>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && places === null && <p>{t.loading}</p>}
      {places?.length === 0 && <p className="note">{t.noListings}</p>}
      {places?.map((p) => (
        <article key={p.id} className="listing">
          <div className="listing-main">
            <Cover place={p} area={false} />
            <div className="stack-tight">
              <strong>{tr(p.name) || t.untitled}</strong>
              <span className="muted">{tr(p.where)}</span>
              <span>{p.price ? <><strong>{money(p.price)}</strong> <span className="muted">{t.night}</span></> : <span className="muted">{t.noPrice}</span>}</span>
            </div>
            <span className={`status ${p.status}`}>{t.placeStatusNames[p.status] ?? t.draft}</span>
          </div>
          <div className="listing-actions">
            <a className="outline" href={`#/host/calendar/${p.id}`}>{t.cal.calendar}</a>
            <a className="outline" href={`#/host/edit/${p.id}`}>{p.status === 'live' ? t.edit : t.continueEditing}</a>
          </div>
        </article>
      ))}
    </section>
  )
}
