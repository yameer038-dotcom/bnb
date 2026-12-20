import ReportListing from '../components/ReportListing.jsx'
import { useEffect, useState } from 'react'
import { intlLocale } from '../intlLocale.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { hashParams } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { EventPicture, priceText, weeklyText } from '../components/EventParts.jsx'
import { PayAndSend, useQuote } from '../components/ServiceParts.jsx'

const TYPES = ['standard', 'vip', 'child']

/** #/event/:id: the event, its dates with seats left, and tickets. */
export default function Event({ id }) {
  const { t } = useLang()
  const [state, setState] = useState({ event: null, error: '' })
  useEffect(() => {
    let stale = false
    servicesApi.event(id).then((event) => !stale && setState({ event, error: '' })).catch((e) => !stale && setState({ event: null, error: e.message }))
    return () => { stale = true }
  }, [id])
  if (state.error) return <p className="note error" role="alert">{t.errors[state.error] ?? t.errors.server}</p>
  if (!state.event) return <p>{t.loading}</p>
  return <EventDetails event={state.event} />
}

function EventDetails({ event }) {
  const { t, tr, lang } = useLang()
  const p = hashParams()
  const open = event.upcoming.filter((d) => d.seats_left > 0)
  const [day, setDay] = useState(() => (event.upcoming.some((d) => d.date === p.date) ? p.date : open[0]?.date ?? ''))
  const [counts, setCounts] = useState(() => Object.fromEntries(TYPES.filter((k) => k in event.tickets).map((k) => [k, Number(p[k]) || (k === 'standard' && !p.vip && !p.child ? 1 : 0)])))
  const tickets = Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0))
  const body = day && Object.keys(tickets).length ? { event_id: event.id, date: day, tickets } : null
  const { quote, error } = useQuote(servicesApi.ticketQuote, body)
  const fmt = (iso, opts) => new Intl.DateTimeFormat(intlLocale(lang), opts).format(new Date(`${iso}T00:00:00`))
  const chosen = event.upcoming.find((d) => d.date === day)
  const step = (kind, by) => setCounts((c) => ({ ...c, [kind]: Math.max(0, Math.min(20, (c[kind] ?? 0) + by)) }))

  return (
    <article className="place car-page event-page">
      <a className="back" href={`#/events?city=${event.city}`}>{t.ev.allEvents}</a>
      <h1><bdi className="wrap">{tr(event.title)}</bdi></h1>
      <p className="muted">
        {t.ev.categories[event.category]} · {tr(event.area)} · <bdi dir="ltr">{event.time}</bdi> · {fill(t.ev.hoursN, { n: event.hours })}
        {!event.family && <> · {t.ev.adultsOnly}</>}
      </p>
      <div className="car-hero"><EventPicture category={event.category} label={tr(event.title)} /></div>

      <div className="place-body">
        <div className="place-main">
          {tr(event.about) && <p className="event-about">{tr(event.about)}</p>}
          <section>
            <h2>{t.ev.next}</h2>
            {event.weekdays.length > 0 && <p className="muted">{weeklyText(t, lang, event.weekdays)} · {fill(t.ev.atTime, { time: event.time })}</p>}
            <div className="event-dates" role="radiogroup" aria-label={t.ev.chooseDate}>
              {event.upcoming.map((d) => (
                <button type="button" key={d.date} role="radio" aria-checked={day === d.date} className="event-date" disabled={d.seats_left === 0} onClick={() => setDay(d.date)}>
                  <strong>{fmt(d.date, { weekday: 'short' })}</strong>
                  <span>{fmt(d.date, { day: 'numeric', month: 'short' })}</span>
                  <small className={d.seats_left === 0 ? 'sold' : d.seats_left <= 10 ? 'few' : ''}>
                    {d.seats_left === 0 ? t.ev.soldOut : d.seats_left <= 10 ? fill(t.ev.fewLeft, { n: d.seats_left }) : fill(t.ev.seatsLeft, { n: d.seats_left })}
                  </small>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h2>{t.ev.venue}</h2>
            <p>{tr(event.area)}</p>
            {event.provider_name && <p className="muted">{t.ev.organizer}: <bdi>{event.provider_name}</bdi></p>}
          </section>
          <section>
            <h2>{t.more.howTitle}</h2>
            <ol className="steps">{t.ev.how.map((s) => <li key={s}>{s}</li>)}</ol>
          </section>
        </div>

        <div className="place-side">
          <aside className="car-reserve" id="reserve">
            <p><span className="big"><strong>{priceText(t, event)}</strong></span></p>
            <h2>{t.ev.yourTickets}</h2>
            {chosen && <p className="muted">{fmt(chosen.date, { weekday: 'long', day: 'numeric', month: 'long' })} · {fill(t.ev.atTime, { time: event.time })}</p>}
            <ul className="ticket-rows">
              {TYPES.filter((k) => k in event.tickets).map((k) => (
                <li key={k} className="between">
                  <span><strong>{t.ev.ticketTypes[k]}</strong> <span className="muted">{event.tickets[k] ? money(event.tickets[k]) : t.ev.free}</span></span>
                  <span className="stepper">
                    <button type="button" className="outline" aria-label={`${t.stepFewer}: ${t.ev.ticketTypes[k]}`} disabled={!counts[k]} onClick={() => step(k, -1)}>−</button>
                    <output aria-live="polite">{counts[k] ?? 0}</output>
                    <button type="button" className="outline" aria-label={`${t.stepMore}: ${t.ev.ticketTypes[k]}`} onClick={() => step(k, 1)}>+</button>
                  </span>
                </li>
              ))}
            </ul>
            {quote && (
              <dl className="car-lines">
                <div className="between total"><dt>{t.svc.total}</dt><dd>{money(quote.total)}</dd></div>
                <div className="between"><dt>{t.payNow}</dt><dd>{money(quote.pay_now)}</dd></div>
                <div className="between"><dt>{t.ev.payAtDoor}</dt><dd>{money(quote.pay_at_door)}</dd></div>
              </dl>
            )}
            {open.length === 0 && <p className="note">{t.ev.soldOut}</p>}
            <PayAndSend quote={quote} quoteError={error} requestKey={JSON.stringify(body)}
              send={(pay) => servicesApi.bookTickets({ ...body, ...pay })} />
            <ReportListing placeId={event.id} service />
          </aside>
        </div>
      </div>
    </article>
  )
}
