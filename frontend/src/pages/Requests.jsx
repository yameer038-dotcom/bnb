import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'

function Dates({ from, to }) {
  const { lang } = useLang()
  const format = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' })
  const day = (iso) => format.format(new Date(`${iso}T00:00:00`))
  return <span>{day(from)} – {day(to)}</span>
}

function RequestCard({ item, children }) {
  const { t, tr } = useLang()
  return (
    <article className="listing">
      <span className="service-tag">{t.bookingsHub.services[item.service ?? 'stay'] ?? t.bookingsHub.services.stay}</span>
      <div className="between">
        <strong>{tr(item.place_name) || t.untitled}</strong>
        <span className={`status ${item.status}`}>{t.statusNames[item.status]}</span>
      </div>
      <Dates from={item.check_in} to={item.check_out} />
      <span className="muted">
        {t.guests}: {item.guests} · {money(item.total)} · <bdi>{item.reference}</bdi>
      </span>
      {children}
    </article>
  )
}

/**
 * Requests for the host's places (host) or the user's own requests (trips).
 * `embedded` leaves out the page heading, for the bookings hub.
 */
export default function Requests({ host, embedded }) {
  const { t } = useLang()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(() => {
    const load = host ? api.hostRequests : api.trips
    load().then(setItems).catch((e) => setError(e.message))
  }, [host])

  async function answer(reference, accept) {
    setBusy(reference)
    setError('')
    try {
      const updated = await (accept ? api.acceptRequest : api.declineRequest)(reference)
      setItems((list) => list.map((item) => (item.reference === reference ? updated : item)))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <section className={embedded ? 'stack' : 'narrow stack'}>
      {host && !embedded && <a className="back" href="#/host">{t.yourListings}</a>}
      {!embedded && <h1>{host ? t.requests : t.trips}</h1>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && items === null && <p>{t.loading}</p>}
      {items?.length === 0 && <p className="note">{host ? t.noRequests : t.noTrips}</p>}
      {items?.map((item) => (
        <RequestCard key={item.reference} item={item}>
          {host && <span>{item.guest_name ? <bdi>{item.guest_name}</bdi> : t.guestNoAccount}</span>}
          {host && item.status === 'pending' && (
            <div className="two">
              <button type="button" className="outline" disabled={busy === item.reference} onClick={() => answer(item.reference, false)}>{t.decline}</button>
              <button type="button" className="button" disabled={busy === item.reference} onClick={() => answer(item.reference, true)}>{t.accept}</button>
            </div>
          )}
        </RequestCard>
      ))}
    </section>
  )
}
