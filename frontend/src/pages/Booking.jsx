import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useUser } from '../auth.js'
import { money, useLang } from '../i18n/index.js'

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
    <form className="narrow stack" onSubmit={submit}>
      <a className="back" href={`#/place/${place.id}`}>{t.back}</a>
      <h1>{tr(place.name)}</h1>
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
        <legend>{t.payWith}</legend>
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

      {quote && (
        <dl>
          <div className="between"><dt>{t.nights}: {quote.nights} × {money(quote.price)}</dt><dd>{money(quote.total)}</dd></div>
          <div className="between"><dt><strong>{t.payNow}</strong></dt><dd><strong>{money(quote.pay_now)}</strong></dd></div>
          <div className="between"><dt>{t.payLater}</dt><dd>{money(quote.pay_on_arrival)}</dd></div>
        </dl>
      )}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {booking && (
        <p className="note" role="status">
          {t.sent} <bdi>{booking.reference}</bdi>
          {user && <> <a href="#/trips">{t.seeTrips}</a></>}
        </p>
      )}
      <button className="button" disabled={!quote || sending || Boolean(booking)}>{t.send}</button>
    </form>
  )
}
