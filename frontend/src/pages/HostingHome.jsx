import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { fill } from '../talkApi.js'
import { ServiceIcon } from '../components/ServiceIcons.jsx'

// The hosting side's home (#/hosting): requests to answer, what the host offers, and
// what's coming up. Also the page that turns hosting on for a guest (#/become-host).

// Everything a host can offer, and where each is managed and added.
export const OFFERS = [
  { key: 'places', icon: 'home', list: '#/host', add: '#/host/new', load: () => api.hostPlaces() },
  { key: 'car', icon: 'car', list: '#/provider/cars', add: '#/provider/cars/new', load: () => servicesApi.myCars() },
  { key: 'rides', icon: 'transport', list: '#/provider/rides', add: '#/provider/rides/new', load: () => servicesApi.mine('transport') },
  { key: 'guides', icon: 'guide', list: '#/provider/guides', add: '#/provider/guides/new', load: () => servicesApi.mine('guides') },
  { key: 'events', icon: 'ticket', list: '#/provider/events', add: '#/provider/events/new', load: () => servicesApi.mine('events') },
]

function offerText(t, key) {
  if (key === 'events') return t.ev.offer
  return key === 'places' ? t.hm.places : t.prov.offers[key]
}

/** A card per kind of offer, with how many the host has and a way to add one. */
export function OfferCards({ counts = {} }) {
  const { t } = useLang()
  return (
    <div className="service-cards">
      {OFFERS.map(({ key, icon, list, add }) => {
        const n = counts[key] ?? 0
        const text = offerText(t, key)
        return (
          <div key={key} className="service-card live offer-card">
            <span className="service-icon"><ServiceIcon name={icon} size={34} /></span>
            <span className="service-name">{text.title}</span>
            <span className="muted">{text.about}</span>
            <span className="muted">{n ? fill(t.prov.listed, { n }) : t.prov.noneYet}</span>
            <span className="offer-actions">
              {n > 0 && <a className="outline" href={list}>{t.prov.manage}</a>}
              <a className={n ? 'outline' : 'button'} href={add}>{n ? t.hm.add : t.prov.start}</a>
            </span>
          </div>
        )
      })}
    </div>
  )
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function HostingHome() {
  const { t, tr, lang } = useLang()
  const { user } = useUser()
  const [counts, setCounts] = useState(null)
  const [requests, setRequests] = useState(null)

  useEffect(() => {
    Promise.all(OFFERS.map((o) => o.load().then((list) => [o.key, list.length]).catch(() => [o.key, 0])))
      .then((pairs) => setCounts(Object.fromEntries(pairs)))
    Promise.all([api.hostRequests().catch(() => []), servicesApi.requests().catch(() => [])])
      .then(([stays, services]) => setRequests([...stays, ...services]))
  }, [])

  const pending = requests?.filter((r) => r.status === 'pending').length ?? 0
  const upcoming = (requests ?? [])
    .filter((r) => r.status === 'accepted' && r.check_in >= todayIso())
    .sort((a, b) => a.check_in.localeCompare(b.check_in))
    .slice(0, 6)
  const nothing = counts && Object.values(counts).every((n) => !n)
  const day = (iso) => new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))

  return (
    <section className="hosting-home">
      <h1>{fill(t.hm.hello, { name: user?.name ?? '' })}</h1>
      <p className="muted">{t.hm.todayIntro}</p>

      {requests && (
        <div className={`attention${pending ? ' on' : ''}`}>
          <strong>{pending === 0 ? t.hm.noPending : pending === 1 ? t.hm.pendingOne : fill(t.hm.pendingN, { n: pending })}</strong>
          {pending > 0 && <a className="button" href="#/host/requests">{t.hm.answer}</a>}
        </div>
      )}

      <h2>{nothing ? t.hm.startTitle : t.hm.offerTitle}</h2>
      {nothing && <p className="muted">{t.hm.startIntro}</p>}
      {counts ? <OfferCards counts={counts} /> : <p>{t.loading}</p>}

      {!nothing && requests && (
        <>
          <h2>{t.hm.upcoming}</h2>
          {upcoming.length === 0 && <p className="muted">{t.hm.noUpcoming}</p>}
          <ul className="upcoming">
            {upcoming.map((r) => (
              <li key={r.reference} className="between">
                <span>
                  <span className={`service-tag${r.service ? ` ${r.service}` : ''}`}>{r.service ? t.svc.tags[r.service] : t.bookingsHub.services.stay}</span>{' '}
                  <strong><bdi>{tr(r.place_name)}</bdi></strong>
                  <span className="muted"> · {day(r.check_in)}{r.guest_name && <> · <bdi>{r.guest_name}</bdi></>}</span>
                </span>
                <span>{money(r.total)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** #/become-host: a signed-in guest turns hosting on; others are asked to make a host account. */
export function BecomeHost() {
  const { t } = useLang()
  const { user, setUser } = useUser()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user === undefined) return <p>{t.loading}</p>
  if (user?.role === 'host') {
    window.location.hash = '#/hosting'
    return null
  }
  async function turnOn() {
    setBusy(true)
    setError('')
    try {
      setUser(await api.becomeHost())
      window.location.hash = '#/hosting'
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="narrow stack">
      <h1>{t.hm.becomeTitle}</h1>
      <p>{t.hm.becomeIntro}</p>
      {user ? (
        <button type="button" className="button" disabled={busy || user.role === 'admin'} onClick={turnOn}>{t.hm.becomeButton}</button>
      ) : (
        <>
          <p className="muted">{t.hm.becomeSignedOut}</p>
          <div className="two">
            <a className="button" href="#/signup?as=host">{t.hm.createHostAccount}</a>
            <a className="outline" href="#/signin">{t.signIn}</a>
          </div>
        </>
      )}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
    </section>
  )
}
