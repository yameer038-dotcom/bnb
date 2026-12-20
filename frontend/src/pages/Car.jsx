import ReportListing from '../components/ReportListing.jsx'
import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { fill } from '../talkApi.js'
import Price, { useRate } from '../components/Price.jsx'
import {
  CarPicture, CarPriceLines, DriverLanguages, RentalOptions, carFacts, daysText, deliveryOptions, readRental, rentalQuery, useCarQuote,
} from '../components/CarParts.jsx'

/** Loads a live car for the car pages. */
export function useCar(id) {
  const [state, setState] = useState({ car: null, error: '' })
  useEffect(() => {
    let stale = false
    setState({ car: null, error: '' })
    servicesApi.car(id).then((car) => !stale && setState({ car, error: '' })).catch((e) => !stale && setState({ car: null, error: e.message }))
    return () => { stale = true }
  }, [id])
  return state
}

/** #/car/:id: the car, its driver and delivery options, and a booking card with the total. */
export default function Car({ id }) {
  const { t } = useLang()
  const { car, error } = useCar(id)
  if (error) return <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>
  if (!car) return <p>{t.loading}</p>
  return <CarDetails key={car.id} car={car} />
}

function CarDetails({ car }) {
  const { t, tr } = useLang()
  const rate = useRate()
  const [rental, setRental] = useState(() => readRental(car))
  const { quote, error, waiting } = useCarQuote(car, rental)
  const query = rentalQuery(rental)
  const bookHref = `#/car/${car.id}/book${query}`
  const backQuery = new URLSearchParams({ ...(car.city ? { city: car.city } : {}), start: rental.start, end: rental.end })

  const change = (next) => {
    setRental(next)
    window.history.replaceState(null, '', `#/car/${car.id}${rentalQuery(next)}`)
  }

  return (
    <article className="place car-page">
      <a className="back" href={`#/cars?${backQuery}`}>{t.svc.back}</a>
      <h1><bdi className="wrap">{tr(car.title)}</bdi> <span className="muted">· {car.year}</span></h1>
      <p className="muted">{tr(car.area)}{car.provider_name && <> · {t.svc.provider}: <bdi>{car.provider_name}</bdi></>}</p>
      <div className="car-hero"><CarPicture category={car.category} label={`${car.make} ${car.model}`} /></div>

      <div className="place-body">
        <div className="place-main">
          <section>
            <ul className="car-facts">
              {carFacts(t, car).map((fact) => <li key={fact}>{fact}</li>)}
              <li>{t.svc.year}: {car.year}</li>
            </ul>
          </section>
          {tr(car.about) && (
            <section>
              <h2>{t.svc.details}</h2>
              <p>{tr(car.about)}</p>
            </section>
          )}
          <section className="driver-box">
            <h2>{t.svc.driver}</h2>
            {car.driver_price ? (
              <>
                <p>{fill(t.svc.driverText, { price: money(car.driver_price) })}</p>
                {car.driver_languages?.length > 0 && <p className="muted">{t.svc.driverLangs}:</p>}
                <DriverLanguages codes={car.driver_languages} />
              </>
            ) : <p>{t.svc.noDriver}</p>}
          </section>
          <section>
            <h2>{t.svc.deliveryTitle}</h2>
            <ul className="delivery-list">
              {deliveryOptions(car).map(([key, fee]) => (
                <li key={key} className="between">
                  <span>{t.svc.deliveries[key]}{key === 'pickup' && tr(car.area) && <span className="muted"> · <bdi>{tr(car.area)}</bdi></span>}</span>
                  <strong>{fee ? `\u2066+${money(fee)}\u2069` : t.svc.free}</strong>
                </li>
              ))}
            </ul>
            {car.stay_fee != null && <p className="muted">{t.svc.stayHint}</p>}
          </section>
          {car.deposit ? (
            <section>
              <h2>{t.svc.deposit}</h2>
              <p>{fill(t.svc.depositText, { price: money(car.deposit) })}</p>
            </section>
          ) : null}
          <section>
            <h2>{t.svc.howTitle}</h2>
            <ol className="steps">{t.svc.how.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>

        <div className="place-side">
          <aside className="car-reserve" id="reserve">
            <p><span className="big"><Price amount={car.price} rate={rate} strong /></span> {t.svc.perDay}</p>
            <RentalOptions car={car} rental={rental} onChange={change} />
            {quote && <CarPriceLines quote={quote} />}
            {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
            {!quote && !error && !waiting && <p className="muted">{t.loading}</p>}
            <a className="button" href={bookHref} aria-disabled={!quote}>{t.svc.reserve}</a>
            <p className="muted">{t.feeNote}</p>
            <ReportListing placeId={car.id} service />
          </aside>
        </div>
      </div>

      <div className="reserve-bar">
        {quote
          ? <span><strong>{money(quote.total)}</strong> {t.totals.total} · {daysText(t, quote.days)}</span>
          : <span><strong>{money(car.price)}</strong> {t.svc.perDay}</span>}
        <a className="button" href={quote ? bookHref : '#reserve'} onClick={(e) => { if (!quote) { e.preventDefault(); document.getElementById('reserve')?.scrollIntoView() } }}>{t.svc.reserve}</a>
      </div>
    </article>
  )
}
