// "Cash for your trip": what was paid online, what to hand over in cash, to whom and on which day.
// The sums are in cashPlan.js; this only shows them. Closed until the guest opens it.
import { useEffect, useState } from 'react'
import { money, useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { fill } from '../talkApi.js'
import { loadRate } from '../price.js'
import { servicesApi } from '../servicesApi.js'
import { syriaToday } from '../syriaDate.js'
import { cashPlan, linesFromBookings, linesFromPicks, newPounds, withMealPrices } from '../cashPlan.js'
import './CashPlan.css'

/** When the sentence about foreign cards was last checked: change it only after checking it again. */
const CARDS_CHECKED = '2026-12-30'

/** The restaurants' price per person for the booked tables; a restaurant that cannot be read stays without estimate. */
function useMealPrices(lines, open) {
  const [prices, setPrices] = useState({})
  const ids = [...new Set(lines.filter((l) => l.meal && l.listingId).map((l) => l.listingId))].join(' ')
  useEffect(() => {
    if (!open || !ids) return
    let stale = false
    Promise.all(ids.split(' ').map((id) => servicesApi.restaurant(id).then((r) => [id, r.price_per_person]).catch(() => [id, null])))
      .then((list) => !stale && setPrices(Object.fromEntries(list)))
    return () => { stale = true }
  }, [ids, open])
  return prices
}

/** Give `bookings` (the guest's requests) on My bookings, or `trip` ({ legs, picks, travellers }) in the trip builder. */
export default function CashPlan({ bookings, trip }) {
  const { t, tr, lang } = useLang()
  const c = t.cash
  const [open, setOpen] = useState(false)
  const [rate, setRate] = useState(undefined) // undefined while asking, null when no rate is set
  const given = bookings ? linesFromBookings(bookings, syriaToday()) : linesFromPicks(trip.legs, trip.picks, trip.travellers)
  const prices = useMealPrices(given, open)

  useEffect(() => {
    if (!open) return
    let stale = false
    loadRate().then((r) => !stale && setRate(r))
    return () => { stale = true }
  }, [open])

  if (!given.length) return null
  const plan = cashPlan(withMealPrices(given, prices))
  const locale = lang === 'ar' ? 'ar-SY-u-nu-latn' : intlLocale(lang)
  const day = (iso) => new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${iso}T00:00:00`))
  const date = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${CARDS_CHECKED}T00:00:00`))
  const amount = (dollars) => {
    const pounds = newPounds(dollars, rate)
    return (
      <>
        <bdi>{money(dollars)}</bdi>
        {pounds != null && <span className="syp"> <bdi>≈ {new Intl.NumberFormat(locale).format(pounds)} {c.newPounds}</bdi></span>}
      </>
    )
  }
  const total = (label, dollars) => <div className="between"><dt>{label}</dt><dd>{amount(dollars)}</dd></div>

  return (
    <details className="box cash-plan" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{c.title}</summary>
      {open && (
        <div className="stack-tight">
          <p className="muted">{bookings ? c.introBookings : c.introTrip}</p>
          {plan.days.map((d) => (
            <section key={d.date} className="stack-tight">
              <h3>{day(d.date)}</h3>
              <ul>
                {d.lines.map((line) => (
                  <li key={line.key}>
                    <strong><bdi>{tr(line.title ?? {})}</bdi></strong>
                    {line.meal
                      ? <span>{line.estimate == null ? c.mealUnknown : <>{c.mealEstimate}: {amount(line.estimate)}</>}</span>
                      : <span>{fill(c.pay[line.to] ?? c.pay.provider, { when: c.when[line.to] ?? c.when.provider })}: {amount(line.cash)}</span>}
                    {!line.meal && <span className="muted">{bookings ? c.onlineDone : c.onlineLater}: {money(line.online)}</span>}
                    {line.forName && <span className="muted">{fill(c.paidBy, { name: line.forName })}</span>}
                    {line.waiting && <span className="muted">{c.waiting}</span>}
                    {line.rejected && <span className="note error">{c.rejected}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <dl className="car-lines">
            {total(c.total, plan.total)}
            {total(bookings ? c.onlineDone : c.onlineLater, plan.online)}
            <div className="between total"><dt>{c.cash}</dt><dd>{amount(plan.cash)}</dd></div>
            {plan.estimate > 0 && total(c.meals, plan.estimate)}
            {plan.estimate > 0 && total(c.cashWithMeals, plan.cashWithMeals)}
          </dl>
          {plan.unknownMeals > 0 && <p className="muted">{c.someMealsUnknown}</p>}
          {rate !== undefined && <p className="muted">{newPounds(1, rate) == null ? c.noRate : c.rateNote}</p>}
          <p className="muted">{c.simulated}</p>
          <p className="note">{fill(c.bring, { date })}</p>
        </div>
      )}
    </details>
  )
}
