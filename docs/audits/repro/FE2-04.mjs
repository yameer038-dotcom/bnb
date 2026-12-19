// FE2-04: demo.js withTotals picks weekend nights with start + i*86400000, which is wrong across a clock change.
// Run: node docs/audits/repro/FE2-04.mjs  (fails). TZ=Asia/Damascus passes (no DST now).
// Same loop as demo.js withTotals; price 50, weekend 80 (Fri+Sat). Stay Thu 2026-10-29 -> Sun 2026-11-08 (10 nights).
process.env.TZ ??= 'America/New_York'
const start = new Date('2026-10-29T00:00:00')
let total = 0, nights = 10
for (let i = 0; i < nights; i++) {
  const day = new Date(start.getTime() + i * 86400000).getDay()
  total += day === 5 || day === 6 ? 80 : 50
}
// Real weekend nights: Fri 30 Oct, Sat 31 Oct, Fri 6 Nov, Sat 7 Nov = 4 weekend nights -> 4*80 + 6*50 = 620
console.log('TZ =', process.env.TZ, ' total =', total, ' expected 620')
if (total !== 620) { console.log('FAIL'); process.exit(1) }
console.log('PASS')
