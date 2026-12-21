// FE4-10: the browser's "today" is the visitor's own date, but the server's is Syria's (UTC+3, backend/app/clock.py
// syria_today(), MON-09). frontend/src/stayDates.js today() (used for every date input's `min`, for "free cancellation"
// on cards, and by CarParts.inDays, TrustParts.isoToday, demo.js isoToday) uses new Date() in the visitor's time zone.
// West of Syria late in the evening: the page lets the visitor pick a day the server already calls past (400 past_date,
// and "Free cancellation" is shown for a booking whose fee the server will not refund). East of Syria early in the
// morning: the date input blocks a day the server still accepts.
import { load } from './_fe4_bundle.mjs'

const RealDate = Date
const at = (iso) => {
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [iso])) } static now() { return new RealDate(iso).getTime() } }
}
const syriaToday = (iso) => new RealDate(new RealDate(iso).getTime() + 3 * 3600e3).toISOString().slice(0, 10) // UTC+3, like clock.py

const { today } = await load('stayDates.js')
let bad = 0
for (const instant of ['2026-12-22T01:30:00Z', '2026-12-22T18:30:00Z']) {
  console.log(`at ${instant} (Syria: ${syriaToday(instant)} ${new RealDate(new RealDate(instant).getTime() + 3 * 3600e3).toISOString().slice(11, 16)})`)
  for (const tz of ['America/New_York', 'Europe/Berlin', 'Asia/Dubai', 'Pacific/Auckland']) {
    process.env.TZ = tz
    at(instant)
    const browser = today()
    globalThis.Date = RealDate
    const syria = syriaToday(instant)
    if (browser !== syria) bad += 1
    console.log(`  ${tz.padEnd(18)} page's today: ${browser}   Syria's today: ${syria} ${browser === syria ? '' : '  <-- differs'}`)
  }
}
console.log(bad ? `FAIL: the page's "today" differs from Syria's in ${bad} of 8 cases` : 'PASS')
process.exit(bad ? 1 : 0)
