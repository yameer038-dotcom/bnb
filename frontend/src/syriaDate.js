// "Today" the way the server counts it: Syria's calendar (UTC+3 all year), not the browser's. A relative in New York at
// 21:30 is already in the next day in Syria, and the server refuses a date that is past there (FE3-12, MON-09).
const FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus', year: 'numeric', month: '2-digit', day: '2-digit' })

/** The Syrian calendar date (YYYY-MM-DD) of an instant. */
export const syriaDateOf = (instant = new Date()) => FORMAT.format(instant)

export const syriaToday = () => syriaDateOf(new Date())

/** Syria's date `days` from today, as YYYY-MM-DD. */
export function isoInDays(days, from = syriaToday()) {
  const [y, m, d] = from.split('-').map(Number)
  const out = new Date(Date.UTC(y, m - 1, d + days))
  return out.toISOString().slice(0, 10)
}
