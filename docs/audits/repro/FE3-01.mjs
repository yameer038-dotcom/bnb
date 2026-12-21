// FE3-01: a day visit (kind "day") is shown as a one-night stay on the host's Today page and in the guest's Family trips.
// The server stores a day visit as check_in = D, check_out = D + 1 (backend/app/main.py:138-139). Requests.jsx knows
// (item.kind === 'day'), but HostingHome.jsx and familyGroup.js / FamilyTrips.jsx never look at `kind`.
// Run: node docs/audits/repro/FE3-01.mjs   (prints BUG PRESENT and exits 1 today; exits 0 once day visits are handled)
import { readFileSync } from 'node:fs'
import { addDays } from '../../../frontend/src/tripSchedule.js'
import { groupTrips, tripItems } from '../../../frontend/src/familyGroup.js'

const src = (p) => readFileSync(new URL(`../../../frontend/src/${p}`, import.meta.url), 'utf8')
const home = src('pages/HostingHome.jsx')
const family = src('pages/FamilyTrips.jsx')
const group = src('familyGroup.js')

const D = '2027-03-10'                                   // the day of the visit
const visit = { reference: 'R1', kind: 'day', status: 'accepted', check_in: D, check_out: addDays(D, 1), guests: 2, total: 40,
  place_id: 'p-1', place_name: { en: 'Pool house' }, city: 'damascus', for_name: null, payment_status: 'confirmed' }

// --- HostingHome.jsx lines 127-129 and 196/252/284 (copied expressions), run for "today" = D and = D + 1
const lists = (today, stays = [visit]) => {
  const accepted = stays.filter((r) => r.status === 'accepted')
  return {
    arriving: accepted.filter((r) => r.check_in === today).length,
    leaving: accepted.filter((r) => r.check_out === today).length,
    staying: accepted.filter((r) => r.check_in < today && r.check_out > today).length,
  }
}
const nights = Math.round((new Date(visit.check_out) - new Date(visit.check_in)) / 86400000)  // line 252
console.log('host Today on the day of the visit :', JSON.stringify(lists(D)))
console.log('host Today the day AFTER the visit :', JSON.stringify(lists(addDays(D, 1))), ' <- "Leaving today" for a guest who left yesterday')
console.log('nights text for the visit           :', nights, '(the card says "1 night" for a day visit)')

// --- Family trips: the trip runs to D+1 and the timeline gets a check-out on D+1 plus "add a ride home" on D+1
const trips = groupTrips(tripItems([visit], [], D))
console.log('family trip start/end               :', trips[0].start, '->', trips[0].end, '(a one-day visit)')
const steps = [`${visit.check_in} 14 checkIn`, `${visit.check_out} 11 checkOut`]   // FamilyTrips.jsx steps(), lines 61-62; ride-home link lines 138 and 154
console.log('timeline steps                      :', steps.join(' | '))

const handlesDay = /kind\s*===\s*'day'|kind\s*!==\s*'day'/.test(home) || /kind\s*===\s*'day'|kind\s*!==\s*'day'/.test(family) || /kind\s*===\s*'day'/.test(group)
console.log('HostingHome/FamilyTrips/familyGroup mention kind "day":', handlesDay)
const wrong = lists(addDays(D, 1)).leaving === 1 && nights === 1 && trips[0].end === addDays(D, 1) && !handlesDay
console.log(wrong ? 'BUG PRESENT' : 'OK')
process.exit(wrong ? 1 : 0)
