import { useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'

/**
 * "★ 4.8 (12)", or nothing when there are no reviews yet.
 * Use <Rating place={place} /> or <Rating rating={4.8} count={12} />.
 */
export default function Rating({ place, rating = place?.rating, count = place?.review_count }) {
  const { t } = useLang()
  if (rating == null || !count) return null
  const value = Number(rating).toFixed(1)
  return (
    <span className="rating" dir="ltr" title={fill(t.reviewsCount, { n: count })}>
      <span aria-hidden="true">★</span> {value} <span className="muted">({count})</span>
    </span>
  )
}

/** Five stars, filled up to `stars`. */
export function Stars({ stars }) {
  const { t } = useLang()
  return (
    <span className="stars" role="img" aria-label={fill(t.reviewStarsLabel, { n: stars })} dir="ltr">
      {'★'.repeat(stars)}<span className="stars-off">{'★'.repeat(5 - stars)}</span>
    </span>
  )
}
