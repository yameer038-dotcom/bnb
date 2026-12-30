import { useEffect, useRef, useState } from 'react'
import { asciiDigits } from '../digits.js'
import { intlLocale } from '../intlLocale.js'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import TripExtras, { useTripExtras } from '../components/TripExtras.jsx'
import { servicesApi } from '../servicesApi.js'
import { ServiceDetails } from '../components/ServiceRequest.jsx'
import { ContactBox } from '../components/ContactHost.jsx'
import BackLink from '../components/BackLink.jsx'
import CashPlan from '../components/CashPlan.jsx'

function Dates({ from, to }) {
  const { lang } = useLang()
  const format = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short', year: 'numeric' })
  const day = (iso) => format.format(new Date(`${iso}T00:00:00`))
  return <span>{to ? `${day(from)} – ${day(to)}` : day(from)}</span>
}

function RequestCard({ item, host, children }) {
  const { t, tr } = useLang()
  return (
    <article className="listing">
      <span className={`service-tag${item.service ? ` ${item.service}` : ''}`}>{item.service ? t.svc.tags[item.service] : t.bookingsHub.services.stay}</span>
      <div className="between">
        <strong>{tr(item.place_name) || t.untitled}</strong>
        <span className={`status ${item.status}`}>{item.status === 'cancelled' ? t.statusCancelled : t.statusNames[item.status]}</span>
      </div>
      {item.kind === 'day' ? <span>{t.cal.dayUse}: <Dates from={item.check_in} /></span>
        : item.kind === 'ride' || item.kind === 'slot' || item.kind === 'ticket' || item.kind === 'table' ? <Dates from={item.check_in} /> : <Dates from={item.check_in} to={item.check_out} />}
      {item.for_name && <span>{t.cal.bookedFor}: <bdi>{item.for_name}</bdi> · <bdi dir="ltr">{item.for_phone}</bdi></span>}
      {item.service && <ServiceDetails item={item} />}
      <span className="muted">
        {item.service ? null : <>{t.guests}: {item.guests} · </>}{item.total > 0 && <>{money(item.total)} · </>}<bdi>{item.reference}</bdi>
      </span>
      <PaymentLine item={item} host={host} />
      {children}
    </article>
  )
}

function PaymentLine({ item, host }) {
  const { t } = useLang()
  const free = !(item.total > 0)  // a free event: nothing to pay, so nothing about a fee (E2E-17)
  if (item.status === 'cancelled') {
    return (
      <span className="muted">
        {item.cancelled_by === 'host' ? t.cancelledByHost : t.cancelledByGuest}{free ? '' : <> · {item.fee_refundable ? t.feeRefundable : t.feeNotRefundable} ({money(item.pay_now)})</>}
      </span>
    )
  }
  if (free) return null
  const status = item.payment_status ?? 'unpaid'
  const active = ['pending', 'accepted'].includes(item.status)
  return (
    <>
      <span>{t.paymentLabel}: <span className={`pay-status ${status}`}>{t.paymentNames[status]}</span></span>
      {/* The guest sees the whole split and the cancellation rule here, where they decide, not only after pressing Cancel. */}
      {!host && active && item.pay_now != null && (
        <span className="muted">{t.payNow}: {money(item.pay_now)} · {t.payLater}: {money(Math.max(item.total - item.pay_now, 0))}</span>
      )}
      {!host && active && <span className="muted">{item.refundable_now ? t.cancelStatusFree : t.cancelStatusKeeps}</span>}
    </>
  )
}

/** UX-01: the admin did not find the guest's transfer; the guest types the number again. */
function ResendNumber({ item, onSent }) {
  const { t } = useLang()
  const [number, setNumber] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onSent(await (item.service ? servicesApi : api).resendNumber(item.reference, asciiDigits(number.trim())))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="stack-tight" onSubmit={submit}>
      <p className="note error" role="alert">{t.paymentRejectedNote}</p>
      <label>{t.resendLabel}
        <input className="field" inputMode="numeric" dir="ltr" value={number} onChange={(e) => setNumber(e.target.value)} />
      </label>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <button className="button" disabled={busy || !/^\d+$/.test(asciiDigits(number.trim()))}>{t.resendButton}</button>
    </form>
  )
}

/** A cancel button that asks once more, saying whether the fee comes back. */
function CancelButton({ item, host, busy, related = 0, onCancel }) {
  const { t, tr } = useLang()
  const [asking, setAsking] = useState(false)
  const opener = useRef(null)
  const keep = useRef(null)
  useEffect(() => { if (asking) keep.current?.focus() }, [asking])
  function close() {
    setAsking(false)
    setTimeout(() => opener.current?.focus(), 0)  // back to the button that opened it
  }
  // Several bookings each have this button: the name says which one (screen readers list buttons by name).
  if (!asking) return <button ref={opener} type="button" className="link danger" aria-label={`${t.cancelBooking}: ${tr(item.place_name) || item.reference}`} onClick={() => setAsking(true)}>{t.cancelBooking}</button>
  const refundable = host || item.refundable_now  // the server applies the home's rule
  return (
    <div className="stack-tight cancel-ask" role="group" aria-label={`${t.cancelBooking}: ${tr(item.place_name) || item.reference}`} onKeyDown={(e) => e.key === 'Escape' && close()}>
      {item.total > 0 && <p className="note">{host ? t.cancelHostNote : refundable ? t.cancelNowRefundable : t.cancelNowNotRefundable}</p>}
      {!host && related > 0 && <p className="note">{t.cancelRelated.replace('{n}', related)}</p>}
      <div className="two">
        <button ref={keep} type="button" className="outline" onClick={close}>{t.cancelKeep}</button>
        <button type="button" className="button" disabled={busy} onClick={onCancel}>{t.cancelConfirm}</button>
      </div>
    </div>
  )
}

/** Cancelling a house does not cancel the ride or the car booked for the same days: how many of those are still booked. */
function relatedBookings(item, items) {
  if (item.service || item.kind === 'day') return 0
  return items.filter((o) => o.service && o.reference !== item.reference && ['pending', 'accepted'].includes(o.status)
    && o.check_in >= item.check_in && o.check_in <= item.check_out).length
}

/**
 * Requests for the host's places (host) or the user's own requests (trips).
 * `embedded` leaves out the page heading, for the bookings hub.
 */
export default function Requests({ host, embedded }) {
  const { t } = useLang()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [partial, setPartial] = useState(false) // the services list failed to load
  const [busy, setBusy] = useState([])  // the references being answered: one card finishing must not re-enable another (FE3-S1)
  const extras = useTripExtras(host, items)

  useEffect(() => {
    // Stays, then the same list for services (cars), newest services first.
    const [stays, services] = host ? [api.hostRequests, servicesApi.requests] : [api.trips, servicesApi.trips]
    Promise.all([stays(), services().then((list) => { setPartial(false); return list }).catch(() => { setPartial(true); return [] })])
      .then(([a, b]) => setItems([...b, ...a]))
      .catch((e) => setError(e.message))
  }, [host])

  // Services (item.service set) have their own endpoints with the same rules.
  const calls = (item) => item.service
    ? { accept: servicesApi.accept, decline: servicesApi.decline, hostCancel: servicesApi.providerCancel, cancelTrip: servicesApi.cancelTrip }
    : { accept: api.acceptRequest, decline: api.declineRequest, hostCancel: api.hostCancel, cancelTrip: api.cancelTrip }

  async function answer(item, accept) {
    await act(item.reference, accept ? calls(item).accept : calls(item).decline)
  }

  async function act(reference, call) {
    setBusy((list) => [...list, reference])
    setError('')
    try {
      const updated = await call(reference)
      setItems((list) => list.map((item) => (item.reference === reference ? updated : item)))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy((list) => list.filter((x) => x !== reference))
    }
  }

  return (
    <section className={embedded ? 'stack' : 'narrow stack'}>
      {host && !embedded && <a className="back" href="#/host">{t.yourListings}</a>}
      {!host && !embedded && <BackLink />}
      {!embedded && <h1>{host ? t.requests : t.trips}</h1>}
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {partial && !error && <p className="note error" role="alert">{t.errors.server}</p>}
      {!error && items === null && <p>{t.loading}</p>}
      {items?.length === 0 && <p className="note">{host ? t.noRequests : t.noTrips}</p>}
      {!host && !partial && items && <CashPlan bookings={items} />}
      {items?.map((item) => (
        <RequestCard key={item.reference} item={item} host={host}>
          {host && <span>{item.guest_name ? <bdi>{item.guest_name}</bdi> : t.guestNoAccount}</span>}
          {!host && item.status === 'pending' && item.payment_status === 'rejected' && (
            <ResendNumber item={item} onSent={(updated) => setItems((list) => list.map((x) => (x.reference === updated.reference ? updated : x)))} />
          )}
          {host && item.status === 'pending' && !['card', 'confirmed'].includes(item.payment_status) && (
            <p className="muted">{t.paymentWaitHost}</p>
          )}
          {host && item.status === 'pending' && (
            <div className="two">
              <button type="button" className="outline" disabled={busy.includes(item.reference)} onClick={() => answer(item, false)}>{t.decline}</button>
              <button type="button" className="button" disabled={busy.includes(item.reference) || !['card', 'confirmed'].includes(item.payment_status)} onClick={() => answer(item, true)}>{t.accept}</button>
            </div>
          )}
          {(host ? item.status === 'accepted' : ['pending', 'accepted'].includes(item.status)) && (
            <CancelButton item={item} host={host} busy={busy.includes(item.reference)} related={relatedBookings(item, items)} onCancel={() => act(item.reference, host ? calls(item).hostCancel : calls(item).cancelTrip)} />
          )}
          {!host && !item.service && <ContactBox item={item} />}
          <TripExtras item={item} host={host} extras={extras} />
        </RequestCard>
      ))}
    </section>
  )
}
