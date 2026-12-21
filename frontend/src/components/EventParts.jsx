import { useEffect, useState } from 'react'
import { intlLocale } from '../intlLocale.js'
import { money, useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { fill } from '../talkApi.js'
import { ServiceIcon } from './ServiceIcons.jsx'

// Shared pieces of the event pages: the drawn picture per kind of event, the card,
// "every Thursday and Friday", and "What's on during your stay".

// A night scene with string lights, and one drawing per kind of event. Drawn for this app.
const SCENES = {
  music: (
    <g fill="#fff7e8">
      <path d="M118 128V70l70-14v58" fill="none" stroke="#fff7e8" strokeWidth="6" />
      <ellipse cx="108" cy="128" rx="14" ry="10" />
      <ellipse cx="178" cy="114" rx="14" ry="10" />
      <path d="M230 120c10-30 30-30 40 0" fill="none" stroke="#f7dfb8" strokeWidth="4" opacity="0.7" />
    </g>
  ),
  heritage: (
    <g>
      <path d="M100 150V95a60 60 0 0 1 120 0v55h-24V98a36 36 0 0 0-72 0v52z" fill="#fff7e8" opacity="0.9" />
      <path d="M160 40v14" stroke="#f7dfb8" strokeWidth="2" />
      <path d="M152 54h16l-3 18h-10z" fill="#e9a23b" />
    </g>
  ),
  food: (
    <g>
      <ellipse cx="160" cy="128" rx="70" ry="14" fill="#fff7e8" />
      <path d="M110 124a50 34 0 0 1 100 0z" fill="#e9a23b" />
      <path d="M140 72c-6 10 6 14 0 24M160 66c-6 10 6 14 0 24M180 72c-6 10 6 14 0 24" fill="none" stroke="#fff7e8" strokeWidth="3" opacity="0.8" />
    </g>
  ),
  festival: (
    <g>
      <path d="M20 40q140 50 280 0" fill="none" stroke="#fff7e8" strokeWidth="1.5" opacity="0.6" />
      {[40, 80, 120, 160, 200, 240, 280].map((x, i) => (
        <path key={x} d={`M${x - 10} ${52 + Math.sin(i) * 4}h20l-10 18z`} fill={['#e9a23b', '#fff7e8', '#c0392b'][i % 3]} />
      ))}
      <path d="M120 150l20-60 20 60M170 150l20-50 20 50" fill="none" stroke="#fff7e8" strokeWidth="5" strokeLinecap="round" />
    </g>
  ),
  family: (
    <g>
      {[[120, 80, '#e9a23b'], [160, 64, '#fff7e8'], [200, 84, '#c0392b']].map(([x, y, c]) => (
        <g key={x}><ellipse cx={x} cy={y} rx="18" ry="22" fill={c} /><path d={`M${x} ${y + 22}q6 20-2 50`} fill="none" stroke="#fff7e8" strokeWidth="1.5" /></g>
      ))}
    </g>
  ),
  sport: (
    <g fill="none" stroke="#fff7e8" strokeWidth="5" strokeLinecap="round">
      <circle cx="176" cy="58" r="10" fill="#fff7e8" />
      <path d="M170 72l-14 30 22 14-8 28M156 102l-26 8M172 84l24 14" />
      <path d="M40 150h240" strokeDasharray="14 10" opacity="0.6" />
    </g>
  ),
  art: (
    <g>
      <path d="M120 150l40-110 40 110M140 104h40" fill="none" stroke="#f7dfb8" strokeWidth="4" />
      <rect x="112" y="50" width="96" height="66" rx="3" fill="#fff7e8" />
      <path d="M118 110l26-30 18 18 14-12 26 24z" fill="#2f6b4f" />
      <circle cx="186" cy="68" r="7" fill="#e9a23b" />
    </g>
  ),
}

export function EventPicture({ category = 'festival', label }) {
  return (
    <svg className="picture event-picture" viewBox="0 0 320 180" role="img" aria-label={label} aria-hidden={label ? undefined : true}>
      <rect x="-1000" y="-1000" width="2320" height="2320" fill="#1f3a2e" />
      {[30, 70, 250, 290, 210].map((x, i) => <circle key={x} cx={x} cy={18 + (i % 3) * 14} r="1.6" fill="#fff7e8" opacity="0.7" />)}
      <path d="M-20 14q170 40 360 0" fill="none" stroke="#f7dfb8" strokeWidth="1" opacity="0.5" />
      {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={10 + i * 38} cy={18 + Math.sin((i / 8) * Math.PI) * 16} r="3.5" fill="#f7dfb8" />)}
      {SCENES[category] ?? SCENES.festival}
    </svg>
  )
}

/** "Every Thursday and Friday", in the page's language. */
export function weeklyText(t, lang, weekdays) {
  if (!weekdays?.length) return ''
  const names = weekdays.map((d) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + d))))
  const list = new Intl.ListFormat(lang, { style: 'long', type: 'conjunction' }).format(names)
  return fill(t.ev.every, { days: list })
}

export function lowestPrice(event) {
  return Math.min(...Object.values(event.tickets))
}

export function priceText(t, event) {
  // "Free" only when every ticket is free; otherwise the standard (adult) ticket is the price people mean (FE4-03).
  const standard = event.tickets.standard
  if (Object.values(event.tickets).every((price) => price === 0)) return t.ev.free
  return fill(t.ev.fromPrice, { price: money(standard ?? lowestPrice(event)) })
}

/** An event in the results: picture, when, where, and the lowest price. */
export function EventCard({ event, query = '' }) {
  const { t, tr, lang } = useLang()
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
  const next = event.upcoming?.[0]
  return (
    <article className="card car-card event-card">
      <a className="card-link" href={`#/event/${event.id}${query}`}>
        <span className="card-photo">
          <EventPicture category={event.category} />
          <span className="badge">{t.ev.categories[event.category]}</span>
          {next && <span className="event-date-chip"><bdi>{day(next.date)}</bdi> · <bdi dir="ltr">{event.time}</bdi></span>}
        </span>
        <span className="card-head">
          <span className="card-title"><bdi className="wrap">{tr(event.title)}</bdi></span>
          <span className="card-area">{tr(event.area)}</span>
        </span>
        <span className="muted">{weeklyText(t, lang, event.weekdays) || event.upcoming?.slice(0, 3).map((d) => day(d.date)).join(' · ')}</span>
        <span className="card-price"><strong>{priceText(t, event)}</strong>{!event.family && <span className="muted"> · {t.ev.adultsOnly}</span>}</span>
      </a>
    </article>
  )
}

/** Events in a city between two dates, for a stay: up to three, with a link to the rest. */
export function EventsDuring({ city, start, end, meta }) {
  const { t, tr } = useLang()
  const [events, setEvents] = useState([])
  useEffect(() => {
    setEvents([])
    if (!city || !start || !end) return
    let stale = false
    servicesApi.events({ city, start, end, limit: 3 }).then((list) => !stale && setEvents(list)).catch(() => !stale && setEvents([]))
    return () => { stale = true }
  }, [city, start, end])
  if (!events.length) return null
  const cityName = meta?.cities?.[city] ? tr(meta.cities[city].name) : city
  return (
    <section className="events-during">
      <h2 className="with-icon"><ServiceIcon name="ticket" size={22} /> {t.ev.during}</h2>
      <div className="events-strip">
        {events.map((e) => <EventCard key={e.id} event={e} query={`?date=${e.upcoming[0].date}`} />)}
      </div>
      <a href={`#/events?${new URLSearchParams({ city, start, end })}`}>{fill(t.ev.seeAll, { city: cityName })}</a>
    </section>
  )
}
