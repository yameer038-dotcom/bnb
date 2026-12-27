import { useState } from 'react'
import { useLang } from '../i18n/index.js'
import { intlLocale } from '../intlLocale.js'
import { monthGrid, nightsBetween } from '../monthGrid.js'
import { fill } from '../talkApi.js'

// Same week start as the host calendar: Saturday in Arabic, Sunday in English, Monday in French and German.
const WEEK_START = { ar: 6, en: 0, fr: 1, de: 1 }

const shiftMonth = (month, by) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const asDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }

/**
 * Picks a stay: the first tap sets check-in, the second check-out. Booked and past days cannot be picked, and a stay
 * cannot run across a booked night. Friday and Saturday are tinted as the weekend. `onChange({ checkIn, checkOut })`.
 */
export default function RangeCalendar({ checkIn = '', checkOut = '', today = '', booked = [], onChange }) {
  const { t, lang } = useLang()
  const [month, setMonth] = useState((checkIn || today || new Date().toISOString()).slice(0, 7))
  const locale = intlLocale(lang)
  const start = WEEK_START[lang] ?? 1
  const title = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(asDate(`${month}-01`))
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(asDate(`2024-01-${String(7 + ((start + i) % 7)).padStart(2, '0')}`)))
  const longDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const rows = monthGrid(month, { weekStart: start, today, checkIn, checkOut, booked })
  const nights = nightsBetween(checkIn, checkOut)

  const pick = (date) => {
    if (!checkIn || checkOut || date <= checkIn) return onChange({ checkIn: date, checkOut: '' })
    const crossesBooked = booked.some((b) => b >= checkIn && b < date)
    onChange(crossesBooked ? { checkIn: date, checkOut: '' } : { checkIn, checkOut: date })
  }

  return (
    <div className="range-cal">
      <div className="between range-cal-nav">
        <button type="button" className="cal-arrow" aria-label={t.cal.prevMonth} disabled={Boolean(today) && month <= today.slice(0, 7)} onClick={() => setMonth((m) => shiftMonth(m, -1))}>‹</button>
        <h3 aria-live="polite">{title}</h3>
        <button type="button" className="cal-arrow" aria-label={t.cal.nextMonth} onClick={() => setMonth((m) => shiftMonth(m, 1))}>›</button>
      </div>
      <div className="range-cal-grid" role="group" aria-label={title}>
        {weekdays.map((w, i) => <span key={i} className="cal-weekday" aria-hidden="true">{w}</span>)}
        {rows.flat().map((cell, i) => cell
          ? (
            <button
              type="button"
              key={cell.date}
              className={`range-day${cell.weekend ? ' weekend' : ''}${cell.start || cell.end ? ' edge' : ''}${cell.inRange ? ' in-range' : ''}${cell.booked ? ' booked' : ''}`}
              disabled={cell.past || cell.booked}
              aria-pressed={cell.start || cell.end || cell.inRange}
              aria-label={`${longDate.format(asDate(cell.date))}${cell.booked ? `, ${t.ui.booked}` : ''}`}
              onClick={() => pick(cell.date)}
            >{cell.day}</button>
          )
          : <span key={`e${i}`} />)}
      </div>
      {nights > 0 && <p className="range-cal-nights"><b>{nights === 1 ? t.ui.nightsOne : fill(t.ui.nightsN, { n: nights })}</b></p>}
    </div>
  )
}
