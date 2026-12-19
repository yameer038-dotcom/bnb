// FE1-01: clearing the trip start date on #/journey crashes the page (and it stays crashed after a reload).
// Run: node docs/audits/repro/FE1-01.mjs   (exit 1 = bug present)
import { readFileSync } from 'node:fs'
import { schedule } from '../../../frontend/src/tripSchedule.js'

// What Journey.jsx does when the date field is cleared: setStart('') -> journey.start = ''
const legs = [{ kind: 'stay', city: 'damascus', nights: 2, stay_type: null }, { kind: 'ride', from_place: 'damascus', to_place: 'aleppo' }]
const scheduled = schedule(legs, '').legs
console.log('scheduled stay:', scheduled[0].check_in, '->', scheduled[0].check_out)

// Journey.jsx line 117 / legWhen (line 145): day(leg.check_in) for every leg on the plan screen
const day = (iso) => new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T00:00:00`))
let crashed = false
try {
  day(scheduled[0].check_in)
} catch (e) {
  crashed = true
  console.log('render would throw:', e.name, e.message)
}
// No error boundary anywhere in the app, and the empty start is saved in localStorage:
const src = readFileSync(new URL('../../../frontend/src/pages/Journey.jsx', import.meta.url), 'utf8')
console.log('loadJourney keeps stored start as is:', /\.\.\.JSON\.parse\(localStorage\.getItem\(KEY\)/.test(src))
console.log('ErrorBoundary in app:', /ErrorBoundary|componentDidCatch/.test(readFileSync(new URL('../../../frontend/src/App.jsx', import.meta.url), 'utf8')))
if (crashed) { console.log('BUG PRESENT'); process.exit(1) }
console.log('ok')
