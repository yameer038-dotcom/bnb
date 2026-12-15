import { money, useLang } from '../i18n/index.js'
import { CarPicture, carFacts, daysText } from './CarParts.jsx'
import { Approx } from './Price.jsx'
import { VerifiedPill } from './TrustParts.jsx'

/** A car in the results: the drawn car, its facts, and the total for the dates or the price per day. */
export default function CarCard({ car, query = '' }) {
  const { t, tr } = useLang()
  const title = tr(car.title)
  return (
    <article className="card car-card">
      <a className="card-link" href={`#/car/${car.id}${query}`}>
        <span className="card-photo">
          <CarPicture category={car.category} />
          {car.verified && <VerifiedPill />}
          {car.driver_price ? <span className={`badge${car.verified ? ' badge-bottom' : ''}`}>{t.svc.driverAvailable}</span> : null}
        </span>
        <span className="card-head">
          <span className="card-title"><bdi className="wrap">{title}</bdi> <span className="muted">· {car.year}</span></span>
          <span className="card-area">{tr(car.area)}</span>
        </span>
        <span className="muted">{carFacts(t, car).slice(0, 3).join(' · ')}</span>
        {car.rental_total != null ? (
          <span className="card-price">
            <strong>{money(car.rental_total)}</strong> {t.totals.total} · {daysText(t, car.rental_days)}<Approx amount={car.rental_total} />
            <span className="muted card-nightly"> ({money(car.price)} {t.svc.perDay})</span>
          </span>
        ) : (
          <span className="card-price"><strong>{money(car.price)}</strong> {t.svc.perDay}<Approx amount={car.price} /></span>
        )}
        {car.provider_name && <span className="muted">{t.svc.provider}: <bdi>{car.provider_name}</bdi></span>}
      </a>
    </article>
  )
}
