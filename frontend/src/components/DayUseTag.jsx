import { money, useLang } from '../i18n/index.js'

/** "Day use from $X" for a place that offers day use; nothing otherwise. For place cards. */
export default function DayUseTag({ place }) {
  const { t } = useLang()
  if (!place.day_use_price) return null
  return <span className="day-use-tag">{t.cal.dayUseFrom.replace('{price}', money(place.day_use_price))}</span>
}
