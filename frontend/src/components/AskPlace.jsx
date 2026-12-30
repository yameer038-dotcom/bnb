import { useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'
import { timeText } from '../trustFormat.js'

/** What the listing fields say about one topic, in the guest's language. */
function ruleText(s, lang, { topic, values }) {
  if (!values) return fill(s.unknownAbout, { topic: s.topics[topic] })
  if (topic === 'wifi' || topic === 'parking') return s[topic]
  if (topic === 'guests') return fill(s.guests, { n: values.max_guests })
  if (topic === 'checkin') return fill(s.checkin, { in: timeText(values.check_in_time, lang), out: timeText(values.check_out_time, lang) })
  if (topic === 'price') {
    return [
      fill(s.price, { price: money(values.price) }),
      values.weekend_price && fill(s.weekend, { price: money(values.weekend_price) }),
      values.min_nights > 1 && fill(s.minNights, { n: values.min_nights }),
    ].filter(Boolean).join(' ')
  }
  return [
    values.power_hours != null && fill(s.powerHours, { n: values.power_hours }),
    values.generator === true && s.generator,
    values.generator === false && s.noGenerator,
    values.solar && s.solar,
  ].filter(Boolean).join(' ')
}

/** Where the model's answer came from, so a guest's opinion is not read as the host's word. */
function sourceText(s, facts) {
  const reviews = facts.filter((f) => f.startsWith('review_')).length
  if (!reviews) return s.fromListing
  return reviews === facts.length ? s.fromReviews : s.fromBoth
}

function Reply({ reply }) {
  const { t, lang } = useLang()
  const s = t.askPlace
  if (reply.private) return <p>{s.private} {s.unknown}</p>
  if (reply.source === 'ai' && reply.known) {
    return (
      <>
        <p className="wrap" dir="auto">{reply.answer}</p>
        <p className="muted">{sourceText(s, reply.facts)}</p>
      </>
    )
  }
  if (!reply.known) return <p>{s.unknown}</p>
  return (
    <>
      {reply.items.map((item) => <p key={item.topic}>{ruleText(s, lang, item)}</p>)}
      <p className="muted">{s.fromListing}</p>
    </>
  )
}

export default function AskPlace({ place }) {
  const { t, lang } = useLang()
  const s = t.askPlace
  const [question, setQuestion] = useState('')
  const [reply, setReply] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setError('')
    setReply(null)
    try {
      setReply(await api.askPlace(place.id, question, lang))
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return (
    <section className="ask-place">
      <h2>{s.title}</h2>
      <p className="muted">{s.hint}</p>
      <form className="stack" onSubmit={submit}>
        <label>
          {s.label}
          <input className="field" dir="auto" value={question} maxLength={300} placeholder={s.placeholder} required onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <button type="submit" className="outline" disabled={busy}>{busy ? s.sending : s.send}</button>
      </form>
      <div role="status">{reply && <Reply reply={reply} />}</div>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
    </section>
  )
}
