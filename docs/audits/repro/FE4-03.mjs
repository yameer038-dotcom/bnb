// FE4-03: an event whose adult ticket costs $10 but whose child ticket is free shows "Free" on its card and on its page.
// The server accepts a 0 price for any ticket (events.py: Price = int, ge=0) and the organizer form says "0 = free".
// EventParts.jsx priceText() takes the LOWEST ticket price, and 0 means "Free".
import { load } from './_fe4_bundle.mjs'

const { priceText } = await load('components/EventParts.jsx')
const t = { ev: { free: 'Free', fromPrice: 'From {price}' } }
const kidsFree = { tickets: { standard: 10, child: 0 } }
const allFree = { tickets: { standard: 0 } }
const normal = { tickets: { standard: 10, child: 4 } }
console.log('adult $10, child $0 ->', JSON.stringify(priceText(t, kidsFree)))
console.log('adult $0            ->', JSON.stringify(priceText(t, allFree)))
console.log('adult $10, child $4 ->', JSON.stringify(priceText(t, normal)))
const bad = priceText(t, kidsFree) === 'Free'
console.log(bad ? 'FAIL: an event that costs $10 for adults is shown as Free' : 'PASS')
process.exit(bad ? 1 : 0)
