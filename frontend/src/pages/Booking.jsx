import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'
import Cover from '../components/Cover.jsx'
import Price, { useRate } from '../components/Price.jsx'

const isoInDays = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export default function Booking({ place }) {
  const { t, tr } = useLang()
  const { user } = useUser()
  const [stay, setStay] = useState(() => ({ check_in: isoInDays(7), check_out: isoInDays(10), guests: 2 }))
  const [method, setMethod] = useState('shamcash')
  const [tx, setTx] = useState('')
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
      .quote({ place_id: place.id, ...stay })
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
      setBooking(await api.book({ place_id: place.id, ...stay, pay_method: method, transaction_number: tx }))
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
          <div className="two">
            <label>{t.checkIn}
              <input className="field" type="date" required min={isoInDays(0)} value={stay.check_in} onChange={(e) => update('check_in', e.target.value)} />
            </label>
            <label>{t.checkOut}
              <input className="field" type="date" required min={stay.check_in} value={stay.check_out} onChange={(e) => update('check_out', e.target.value)} />
            </label>
          </div>
          <label>{t.guests}
            <select className="field" value={stay.guests} onChange={(e) => update('guests', Number(e.target.value))}>
              {Array.from({ length: place.max_guests }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
            </select>
          </label>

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
            <p className="muted">{t.cancelRule}</p>
          </div>
          {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
          {booking && (
            <p className="note" role="status">
              {t.sent} <bdi>{booking.reference}</bdi>
              {user && <> <a href="#/trips">{t.seeTrips}</a></>}
            </p>
          )}
          <button className="button" disabled={!quote || sending || Boolean(booking)}>{t.send}</button>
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
              <div className="between"><dt>{t.nights}: {quote.nights} × {money(quote.price)}</dt><dd><Price amount={quote.total} rate={rate} /></dd></div>
              <div className="between"><dt>{t.payLater}</dt><dd><Price amount={quote.pay_on_arrival} rate={rate} /></dd></div>
              <div className="between total"><dt>{t.payNow}</dt><dd><Price amount={quote.pay_now} rate={rate} /></dd></div>
            </dl>
          ) : (
            !quoteError && <p className="muted">{t.loading}</p>
          )}
        </aside>
      </div>
    </form>
  )
}
