import { useEffect, useState } from 'react'
import { useLang } from '../i18n/index.js'
import { servicesApi } from '../servicesApi.js'
import { ServiceIcon } from '../components/ServiceIcons.jsx'
import BackLink from '../components/BackLink.jsx'

// Where each live service opens.
export const PAGES = { car_rental: '#/cars', transport: '#/transport', guides: '#/guides', events: '#/events', restaurants: '#/restaurants', trip_planner: '#/journey' }

/** The services of the Travel side: medical trips are a side of their own (platform.js). */
export const travelServices = (services) => services.filter((s) => s.key !== 'medical')

/** All services besides stays: live ones open, the others say "Coming soon". */
export default function Services() {
  const { t, tr } = useLang()
  const [services, setServices] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    servicesApi.services().then((all) => setServices(travelServices(all))).catch((e) => setError(e.message))
  }, [])

  return (
    <section className="services-page">
      <BackLink />
      <h1>{t.svc.title}</h1>
      <p className="muted">{t.svc.intro}</p>
      {error && <p className="note error" role="alert">{t.errors[error] ?? t.errors.server}</p>}
      {!error && services === null && <p>{t.loading}</p>}
      <div className="service-cards">
        {services?.map((s) => {
          const live = s.status === 'live' && PAGES[s.key]
          const inside = (
            <>
              <span className="service-icon"><ServiceIcon name={s.icon} size={34} /></span>
              <span className="service-name">{tr(s.name)}</span>
              <span className="muted">{tr(s.about)}</span>
              {live ? <span className="service-go">{t.svc.open}</span> : <span className="tag">{t.svc.soon}</span>}
            </>
          )
          return live
            ? <a key={s.key} className="service-card live" href={PAGES[s.key]}>{inside}</a>
            : <div key={s.key} className="service-card soon" aria-disabled="true">{inside}</div>
        })}
      </div>
    </section>
  )
}
