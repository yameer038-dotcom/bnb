// FE2-02: demo.js /quotes ignores the weekend price (and min nights), while its own /places total uses it.
// Run: node docs/audits/repro/FE2-02.mjs   (copies demo.js to a temp folder; does not touch the app)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const src = fs.readFileSync(path.join(here, '../../../frontend/src/demo.js'), 'utf8')
  .replace("import.meta.env.VITE_DEMO === '1'", 'true')
  .replace('import.meta.env.BASE_URL', "'/'")
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fe2-'))
fs.writeFileSync(path.join(tmp, 'demo.mjs'), src)

const place = { id: 'p-1', type: 'house', city: 'damascus', price: 50, weekend_price: 80, min_nights: 2, max_guests: 4, amenities: [] }
const files = { meta: { aliases: { cities: {}, types: {} } }, places: [place] }
globalThis.fetch = async (url) => {
  const name = String(url).split('/').pop().replace('.json', '')
  return { json: async () => files[name] ?? [] }
}
const { demoRequest } = await import(pathToFileURL(path.join(tmp, 'demo.mjs')))

// Friday 2027-01-08 -> Sunday 2027-01-10: two weekend nights (Fri, Sat).
const list = await demoRequest('/places?check_in=2027-01-08&check_out=2027-01-10')
const quote = await demoRequest('/quotes', { method: 'POST', body: JSON.stringify({ place_id: 'p-1', check_in: '2027-01-08', check_out: '2027-01-10', guests: 2 }) })
console.log('search total:', list[0].stay_total, ' quote total:', quote.total)
// One night only (below min_nights 2): search hides it, quote still prices it.
const one = await demoRequest('/places?check_in=2027-01-08&check_out=2027-01-09')
const q1 = await demoRequest('/quotes', { method: 'POST', body: JSON.stringify({ place_id: 'p-1', check_in: '2027-01-08', check_out: '2027-01-09', guests: 2 }) }).catch((e) => e.message)
console.log('1 night: search shows', one.length, 'places; quote ->', typeof q1 === 'object' ? q1.total : q1)
// Missing dates: NaN nights slip through the nights < 1 check.
const bad = await demoRequest('/quotes', { method: 'POST', body: JSON.stringify({ place_id: 'p-1', guests: 2 }) }).catch((e) => e.message)
console.log('no dates ->', typeof bad === 'object' ? `total=${bad.total} nights=${bad.nights}` : bad)
if (list[0].stay_total !== quote.total || (one.length === 0 && typeof q1 === 'object') || typeof bad === 'object') { console.log('FAIL'); process.exit(1) }
console.log('PASS')
