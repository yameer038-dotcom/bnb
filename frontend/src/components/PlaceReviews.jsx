import { useEffect, useRef, useState } from 'react'
import { clearDraft, useDraft } from '../drafts.js'
import { intlLocale } from '../intlLocale.js'
import { useLang } from '../i18n/index.js'
import { fill, talkApi } from '../talkApi.js'
import Rating, { Stars } from './Rating.jsx'
import ReviewSummary from './ReviewSummary.jsx'

function When({ iso }) {
  const { lang } = useLang()
  return <time dateTime={iso}>{new Intl.DateTimeFormat(intlLocale(lang), { month: 'long', year: 'numeric' }).format(new Date(iso))}</time>
}

function ReplyForm({ review, onDone }) {
  const { t } = useLang()
  const [text, setText] = useDraft(`reply:${review.id}`, '')  // kept through a reload, gone once sent
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onDone(await talkApi.reply(review.id, text))
      clearDraft(`reply:${review.id}`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label>
        {t.reviewReply}
        <textarea className="field" dir="auto" value={text} maxLength={1000} required onChange={(e) => setText(e.target.value)} />
      </label>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <button type="submit" className="outline" disabled={busy}>{t.reviewReplySend}</button>
    </form>
  )
}

/** The place page's reviews: average, count, and each review with the host's reply. */
export default function PlaceReviews({ place }) {
  const { t } = useLang()
  const [reviews, setReviews] = useState(null)
  const [failed, setFailed] = useState(false)
  const listRef = useRef(null)

  useEffect(() => {
    talkApi.placeReviews(place.id).then(setReviews).catch(() => setFailed(true))  // not "no reviews": it did not load (FE4-08)
  }, [place.id])

  const replaced = (updated) => setReviews((list) => list.map((r) => (r.id === updated.id ? updated : r)))

  return (
    <section className="reviews">
      <h2>
        {t.reviewsTitle}
        {place.review_count > 0 && <> <Rating place={place} /></>}
      </h2>
      {place.review_count >= 5 && (
        <ReviewSummary placeId={place.id} onRead={() => { listRef.current?.scrollIntoView({ behavior: 'smooth' }); listRef.current?.focus({ preventScroll: true }) }} />
      )}
      {failed && <p className="note error" role="alert">{t.errors.server}</p>}
      {reviews?.length === 0 && <p className="muted">{t.reviewsNone}</p>}
      {reviews?.length > 0 && (
        <ul className="review-list" ref={listRef} tabIndex={-1}>
          {reviews.map((review) => (
            <li key={review.id}>
              <div className="between">
                <strong><bdi>{review.guest_name}</bdi></strong>
                <span className="muted"><When iso={review.created_at} /></span>
              </div>
              <Stars stars={review.stars} />
              <p className="plain" dir="auto">{review.text}</p>
              {review.reply && (
                <div className="review-reply">
                  <strong>{t.reviewReplyFrom}</strong>
                  <p className="plain" dir="auto">{review.reply}</p>
                </div>
              )}
              {review.can_reply && <ReplyForm review={review} onDone={replaced} />}
            </li>
          ))}
        </ul>
      )}
      {place.review_count > 0 && reviews === null && <p className="muted">{fill(t.reviewsCount, { n: place.review_count })}</p>}
    </section>
  )
}
