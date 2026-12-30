import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { CURRENCIES, otherAmount } from '../price.js'
import { servicesApi } from '../servicesApi.js'
import { addDays } from '../tripSchedule.js'
import { today } from '../stayDates.js'
import { fill } from '../talkApi.js'
import { useRates } from '../components/Price.jsx'
import { EventCard } from '../components/EventParts.jsx'
import { usePointName } from '../components/ServiceParts.jsx'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import BackLink from '../components/BackLink.jsx'

// #/first-time: "First time in Syria?" The topics are general and tell visitors what
// to check; what comes from the app is live: today's rate, rides from the nearest
// airport, guides and this week's events in each city.

const TOPICS = [['visa', 'passport'], ['cash', 'cash'], ['sim', 'phone'], ['apps', 'apps'], ['power', 'bolt'], ['customs', 'today']]
// The usual airport for each city.
const AIRPORT = { damascus: 'damascus', homs: 'damascus', palmyra: 'damascus', hama: 'aleppo', aleppo: 'aleppo', latakia: 'latakia', tartus: 'latakia' }

function City({ city, meta }) {
  const { t, tr } = useLang()
  const name = usePointName(meta)
  const [ride, setRide] = useState(undefined)
  const [guides, setGuides] = useState(null)
  const [events, setEvents] = useState(null)
  const airport = `airport_${AIRPORT[city]}`

  useEffect(() => {
    let stale = false
    setRide(undefined)
    setEvents(null)
    servicesApi.drivers({ start: airport, end: city }).then((list) => !stale && setRide(list[0]?.ride_price ?? null)).catch(() => !stale && setRide(null))
    servicesApi.guides({ city }).then((list) => !stale && setGuides(list.length)).catch(() => !stale && setGuides(0))
    servicesApi.events({ city, start: today(), end: addDays(today(), 7), limit: 3 }).then((list) => !stale && setEvents(list)).catch(() => !stale && setEvents([]))
    return () => { stale = true }
  }, [city])

  const cityName = name(city)
  return (
    <div className="ft-city">
      <p className="ft-landmark">{tr(meta.cities[city].landmark)}</p>
      <p>{t.ft.tips[city]}</p>
      <p className="muted">{fill(t.ft.airport, { airport: name(airport) })}</p>
      <div className="ft-links">
        <a className="outline" href={`#/transport?start=${airport}&end=${city}`}>
          <ServiceIcon name="transport" size={18} /> {ride ? fill(t.ft.rideFrom, { price: money(ride) }) : t.ft.rideNone}
        </a>
        <a className="outline" href={`#/guides?city=${city}`}>
          <ServiceIcon name="guide" size={18} /> {fill(t.ft.guidesIn, { city: cityName })}{guides ? ` (${guides})` : ''}
        </a>
        <a className="outline" href={`#/browse?city=${city}`}><ServiceIcon name="home" size={18} /> {t.ft.stays}</a>
      </div>
      <h3>{fill(t.ft.eventsWeek, { city: cityName })}</h3>
      {events?.length === 0 && <p className="muted"><a href={`#/events?city=${city}`}>{t.ft.noEvents}</a></p>}
      <div className="events-strip">{events?.map((e) => <EventCard key={e.id} event={e} query={`?date=${e.upcoming[0].date}`} />)}</div>
    </div>
  )
}

export default function FirstTime({ meta }) {
  const { t, lang } = useLang()
  const rates = useRates()
  const set = CURRENCIES.filter((c) => rates[c])
  const [city, setCity] = useState('damascus')
  const name = usePointName(meta)
  if (!meta) return <p>{t.loading}</p>
  return (
    <section className="first-time">
      <BackLink />
      <h1>{t.ft.title}</h1>
      <p className="muted ft-intro">{t.ft.intro}</p>
      <a className="outline ft-entry" href="#/entry">{t.entry.link}</a>

      {set.length > 0 && (
        <div className="ft-rate">
          <strong>{t.ft.rateTitle}</strong>
          {rates.syp && <span className="ft-rate-line">{fill(t.ft.rateLine, { pounds: otherAmount(1, 'syp', rates.syp, lang) })}</span>}
          {set.filter((c) => c !== 'syp').length > 0 && (
            <span className="ft-rate-more">{t.cur.oneDollar} {set.filter((c) => c !== 'syp').map((c) => otherAmount(1, c, rates[c], lang)).join(' · ')}</span>
          )}
          <span className="muted">{t.ft.rateNote}</span>
        </div>
      )}

      <div className="ft-topics">
        {TOPICS.map(([key, icon]) => (
          <article key={key} className="ft-topic">
            <span className="service-icon"><ServiceIcon name={icon} size={26} /></span>
            <h2>{t.ft.topics[key].title}</h2>
            <p>{t.ft.topics[key].body}</p>
          </article>
        ))}
      </div>

      <h2 className="ft-by-city">{t.ft.byCity}</h2>
      <div className="chips" role="tablist" aria-label={t.ft.byCity}>
        {Object.keys(meta.cities).map((c) => (
          <button type="button" key={c} role="tab" className="chip" aria-selected={city === c} onClick={() => setCity(c)}>{name(c)}</button>
        ))}
      </div>
      <City key={city} city={city} meta={meta} />

      <div className="ft-ask">
        <strong>{t.ft.askTitle}</strong>
        <span className="muted">{t.ft.askBody}</span>
        <a className="button" href="#/">{t.ft.ask}</a>
      </div>
    </section>
  )
}
