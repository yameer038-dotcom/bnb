import ReportListing from '../components/ReportListing.jsx'
import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams, today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { DriverLanguages, DriverPicture, PayAndSend, QuoteLines, usePointName, useQuote } from '../components/ServiceParts.jsx'
import { PointOptions, rideQuery } from './Transport.jsx'

const inDays = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

/** The driver's routes with prices: airports, other cities, inside the city. */
function routes(driver) {
  return [
    ...Object.entries(driver.airport_prices).map(([a, price]) => [`airport_${a}`, price]),
    ...Object.entries(driver.city_prices).map(([c, price]) => [c, price]),
  ]
}

/** #/ride/:id (and #/ride/:id/book): the driver, their routes and prices, and the ride request. */
export default function Ride({ id, meta }) {
  const { t } = useLang()
  const [state, setState] = useState({ driver: null, error: '' })
  useEffect(() => {
    let stale = false
    servicesApi.driver(id).then((driver) => !stale && setState({ driver, error: '' })).catch((e) => !stale && setState({ driver: null, error: e.message }))
    return () => { stale = true }
  }, [id])
  if (state.error) return <p className="note error" role="alert">{t.errors[state.error] ?? t.errors.server}</p>
  if (!state.driver || !meta) return <p>{t.loading}</p>
  return <RideDetails driver={state.driver} meta={meta} />
}

function RideDetails({ driver, meta }) {
  const { t, tr } = useLang()
  const name = usePointName(meta)
  const p = hashParams()
  // Without a route in the address: the driver's first airport to their city, else their first city route.
  const airport = Object.keys(driver.airport_prices)[0]
  const [ride, setRide] = useState(() => ({
    date: p.date || inDays(7), time: p.time || '12:00',
    start: p.start || (airport ? `airport_${airport}` : driver.city),
    end: p.end || (airport ? driver.city : Object.keys(driver.city_prices)[0] ?? driver.city),
    passengers: Number(p.passengers) || 1, flight: p.flight ?? '', note: '',
  }))
  const set = (changes) => {
    const next = { ...ride, ...changes }
    setRide(next)
    window.history.replaceState(null, '', `#/ride/${driver.id}${rideQuery(next)}`)
  }
  const body = { driver_id: driver.id, ...ride, passengers: Number(ride.passengers) || 1 }
  // Free text is not priced: typing it must not ask for a new quote or reset a sent request.
  const { note: _note, flight: _flight, ...priced } = body
  const { quote, error } = useQuote(servicesApi.rideQuote, priced)
  const toAirport = ride.start.startsWith('airport_')

  return (
    <article className="place car-page">
      <a className="back" href={`#/transport${rideQuery({ start: ride.start, end: ride.end })}`}>{t.more.allDrivers}</a>
      <h1><bdi className="wrap">{tr(driver.title)}</bdi></h1>
      <p className="muted">{tr(driver.area)}{driver.provider_name && <> · {t.more.company}: <bdi>{driver.provider_name}</bdi></>}</p>
      <div className="car-hero"><DriverPicture vehicle={driver.vehicle} label={driver.make_model} /></div>

      <div className="place-body">
        <div className="place-main">
          <ul className="car-facts">
            <li>{t.more.vehicles[driver.vehicle]}: {driver.make_model}</li>
            <li>{fill(t.more.seatsUpTo, { n: driver.seats })}</li>
          </ul>
          {tr(driver.about) && <p>{tr(driver.about)}</p>}
          {driver.languages.length > 0 && (
            <section>
              <h2>{t.more.speaks}</h2>
              <DriverLanguages codes={driver.languages} />
            </section>
          )}
          <section>
            <h2>{t.more.routesTitle}</h2>
            <ul className="delivery-list">
              {routes(driver).map(([point, price]) => (
                <li key={point} className="between">
                  <span>{name(driver.city)} ⇄ {name(point)}</span><strong>{money(price)}</strong>
                </li>
              ))}
              {driver.in_city_price != null && (
                <li className="between"><span>{fill(t.more.inCity, { city: name(driver.city) })}</span><strong>{money(driver.in_city_price)}</strong></li>
              )}
            </ul>
          </section>
          <section>
            <h2>{t.more.howTitle}</h2>
            <ol className="steps">{t.more.rideHow.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>

        <div className="place-side">
          <aside className="car-reserve" id="reserve">
            <h2>{t.more.rideTitle}</h2>
            <div className="two">
              <label>{t.more.from}
                <select className="field" value={ride.start} onChange={(e) => set({ start: e.target.value })}><PointOptions meta={meta} /></select>
              </label>
              <label>{t.more.to}
                <select className="field" value={ride.end} onChange={(e) => set({ end: e.target.value })}><PointOptions meta={meta} /></select>
              </label>
            </div>
            <div className="two">
              <label>{t.more.date}
                <input className="field" type="date" min={today()} value={ride.date} onChange={(e) => set({ date: e.target.value })} />
              </label>
              <label>{t.more.time}
                <input className="field" type="time" value={ride.time} onChange={(e) => set({ time: e.target.value })} />
              </label>
            </div>
            <label>{t.more.passengers}
              <input className="field" type="number" min="1" max={driver.seats} value={ride.passengers} onChange={(e) => set({ passengers: e.target.value })} />
            </label>
            {toAirport && (
              <label>{t.more.flight}
                <input className="field" dir="ltr" maxLength={20} value={ride.flight} onChange={(e) => set({ flight: e.target.value })} />
              </label>
            )}
            <label>{t.more.note}
              <input className="field" maxLength={160} value={ride.note} onChange={(e) => set({ note: e.target.value })} />
            </label>
            {quote && <QuoteLines quote={quote} laterLabel={t.more.payOnRide} later={quote.pay_on_ride} />}
            <PayAndSend quote={quote} quoteError={error} requestKey={JSON.stringify(priced)}
              send={(pay) => servicesApi.bookRide({ ...body, ...pay })} />
            <ReportListing placeId={driver.id} service />
          </aside>
        </div>
      </div>
    </article>
  )
}
