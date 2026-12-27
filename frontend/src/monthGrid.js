// The days of one month laid out as calendar rows, for the range calendar of the redesign (phase 1 building block).
// Pure, so it can be tested. Dates are YYYY-MM-DD strings, compared as text, like the rest of the app (stayDates.js).

const pad = (n) => String(n).padStart(2, '0')
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`

/** Weekday of a date, 0 = Sunday ... 6 = Saturday. */
export const weekday = (date) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Friday and Saturday: the weekend in Syria. */
export const isWeekend = (date) => [5, 6].includes(weekday(date))

/** Nights between check-in and check-out (0 when check-out is missing or not after check-in). */
export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut || checkOut <= checkIn) return 0
  const [a, b] = [checkIn, checkOut].map((s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) })
  return Math.round((b - a) / 86_400_000)
}

/**
 * Rows of seven cells for a month. `month` is YYYY-MM; `weekStart` is the first column's weekday (0 = Sunday,
 * 6 = Saturday). Empty cells are null; each day cell says where it stands against the stay and the booked days:
 *   { date, day, weekend, past, booked, start, end, inRange }
 */
export function monthGrid(month, { weekStart = 0, today = '', checkIn = '', checkOut = '', booked = [] } = {}) {
  const [y, m] = month.split('-').map(Number)
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = (weekday(iso(y, m, 1)) - weekStart + 7) % 7
  const taken = new Set(booked)
  const cells = Array(lead).fill(null)
  for (let d = 1; d <= days; d += 1) {
    const date = iso(y, m, d)
    cells.push({
      date,
      day: d,
      weekend: isWeekend(date),
      past: Boolean(today) && date < today,
      booked: taken.has(date),
      start: date === checkIn,
      end: date === checkOut,
      inRange: Boolean(checkIn && checkOut) && date > checkIn && date < checkOut,
    })
  }
  while (cells.length % 7) cells.push(null)
  const rows = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))
  return rows
}
