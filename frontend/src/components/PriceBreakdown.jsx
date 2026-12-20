import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'

/** Nights with the same rate and price, in order of first appearance. */
export function groupNights(breakdown) {
  const groups = []
  for (const night of breakdown) {
    const group = groups.find((g) => g.rate === night.rate && g.price === night.price)
    if (group) group.count += 1
    else groups.push({ rate: night.rate, price: night.price, count: 1 })
  }
  return groups
}

/** Lines of a quote's price, for the <dl> of the booking summary. */
export default function PriceBreakdown({ quote }) {
  const { lang, t } = useLang()
  const format = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' })
  const day = (iso) => format.format(new Date(`${iso}T00:00:00`))
  const breakdown = quote.breakdown ?? []

  if (quote.kind === 'day') {
    return (
      <>
        <div className="between">
          <dt>
            {t.cal.dayUse} · {breakdown[0] && day(breakdown[0].date)}
            {quote.day_start && <span className="muted"> ({quote.day_start}–{quote.day_end})</span>}
          </dt>
          <dd>{money(quote.total)}</dd>
        </div>
      </>
    )
  }
  return (
    <>
      {groupNights(breakdown).map((g) => (
        <div key={`${g.rate}-${g.price}`} className="between">
          <dt>{t.cal.rates[g.rate]}: {g.count} × {money(g.price)}</dt>
          <dd>{money(g.count * g.price)}</dd>
        </div>
      ))}
      <div className="between"><dt>{t.total}</dt><dd>{money(quote.total)}</dd></div>
    </>
  )
}

/** Every night with its date and price, folded away under the summary. */
export function NightList({ quote }) {
  const { lang, t } = useLang()
  const format = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'short', day: 'numeric', month: 'short' })
  const breakdown = quote.breakdown ?? []
  if (quote.kind === 'day' || breakdown.length < 2) return null
  return (
    <details className="nights-detail">
      <summary>{t.nights}: {quote.nights}</summary>
      <ul>
        {breakdown.map((n) => (
          <li key={n.date} className="between">
            <span>{format.format(new Date(`${n.date}T00:00:00`))} · {t.cal.rates[n.rate]}</span>
            <span>{money(n.price)}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}
