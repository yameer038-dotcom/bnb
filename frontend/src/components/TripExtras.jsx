import { useEffect, useState } from 'react'
import { clearDraft, useDraft } from '../drafts.js'
import { firstName } from '../names.js'
import { useLang } from '../i18n/index.js'
import { fill, talkApi } from '../talkApi.js'
import { servicesApi } from '../servicesApi.js'
import { useUser } from '../auth.js'
import { dateText } from '../trustFormat.js'
import { WhatsAppButton } from './TrustParts.jsx'

/**
 * Contacts of accepted bookings and which trips may be reviewed, by booking reference.
 * Reloaded whenever the list of requests changes (for example after accepting one).
 */
export function useTripExtras(host, items) {
  const [contacts, setContacts] = useState({})
  const [reviews, setReviews] = useState({})
  useEffect(() => {
    if (!items) return
    let stale = false  // two refreshes (after accepting a request) can finish in the wrong order: only the newest may write (FE4-S2)
    const byRef = (list) => Object.fromEntries(list.map((x) => [x.reference, x]))
    // Stays and services (cars) each have their own handover list.
    // One list failing must not hide the other (stays and services each have their own).
    Promise.allSettled([talkApi.handover(), servicesApi.handover()]).then((lists) => {
      if (!stale) setContacts(byRef(lists.flatMap((l) => (l.status === 'fulfilled' ? l.value : []))))
    })
    if (!host) talkApi.tripReviews().then((list) => !stale && setReviews(byRef(list))).catch(() => {})
    return () => { stale = true }
  }, [host, items])
  return { contacts, reviews, setReviews }
}

/**
 * The other person's phone once a booking is accepted, and for the guest a WhatsApp button
 * to the host (or driver), with the message already written: who they are, what, and when.
 */
function Handover({ contact, item }) {
  const { t, tr, lang } = useLang()
  const { user } = useUser()
  if (!contact.phone) return <p className="note">{t.handNoPhone}</p>
  const name = (n) => (n ?? '').replace(/\s*\(.*?\)\s*/g, ' ').trim()
  const fields = { host: firstName(name(contact.name)), guest: name(item?.for_name || user?.name), home: tr(item?.place_name ?? {}),
    from: item ? dateText(item.check_in, lang) : '', to: item ? dateText(item.check_out, lang) : '' }
  const text = item ? fill(item.service ? t.wa.serviceText : t.wa.hostText, fields) : fill(t.handWaText, { ref: contact.reference })
  const label = ['transport', 'car_rental'].includes(item?.service) ? t.wa.driver : item?.service ? t.wa.provider : t.wa.host
  return (
    <div className="handover">
      <span>
        {contact.role === 'guest' ? t.handHostPhone : t.handGuestPhone}
        {contact.name && <> (<bdi>{contact.name}</bdi>)</>}:{' '}
        <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} dir="ltr">{contact.phone}</a>
      </span>
      {contact.role === 'guest' && contact.whatsapp && <WhatsAppButton digits={contact.whatsapp} text={text}>{label}</WhatsAppButton>}
    </div>
  )
}

function ReviewForm({ reference, onDone }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const [stars, setStars] = useDraft(`review:${reference}:stars`, 0)  // kept through a reload, gone once sent
  const [text, setText] = useDraft(`review:${reference}:text`, '')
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
      clearDraft(`review:${reference}:stars`)
      clearDraft(`review:${reference}:text`)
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
      {contact && <Handover contact={contact} item={item} />}
      {review?.state === 'can' && <ReviewForm reference={item.reference} onDone={reviewed} />}
      {review?.state === 'done' && <p className="muted">{t.reviewDone}</p>}
    </>
  )
}
