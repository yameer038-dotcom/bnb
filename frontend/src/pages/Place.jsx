import { money, useLang } from '../i18n.js'
import { PlacePicture } from '../components/Art.jsx'

export default function Place({ place }) {
  const { lang, t } = useLang()
  return (
    <article className="narrow">
      <a className="back" href="#/">{t.back}</a>
      <PlacePicture type={place.type} />
      <h1>{place.name[lang]}</h1>
      <p className="muted">{place.where[lang]}</p>
      <p>{t.guests}: {place.max_guests} · {t.bedrooms}: {place.bedrooms}</p>
      <p>{place.about[lang]}</p>
      <p className="muted">{t.amenities}</p>
      <div className="between">
        <span><strong className="big">{money(place.price)}</strong> {t.night}</span>
        <a className="button" href={`#/book/${place.id}`}>{t.bookNow}</a>
      </div>
      <h2>{t.howTitle}</h2>
      <ol>{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
    </article>
  )
}
