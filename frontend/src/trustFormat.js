// Dates, times and counts for the trust features. In Arabic: Syrian month names
// (كانون الثاني) and Arabic-Indic digits (٣), as the trust plan asks.

const locale = (lang) => (lang === 'ar' ? 'ar-SY-u-nu-arab' : lang)

/** "3 Jan" / "٣ كانون الثاني", or with opts any Intl date format. */
export function dateText(iso, lang, opts = { day: 'numeric', month: 'short' }) {
  const d = typeof iso === 'string' && iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso)
  const o = lang === 'ar' && opts.month === 'short' ? { ...opts, month: 'long' } : opts
  return new Intl.DateTimeFormat(locale(lang), o).format(d)
}

/** "November 2026" / "تشرين الثاني ٢٠٢٦". */
export const monthYear = (iso, lang) => dateText(iso, lang, { month: 'long', year: 'numeric' })

/** A number in the language's digits: 3 / ٣. */
export const num = (n, lang) => new Intl.NumberFormat(locale(lang), { useGrouping: false }).format(n)

/** "2:00 pm", "12:00 noon" / "٢:٠٠ ظهراً" / "14:00". */
export function timeText(hhmm, lang) {
  const [h, m] = hhmm.split(':').map(Number)
  const minutes = String(m).padStart(2, '0')
  const twelve = h % 12 === 0 ? 12 : h % 12
  if (lang === 'en') {
    if (h === 12 && m === 0) return '12:00 noon'
    return `${twelve}:${minutes} ${h < 12 ? 'am' : 'pm'}`
  }
  if (lang === 'ar') {
    const part = h < 5 ? 'ليلاً' : h < 12 ? 'صباحاً' : h < 15 ? 'ظهراً' : h < 18 ? 'عصراً' : h < 21 ? 'مساءً' : 'ليلاً'
    return `${num(twelve, lang)}:${num(m, lang).padStart(2, num(0, lang))} ${part}`
  }
  return lang === 'de' ? `${hhmm} Uhr` : hhmm.replace(':', ' h ')
}

export function addDaysIso(iso, n) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-')
}

// How long before check-in each rule gives a full refund (and Firm, half).
export const FULL_REFUND_DAYS = { flexible: 1, moderate: 5, firm: 14 }

/** The cancellation dates for a stay: until when it is free, and the later half-refund date. */
export function cancelDates(rule, checkIn) {
  const r = FULL_REFUND_DAYS[rule] ? rule : 'moderate'
  return { rule: r, freeUntil: addDaysIso(checkIn, -FULL_REFUND_DAYS[r]), halfUntil: r === 'firm' ? addDaysIso(checkIn, -7) : checkIn }
}

/** Whether a card shows "Free cancellation": with dates, while the free date is ahead; without, for flexible and moderate. */
export function freeCancellation(rule, checkIn, today) {
  if (!checkIn) return rule !== 'firm'
  return cancelDates(rule, checkIn).freeUntil >= today
}
