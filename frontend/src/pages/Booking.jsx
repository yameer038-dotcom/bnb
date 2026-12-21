import { useEffect, useState } from 'react'
import { clearDraft, useDraft } from '../drafts.js'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import SignInToBook from '../components/SignInToBook.jsx'
import { useLang } from '../i18n/index.js'
import Cover from '../components/Cover.jsx'
import Price, { useRate } from '../components/Price.jsx'
import PriceBreakdown, { NightList } from '../components/PriceBreakdown.jsx'

const isoInDays = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

/** What the server needs to price a stay or a day visit. */
const stayBody = (placeId, { kind, check_in, check_out, guests }) =>
  kind === 'day' ? { place_id: placeId, kind, check_in, guests } : { place_id: placeId, kind, check_in, check_out, guests }

import { ContactBox } from '../components/ContactHost.jsx'
import FamilyLink from '../components/FamilyLink.jsx'
import { HouseRules } from '../components/TrustParts.jsx'

export default function Booking({ place }) {
  const { t, tr } = useLang()
  const { user } = useUser()
  // Dates and guests may come in the address, for example from the assistant.
  const [stay, setStay] = useState(() => {
    const given = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
    const guests = Math.min(Number(given.get('guests')) || 2, place.max_guests)
    const kind = given.get('kind') === 'day' ? 'day' : 'night'
    const check_in = given.get('check_in') || isoInDays(7)
    const check_out = given.get('check_out') || isoInDays(7 + Math.max(3, place.min_nights ?? 1))
    return { kind, check_in, check_out, guests }
  })
  // What was typed survives a reload or Back (drafts.js); it is cleared once the request is sent.
  const draftKey = `booking:${place.id}`
  const [other, setOther] = useDraft(`${draftKey}:other`, { on: false, name: '', phone: '' })
  const [method, setMethod] = useDraft(`${draftKey}:method`, 'shamcash')
  const [tx, setTx] = useDraft(`${draftKey}:tx`, '')
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState('')
  const [sendError, setSendError] = useState('')
  const [booking, setBooking] = useState(null)
  const [sending, setSending] = useState(false)
  const rate = useRate()

  const reset = () => {
    setBooking(null)
    setSendError('')
  }

  useEffect(() => {
    let stale = false
    setQuote(null)
    api
      .quote(stayBody(place.id, stay))
      .then((q) => !stale && (setQuote(q), setQuoteError('')))
      .catch((e) => !stale && setQuoteError(e.message))
    return () => { stale = true }
  }, [place.id, stay])

  const update = (field, value) => {
    reset()
    setStay((s) => ({ ...s, [field]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    reset()
    setSending(true)
    try {
      const forOther = other.on ? { for_name: other.name, for_phone: other.phone } : {}
      setBooking(await api.book({ ...stayBody(place.id, stay), pay_method: method, transaction_number: tx, ...forOther }))
      ;['other', 'method', 'tx'].forEach((part) => clearDraft(`${draftKey}:${part}`))
    } catch (e) {
      setSendError(e.message)
    } finally {
      setSending(false)
    }
  }

  const error = quoteError || sendError

  return (
    <form className="checkout" onSubmit={submit}>
      <a className="back" href={`#/place/${place.id}`}>{t.back}</a>
      <h1>{t.requestTitle}</h1>
      <div className="checkout-body">
        <div className="stack">
          <h2>{t.yourTrip}</h2>
          {place.day_use_price ? (
            <div className="two" role="group" aria-label={t.yourTrip}>
              {['night', 'day'].map((kind) => (
                <button type="button" key={kind} className="pay" aria-pressed={stay.kind === kind} onClick={() => update('kind', kind)}>
                  {kind === 'day' ? t.cal.dayUse : t.cal.overnight}
                </button>
              ))}
            </div>
          ) : null}
          {stay.kind === 'day' ? (
            <label>{t.cal.date}
              <input className="field" type="date" required min={isoInDays(0)} value={stay.check_in} onChange={(e) => update('check_in', e.target.value)} />
              {place.day_start && <span className="muted">{t.cal.hours.replace('{from}', place.day_start).replace('{to}', place.day_end)}</span>}
            </label>
          ) : (
          <div className="two">
            <label>{t.checkIn}
              <input className="field" type="date" required min={isoInDays(0)} value={stay.check_in} onChange={(e) => update('check_in', e.target.value)} />
            </label>
            <label>{t.checkOut}
              <input className="field" type="date" required min={stay.check_in} value={stay.check_out} onChange={(e) => update('check_out', e.target.value)} />
            </label>
          </div>
          )}
          {stay.kind === 'night' && place.min_nights > 1 && <p className="muted">{t.cal.minNightsNote.replace('{n}', place.min_nights)}</p>}
          <label>{t.guests}
            <select className="field" value={stay.guests} onChange={(e) => update('guests', Number(e.target.value))}>
              {Array.from({ length: place.max_guests }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
            </select>
          </label>

          <label className="check">
            <input type="checkbox" checked={other.on} onChange={(e) => { reset(); setOther((o) => ({ ...o, on: e.target.checked })) }} />
            {t.cal.forSomeoneElse}
          </label>
          {other.on && (
            <>
              <div className="two">
                <label>{t.cal.theirName}
                  <input className="field" required maxLength={80} autoComplete="off" value={other.name} onChange={(e) => { reset(); setOther((o) => ({ ...o, name: e.target.value })) }} />
                </label>
                <label>{t.cal.theirPhone}
                  <input className="field" required type="tel" maxLength={32} dir="ltr" autoComplete="off" placeholder="+963 9xx xxx xxx" value={other.phone} onChange={(e) => { reset(); setOther((o) => ({ ...o, phone: e.target.value })) }} />
                </label>
              </div>
              <p className="muted">{t.cal.forHint}</p>
            </>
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
          <HouseRules place={place} checkIn={stay.kind === 'day' ? null : stay.check_in} />
          {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
          {booking && (
            <p className="note" role="status">
              {t.sent} <bdi>{booking.reference}</bdi>
              {user && <> <a href="#/trips">{t.seeTrips}</a></>}
            </p>
          )}
          {booking && other.on && <FamilyLink name={other.name} />}
          {booking && user && <ContactBox item={{ ...booking, place_id: place.id, status: booking.status ?? 'pending', pay_method: method, payment_status: method === 'card' ? 'card' : 'unpaid' }} />}
          {user === null && <SignInToBook />}
          <button className="button" disabled={!user || !quote || sending || Boolean(booking)}>{t.send}</button>
        </div>

        <aside className="summary-card">
          <div className="summary-place">
            <Cover place={place} />
            <div>
              <strong>{tr(place.name)}</strong>
              <p className="muted">{tr(place.where)}</p>
            </div>
          </div>
          <h2>{t.priceDetails}</h2>
          {quote ? (
            <dl>
              <div className="between"><dt>{t.total}</dt><dd><Price amount={quote.total} rate={rate} /></dd></div>
              <div className="between"><dt>{t.payLater}</dt><dd><Price amount={quote.pay_on_arrival} rate={rate} /></dd></div>
              <div className="between total"><dt>{t.payNow}</dt><dd><Price amount={quote.pay_now} rate={rate} /></dd></div>
              <PriceBreakdown quote={quote} />
            </dl>
          ) : null}
          {quote ? (
            <NightList quote={quote} />
          ) : (
            !quoteError && <p className="muted">{t.loading}</p>
          )}
        </aside>
      </div>
    </form>
  )
}
