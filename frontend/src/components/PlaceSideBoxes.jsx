import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { useLang } from '../i18n/index.js'
import { talkApi } from '../talkApi.js'
import { AreaMap } from './MapView.jsx'
import PlaceCard from './PlaceCard.jsx'

/** Distance in km between two [lat, lng] points. */
/** The address is a route (#/...): a plain "#word" link would leave the page ("Page not found"), so scroll instead (FE4-01). */
function scrollTo(event) {
  event.preventDefault()
  document.getElementById(event.currentTarget.getAttribute('href').slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function km([lat1, lng1], [lat2, lng2]) {
  const rad = (d) => (d * Math.PI) / 180
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

const distanceText = (t, d) => (d < 1 ? t.placeInfo.underOneKm : t.placeInfo.kmAway.replace('{km}', d < 10 ? d.toFixed(1) : Math.round(d)))

function scoreWord(t, rating) {
  if (rating >= 4.7) return t.placeInfo.words.exceptional
  if (rating >= 4.4) return t.placeInfo.words.excellent
  if (rating >= 4.0) return t.placeInfo.words.veryGood
  if (rating >= 3.5) return t.placeInfo.words.good
  return t.placeInfo.words.rated
}

/** The reviews box: score, how many gave each number of stars, and what guests said. */
export function ReviewsBox({ place }) {
  const { t } = useLang()
  const p = t.placeInfo
  const [reviews, setReviews] = useState(null)
  useEffect(() => {
    let stale = false
    talkApi.placeReviews(place.id).then((r) => !stale && setReviews(r)).catch(() => !stale && setReviews([]))
    return () => { stale = true }
  }, [place.id])

  const count = place.review_count || 0
  if (!count) {
    return (
      <section className="side-box">
        <h2>{p.reviewsTitle}</h2>
        <p className="muted">{p.noReviewsYet}</p>
      </section>
    )
  }
  const byStars = [5, 4, 3, 2, 1].map((n) => [n, (reviews ?? []).filter((r) => r.stars === n).length])
  const most = Math.max(1, ...byStars.map(([, c]) => c))
  const quotes = (reviews ?? []).filter((r) => r.text).slice(0, 3)
  return (
    <section className="side-box">
      <div className="score-head">
        <span className="score">{place.rating.toFixed(1)}</span>
        <span>
          <strong>{scoreWord(t, place.rating)}</strong>
          <span className="muted">{count === 1 ? p.oneReview : p.reviewsCount.replace('{n}', count)}</span>
        </span>
        <a href="#reviews" className="side-link" onClick={scrollTo}>{p.seeAll}</a>
      </div>
      <dl className="star-bars">
        {byStars.map(([n, c]) => (
          <div key={n}>
            <dt>{p.starsN.replace('{n}', n)}</dt>
            <dd><span className="bar"><span style={{ width: `${(c / most) * 100}%` }} /></span><span className="muted">{c}</span></dd>
          </div>
        ))}
      </dl>
      {quotes.length > 0 && (
        <>
          <h3>{p.guestsSaid}</h3>
          <ul className="quotes">
            {quotes.map((r) => (
              <li key={r.id}>
                <q dir="auto">{r.text.length > 110 ? `${r.text.slice(0, 107)}…` : r.text}</q>
                <span className="muted"><bdi>{r.guest_name}</bdi> · {'★'.repeat(r.stars)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/** The location box: a map of the area, how far from the city centre, parking. */
export function LocationBox({ place, meta }) {
  const { t, tr } = useLang()
  const p = t.placeInfo
  if (place.lat == null) return null
  const city = meta?.cities?.[place.city]
  const centre = city?.centre
  const fromCentre = centre ? km([place.lat, place.lng], centre) : null
  const cityName = city ? tr(city.name) : ''
  return (
    <section className="side-box" id="location">
      <h2>{p.locationTitle}</h2>
      <AreaMap lat={place.lat} lng={place.lng} label={t.whereYoullBe} />
      <p><strong>{tr(place.where)}</strong></p>
      {city && <p className="muted">{cityName} · {tr(city.landmark)}</p>}
      {fromCentre != null && (
        <p>{fromCentre < 1.5 ? p.inCentre.replace('{city}', cityName) : p.fromCentre.replace('{km}', Math.round(fromCentre)).replace('{city}', cityName)}</p>
      )}
      <p className="between"><span>{p.parking}</span>
        {place.amenities.includes('parking') ? <strong className="good">{p.available}</strong> : <span className="muted">{p.notListed}</span>}
      </p>
      <p className="muted small">{t.approxLocation}</p>
      <a href="#nearby" className="side-link" onClick={scrollTo}>{p.seeNearby}</a>
    </section>
  )
}

/** Other places in the same city, closest first. */
export function NearbyPlaces({ place, meta, dates }) {
  const { t, tr } = useLang()
  const [nearby, setNearby] = useState(null)
  useEffect(() => {
    let stale = false
    const params = { city: place.city }
    if (dates.check_in && dates.check_out) Object.assign(params, { check_in: dates.check_in, check_out: dates.check_out })
    api.places(params)
      .then((list) => {
        if (stale || place.lat == null) return
        const here = [place.lat, place.lng]
        setNearby(list.filter((x) => x.id !== place.id && x.lat != null)
          .map((x) => ({ ...x, distance: km(here, [x.lat, x.lng]) }))
          .sort((a, b) => a.distance - b.distance)
          .slice(0, 4))
      })
      .catch(() => !stale && setNearby([]))
    return () => { stale = true }
  }, [place.id, dates.check_in, dates.check_out])

  if (!nearby?.length) return null
  return (
    <section className="nearby" id="nearby">
      <h2>{t.placeInfo.nearbyTitle.replace('{area}', tr(place.where))}</h2>
      <div className="grid nearby-grid">
        {nearby.map((x) => (
          <div key={x.id} className="nearby-item">
            <PlaceCard place={x} meta={meta} active={false} onActive={() => {}} dates={dates} />
            <span className="muted nearby-distance">{distanceText(t, x.distance)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
