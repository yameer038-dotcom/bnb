// FE4-02: in the static demo, the "Where" search box (GET /places?q=...) does nothing: demo.js ignores `q`.
// The real server (backend/app/main.py places()) turns q into a type and a city and returns only those places.
import { loadDemo } from './_fe4_demo.mjs'

const { demoRequest } = await loadDemo()
const all = await demoRequest('/places')
const latakia = await demoRequest('/places?q=Latakia')
const nonsense = await demoRequest('/places?q=zzzzzz')
const expected = all.filter((p) => p.city === 'latakia').length

console.log(`all places: ${all.length}; places in Latakia: ${expected}`)
console.log(`demo /places?q=Latakia  -> ${latakia.length} places (cities: ${[...new Set(latakia.map((p) => p.city))].join(',')})`)
console.log(`demo /places?q=zzzzzz   -> ${nonsense.length} places (the server answers [] when q names no city or type)`)
const bad = latakia.length !== expected || nonsense.length !== 0
console.log(bad ? 'FAIL: demo ignores q' : 'PASS')
process.exit(bad ? 1 : 0)
