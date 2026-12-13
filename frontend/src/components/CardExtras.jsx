import { useLang } from '../i18n/index.js'
import { sypAmount } from '../price.js'
import DayUseTag from './DayUseTag.jsx'
import { useRate } from './Price.jsx'
import Rating from './Rating.jsx'
import SaveButton from './SaveButton.jsx'

/**
 * Extras other features add to a place card, by `slot`:
 * - "photo": over the photo, top end corner: the heart and the day-use tag
 *   (the only slot outside the card's link, so the only one with buttons)
 * - "title": after the title row: the star rating
 * - "price": after the price line: the price in Syrian pounds, when a rate is set
 */
export default function CardExtras({ place, slot }) {
  const { tr } = useLang()
  if (slot === 'photo') {
    return (
      <>
        <SaveButton placeId={place.id} name={tr(place.name)} />
        <DayUseTag place={place} />
      </>
    )
  }
  if (slot === 'title') return <Rating place={place} />
  if (slot === 'price') return <Pounds amount={place.price} />
  return null
}

function Pounds({ amount }) {
  const { t, lang } = useLang()
  const rate = useRate()
  const pounds = amount == null ? null : sypAmount(amount, rate, lang)
  return pounds ? <span className="muted syp"><bdi>≈ {pounds} {t.syp}</bdi></span> : null
}
