// FE3-04: a host outside Syria picks the 10:00 video-call slot (the grid prints Damascus time) and is then told the call
// is at another hour: Verification.jsx whenText() (lines 24-26, used by StatusNote line 34 and the call box line 176) formats in
// the VIEWER's time zone, the slot grid (line 190) formats with timeZone 'Asia/Damascus'.
// Run: node docs/audits/repro/FE3-04.mjs   (prints BUG PRESENT and exits 1 today; FE3_TZ=Asia/Damascus prints OK)
process.env.TZ = process.env.FE3_TZ ?? 'Europe/Berlin'   // a host in Germany; set before any Date is created
const { dateText } = await import('../../../frontend/src/trustFormat.js')

const slot = '2027-01-12T07:00:00Z'   // the server's 10:00 slot: 10:00 in Damascus (UTC+3)
const lang = 'en'
// Verification.jsx line 190: the button the host presses
const grid = new Intl.DateTimeFormat(lang, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Damascus' }).format(new Date(slot))
// Verification.jsx whenText(): the sentence shown afterwards ("Video call: ...")
const told = dateText(slot, lang, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
console.log('TZ =', process.env.TZ)
console.log('slot button says :', grid)
console.log('"Video call:" says:', told)
const sameHour = told.includes(grid.replace(/\s/g, ' ')) || told.replace(/\s/g, ' ').includes(grid.replace(/\s/g, ' '))
console.log(sameHour ? 'OK' : 'BUG PRESENT (the host picked 10:00 and is told another time, with no time zone named)')
process.exit(sameHour ? 0 : 1)
