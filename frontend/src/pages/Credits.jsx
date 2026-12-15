import { allAreaPhotos } from '../areaPhotos.js'
import { useLang } from '../i18n/index.js'
import BackLink from '../components/BackLink.jsx'

export default function Credits() {
  const { t } = useLang()
  const photos = Object.values(allAreaPhotos).flat()
  const unique = [...new Map(photos.map((p) => [p.page, p])).values()]
  return (
    <section className="narrow stack credits">
      <BackLink />
      <h1>{t.photoCredits}</h1>
      <p>{t.creditsIntro}</p>
      <ul>
        {unique.map((p) => (
          <li key={p.page}>
            <a href={p.page} target="_blank" rel="noopener noreferrer">
              <img src={p.url.replace('/960px-', '/120px-')} alt="" loading="lazy" />
            </a>
            <span><bdi>{p.author}</bdi> · {p.licence} · <a href={p.page} target="_blank" rel="noopener noreferrer">Wikimedia Commons</a></span>
          </li>
        ))}
      </ul>
    </section>
  )
}
