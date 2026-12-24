import { areaPhotosFor } from '../areaPhotos.js'
import { sizedPhoto, useDataSaver } from '../dataSaver.js'
import { useLang } from '../i18n/index.js'
import { PlacePicture } from './Art.jsx'

/**
 * The place's cover photo. Without photos of its own, guest pages show a photo of
 * its area, tagged as such; host pages (area={false}) show the drawn picture.
 */
// Photos hosts upload come in two sizes (see backend/app/photos.py); lists use the small one.
const small = (url) => (/\/uploads\/[0-9a-f]+\.webp$/.test(url) ? url.replace(/\.webp$/, '-sm.webp') : url)

export default function Cover({ place, area = true, tag = false, full = false, thumb = false }) {
  const { t } = useLang()
  useDataSaver() // redraw with the right photo size when data saver changes
  if (place.photos?.length) return <img className="picture" src={full ? place.photos[0] : small(place.photos[0])} alt="" loading="lazy" />
  const photo = area && areaPhotosFor(place, 1)[0]
  if (!photo) return <PlacePicture type={place.type ?? 'house'} />
  return (
    <>
      <img className="picture" src={thumb ? sizedPhoto(photo.url, true) : photo.url} alt="" loading="lazy" />
      {tag && <span className="area-tag">{t.areaPhoto}</span>}
    </>
  )
}
