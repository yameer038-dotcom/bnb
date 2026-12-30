import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { hashParams, stayQuery } from '../stayDates.js'
import { EventsDuring } from '../components/EventParts.jsx'
import { nightsText } from '../components/PlaceCard.jsx'
import { LocationBox, NearbyPlaces, ReviewsBox } from '../components/PlaceSideBoxes.jsx'
import DayUseTag from '../components/DayUseTag.jsx'
import Price, { useRate } from '../components/Price.jsx'
import ReportListing from '../components/ReportListing.jsx'
import { AskUs, HostSection, HouseRules } from '../components/TrustParts.jsx'
import Cover from '../components/Cover.jsx'
import { areaPhotosFor } from '../areaPhotos.js'
import { amenityIcons } from '../components/Icons.jsx'
import Rating from '../components/Rating.jsx'
import PlaceReviews from '../components/PlaceReviews.jsx'
import SaveButton from '../components/SaveButton.jsx'
import PowerWater, { PlaceTags } from '../components/PowerWater.jsx'
import { LiftSection } from '../components/TravelFit.jsx'
import { useDataSaver } from '../dataSaver.js'
import CarsForStay from '../components/CarsForStay.jsx'
import AskPlace from '../components/AskPlace.jsx'
import { DEMO } from '../demo.js'

export default function Place({ place, meta }) {
  const { t, tr } = useLang()
  useDataSaver() // redraw with the right photo size when data saver changes
  const area = place.photos.length ? [] : areaPhotosFor(place, 5)
  const extra = area.length ? area.slice(1).map((p) => p.url) : place.photos.slice(1, 5)
  const dates = hashParams()
  const bookHref = `#/book/${place.id}${stayQuery(dates)}`
  // With dates from search, the exact total for them, as the booking will charge.
  const [quote, setQuote] = useState(null)
  useEffect(() => {
    setQuote(null)
    if (!dates.check_in || !dates.check_out) return
    let stale = false
    api.quote({ place_id: place.id, check_in: dates.check_in, check_out: dates.check_out, guests: Number(dates.guests) || 1, kind: 'night' })
      .then((q) => !stale && setQuote(q))
      .catch((e) => !stale && setQuote({ error: e.message }))
    return () => { stale = true }
  }, [place.id, dates.check_in, dates.check_out, dates.guests])
  const rate = useRate()

  return (
    <article className="place">
      <a className="back" href="#/browse">{t.back}</a>
      <h1>{tr(place.name)}</h1>
      <p className="muted place-facts"><Rating place={place} /> {tr(place.where)} · {t.guests}: {place.max_guests} · {t.bedrooms}: {place.bedrooms}</p>
      <PlaceTags place={place} checkIn={dates.check_in} />

      <div className="gallery-wrap">
        <div className={`gallery-grid count-${extra.length}`}>
          <Cover place={place} full />
          {extra.map((url, i) => <img key={url} src={url} alt={`${t.photoOf} ${i + 2}`} loading="lazy" />)}
        </div>
        <SaveButton placeId={place.id} name={tr(place.name)} />
      </div>
      {area.length > 0 && (
        <p className="photo-credit muted">
          {t.areaNote}{' '}
          {area.map((p, i) => (
            <span key={p.page}>
              {i > 0 && ' · '}
              <bdi><a href={p.page} target="_blank" rel="noopener noreferrer">{p.author}</a>, {p.licence}</bdi>
            </span>
          ))}
        </p>
      )}

      <div className="place-body">
        <div className="place-main">
          <section>
            <h2>{t.aboutPlace}</h2>
            <p>{tr(place.about)}</p>
          </section>
          {place.amenities.length > 0 && (
            <section>
              <h2>{t.amenitiesTitle}</h2>
              <ul className="amenities">
                {place.amenities.map((a) => {
                  const AmenityIcon = amenityIcons[a]
                  return <li key={a}>{AmenityIcon && <AmenityIcon />}{t.amenityNames[a]}</li>
                })}
              </ul>
            </section>
          )}
          <PowerWater place={place} />
          <LiftSection place={place} />
          <HostSection place={place} />
          <HouseRules place={place} checkIn={dates.check_in} />
          {!DEMO && <AskPlace key={place.id} place={place} />}
          <CarsForStay place={place} dates={dates} meta={meta} />
          <EventsDuring city={place.city} start={dates.check_in} end={dates.check_out} meta={meta} />
          <div id="reviews"><PlaceReviews place={place} /></div>
          <section>
            <h2>{t.howTitle}</h2>
            <ol className="steps">{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>

        <div className="place-side">
        <aside className="reserve-card">
          <p><span className="big"><Price amount={place.price} rate={rate} strong /></span> {t.night}</p>
          {quote && !quote.error && (
            <p className="stay-total"><span>{t.totals.totalFor.replace('{nights}', nightsText(t, quote.nights))}</span> <strong>{money(quote.total)}</strong></p>
          )}
          {quote?.error && <p className="note">{['dates_taken', 'dates_blocked'].includes(quote.error) ? t.totals.notFree : (t.errors[quote.error] ?? t.errors.server)}</p>}
          {!dates.check_in && <p className="muted">{t.totals.pickDates}</p>}
          <DayUseTag place={place} />
          <a className="button" href={bookHref}>{t.reserve}</a>
          <p className="muted">{t.feeNote}</p>
          <p className="muted">{t.payOptions}</p>
          <AskUs place={place} checkIn={dates.check_in} checkOut={dates.check_out} />
          <ReportListing placeId={place.id} />
        </aside>
        {/* Phones hide the card above (they show a Reserve bar), so these come again here (E2E-07). */}
        <div className="place-phone-extras">
          <p className="muted">{t.feeNote}</p>
          <p className="muted">{t.payOptions}</p>
          <AskUs place={place} checkIn={dates.check_in} checkOut={dates.check_out} />
          <ReportListing placeId={place.id} />
        </div>
        <ReviewsBox place={place} />
        <LocationBox place={place} meta={meta} />
        </div>
      </div>

      <NearbyPlaces place={place} meta={meta} dates={dates} />

      <div className="reserve-bar">
        {quote && !quote.error
          ? <span><strong>{money(quote.total)}</strong> {t.totals.total} · {nightsText(t, quote.nights)}</span>
          : <span><Price amount={place.price} rate={rate} strong /> {t.night}</span>}
        <a className="button" href={bookHref}>{t.reserve}</a>
      </div>
    </article>
  )
}
