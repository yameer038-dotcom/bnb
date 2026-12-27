import { isoInDays, syriaToday } from './syriaDate.js'

/** The coming weekend in Syria: from Friday (today, if it is one) for two nights. */
export function comingWeekend(today = syriaToday()) {
  const day = new Date(`${today}T00:00:00Z`).getUTCDay()  // Friday is 5
  const check_in = isoInDays((5 - day + 7) % 7, today)
  return { check_in, check_out: isoInDays(2, check_in) }
}

/** The city with the most places among these (Latakia first when equal), and up to `most` of them. */
export function busiestCity(places, most = 4) {
  const byCity = Map.groupBy ? Map.groupBy(places, (p) => p.city) : places.reduce((m, p) => m.set(p.city, [...(m.get(p.city) ?? []), p]), new Map())
  const [city, list] = [...byCity].sort(([a, x], [b, y]) => y.length - x.length || (b === 'latakia') - (a === 'latakia') || String(a).localeCompare(b))[0] ?? ['', []]
  return { city, places: list.slice(0, most) }
}
