import { money, useLang } from '../i18n/index.js'
import { PlacePicture } from '../components/Art.jsx'

export default function Place({ place }) {
  const { t, tr } = useLang()
  return (
    <article className="narrow">
      <a className="back" href="#/">{t.back}</a>
      <PlacePicture type={place.type} />
      <h1>{tr(place.name)}</h1>
      <p className="muted">{tr(place.where)}</p>
      <p>{t.guests}: {place.max_guests} · {t.bedrooms}: {place.bedrooms}</p>
      <p>{tr(place.about)}</p>
      {place.amenities.length > 0 && <p className="muted">{place.amenities.map((a) => t.amenityNames[a]).join(' · ')}</p>}
      <div className="between">
        <span><strong className="big">{money(place.price)}</strong> {t.night}</span>
        <a className="button" href={`#/book/${place.id}`}>{t.bookNow}</a>
      </div>
      <h2>{t.howTitle}</h2>
      <ol>{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
    </article>
  )
}
