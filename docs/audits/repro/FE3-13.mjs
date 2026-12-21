// FE3-13: Place.jsx lines 35-37 and 106 turn EVERY quote error into "Not available for these dates.", although the server answers
// with different codes: min_nights, too_many_guests, past_date, stay_too_long, too_far_ahead, bad_dates (400) and only
// dates_blocked / dates_taken (409) mean "not free". A network failure ('server') gets the same sentence.
// Run: node docs/audits/repro/FE3-13.mjs   (prints BUG PRESENT and exits 1 today)
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8')
const place = read('frontend/src/pages/Place.jsx')
const main = read('backend/app/main.py')
const text = read('frontend/src/i18n/features/totals.js')

const start = main.indexOf('def make_quote')
const make = main.slice(start, main.indexOf('def someone_else'))   // stay_too_long / too_far_ahead come from refuse_unreasonable_dates, called at its top
const codes = [...new Set([...make.matchAll(/HTTPException\((\d+), "(\w+)"\)/g)].map((m) => `${m[2]} (${m[1]})`))]
console.log('codes make_quote can raise:', codes.join(', '))
const usesCode = /quote\??\.error\s*[=!]==?|t\.errors\[quote\.error\]|errors\[quote/.test(place)
console.log('Place.jsx looks at quote.error to choose the sentence:', usesCode)
console.log('sentence shown for all of them:', text.match(/notFree: '([^']*)'/)[1])
const bug = !usesCode && /setQuote\(\{ error: e\.message \}\)/.test(place) && /quote\?\.error && <p className="note">\{t\.totals\.notFree\}/.test(place)
console.log(bug ? 'BUG PRESENT: a place with a 3-night minimum, or too few beds, is reported as "not available"' : 'OK')
process.exit(bug ? 1 : 0)
