// The full details of one chosen step, opened on the review before anything is sent: what it is, what is included,
// what it costs and when it is paid, and a link to its own page. Also used on the medical trip review.
import { money, useLang } from '../i18n/index.js'
import { fill } from '../talkApi.js'

const PAGES = { stay: 'place', ride: 'ride', car: 'car', guide: 'guide', event: 'event', table: 'restaurant', clinic: 'medical/clinic' }

/** The rows of facts for each kind of step: [label, text]. */
function facts(kind, item, t, tr, d) {
  const list = (values, names) => values?.map((v) => names?.[v] ?? v).join(' · ')
  const languages = item.languages?.map((l) => l.toUpperCase()).join(' · ')
  if (kind === 'stay') {
    return [[d.where, tr(item.where)], [t.guests, item.max_guests], [t.bedrooms, item.bedrooms], [t.amenitiesTitle, list(item.amenities, t.amenityNames)],
      [d.rating, item.review_count ? fill(d.ratingOf, { rating: item.rating, n: item.review_count }) : '']]
  }
  if (kind === 'ride') return [[d.vehicle, [t.more.vehicles[item.vehicle], item.make_model].filter(Boolean).join(' · ')], [d.seats, item.seats], [d.languages, languages], [d.by, item.provider_name]]
  if (kind === 'car') return [[d.vehicle, [item.make_model, item.year].filter(Boolean).join(' · ')], [d.seats, item.seats], [d.by, item.provider_name]]
  if (kind === 'guide') return [[d.specialties, list(item.specialties, t.more.specialties)], [d.languages, languages], [d.group, item.max_group]]
  if (kind === 'event') return [[d.where, tr(item.area)], [d.time, item.time], [d.by, item.provider_name]]
  if (kind === 'table') return [[d.where, tr(item.area)], [t.rs.cuisine, t.rs.cuisines[item.cuisine]], [t.rs.time, item.time], [d.open, `${item.opens}–${item.closes}`]]
  return [[d.where, tr(item.area ?? item.where)]]
}

/**
 * kind: stay, ride, car, guide, event, table or clinic. price: what this step costs (the server's). reason: why an agent
 * chose it. query: added to the link to its page. split: the server's {pay_now, pay_later} of a medical trip's part.
 * label: which one this is, when one line has two.
 */
export default function TripDetails({ kind, item, price, reason, query = '', split, label }) {
  const { t, tr } = useLang()
  const d = t.td
  const about = tr(item.about ?? {})
  const rows = facts(kind, item, t, tr, d).filter(([, value]) => value !== undefined && value !== null && value !== '')
  const payNow = price != null ? Math.round(price * 10) / 100 : null
  return (
    <details className="trip-details">
      <summary>{d.open_}{label && ` · ${label}`}</summary>
      {about && <p dir="auto">{about}</p>}
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd dir="auto">{value}</dd></div>
        ))}
        {kind === 'table' && <div><dt>{d.cost}</dt><dd>{t.rs.free} {item.estimate ? fill(d.about, { price: money(item.estimate) }) : ''}</dd></div>}
        {kind !== 'table' && price > 0 && (
          <>
            <div><dt>{d.cost}</dt><dd>{money(price)}</dd></div>
            {!split && kind !== 'clinic' && <div><dt>{d.payNow}</dt><dd>{money(payNow)}</dd></div>}
            {!split && kind !== 'clinic' && <div><dt>{d.payLater}</dt><dd>{money(Math.round((price - payNow) * 100) / 100)}</dd></div>}
            {split?.pay_now > 0 && <div><dt>{t.med.payNow}</dt><dd>{money(split.pay_now)}</dd></div>}
            {split && <div><dt>{t.med.payLater}</dt><dd>{money(split.pay_later)}</dd></div>}
          </>
        )}
      </dl>
      {reason && <p className="agent-why" dir="auto">{reason}</p>}
      <a href={`#/${PAGES[kind]}/${item.id}${query}`} target="_blank" rel="noopener noreferrer">{d.page}</a>
    </details>
  )
}
