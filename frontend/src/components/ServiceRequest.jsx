import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { money, useLang } from '../i18n/index.js'
import { usePointName } from './ServiceParts.jsx'

let metaPromise = null
/** The city names, fetched once, for cards shown on pages that were not given the app's meta. */
export function useMeta() {
  const [meta, setMeta] = useState(null)
  useEffect(() => {
    let stale = false
    metaPromise ??= api.meta().catch(() => { metaPromise = null; return null })
    metaPromise.then((m) => !stale && setMeta(m))
    return () => { stale = true }
  }, [])
  return meta
}

/** What a service booking includes, on request cards: for cars the driver and the delivery (with the stay's area). */
export function ServiceDetails({ item }) {
  const { t, tr, arrow } = useLang()
  const d = item.details ?? {}
  const point = usePointName(useMeta())
  if (item.service === 'transport') {
    return (
      <span className="service-details">
        <bdi dir="ltr">{d.time}</bdi> · {point(d.start)} {arrow} {point(d.end)} · {t.more.passengersN.replace('{n}', d.passengers)}
        {d.flight && <> · <bdi dir="ltr">{d.flight}</bdi></>}
      </span>
    )
  }
  if (item.service === 'restaurants') {
    return (
      <span className="service-details">
        <bdi dir="ltr">{d.time}</bdi> · {t.rs.atTable.replace('{n}', d.people)}
        {d.note && <> · <bdi>{d.note}</bdi></>}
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
        {d.length === 'half' ? t.more.halfDay : t.more.fullDay} · {point(d.city)} · {t.assistant.guestsN.replace('{n}', d.people)}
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

