// FE4-06: api.js turns every kind of failure of a booking POST into 'server' unless fetch() itself throws.
// A 201 whose body is cut off (the booking IS saved), or a 502/504 from a proxy after the server saved it, shows the
// plain server error instead of the "we may have received it, check Your trips" notice (lost_answer, api.js line 11).
import { load } from './_fe4_bundle.mjs'

const { api } = await load('api.js')
const attempt = async (name, make) => {
  globalThis.fetch = make
  try { await api.book({ place_id: 'p1' }); return `${name}: no error` } catch (e) { return `${name}: error code '${e.message}'` }
}
const lines = [
  await attempt('connection dropped before any answer     ', async () => { throw new TypeError('Failed to fetch') }),
  await attempt('201 headers arrived, body cut off        ', async () => ({ ok: true, status: 201, json: async () => { throw new TypeError('terminated') } })),
  await attempt('504 from a proxy (server may have saved) ', async () => ({ ok: false, status: 504, json: async () => { throw new SyntaxError('<html>') } })),
]
console.log(lines.join('\n'))
const bad = lines.filter((l) => !l.includes('lost_answer')).length
console.log(bad ? `FAIL: ${bad} of 3 lost answers were not reported as lost_answer` : 'PASS')
process.exit(bad ? 1 : 0)
