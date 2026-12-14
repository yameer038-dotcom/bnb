import { money, useLang } from '../i18n/index.js'

/** What a service booking includes, on request cards: for cars the driver and the delivery (with the stay's area). */
export function ServiceDetails({ item }) {
  const { t, tr, arrow } = useLang()
  const d = item.details ?? {}
  if (item.service === 'transport') {
    const point = (key) => (key?.startsWith('airport_') ? t.more.airports[key.slice(8)] : key)
    return (
      <span className="service-details">
        <bdi dir="ltr">{d.time}</bdi> · {point(d.start)} {arrow} {point(d.end)} · {t.more.passengersN.replace('{n}', d.passengers)}
        {d.flight && <> · <bdi dir="ltr">{d.flight}</bdi></>}
      </span>
    )
  }
  if (item.service === 'events') {
    return (
      <span className="service-details">
        <bdi dir="ltr">{d.time}</bdi> · {Object.entries(d.tickets ?? {}).map(([k, n]) => `${n} × ${t.ev.ticketTypes[k]}`).join(' · ')}
      </span>
    )
  }
  if (item.service === 'guides') {
    return (
      <span className="service-details">
        {d.length === 'half' ? t.more.halfDay : t.more.fullDay} · {d.city} · {t.assistant.guestsN.replace('{n}', d.people)}
        {d.meeting && <> · <bdi>{d.meeting}</bdi></>}
      </span>
    )
  }
  if (item.service !== 'car_rental') return null
  const address = d.delivery_address
  return (
    <span className="service-details">
      {d.with_driver && <span>{t.svc.withDriverShort} · </span>}
      <span>{t.svc.deliveries[d.delivery] ?? t.svc.deliveries.pickup}</span>
      {address && <>: <bdi>{tr(address.area)}</bdi></>}
      {d.deposit ? <span className="muted"> · {t.svc.deposit}: {money(d.deposit)}</span> : null}
    </span>
  )
}

