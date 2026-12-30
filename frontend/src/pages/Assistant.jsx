import { useContext, useEffect, useRef, useState } from 'react'
import { send } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import PlaceCard from '../components/PlaceCard.jsx'
import CarCard from '../components/CarCard.jsx'
import { daysText, rentalQuery } from '../components/CarParts.jsx'
import { ServiceListingCard, usePointName } from '../components/ServiceParts.jsx'
import { openJourney } from '../journeyLink.js'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import { SearchCard, ServiceTiles, WeekendStays } from '../components/TravelHome.jsx'
import { SideSwitch } from '../components/SideSwitch.jsx'
import { Mark } from '../components/Icons.jsx'
import { UserContext } from '../auth.js'

// The conversation survives page changes (for example a look at a place and back).
// It also keeps the answer of a question asked just before leaving the page, and is emptied on sign-out.
let saved = { messages: [], conversationId: null, busy: false, request: 0 }
let show = null // the open page's way to show `saved`

export function resetAssistant() {
  saved = { messages: [], conversationId: null, busy: false, request: saved.request + 1 }
  show?.()
}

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

const carQuery = (b) => rentalQuery({ start: b.start, end: b.end, driver: b.with_driver, delivery: b.delivery })

function CarBookingCard({ booking, cars }) {
  const { t, tr } = useLang()
  const car = cars.find((c) => c.id === booking.car_id)
  const extras = [daysText(t, booking.days)]
  if (booking.with_driver) extras.push(t.svc.withDriverShort)
  if (booking.delivery !== 'pickup') extras.push(t.svc.deliveries[booking.delivery])
  return (
    <div className="assistant-booking">
      <strong>{car ? tr(car.title) : booking.car_id}</strong>
      <span className="muted"><bdi dir="ltr">{booking.start} → {booking.end}</bdi> · {extras.join(' · ')}</span>
      <span>{t.assistant.total} <strong>{money(booking.total_usd)}</strong> · {t.assistant.payNow} {money(booking.pay_now_usd)}</span>
      <a className="button" href={`#/car/${booking.car_id}/book${carQuery(booking)}`}>{t.assistant.reviewAndBook}</a>
      <span className="muted">{t.assistant.youConfirm}</span>
    </div>
  )
}

/** A whole trip the assistant laid out: its steps, and a button into the trip builder. */
function TripCard({ trip, meta }) {
  const { t, arrow } = useLang()
  const name = usePointName(meta)
  const icons = { stay: 'home', ride: 'transport', car: 'car', guide: 'guide', event: 'ticket', table: 'plate' }
  const label = (leg) => {
    if (leg.kind === 'ride') return `${name(leg.from_place)} ${arrow} ${name(leg.to_place)}`
    if (leg.kind === 'stay') return `${name(leg.city)} · ${leg.nights === 1 ? t.jr.nightOne : t.jr.nightsN.replace('{n}', leg.nights)}`
    return name(leg.city)
  }
  return (
    <div className="assistant-booking trip-card">
      <strong>{t.jr.tripReady}</strong>
      <ol className="trip-card-steps">
        {trip.legs.map((leg, i) => <li key={i}><ServiceIcon name={icons[leg.kind]} size={16} /> {label(leg)}</li>)}
      </ol>
      <button type="button" className="button" onClick={() => openJourney(trip)}>{t.jr.buildTrip} {arrow}</button>
    </div>
  )
}

/** A medical trip the assistant priced: the link opens it in the trip builder. */
function MedicalCard({ trip }) {
  const { t, tr, arrow } = useLang()
  const m = t.medAsk
  return (
    <div className="assistant-booking">
      <strong><bdi>{tr(trip.procedure_name)}</bdi> · <bdi>{tr(trip.clinic_name)}</bdi></strong>
      <span className="muted"><bdi dir="ltr">{trip.start} → {trip.end}</bdi> · {m.nights.replace('{n}', trip.nights)} · {t.assistant.guestsN.replace('{n}', trip.guests)}</span>
      {trip.stay_name && <span className="muted">{m.stay}: <bdi>{tr(trip.stay_name)}</bdi></span>}
      <span>{t.assistant.total} <strong>{money(trip.cost.total)}</strong> · {t.assistant.payNow} {money(trip.cost.pay_now)}</span>
      {trip.missing.length > 0 && <span className="note">{m.missing}</span>}
      <a className="button" href={trip.href}>{m.open} {arrow}</a>
      <span className="muted">{m.notAdvice}</span>
    </div>
  )
}

/** A ride or a day with a guide, prepared by the assistant. */
function DraftCard({ draft }) {
  const { t, tr, arrow } = useLang()
  const point = (key) => (key?.startsWith('airport_') ? t.more.airports[key.slice(8)] : key)
  const line = draft.service === 'transport'
    ? `${draft.date} ${draft.time} · ${point(draft.start)} ${arrow} ${point(draft.end)}`
    : draft.service === 'events' || draft.service === 'restaurants' ? `${draft.date} · ${draft.time}`
    : `${draft.date} · ${draft.length === 'half' ? t.more.halfDay : t.more.fullDay}`
  return (
    <div className="assistant-booking">
      <strong><bdi>{tr(draft.title)}</bdi></strong>
      <span className="muted"><bdi dir="ltr">{line}</bdi> · {t.assistant.guestsN.replace('{n}', draft.people)}</span>
      <span>{draft.service === 'restaurants' ? t.rs.free : <>{t.assistant.total} <strong>{money(draft.total_usd)}</strong> · {t.assistant.payNow} {money(draft.pay_now_usd)}</>}</span>
      <a className="button" href={draft.href}>{t.assistant.reviewAndBook}</a>
    </div>
  )
}

const ASSISTANT_WAIT_MS = 25000  // after this the page stops waiting and offers the typed text back

export default function Assistant({ meta }) {
  const { t, lang } = useLang()
  const { user } = useContext(UserContext)
  const hideBrowse = user !== null  // undefined while the app is still checking: show neither link until it knows
  const a = t.assistant
  const [messages, setMessages] = useState(saved.messages)
  const [conversationId, setConversationId] = useState(saved.conversationId)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(saved.busy)
  const [hover, setHover] = useState(null)
  const end = useRef(null)
  const input = useRef(null)

  useEffect(() => {
    show = () => {
      setMessages(saved.messages)
      setConversationId(saved.conversationId)
      setBusy(saved.busy)
    }
    return () => { show = null }
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, conversationId])

  async function ask(message) {
    const clean = message.trim()
    if (!clean || busy) return
    setText('')
    const mine = saved.request
    saved.busy = true
    saved.messages = [...saved.messages, { role: 'user', text: clean }]
    show?.()
    let reply
    const timeout = new AbortController()
    const giveUp = setTimeout(() => timeout.abort(), ASSISTANT_WAIT_MS)
    try {
      const out = await send('POST', '/assistant', { message: clean, conversation_id: saved.conversationId, lang, side: 'travel' }, timeout.signal)
      reply = { role: 'assistant', ...out }
      if (saved.request === mine && out.conversation_id) saved.conversationId = out.conversation_id
    } catch (e) {
      reply = { role: 'assistant', error: e.name === 'AbortError' ? 'ai_slow' : e.message }
      if (saved.request === mine) setText((typed) => typed || clean)  // give the text back so it can be sent again
    }
    clearTimeout(giveUp)
    if (saved.request !== mine) return // a new chat or a sign-out came first: this answer is not wanted
    saved.messages = [...saved.messages, reply]
    saved.busy = false
    show?.()
    input.current?.focus()
  }

  // A question sent from elsewhere (for example "Plan something for your family").
  useEffect(() => {
    let pending = null
    try {
      pending = sessionStorage.getItem('assistant-ask')
      sessionStorage.removeItem('assistant-ask')
    } catch {
      // Nothing to ask.
    }
    if (pending) ask(pending)
  }, [])

  function restart() {
    resetAssistant()
    input.current?.focus()
  }

  const box = (
    <form className="assistant-box" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
      <textarea
        ref={input}
        rows={1}
        dir="auto"
        value={text}
        maxLength={500}
        placeholder={messages.length ? a.followUp : t.hc.describe}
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
      <section className="assistant-landing travel-home">
        <SideSwitch current="traverse" />
        <h1>{t.hc.title}</h1>
        <SearchCard>{box}</SearchCard>
        <div className="assistant-examples">
          {a.examples.map((example) => (
            <button type="button" key={example} className="chip" dir="auto" onClick={() => ask(example)}>{example}</button>
          ))}
        </div>
        <ServiceTiles />
        <WeekendStays meta={meta} />
        <p className="home-links">
          {/* Signed-in guests have the Map tab; visitors keep this link. */}
          {!hideBrowse && <a className="assistant-browse" href="#/browse">{a.browse}</a>}
          <a className="assistant-first" href="#/first-time">{t.ft.link}</a>
          <a className="assistant-first" href="#/entry">{t.entry.link}</a>
        </p>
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
                {m.fallback && <p className="muted">{m.service === 'medical' ? t.pf.onMedicalSide : m.service === 'other' ? t.otherService : m.cars?.length || m.services?.length ? a.fallbackOther : a.fallback}</p>}
                {m.relaxed?.length > 0 && <p className="note" role="status">{a.relaxedNote.replace('{what}', m.relaxed.map((k) => a.relaxedNames[k]).join(', '))}</p>}
                {m.reply && <p dir="auto" className="bot-text">{m.reply}</p>}
                {m.places?.length > 0 && (
                  <div className="grid assistant-places">
                    {m.places.map((p) => <PlaceCard key={p.id} place={p} meta={meta} active={hover === p.id} onActive={setHover} />)}
                  </div>
                )}
                {m.fallback && !m.places?.length && !m.cars?.length && !m.services?.length && m.service !== 'other' && m.service !== 'medical' && <p className="note">{t.none}</p>}
                {m.booking && <BookingCard booking={m.booking} places={m.places ?? []} />}
                {m.cars?.length > 0 && (
                  <div className="grid assistant-places">
                    {m.cars.map((c) => <CarCard key={c.id} car={c} query={m.car_booking?.car_id === c.id ? carQuery(m.car_booking) : ''} />)}
                  </div>
                )}
                {m.car_booking && <CarBookingCard booking={m.car_booking} cars={m.cars ?? []} />}
                {m.services?.length > 0 && (
                  <div className="grid assistant-places">
                    {m.services.map((s) => <ServiceListingCard key={s.id} item={s} query={(m.drafts ?? []).find((d) => d.listing_id === s.id)?.href.replace(/^[^?]*/, '') ?? ''} />)}
                  </div>
                )}
                {m.drafts?.map((d) => <DraftCard key={d.listing_id} draft={d} />)}
                {m.trip && <TripCard trip={m.trip} meta={meta} />}
                {m.medical && <MedicalCard trip={m.medical} />}
                {m.service === 'medical' && <a className="button" href="#/medical">{t.pf.openMedical}</a>}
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
          {!hideBrowse && <a href="#/browse">{a.browse}</a>}
        </div>
      </div>
    </section>
  )
}
