import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { fill, talkApi } from '../talkApi.js'
import { servicesApi } from '../servicesApi.js'

/**
 * Contacts of accepted bookings and which trips may be reviewed, by booking reference.
 * Reloaded whenever the list of requests changes (for example after accepting one).
 */
export function useTripExtras(host, items) {
  const [contacts, setContacts] = useState({})
  const [reviews, setReviews] = useState({})
  useEffect(() => {
    if (!items) return
    const byRef = (list) => Object.fromEntries(list.map((x) => [x.reference, x]))
    // Stays and services (cars) each have their own handover list.
    Promise.all([talkApi.handover(), servicesApi.handover().catch(() => [])]).then(([a, b]) => setContacts(byRef([...a, ...b]))).catch(() => {})
    if (!host) talkApi.tripReviews().then((list) => setReviews(byRef(list))).catch(() => {})
  }, [host, items])
  return { contacts, reviews, setReviews }
}

/** The other person's phone once a booking is accepted, and WhatsApp for the guest. */
function Handover({ contact }) {
  const { t } = useLang()
  if (!contact.phone) return <p className="note">{t.handNoPhone}</p>
  const text = fill(t.handWaText, { ref: contact.reference })
  return (
    <div className="handover">
      <span>
        {contact.role === 'guest' ? t.handHostPhone : t.handGuestPhone}
        {contact.name && <> (<bdi>{contact.name}</bdi>)</>}:{' '}
        <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} dir="ltr">{contact.phone}</a>
      </span>
      {contact.role === 'guest' && contact.whatsapp && (
        <a
          className="button whatsapp"
          href={`https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.handWhatsApp}
        </a>
      )}
    </div>
  )
}

function ReviewForm({ reference, onDone }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const [stars, setStars] = useState(0)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!open) return <button type="button" className="outline" onClick={() => setOpen(true)}>{t.reviewWrite}</button>

  async function submit(e) {
    e.preventDefault()
    if (!stars) return setError('bad_stars')
    setBusy(true)
    setError('')
    try {
      await talkApi.writeReview(reference, stars, text)
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <fieldset className="star-picker">
        <legend>{t.reviewStars}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n <= stars}
            aria-label={fill(t.reviewStarsLabel, { n })}
            onClick={() => setStars(n)}
          >
            ★
          </button>
        ))}
      </fieldset>
      <label>
        {t.reviewText}
        <textarea className="field" dir="auto" value={text} minLength={10} maxLength={1000} required onChange={(e) => setText(e.target.value)} />
        <span className="muted">{t.reviewHint}</span>
      </label>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      <button type="submit" className="button" disabled={busy}>{t.reviewSend}</button>
    </form>
  )
}

/** What a request card shows for messages, the handover and reviews. */
export default function TripExtras({ item, host, extras }) {
  const { t } = useLang()
  const contact = item.status === 'accepted' ? extras.contacts[item.reference] : null
  const review = host ? null : extras.reviews[item.reference]
  const reviewed = () => extras.setReviews((all) => ({ ...all, [item.reference]: { reference: item.reference, state: 'done' } }))
  return (
    <>
      {contact && <Handover contact={contact} />}
      {review?.state === 'can' && <ReviewForm reference={item.reference} onDone={reviewed} />}
      {review?.state === 'done' && <p className="muted">{t.reviewDone}</p>}
    </>
  )
}
