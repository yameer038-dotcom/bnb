import { useEffect, useRef, useState } from 'react'
import { send } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import PlaceCard from '../components/PlaceCard.jsx'
import { Mark } from '../components/Icons.jsx'

// The conversation survives page changes (for example a look at a place and back).
let saved = { messages: [], conversationId: null }

function bookHref(b) {
  const query = new URLSearchParams({ check_in: b.check_in, guests: String(b.guests), kind: b.kind })
  if (b.check_out) query.set('check_out', b.check_out)
  return `#/book/${b.place_id}?${query}`
}

function BookingCard({ booking, places }) {
  const { t, tr } = useLang()
  const place = places.find((p) => p.id === booking.place_id)
  const dates = booking.kind === 'day' ? booking.check_in : `${booking.check_in} → ${booking.check_out}`
  return (
    <div className="assistant-booking">
      <strong>{place ? tr(place.name) : booking.place_id}</strong>
      <span className="muted"><bdi dir="ltr">{dates}</bdi> · {t.assistant.guestsN.replace('{n}', booking.guests)}</span>
      <span>{t.assistant.total} <strong>{money(booking.total_usd)}</strong> · {t.assistant.payNow} {money(booking.pay_now_usd)}</span>
      <a className="button" href={bookHref(booking)}>{t.assistant.reviewAndBook}</a>
      <span className="muted">{t.assistant.youConfirm}</span>
    </div>
  )
}

export default function Assistant({ meta }) {
  const { t, lang } = useLang()
  const a = t.assistant
  const [messages, setMessages] = useState(saved.messages)
  const [conversationId, setConversationId] = useState(saved.conversationId)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [hover, setHover] = useState(null)
  const end = useRef(null)
  const input = useRef(null)

  useEffect(() => {
    saved = { messages, conversationId }
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, conversationId])

  async function ask(message) {
    const clean = message.trim()
    if (!clean || busy) return
    setText('')
    setBusy(true)
    setMessages((m) => [...m, { role: 'user', text: clean }])
    try {
      const out = await send('POST', '/assistant', { message: clean, conversation_id: conversationId, lang })
      if (out.conversation_id) setConversationId(out.conversation_id)
      setMessages((m) => [...m, { role: 'assistant', ...out }])
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', error: e.message }])
    } finally {
      setBusy(false)
      input.current?.focus()
    }
  }

  function restart() {
    setMessages([])
    setConversationId(null)
    input.current?.focus()
  }

  const box = (
    <form className="assistant-box" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
      <textarea
        ref={input}
        rows={messages.length ? 1 : 3}
        dir="auto"
        value={text}
        maxLength={500}
        placeholder={messages.length ? a.followUp : a.placeholder}
        aria-label={a.label}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(text) } }}
      />
      <button className="assistant-send" disabled={busy || !text.trim()} aria-label={a.send}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
      </button>
    </form>
  )

  if (!messages.length) {
    return (
      <section className="assistant-landing">
        <h1>{a.title}</h1>
        <p className="muted">{a.subtitle}</p>
        {box}
        <div className="assistant-examples">
          {a.examples.map((example) => (
            <button type="button" key={example} className="chip" dir="auto" onClick={() => ask(example)}>{example}</button>
          ))}
        </div>
        <div className="assistant-services" aria-label={a.servicesLabel}>
          <span className="service on">{a.services.stays}</span>
          <span className="service">{a.services.cars} <small>{a.soon}</small></span>
          <span className="service">{a.services.buses} <small>{a.soon}</small></span>
          <span className="service">{a.services.clinics} <small>{a.soon}</small></span>
        </div>
        <a className="assistant-browse" href="#/browse">{a.browse}</a>
      </section>
    )
  }

  return (
    <section className="assistant-chat">
      <div className="assistant-log" aria-live="polite">
        {messages.map((m, i) => (
          m.role === 'user' ? (
            <p key={i} className="bubble user" dir="auto">{m.text}</p>
          ) : (
            <div key={i} className="bubble bot">
              <span className="bot-mark" aria-hidden="true"><Mark /></span>
              <div className="bot-body">
                {m.error && <p className="note error" role="alert">{t.errors[m.error] ?? t.errors.server}</p>}
                {m.fallback && <p className="muted">{m.service === 'other' ? t.otherService : a.fallback}</p>}
                {m.reply && <p dir="auto" className="bot-text">{m.reply}</p>}
                {m.places?.length > 0 && (
                  <div className="grid assistant-places">
                    {m.places.map((p) => <PlaceCard key={p.id} place={p} meta={meta} active={hover === p.id} onActive={setHover} />)}
                  </div>
                )}
                {m.fallback && !m.places?.length && m.service !== 'other' && <p className="note">{t.none}</p>}
                {m.booking && <BookingCard booking={m.booking} places={m.places ?? []} />}
              </div>
            </div>
          )
        ))}
        {busy && <p className="bubble bot thinking" role="status"><span className="bot-mark" aria-hidden="true"><Mark /></span>{a.thinking}</p>}
        <div ref={end} />
      </div>
      <div className="assistant-dock">
        {box}
        <div className="assistant-dock-links">
          <button type="button" className="link" onClick={restart}>{a.newChat}</button>
          <a href="#/browse">{a.browse}</a>
        </div>
      </div>
    </section>
  )
}
