import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { datesText } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { CarPicture, daysText } from './CarParts.jsx'

/**
 * On a place page with dates: "Need a car for these dates?" with up to 3 cars free in
 * that city, cheapest first, each with its total and a link carrying the dates.
 */
export default function CarsForStay({ place, dates, meta }) {
  const { t, tr, lang } = useLang()
  const [cars, setCars] = useState([])
  const { check_in: start, check_out: end } = dates
  useEffect(() => {
    setCars([])
    if (!start || !end) return
    let stale = false
    servicesApi.cars({ city: place.city, start, end, limit: 3, sort: 'total' })
      .then((list) => !stale && setCars(list))
      .catch(() => {})
    return () => { stale = true }
  }, [place.city, start, end])

  if (!cars.length) return null
  const query = new URLSearchParams({ start, end })
  const city = tr(meta?.cities?.[place.city]?.name ?? {})
  return (
    <section className="cars-for-stay">
      <h2>{t.svc.needCar}</h2>
      <p className="muted">{fill(t.svc.needCarText, { city })}<bdi>{datesText(start, end, lang)}</bdi></p>
      <ul className="stay-cars">
        {cars.map((car) => (
          <li key={car.id}>
            <a href={`#/car/${car.id}?${query}`}>
              <span className="stay-car-pic"><CarPicture category={car.category} /></span>
              <span className="stack-tight">
                <strong><bdi className="wrap">{tr(car.title)}</bdi></strong>
                <span className="muted">{t.svc.categories[car.category]} · {fill(t.svc.seatCount, { n: car.seats })}{car.driver_price ? ` · ${t.svc.driverAvailable}` : ''}</span>
              </span>
              <span className="stay-car-price"><strong>{money(car.rental_total)}</strong> <span className="muted">{daysText(t, car.rental_days)}</span></span>
            </a>
          </li>
        ))}
      </ul>
      <a className="link-more" href={`#/cars?${new URLSearchParams({ city: place.city, start, end })}`}>{t.svc.seeAll}</a>
    </section>
  )
}
