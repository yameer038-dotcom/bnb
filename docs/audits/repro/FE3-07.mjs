// FE3-07: number and date fields of the trip builder and the quick trip planner accept values that break the page's own text.
//  (a) Journey.jsx lines 156, 174, 402: `Number(e.target.value) || 1` keeps -3 (only 0 / "" become 1), so the leg says "-3 nights"
//      while the dates show one night, and a cleared field snaps back to 1 so typing a new number gives "15" instead of "5".
//  (b) TripPlanner.jsx line 106 (and (c) below): clearing "Arrive" while "Leave" is empty stores end = nextDay(nextDay(nextDay(''))) = "NaN-NaN-NaN"
//      in the form and in the address (#/plan?...&end=NaN-NaN-NaN).
// The real tripSchedule.js and stayDates.js are imported; the onChange expressions are checked to still be in the page source.
// Run: node docs/audits/repro/FE3-07.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'
import { schedule } from '../../../frontend/src/tripSchedule.js'
import { nextDay } from '../../../frontend/src/stayDates.js'

const page = (p) => readFileSync(new URL(`../../../frontend/src/pages/${p}`, import.meta.url), 'utf8')
const journey = page('Journey.jsx')
const planner = page('TripPlanner.jsx')
let bug = false

// (a)
const expr = 'nights: Number(e.target.value) || 1'
console.log('Journey.jsx still has `' + expr + '`:', journey.includes(expr))
const onChange = (value) => Number(value) || 1             // the same expression
for (const typed of ['-3', '', '45', '2.5']) console.log(`  typed "${typed}" -> nights = ${onChange(typed)}`)
const { legs } = schedule([{ kind: 'stay', city: 'damascus', nights: onChange('-3') }], '2027-01-01')
const shownNights = legs[0].nights                          // legWhen() prints leg.nights (Journey.jsx line 131)
const realNights = (new Date(legs[0].check_out) - new Date(legs[0].check_in)) / 86400000
console.log(`  leg text says ${shownNights} nights, dates are ${legs[0].check_in} -> ${legs[0].check_out} (${realNights} night)`)
if (journey.includes(expr) && shownNights !== realNights) bug = true

// (b)
const plannerExpr = 'nextDay(nextDay(nextDay(e.target.value)))'
console.log('TripPlanner.jsx still has `' + plannerExpr + '`:', planner.includes(plannerExpr))
const end = ('' > '' ? '' : nextDay(nextDay(nextDay(''))))  // form.end = '' and the arrival date was just cleared
console.log(`  end after clearing Arrive = "${end}"`)
if (planner.includes(plannerExpr) && !/^\d{4}-\d\d-\d\d$/.test(end)) bug = true

// (c) TripPlanner.jsx lines 16-19 and 51-52: choices that are an empty string are left out of the address, and an empty
//     address means "use the default", so "no airport ride" / "no guide" come back after a reload or Back.
const kText = planner.match(/const KEYS = (\[.*?\])/)[1]
const fnText = planner.slice(planner.indexOf('function readForm()'), planner.indexOf('/** Each part of the plan'))
const wanted = { city: 'damascus', start: '2027-01-10', end: '2027-01-13', guests: '2', car: '', airport: '', guide: '', language: '' }   // the host picked: no airport, no guide
const shown = Object.entries(wanted).filter(([, v]) => v)                       // line 51: what goes into the address
const hash = '#/plan?' + new URLSearchParams(shown)
const hashParams = () => Object.fromEntries(new URLSearchParams(hash.split('?')[1] ?? ''))
const back = new Function('hashParams', 'KEYS', fnText + '; return readForm()')(hashParams, JSON.parse(kText.replace(/'/g, '"')))
console.log('  address after choosing no airport + no guide:', hash)
console.log('  form read back from that address: airport =', JSON.stringify(back.airport), ', guide =', JSON.stringify(back.guide))
if (back.airport !== '' || back.guide !== '') bug = true

console.log(bug ? 'BUG PRESENT' : 'OK')
process.exit(bug ? 1 : 0)
