// FE2-03: weeklyText (components/EventParts.jsx) names the wrong weekday west of UTC.
// Weekdays are 0=Monday (as the server). The line below is copied from weeklyText.
// Run: node docs/audits/repro/FE2-03.mjs   (fails); TZ=UTC passes (set TZ in the shell where it is honoured).
process.env.TZ ??= 'America/New_York'  // a visitor in New York
const lang = 'en'
const names = [3, 4].map((d) => new Intl.DateTimeFormat(lang, { weekday: 'long' }).format(new Date(Date.UTC(2024, 0, 1 + d))))
console.log('TZ =', process.env.TZ, ' Thursday+Friday event shows:', names.join(' and '))
if (names.join() !== 'Thursday,Friday') { console.log('FAIL'); process.exit(1) }
console.log('PASS')
