import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { hashParams, stayQuery } from '../stayDates.js'
import { nightsText } from '../components/PlaceCard.jsx'
import DayUseTag from '../components/DayUseTag.jsx'
import Price, { useRate } from '../components/Price.jsx'
import ReportListing from '../components/ReportListing.jsx'
import Cover from '../components/Cover.jsx'
import { areaPhotosFor } from '../areaPhotos.js'
import { amenityIcons } from '../components/Icons.jsx'
import { AreaMap } from '../components/MapView.jsx'
import Rating from '../components/Rating.jsx'
import ContactHost from '../components/ContactHost.jsx'
import PlaceReviews from '../components/PlaceReviews.jsx'
import SaveButton from '../components/SaveButton.jsx'
import PowerWater, { FamiliesBadge } from '../components/PowerWater.jsx'
import { useDataSaver } from '../dataSaver.js'

export default function Place({ place }) {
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
      <p className="muted"><Rating place={place} /> {tr(place.where)}</p>
      <FamiliesBadge place={place} />

      <div className="gallery-wrap">
        <div className={`gallery-grid count-${extra.length}`}>
          <Cover place={place} />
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
            <h2>{t.guests}: {place.max_guests} · {t.bedrooms}: {place.bedrooms}</h2>
          </section>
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
          {place.lat != null && (
            <section>
              <h2>{t.whereYoullBe}</h2>
              <p className="muted">{tr(place.where)}</p>
              <AreaMap lat={place.lat} lng={place.lng} label={t.whereYoullBe} />
              <p className="muted">{t.approxLocation}</p>
            </section>
          )}
          <PlaceReviews place={place} />
          <section>
            <h2>{t.howTitle}</h2>
            <ol className="steps">{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>

        <aside className="reserve-card">
          <p><span className="big"><Price amount={place.price} rate={rate} strong /></span> {t.night}</p>
          {quote && !quote.error && (
            <p className="stay-total"><span>{t.totals.totalFor.replace('{nights}', nightsText(t, quote.nights))}</span> <strong>{money(quote.total)}</strong></p>
          )}
          {quote?.error && <p className="note">{t.totals.notFree}</p>}
          {!dates.check_in && <p className="muted">{t.totals.pickDates}</p>}
          <DayUseTag place={place} />
          <a className="button" href={bookHref}>{t.reserve}</a>
          <p className="muted">{t.feeNote}</p>
          <p className="muted">{t.payOptions}</p>
          <ReportListing placeId={place.id} />
          <ContactHost placeId={place.id} />
        </aside>
      </div>

      <div className="reserve-bar">
        {quote && !quote.error
          ? <span><strong>{money(quote.total)}</strong> {t.totals.total} · {nightsText(t, quote.nights)}</span>
          : <span><Price amount={place.price} rate={rate} strong /> {t.night}</span>}
        <a className="button" href={bookHref}>{t.reserve}</a>
      </div>
    </article>
  )
}
