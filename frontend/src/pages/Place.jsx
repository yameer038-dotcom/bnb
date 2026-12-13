import { money, useLang } from '../i18n/index.js'
import Cover from '../components/Cover.jsx'
import { amenityIcons } from '../components/Icons.jsx'

export default function Place({ place }) {
  const { t, tr } = useLang()
  const extra = place.photos.slice(1, 5)
  const bookHref = `#/book/${place.id}`

  return (
    <article className="place">
      <a className="back" href="#/">{t.back}</a>
      <h1>{tr(place.name)}</h1>
      <p className="muted">{tr(place.where)}</p>

      <div className={`gallery-grid count-${extra.length}`}>
        <Cover place={place} />
        {extra.map((url, i) => <img key={url} src={url} alt={`${t.photoOf} ${i + 2}`} loading="lazy" />)}
      </div>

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
          <section>
            <h2>{t.howTitle}</h2>
            <ol className="steps">{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
          </section>
        </div>

        <aside className="reserve-card">
          <p><strong className="big">{money(place.price)}</strong> {t.night}</p>
          <a className="button" href={bookHref}>{t.reserve}</a>
          <p className="muted">{t.feeNote}</p>
          <p className="muted">{t.payOptions}</p>
        </aside>
      </div>

      <div className="reserve-bar">
        <span><strong>{money(place.price)}</strong> {t.night}</span>
        <a className="button" href={bookHref}>{t.reserve}</a>
      </div>
    </article>
  )
}
