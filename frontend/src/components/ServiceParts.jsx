import { useEffect, useState } from 'react'
import { clearDraft, useDraft } from '../drafts.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { CarPicture, DriverLanguages } from './CarParts.jsx'
import { ServiceIcon } from './ServiceIcons.jsx'
import { EventCard } from './EventParts.jsx'
import FamilyLink from './FamilyLink.jsx'
import SignInToBook from './SignInToBook.jsx'
import { VerifiedPill } from './TrustParts.jsx'

// Shared pieces of the transport and guide pages: place names, the cards, the
// server's quote, and the payment part of a request (as on the car and stay pages).

export const AIRPORT_POINTS = ['airport_damascus', 'airport_aleppo', 'airport_latakia']

/** "Damascus" or "Damascus airport" for a city key or an airport point. */
export function usePointName(meta) {
  const { t, tr } = useLang()
  return (key) => {
    if (!key) return ''
    if (key.startsWith('airport_')) return t.more.airports[key.slice(8)] ?? key
    return meta?.cities?.[key] ? tr(meta.cities[key].name) : key
  }
}

const VEHICLE_PICTURE = { sedan: 'family', suv: 'suv', van: 'van', minibus: 'van' }

export function DriverPicture({ vehicle, label }) {
  return <CarPicture category={VEHICLE_PICTURE[vehicle] ?? 'family'} label={label} />
}

/** A guide's card picture: their initials over a drawn arch. */
export function GuidePicture({ name = '' }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => Array.from(w)[0]).join('')
  return (
    <svg className="picture guide-picture" viewBox="0 0 320 180" aria-hidden="true">
      <rect x="-1000" y="-1000" width="2320" height="2320" style={{ fill: 'var(--sky)' }} />
      <path d="M40 180V96a120 120 0 0 1 240 0v84h-36V100a84 84 0 0 0-168 0v80z" style={{ fill: 'var(--main)' }} opacity="0.18" />
      <circle cx="160" cy="92" r="44" style={{ fill: 'var(--main)' }} />
      <text x="160" y="108" textAnchor="middle" fontSize="40" fontWeight="700" fill="#fff7e8">{initials}</text>
    </svg>
  )
}

/** A driver in the results, with the price for the searched route. */
export function DriverCard({ driver, query = '' }) {
  const { t, tr } = useLang()
  return (
    <article className="card car-card">
      <a className="card-link" href={`#/ride/${driver.id}${query}`}>
        <span className="card-photo"><DriverPicture vehicle={driver.vehicle} />{driver.verified && <VerifiedPill />}</span>
        <span className="card-head">
          <span className="card-title"><bdi className="wrap">{tr(driver.title)}</bdi></span>
          <span className="card-area">{tr(driver.area)}</span>
        </span>
        <span className="muted">{t.more.vehicles[driver.vehicle]} · {fill(t.more.seatsUpTo, { n: driver.seats })}</span>
        {driver.ride_price != null && (
          <span className="card-price"><strong>{money(driver.ride_price)}</strong> {t.more.forTheRide}</span>
        )}
        {driver.provider_name && <span className="muted">{t.more.company}: <bdi>{driver.provider_name}</bdi></span>}
      </a>
    </article>
  )
}

/** A guide in the results. */
export function GuideCard({ guide, query = '' }) {
  const { t, tr } = useLang()
  return (
    <article className="card car-card">
      <a className="card-link" href={`#/guide/${guide.id}${query}`}>
        <span className="card-photo">
          <GuidePicture name={tr(guide.title)} />
          {guide.verified && <VerifiedPill />}
          {guide.licensed && <span className={`badge${guide.verified ? ' badge-bottom' : ''}`}>{t.more.licensed}</span>}
        </span>
        <span className="card-head">
          <span className="card-title"><bdi className="wrap">{tr(guide.title)}</bdi></span>
          <span className="card-area">{tr(guide.area)}</span>
        </span>
        <span className="muted">{guide.specialties.slice(0, 3).map((s) => t.more.specialties[s]).join(' · ')}</span>
        <span className="muted">{guide.languages.map((l) => l.toUpperCase()).join(' · ')}</span>
        <span className="card-price">
          <strong>{money(guide.tour_price ?? guide.price)}</strong> {guide.tour_price != null && guide.tour_price !== guide.price ? t.more.halfDay : t.more.fullDay} · {t.more.perGroup}
        </span>
      </a>
    </article>
  )
}

/** Either kind of listing, for the assistant's cards. */
export function ServiceListingCard({ item, query }) {
  if (item.service === 'events') return <EventCard event={item} query={query} />
  return item.service === 'transport' ? <DriverCard driver={item} query={query} /> : <GuideCard guide={item} query={query} />
}

export { DriverLanguages, ServiceIcon }

/** The server's price for a request body; none while the body is not ready. */
export function useQuote(ask, body) {
  const [state, setState] = useState({ quote: null, error: '' })
  const key = body ? JSON.stringify(body) : ''
  useEffect(() => {
    let stale = false
    setState({ quote: null, error: '' })
    if (!key) return
    ask(JSON.parse(key))
      .then((quote) => !stale && setState({ quote, error: '' }))
      .catch((e) => !stale && setState({ quote: null, error: e.message }))
    return () => { stale = true }
  }, [key])
  return state
}

/** Price lines: the total, paid now, and the rest in cash. */
export function QuoteLines({ quote, laterLabel, later }) {
  const { t } = useLang()
  return (
    <dl className="car-lines">
      <div className="between total"><dt>{t.svc.total}</dt><dd>{money(quote.total)}</dd></div>
      <div className="between"><dt>{t.payNow}</dt><dd>{money(quote.pay_now)}</dd></div>
      <div className="between"><dt>{laterLabel}</dt><dd>{money(later)}</dd></div>
    </dl>
  )
}

/**
 * The payment part of a request and its send button: for someone else, how to pay,
 * the cancellation rule, and the result. `send(pay)` sends the request.
 */
export function PayAndSend({ quote, quoteError, send, requestKey }) {
  const { t } = useLang()
  const { user } = useUser()
  // What was typed survives a reload (drafts.js); one draft per listing page, cleared when the request is sent.
  const draftKey = `pay:${window.location.hash.split('?')[0]}`
  const [other, setOther] = useDraft(`${draftKey}:other`, { on: false, name: '', phone: '' })
  const [method, setMethod] = useDraft(`${draftKey}:method`, 'shamcash')
  const [tx, setTx] = useDraft(`${draftKey}:tx`, '')
  const [sendError, setSendError] = useState('')
  const [booking, setBooking] = useState(null)
  const [sending, setSending] = useState(false)

  // Any change to the request starts again.
  useEffect(() => { setBooking(null); setSendError('') }, [requestKey])
  const reset = () => { setBooking(null); setSendError('') }

  async function submit() {
    reset()
    if (other.on && (!other.name.trim() || !other.phone.trim())) {
      setSendError('need_guest_details')
      return
    }
    setSending(true)
    try {
      const forOther = other.on ? { for_name: other.name, for_phone: other.phone } : {}
      setBooking(await send({ pay_method: method, transaction_number: tx, ...forOther }))
      ;['other', 'method', 'tx'].forEach((part) => clearDraft(`${draftKey}:${part}`))
    } catch (e) {
      setSendError(e.message)
    } finally {
      setSending(false)
    }
  }
  const setOtherField = (field) => (e) => { reset(); setOther((o) => ({ ...o, [field]: e.target.value })) }
  const error = quoteError || sendError

  return (
    <div className="stack">
      <label className="check">
        <input type="checkbox" checked={other.on} onChange={(e) => { reset(); setOther((o) => ({ ...o, on: e.target.checked })) }} />
        {t.svc.forSomeoneElse}
      </label>
      {other.on && (
        <div className="two">
          <label>{t.cal.theirName}
            <input className="field" required maxLength={80} autoComplete="off" value={other.name} onChange={setOtherField('name')} />
          </label>
          <label>{t.cal.theirPhone}
            <input className="field" required type="tel" maxLength={32} dir="ltr" autoComplete="off" placeholder="+963 9xx xxx xxx" value={other.phone} onChange={setOtherField('phone')} />
          </label>
        </div>
      )}
      <fieldset>
        <legend><h2>{t.payWith}</h2></legend>
        <div className="two">
          {Object.entries(t.pays).map(([key, label]) => (
            <button type="button" key={key} className="pay" aria-pressed={method === key} onClick={() => { setMethod(key); setTx(''); reset() }}>
              {label}
            </button>
          ))}
          <button type="button" className="pay wide" disabled>{t.paypal}</button>
        </div>
      </fieldset>
      {method === 'card' ? (
        <p className="muted">{t.card}</p>
      ) : (
        <label>{t.tx}
          <input className="field" inputMode="numeric" autoComplete="off" value={tx} onChange={(e) => { setTx(e.target.value); reset() }} />
        </label>
      )}
      <div className="cancel-rule">
        <h2>{t.cancelRuleTitle}</h2>
        <p className="muted">{t.more.cancelRule}</p>
      </div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {booking && (
        <p className="note" role="status">
          {t.more.sent} <bdi>{booking.reference}</bdi>
          {user && <> <a href="#/bookings">{t.bookingsHub.title}</a></>}
        </p>
      )}
      {booking && other.on && <FamilyLink name={other.name} />}
      {user === null && <SignInToBook />}
      <button type="button" className="button" disabled={!user || !quote || sending || Boolean(booking)} onClick={submit}>{t.send}</button>
    </div>
  )
}
