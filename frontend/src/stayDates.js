// Stay dates and guests chosen in search, passed on to place and booking pages in the
// address (for example #/place/p-1?check_in=2027-01-08&check_out=2027-01-10&guests=4).

/** The part of the address after "?", as an object. */
export function hashParams() {
  return Object.fromEntries(new URLSearchParams(window.location.hash.split('?')[1] ?? ''))
}

/** "?check_in=...&check_out=...&guests=..." for chosen dates, or "" without dates. */
export function stayQuery({ check_in, check_out, guests }) {
  if (!check_in || !check_out) return ''
  const query = new URLSearchParams({ check_in, check_out })
  if (guests) query.set('guests', String(guests))
  return `?${query}`
}

export const today = () => {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export function nextDay(iso) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + 1)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

/** "8 Jan – 10 Jan" in the page's language. */
export function datesText(check_in, check_out, lang) {
  const format = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(lang === 'ar' ? 'ar-SY-u-nu-latn' : lang, { day: 'numeric', month: 'short' })
  return `${format(check_in)} – ${format(check_out)}`
}
