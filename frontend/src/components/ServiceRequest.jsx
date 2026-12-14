import { money, useLang } from '../i18n/index.js'

/** What a service booking includes, on request cards: for cars the driver and the delivery (with the stay's area). */
export function ServiceDetails({ item }) {
  const { t, tr } = useLang()
  const d = item.details ?? {}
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

