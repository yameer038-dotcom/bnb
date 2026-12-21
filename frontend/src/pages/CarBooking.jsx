import { useState } from 'react'
import { clearDraft, useDraft } from '../drafts.js'
import { useUser } from '../auth.js'
import SignInToBook from '../components/SignInToBook.jsx'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { CarPicture, CarPriceLines, RentalOptions, readRental, rentalBody, rentalQuery, useCarQuote } from '../components/CarParts.jsx'
import { useCar } from './Car.jsx'
import FamilyLink from '../components/FamilyLink.jsx'

/** #/car/:id/book: the same request flow as a stay, for a car. */
export default function CarBooking({ id }) {
  const { t } = useLang()
  const { car, error } = useCar(id)
  if (error) return <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  if (!car) return <p>{t.loading}</p>
  return <CarCheckout key={car.id} car={car} />
}

function CarCheckout({ car }) {
  const { t, tr } = useLang()
  const { user } = useUser()
  const [rental, setRental] = useState(() => readRental(car))
  const draftKey = `car:${car.id}`  // typed text survives a reload (drafts.js)
  const [other, setOther] = useDraft(`${draftKey}:other`, { on: false, name: '', phone: '' })
  const [method, setMethod] = useDraft(`${draftKey}:method`, 'shamcash')
  const [tx, setTx] = useDraft(`${draftKey}:tx`, '')
  const [sendError, setSendError] = useState('')
  const [booking, setBooking] = useState(null)
  const [sending, setSending] = useState(false)
  const { quote, error: quoteError } = useCarQuote(car, rental)

  const reset = () => {
    setBooking(null)
    setSendError('')
  }
  const change = (next) => {
    reset()
    setRental(next)
    window.history.replaceState(null, '', `#/car/${car.id}/book${rentalQuery(next)}`)
  }

  async function submit(event) {
    event.preventDefault()
    reset()
    setSending(true)
    try {
      const forOther = other.on ? { for_name: other.name, for_phone: other.phone } : {}
      setBooking(await servicesApi.book({ ...rentalBody(car.id, rental), pay_method: method, transaction_number: tx, ...forOther }))
      ;['other', 'method', 'tx'].forEach((part) => clearDraft(`${draftKey}:${part}`))
    } catch (e) {
      setSendError(e.message)
    } finally {
      setSending(false)
    }
  }

  const error = quoteError || sendError
  const setOtherField = (field) => (e) => { reset(); setOther((o) => ({ ...o, [field]: e.target.value })) }

  return (
    <form className="checkout" onSubmit={submit}>
      <a className="back" href={`#/car/${car.id}${rentalQuery(rental)}`}>{t.back}</a>
      <h1>{t.svc.requestTitle}</h1>
      <div className="checkout-body">
        <div className="stack">
          <h2>{t.svc.yourRental}</h2>
          <RentalOptions car={car} rental={rental} onChange={change} />

          <label className="check">
            <input type="checkbox" checked={other.on} onChange={(e) => { reset(); setOther((o) => ({ ...o, on: e.target.checked })) }} />
            {t.svc.forSomeoneElse}
          </label>
          {other.on && (
            <>
              <div className="two">
                <label>{t.cal.theirName}
                  <input className="field" required maxLength={80} autoComplete="off" value={other.name} onChange={setOtherField('name')} />
                </label>
                <label>{t.cal.theirPhone}
                  <input className="field" required type="tel" maxLength={32} dir="ltr" autoComplete="off" placeholder="+963 9xx xxx xxx" value={other.phone} onChange={setOtherField('phone')} />
                </label>
              </div>
              <p className="muted">{t.svc.forHint}</p>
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
          <div className="cancel-rule">
            <h2>{t.cancelRuleTitle}</h2>
            <p className="muted">{t.svc.cancelRule}</p>
          </div>
          {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
          {booking && (
            <p className="note" role="status">
              {t.svc.sent} <bdi>{booking.reference}</bdi>
              {user && <> <a href="#/bookings">{t.bookingsHub.title}</a></>}
            </p>
          )}
          {booking && other.on && <FamilyLink name={other.name} />}
          {user === null && <SignInToBook />}
          <button className="button" disabled={!user || !quote || sending || Boolean(booking)}>{t.send}</button>
        </div>

        <aside className="summary-card">
          <div className="summary-place">
            <CarPicture category={car.category} />
            <div>
              <strong><bdi className="wrap">{tr(car.title)}</bdi></strong>
              <p className="muted">{tr(car.area)}</p>
            </div>
          </div>
          <h2>{t.priceDetails}</h2>
          {quote ? <CarPriceLines quote={quote} /> : !quoteError && <p className="muted">{t.loading}</p>}
          {quote?.delivery_address && (
            <p className="muted">{t.svc.deliverTo}: <bdi>{tr(quote.delivery_address.area)}</bdi></p>
          )}
        </aside>
      </div>
    </form>
  )
}
