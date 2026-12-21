// FE3-12: the pages decide "today" from the BROWSER's calendar (stayDates.today(), Booking.jsx isoInDays, HostingHome.isoToday,
// FamilyTrips) while the server decides from Syria's calendar (UTC+3, MON-09). A guest abroad, in the evening, gets a date picker
// that allows "today" for them, which the server then refuses as a past date; the "Starts tomorrow / in N days" text of
// Family trips is a day off in the same hours.
// Run: node docs/audits/repro/FE3-12.mjs   (prints BUG PRESENT and exits 1 today; FE3_TZ=Asia/Damascus prints OK)
process.env.TZ = process.env.FE3_TZ ?? 'America/New_York'   // a family member in the US, set before any Date exists
const instant = new Date('2027-01-06T02:30:00Z')            // 21:30 on 5 Jan in New York, 05:30 on 6 Jan in Syria
const RealDate = Date
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length === 0) super(instant.getTime()); else super(...args) }
  static now() { return instant.getTime() }
}
const { today } = await import('../../../frontend/src/stayDates.js')

const syria = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Damascus', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
console.log('TZ =', process.env.TZ)
console.log('page "today" (min of every date picker) :', today())
console.log('Syria\'s date (what the server checks)   :', syria)
const bug = today() < syria
console.log(bug ? `BUG PRESENT: ${today()} is allowed by the picker but is a past date in Syria` : 'OK')
process.exit(bug ? 1 : 0)
